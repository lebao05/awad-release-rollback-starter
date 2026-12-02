# Release and rollback plan

The application migration is additive. Schema 001 contains `links` and the migration
ledger. Schema 001+002 adds nullable `links.expires_at` and `feature_flags.expiry`,
initially off. Both v1 and v2 run on 001+002; only v1 runs on 001 alone.

| Step | Schema after step | Serving version(s) | Command/action | Undo | Supported versions |
|---|---|---|---|---|---|
| Start v1 | 001 | v1 on blue | `BLUE_TAG=v1 docker compose up -d --no-deps blue` | Keep blue serving | v1 |
| Apply v2 migration | 001+002 | v1 remains on blue | `npm run migrate:image -- v2` | After stopping v2, `npm run migrate:image -- v2 down` | v1 and v2 |
| Canary/release v2 | 001+002 | v1 and v2 during canary, then v2 | `npm run release -- v2` | `npm run rollback` routes to the prior slot | v1 and v2 |
| Enable expiry | 001+002 | v2 | `PUT /admin/flags/expiry` with `{"enabled":true}` and the `x-admin-token` header | Set the flag false through v2, or route back to v1 | v1 and v2, but only v2 enforces expiry |
| Application rollback | 001+002 | v1 | `npm run rollback` | `npm run release -- v2` | v1 and v2 |
| Optional schema rollback | 001 | v1 only | Stop v2, then `npm run migrate:image -- v2 down` | Reapply with `npm run migrate:image -- v2` | v1 |

The release gate uses the router's per-slot request/error counters. It aborts when a
stage (or the release overall) has at least 20 canary-slot requests, at least one error,
and an observed error rate above 2%. This conservative threshold catches the 30% failure
drill early; a single failure in 20 requests also trips it, intentionally favoring safety
over avoiding a false-positive rollback. Each stage needs at least 20 requests from the
new slot; the first 10% stage is held for at least 10 seconds. Later stages are 25%,
40%, then 100%. The release script waits until Docker reports the new slot healthy before
shifting any traffic, and checks both elapsed time and request/error counters before
advancing each stage. The old slot is left running.

The gate only evaluates the router's per-slot request and error counters. It will not
abort for an observed error rate at or below 2%, and it waits for at least 20 canary
requests before evaluating the threshold; a low-volume failure may therefore be noticed
late or not reach the threshold. It also cannot detect problems that do not appear in
those counters, such as a semantically incorrect successful response or elevated latency.
The 20-request sample is intentionally small for a fast drill, so its error-rate estimate
is noisy and is not a guarantee that every production issue will be caught.

An application rollback does not revert schema 002, remove the flag, or remove
`expires_at` data. v1 ignores the flag and timestamps, so it may redirect an expired
link while v1 is serving. A schema rollback drops the flag table and `expires_at`
column; link rows, URLs, and hit counts remain, but expiry timestamps are lost. Preserve
a database backup before running migration down if that metadata must be recoverable.
