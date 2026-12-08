# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). All workspaces (root, shared, server, mobile) are versioned in lockstep.

## [Unreleased]

### Fixed

- **Tab bar colour in first-time setup:** picking Friends or Dating on the setup form now recolours the whole app at once, including the bottom tab bar, through a `previewMode` override on the theme (`useThemePreview().setPreviewMode`). It is cleared when the form goes away, when the saved profile mode changes and on logout, and is never cached.

### Added

- **Year of study 1 to 5 and a calendar for the birth date:** year of study is now 1 to 4 plus 5 = "Graduate" (shared schema, Mongoose model, deck filter, seed script clamps to 5); every screen shows it through `formatYearOfStudy` ("Year 1" to "Year 4", "Graduate"). Setup picks it with chips instead of a number box. Profiles saved with a year above 5 are not migrated: they are rejected if re-saved with that field and ignored by the filter until re-seeded. The YYYY-MM-DD box on setup is replaced by a native date picker (1 Jan 1970 to today, opens about 20 years back; Android dialog, iOS spinner with Done). Dates are built from local parts, so UTC+8 never shifts a day; the 18+ check still runs on submit.
- **Advanced swipe filters:** a Filters button (with an "on" dot) in the Swipe header opens a sheet with university, year of study, a partial course text and shared interests (the presets plus your own tags). `GET /swipes/deck` accepts `university`, `yearOfStudy`, `course` and `interests` (comma-separated or repeated; "Any"/empty means no filter): university and year match exactly, course is a case-insensitive partial match with regex characters escaped (so "C++" is plain text), interests match when a profile has at least one of them. With filters on and nothing left the screen says "No profiles match your filters" with a Clear Filters button; "See Passed Profiles" with filters on recycles only the passes that match them. Filters survive tab switches and are cleared on logout. Added a `{ mode, university, yearOfStudy }` index on profiles.
- **Custom interest tags:** besides the preset chips you can type your own tags (up to 25 characters; 15 interests in total, was 10). Tags are trimmed, empty ones are refused and two tags that differ only in capitalisation count as the same (the server rejects it with a 400; the form says so inline). Chosen tags are removable chips that truncate long text.
- **Tappable mode pill:** the "Friends Mode" / "Dating Mode" pill on the Swipe and Chat List headers is now a button (with a swap icon) that switches mode. Settings and the pill share one `toggleMode()` in the profile context: the new mode and theme show at once, `PUT /profile/me` follows, a double tap is ignored while it runs, and a failure restores the old mode with an alert. The swipe deck is cleared at once and refetched when the switch has finished.
- **Label colours and emojis:** the four preset chat labels have their own look in the chat list, the chat header and the Edit Label sheet: Friend 🤝 blue, Dating ❤️ rose, Study Buddy 📚 green, Hangout 🥳 purple (matched case-insensitively). Custom labels show the typed text with no emoji, in the colour of the chat's mode. Message bubbles still follow the chat's mode, so a Dating chat labelled "Study Buddy" has a green pill and pink bubbles.
- **One chat per pair:** two people have a single Match whatever the mode. If they are already matched and match again in the other mode, the same chat moves to it (mode and default label "Friend" / "Dating"; every message is kept), a system message ("You and [Name] are now in Dating Mode! You can change this back in the chat settings.") is added, and both people get `matchUpgraded { matchId, mode, label, partner }` (plus an offline notice). The chat list badge, header pill and colours shift live; Edit Label still changes the text only. `Match.mode` is no longer immutable and the unique index is now `{ pairKey }`. Existing databases are migrated automatically before the index is built (`mergeDuplicateMatches`: keeps the most recently updated Match of each pair, moves all messages onto it, deletes the duplicates; runs at API start and in `deploy:prepare`). Unmatching now deletes the swipes between the two people in both modes.
- **Custom chat labels and offline notices:** every chat has a label shared by both people ("Friend" or "Dating" by default, for older matches too). `PATCH /api/v1/matches/:matchId/label` (participants of an active match; 1 to 24 characters) renames it and returns the updated match; the other person gets `labelChanged { matchId, label, updatedByName }`, or, with no live socket, an `UnreadNotification` that `GET /api/v1/notifications/unread` returns once (and marks read). In the app the chat list badge and the chat header pill show the label in the match's colour, and the "..." menu (now a sheet: View Profile, Edit Label, Unmatch) opens an Edit Label sheet with presets (Friend, Study Buddy, Dating, Hangout) and a custom field. A banner says "[Name] changed your chat label to [Label]." live, and for changes made while the app was closed it appears on launch and on returning to the foreground. A pair can hold a Friend chat and a Dating chat at the same time (one Match per pair per mode).
- **Unmatch:** `DELETE /api/v1/matches/:matchId` (participants only, 404 otherwise, 400 for a malformed id) deletes that one Match, its Messages and the swipes the two people gave each other in that match's mode (left behind, the two right swipes made them re-match at once through "See Passed Profiles"). A match and swipes between the same two people in the other mode are untouched. The other person gets `matchRemoved { matchId }`. In the app, the chat list rows (ellipsis button or long press) and the chat room header (ellipsis button) open a menu with View Profile and Unmatch; Unmatch asks "Unmatch [Name]?", then removes the chat, returns to the list and shows "Unmatched". If the other person unmatches while you are in that chat or their profile, you get "This user has unmatched you." and are returned to the chat list; a match this device unmatched itself is never announced that way.
- **Dynamic theme in first-time setup:** the profile setup form takes its accent from the "What are you here for?" choice the moment it is tapped: Friends blue `#1E90FF` (tint `#EBF5FF`) or Dating pink `#FF4B6B` (tint `#FFF0F3`) on the selected mode chip, interest chips and the submit button.
- **Gallery photo uploads and default avatars:** the profile forms add photos from the phone's gallery (`expo-image-picker`, 4:5 crop, quality 0.4) and store them as base64 data URIs inside the profile, so no cloud storage is needed; the paste-a-URL and random-photo buttons are gone. `photoUrlSchema` accepts http(s) links (seeded accounts keep theirs) or `data:image/(jpeg|png|webp|gif|heic);base64,...` up to 1.5M characters; the JSON body limit is now 10 MB. Photos are optional (0 to 6): a profile without any is complete, appears in decks and swipes normally, and shows a grey silhouette (`DefaultAvatar`: man, woman or person by gender) on the swipe card, chat list, chat header, match modal, profile preview and View Profile. `gender` is now on match partners (`GET /matches`, `newMatch`, `GET /matches/:matchId/profile`). Note that photos travel inside deck, chat-list and profile responses, so they are larger than before.
- **Add a photo by URL on both profile screens:** a shared `PhotoListEditor` (first-time setup and Edit Profile) keeps "Add random photo" and adds a paste-a-URL row with an "Add Photo" button. URLs are trimmed, must be http(s), duplicates are refused, the input clears on success, at most 6 photos (both add buttons switch off at the limit), each photo has a remove (x) button and a warning overlay if the image fails to load. The shared `photoUrlSchema` (used by `profileSchema` and `updateProfileSchema`) accepts any http(s) link, including CDN links without a file extension, and rejects `javascript:`, `data:`, `file:` and `ftp:` links and links over 2048 characters. URL input only; there are no file uploads.
- **View the full profile from a chat:** `GET /api/v1/matches/:matchId/profile` (members of an active match only, 404 otherwise) returns the partner's profile (name, age, university, course, year, bio, interests, photos; no email or birth date), the values `compatibilityScore` (or null) and the match's immutable `matchMode`. Tapping the avatar or name in the chat header opens a new View Profile screen (photo gallery, badges, interest chips) coloured by the match's mode, with a Back button.
- **Study Mode is now Friends Mode** (broader: friends, study partners and campus hangouts). The mode enum is `friends | dating` (default `friends`) in shared, the Profile, Swipe and Match models and every screen; the swipe button reads "Add Friend"; the AI prompt is a Singapore Campus Hangout & Study Planner (a balanced mix of cafes, study spots, hawker centres, parks and student activities). Existing data: the API rewrites `mode: "study"` to `"friends"` in Profile, Swipe and Match at startup (idempotent; or run `npm run db:migrate-friends -w @hackrift/server`; raw Mongo: `updateMany({ mode: "study" }, { $set: { mode: "friends" } })`). The app reads a cached or server `"study"` as friends. The API now rejects `"study"` as an unknown mode.
- **Phase 11 branding and UI polish:** the app is now **KakiCampus** (`app.json` name/slug/scheme, in-app titles, legal text, README, data-export filename). Internal ids (`@hackrift/*` packages, `com.hackrift.app`, storage keys, DB name) are unchanged on purpose so existing installs keep their session and data. New geometric K logo (`mobile/assets/logo.svg`) rendered to real PNG icon, adaptive icon, splash and favicon by `npm run assets -w @hackrift/mobile`; splash background `#1E90FF`. Tab icons are Ionicons tinted by mode. Reanimated pulse `SkeletonBox` placeholders replace spinners on Swipe, Chat list and Ask AI. Swipe cards show the name, age and university over a bottom gradient scrim (`expo-linear-gradient`). The match overlay springs in with a confetti burst. Chat bubbles have a soft shadow and a `8:41 PM` timestamp; the composer is a rounded pill with a circular send button in the match's colour.

