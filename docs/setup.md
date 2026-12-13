# OpsPulse setup

## Requirements
Node.js 20+, npm, and MongoDB (local or Atlas).

## Backend
From the repository root:
```sh
cd server
npm install
```
Copy .env.example to .env, set MONGODB_URI and a unique random JWT_SECRET of at least 32 characters. Start MongoDB if local.
```sh
npm run dev
```

## Frontend
In a second terminal from the root:
```sh
cd client
npm install
npm run dev
```
Open http://localhost:5173. The Vite development proxy routes /api to port 5000.

## Testing
From server: npm test. From client: npm test and npm run build.
Manual checks: register, login, create an incident, investigate, resolve with notes, close, reopen, reject invalid status changes, and verify a second account cannot access the first account's incidents. Record actual results before submission.

## Architecture
React UI → Vite proxy / Express JSON API → Mongoose → MongoDB.
JWT bearer authentication is kept in sessionStorage for the current browser tab, including reloads, until logout or token expiration (two hours). Closing the tab normally clears it. The backend scopes all incident queries to the authenticated user.

## API
GET /api/health
POST /api/auth/register
POST /api/auth/login
GET /api/auth/me — validate current session
GET /api/incidents
POST /api/incidents
PATCH /api/incidents/:id/status
GET /api/incidents/:id/black-box — owner-only captured evidence and deterministic postmortem; returns available:false for manual and older incidents without evidence

SLA policy (demo): critical 4h, high 8h, medium 24h, low 72h. Reopened incidents retain the original deadline.

## Monitoring API (JWT required)
- GET /api/monitors/targets — operator allowlist options (legacy endpoint; free-entry form does not use it)
- GET /api/monitors — list account-owned monitors with statistics
- POST /api/monitors — {name, target}; target is demo or a public HTTPS hostname/URL
- POST /api/monitors/:id/check — run an immediate check (five-second cooldown; returns current state during cooldown)
- PATCH /api/monitors/:id/demo — {healthy: true/false}; only for demo targets

- PATCH /api/monitors/:id — update {name?, target?, paused?}; target changes reset checks and require no active linked incident
- DELETE /api/monitors/:id — remove an owned monitor and check history; retains incidents

For live monitoring, type a public HTTPS hostname or URL directly into the form. For restricted deployments set MONITOR_RESTRICT_TARGETS=true and MONITOR_ALLOWED_URLS=https://example.com/,https://www.google.com/ in server/.env, then restart. Demo monitor names are labels only; demo checks do not contact websites.

Scheduler scans every ten seconds and checks services due for a check (at least sixty seconds since last check). It runs in the backend process only. Two confirmed failures create an incident with a stable outage key. The incident captures up to 10 pre-outage checks and retains up to 120 recent outage samples separately from monitor history. Restricted responses do not count toward failures or confirm recovery. Recovery resolves the associated active incident. Success rates cover the retained samples only. Paused monitors are excluded from scheduling and reject manual checks; they retain history and active incidents. Resume restarts normal scheduling.

## Deployment guidance
Run a single always-on backend process with MongoDB Atlas. Set CLIENT_ORIGIN to the exact frontend origin. Build the frontend with VITE_API_URL pointing to your backend's /api (e.g. https://your-api.example.com/api). Configure HTTPS, a secure JWT_SECRET, Atlas IP allowlist, and outbound network restrictions. Sleeping/free-tier instances cannot guarantee uninterrupted checks. No deployment is currently claimed.

If an existing login fails, verify the database name printed at backend startup and look for the registered email in that database's users collection. Do not reset or delete existing data. The MongoDB database user's password is not an OpsPulse account password.
