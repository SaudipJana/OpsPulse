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
From server: npm test. From client: npm run build.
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
GET /api/incidents/analytics — severity/status counts, SLA breaches, active overdue and MTTR over latest 200 incidents
POST /api/incidents
PATCH /api/incidents/:id/status

SLA policy (demo): critical 4h, high 8h, medium 24h, low 72h. Reopened incidents retain the original deadline.

## Monitoring API (JWT required)
- GET /api/monitors/targets — allowed target options
- GET /api/monitors — list account-owned monitors with statistics
- POST /api/monitors — {name, target}; target is demo or an exact allowlisted HTTPS URL
- POST /api/monitors/:id/check — run an immediate check (five-second cooldown; returns current state during cooldown)
- PATCH /api/monitors/:id/demo — {healthy: true/false}; only for demo targets

- PATCH /api/monitors/:id — change name and/or paused boolean; target cannot be changed
- DELETE /api/monitors/:id — remove an owned monitor and check history; retains incidents

For live monitoring, set e.g. MONITOR_ALLOWED_URLS=https://example.com/,https://www.google.com/ in server/.env, restart the backend, and select the actual URL in the form. Demo monitor names are labels only; demo checks do not contact websites.

Scheduler scans every ten seconds and checks services due for a check (at least sixty seconds since last check). It runs in the backend process only. Two consecutive failures create an incident with a stable outage key. Recovery resolves the associated active incident. Success rates cover the retained samples only.

## Deployment guidance
Run a single always-on backend process with MongoDB Atlas. Set CLIENT_ORIGIN to the exact frontend origin. Build the frontend with VITE_API_URL pointing to your backend's /api (e.g. https://your-api.example.com/api). Configure HTTPS, a secure JWT_SECRET, Atlas IP allowlist, and outbound network restrictions. Sleeping/free-tier instances cannot guarantee uninterrupted checks. No deployment is currently claimed.

If an existing login fails, verify the database name printed at backend startup and look for the registered email in that database's users collection. Do not reset or delete existing data. The MongoDB database user's password is not an OpsPulse account password.

Paused monitors skip scheduled and manual checks. Resuming makes a monitor immediately due; existing outage state and check history are preserved. Analytics include demo incidents; MTTR is elapsed creation-to-latest-resolution time.