- **Phase 8 Study Mode and Dating Mode:** every profile has a `mode` (`study`, the default for new users, or `dating`), chosen at setup and switchable in Settings (`PUT /profile/me`). People only see and match with others in their own mode; Study Mode ignores gender preference, Dating Mode keeps mutual `interestedIn`. A match is refused if the two people's modes differ at the moment it would be created (swipes stay recorded; existing matches and messages are never touched). `POST /recommend` uses a Singapore study-spot prompt in Study Mode and the date-planner prompt in Dating Mode, read from the user's profile. The app is blue (`#1E90FF`) in Study Mode and pink (`#FF4B6B`) in Dating Mode (tabs, buttons, badges, sent bubbles), with a mode pill on Swipe and Chat, a mode-aware Ask AI screen and a Settings switch. New place categories `library` and `study_spot`. Profiles from before this change have no `mode` and count as study. The seed script puts five men and five women in each mode.
- **Phase 7 settings and profile management:** a Settings tab (account summary, Edit Profile, Privacy Policy and Terms summaries, Log Out, Delete Account with a confirmation), a read-only Profile preview of your own swipe card, and an Edit Profile screen (display name, interested-in, bio, interests, photos; age, gender and university are locked; dummy photos are pravatar.cc JPEG portraits). `PUT /profile/me` now accepts only `{ displayName?, interestedIn?, bio?, interests?, photos? }` (`updateProfileSchema`, at least one photo and one interested-in kept); locked fields are a 400. Deleting an account sends `matchRemoved { matchId }` to each live match partner and the chat list drops the match. Deleting from the app only signs out after the server confirms. The in-app policy text is a plain-language summary, not a lawyer-reviewed policy.
- **Phase 6 values interview and compatibility matching:** `GET /interview/questions`, `POST /interview/submit` (Gemini scores five traits, 2 attempts per user per SGT day, failed attempts refunded), `GET /interview/me`; the swipe deck is ranked by `compatibilityScore` (a pool of up to 200 candidates is scored and the best 10 returned; people without a completed interview come last with `null`); a 5-step interview wizard, a Swipe-tab banner and a "NN% Values Match" badge in the app. `ValuesProfile` was replaced with the new shape (the old Phase 2 stub had no data), the unused Phase 2 interview contracts were removed, and `GEMINI_TIMEOUT_MS` now defaults to 90s.
- **Phase 5 swipe gestures and push notifications:** drag-to-swipe deck (gesture-handler + reanimated, LIKE/NOPE stamps, spring exit, buttons share the animation), Expo push
  (`POST/DELETE /users/push-token`, "It's a Match!" to both users, chat pushes only when the receiver is outside the room), a mobile push provider with tap-to-open-chat,
  and tests. New dependencies: `react-native-gesture-handler`, `react-native-reanimated`, `expo-notifications`, `expo-device`, `expo-constants`, `expo-server-sdk@^6` (v7+ needs Node 22).
  Android push needs a development build (see README). Photos on the deck now change by tapping the card's left/right half.
