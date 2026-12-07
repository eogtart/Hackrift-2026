# Chat protocol

REST for history and the match list, socket.io for everything real-time. Types live in `shared/src/schemas/chat.ts`.

## REST (`/api/v1`, Bearer access token)

| Method | Path                                      | Notes                                                                                                                                                                                                                      |
| ------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/matches`                                | Active matches, newest activity first (`lastMessageAt`, else match date). Each has the other user's `displayName`, `photo`, `university`, `lastMessagePreview`, `unreadCount`.                                             |
| GET    | `/matches/:matchId/messages?before&limit` | Newest first. `before` = message id (preferred, stable on timestamp ties) or ISO timestamp. `limit` 1..100, default 30. Response `{ messages, nextCursor }`; pass `nextCursor` as `before` for older pages (`null` = end). |

Non-members, unknown ids and unmatched pairs all get **404**, so match ids cannot be probed.

## Socket (same origin as the API, websocket transport)

Connect with `io(origin, { auth: { token: <access JWT> }, transports: ["websocket"] })`. Bad, missing or expired tokens and deleted accounts are
refused with `connect_error` whose `err.data.code` is `"UNAUTHORIZED"`; socket.io does **not** retry those, so refresh the token and call `connect()`
again. Each socket auto-joins `user:<userId>`.

| Client emits (payload, ack)                                     | Server behaviour                                                                                                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `joinRoom { matchId }` -> `{ok}`                                | Joins `room:<matchId>` only for participants of an **active** match; otherwise `{ ok:false, error:{ code:"NOT_FOUND" } }`. `leaveRoom` is the inverse. |
| `sendMessage { matchId, text, clientId? }` -> `{ ok, message }` | `text` trimmed, 1..2000 chars. Persists, bumps `lastMessageAt`/`lastMessagePreview`, emits `newMessage` (below).                                       |
| `markAsRead { matchId }` -> `{ ok, count }`                     | Marks messages the **other** user sent in that match as read and emits `messagesRead`. No event when `count` is 0.                                     |

Errors come back through the ack as `{ ok:false, error:{ code, message, details? } }` (`VALIDATION_ERROR`, `NOT_FOUND`, `INTERNAL_ERROR`). Acks are optional.

| Server emits   | To                                                                                               | Payload                                         |
| -------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `newMessage`   | `room:<matchId>`, `user:<receiverId>` and `user:<senderId>` (sender's other devices / chat list) | `MessageDto` (includes the sender's `clientId`) |
| `messagesRead` | `room:<matchId>`, `user:<senderOfThoseMessages>`, `user:<reader>`                                | `{ matchId, readerId, messageIds, readAt }`     |

A socket in several of those rooms still receives each event **once**. Clients should de-duplicate by message id anyway (the sender gets the ack
_and_ the event) and reconcile optimistic messages by `clientId`.

## Notes and limits

- Authentication happens at connect time. A connected socket stays connected after its access token expires; membership is re-checked on every event, and
  deleting an account disconnects its sockets.
- Deleting an account marks its matches `unmatched`: nobody can join or send, and history endpoints return 404.
- No per-user message rate limit yet (only the 16 KB socket payload cap and the 2000-character limit).
- Single server instance: rooms live in memory. Scaling out needs the socket.io Redis adapter.
