# Development log

## AI assistance disclosure

ChatGPT assisted with the initial MERN scaffold, monitoring, analytics, monitor controls, route refactor, documentation and test code. Code0 was subsequently used through the VS Code extension. The following five activities are supported by completed Code0 task records and actual repository changes. This summary is based on repository evidence, not invented transcripts or personal verification claims.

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

## Activity 5 — Frontend usability

- [Code0 task](../.code0/tasks/6b1e6baca25f3964b64a4bb7.md)
- Objective: improve dashboard states and responsive controls while preserving functionality.
- Outcome: changes in client/src/MonitorPanel.jsx, main.jsx and styles.css.
- Verification: the frontend tests and production build passed in [the initial Code0 CI run](https://github.com/SaudipJana/OpsPulse/actions/runs/49096629172). Browser usability and keyboard checks still need candidate confirmation.
- [Implementation commit](https://github.com/SaudipJana/OpsPulse/commit/fe4c6cc383ece2f7c99c3aa3579a4a0b4903bc80)

## Independent verification by candidate

For each activity, add the actual files you reviewed, suggestions accepted or rejected, commands executed, observed results and what you learned. Use your own experience and do not claim checks you did not perform. GitHub Actions results are automated evidence, not a substitute for personal understanding or manual checks.

## Subsequent ChatGPT-assisted addition

Incident Black Box was implemented separately after the five recorded Code0 tasks. It adds bounded incident-owned monitoring evidence, an owner-scoped report endpoint, chronological replay and a deterministic downloadable postmortem. It does not represent an additional Code0 activity. Verify with the automated tests and the actual demo workflow.

## Known limitations

See README and test checklist. Do not expose secrets in screenshots, commits or logs.
