# FacePay Phase 5 — Definitive OpenCode implementation backlog

## Milestone M0 — Repository and environment preparation

| ID | Priority | Task and dependencies | Acceptance/tests |
|---|---|---|---|
| M0-01 | P0 | Inspect active repository, Git status, env contract, routes and SQL. No dependency. | Baseline report identifies current files and clean/modified state; no secrets printed |
| M0-02 | P0 | Run available lint/build checks without changing source. Depends on M0-01. | Output captured; failures classified as baseline or introduced |
| M0-03 | P0 | Create test identities for customer A/B, merchant and admin in a safe environment. Depends on M0-01. | Each identity and intended access documented |

## Milestone M1 — Authorization and payment security

| ID | Priority | Task and dependencies | Acceptance/tests |
|---|---|---|---|
| M1-01 | P0 | Lock profile fields and trusted role assignment. Depends on M0. | Customer cannot self-promote or alter privileged flags; RLS tests |
| M1-02 | P0 | Verify and repair server session handling. Depends on M0. | Protected server path rejects missing/expired/revoked session |
| M1-03 | P0 | Remove biometric/gesture fields as authorization inputs. Depends on M1-01. | Tampered client values cannot approve transfer |
| M1-04 | P0 | Add server-created payment intent and one-time challenge. Depends on M1-01/02. | Wrong owner, stale, expired and altered intent rejected |
| M1-05 | P0 | Scope idempotency and authenticate before lookup. Depends on M1-04. | Duplicate, cross-user and concurrent tests pass |

## Milestone M2 — Database and transaction correctness

| ID | Priority | Task and dependencies | Acceptance/tests |
|---|---|---|---|
| M2-01 | P0 | Add status contract and safe status lookup. Depends on M1-04/05. | Timeout returns same reference; no blind resubmit |
| M2-02 | P0 | Reconcile ledger/balance invariants and deterministic wallet locks. Depends on M1-05. | Concurrent overspend and paired-entry tests pass |
| M2-03 | P0 | Add audit event schema/writers for privileged/state changes. Depends on M1. | Actor/object/outcome/reason/correlation recorded |
| M2-04 | P1 | Add merchant request schema and opaque one-use token. Depends on M2-01. | Expiry/cancel/duplicate request tests pass |

## Milestone M3 — Authentication and onboarding

| ID | Priority | Task and dependencies | Acceptance/tests |
|---|---|---|---|
| M3-01 | P0 | Redesign registration copy, validation and continuation. Depends on M1. | Customer and merchant flows preserve errors and do not imply face requirement |
| M3-02 | P0 | Add independent recovery. Depends on M1-02. | Recovery succeeds without camera; neutral enumeration behavior |
| M3-03 | P0 | Add explicit biometric consent/skip/revoke/delete if approved. Depends on privacy decision and M2-03. | Camera denial and skip reach Home; deletion is tested |

## Milestone M4 — Customer experience

| ID | Priority | Task and dependencies | Acceptance/tests |
|---|---|---|---|
| M4-01 | P1 | Split dashboard into Home, Wallet, Pay, Activity and Profile. Depends on M2. | Loading/empty/error/success states and mobile/desktop layout |
| M4-02 | P1 | Build recipient → amount → review → confirm → result. Depends on M1/M2. | Valid/invalid/insufficient/wrong-recipient tests |
| M4-03 | P1 | Build receipt, detail, safe retry and status lookup. Depends on M2-01. | Stable reference and no duplicate retry |
| M4-04 | P3 | Reintroduce optional face/gesture demos behind fallback. Depends on M3-03/M4-02. | Signals are informational; no security claims |

## Milestone M5 — Merchant experience

| ID | Priority | Task and dependencies | Acceptance/tests |
|---|---|---|---|
| M5-01 | P2 | Build merchant collection creation/presentation. Depends on M2-04. | Amount-bound request, expiry and cancel |
| M5-02 | P2 | Build merchant status and transactions. Depends on M5-01. | Server-confirmed states, detail and reconciliation |

## Milestone M6 — Admin experience

| ID | Priority | Task and dependencies | Acceptance/tests |
|---|---|---|---|
| M6-01 | P2 | Define admin job, minimum fields and role guard. Depends on M1/M2-03. | Non-admin denied; no raw biometric data |
| M6-02 | P2 | Build read-only overview, directories, transaction and audit views. Depends on M6-01. | Least-data query and audit tests |

## Milestone M7 — Optional biometric demonstrations

Only begins after M1–M4 pass. Relabel blink/hand states, benchmark camera behavior, preserve text fallback and test opt-in/deletion. Do not add new biometric modalities.

## Milestone M8 — Testing, accessibility and responsive polish

Add unit, integration, security and E2E coverage. Verify keyboard, screen reader, contrast, text scaling, reduced motion, mobile width and camera-denied operation.

## Milestone M9 — Final release verification

Run the complete release checklist, document environment, migrations, known limitations and evidence. Any Critical security finding or unsupported product claim blocks release.