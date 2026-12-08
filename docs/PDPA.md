# PDPA notes (Singapore Personal Data Protection Act)

Engineering notes, **not legal advice**. See the TODO list at the bottom.

## PII we store

| Data                                                                                          | Collection             | Notes                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Email, password hash (argon2id), login time                                                   | `users`                | Hash is `select: false` and never returned.                                                                                                                                                      |
| PDPA consent timestamp + consent text version                                                 | `users`                | Set at registration; registration is refused without explicit consent.                                                                                                                           |
| Display name, birth date, gender, orientation, university, course, bio, interests, photo URLs | `profiles`             | Written by `POST /profile`. Other users see age (not birth date), never the email.                                                                                                               |
| Values interview: the 5 free-text answers, five trait scores (1-100), an AI summary           | `valuesprofiles`       | Sensitive free text about relationships and family. Sent to Google Gemini to be scored. Exported and deleted with the account. Only a compatibility number is shown to other users.              |
| Who the user swiped on and the direction                                                      | `swipes`               |                                                                                                                                                                                                  |
| AI date-planner prompts and the places suggested                                              | `placerecommendations` | Free text the user typed. Sent to Google Gemini (see below). Exported and deleted with the account.                                                                                              |
| Daily AI request counter                                                                      | `recommendquotas`      | Auto-expires (TTL).                                                                                                                                                                              |
| Expo push token (one device per user)                                                         | `users`                | Device identifier, `select: false`, not in the export. Removed on logout and on account deletion. Notification text (names, message previews) passes through Expo's push service and Google FCM. |
| Weekly swipe counter                                                                          | `swipequotas`          | Auto-expires (TTL).                                                                                                                                                                              |
| Matches and chat messages                                                                     | `matches`, `messages`  | Messages are shared data between two people.                                                                                                                                                     |
| Refresh-token ids (no raw tokens)                                                             | `refreshtokens`        | TTL-expired.                                                                                                                                                                                     |
| IP address, request ids, user agent                                                           | server logs            | Authorization/cookie headers are redacted. Request bodies are not logged.                                                                                                                        |

## Consent

`POST /auth/register` requires `pdpaConsent: true`. The server stamps `pdpaConsentAt` and `pdpaConsentVersion`
(`PDPA_CONSENT_VERSION`). Bump the version when the consent copy changes. Re-consent is not implemented yet.

## Access request: `GET /api/v1/me/data-export`

Returns a JSON attachment with the user's account fields, profile, values profile, swipes they made, quota
rows, and their matches with message threads. It never includes password hashes, token ids, or embeddings.
Swipes made _by others_ on the user are intentionally not exported (they are other people's actions).

## Deletion: `DELETE /api/v1/me`

Soft delete with anonymisation, idempotent, returns 204:

| Data                                                           | Effect                                                                                                                                                                              |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users` row                                                    | `deletedAt` set; email -> `deleted+<id>@deleted.invalid`; password hash replaced with a non-argon2 value; `deletion.status = completed`; `emailVerifiedAt` / `lastLoginAt` removed. |
| `refreshtokens`                                                | All deleted (sessions end; refresh fails).                                                                                                                                          |
| `profiles`, `valuesprofiles`, `swipequotas`, `interviewquotas` | Deleted.                                                                                                                                                                            |
| `swipes`                                                       | All swipes by and on the user deleted.                                                                                                                                              |
| `matches`                                                      | Set to `unmatched`, `unmatchedBy` = user. Row kept so the other person's history stays coherent.                                                                                    |
| `messages`                                                     | The user's messages have `text` replaced with `[deleted]`; the other person's messages are untouched.                                                                               |

The user's live chat sockets are disconnected immediately, and each partner of a live match receives a `matchRemoved { matchId }` socket event on `user:<id>` so their chat list drops it (matches that were already unmatched are not announced). The cascade is ordered and idempotent rather than atomic: MongoDB runs standalone (no transactions) and the `users` row is written last, so a failed deletion can simply be retried. The app only signs the user out after `DELETE /me` succeeds. Access tokens already issued stay cryptographically valid for up to 15 minutes, but every `/me` call and swipe
re-checks the account, so a deleted account is refused immediately. The original email is freed for re-registration.
Any new query that surfaces users must filter `deletedAt: null`; `swipe.service.ts` does.

## TODO before launch (needs legal review)

- [ ] Retention periods per data class (placeholder: indefinite while account is active; define for deleted-account anonymised rows, logs, backups).
- [ ] Final consent and privacy-notice wording; purposes of collection; third-party AI processing disclosure (Phase 2/3).
- [ ] Chat retention: messages are kept indefinitely while both accounts exist, with `text`, `receiverId` and read times; define a retention period and whether the other person's copy of a deleted user's thread must also go.
- [ ] AI date planner: the user's prompt text is sent to Google's Gemini API (third-party processor, outside Singapore). Decide on consent wording, a no-personal-data hint in the UI, and confirm the plan in use does not train on submitted data (the free tier may; a paid tier does not).
- [ ] Push notifications: message previews (up to 100 characters) and names are sent via Expo and Google FCM to the lock screen. Decide on consent wording, a setting to hide previews, and disclose these processors.
- [ ] Values interview: answers about family, relationships and dealbreakers are sent to Google Gemini (third-party processor, outside Singapore) and the AI-derived scores influence who a person is shown. Needs explicit consent wording, an explanation of the automated scoring, a way to delete the profile without deleting the account, and a check that the plan in use does not train on submitted data.
- [ ] Whether the anonymised `users` row and `[deleted]` messages satisfy erasure, or a hard purge job is required.
- [ ] Data Protection Officer contact and a request channel.
- [ ] Data breach notification procedure (PDPC notification timelines).
- [ ] Cross-border transfer (Atlas / Render regions; choose Singapore regions where possible).
- [ ] Age gate / minors policy.
- [ ] Deletion from backups; Atlas backup retention.
- [ ] Re-consent flow when `PDPA_CONSENT_VERSION` changes.
- [ ] Decide whether received swipes belong in the export.
