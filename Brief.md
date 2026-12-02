# BRIEF.md

## Handover 1 — Production Docker Packaging

### Objective
Implement production-ready Docker packaging for the Linkbox application without changing application behavior.

### Scope

- Dockerfile
- .dockerignore
- compose.yaml
- src/config.js
- src/server.js
- Related configuration and environment files
- Relevant application files when required

### Restrictions

- Do not modify anything under `tools/`.
- Do not modify `test/app.test.js`.
- Preserve `createApp(db, config)`.
- Preserve the `node src/migrate.js` interface.
- Do not change application behavior.
- Do not run migrations automatically at container startup.
- Do not include production secrets in the repository or image.

### Acceptance Criteria

- All image checks I1–I15 pass.
- Node.js 22 or later with a pinned base image.
- Image size does not exceed 300 MB.
- Container runs as a non-root user.
- Healthcheck and graceful SIGTERM shutdown work.
- SQLite persists at `/data/app.db`.
- Production configuration is validated without exposing secrets.

### Completion Evidence

- `npm run check`: I1–I15 results.
- Docker image build output.
- Relevant test results.

---

## Handover 2 — Migration and Deployment Compatibility Analysis

### Objective
Analyze the v1-to-v2 migration strategy and establish a safe deployment and rollback sequence.

### Scope

- src/
- migrations/002_*.up.sql
- migrations/002_*.down.sql
- Existing migration implementation and tests
- RELEASE.md deployment documentation

### Restrictions

- Do not modify anything under `tools/`.
- Do not modify `test/app.test.js`.
- Do not implement release scripts yet.
- Preserve existing migration interfaces.

### Acceptance Criteria

- Identify schemas before and after migration.
- Verify v1 works after migration.
- Verify v2 works after migration.
- Explain up/down migration behavior.
- Identify the point of no return, if any.
- Explain what rollback does not undo.
- Provide a compatibility matrix.
- Provide a deployment sequence.

### Completion Evidence

- C1–C4 results.
- L5 result.
- Migration command output.
- Compatibility matrix and deployment sequence in RELEASE.md.

---

## General Instructions

- Inspect existing implementation and tests before making changes.
- Do not assume a check passes without running it.
- Report every failed check ID.
- Explain each modification and its reason.
- Do not claim success without actual test evidence.
