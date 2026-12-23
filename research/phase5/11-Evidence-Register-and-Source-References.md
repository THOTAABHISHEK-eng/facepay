# FacePay Phase 5 — Evidence register and source references

## Evidence register

| ID | Finding | Classification | Evidence |
|---|---|---|---|
| E-01 | Next.js App Router, React, TypeScript, Tailwind, Supabase and CV dependencies exist | VERIFIED / IMPLEMENTED | `package.json`; `app/`; `src/` |
| E-02 | Customer, merchant and admin route files exist | VERIFIED / IMPLEMENTED | `app/customer/dashboard/page.tsx`, `app/merchant/dashboard/page.tsx`, `app/admin/dashboard/page.tsx`, login/register routes |
| E-03 | Registration uses email/password `signUp` and role metadata | VERIFIED / IMPLEMENTED | `app/register/page.tsx:52-55` |
| E-04 | Customer registration routes to face enrollment when a session exists | VERIFIED / IMPLEMENTED | `app/register/page.tsx:61-66` |
| E-05 | Customer dashboard loads profile, wallet, transactions and ledger | VERIFIED / IMPLEMENTED | `app/customer/dashboard/page.tsx:85-127` |
| E-06 | Customer transfer requires face enrollment, air-writing/gesture, palm and face paths | VERIFIED / IMPLEMENTED | `app/customer/dashboard/page.tsx:182-205`, `208-253` |
| E-07 | Face matching returns candidate names, IDs and similarity | VERIFIED / IMPLEMENTED | dashboard `handleFaceScan`; `match_face_embedding` SQL |
| E-08 | FaceScanner computes 128-dimensional descriptor and blink heuristic | VERIFIED / IMPLEMENTED | `src/components/FaceScanner.tsx:132-146`, `52-76` |
| E-09 | FaceScanner UI says `Liveness confirmed` | VERIFIED / IMPLEMENTED / RISK | `src/components/FaceScanner.tsx:159` |
| E-10 | Server helper cookie getter is `undefined` | VERIFIED / UNVERIFIED RUNTIME | `src/lib/supabase.ts:10-19`; runtime effect not executed |
| E-11 | SQL enables RLS and denies direct transaction/ledger inserts | VERIFIED / IMPLEMENTED | `supabase/reset_and_init.sql:148-183` |
| E-12 | Profiles allow own-row update without reviewed field allowlist | VERIFIED / IMPLEMENTED / RISK | `supabase/reset_and_init.sql:76-85` |
| E-13 | Transfer RPC checks global idempotency key before caller validation and accepts client biometric fields | VERIFIED / IMPLEMENTED / RISK | `supabase/reset_and_init.sql:498-545`, `601-621` |
| E-14 | Wallet locking and paired ledger writes exist | VERIFIED / IMPLEMENTED | `supabase/reset_and_init.sql:570-645` |
| E-15 | Existing statuses are narrower than final product contract | VERIFIED | SQL transaction/payment session checks and `src/lib/supabase.ts` types |
| E-16 | Prior Phase 5 reports exist | UNVERIFIED / ABSENT IN INSPECTED REPOSITORY | Repository search returned no prior Phase 5 reports |
| E-17 | Requested `C:\Users\ABHI\Desktop\facepay` exists | BLOCKED / FALSE FOR ACTIVE ENVIRONMENT | `Test-Path` returned false; active repo is under `projects\Complete_Projects` |
| E-18 | Runtime screens and tests pass | UNVERIFIED | No runtime/test execution in this research task |
| E-19 | FPC is simulated and non-redeemable | VERIFIED PRODUCT BOUNDARY | Phase 4 requirements and existing product documentation |
| E-20 | Face/gesture are secure financial authorization | FALSE / PROHIBITED CLAIM | Source only supports client-side heuristics; Phase 4 security findings |

## Phase 4 documents reviewed

`research/phase4/01-product-requirements.md`, `02-screen-specification.md`, `03-design-system.md`, `04-user-journeys.md`, `05-technical-architecture.md`, `06-database-api.md`, `07-security-privacy.md`, `08-implementation-backlog.md`, `09-testing-acceptance.md` and `10-open-decisions-risks.md`.

## Direct source references

- `app/register/page.tsx`
- `app/login/page.tsx`
- `app/customer/dashboard/page.tsx`
- `app/merchant/dashboard/page.tsx`
- `app/admin/dashboard/page.tsx`
- `app/enroll-face/page.tsx`
- `src/components/FaceScanner.tsx`
- `src/components/HandGestureScanner.tsx`
- `src/components/PalmVerificationScanner.tsx`
- `src/components/AirWritingScanner.tsx`
- `src/lib/supabase.ts`
- `supabase/reset_and_init.sql`
- `supabase/migrations/20241001_profiles.sql` through `20241014_payment_finish_gesture.sql`
- `package.json`

The evidence register intentionally does not convert route existence into tested runtime behavior. Source inspection supports `VERIFIED` and `IMPLEMENTED`; execution is required for `TESTED`.