- **Phase 4 AI date planner:** `POST /recommend` (Gemini via `@google/genai`, 3-4 validated place cards, 5 requests per user per SGT day with refunds on AI failure),
  `GET /recommend/quota`, `GET /recommend/history`, shared schemas, a "Date Ideas" screen reachable from an **Ask AI** button, and PDPA export/deletion coverage for the prompts.
  New env vars `GEMINI_API_KEY` (required outside tests), `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`. New dependency: `@google/genai`.
- **Phase 3 chat:** socket.io server (JWT-authenticated, rooms per match, `sendMessage` / `markAsRead` with acks), `GET /matches` and cursor-paginated
  `GET /matches/:matchId/messages`, shared chat schemas and typed socket events, and in the app a global socket provider, live chat list with unread badge and
  a chat room (optimistic send, retry, read receipts). Protocol reference in `docs/CHAT.md`. New dependency: `socket.io` (server), `socket.io-client` (mobile).
- **Phase 2 core loop (mobile):** auth screen, bottom-tab navigation (Swipe, Profile, disabled Chat), profile form with shared-schema validation,
  swipe deck with weekly quota display, out-of-swipes state and match modal; token-refreshing API client with single-flight refresh and secure token storage.
- **Phase 2 core loop (server):** `POST /profile`, `GET/PUT /profile/me`, `GET /swipes/deck`, match creation on mutual right swipes, and the
  complete-profile guard (403 `PROFILE_INCOMPLETE`).

