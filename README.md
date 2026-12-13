# OpsPulse

OpsPulse is a MERN application for reporting technical incidents, tracking SLA deadlines, and detecting service outages through scheduled health checks. It is designed as a small operations workspace for developers.

## Features
- Register/sign in with JWT authentication; bcrypt password hashing.
- Create manual incidents, search/filter, change status, record resolution and audit timeline.
- Severity-based SLA deadlines (4/8/24/72 hours), with automatic escalation and a timestamped activity entry for overdue unresolved incidents.
- Monitor user-entered public HTTPS services with a roughly one-minute background schedule, manual checks, status history and measured response time.
- Open one automated incident after two confirmed failed checks; resolve it on a successful check. Restricted responses (401/403/407/429/451) do not count as failures or prove recovery.
- Deterministic demo mode for simulating failures/recovery without network requests.
- Separate Overview, Incidents, Service monitors and Analytics pages.
- Dashboard with recent check success rates, latency trend, incident counts, severity breakdown, mean time to resolve (MTTR), and SLA compliance.
- Edit, pause, resume and remove service monitors. Target changes reset check history and require any active linked incidents to be resolved first.
- Account-scoped API authorization, request validation, error handling, rate limiting, and public-address DNS validation and optional server-controlled endpoint allowlist.

## Technology
MongoDB (Mongoose), Express, React (Vite), Node.js 20+, Zod, bcryptjs, JWT, Lucide React, CSS and Node's test runner.

## Architecture
```mermaid
flowchart LR
  UI[React dashboard] --> API[Express API]
  API --> DB[(MongoDB)]
  Scheduler[Node scheduler] --> Monitor[Health check service]
  API --> Monitor
  Monitor --> Endpoint[Public HTTPS endpoint or demo]
  Monitor --> DB
  Monitor --> Incident[Incident lifecycle]
  Incident --> DB
```

```text
client/src/           React dashboard, monitor panel, API wrapper
server/src/           Express composition, models, validation, startup
server/src/routes/    Authentication and incident endpoints
server/src/controllers/ Authentication and incident handlers
server/src/middleware/ JWT verification, validation and HTTP errors
server/src/monitoring/ Health check logic, scheduler, monitor routes
server/test/          Unit and database integration tests
docs/                 Setup, test checklist and AI development log
```

## Run locally
Requirements: Node.js 20+ (22 recommended), npm, MongoDB Atlas or a local MongoDB instance.

```bash
git clone https://github.com/SaudipJana/OpsPulse.git
cd OpsPulse/server
npm install
```

Copy `.env.example` to `.env`, configure MONGODB_URI, and generate a random JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```
Set JWT_SECRET to the output. Never commit .env. Keep the same database name in MONGODB_URI across restarts; omitting the name may select a different database. Check the startup log for the selected database. By default, users enter public HTTPS URLs directly. For a restricted deployment set MONITOR_RESTRICT_TARGETS=true and MONITOR_ALLOWED_URLS to a comma-separated list of approved exact URLs. Start backend:
```bash
npm run dev
```
In another terminal from the repository root:
```bash
cd client
npm install
npm run dev
```
Visit http://localhost:5173. Backend health endpoint: http://localhost:5000/api/health.

## Demonstration
1. Register an account and open Service monitors.
2. Add a monitor with Demo target and click Check now.
3. Click Simulate failure; perform two checks at least five seconds apart (or wait for scheduled checks).
4. View the auto-generated incident and SLA in the incident overview. Additional failed checks must not duplicate it.
5. Click Simulate recovery and run a check after cooldown; the automated incident is resolved.
6. Add a real public HTTPS endpoint to view response time and actual HTTP results.

Live monitoring is the default in the form; enter the actual endpoint URL explicitly. Demo results are excluded from live dashboard statistics, are labeled simulated and have no measured latency. No environment changes are needed for a new public website in default mode. Only monitor endpoints you are authorized to check. Removing a monitor deletes its check history but retains associated incidents. Actual screenshots or video must be captured from a running application and added here before submission; none are claimed yet.

## Test
```bash
cd server
npm test
```
Set TEST_MONGODB_URI to a disposable test MongoDB instance to run database integration tests (creates and drops a uniquely named test database). Otherwise integration tests skip. Run `npm test` and `npm run build` from client. GitHub Actions is configured for both checks using a separate MongoDB service. See [test checklist](docs/test-checklist.md) for manual verification. A workflow configuration is not proof that checks passed.

## Security and limitations
Public DNS hostnames over HTTPS on port 443 are accepted; IP literals, private/special-purpose IPv4 answers, IPv6 and URL credentials are not supported. Up to three HTTPS redirects are followed, with independent URL validation and DNS pinning at each hop. Restricted allowlist mode also applies to redirect targets. Optional strict allowlisting is recommended for public deployments. DNS results are pinned to the connection. Never enter URLs containing secret tokens. Production deployments also need outbound network restrictions. Single-process scheduler, approximate cadence, up to 100 retained samples per monitor, up to 200 recent incidents, no shared-team RBAC, and tab-scoped browser sessions (two-hour JWT lifetime). Monitor metrics are sample-based, not time-weighted uptime. Confirmed success rate excludes newly recorded inconclusive checks; old samples retain their original classification. Restricted checks preserve the existing failure count and outage identity. HTTP 404 is an endpoint failure, not proof that an entire website is offline. Live and demo monitors have separate views. Paused monitors retain history and do not run checks; pausing does not resolve existing incidents. Incident analytics cover the latest 200 incidents including demo incidents. MTTR uses creation to latest resolution. Do not use this as a production paging system.

## AI development experience
ChatGPT assisted with the initial scaffold, monitoring implementation and subsequent improvements. Code0 was used for five recorded activities: controller extraction, monitoring security regression tests, automatic SLA escalation, additional API regression tests and frontend usability improvements. The [development log](docs/development-log.md) links the actual Code0 task records and commits, describes the resulting changes, and distinguishes automated checks from the candidate's independent manual verification.

## Documentation
[Setup and API](docs/setup.md) · [Testing checklist](docs/test-checklist.md) · [AI development log](docs/development-log.md)
