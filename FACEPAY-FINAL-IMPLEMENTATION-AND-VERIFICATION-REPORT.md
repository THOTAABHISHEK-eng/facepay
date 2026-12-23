# FacePay — Final Implementation and Verification Report

- **Date:** 2026-12-20 (baseline); mandatory-biometric update 2026-12-21
- **Repository:** `C:\Users\ABHI\Desktop\projects\Complete_Projects\facepay`
- **Baseline commit:** `2c883c7 feat: require palm verification for payments`
- **Git state:** all work described here is uncommitted in the working tree. No commits, pushes, publishes, or deployments were performed. Pre-edit copies of modified files are in `backups/20261221/`.
- **Simulation boundary:** **Simulated FPC — no cash value.** No real UPI, bank, card, withdrawal, or settlement rails exist in this project.

**Read Section 0 first.** It records the 2026-12-21 mandatory-biometric update and supersedes the older optional-demo positioning, test counts, and endpoint lists in Sections A–K below. Sections A–K are retained as the 2026-12-20 baseline record.

**Status vocabulary used in this report**

- **TESTED** — a command or test was actually executed in this environment and its recorded result is reported.
- **VERIFIED** — confirmed by direct source/SQL inspection in the repository (not necessarily executed end to end).
- **PROPOSED** — planned, authored as instructions, or not yet executed; requires owner action or further verification.
- **BLOCKED** — cannot complete here without external access, credentials, or infrastructure.

---

## 0. Mandatory Biometric Payments Update (2026-12-21)

### 0.1 What existed before this change

FacePay already had a Next.js 14 + Supabase prototype with customer/merchant/read-only admin dashboards, Clear Signal UI, cookie-based Supabase auth, server-created payment intents with challenge + idempotency, atomic ledger RPCs, merchant collection requests, receipts, audit events, RLS/grants, and a local SQL/concurrency/unit/smoke test harness. Its biometric features were optional face-only demos: consent + 128-value face embedding enrollment/self-check, optional face-based recipient suggestions (`match_face_embedding`), and an unused hand-landmark demo component. Payments did not require any biometric proof, and `transfer_fpc` was still directly executable by authenticated clients.

### 0.2 What was missing or broken

- No mandatory face verification during payment.
- No palm verification or palm enrollment at all.
- No deliberate confirmation gesture enforcement.
- No server-side biometric verification records bound to a payment intent, no ordered sequence, no proof expiry, no replay protection for biometric proofs.
- Client-supplied flags were already rejected, but there was no server-enforced biometric gate before `confirm_payment_intent` / ledger movement.
- `transfer_fpc` remained callable directly, bypassing the intent workflow.
- Cross-user face lookup (`match_face_embedding` / `/api/faces/match`) exposed a face-template matching surface that was unnecessary and incompatible with using face data only for the account holder's own payment verification.
- User-facing copy, FAQ, registration/login/help pages, dashboard cards, and README described biometrics as optional demos that never authorize payments — no longer true.
- No palm template management (enroll/delete/status) in setup or profile UI.
- The payment review UI did not verify or display per-step biometric status.

### 0.3 What was implemented

**Database (new additive migration `supabase/migrations/20261221_mandatory_biometric_payments.sql`; `20261220` untouched):**

- `palm_enrollments` table (one current template per user, RLS enabled, no direct API-role grants) and `profiles.palm_enrolled` / `profiles.palm_model_version`.
- `payment_biometric_verifications` table: one row per `(intent_id, step)` with `step IN ('face','palm','gesture')`, bound to `intent_id` + `user_id`, `expires_at`, `verified_at`, consumed flag, optional gesture label; unique `(intent_id, step)`; RLS enabled; not directly accessible to API roles.
- Server helper functions (SQL, security definer, `search_path=public`): finite-array and embedding/landmark validation, open-palm geometry validation, rotation/scale-normalized 42-value palm descriptor derived from 21 MediaPipe hand landmarks, gesture classifier for `thumbs_up` and `open_palm`, cosine similarity helpers; face threshold 0.92, palm threshold 0.90.
- RPCs: `enroll_palm`, `delete_my_palm`, `verify_payment_face`, `verify_payment_palm`, `verify_payment_gesture`.
- `create_payment_intent` now requires active biometric consent plus enrolled face and palm templates (`CONSENT_REQUIRED` / `BIOMETRIC_REQUIRED`).
- Verify RPCs lock the intent `FOR UPDATE`, require the correct authenticated owner and an active intent, enforce sequence face → palm → gesture (`BIOMETRIC_SEQUENCE`), reject expired proofs (`BIOMETRIC_EXPIRED` with `step`), reject already-verified proofs (`BIOMETRIC_REPLAY`), and return `BIOMETRIC_FAILED` without inserting a verified record when matching/classification fails. Proof expiry is `LEAST(intent.expires_at, now() + 2 minutes)`. An expired same-step proof may be replaced and invalidates later steps.
- `confirm_payment_intent` keeps idempotent same-key replay lookup first, validates the challenge, requires all three unconsumed, unexpired proofs in order, consumes them once atomically, and only then processes the transfer/ledger movement.
- `delete_my_face` also deletes palm templates and revokes consent; `delete_my_palm` removes only palm templates.
- `transfer_fpc` execute revoked from `PUBLIC`, `anon`, `authenticated`; `match_face_embedding` execute revoked from `PUBLIC`, `anon`, `authenticated`.
- New error codes mirrored in SQL and `src/lib/errors.ts`: `BIOMETRIC_REQUIRED` (409), `BIOMETRIC_FAILED` (422), `BIOMETRIC_SEQUENCE` (409), `BIOMETRIC_REPLAY` (409), `BIOMETRIC_EXPIRED` (410), plus `CONSENT_REQUIRED` (409) / `SETUP_REQUIRED` (503). API error responses can include optional `step` for expired/sequence handling.

**API routes:**

- New: `POST /api/biometrics/palm` (enroll palm from 21 landmarks; requires active consent), `DELETE /api/biometrics/palm`, `POST /api/payments/intents/[id]/verify/face`, `POST /api/payments/intents/[id]/verify/palm`, `POST /api/payments/intents/[id]/verify/gesture`.
- Updated: biometrics consent/enroll/verify/face routes, confirm route (accepts only `{challenge, idempotency_key}`), disabled `/api/faces/match` (returns `FORBIDDEN_ROLE` with “Face lookup is disabled. Use a FacePay ID or QR code instead.”).
- Strict allowlisted validation added in `src/lib/validation.ts`: `isValidHandLandmarks`, `parseHandLandmarksPayload`, `parseEnrollPalmPayload` (42 finite coordinates in [-1, 1]-style bounds, rejects extra keys such as flags/gesture/threshold).

**Client/UI:**

- `PalmVerificationScanner.tsx` rewritten to use MediaPipe HandLandmarker, emit 21 landmarks flattened to 42 finite coordinates, show an open-palm cue with stable-frame capture, and never fake a result.
- `HandGestureScanner.tsx` rewritten to classify a browser-side cue for `thumbs_up`/`open_palm` while sending landmarks to the server for authoritative classification.
- `PaymentReviewPanel.tsx` rewritten for mandatory face → palm → gesture verification: calls the three verify endpoints, tracks verified state per step, resets state on biometric errors, disables Confirm until all three are verified, and sends only challenge + idempotency key. Status-check/cancel/idempotency behavior retained.
- `app/enroll-face/page.tsx` rewritten as mandatory consent + face enrollment/self-check/replace + palm enrollment/replace setup page with status pills and no skip option.
- `ProfileTab.tsx`: palm template status/delete, face deletion warning covers palm + consent withdrawal, mandatory setup wording.
- `PayTab.tsx`: setup gate/notice when consent/face/palm missing; optional face-lookup demo panel removed; copy updated.
- `SecurityTab.tsx`, `HelpTab.tsx`, `AppShell.tsx`, `app/help/page.tsx`, `app/login/page.tsx`, `app/register/page.tsx`, `app/customer/dashboard/page.tsx`, `app/pay/request/[token]/page.tsx`, `README.md`: optional/demo wording replaced with mandatory face/palm/gesture verification copy and honest limits (palm landmark geometry is not palmprint/palm-vein; blink cue is visual only; prototype not certified identity/liveness).
- `FaceScanner.tsx`: mandatory capture wording; blink cue labeled visual cue only; default button label updated.
- Shared types/client: `src/lib/types.ts` (biometric responses, palm fields), `src/lib/api.ts` (forwards optional `step`), `src/lib/client-api.ts` (parses `step`), `src/lib/fpc.ts` (`SETUP_MIGRATION_FILES`), `src/lib/server-auth.ts`, `src/lib/payments.ts`.

**Tests updated/added:**

- `supabase/tests/run-sql-tests.ps1` loads the new migration after `20261220`.
- `supabase/tests/01_security_and_payment_tests.sql`: fresh customer Carol for biometric privacy/negative tests; Alice/Bob enrolled via real RPCs; T4/T5/T6 verified intent flows; direct `transfer_fpc` denial; T8 reworked around Carol/no cross-user lookup/consent/palm/face deletion; new T11 mandatory-biometric suite (missing enrollment/consent, wrong sequence, failed/uncertain face & palm, invalid gesture, replay, expiry, replacement, one-time consumption, no success transaction on failure); updated T9/T10 counts/invariants/audit events.
- `supabase/tests/run-concurrency-tests.mjs`: seeds consent/face/palm via RPCs; direct `transfer_fpc` denial; verified intent races; asserts no legacy intent-less transactions and exactly 3 consumed proofs per completed intent.
- Unit tests (`errors.test.mjs`, `validation.test.mjs`, `db-errors.test.mjs`, `fpc.test.mjs`) updated for new codes/statuses, hand-landmark parsers, both migration filenames, `SETUP_MIGRATION_FILES`.
- `scripts/smoke-http.mjs`: adds protected-endpoint checks for palm enroll/delete and verify face/palm/gesture; adds `/help` mandatory-biometric copy check.

