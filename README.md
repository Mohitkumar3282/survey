# Vyapar Connect India

*Connecting Local Businesses, Empowering India's Growth.*

A MERN application for field business surveys: agents collect shop data on their phones, administrators manage agents and areas, watch duty-time GPS locations, verify surveys and analyse the results.

- `frontend/` – React (Vite), Tailwind CSS, Redux Toolkit, React Router, React Hook Form, Leaflet, Recharts, Socket.IO client, PWA
- `backend/` – Node.js, Express 5, MongoDB (Mongoose), Socket.IO, JWT with rotating refresh tokens, Zod
- [docs/API.md](docs/API.md) – REST and socket reference
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) – production setup

## Requirements

- Node.js 22 or newer
- MongoDB 6+ (local or Atlas), **or** nothing: `npm run db:dev` downloads and runs a local MongoDB for development (about 600 MB the first time)

## Local setup

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env        # fill in secrets, ADMIN_EMAIL and ADMIN_PASSWORD
npm run db:dev              # terminal 1: skip if you have your own MongoDB (set MONGODB_URI)
npm run seed:admin          # terminal 2: creates the first admin (safe to re-run)
npm run dev                 # API on http://localhost:5000

# 2. Frontend (terminal 3)
cd frontend
npm install
cp .env.example .env
npm run dev                 # http://localhost:5173
```

Generate each JWT secret with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

If port 5173 is busy, Vite picks the next one (5174, …). Add that origin to `FRONTEND_URL` in `backend/.env` (comma separated), or the browser will be blocked by CORS.

The development database is pinned to MongoDB 7.0 (`config.mongodbMemoryServer` in `backend/package.json`) because newer binaries do not start on Windows 10.

## First run

1. Sign in at `/admin/login` with the seeded account.
2. **Area Management → Create area**: click the map to set the centre and radius, or draw a polygon.
3. **Manage Agents → Add agent**: assign the area and share the temporary password.
4. The agent signs in at `/agent/login`, sets a new password, taps **Start Duty** and **Start New Survey**.
5. The admin follows the agent under **Live Agent Tracking** and reviews the survey under **Survey Verification**.

## Testing on a phone

Browsers allow GPS only on HTTPS or `localhost`, so opening `http://<your-pc-ip>:5173` on a phone will not get a location. Deploy to HTTPS, or use an HTTPS tunnel for both frontend and API and set `VITE_API_URL`, `VITE_SOCKET_URL` and `FRONTEND_URL` to match.

The installable app and offline start-up work in the production build (`npm run build && npm run preview`), not in `npm run dev`.

## Commands

| Folder | Command | Purpose |
|---|---|---|
| backend | `npm test` | API, permission, GPS verification, socket and report tests against a real MongoDB |
| backend | `npm run lint` | Lint |
| frontend | `npm test` | Location freshness rule |
| frontend | `npm run lint` / `npm run build` | Lint / production build |

## GPS and verification: what to expect

- Browser GPS comes from the device and **can be spoofed**. Risk scores are prompts for human review, never proof of fraud.
- Tracking runs only while the agent's app is open in the foreground with the screen on. There is **no** background tracking when the browser is closed or the phone is locked; the admin map then shows the agent as delayed (yellow) and later stale (red).
- A survey captured offline is flagged and marked *Offline, unverified*. A new GPS fix is always taken at submission.
- A native app can reuse the same API (`POST /api/v1/locations/update` or the socket events) to add background tracking.

## Privacy

Agents are told that location is shared only during duty. A privacy notice is read to the owner and consent is recorded. No Aadhaar, PAN or banking details are collected. Administrators can remove personal data from a record; location history is deleted after the retention period set under **Settings**. Have the notice, retention period and processes reviewed against the Digital Personal Data Protection Act, 2023 before real use — this software does not by itself make you compliant.

Before going live, replace the placeholder contact address on the landing page (`frontend/src/pages/Landing.jsx`).
