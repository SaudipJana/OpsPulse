# Submission verification

Record actual results, dates, and screenshots. Do not claim a test passed before running it.

- Backend: `cd server && npm install && npm test`. The database integration test is skipped unless TEST_MONGODB_URI is set to a disposable test MongoDB instance; it creates and drops an isolated database.
- Frontend: `cd client && npm install && npm run build`.
- Register and log in; reject invalid credentials.
- Report a manual incident and verify status transitions and SLA.
- Add a demo monitor. Check once, simulate failure, run two checks (at least five seconds apart), then verify exactly one automated incident.
- Run another failing check and verify no duplicate incident.
- Simulate recovery, run a check after cooldown and verify the incident is resolved.
- Add a real approved endpoint, verify HTTP status and latency (depends on external network).
- Verify a second account cannot read or modify the first account's data.
- Edit a monitor name; pause it and confirm manual checks return 409; resume and check again.
- Change an endpoint with no active outage and confirm history resets. Verify active outages block endpoint changes.
- Verify severity counts, MTTR and resolved-within-SLA against known incident records.
- From client: npm test to verify analytics calculations.
- Open a newly generated automated incident's Black Box; verify baseline, failed checks, replay, observed recovery and Markdown download. Check that evidence persists after monitor deletion and another account cannot access it.
- Check the mobile layout and refresh behavior.
- Capture actual dashboard and monitor screenshots without secrets; add links to README.
- Complete 3–5 actual Code0 tasks and document them in development-log.md.

## Known limitations
Single Node process scheduler, approximate 60-second cadence, no distributed lock, 100 checks per monitor, 200 most recent incidents, user-local data rather than shared teams. Success rate is a sample ratio, not a time-weighted SLA. Demo samples have no real latency. No guaranteed external availability or production deployment.