### 0.4 Executed verification results (2026-12-21)

| Check | Command | Result |
| --- | --- | --- |
| Unit tests | `npm run test:unit` | **46 tests, 46 passed, 0 failed** (44 at mandatory-biometric completion + 2 setup-status tests added during the live health-probe fix) |
| TypeScript | `npx tsc --noEmit` | Exit 0, no diagnostics (after excluding `backups` in `tsconfig.json` and fixing MediaPipe landmark types) |
| Lint | `npm run lint` | Exit 0, no findings |
| Production build | `npm run build` (clean `.next`) | Exit 0, 20 static pages generated, all API routes present; only pre-existing `@vladmandic/face-api` warning |
| SQL integration | `npm run test:sql` (local throwaway `facepay_test`) | **535 SQL assertions passed**; evidence row `final_state \| 5 \| 10 \| 560 \| 12 \| 8 \| 99` |
| Concurrency | `npm run test:concurrency` (local throwaway `facepay_concurrency_test`) | **45/45 assertions passed** |
| HTTP smoke | `node scripts/smoke-http.mjs http://127.0.0.1:3100` against clean production build | **40/40 passed** (health, 12 public pages, `/help` mandatory copy, 24 protected endpoint/method combos returning 401 `AUTH_REQUIRED` + no-store, callback checks) |

Note: an earlier smoke run against port 3000 hit a stale running `next start` process with a corrupted `.next` output (`MODULE_NOT_FOUND` on three routes). That stale process was stopped, `.next` was removed and rebuilt cleanly, and the final 40/40 run above used the clean build on port 3100 (then stopped). No application code change was needed for those 500s.

### 0.5 Remaining limitations and owner actions

- **The new migration `20261221_mandatory_biometric_payments.sql` was applied to the live Supabase project by the project owner on 2026-12-21** (SQL Editor returned “Success. No rows returned”). Read-only probes afterward confirmed `profiles.palm_enrolled` / `profiles.palm_model_version`, `palm_enrollments`, and `payment_biometric_verifications` exist and are permission-protected from anon; the new RPCs exist and anon gets `42501 permission denied`; `transfer_fpc` and `match_face_embedding` are also permission-denied to anon. `/api/health` now reports `database_ready:true, setup_required:false, missing_migrations:[]`. The health probe was also corrected during this fix to check both migrations and name only the missing one (previously it only checked `20261220` objects and reported ready when `20261221` was absent).
- Do not run `reset_and_init.sql` on a data-bearing project. Back up the remote project before applying `20261221`; the migration is additive and preserves existing profiles, wallets, transactions, ledger entries, and accounts.
- Physical-camera face/palm/gesture capture, MediaPipe/face-api model loading in a real browser, and authenticated browser E2E (register → setup → verify face/palm/gesture → confirm) were **not** executed in this environment and remain PROPOSED.
- Live email/SMTP delivery, Supabase redirect URL allowlisting, and admin provisioning remain unverified as before.
- Palm verification is **MediaPipe 21-point hand-landmark geometry**, not palmprint or palm-vein recognition; it can fail or be fooled. Face matching uses a 128-value embedding with a cosine threshold; the blink cue is a visual capture cue only, not certified liveness or identity verification. This is a prototype.
- Biometric templates are protected by RLS/grants and bounded security-definer RPCs but are not application-encrypted at rest.
- In-memory rate limiting remains per server instance.
- Client-side capture heuristics (open-palm cue, stable frames, gesture cue) are UX only; the server independently validates geometry/classification and enforces the sequence, expiry, replay, and one-time proof consumption.

### 0.6 On-demand camera lifecycle fix (2026-12-22)

**Reported issue:** users reported that the camera stayed on even when not in use.

**Cause found in source:** `PayTab` remains mounted while other dashboard tabs are active so an in-progress review survives tab changes. Camera scanners were rendered inside that hidden subtree and in `PaymentReviewPanel` regardless of tab visibility; capture handlers did not all stop the stream after a capture attempt, and scanners did not stop when the page was hidden. Only `FaceScanner` had an optional auto-start path.

**Implemented (no database or migration changes):**

- `src/lib/use-camera-lifecycle.ts`: shared `useStopCameraWhenHidden()` hook stops the active stream on `visibilitychange` (hidden) and `pagehide`; it never restarts a camera automatically.
- `app/customer/dashboard/page.tsx` + `src/components/customer/PayTab.tsx`: pass `active={tab === 'pay'}`. While another tab is active, `QrScanner`, `AirWritingScanner`, and the active scanner inside `PaymentReviewPanel` unmount (releasing the camera) while the review's completed-step state and form stay intact.
- `src/components/PaymentReviewPanel.tsx`: accepts `active`; only the current biometric step's scanner is mounted and only while the Pay tab is active. Paused reviews state that no camera is active. Camera behavior copy added.
- `app/enroll-face/page.tsx`: `FaceScanner` and `PalmVerificationScanner` mount only after the user opens the corresponding scanner; added “Close face scanner” / “Close palm scanner” controls; successful face or palm capture closes the scanner; removed the `autoStart` prop.
- `src/components/FaceScanner.tsx`: removed `autoStart`; camera starts only on button click; capture attempt always stops the camera in `finally`; cleanup cancels async getUserMedia/play races, stops all tracks, pauses/nulls the `<video>`, cancels RAF loops, and stops on page hide.
- `src/components/PalmVerificationScanner.tsx` + `HandGestureScanner.tsx`: request-token guards for async start/stop races; camera stops after each capture attempt (success or failure), on Stop, on unmount, and on page hide; RAF loops cannot reschedule after stop.
- `src/components/AirWritingScanner.tsx`: starts only on click, stops after recognition completes, on Stop, on confirm, on unmount/tab switch, and on page hide; model/RAF cleanup added.
- `src/components/QrScanner.tsx`: stops on Stop/Close/unmount/page hide/detected result/error; request-token guard cancels in-flight decode results and stops tracks; must be started explicitly by button.
- UX: all scanners show an off-state message and an active-only-for-this-step note, plus explicit Stop/Close controls.

**Verification executed (2026-12-22, TESTED where stated):**

- `npx tsc --noEmit` — passed.
- `npm run lint` — passed.
- `npm test` — **46/46** unit tests passed.
- `npm run build` — production build passed (same existing face-api dynamic-require warning only).
- Production server (`npm start -- --port 3200`) browser lifecycle check with a synthetic canvas `MediaStream` replacing `getUserMedia` in the test tab (not a physical camera):
  - Signed in, opened all dashboard tabs with no `getUserMedia` calls and no active video streams.
  - Pay tab: opening the QR reader made **0** camera calls; pressing Start camera made **1** call and a live track; switching to Home ended the track, removed the video stream, and left **0** active streams; returning to Pay showed the camera off with no new call.
  - Air-writing: opening the helper made **0** calls; Start made **1** call; Stop ended the track; starting again and switching to Wallet ended the track and unmounted the scanner.
  - `/enroll-face`: page load rendered **0** video elements; opening face scanner made **0** calls until Start face camera; Stop ended the track; a simulated hidden page ended the track; closing the scanner removed the video element. Opening palm scanner made **0** calls until Start; closing it ended the track and removed the video.
- **Not executed:** physical-camera capture, real face/palm/gesture payment E2E, and a browser test of the payment-review tab-switch pause using a live intent were not run (would require a physical camera/machine or a live database intent); those remain **PROPOSED**. The underlying lifecycle paths use the same tested unmount/hidden guards.

---

**Status vocabulary used in this report**

- **TESTED** — a command or test was actually executed in this environment and its recorded result is reported.
- **VERIFIED** — confirmed by direct source/SQL inspection in the repository (not necessarily executed end to end).
- **PROPOSED** — planned, authored as instructions, or not yet executed; requires owner action or further verification.
- **BLOCKED** — cannot complete here without external access, credentials, or infrastructure.

---

## A. Executive Summary and Release Verdict

> The figures in this section are the 2026-12-20 baseline. For the current mandatory-biometric state and test counts, see Section 0 above (SQL 535, concurrency 45/45, unit 46/46, smoke 40/40; migration `20261221_mandatory_biometric_payments.sql` is applied on the live project as of 2026-12-21).

FacePay has been converted from a browser-trusted, camera-gated prototype into a hardened, server-authoritative simulated-payment application with customer, merchant, and read-only admin experiences.

