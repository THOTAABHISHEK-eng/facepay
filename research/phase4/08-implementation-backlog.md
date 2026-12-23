# FacePay Phase 4 — Prioritized implementation backlog

No implementation begins in Phase 4. The backlog is ordered for Phase 5.

| ID | Objective | Likely files/modules | Dependencies | Acceptance criteria and tests | DB change | Risk |
|---|---|---|---|---|---|---|
| P0-01 | Audit exact current behavior and working tree | routes, components, SQL, README | None | Written route/component map; no unsupported claims; baseline test identities | No | Medium |
| P0-02 | Lock role and profile fields | profiles policies, migrations, auth helpers | P0-01 | Customer cannot set role/status/face flags; admin issued only by trusted setup; RLS tests | Yes | High |
| P0-03 | Harden server sessions and protected routes | `src/lib/supabase.ts`, server guards | P0-02 | SSR session verified; revoked/expired session denied; service key absent from browser | Maybe | High |
| P0-04 | Introduce payment intent contract | payment server module, new migration | P0-02 | Intent binds payer, counterpart, amount, expiry and one-time challenge; stale/expired intent rejected | Yes | High |
| P0-05 | Fix scoped idempotency and atomic transfer | transfer RPC, ledger tests | P0-04 | Concurrent transfers cannot overspend; duplicate same key returns one reference; cross-user key isolation | Yes | High |
| P0-06 | Define state mapping and status lookup | transactions/session queries | P0-04 | `processing`, `completed`, `failed`, `cancelled`, `expired`, `unknown` are mapped deliberately; timeout lookup works | Maybe | High |
| P0-07 | Make FPC labeling truthful | landing, dashboard, merchant/admin copy | P0-01 | Every balance/review/result/receipt says simulated/no cash value; no instant settlement claims | No | Low |
| P0-08 | Add consent and non-camera path | register, enroll-face, scanner wrapper | Privacy decision | Face opt-in is separate; skip reaches Home; denial/timeouts preserve flow; copy avoids liveness claim | Maybe | High |
| P0-09 | Add login recovery | login, recovery route, Auth config | P0-03 | Recovery works independently of face; neutral account-existence messaging; rate limits and expiry tested | Maybe | Medium |
| P1-01 | Build customer Home and Wallet | customer shell/components | P0-06, P0-07 | Source-labeled balance, recent activity, pending banner, empty/error/loading states | No | Medium |
| P1-02 | Build person payment flow | pay routes, intent API, receipt | P0-04–06 | Recipient → amount/note → review → confirm → result; wrong recipient and insufficient balance handled | Yes/Maybe | High |
| P1-03 | Build receipt and Activity | activity/detail routes | P0-06 | Search/filter/detail; stable reference; no duplicate retry; contextual help entry | Maybe | Medium |
| P1-04 | Add accessible optional face interaction | FaceAuthorizationPanel, FaceScanner | P0-08, P1-02 | Explicit start/cancel/fallback; camera signals never authorize debit; no unsupported labels | No | Medium |
| P1-05 | Build Profile, Security and Privacy | settings routes | P0-03, P0-08 | Password/session controls, consent state, delete/revoke behavior and accessible alternatives | Maybe | High |
| P2-01 | Define merchant request protocol | merchant request schema/API | P0-04–06 | Amount-bound expiring request with one-use semantics and server status | Yes | High |
| P2-02 | Build merchant Collect and status | merchant routes | P2-01 | Create/present/refresh/cancel; completed/failed/expired states are server-confirmed | Yes | Medium |
| P2-03 | Build merchant transactions/reconciliation | merchant list/detail | P2-02 | Search/filter/detail; no settlement/refund claims without approved contract | Maybe | Medium |
| P2-04 | Define admin job and least-data views | admin routes, audit | P0-02, audit design | Read-only overview/search/investigation; role checks are server-side; no raw biometric data | Yes | High |
| P2-05 | Add audit events | audit schema/writers | P0-02–06 | Privileged actions and state changes record actor/object/outcome/reason/correlation ID | Yes | Medium |
| P3-01 | Evaluate AirWriting | scanner wrapper, usability tests | P1-02 | Optional only; recognized amount is editable; standard input remains primary | No | Medium |
| P3-02 | Accessibility and responsive pass | all screens | P1/P2 surfaces | Keyboard, screen reader, text scaling, contrast, reduced motion, 320px and desktop checks pass | No | Medium |
| P3-03 | Optional analytics | transaction metadata/query | P1-03 | FPC-only categories/month summaries with clear empty state; no external financial claim | Maybe | Low |

## Definition of done for each task

Code changes include focused tests, migration notes where relevant, error and loading states, accessible labels, updated truthful copy, and a short manual verification record. A task is not complete because a route renders; its authorization and failure behavior must be demonstrated.