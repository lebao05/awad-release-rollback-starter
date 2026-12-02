# Self-assessment — IA#4

Submitted by: 23127325-Lê Gia Bảo
Total I claim: 93 / 100

| Criterion | Max | I claim | Evidence |
|---|---:|---:|---|
| 1. The image and its configuration | 20 | 20 | `check-log.txt` lines 13–27: I1–I15 all pass; image size 224 MB. |
| 2. The change, behind a flag | 10 | 10 | `check-log.txt` lines 10 and 30–36: T3 and F1–F7 pass; `npm test` passed 9/9. |
| 3. Migration and deploy order | 15 | 15 | `check-log.txt` lines 39–42 and 50: C1–C4 and L5 pass; `RELEASE.md` contains the compatibility matrix, deployment sequence, and migration rollback effects. |
| 4. The canary release | 15 | 15 | `check-log.txt` lines 45–49: L0–L4 pass; `load-log.txt` lines 30–58 records the staged rollout, and `deploy/release.js` waits for Docker health before shifting traffic. `RELEASE.md` states the gate threshold, rationale, and blind spots. |
| 5. The way back | 20 | 20 | `check-log.txt` lines 51–54: L6–L9 pass; `release-log.txt` records automatic bad-canary rollback, and `RELEASE.md` explains what rollback leaves behind, including expired links served by v1. |
| 6. Brief, commits and checking | 20 | 13 | Tags/commits: `starter` / `0b3d892`, `v1` / `afcdcc0`, `v2` / `1c8a615`, release scripts / `ed2e4c3`, evidence / `9d4d01c`, and updated brief / `b3bfc09`. The pushed `Brief.md` covers all four handovers, includes the protected-file limits, and names the relevant check IDs. `AI_LOG.md` records the initial gate miss and correction. I remain at the middle of the 11–16 band because the handover documents were completed after work began and the original attempt logs were deleted. |

## What I did not manage

The brief now covers all four handovers and was committed and pushed as `b3bfc09`, but
only after the work began rather than maintained as each handover happened. The Task 4
AI-log entry records that the original gate let one failure in 24 canary requests pass,
but the original attempt logs were later removed, so I cannot provide those lines as
retained evidence. The final run ended at its configured duration rather than by a
manual Ctrl+C, although L1 accepted it as one continuous run.

## What I would do differently

I would create a brief and update the AI log before and after each handover, preserve
failed-attempt evidence until grading is complete, and verify that the submission
documents are committed at the repository root before creating the final zip.