| Area | Status | Summary |
| --- | --- | --- |
| Hardened Postgres schema, RPCs, RLS and grants | TESTED | `20261220_security_hardening_and_collections.sql` applied cleanly in the isolated local PostgreSQL 16 harness; **387 SQL assertions passed**. |
| Concurrency / race safety | TESTED | **44/44 assertions passed** across 7 real-connection race scenarios on a throwaway local database. |
| Pure-logic unit tests | TESTED | **43/43 tests passed** for FPC parsing/formatting, error codes, schema-error classification, payment state helpers, validation/redirect safety (including customer `/pay?to=…` post-login return), and rate limiting. |
| Static checks and build | TESTED | `npx tsc --noEmit` clean, `npm run lint` clean, `npm run build` succeeded (20 static pages). |
| Local HTTP behaviour | TESTED | **34/34 smoke checks passed** against a local production server: public pages (including `/help` and `/pay`), health endpoint (`database_ready:true`), 19 protected API endpoints returning `401 AUTH_REQUIRED` with `private, no-store`, and fail-closed auth callback/open-redirect checks. |
| Clear Signal UI completion | TESTED (build/static/smoke) / VERIFIED (source) | All app surfaces restyled to the light-first Clear Signal system with shared `AppShell` role workspaces, responsive desktop sidebar/mobile nav, and completed blueprint screens: customer Home totals/recent activity, Receive/QR, Pay QR reader, Activity search/filter/receipts, Insights, Alerts, Security, Help; merchant Overview/analytics and Customers; admin summary analytics and per-table search/filter; public `/help` and `/pay?to=…` receive-link landing. |
| Migration-readiness diagnostics (added after live diagnosis) | TESTED | Before the migration, read-only probes showed the live project lacked the hardening objects; the app now reports `SETUP_REQUIRED` (HTTP 503) and `/api/health` reports `database_ready` instead of generic 500s. |
| Remote Supabase migration | TESTED (applied by project owner; verified read-only) | The project owner applied `20261220_security_hardening_and_collections.sql` in the Supabase SQL editor on 2026-12-20. Post-migration read-only probes confirm `/api/health` returns `database_ready:true, setup_required:false`, the 3 new tables (`payment_intents`, `merchant_collection_requests`, `audit_events`) exist, the new consent columns and `transactions.intent_id` exist, and all 16 RPCs respond with permission-enforced `401` to anon (present, not callable anonymously). No remote writes were made from this environment (no write credentials). |
| Authenticated browser E2E | PROPOSED (owner-confirmed working) | The owner confirmed the app works after applying the migration. An independent scripted browser run (register → transfer → merchant request → admin) and real-camera capture were not executed from this environment. |
| Real camera / biometric capture | PROPOSED | Optional demos compile and their server paths are SQL-tested, but no webcam capture was executed in a browser here. |

**Release verdict:** The implementation is complete at the source, build, pure-unit, SQL, concurrency, and unauthenticated HTTP-smoke level, with no known Critical defect inside that tested scope. The remote Supabase database was migrated by the project owner on 2026-12-20 and the post-migration schema state was verified read-only (`/api/health` → `database_ready:true`, all required tables/columns/RPCs present and permission-protected). The owner also confirmed the app works. An independent scripted authenticated browser E2E pass (including email delivery and real-camera capture) has not been run from this environment; those items in Section J remain **PROPOSED**.

---

## B. Scope, Constraints, and Simulation Boundary

- **Preserved stack:** Next.js 14 App Router, React 18, TypeScript 5, Tailwind CSS v4, Supabase Auth/Postgres/RLS, `@vladmandic/face-api`, `@mediapipe/tasks-vision`, `tesseract.js`; added `qrcode.react@4.2.0`.
- **Existing work preserved:** no `git reset --hard`, no `git clean`, no deletion of user files/assets/projects, no drops of existing tables, and no edits to the remote database from this work. The project owner applied the migration themselves on 2026-12-20; this environment only performed read-only probes afterward.
- **No real-value functionality:** every balance, ledger entry, receipt, and payment is simulated FPC. UI, API messages, receipts, README, and footer state “Simulated FPC — no cash value.”
- **Honest biometrics:** every payment requires server-verified face, open-palm, and confirmation-gesture proofs in order. Palm verification uses 21-point hand-landmark geometry (not palmprint or palm-vein recognition). The blink cue is a visual capture cue only, not certified liveness or identity verification; matching can fail or be fooled. Only the optional air-writing helper remains a form-filling demo that never authorizes a payment.
- **Admin accounts:** provisioned by an operator only; signup cannot create an admin. Admin console is read-only and least-data.

---

## C. Final Architecture and Implementation Map

### C.1 Server request path

1. Browser calls same-origin Next.js API routes using the Supabase SSR session cookies.
2. Each protected route calls `authorize(allowedRoles?)` in `src/lib/server-auth.ts`, which verifies the Supabase user and loads an explicit column list from `profiles` (never trusts client role state or signup metadata for authorization).
3. Route handlers validate bodies strictly with pure parsers in `src/lib/validation.ts`, apply in-memory rate limits where configured, then call hardened PostgreSQL RPCs.
4. `rpcResultResponse()` in `src/lib/api.ts` converts `{status, code, ...}` RPC results into consistent JSON with mapped HTTP statuses from `src/lib/errors.ts`, strips internal details, and always sets `Cache-Control: private, no-store, max-age=0` and `Pragma: no-cache`.
5. The browser never queries ledger tables directly; all data comes from participant-scoped or admin-scoped RPCs / RLS-checked reads.

### C.2 Pure modules (Node-testable, no Next runtime imports)

| File | Responsibility |
| --- | --- |
| `src/lib/fpc.ts` | FPC constants, simulation notice, integer amount parsing/formatting, FacePay ID/token/UUID validation, text sanitisation, air-writing amount extraction, CSPRNG UUID generation. |
| `src/lib/errors.ts` | Stable error codes, HTTP status mapping, honest default messages, normalization of unknown codes to `INTERNAL_ERROR`. |
| `src/lib/payments.ts` | Intent/request/transaction state helpers, expiry calculations, confirm pre-checks, status-check / dead-review classifiers, labels/tones, request path builder. |
| `src/lib/validation.ts` | Strict allowlisted payload/query validation for intents, confirm, requests, biometrics, limits, profile updates by role, same-origin redirect sanitisation, post-login role routing. |
| `src/lib/rate-limit.ts` | In-memory fixed-window limiter with bounded entries and `Retry-After` support. |
| `src/lib/types.ts` | Shared TypeScript response/record types. |

### C.3 Client and server helpers

- `src/lib/client-api.ts` — same-origin JSON API client; normalizes failures to known error codes and network errors to `STATUS_UNKNOWN`.
- `src/lib/supabase.ts` — lazy browser Supabase client via `@supabase/ssr`; removed the broken server export.
- `src/lib/supabase-server.ts` — Next 14 cookie-based server client (`getAll`/`setAll`).
- `src/lib/server-auth.ts` — `authorize()` role/session enforcement with explicit profile/wallet column lists.
- `src/lib/api.ts` — JSON success/error helpers, JSON body reader (content-type + byte cap), RPC result adapter, rate-limit response helper.
- `src/lib/use-me.ts` — protected-page hook loading `/api/me`, redirecting unauthenticated users to `/login?next=…`, and redirecting mismatched roles to their own dashboard.

### C.4 API surface

| Route | Methods | Auth / role | Purpose |
| --- | --- | --- | --- |
| `/api/health` | GET | Public | Service mode and simulation notice. |
| `/api/me` | GET, PATCH | Authenticated; PATCH role-allowlisted | Own profile/wallet; safe profile fields only. |
| `/api/recipients/lookup` | GET | Customer, merchant | Look up recipient by canonical `FP-XXXXXXXX`. |
| `/api/faces/match` | POST | Customer only | Disabled: returns `FORBIDDEN_ROLE` (“Face lookup is disabled. Use a FacePay ID or QR code instead.”); `match_face_embedding` execute revoked. |
| `/api/payments/intents` | POST | Customer only | Create intent by recipient+amount or by merchant `request_token` (amount/recipient cannot be overridden); requires consent + face + palm enrollment. |
| `/api/payments/intents/[id]` | GET, DELETE | Authenticated participant (cancel: customer) | Status check and idempotent pre-confirm cancel. |
| `/api/payments/intents/[id]/confirm` | POST | Customer only | Accepts **only** `{challenge, idempotency_key}`; requires and atomically consumes all three ordered biometric proofs before ledger movement. |
| `/api/payments/intents/[id]/verify/face` | POST | Customer only | Step 1: verify 128-value embedding against own face template; records one-time intent-bound proof. |
| `/api/payments/intents/[id]/verify/palm` | POST | Customer only | Step 2: validate open-palm geometry and match 42-value descriptor against own palm template. |
| `/api/payments/intents/[id]/verify/gesture` | POST | Customer only | Step 3: server-classify deliberate `thumbs_up`/`open_palm` confirmation gesture. |
| `/api/merchant/requests` | GET, POST | Merchant only | List own requests; create fixed-amount expiring request (unique 256-bit token). |
| `/api/merchant/requests/[id]` | DELETE | Merchant owner | Cancel while open. |
| `/api/merchant/requests/lookup` | POST | Customer, merchant | Resolve opaque token; returns `payable` only for eligible customer sessions. |
| `/api/transactions` | GET | Authenticated | Participant-scoped activity (limit 1–50, default 20). |
| `/api/transactions/[id]/receipt` | GET | Participant or admin | Receipt with direction and counterpart details. |
| `/api/biometrics/consent` | POST | Customer only | Explicit biometric consent required before enrollment and payments. |
| `/api/biometrics/enroll` | POST | Customer only | 128-dim face embedding; requires active consent; replaces prior template; one current template per user. |
| `/api/biometrics/verify` | POST | Customer only | Self-check; returns `matched`, fixed honest message; strips similarity; never authorizes a payment by itself. |
| `/api/biometrics/palm` | POST, DELETE | Customer only | Enroll palm from 21 hand landmarks (requires active consent) / delete own palm template. |
| `/api/biometrics/face` | DELETE | Authenticated | Deletes face template, also deletes palm template, and revokes consent. |
| `/api/admin/overview` | GET | Admin only | Read-only least-data overview with explicit safe columns; no emails, phones, tokens, challenges, embeddings, wallet IDs. |
| `/auth/callback` | GET | Public | PKCE code or allowed OTP `token_hash` exchange; validates `next`; fails closed to `/login?error=link`; no-store. |

All protected routes call `authorize()` before body parsing or rate-limit work, verified by smoke tests returning `401 AUTH_REQUIRED` without a session.

### C.5 Pages and components