### Changed

- **PlaceRecommendation model** is now per user (`userId`, `prompt`, `places: PlaceCard[]`) instead of per match; `matchId` is optional. The unused Phase 3 recommender stub types were removed.
- **Message model (no data migration, nothing deployed yet):** `body` is now `text`, `receiverId` is required, and `updatedAt` is recorded; `Match` gained
  `lastMessagePreview`. The server entry point now creates an HTTP server around the Express app (`createApp()` is still exported for tests).
- **Contract changes (no data migration, nothing deployed yet):** swipe direction is `"left" | "right"` (was `"like" | "pass"`); `Profile.photoUrls`
  is now `photos` and `Profile.interests` was added; shared `profileInputSchema`/`swipeInputSchema` are now `profileSchema`/`swipeSchema`.

### Fixed

- A failed swipe's quota refund now happens before the error response is sent (it raced the client's next request via `res.on("finish")`).

## [1.5.1] - 2026-12-08

### Changed (action needed for deployers)

- **Index sync now runs on every deploy.** `render.yaml` sets `dockerCommand` to `npm run deploy:prepare -w @hackrift/server && node server/dist/index.js`.
  If the sync fails the container exits and Render keeps the previous deploy live. Existing Render services pick this up on the next Blueprint sync.
  `preDeployCommand` is paid-plans-only, so the free-plan blueprint uses the start command instead (docs/DEPLOY.md, "Deploy steps: order matters").
- **Production runs with Mongoose `autoIndex: false`.** Previously indexes were built implicitly at every boot. Run the deploy step (above) or
  `npm run build -w @hackrift/server && npm run deploy:prepare -w @hackrift/server`; it is idempotent and safe on every deploy.
- `AUTH_RATE_LIMIT_WINDOW_MIN` is replaced by `AUTH_RATE_LIMIT_WINDOW_MS` (default 900000). `AUTH_RATE_LIMIT_MAX` is now optional (see Fixed).
- `db:sync-indexes` now runs the compiled script (`dist/`), so build first; `db:sync-indexes:dev` runs from TypeScript.

### Fixed

- **deploy:** index sync was missing from the deploy lifecycle. Added the fail-fast `deploy:prepare` step (per-model log lines, names the failing
  model/collection, non-zero exit). Also fixed a race where Mongoose `autoIndex` could mask a failed unique-index build and make the exit code flaky.
- **rate-limit:** `/auth/*` limit now defaults per `NODE_ENV` (development 100, test 1000, production 10); an explicit env var still wins. The smoke
  script prints a hint on a 429. Repeated local smoke runs no longer trip the limiter.
- **env:** `npm run dev` / `npm start` run an env check naming any missing required variable; new `npm run env:sync` appends keys that are new in
  `.env.example` without touching existing values. `.env.example` is regrouped into required and optional.
- **zod-dedupe:** the cross-package `ZodError` `instanceof` failure under vitest was caused by zod's dual ESM/CJS builds, not duplicate installs.
  Fixed with a vitest alias to the CJS entry and the error handler is a plain `instanceof` again. zod is also pinned via `overrides`, with a regression
  test and an `npm run check:deps` single-version check (runs in `npm test` and CI).

### Added

- `docs/MAINTENANCE.md`, `npm run check:deps`, `npm run env:check`, `npm run env:sync`.

## [1.5.0] - 2026-12-08

Phase 1.5 hardening (previously unversioned, packages were at 0.1.0): helmet, restricted CORS, rate limits, pino request logging, `select: false` on
secrets, `POST /swipes` with the weekly SGT quota, PDPA endpoints (`GET /me`, `DELETE /me`, `GET /me/data-export`), smoke/quota scripts, vitest
integration tests, ESLint/Prettier/husky, Dockerfile, Render blueprint, CI workflow, deploy docs.

## [0.1.0] - 2026-12-08

Phase 1 scaffold: monorepo (shared, server, mobile shell), Mongoose models, auth API, swipe quota service, Phase 2/3 stubs.
