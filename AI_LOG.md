## 2026-12-02 — production Docker packaging
Tool: Copilot SDK in VS Code.
Asked for: production-ready Docker packaging for linkbox, satisfying image checks I1–I15 without changing application behavior or touching `tools/` and `test/app.test.js`.
Kept: the Node 22.13.1 Alpine image, runtime environment configuration, production token validation, health check, non-root execution, persistent `/data/app.db`, and graceful SIGTERM shutdown.
Changed: replaced the floating base image and broad source copy with a pinned minimal image and `.dockerignore`; made the container start the server without automatic migrations; documented the explicit migration step.
Rejected: no proposed code was rejected. Left `compose.yaml` unchanged because its existing environment-file wiring and named `/data` volume already support runtime configuration and persistence. Final image checks passed I1–I15; all 6 application tests passed.

## 2026-12-02 — v2 link expiration
Tool: Copilot SDK in VS Code.
Asked for: implement the specified v2 expiration feature with a database-backed flag, v1 compatibility, and reversible migrations, without modifying `tools/`, `test/app.test.js`, or the Docker packaging.
Kept: existing v1 routes and migration interface; the expiry flag starts off and is read from the database on each request so instances see changes without restarting.
Changed: added migration 002, expiry-aware link creation/read/redirect behavior, admin flag control, and focused feature tests.
Rejected: no implementation was discarded. Verified T3, F1–F7, C1–C4, I1–I15, and all 9 `npm test` cases passed. Migration down removes the flag table and expiry column; expiry metadata is therefore lost, while existing link data remains.

## 2026-12-02 — v1/v2 migration compatibility analysis
Tool: Copilot SDK in VS Code.
Asked for: analyze schema compatibility before and after migration 002, verify v1 and v2 behavior, explain up/down migration effects and rollback limits, and provide a deployment sequence and compatibility matrix without implementing release scripts.
Kept: schema 001 supports v1; schema 001+002 supports both v1 and v2. Compatibility checks C1–C4 passed. Application rollback leaves migration 002 and expiry data in place; migration down drops the feature flag and expiry column, so stored expiry metadata is lost while links and hit counts remain.
Changed: the initial task was analysis-only. In a later, separate request, the scope was expanded to implement canary release and rollback scripts; a subsequent rubric follow-up asked to document the gate's blind spots, which was added to `RELEASE.md`.
Rejected: no compatibility conclusion was rejected. Release scripts were intentionally not implemented during this task, as requested. The down migration is destructive to expiry metadata, so it was documented as an operational risk rather than described as a fully reversible data rollback.

## 2026-12-02 — canary release and rollback
Tool: Copilot SDK in VS Code.
Asked for: implement staged `deploy/release.js` and `deploy/rollback.js` using Docker health, router per-slot metrics, automatic recovery, and the existing router protocol without modifying `tools/` or `test/app.test.js`.
Kept: the old slot stays running; the new slot is checked for Docker health before traffic shifts; stages inspect request/error counters and router state; rollback confirms final weights through `GET :8081/state`.
Changed: my initial gate required a 5% error rate and at least two errors, so the first live drill's one failure in 24 canary requests did not trigger automatic rollback. I replaced it with a gate that aborts above 2% after at least 20 requests and at least one error. The initial attempt logs were later deleted at the user's request; the retained rerun's `check-log.txt` L7–L8 records the bad canary capped at 10% and a 6-second rollback.
Rejected: did not rely on `/health` alone or timers alone, and did not modify protected tools/tests. `package.json` was left unchanged because the `release` and `rollback` scripts already existed. The final full check passed 39/39 and `npm test` passed 9/9.