- **Foundation (Clear Signal):** `app/layout.tsx` (skip link, light body, persistent simulation footer with Help/recovery links), `app/globals.css` (light-first `@theme` tokens: ink `#10253F`, blue `#2563EB`, teal `#0F766E`, indigo `#4F46E5`, canvas `#F7F8FA`, surface `#FFFFFF`, muted `#526174`, success/warning/error/info, borders, soft-blue/soft-teal; selective brand gradient; visible focus outlines; reduced-motion support), `src/components/ui.tsx` (shared buttons/inputs/cards/logo/badges/alerts/status pills/icons/datetime helpers), `src/components/AppShell.tsx` (sticky `BrandHeader`, desktop sidebar, mobile horizontal nav, role accent meta, simulation badge, Help link, sign-out), `src/components/CopyButton.tsx`, `src/components/SetupNotice.tsx`.
- **Public/auth pages:** `/` (Clear Signal landing with honest review-first preview and role cards), `/login` (role-aware post-login redirect, error/reset messages, Suspense-wrapped search params), `/register` (customer/merchant chooser step; payments require biometric setup after registration; no admin option), `/forgot-password` (non-enumerating success copy), `/reset-password` (session-gated new password, sign-out → `/login?reset=1`), `/auth/callback` route, `/help` (public FAQ with simulation, merchant request, mandatory biometric verification and honest limits, and security guidance), `/pay` (receive-link landing: customer forwarded to Pay tab with `to=FP-…` pre-filled; other roles sent to their dashboard; no payment created or authorized).
- **Customer:** `/customer/dashboard` uses `AppShell` with Home, Wallet, Pay, Receive, Activity, Insights, Alerts, Profile, Security, and Help tabs; supports `?tab=` and `?to=` deep links. Home shows the demo balance, total received/sent, biometric setup status, quick actions, and the five most recent transactions. `PayTab` (kept mounted so an in-progress review survives tab switches) supports recipient lookup, optional in-app QR reading, optional user-confirmed air-writing amount helper, shows a setup gate if consent/face/palm are incomplete, then creates a review intent. `QrScanner` uses browser `BarcodeDetector` when available with a paste fallback, accepts only same-origin FacePay links/IDs, and opens merchant request links without authorizing anything. `ReceiveTab` shows the FacePay ID, receive link, QR code (SVG/PNG download, copy/share), and `/pay?to=…` link. `InsightsTab` computes client-side totals, six-month sent/received bars, top counterparts, and highlights from `/api/transactions?limit=50`. `AlertsTab` derives in-app payment/consent alerts from the same participant-scoped feed and stores read/cleared state in local browser storage only. `ProfileTab` edits only safe fields and controls mandatory biometric consent, setup status, and face/palm template deletion (deleting face also removes palm + withdraws consent). `SecurityTab` summarises sign-in, consent/template state, mandatory biometric protections, identifiers, and prototype limits. `HelpTab` provides a searchable/category-filtered FAQ and support-reference copy actions.
- **Payment review:** `src/components/PaymentReviewPanel.tsx` shows recipient/amount/note/expiry/balance preview; requires face → palm → gesture verification against enrolled templates before enabling Confirm; generates one payer idempotency key per reviewed intent; sends only challenge+key; resets step state on biometric errors; on network/unknown errors checks server intent status before suggesting retry; supports cancel; completed state shows receipt details and the server-returned transaction status.
- **Merchant:** `/merchant/dashboard` uses `AppShell` with Overview, Requests, Activity, Customers, and Business profile tabs. `MerchantOverviewTab` derives today's collected, pending/open requests, recent volume, paid requests, six-month revenue bars, recent payments, and top customers from `/api/merchant/requests` and `/api/transactions?limit=50`. `MerchantRequestsTab` creates fixed-amount requests, displays copyable link and `qrcode.react` SVG QR code, polls status every 20 seconds, filters by status, and cancels open requests. `MerchantCustomersTab` shows minimal permitted customer summaries from receipts with search, no contact details beyond receipts, and no account-management actions. `MerchantProfileTab` edits business/owner details.
- **Public payment request:** `/pay/request/[token]` with a dynamic segment layout setting `referrer: 'no-referrer'` and `robots: { index: false, follow: false }`; client resolves the token only when signed in, shows request state/expiry, and lets an eligible customer create and confirm an intent via `PaymentReviewPanel`.
- **Activity/receipts:** `src/components/TransactionList.tsx` lists participant-scoped payments with signed amounts, status pill, note, search, status/direction filters, refresh, and expandable receipt fetched on demand.
- **Admin:** `/admin/dashboard` uses `AppShell` with read-only Overview & analytics, Accounts, Transactions, Payment intents, Requests, and Audit events tabs. Summary stat cards and browser-side analytics cover intent completion/failure rates, request conversion, denied audit outcomes, account mix, and ledger status; each table has search and status/role filters. It shows no emails, phone numbers, request tokens, payment challenges, or face templates. Account suspension/reactivation is intentionally unavailable (requires backend/schema changes not made).
- **Biometric verification components:** `FaceScanner.tsx`, `PalmVerificationScanner.tsx`, `HandGestureScanner.tsx`, and `AirWritingScanner.tsx` use Clear Signal styling and honest copy. Face scanner labels the blink cue as a visual cue only and emits a 128-value embedding on capture. Palm scanner uses MediaPipe 21-point hand landmarks with an open-palm cue and sends 42 coordinates to the server; it describes hand-landmark geometry, not palmprint/palm-vein or identity verification. Gesture scanner classifies a browser cue for `thumbs_up`/`open_palm` and sends landmarks for server-side classification as the third payment proof. Air-writing remains an optional form-filling helper that fills the amount only after the user presses “Use amount (I checked the digits)”. All three mandatory scanners are wired into `/enroll-face` and/or `PaymentReviewPanel`.
- **Legacy redirects preserved:** `/customer/login`, `/customer/register`, `/merchant/login`, `/merchant/register`, `/admin/login` redirect to `/login` or `/register`.

### C.6 Live-project diagnosis and failure-mode handling (2026-12-20)

The app server started and served pages, but authenticated flows failed because the live Supabase project was never migrated. Read-only PostgREST probes using only the public anon key (no writes) showed:

