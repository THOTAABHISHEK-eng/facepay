# FacePay Phase 5 — Final master implementation-readiness report

**Project:** FacePay  
**Audience:** OpenCode and the developer  
**Status:** Final research and documentation package before implementation  
**Active repository inspected:** `C:\Users\ABHI\Desktop\projects\Complete_Projects\facepay`

## Executive decision

FacePay is a prototype-shaped closed simulated FPC wallet. Its Next.js/Supabase foundation is suitable for the intended prototype, but implementation expansion must begin with security and payment correctness. The existing code demonstrates account registration, dashboards, wallet reads, atomic-looking ledger transfer logic and optional webcam components. It does not yet provide a safe, complete product because role updates, client-trusted biometric parameters, idempotency ordering, session handling, recovery, consent, receipts, merchant collection and tested status recovery remain incomplete or unverified.

FPC remains non-redeemable. Face and gesture interaction remains optional demonstration behavior. No source code, database, configuration or dependency files were modified during this report.

## Evidence position

The requested `C:\Users\ABHI\Desktop\facepay` path was not present. The active workspace repository was inspected directly. The ten Phase 4 documents were reviewed. No preceding Phase 5 reports were found in the repository, so no unsupported Phase 5 findings were imported. Source and SQL were inspected, but runtime screens, deployed Supabase behavior and tests were not executed in this research task.

The most important verified risks are:

- `app/customer/dashboard/page.tsx` requires face enrollment and couples transfer approval to air-writing, palm pose and face verification.
- The same dashboard sends client-derived face confidence and gesture values to `transfer_fpc`.
- `src/components/FaceScanner.tsx` computes a face descriptor and blink heuristic while displaying `Liveness confirmed`.
- `supabase/reset_and_init.sql` allows own-row profile updates without a reviewed field allowlist.
- `transfer_fpc` checks a global idempotency key before caller validation and accepts biometric fields without independently validating them.
- `src/lib/supabase.ts` defines a server helper whose cookie getter returns `undefined`; server session behavior must be tested before protected server routes are introduced.

## Execution order

OpenCode should work through M0 to M9 in order. M0 establishes repository and environment evidence. M1 locks roles, sessions and authorization. M2 makes intents, idempotency, ledger consistency and status recovery correct. M3 fixes onboarding, recovery and consent. M4 builds the customer payment and receipt experience. M5 adds merchant collection. M6 adds least-data admin investigation. M7 revisits optional biometric demonstrations. M8 completes tests, accessibility and responsive polish. M9 performs release verification.

Do not begin merchant QR or biometric expansion before M1/M2 pass. Do not claim a task is complete because a route renders. Each task needs the specified tests and evidence record.

## Deliverables

1. [Final executive assessment](01-Final-Executive-Assessment.md) — current product, readiness conclusion, implemented foundation and major gaps.
2. [Complete repository gap matrix](02-Complete-Repository-Gap-Matrix.md) — feature-by-feature status, verified files, gaps, priorities and acceptance criteria.
3. [Final technical architecture](03-Final-Technical-Architecture.md) — retained stack, server boundaries, payment lifecycle, optional biometric boundary and errors.
4. [Database/API implementation specification](04-Database-API-Implementation-Specification.md) — tables, constraints, API operations, RPC corrections, status transitions and migrations.
5. [Complete UI/UX implementation handoff](05-Complete-UIUX-Implementation-Handoff.md) — customer, merchant and admin screen behavior using Calm Trust.
6. [Security/privacy sign-off](06-Security-Privacy-Signoff.md) — severity-ranked release gates and privacy requirements.
7. [Definitive OpenCode backlog](07-Definitive-OpenCode-Implementation-Backlog.md) — M0–M9 dependency-aware tasks and acceptance criteria.
8. [Comprehensive testing strategy](08-Comprehensive-Testing-Strategy.md) — unit, integration, security, merchant, biometric, accessibility and release tests.
9. [Open decisions and blockers](09-Open-Decisions-and-Blockers.md) — unresolved product, security, privacy and repository questions.
10. [Final OpenCode execution instructions](10-Final-OpenCode-Execution-Instructions.md) — exact operating protocol and milestone gates.
11. [Evidence register and source references](11-Evidence-Register-and-Source-References.md) — classifications, file references and limitations.

## Final implementation boundary

OpenCode may implement only the simulated, role-separated prototype described above. It must not introduce real UPI, bank connectivity, cash withdrawal, external settlement, Aadhaar, certified liveness, palm identity or unsupported dispute/refund promises. The developer verifies the actual outcomes; this report distinguishes source evidence from tested behavior so implementation status remains honest.