# FacePay Phase 5 — Final OpenCode execution instructions

## Operating rules

OpenCode must work from `C:\Users\ABHI\Desktop\projects\Complete_Projects\facepay` unless the developer supplies another verified repository. Read all Phase 4 documents and this Phase 5 package before editing. Preserve unrelated work. Do not run destructive reset SQL against a data-bearing environment. Never place service-role secrets in browser code.

## Execution sequence

1. Inspect repository, Git status, package scripts, environment contract, routes, source and SQL. Save a baseline without changing files.
2. Run available lint/build checks. Record actual output and classify failures.
3. Create safe test identities and a local/staging database snapshot.
4. Complete M1 role/profile/session authorization. Do not begin customer UI expansion until non-admin access and field restrictions pass.
5. Complete M2 payment intent, scoped idempotency, status contract, ledger invariants and audit events. Run concurrency, replay, timeout and RLS tests.
6. Complete M3 registration, recovery and biometric consent/skip. Verify camera-independent onboarding.
7. Complete M4 customer Home, Pay, review, result, Activity and receipt. Run standard and failure paths.
8. Complete M5 merchant request, presentation, status and transaction views only after the protocol is implemented.
9. Complete M6 read-only admin investigation and audit views. Add privileged actions only after explicit approval.
10. Complete M7 optional face/gesture demonstration only after fallback, privacy and payment tests pass.
11. Complete M8 accessibility, responsive, performance and copy review.
12. Complete M9 release verification and report only evidence-backed outcomes.

## Per-task protocol

Before editing, state the task ID, files expected to change, dependency gate and acceptance tests. Make the smallest coherent change. Run relevant tests immediately. Inspect the diff. Update documentation only when behavior is actually implemented. If a test cannot run, record the reason rather than marking it passed.

## Milestone gates

M0 gate: baseline commands and repository scope recorded. M1 gate: role escalation, session and client-tampering tests pass. M2 gate: atomic ledger, idempotency, timeout and RLS tests pass. M3 gate: recovery and camera-independent setup pass. M4 gate: standard customer payment and receipt pass. M5 gate: merchant request lifecycle passes. M6 gate: admin least-data and audit pass. M7 gate: optional demo terminology and deletion pass. M8 gate: accessibility/responsive pass. M9 gate: no Critical finding, no unsupported claim and all release tests recorded.

## Reporting format

For each task report files changed, commands run, tests passed/failed, migration identifiers, remaining risks and evidence links. Use `VERIFIED` only for direct source/SQL evidence, `TESTED` only for actual execution and `PROPOSED` for future work. Never claim a security issue is fixed without a test demonstrating the corrected boundary.