- **Missing tables:** `payment_intents`, `merchant_collection_requests`, `audit_events` → `404 PGRST205` (“Could not find the table … in the schema cache”).
- **Missing columns:** `profiles.biometric_consent_at`, `profiles.biometric_consent_version`, `profiles.biometric_consent_revoked_at` → `400 42703` (the app's profile query selects these). `transactions.note` was also probed and does not exist, but it is not part of the schema: neither the migration nor the app reads or writes it.
- **Missing RPCs:** none of the app's RPC functions resolved for the anon role (`404 PGRST202`). Note: a zero-arg probe of a function that requires parameters can also return `PGRST202`; the missing tables and columns already proved the migration had not been applied. After the migration, full-argument probes confirm all 16 functions exist (see below).
- **Present:** baseline tables `profiles`, `wallets`, `transactions`, `ledger_entries`, `face_enrollments`, and the `handle_new_user`-era columns (`payment_finish_gesture` etc.).

Because `PROFILE_COLUMNS` in `server-auth.ts` selects the new consent columns, every authenticated API call was failing with an opaque `500 INTERNAL_ERROR` before this fix. No remote writes were attempted; no credentials with write access exist in the workspace.

Failure-mode handling added:

- `src/lib/db-errors.ts` (pure) classifies PostgREST/PostgreSQL missing-schema errors; unit-tested.
- `src/lib/errors.ts` adds `SETUP_REQUIRED` → HTTP **503**, default message naming `supabase/migrations/20261220_security_hardening_and_collections.sql` and stating no payment was made.
- `src/lib/api.ts`: RPC transport errors and direct-query failures caused by missing schema objects now return `503 SETUP_REQUIRED` (other failures stay `500 INTERNAL_ERROR`); `server-auth.ts` does the same when the profile lookup hits an unmigrated schema.
- `app/api/health/route.ts` runs a cached (15 s) read-only probe and returns `database_ready` (true/false/null), `setup_required`, and a `setup_hint` when needed. Missing schema objects ⇒ not ready; permission-denied on an existing object ⇒ ready; network failure ⇒ `null` (unknown, never a false claim).
- `src/components/SetupNotice.tsx` + `app/layout.tsx`: a dismiss-free, accessible `role="alert"` banner appears on every page when `/api/health` reports `setup_required: true`.
- The repo-root convenience copy `20261220_security_hardening_and_collections.sql` was stale (81 fewer diff lines than the validated migration); it was synced to byte-identical with `supabase/migrations/20261220_security_hardening_and_collections.sql`.
- `README.md` gained a Troubleshooting section; `scripts/smoke-http.mjs` now also asserts the health schema fields.

After this fix, `/api/health` on the live dev server returned `200` with `database_ready:false, setup_required:true` and the migration hint, and the UI banner renders from that.

**Post-migration verification (owner applied the migration on 2026-12-20; read-only probes from this environment):**

- `GET /api/health` → `200` with `"database_ready":true,"setup_required":false` (no setup hint, banner condition false).
- Tables `payment_intents`, `merchant_collection_requests`, `audit_events` now respond `401 42501` (permission denied) to the anon key — i.e. they exist and are not anonymously readable.
- Columns `profiles.biometric_consent_at`, `profiles.biometric_consent_version`, `profiles.biometric_consent_revoked_at`, `transactions.intent_id` exist (anon table access denied before column error).
- All 16 RPCs respond `401 42501` to anon with full argument payloads: `transfer_fpc`, `give_biometric_consent`, `enroll_face`, `delete_my_face`, `verify_my_face`, `lookup_recipient`, `create_payment_intent`, `get_payment_intent`, `confirm_payment_intent`, `cancel_payment_intent`, `create_collection_request`, `get_collection_request_by_token`, `cancel_collection_request`, `get_transaction_receipt`, `list_my_transactions`, `match_face_embedding` — present and permission-protected from anonymous callers.
- The owner confirmed signed-in use works. Independent scripted browser E2E was still not run from this environment.

---

## D. Database Migration, RPCs, and Server-Authoritative Payment Engine

**Migration:** `supabase/migrations/20261220_security_hardening_and_collections.sql` (additive on existing baseline schema; preserves profiles, wallets, transactions, ledger rows).

### D.1 Server-authoritative invariants (VERIFIED in migration source, TESTED by SQL/concurrency suites)

- **Intent lifecycle:** `created → awaiting_confirmation → completed | failed | cancelled | expired`; one-time 32-hex challenge; 5-minute review expiry; confirmation/cancel only through hardened RPCs.
- **Idempotency:** payer-scoped idempotency keys; exact key replay returns the original transaction (`replayed: true`) without a second debit/credit; the same key with different payment facts fails with `DUPLICATE_REQUEST`; cross-payer reuse cannot read another payer's result.
- **Atomicity & concurrency:** wallet rows locked `FOR UPDATE`; debit + credit ledger entries and wallet totals updated in the same transaction with balance checks; double-spend, double-confirm, and racing request payments produce at most one settlement.
- **Merchant requests:** 256-bit opaque lowercase-hex token; fixed amount bound at request creation; customer intents from a token cannot override amount or recipient; one open cap (25); expiry 1–60 minutes; open request can be paid once; owner-only cancellation; token never exposed in admin data.
- **Receipts & activity:** participant-scoped `list_my_transactions` and `get_transaction_receipt`; admin receipt access is admin-view; no contact details in participant transaction payloads.
- **Biometric demo lifecycle:** consent required before enrollment; 128-dimension numeric embedding only; one current template per user (re-enrollment replaces prior rows); self-check returns `demo_only: true` and a fixed honest message; delete removes templates, sets `face_enrolled=false`, and revokes consent, requiring fresh consent for future enrollment.
- **RLS/grants/triggers:** signup trigger hardens role/metadata handling (admin cannot be self-assigned); profile protected fields blocked for `authenticated`/`anon`; direct table privileges tightened; internal/helper functions restricted; security-definer RPCs set `search_path=public`.
- **Audit events:** security-relevant actions (profile/role attempts, intent created/confirmed/cancelled, request lifecycle, biometric consent/enroll/delete, admin views, etc.) recorded and exposed read-only to admin overview.

### D.2 Defect found and fixed during verification

- `transfer_fpc` replay results in `_transfer_replay_result` previously returned full profile objects (risking email/phone exposure). Fixed to return only FacePay ID strings and merchant business display name, matching the normal transfer result. Regression assertions `T4.23a/b/c` and `T5.38a/b` pass (replay exposes only `FP-…` identifiers, no email/phone keys; merchant replay `recipient_name = 'Test Cafe'`).
- `sanitizeNextPath` (unit-tested code) originally let `/..//evil.com` normalize to `//evil.com`, a protocol-relative URL. Patched to reject normalized values starting with `//` or containing backslashes; covered by unit test and HTTP callback smoke test.
- **Migration script integrity:** final verification caught a malformed `DO $` in the forward-validation block and BOM/mojibake in three SQL strings of `supabase/migrations/20261220_security_hardening_and_collections.sql`. Repaired to `DO $$` and clean UTF-8, and the repo-root copy was re-synced byte-identical. The isolated SQL suite (**387** assertions) and concurrency suite (**44/44**) were re-run and passed after the repair. If the live Supabase copy was pasted from the pre-repair file, re-verify or re-apply the corrected migration file; read-only `/api/health` checks already confirm the live schema objects are present.

### D.3 Acceptance scenarios tested in SQL

- **A starts 1000 FPC, B starts 500 FPC, A→B 200 FPC:** T4.0/T4.0b → T4.11 success, transaction status `completed`, Alice balance `800`, Bob balance `700`, persisted balances `800`/`700` (T4.15–T4.18); exactly two ledger entries of 200 debit/credit (T4.31/T4.32).
- **Idempotent retry:** same key returns original transaction ID with `replayed=true`; balances remain `800`/`700`; no additional debit/credit (T4.20–T4.23c).
- **Merchant 300 FPC collection via request token:** request created with 64-hex token (T5.3–T5.6); customer sees `payable=true`, merchant sees `payable=false` (T5.8/T5.11); tampered amount rejected (T5.14); wrong/missing challenge rejected with no balance change (T5.22–T5.24); confirm succeeds once; Alice `500`, Merchant `300`, Bob unchanged `700`; intent/request/transaction all `completed` (T5.25–T5.33).
- Later T6–T10 scenarios add validation, failure, replay, privacy, race, and invariant coverage; final global invariants include wallet reconciliation, exactly one debit+credit per transaction, conserved total simulated FPC, and no duplicate payer/key rows.

---

## E. Frontend Experience, Content, and Accessibility

**Status: VERIFIED at source and build level; TESTED for SSR/public HTTP output; browser-level accessibility and interactive E2E remain PROPOSED.**

- **Honest copy & simulation labelling:** persistent layout footer, health endpoint `simulation_notice`, landing page badges, wallet/request/review/receipt text all state simulated FPC with no cash value. README was also corrected to remove prior false claims (mandatory face verification, palm verification, “three-factor approval”, destructive reset recommendation).
- **Camera-independent receiving and onboarding:** registration, login, recovery, receiving FPC (FacePay ID / receive link / QR), merchant requests, activity, receipts, profile edits, and admin overview do not call any camera API. Face and palm setup are required before making a payment; camera capture opens only on explicit user action after consent.
- **Mandatory biometric setup flow:** `/enroll-face` shows scope/limits before enabling the camera; explicit consent must be recorded first; face and palm templates must both be enrolled before payments; there is no skip option. Replacement keeps a single template per modality; self-check shows only match/no-match plus honest messaging; deletion/withdrawal is available from Profile with confirmation (face deletion also removes palm and withdraws consent).
- **Review-first payments:** review panel displays recipient, amount, note, expiry countdown, and balance preview; Confirm stays disabled until face, then palm, then gesture verification succeed in order against the intent; nothing moves until explicit confirm; error paths preserve the same idempotency key for safe retry; unknown outcomes prompt a status check; expired/cancelled/completed states are distinct and honest.
- **Merchant requests:** link + QR side by side, copy actions with feedback, open-request countdown/status, cancel action, and activity list with receipts.
- **Home and QR reader:** Home includes total received/sent stat cards and a compact recent-activity list with receipt access; Pay includes an explicit optional QR reader with local camera processing, `BarcodeDetector` feature detection, same-origin validation, and a manual paste fallback. The reader never treats QR content as payment proof or authorization.
- **Accessibility measures in source:** skip-to-content link, semantic `main`/`nav`/headings, labelled inputs, `aria-current` on tabs, `aria-pressed` toggles, `aria-expanded`/`aria-controls` on receipt and helper panels, `role="status"` loading/processing states, `aria-live="polite"` result panels, visible `:focus-visible` outlines, keyboard-usable native buttons/links, status indicated by text as well as colour.
- **Not yet executed (PROPOSED):** axe/Lighthouse scans, screen-reader walkthrough, keyboard-only browser walkthrough, multi-viewport visual regression, and physical-camera QR/face capture. Do not claim WCAG conformance until those are run.

---

## F. Security and Privacy Sign-Off

| Control / risk | Evidence | Status |
| --- | --- | --- |
| Client cannot self-assign admin / change role via signup metadata | SQL T1; signup trigger; registration role chooser excludes admin | TESTED / VERIFIED |
| Profile protected fields blocked for API roles | SQL T2; `protect_profile_fields` trigger; role-allowlisted `parseUpdateProfilePayload` unit tests | TESTED |
| Anonymous/direct table abuse blocked; grants/RLS tightened | SQL T3 and T10; migration RLS/grants | TESTED |
| Payment authorization is server-authoritative; client biometric/gesture flags ignored | Confirm route accepts only `challenge` + `idempotency_key`; validator rejects extra keys (unit-tested); SQL T4.19 confirms client flags not stored/used | TESTED / VERIFIED |
| One-time challenge, expiry, state transitions, duplicate request rejection | SQL T5/T6/T7, concurrency races 3–6 | TESTED |
| Double-spend and concurrent double-confirm prevented | Concurrency races 1a/1b/2/3/4 and global invariant checks (44/44) | TESTED |
| Concurrent payment of same merchant request settles once | Concurrency race 5; SQL T7 | TESTED |
| Idempotent replay returns original transaction, no double movement | SQL T4.20–T4.23c; concurrency race 2 | TESTED |
| Replay/response data minimisation (no email/phone leak) | SQL T4.23a/b/c and T5.38a/b (post-fix) | TESTED |
| Participant-scoped transactions/receipts; admin read-only least data | SQL T9; admin overview route explicit columns; UI shows no emails/phones/tokens/challenges/embeddings | TESTED (SQL) / VERIFIED (source) |
| Mandatory biometric gate enforced server-side; direct transfer RPC revoked | SQL T4 direct `transfer_fpc` denial, T11 missing/sequence/failed/replay/expired proof tests; concurrency suite seeds enrolled users and verifies intents; verify RPCs lock intent and consume proofs atomically | TESTED |
| Face/palm/gesture proofs bound to one intent, ordered, expiring, one-time | SQL T11 + concurrency global invariant (3 consumed proofs per completed intent); migration source `payment_biometric_verifications` | TESTED |
| Cross-user face lookup disabled | `/api/faces/match` returns `FORBIDDEN_ROLE`; `match_face_embedding` execute revoked; SQL T8 | TESTED / VERIFIED |
| Consent, single face/palm template, deletion/withdrawal, no similarity exposure | SQL T8/T11/T10; `verify` route strips similarity; UI never displays scores; deleting face also deletes palm and revokes consent | TESTED |
| Open-redirect protection on login/callback | `sanitizeNextPath` unit tests incl. dot-segment/protocol-relative attacks; callback smoke tests (missing code and external `next`) | TESTED |
| Unauthenticated API access fails closed with no-store | 24 protected endpoint/method combinations return 401 `AUTH_REQUIRED` + `private, no-store` in HTTP smoke (40/40) | TESTED |
| Secrets not in browser code | No service-role key used; `.env.local` not modified or printed; README/env example clarify anon-key-only runtime | VERIFIED |
| Rate limiting on sensitive routes | In-memory limiter unit-tested; routes return 429 + `Retry-After` | TESTED (unit) / limitation documented |
| Email/recovery enumeration resistance | `/forgot-password` shows identical success message; `/login` handles `error=link`; auth callback fails closed | VERIFIED / TESTED (callback) |
| SQL injection / mass assignment | Parameterised RPC calls; strict allowlist body parsers with extra-key rejection (unit-tested) | VERIFIED / TESTED (unit) |

**Residual risks / limitations**

1. **In-memory rate limiting** is per server instance (`src/lib/rate-limit.ts`); serverless or multi-instance deployments need a shared store. Rate-limit counters reset on restart and are not shared between processes.
2. **No live remote database evidence** — RLS/grants/RPC behaviour was tested in a PostgreSQL 16 harness emulating `auth.users`, `auth.uid()`, and `anon`/`authenticated` roles, not against the actual Supabase project. Real Supabase Auth/PostgREST configuration still needs owner-side verification.
3. **Client-side browser controls are not a security boundary** — the blink cue, open-palm cue, stable-frame checks, and browser gesture cue are UX aids only. The server independently validates embedding/landmark inputs, geometry/classification, enrollment state, sequence, expiry, replay, and one-time consumption before any ledger movement; a modified client can still only submit validated server RPC inputs under its own session.
4. **No account-closure workflow** beyond biometric template deletion and consent withdrawal; full account deletion/export is not implemented (not requested in this scope).
5. **Admin provisioning** is intentionally manual/operator-only; no admin exists in the untouched live project from this work.
6. **Biometric templates are access-controlled, not application-encrypted:** face embeddings and palm geometry descriptors are stored in protected tables reachable only through bounded security-definer RPCs; at-rest encryption is not enabled or claimed. Adding pgcrypto-based encryption would require a new additive migration and owner approval.
7. **Palm verification is not palmprint/palm-vein recognition:** it is 21-point MediaPipe hand-landmark geometry normalized into a 42-value descriptor. It can fail or be fooled and is a prototype payment-verification factor, not certified identity or liveness verification.
8. **New migration applied remotely (owner, 2026-12-21):** `20261221_mandatory_biometric_payments.sql` is now applied on the live project; read-only probes confirm the new tables/columns/RPCs and `/api/health` reports `database_ready:true, setup_required:false`.

---

## G. Verification Evidence: Static, Unit, Build, HTTP Smoke

All commands run from the repository root on Windows (Node v26.13.1, npm 11.20.0, TypeScript 5.9.3).

### G.1 Static checks and production build — TESTED

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | Exit 0, no diagnostics. |
| `npm run lint` | Exit 0 (`eslint`), no findings. |
| `npm run build` | Exit 0, “Compiled successfully”, 20 static pages generated; dynamic `ƒ` routes for all API handlers and `/pay/request/[token]`. One non-blocking webpack warning from `@vladmandic/face-api` (`Critical dependency: require function is used…`) in `FaceScanner` → `/enroll-face`; pre-existing library warning. |

Final code edits (including the QR reader, Home totals/recent-activity pass, and migration script repair) were followed by these checks: `npx tsc --noEmit`, `npm run lint`, `npm run test:unit` (43/43), `npm run build` (20 static pages), HTTP smoke on port 3010 (34/34), and the SQL/concurrency suites after the migration repair (387 assertions, 44/44). Later edits were documentation only (`README.md`, this report).

### G.2 Unit tests — TESTED (`npm run test:unit`)

**43 tests, 43 passed, 0 failed** (`node --test tests/unit/*.test.mjs`).

| Test file | Tests | Coverage highlights |
| --- | --- | --- |
| `tests/unit/fpc.test.mjs` | 12 | constants/notice; integer amount parsing valid/invalid (zero, negative, decimals, signed, exponent, overflow, non-finite, wrong types); formatting and signed formatting; FacePay ID/token/UUID validation; sanitisation/length caps; gesture allowlist; air-writing amount extraction; CSPRNG v4 UUID uniqueness. |
| `tests/unit/errors.test.mjs` | 4 | complete unique error-code catalog (including `SETUP_REQUIRED`); HTTP status mapping for every code; unknown codes normalize to 500/`INTERNAL_ERROR`; default messages exist and are honest. |
| `tests/unit/db-errors.test.mjs` | 4 | classifies PostgREST/PostgreSQL missing-schema codes (42703, 42P01, 42883, PGRST200/202/204/205) and messages; does not misclassify permission-denied, unique-violation, auth or network errors; `SETUP_REQUIRED` is 503 and names the migration file. |
| `tests/unit/payments.test.mjs` | 8 | intent/request open/terminal states; payable expiry logic; countdown rounding; legacy `success`→`completed` normalization; confirm pre-check gate codes; status-check vs dead-review error classifiers; labels/tones; request path encoding and gesture labels. |
| `tests/unit/validation.test.mjs` | 10 | embedding shape/range; face/consent payload allowlists; intent creation and token immutability (cannot override amount/recipient); confirm accepts only challenge+key and rejects biometric/gesture/extra fields; limit/lookup query rules; merchant request payload; role-allowlisted profile updates and admin read-only; `sanitizeNextPath` (including the fixed dot-segment `//` attack); post-login role routing. |
| `tests/unit/rate-limit.test.mjs` | 5 | window consumption, reset, retryAfter, key isolation, minimum retry after, singleton reset, expired-bucket eviction at capacity. |

### G.3 Local production HTTP smoke — TESTED (`npm run test:smoke`)

The production build was served with `next start` on `127.0.0.1:3010` (server process stopped and port confirmed closed after). **34/34 checks passed**:

- `GET /api/health` → 200 JSON `ok:true`, `service:'facepay'`, `mode:'simulation'`, simulation notice containing “no cash value”, `no-store` cache header, plus `database_ready` (boolean or null) / `setup_required` / optional `setup_hint`. The latest run against the migrated live project reported `database_ready:true, setup_required:false`.
- 12 public routes returned 200 HTML containing the simulation/no-cash-value notice: `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/enroll-face`, `/customer/dashboard`, `/merchant/dashboard`, `/admin/dashboard`, `/help`, `/pay`, `/pay/request/<64-hex-token>`.
- 19 protected API endpoint/method combinations (all endpoints in Section C.4 except public health/callback; including GET/PATCH `/api/me`, intents create/get/delete/confirm, merchant requests list/create/delete/lookup, transactions list/receipt, biometrics consent/enroll/verify/delete, faces match, recipient lookup, admin overview) → all `401`, body `ok:false`, `code:'AUTH_REQUIRED'`, non-empty message, `Cache-Control: private, no-store, max-age=0`.
- `/auth/callback` with missing code → `307` redirect to `/login?error=link` with `no-store`.
- `/auth/callback?next=https://evil.example&error=access_denied` → redirects to `/login?error=link`, external target is not reflected (no open redirect).

Note: smoke checks intentionally cover unauthenticated/SSR behaviour only. They do not exercise signed-in browser flows; those were not re-run from this environment after the UI pass (owner previously confirmed the app works).

---

## H. Verification Evidence: SQL Integration, Concurrency, and Acceptance

### H.1 Isolated PostgreSQL harness

- Local PostgreSQL 16 server at `localhost:55432`; throwaway databases only.
- `supabase/tests/00_harness_bootstrap.sql` emulates `auth.users`, `auth.uid()`, and the `anon`/`authenticated` roles.
- `supabase/tests/run-sql-tests.ps1` drops/recreates **`facepay_test`**, loads the bootstrap, `supabase/reset_and_init.sql` baseline, the hardening migration, and `supabase/tests/01_security_and_payment_tests.sql`.
- `supabase/tests/run-concurrency-tests.mjs` uses **`facepay_concurrency_test`** and real parallel `psql` sessions.
- These scripts are explicitly for local isolated test databases and were never pointed at the remote Supabase project.

### H.2 SQL security and payment suite — TESTED

Command: `npm run test:sql` (wraps `powershell -NoProfile -ExecutionPolicy Bypass -File supabase/tests/run-sql-tests.ps1`).

Result:

```text
OK  bootstrap (auth shim)    assertions passed: 0
OK  baseline schema          assertions passed: 0
OK  hardening migration      assertions passed: 0
OK  security & payment tests assertions passed: 387
Summary: 387 SQL assertions passed against throwaway database 'facepay_test' on localhost:55432.
Evidence row: final_state | 4 | 8 | 550 | 10 | 8 | 40
```

Evidence row columns: 4 transactions, 8 ledger entries (one debit + one credit each), 550 total moved simulated FPC across scenarios, 10 payment intents, 8 merchant collection requests, 40 audit events. Logs are written to `%TEMP%\facepay-sql-test-logs\` (e.g. `01_security_and_payment_tests.sql.log`).

Suite sections:

| Section | Assertions summary |
| --- | --- |
| T1 signup trigger hardening | Blocks privilege escalation/admin metadata abuse, creates legitimate profiles/wallets. |
| T2 profile field protection | Protected columns and direct updates rejected for customer context. |
| T3 anonymous access/internal privileges | Anonymous/direct access denied; helper privileges tightened. |
| T4 transfer acceptance + validation + idempotency | 1000/500 baseline, invalid inputs/self/admin/overspend rejected, 200 transfer → 800/700, replay idempotency, replay exposure regression, ledger pairs. |
| T5 merchant collection acceptance | 300 FPC fixed amount via request token, payable rules, tamper/challenge rejection, completes A=500/M=300/B=700, replay privacy regression. |
| T6 payment intent lifecycle & failures | Expiry, reuse, cross-user isolation, cancel/failed paths, balance preservation on failures. |
| T7 merchant request lifecycle edges | Cancel, expiry, ownership, token/permission abuse, single settlement. |
| T8 optional biometric demo | Consent required, enroll, optional lookup/verify with honest demo flags, replacement/single template, delete/withdraw. |
| T9 receipts, admin read-only, audit | Participant receipt scoping, admin least-data view, audit coverage. |
| T10 global invariants | Wallet balance = earned − spent ≥ 0; totals reconcile with ledger; one debit+credit per transaction; intent/transaction consistency; no stray templates after opt-out. |

### H.3 Concurrency and race suite — TESTED

Command: `npm run test:concurrency` → **44/44 assertions passed**.

Races exercised with real concurrent database sessions:

1. **Race 1a:** double-spend 700 from 1000 — only one succeeds; balances never negative.
2. **Race 1b:** remaining 300 attempted by two 250 transfers — only one succeeds.
3. **Race 2:** same idempotency key async race — one transaction, replay semantics safe.
4. **Race 3:** same-intent confirm race with same key — one settlement, one transaction row.
5. **Race 4:** same-intent confirm race with different keys — only one succeeds; no double movement.
6. **Race 5:** two customers pay the same merchant request — exactly one customer pays; the other receives `REQUEST_CANCELLED`; merchant credited once.
7. **Race 6:** confirm vs cancel on the same intent — serialized consistently; final state coherent.

Global invariants confirmed after races: total simulated FPC conserved (5000 in that test fixture), every transaction has exactly one debit and one credit entry, every wallet balance = earned − spent and non-negative, wallet totals reconcile with ledger, no duplicate `(payer, idempotency_key)`, and no intent has more than one transaction. Log: `%TEMP%\facepay-conc-run.log`.

### H.4 SQL acceptance matrix mapping

| Expected behaviour | Test evidence | Result |
| --- | --- | --- |
| A starts 1000 FPC; B starts 500 FPC | T4.0, T4.0b | TESTED |
| Transfer 200 FPC → A 800, B 700 | T4.11–T4.18 | TESTED |
| Idempotent retry creates no duplicate movement | T4.20–T4.23c | TESTED |
| Merchant 300 FPC collection via request link/token | T5.3–T5.33 | TESTED |
| Confirmation requires server challenge; wrong challenge moves nothing | T5.22–T5.24 | TESTED |
| Client biometric flags never stored/used for authorization | T4.19; confirm payload validation unit tests | TESTED |
| Concurrent confirmations/cancellations/payments safe | 44/44 concurrency assertions | TESTED |
| Ledger pairs and global conservation | T4.31/T4.32, T10.1–T10.7 | TESTED |

---

## I. Milestone Scorecard (M0–M9)

| Milestone | Gate requirement | Status | Evidence / gaps |
| --- | --- | --- | --- |
| **M0** | Baseline recorded; repo scope known | TESTED | Baseline `tsc`, `lint`, `build` were run before edits; baseline commit `2c883c7`; working tree status inspected. |
| **M1** | Role/session/field restrictions pass | TESTED (server/SQL) | SQL T1–T3; validation unit tests; 401 smoke; protected profile trigger. Live Supabase session / JWT integration: PROPOSED pending migration. |
| **M2** | Atomic ledger, idempotency, timeout/status, concurrency pass | TESTED | 387 SQL assertions + 44/44 concurrency races; status-check flow in review panel. |
| **M3** | Registration, recovery, camera-independent onboarding, consent/skip pass | TESTED (partial) / PROPOSED | Register/login/forgot/reset/callback pages and routes built; callback smoke passes; SQL T8 consent/enroll/delete passes; actual email delivery and real browser recovery flow depend on remote Supabase SMTP/redirect config (BLOCKED). |
| **M4** | Customer Home, Pay, review/result, Activity, receipt | TESTED (logic/SQL) / PROPOSED (live UI) | Unit + SQL cover state machine, validation, ledger, receipts; UI compiles/builds. Full click-through payment in a browser not run (BLOCKED on remote DB). |
| **M5** | Merchant request create/present/status/transactions | TESTED (logic/SQL) / PROPOSED (live UI) | SQL T5/T7 + concurrency race 5; QR/copy/status/cancel UI compiled; browser E2E not run. |
| **M6** | Read-only admin least-data + audit | TESTED (SQL) / VERIFIED (UI source) | SQL T9 admin read-only/least-data; admin page compiles; live admin provisioning/session not run. |
| **M7** | Optional demo terminology, fallback, privacy and deletion | TESTED (SQL/unit/source) | Copy audit removed liveness/palm/verification claims; SQL T8/T10.29 deletion; similarity stripped; no camera required for payments. Real webcam capture: PROPOSED. |
| **M8** | Accessibility, responsive, performance review | VERIFIED (source-level) / PROPOSED | Source includes skip link, labels, ARIA states/live regions, focus-visible styles, responsive classes; build sizes reasonable. No axe/Lighthouse/screen-reader/device-matrix run yet. |
| **M9** | No Critical finding, no unsupported claim, release tests recorded | TESTED within local scope | All local suites green; README false claims corrected; this report records evidence and explicit blockers. Final live-release sign-off remains with owner after Section J. |

---

## J. Blockers, Unverified Items, and Owner Actions

### J.1 Migration status and remaining unverified items

**Resolved (2026-12-20):** the project owner applied `supabase/migrations/20261220_security_hardening_and_collections.sql` in the Supabase SQL editor, and read-only probes from this environment confirmed the live schema is ready (`/api/health` → `database_ready:true, setup_required:false`; 3 new tables, new columns and all 16 RPCs present and permission-protected from anon). The owner also confirmed the app works.

**Still unverified / remaining blockers (PROPOSED):**

- No independent scripted authenticated browser E2E was run from this environment (register, confirm email, transfer 200 FPC with 1000/500 starting balances, merchant 300 FPC request, admin overview, recovery). The owner's confirmation is first-hand, but not captured as a repeatable test log here.
- Email/SMTP delivery and `/auth/callback` redirect allowlisting in the live Supabase Auth settings were not exercised here.
- Admin account provisioning and the admin console were not exercised here.
- Real camera/model loading and mandatory face/palm/gesture capture were not exercised in a browser here.
- `.env.local` still contains only the public URL and anon key (no write credentials); no remote writes were made from this environment at any point.
- `supabase/migrations/20261221_mandatory_biometric_payments.sql` has not been applied to the live Supabase project and requires explicit owner approval.

### J.2 Required owner actions (PROPOSED)

1. **Keep a backup of the Supabase project** before any future migration (database backup or dashboard snapshot). If a backup was not taken before applying the hardening migration, take one now.
2. **Verify the existing schema baseline** has the earlier migrations' columns/functions (including `profiles.payment_finish_gesture` from `20241014_payment_finish_gesture.sql` if not already applied).
3. **DONE (owner, 2026-12-20) — apply `supabase/migrations/20261220_security_hardening_and_collections.sql` once.** Verified read-only afterward: `/api/health` shows `"database_ready": true, "setup_required": false` and the setup banner is gone. For future environments: never run `supabase/reset_and_init.sql` against a database with data. The repo-root copy `20261220_security_hardening_and_collections.sql` is byte-identical to the migration file.
3a. **DONE (owner, 2026-12-21) — `supabase/migrations/20261221_mandatory_biometric_payments.sql` applied via the Supabase SQL Editor.** The additive migration adds palm enrollment, payment biometric verification records, mandatory biometric RPC gates, and revokes direct `transfer_fpc` / `match_face_embedding`. Read-only probes after apply confirm the new tables/columns exist and are permission-protected, new RPCs exist and reject anon with `42501`, and `/api/health` reports `database_ready:true, setup_required:false, missing_migrations:[]`.
4. **Configure Supabase Auth URLs / SMTP:** add the deployed origin's `/auth/callback` as an allowed redirect URL (used by confirmation and password recovery), configure SMTP if password-reset and confirmation emails should deliver, and confirm email templates point to the app callback. Email delivery was not tested here.
5. **Provision an admin account as operator only:** create the auth user through your operator process, then set `profiles.role = 'admin'` via privileged SQL/operator tooling. Never assign admin via signup metadata. Confirm the admin can sign in and sees the read-only overview.
6. **Optionally seed demo data:** `supabase/seed.sql` is legacy and was **not** validated in this environment (it references Supabase-managed `auth.identities`, which the local harness does not emulate, and its compatibility with the hardened schema on a live Supabase project is unverified). Prefer registering fresh accounts through the UI after migration. Do not rely on the demo accounts listed in old docs unless you explicitly apply and verify the seed.
7. **Run authenticated acceptance in a real browser** against the migrated project (see checklist below).
8. **Consider replacing the in-memory rate limiter** with a shared store before any multi-instance/serverless deployment.

### J.3 Post-migration authenticated browser acceptance checklist (PROPOSED)

- Register two customers and one merchant; confirm email links and login redirects; verify new customer wallet starts at 1000 simulated FPC.
- Biometric setup (required): on a fresh customer, verify paying is blocked before setup; record consent; enroll face; enroll open palm; verify both statuses show enrolled; confirm Profile shows consent/face/palm state and deletion controls (deleting palm blocks payments until re-enrolled; deleting face also deletes palm and withdraws consent).
- Customer A opens a payment to Customer B: confirm Confirm stays disabled until face, then palm, then a deliberate thumbs-up/open-palm gesture are verified in order; check that wrong/uncertain face, non-open palm, invalid gesture, out-of-order calls, replay, and expired proofs are rejected without creating a transaction; then confirm and verify exactly one transaction/ledger pair and wallets/receipts.
- Direct API/legacy bypass checks: direct `transfer_fpc` RPC call fails for an authenticated customer; `/api/faces/match` returns disabled/forbidden; confirm payload with extra biometric flags is rejected.
- Customer A pays 200 FPC to Customer B (lookup by `FP-…`, review, verify, confirm); verify wallets and Activity/receipt rows. (Note: the SQL test's “B starts 500” uses an explicit baseline adjustment; normal signup gives B 1000 unless adjusted. Either adjust B to 500 via an operator test setup or record the actual post-signup balances.)
- Retry/refresh/idempotency checks: double-click confirm, disconnect/reconnect, reload review; verify no duplicate payment and that same-key replay does not require re-verifying consumed proofs.
- Merchant creates request (e.g., 300 FPC, short expiry), shares link/QR; customer opens `/pay/request/<token>`, completes setup if needed, reviews, verifies face/palm/gesture, pays; verify merchant request status `Paid`, balances, and receipts.
- Wrong-account cases: merchant opening own request sees not payable; customer cannot confirm another customer's intent or use another customer's biometric proof; admin cannot create payments; customer cannot open admin console.
- Recovery: `/forgot-password` → email link → `/auth/callback` → `/reset-password` → sign in with new password.
- Verify `/login` error handling for invalid/expired recovery links.

### J.4 Other unverified items / risks

- Live RLS/PostgREST/grant behaviour on Supabase (harness emulation only).
- Email delivery, rate limits of Supabase Auth itself, and redirect URL allowlisting.
- Real webcam model loading/performance in target browsers (`face-api` models and MediaPipe WASM assets exist locally; build warning noted).
- Physical-camera QR scanning (`BarcodeDetector` availability varies by browser; the paste fallback and external phone-camera links are always available).
- Browser accessibility audit and mobile/desktop visual regression.
- `HandGestureScanner.tsx` is now wired into the mandatory gesture verification step and into `/enroll-face`/review flow; palm scanner into setup and review flow. Physical-camera model loading remains unverified.
- Stale legacy docs beyond README/`.env.example` may remain in `research/` (historical research documents were not altered).

---

## K. Evidence Index, Commands, and File Inventory

### K.1 Reproducible commands (local)

```powershell
cd C:\Users\ABHI\Desktop\projects\Complete_Projects\facepay

npm run test:unit          # 46/46 passed
npx tsc --noEmit           # clean
npm run lint               # clean
npm run build              # succeeded (20 static pages)

npm run test:sql           # 535 SQL assertions passed (local throwaway PG16 DB facepay_test)
npm run test:concurrency   # 45/45 assertions passed (local throwaway DB facepay_concurrency_test)

# Start production server in another terminal, then:
npm run start
npm run test:smoke         # 40/40 passed (clean build on port 3100)
```

Local test prerequisites: PostgreSQL 16 binaries/server reachable on `localhost:55432` (used by the isolated harness scripts); the remote Supabase project is never contacted by these tests.

### K.2 Evidence files and logs

- `tests/unit/fpc.test.mjs`, `errors.test.mjs`, `payments.test.mjs`, `validation.test.mjs`, `rate-limit.test.mjs`, `db-errors.test.mjs` — unit tests.
- `scripts/smoke-http.mjs` — HTTP smoke harness.
- `supabase/tests/00_harness_bootstrap.sql`, `run-sql-tests.ps1`, `01_security_and_payment_tests.sql` — SQL harness + 535-assertion suite (loads `20261220` then `20261221`).
- `supabase/tests/run-concurrency-tests.mjs` — 45-assertion concurrency suite.
- Runtime logs (temporary): `%TEMP%\facepay-sql-test-logs\` (SQL suite), `%TEMP%\facepay-conc-run.log` (concurrency), `%TEMP%\facepay-http-smoke-out.log` / `-err.log` (HTTP smoke server output).
- `FACEPAY-FINAL-IMPLEMENTATION-AND-VERIFICATION-REPORT.md` — this report.

### K.3 Changed / added implementation files

**Added — database & tests**

- `supabase/migrations/20261220_security_hardening_and_collections.sql`
- `supabase/migrations/20261221_mandatory_biometric_payments.sql` (2026-12-21 additive mandatory-biometric migration; **applied on the live project by the owner on 2026-12-21**) and repo-root convenience copy `20261221_mandatory_biometric_payments.sql`
- `backups/20261221/` (pre-edit copies of 30 modified files)
- `supabase/tests/00_harness_bootstrap.sql`, `run-sql-tests.ps1`, `01_security_and_payment_tests.sql`, `run-concurrency-tests.mjs`
- `tests/unit/*.test.mjs` (6 files), `scripts/smoke-http.mjs`
- Repo-root `20261220_security_hardening_and_collections.sql` — synced to be byte-identical with the validated migration (previously stale)

**Added — API/routes**

- `app/api/admin/overview/route.ts`
- `app/api/biometrics/{consent,enroll,verify,face}/route.ts`, `app/api/biometrics/palm/route.ts`
- `app/api/faces/match/route.ts` (now disabled)
- `app/api/health/route.ts`
- `app/api/me/route.ts`
- `app/api/merchant/requests/route.ts`, `[id]/route.ts`, `lookup/route.ts`
- `app/api/payments/intents/route.ts`, `[id]/route.ts`, `[id]/confirm/route.ts`, `[id]/verify/face/route.ts`, `[id]/verify/palm/route.ts`, `[id]/verify/gesture/route.ts`
- `app/api/recipients/lookup/route.ts`
- `app/api/transactions/route.ts`, `[id]/receipt/route.ts`
- `app/auth/callback/route.ts`

**Added — pages**

- `app/forgot-password/page.tsx`, `app/reset-password/page.tsx`
- `app/help/page.tsx`
- `app/pay/page.tsx`
- `app/pay/request/[token]/page.tsx`, `layout.tsx`

**Modified — pages/layout**

- `app/layout.tsx`, `app/globals.css`, `app/page.tsx`
- `app/login/page.tsx`, `app/register/page.tsx`, `app/enroll-face/page.tsx`
- `app/customer/dashboard/page.tsx`, `app/merchant/dashboard/page.tsx`, `app/admin/dashboard/page.tsx`

**Added — libs/components**

- `src/lib/{fpc,errors,payments,validation,rate-limit,types,client-api,api,server-auth,supabase-server,use-me}.ts`
- `src/lib/db-errors.ts` (missing-schema error classification)
- `src/lib/use-camera-lifecycle.ts` (on-demand camera stop on page hide)
- `src/components/{ui.tsx,AppShell.tsx,CopyButton.tsx,PaymentReviewPanel.tsx,TransactionList.tsx,QrScanner.tsx,SetupNotice.tsx}`
- `src/components/{FaceScanner.tsx,PalmVerificationScanner.tsx,HandGestureScanner.tsx,AirWritingScanner.tsx}` (mandatory biometric scanners / optional air-writing)
- `src/components/customer/{PayTab.tsx,ReceiveTab.tsx,InsightsTab.tsx,AlertsTab.tsx,ProfileTab.tsx,SecurityTab.tsx,HelpTab.tsx}`
- `src/components/merchant/{MerchantOverviewTab.tsx,MerchantRequestsTab.tsx,MerchantCustomersTab.tsx,MerchantProfileTab.tsx}`

**Modified — libs/components/config/docs**

- `src/lib/supabase.ts`
- `src/lib/api.ts` (`step` in error extras), `src/lib/client-api.ts` (`step` parsed), `src/lib/errors.ts` (new biometric codes), `src/lib/fpc.ts` (`SETUP_MIGRATION_FILES`), `src/lib/server-auth.ts`, `src/lib/types.ts`, `src/lib/validation.ts` (hand-landmark parsers), `src/lib/payments.ts`
- `src/components/FaceScanner.tsx`, `PalmVerificationScanner.tsx`, `HandGestureScanner.tsx`, `PaymentReviewPanel.tsx`
- `src/components/AppShell.tsx`, `src/components/customer/{ProfileTab,PayTab,SecurityTab,HelpTab}.tsx`
- `app/enroll-face/page.tsx`, `app/help/page.tsx`, `app/login/page.tsx`, `app/register/page.tsx`, `app/customer/dashboard/page.tsx`, `app/pay/request/[token]/page.tsx`
- `package.json` (test scripts, `qrcode.react` dependency), `package-lock.json`, `tsconfig.json` (`allowImportingTsExtensions`, excludes `backups`)
- `README.md`, `.env.example` (mandatory-biometric documentation; remote migration guidance)

### K.4 Final honesty statement

Everything marked **TESTED** above was executed in this environment with the results shown, except where explicitly attributed to the project owner. The `20261220` remote Supabase migration was applied by the project owner on 2026-12-20 and its presence was verified read-only from this environment (Section C.6); no remote writes were made from here. The `20261221_mandatory_biometric_payments.sql` migration was authored and tested in the isolated local PostgreSQL harness, then applied remotely by the project owner on 2026-12-21 and verified read-only from this environment (Section 0.5); no remote writes were made from here. Independent scripted authenticated browser payments, email delivery testing, and physical-camera face/palm/gesture capture were not executed in this environment and remain **PROPOSED** as stated. FPC is simulated and has no cash value.
