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
JWT bearer authentication is held in memory; reload requires sign-in. The backend scopes all incident queries to the authenticated user.

## API
GET /api/health
POST /api/auth/register
POST /api/auth/login
GET /api/incidents
POST /api/incidents
PATCH /api/incidents/:id/status

SLA policy (demo): critical 4h, high 8h, medium 24h, low 72h. Reopened incidents retain the original deadline.
