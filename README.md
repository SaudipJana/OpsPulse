# OpsPulse

**Service monitoring and incident management, in one operations workspace.**

[![CI](https://github.com/SaudipJana/OpsPulse/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/SaudipJana/OpsPulse/actions/workflows/ci.yml)
![MERN](https://img.shields.io/badge/Stack-MERN-3159cb)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933)
![React](https://img.shields.io/badge/React-19-087ea4)
![Code0](https://img.shields.io/badge/Code0-6%20recorded%20activities-3159cb)

OpsPulse is a full-stack MERN application built for the **Frigga Cloud Labs Software Developer Intern technical assessment**. It helps developers monitor public HTTPS services, detect endpoint failures, manage incidents and track service-level agreement (SLA) deadlines.

Instead of repeatedly checking websites manually or tracking incidents in spreadsheets, developers can manage service availability and incident resolution from a single workspace.

[Features](#features) · [Architecture](#architecture) · [Quick start](#quick-start) · [Demonstration](#demonstration) · [Testing](#testing) · [Code0 experience](#code0-development-experience)

## Features

**Signature feature: [Incident Black Box](#incident-black-box)** — replay the captured evidence behind an outage and download a deterministic postmortem.

| Workspace | Capabilities |
| --- | --- |
| Overview | Active and critical incidents, active SLA breaches, resolved incidents, live service health and recent incidents |
| Incidents | Report, search, filter, investigate, resolve, close and reopen incidents; view activity timelines, resolution notes and captured incident evidence |
| Service monitors | Enter a public HTTPS URL, schedule checks, check manually, edit, pause, resume or remove monitors; separate live and demo views |
| Analytics | Severity distribution, mean time to resolve (MTTR), and percentage resolved within SLA |
| Authentication | Registration, sign-in, bcrypt password hashing, JWT authentication and account-scoped data |

### Automated monitoring

- Scheduled checks approximately every minute, with manual checks subject to a five-second cooldown.
- Actual HTTP response codes, measured check duration, outcome history and response-time charts.
- Automatic incident creation after two confirmed failed checks, with duplicate prevention and automatic resolution on a successful check.
- Up to three HTTPS redirects, with independent target validation and DNS pinning for every hop.
- Inconclusive access restrictions are distinguished from confirmed failures.
- Deterministic demo mode simulates outages and recovery without contacting external services.

### Incident Black Box

When a new automated outage incident is created, OpsPulse copies up to 10 pre-outage checks and the available outage samples into a private incident evidence record. Subsequent checks are appended until a successful check is observed.

- Open an automated incident and select **Open Incident Black Box**.
- Inspect the first observed failure, detection delay, observed failure-to-recovery interval, confirmed failure count and peak captured duration.
- Review Intelligent Incident Analysis: latency outliers are compared with at least five successful pre-outage checks using `median + max(3 × MAD, 50% of median, 1 ms)`. The report shows the sample count, median, median absolute deviation, exact threshold and each measured outlier.
- Flapping is reported only with at least six confirmed health checks and four or more healthy/unhealthy transitions. Inconclusive restricted responses are excluded from transitions.
- Failure classifications include observed DNS failures, HTTP 5xx responses, timeouts, network/TLS errors and restricted responses, with their recorded codes/reasons and evidence-linked investigation suggestions.
- Replay retained health checks and incident activity using a timeline slider. Live checks include a measured-duration graph; simulated checks never claim real latency.
- Download an evidence-based Markdown postmortem with detected patterns, supporting samples, threshold calculations, suggested investigation steps, resolution notes and limitations.
- Evidence survives monitor history rollover, endpoint changes and monitor deletion. The latest 120 outage samples are retained, with cumulative captured counts and peak duration; omitted samples and detected gaps are disclosed.
- Recovery is based on an actual successful check, not merely a manual incident status change. Findings are deterministic and do not claim to identify the underlying root cause.
- Latency anomaly detection is unavailable for demo monitors or fewer than five successful baseline measurements. Flapping requires six confirmed checks; reports disclose insufficient samples rather than infer a pattern. Demo failures are labeled simulated; restricted responses neither prove failure nor recovery.

Evidence capture applies to newly generated automated incidents; older incidents and manual reports are not retroactively assigned fabricated samples. No external AI service is required.

### Incident lifecycle and SLA

| Severity | SLA deadline |
| --- | ---: |
| Critical | 4 hours |
| High | 8 hours |
| Medium | 24 hours |
| Low | 72 hours |

Incidents progress through open, investigating, resolved and closed states according to validated transitions. Resolution notes are required for manual resolution. The scheduler automatically marks overdue unresolved incidents as escalated and records a timestamped activity event without repeatedly escalating the same incident. Reopened incidents retain their original SLA deadline.

### User experience

The interface uses separate navigable pages, responsive dashboard cards, keyboard-accessible native dialogs, confirmation prompts, toast notifications, skeleton loading states and subtle transitions. A reusable polling hook avoids overlapping background reads, cancels stale requests on navigation and retains visible data during refreshes. A page-level error boundary provides recovery from rendering errors.

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 6, Lucide React, CSS |
| Backend | Node.js 20+, Express 5 |
| Database | MongoDB, Mongoose 8 |
| Security and validation | JWT, bcryptjs, Zod, Helmet, express-rate-limit |
| Testing | Node.js test runner, isolated MongoDB integration tests |
| Automation | GitHub Actions |
| AI-assisted development | Code0 VS Code extension, ChatGPT |

## Architecture

```mermaid
flowchart LR
    UI["React workspace"] -->|"JSON API / JWT"| API["Express routes"]
    API --> CTRL["Controllers and middleware"]
    CTRL --> DB[("MongoDB")]
    API --> MON["Monitoring service"]
    JOB["Node scheduler"] --> MON
    MON --> CHECK["HTTPS check / demo"]
    CHECK --> MON
    MON --> DB
    MON --> INCIDENT["Outage lifecycle"]
    JOB --> SLA["SLA escalation"]
    INCIDENT --> DB
    SLA --> DB
```

The browser communicates with an Express JSON API. Authentication and incident handlers are separated into controllers, with reusable middleware for JWT validation and HTTP errors. MongoDB stores users, incidents and monitors. A single backend scheduler performs health checks and SLA escalation independently of the browser.

### Repository structure

```text
OpsPulse/
├── client/
│   └── src/
│       ├── components/           # Monitor cards, charts, dialogs and feedback
│       ├── hooks/                # Shared API requests and polling
│       ├── Workspace.jsx         # Sidebar and page navigation
│       ├── OverviewPage.jsx
│       ├── IncidentsPage.jsx
│       ├── MonitorPanel.jsx
│       ├── IncidentAnalytics.jsx
│       ├── api.js
│       ├── session.js
│       ├── main.jsx
│       └── styles.css
├── server/
│   ├── src/
│   │   ├── controllers/          # Authentication and incident handlers
│   │   ├── routes/               # Express API routes
│   │   ├── middleware/           # Authentication, validation and errors
│   │   ├── monitoring/           # Health checks, scheduler and monitor API
│   │   ├── models.js
│   │   ├── domain.js
│   │   ├── app.js
│   │   └── index.js
│   ├── test/
│   └── .env.example
├── .code0/tasks/                 # Recorded Code0 development activities
├── .github/workflows/ci.yml
├── docs/
└── README.md
```

## Quick start

### Prerequisites

- Node.js 20 or newer (Node.js 22 recommended; used in CI)
- npm and Git
- MongoDB Atlas or a running local MongoDB instance

### 1. Clone and install

```bash
git clone https://github.com/SaudipJana/OpsPulse.git
cd OpsPulse
npm install --prefix server
npm install --prefix client
```

### 2. Configure the backend

Copy `server/.env.example` to `server/.env`.

PowerShell:

```powershell
Copy-Item server/.env.example server/.env
```

macOS/Linux:

```bash
cp server/.env.example server/.env
```

Generate a unique JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Edit the new `server/.env` file:

```dotenv
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/opspulse
JWT_SECRET=replace-with-your-generated-secret
CLIENT_ORIGIN=http://localhost:5173
MONITOR_RESTRICT_TARGETS=false
MONITOR_ALLOWED_URLS=https://example.com/
```

| Variable | Purpose |
| --- | --- |
| MONGODB_URI | Local or Atlas MongoDB connection string; include a database name |
| JWT_SECRET | Unique random secret, at least 32 characters |
| PORT | Backend port (5000 by default) |
| CLIENT_ORIGIN | Allowed frontend origin |
| MONITOR_RESTRICT_TARGETS | Set to true to enforce the exact URL allowlist |
| MONITOR_ALLOWED_URLS | Comma-separated approved HTTPS URLs for restricted mode |

For Atlas, use your own database credentials and authorize your development machine's IP address. Never commit `.env`, database credentials or secret-bearing endpoint URLs. Keep the same database name when restarting the backend.

### 3. Start the application

From the repository root, open two terminals:

**Terminal 1 — backend**

```bash
npm run dev --prefix server
```

**Terminal 2 — frontend**

```bash
npm run dev --prefix client
```

- Frontend: http://localhost:5173
- API health check: http://localhost:5000/api/health

Create an account to begin. The Vite development proxy forwards API requests to the backend.

## Demonstration

### Reproduce an outage safely

1. Register and sign in.
2. Open **Service monitors**, select **Demo monitors**, and click **Add monitor**.
3. Create a monitor named Checkout API using Demo simulation mode.
4. Click **Check now** to establish a successful sample.
5. Select **Simulate failure**, then perform two checks at least five seconds apart (or let the scheduler run).
6. Open **Incidents** and inspect the automatically created incident, SLA deadline and activity timeline. Further failed checks should not create duplicates.
7. Return to the monitor, choose **Simulate recovery**, and check again after the cooldown. The linked active incident should resolve.
8. Open the recovered incident, select **Open Incident Black Box**, replay the evidence and download the postmortem.
9. Open **Analytics** to inspect incident severity and resolution metrics.

### Check a live endpoint

In the Live monitors view, create a monitor with a public HTTPS URL you are authorized to monitor, such as `https://example.com/`. A hostname without a scheme is normalized to HTTPS. No environment changes are required in default monitoring mode.

| Result | Interpretation |
| --- | --- |
| HTTP 2xx | Operational |
| Supported HTTPS redirect | Follow and validate the next destination, up to three hops |
| HTTP 401, 403, 407, 429 or 451 | Restricted; availability unconfirmed |
| HTTP 404, 5xx, DNS failure or timeout | Failed endpoint check |
| Two confirmed failures | Down; an incident is created |
| Successful check following an outage | Recovery; linked active incident resolves |

Restricted checks do not count as confirmed failures or prove recovery. A failed endpoint check does not necessarily mean an entire website is offline.

### Screenshots and live demo

This repository includes a reproducible demonstration workflow above. Screenshots or a recording from the final running application have not yet been added. No hosted deployment is claimed.

## API reference

All incident and monitor endpoints require a JWT bearer token. Authentication endpoints enforce rate limits.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | /api/health | API health |
| POST | /api/auth/register | Create account |
| POST | /api/auth/login | Obtain JWT |
| GET | /api/auth/me | Validate session |
| GET | /api/incidents | List owned incidents |
| POST | /api/incidents | Create incident |
| PATCH | /api/incidents/:id/status | Update incident status |
| GET | /api/incidents/:id/black-box | Retrieve an owned incident's evidence and postmortem |
| GET | /api/monitors | List owned monitors and statistics |
| POST | /api/monitors | Create live or demo monitor |
| PATCH | /api/monitors/:id | Edit name, target or paused state |
| POST | /api/monitors/:id/check | Request immediate check |
| PATCH | /api/monitors/:id/demo | Set simulated result |
| DELETE | /api/monitors/:id | Remove monitor; retain incidents |
| GET | /api/monitors/targets | Legacy operator allowlist endpoint |

See [setup and API documentation](docs/setup.md) for configuration and request details.

## Testing

### Run locally

From the repository root:

```bash
npm test --prefix server
npm test --prefix client
npm run build --prefix client
```

The database integration test requires `TEST_MONGODB_URI` pointing to a disposable MongoDB instance. It creates and drops a uniquely named test database. Without this variable, the integration test is skipped. Never use production credentials for test runs.

### Verified automated results

The [verified CI run on main after merging Code0 Intelligent Incident Analysis](https://github.com/SaudipJana/OpsPulse/actions/runs/49251225063) on December 14, 2026 recorded:

| Check | Result |
| --- | --- |
| Backend tests, including MongoDB integration | 37 passed |
| Frontend tests | 2 passed |
| Total | **39 passed, 0 failed, 0 skipped** |
| Frontend production build | Passed |

Test coverage includes incident transitions, SLA escalation, account isolation, monitor configuration, repeated outages, DNS protection, redirect safety, restricted responses, bounded incident evidence, postmortem generation, owner-only evidence access, evidence persistence after monitor deletion and analytics calculations.

The Intelligent Incident Analysis implementation was locally verified on 2026-12-14: server tests **36 passed, 1 skipped, 0 failed** (the `TEST_MONGODB_URI` integration test was skipped because the variable was unset); client tests **2 passed, 0 failed**; the production build succeeded with **1,587 modules transformed**. The local integration test was not run and no database was accessed during that local test run. The subsequent GitHub Actions run on main passed all 37 backend tests, including isolated MongoDB integration, and both frontend tests.

GitHub Actions runs the backend tests with an isolated MongoDB service and checks the frontend tests and build. These results are automated evidence, not a claim that every browser interaction has been manually tested. Use the [manual test checklist](docs/test-checklist.md) for browser verification.

## Code0 development experience

The VS Code Code0 extension was used for six recorded activities. Five core assessment examples are controller refactoring, monitoring security regression tests, SLA escalation, API regression coverage and Intelligent Incident Analysis. Frontend usability is documented as supplementary work. All six original task records remain available.

| Activity | Outcome | Evidence |
| --- | --- | --- |
| Controller refactoring | Extracted authentication and incident handlers from route modules | [Task 1](.code0/tasks/6b1e61e8a25f3964b64a4768.md) |
| Monitoring security review | Added regression tests for prohibited DNS answers, timeout handling and DNS pinning | [Task 2](.code0/tasks/6b1e629f64032c3550535f11.md) |
| SLA escalation | Added duplicate-safe escalation, scheduler integration, dashboard indicators and tests | [Task 3](.code0/tasks/6b1e67aa64032c355053614e.md) |
| API regression coverage | Extended authentication, ownership, repeated outage and recovery tests | [Task 4](.code0/tasks/6b1e69dfa25f3964b64a4aae.md) |
| Frontend usability (supplementary) | Improved responsive controls, loading states, form feedback and accessibility | [Task 5](.code0/tasks/6b1e6baca25f3964b64a4bb7.md) |
| Intelligent incident analysis | Added explainable latency anomaly, flapping and evidence-based failure analysis to Black Box reports and downloads | [Task 6](.code0/tasks/6b1fae6bd7eb80308e12cd30.md) |

The Intelligent Incident Analysis contribution is preserved in [original Code0 implementation commit `402c9ee`](https://github.com/SaudipJana/OpsPulse/commit/402c9eed360e5803ffa46bf7c7de71e5e0afea03), merged into main by [merge commit `4198e34`](https://github.com/SaudipJana/OpsPulse/commit/4198e34f7b35c71b5f507354d13f187baf1a6ad2). The implementation changed eight files, adding 254 lines and seven unit tests, plus integration assertions. See the [branch CI](https://github.com/SaudipJana/OpsPulse/actions/runs/49250853994) and [main CI](https://github.com/SaudipJana/OpsPulse/actions/runs/49251225063). The commit is authored by the repository owner; the Code0 task record documents the tool-assisted work, rather than implying a separate GitHub contributor account.

The initial Code0 CI run identified a regression test that incorrectly expected target editing to succeed during an active second outage. The test sequence was corrected with ChatGPT assistance while retaining the production conflict protection. See [PR #7](https://github.com/SaudipJana/OpsPulse/pull/7).

ChatGPT also assisted with initial scaffolding, monitoring, analytics, later frontend refinements, Incident Black Box implementation, tests and documentation. The [development log](docs/development-log.md) records the evidence and distinguishes tool-assisted changes, automated checks and independent candidate verification. Personal verification notes should reflect actual review and observed results.

## Security and limitations

- Account-owned data is scoped by authenticated user; requests are validated and write operations are rate-limited.
- Passwords are hashed with bcrypt. JWT sessions are stored in sessionStorage for the current tab with a two-hour expiration.
- Live monitoring accepts public DNS hostnames over HTTPS on port 443. IP literals, private and special-purpose IPv4 answers, IPv6, URL credentials and fragments are rejected. Each redirect is independently validated and pinned to an approved DNS result.
- Public deployments should enforce the optional strict allowlist and outbound network restrictions. This application is not a production paging system.
- Scheduling is single-process and approximate; the backend must remain running. There is no distributed scheduler or shared-team RBAC.
- Up to 10 monitors per account, 100 retained check samples per monitor, and 200 recent incidents in incident analytics.
- Success rate is the ratio of confirmed successful retained checks, not time-weighted uptime. Newly recorded inconclusive samples are excluded; older samples retain their original classification.
- Demo results have no measured network latency and do not contribute to live monitor metrics. Incident analytics include demo incidents.
- Pausing preserves history and existing incidents. Target changes reset history and require no active linked incidents. Removing a monitor retains incident records.
- MTTR measures creation to most recent resolution; open incidents are excluded from resolution metrics.

## Documentation

- [Setup, API and deployment guidance](docs/setup.md)
- [Manual testing checklist](docs/test-checklist.md)
- [AI-assisted development and Code0 log](docs/development-log.md)
- [GitHub Actions](https://github.com/SaudipJana/OpsPulse/actions)

---

Built as a practical MERN technical assessment for Frigga Cloud Labs.
