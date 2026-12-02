# BRIEF.md

## Hand-over 1 — Production Docker packaging

### Task
Read the existing `Dockerfile`, `compose.yaml`, `src/config.js`, `src/server.js`, `src/migrate.js`, and relevant tests and check definitions. Implement production-ready packaging for the linkbox application.

### Requirements
- Pass image checks `I1`–`I15`.
- Use Node.js 22 or later with a pinned base image.
- Keep the image at or below 300 MB and run it as a non-root user.
- Do not bake secrets into image layers or image history.
- Exclude unnecessary development files.
- Support `APP_VERSION` through Docker build arguments.
- Read `APP_ENV`, `BASE_URL`, `DB_PATH`, and `ADMIN_TOKEN` from environment variables.
- Implement a Docker `HEALTHCHECK` and graceful `SIGTERM` shutdown.
- Persist SQLite data using `/data/app.db`.
- Validate production secrets without printing their values.
- Do not run migrations automatically when the container starts.

### Limits
- Do not modify anything under `tools/` or `test/app.test.js`.
- Preserve `createApp(db, config)` and the `node src/migrate.js` interface.
- Do not change application behavior.

### Done when
Run the image checks, report every failed check ID, explain each fix, and make no success claim without actual passing results.


## Hand-over 2 — Implement the v2 feature

### Task
Read `docs/CHANGE.md` completely and implement the specified feature.

### Requirements
- Implement link expiration exactly as specified.
- Put the feature behind a database-backed feature flag.
- Implement `migrations/002_*.up.sql` and `migrations/002_*.down.sql`.
- Preserve backward compatibility with v1; v1 must continue working after the migration.
- Do not activate the new feature by default unless the specification requires it.
- Preserve existing API contracts when the feature flag is disabled.

### Limits
- Do not modify anything under `tools/` or `test/app.test.js`.
- Do not change the Docker packaging from the previous phase unless necessary; explain any required changes first.

### Done when
- Pass `T3` and `F1`–`F7`.
- Pass compatibility checks and run `npm test`.
- Demonstrate that v1 works against the migrated database.
- Explain migration rollback and compatibility.

## Hand-over 3 — Migration and deployment compatibility analysis

### Task
Analyze the migration strategy between v1 and v2 and produce a deployment sequence and compatibility matrix.

### Required analysis
- Identify the database schema before and after migration.
- Explain which application versions can run on each schema.
- Verify that v1 continues working after migration and that v2 works after migration.
- Explain the up and down migration behavior.
- Identify the point of no return, if any.
- Explain what rollback does not undo.

### Verification
- Pass checks `C1`–`C4` and `L5`.
- Ensure `RELEASE.md` has one row per step, covering the schema after it, what is serving, the exact command, how to undo it, and which versions can run on that schema.
- Name the point of no return, or explain why there is none.

### Limits
Do not modify `tools/` or `test/app.test.js`. Do not implement release scripts yet.

## Hand-over 4 — Canary release and rollback

### Task
Implement `deploy/release.js`, `deploy/rollback.js`, and the required npm scripts in `package.json`, following the release protocol in `README.md`.

### Release requirements
1. Identify the idle slot and deploy the requested image.
2. Wait for Docker to report the new container healthy.
3. Increase traffic gradually through at least two stages below 100%; keep the first stage at 25% or less for at least 10 seconds.
4. Monitor `GET :8081/state` and use per-slot request and error counts to evaluate canary health.
5. Automatically return traffic to the old version when the configured failure threshold is exceeded.
6. Leave the old slot running.

### Rollback requirements
1. Provide `npm run rollback` as a single command.
2. Move all traffic to the other slot.
3. Confirm final weights using `GET :8081/state`.
4. Handle failures safely and provide meaningful logs.

### Limits
- Never modify `tools/` or `test/app.test.js`.
- Preserve the provided router protocol.
- Do not rely only on `/health` to detect application errors.
- Do not advance canary stages based only on timers; inspect actual health and traffic metrics.

### Done when
- Pass load checks `L0`–`L4` for the canary release and `L6`–`L9` for rollback in the same continuous load run.
- Ensure the load run has zero failed requests outside the bad canary, at least two traffic stages below 100%, and a first stage at 25% or less for at least 10 seconds.
- Ensure the release waits for Docker health, monitors per-slot request and error counts, and automatically stops the bad canary when the configured gate is exceeded.
- Ensure rollback completes under load within the rubric limit and confirms final weights using `GET :8081/state`.
- Record release and rollback output in `release-log.txt` and the continuous load run in `load-log.txt`.
- Explain the gate limit and what rollback does not undo in `RELEASE.md`.





