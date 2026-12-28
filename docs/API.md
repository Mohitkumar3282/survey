# API reference

Base path `/api/v1`. Send `Authorization: Bearer <accessToken>` unless noted.

Success: `{ "success": true, "data": …, "meta": { page, limit, total, pages } }`
Error: `{ "success": false, "error": { "message", "code", "details" } }`

List endpoints accept `page`, `limit` (max 100), `sort` (prefix `-` for descending). Dates are `YYYY-MM-DD` in India Standard Time. **A** = admin, **G** = agent.

## Authentication

| Method and path | Who | Notes |
|---|---|---|
| `POST /auth/login` | public | `{email, password, portal?}`; sets the refresh cookie |
| `POST /auth/refresh` | cookie | requires header `X-Requested-With: VyaparConnect`; rotates the token |
| `POST /auth/logout` | cookie | same header |
| `GET /auth/me` | A G | |
| `PATCH /auth/change-password` | A G | `{currentPassword, newPassword}` |

While a password is temporary, other endpoints return `403 PASSWORD_CHANGE_REQUIRED`.

## Agents

| Method and path | Who | Notes |
|---|---|---|
| `POST /agents` | A | `name, email, phone, temporaryPassword, dailyTarget, monthlyTarget`, optional profile fields, `assignedAreas[]`, `profilePhoto` |
| `GET /agents` | A | `search, status, area, online=true` |
| `GET /agents/:id`, `PATCH /agents/:id` | A | |
| `PATCH /agents/:id/status` | A | `{status: active\|inactive}` |
| `PATCH /agents/:id/reset-password` | A | `{temporaryPassword}` |
| `GET /agents/:id/performance` | A | |
| `GET /agents/me/performance` | G | |

## Surveys

| Method and path | Who | Notes |
|---|---|---|
| `POST /surveys` | G | creates a draft; `clientRequestId` is the idempotency key |
| `GET /surveys` | A | `search, status, agent, area, category, businessType, riskLevel, gpsStatus, flagged, suspicious, from, to` |
| `GET /surveys/my` | G | |
| `GET /surveys/:id` | A, owner | includes signed photo URLs |
| `PATCH /surveys/:id` | G owner | drafts and corrections only |
| `POST /surveys/:id/submit` | G owner | `{location:{lat,lng,accuracy,capturedAt}, sentAt}`; safe to retry |
| `PATCH /surveys/:id/verify` | A | `{action, reason?, duplicateOf?}`; actions: `approve, reject, request_correction, reopen, flag, unflag, mark_duplicate, not_duplicate` |
| `GET /surveys/:id/history` | A, owner | timeline |
| `DELETE /surveys/:id` | G (draft), A | admin: `{reason}`; removes personal data |
| `GET /surveys/directory` | A | approved, non-duplicate records; `view=map` |
| `GET /surveys/duplicates` | A | possible duplicates |

## Locations and attendance

| Method and path | Who | Notes |
|---|---|---|
| `POST /locations/update` | G on duty | `{lat,lng,accuracy,speed?,heading?,timestamp,sentAt?}` (ms) |
| `GET /locations/config` | G | tracking interval and duty state |
| `GET /locations/live` | A | |
| `GET /locations/:agentId/current` | A | |
| `GET /locations/:agentId/history?date=` | A | route, distance, survey points |
| `POST /attendance/check-in` | G | location body as above |
| `POST /attendance/check-out` | G | location optional |
| `GET /attendance` | A | `agent, date, month, from, to` |
| `GET /attendance/my` | G | |

## Areas

| Method and path | Who | Notes |
|---|---|---|
| `POST /areas` | A | `name, city, state, centerLat, centerLng, radius, polygon?` (`[[lat,lng]]`), targets, dates, priority, status, instructions, `assignedAgents[]` |
| `GET /areas` | A | `search, status`; includes progress |
| `GET /areas/my` | G | |
| `GET /areas/:id` | A, assigned G | |
| `PATCH /areas/:id`, `PATCH /areas/:id/assign` | A | assign: `{agentIds[]}` |
| `DELETE /areas/:id` | A | deactivates |

## Dashboards, reports and system

| Method and path | Who | Notes |
|---|---|---|
| `GET /dashboard/admin`, `GET /dashboard/agent` | A / G | |
| `GET /reports/surveys`, `/reports/agents`, `/reports/attendance` | A | |
| `GET /reports/export` | A | `type=surveys\|businesses\|suspicious\|suppliers\|agents\|attendance`, `format=csv\|xlsx`, `includeContacts=true` (audited; otherwise numbers are masked) |
| `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | A G | own only |
| `POST /uploads` | A G | multipart field `image`; JPEG/PNG/WebP, 5 MB |
| `GET /uploads/files/:id?exp&sig` | signed URL | local storage only |
| `GET /settings`, `PATCH /settings` | A | GPS thresholds, verification rules, retention |
| `GET /audit-logs` | A | `search, resourceId` |
| `GET /health` | public | |

## Socket.IO

Connect with `auth: { token: accessToken }`. The server disconnects the socket when the token expires or the account is deactivated.

| Event | Direction | Payload |
|---|---|---|
| `agent:location:update` | agent → server | as `POST /locations/update`; reply by acknowledgement |
| `agent:location:ack` | server → agent | `{ok, accepted, stored, error?, code?}` |
| `agent:duty:start`, `agent:duty:end` | agent → server, and server → admins and agent | location → `{agentId, at}` |
| `agent:online`, `agent:offline` | server → admins | `{agentId, reason?}` |
| `admin:location:update` | server → admins | `{agentId, lat, lng, accuracy, lastSeen, …}` |
| `survey:submitted` | server → admins | summary |
| `survey:verified` | server → admins and owner | `{_id, status}` |
| `notification:new` | server → recipient | notification |
