# Production deployment

Recommended layout, both on one domain so the refresh cookie stays first-party:

- `https://app.example.com` – static frontend
- `https://api.example.com` – API and Socket.IO
- MongoDB Atlas
- Cloudinary for photographs

HTTPS is required: browsers refuse GPS on plain HTTP.

## 1. Database

Create an Atlas cluster, a database user with read/write access to one database only, and restrict network access to your API host. Enable backups. Indexes are created at API start-up.

## 2. Backend

Environment variables:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Atlas connection string |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | two different random strings, 32+ characters (start-up fails otherwise) |
| `FRONTEND_URL` | `https://app.example.com` |
| `CLOUDINARY_CLOUD_NAME`, `_API_KEY`, `_API_SECRET` | required on hosts with temporary disks |
| `TRUST_PROXY` | `1` behind one reverse proxy or platform load balancer |
| `COOKIE_SAMESITE` | `lax`. Use `none` only if frontend and API are on unrelated domains; some browsers then block the cookie |

Run with the included Dockerfile:

```bash
cd backend
docker build -t vyapar-api .
docker run -p 5000:5000 --env-file .env.production vyapar-api
```

or directly: `npm ci --omit=dev && npm start`. Then create the admin once with `ADMIN_EMAIL` and `ADMIN_PASSWORD` set: `npm run seed:admin`, and remove `ADMIN_PASSWORD` afterwards.

The reverse proxy must forward WebSocket upgrades. For nginx:

```nginx
location / {
  proxy_pass http://127.0.0.1:5000;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  client_max_body_size 6m;
}
```

**Run a single API instance.** Online presence, socket rooms, rate limits and background jobs are held in process memory. Scaling out needs a Socket.IO Redis adapter, a shared rate-limit store and a single job runner.

Local photo storage (no Cloudinary) needs a persistent volume at `UPLOAD_DIR`.

## 3. Frontend

Set the variables before building; they are compiled into the bundle and are public.

```bash
VITE_API_URL=https://api.example.com/api/v1
VITE_SOCKET_URL=https://api.example.com
VITE_APP_NAME=Vyapar Connect India
npm ci && npm run build
```

Publish `dist/` to any static host with a fallback to `index.html` (`public/_redirects` covers Netlify and Cloudflare Pages; `vercel.json` covers Vercel). Do not cache `sw.js` or `index.html` for long.

## 4. Before going live

- OpenStreetMap's public tile servers have a [usage policy](https://operations.osmfoundation.org/policies/tiles/) and no uptime guarantee. For regular use, switch the tile URL in `frontend/src/components/common/MapView.jsx` to a commercial or self-hosted provider.
- `REVERSE_GEOCODE_URL` sends agent coordinates to a third party; enable it only if your privacy notice covers that.
- Replace the placeholder contact email on the landing page.
- Have the privacy notice, consent wording and retention period reviewed.
- Test on the actual Android and iOS phones agents will use, outdoors.
