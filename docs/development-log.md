# Development log

## AI assistance disclosure

ChatGPT assisted with the initial MERN scaffold, monitoring, analytics, monitor controls, route refactor, documentation and test code. Code0 was subsequently used through the VS Code extension. The following six activities are supported by Code0 task records and repository changes. For the assessment's three-to-five activity requirement, the five core examples are activities 1, 2, 3, 4 and 6; activity 5 is supplementary. This summary is based on repository evidence, not invented transcripts or personal verification claims.

## Activity 1 — Controller refactoring

- [Code0 task](../.code0/tasks/6b1e61e8a25f3964b64a4768.md)
- Objective: extract authentication and incident handlers while preserving API behavior.
- Outcome: added controllers/auth.js and controllers/incidents.js; simplified route modules and retained validation, authorization and error handling.
- Verification: review controller and route diffs and run server tests.
- [Implementation commit](https://github.com/SaudipJana/OpsPulse/commit/7ee5e7b882124c4d6e2f93a15da729a063643b3d)

## Activity 2 — Monitoring security regression tests

- [Code0 task](../.code0/tasks/6b1e629f64032c3550535f11.md)
- Objective: review monitoring SSRF safeguards without weakening existing restrictions.
- Outcome: added three tests covering prohibited DNS answers, DNS timeout handling and pinning the approved IPv4 answer to the HTTPS connection. Existing health-check implementation was retained.
- Verification: review mocks and assertions in server/test/health.test.js; run server tests.
- [Implementation commit](https://github.com/SaudipJana/OpsPulse/commit/7ee5e7b882124c4d6e2f93a15da729a063643b3d)

## Activity 3 — Automatic SLA escalation

- [Code0 task](../.code0/tasks/6b1e67aa64032c355053614e.md)
- Objective: mark overdue unresolved incidents escalated once and display the state in the dashboard.
- Outcome: added escalatedAt, an atomic update conditioned on an unset escalation timestamp, a timestamped activity event, scheduler integration, dashboard updates and escalation tests.
- Verification: inspect server/test/escalation.test.js and the database integration assertions; run tests and manually inspect a controlled overdue incident.
- [Implementation commit](https://github.com/SaudipJana/OpsPulse/commit/fe4c6cc383ece2f7c99c3aa3579a4a0b4903bc80)

## Activity 4 — API regression coverage

- [Code0 task](../.code0/tasks/6b1e69dfa25f3964b64a4aae.md)
- Objective: cover authentication, account ownership, repeated outages, pause/resume and recovery edge cases.
- Outcome: extended database integration assertions for invalid tokens, cross-account access, monitor controls, separate incidents for repeated outages and escalation idempotency.
- Verification: run integration tests against an isolated database. The initial CI run exposed an incorrect expectation when changing a monitor target during a second active outage. ChatGPT corrected the test sequence to check the expected conflict, recover the service, then allow the target change, retaining both incident records.
- [Code0 implementation commit](https://github.com/SaudipJana/OpsPulse/commit/fe4c6cc383ece2f7c99c3aa3579a4a0b4903bc80)

## Activity 5 — Frontend usability (supplementary)

- [Code0 task](../.code0/tasks/6b1e6baca25f3964b64a4bb7.md)
- Objective: improve dashboard states and responsive controls while preserving functionality.
- Outcome: changes in client/src/MonitorPanel.jsx, main.jsx and styles.css.
- Verification: the frontend tests and production build passed in [the initial Code0 CI run](https://github.com/SaudipJana/OpsPulse/actions/runs/49096629172). Browser usability and keyboard checks still need candidate confirmation.
- [Implementation commit](https://github.com/SaudipJana/OpsPulse/commit/fe4c6cc383ece2f7c99c3aa3579a4a0b4903bc80)

## Independent verification by candidate

For each activity, add the actual files you reviewed, suggestions accepted or rejected, commands executed, observed results and what you learned. Use your own experience and do not claim checks you did not perform. GitHub Actions results are automated evidence, not a substitute for personal understanding or manual checks.

## Incident Black Box foundation

Incident Black Box was implemented separately from the recorded Code0 tasks. It adds bounded incident-owned monitoring evidence, an owner-scoped report endpoint, chronological replay and a deterministic downloadable postmortem. Activity 6 extends that existing foundation; it does not change the original evidence ownership or capture model.

## Activity 6 — Intelligent Incident Analysis

- [Code0 task](../.code0/tasks/6b1fae6bd7eb80308e12cd30.md)
- Objective: add explainable anomaly, flapping and failure-symptom analysis to the existing Incident Black Box.
- Outcome: latency comparisons require at least five successful pre-outage measurements and use `median + max(3 × MAD, 50% of median, 1 ms)` as the threshold. Flapping requires six confirmed outcomes and at least four state transitions; restricted checks are excluded. DNS, HTTP 5xx, timeout, network/TLS and restricted evidence are classified from stored sample reasons/codes, with bounded suggestions and no asserted root cause. Demo evidence remains labeled simulated. Analysis is displayed in the Black Box and included in its Markdown postmortem.
- Verification on 2026-12-14: `npm test --prefix server` — 36 passed, 1 skipped, 0 failed; `npm test --prefix client` — 2 passed, 0 failed; `npm run build --prefix client` — passed, 1,587 modules transformed. The isolated MongoDB integration test was skipped because `TEST_MONGODB_URI` was unset; no database was accessed.

- [Original Code0 implementation commit](https://github.com/SaudipJana/OpsPulse/commit/402c9eed360e5803ffa46bf7c7de71e5e0afea03) — eight changed files, 254 additions, seven new unit tests and extended integration assertions. Authored by the repository owner; no separate agent identity is claimed.
- [Merge commit on main](https://github.com/SaudipJana/OpsPulse/commit/4198e34f7b35c71b5f507354d13f187baf1a6ad2).
- Independent automated CI evidence: [branch run](https://github.com/SaudipJana/OpsPulse/actions/runs/49250853994) and [merged main run](https://github.com/SaudipJana/OpsPulse/actions/runs/49251225063) both passed 37 backend tests (including isolated MongoDB integration), two frontend tests and the production build; zero failures or skips. These results do not replace personal review or manual browser verification.

## Known limitations

See README and test checklist. Do not expose secrets in screenshots, commits or logs.
