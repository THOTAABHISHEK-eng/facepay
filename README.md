# FacePay

> **Simulated FPC — no cash value.** FacePay Coin (FPC) is a demonstration ledger unit. This project does not connect to UPI, banks, cards, payment processors, or any real-money settlement, and it cannot be used to withdraw or deposit money.

FacePay is a Next.js 14 + Supabase prototype demonstrating a server-authoritative payment flow for customers, merchants, and a read-only administrator console. Every payment requires three server-verified checks in order: face recognition, open-palm verification, and a deliberate confirmation gesture. A signed-in customer chooses a recipient or opens a merchant payment request, reviews the server-created intent, verifies face, palm, and gesture in order, and then confirms once. The browser only submits numeric embeddings/landmarks; the database decides each verification result and processes the payment only after all three one-time proofs pass.

## What is implemented

- **Authentication and roles**: `/register` (customer or merchant), `/login`, `/forgot-password`, `/reset-password`, and `/auth/callback` for email confirmation and password recovery. Roles route to `/customer/dashboard`, `/merchant/dashboard`, or `/admin/dashboard`.
- **Clear Signal interface**: light-first design system with ink `#10253F`, blue `#2563EB`, teal `#0F766E`, indigo `#4F46E5` accents on a `#F7F8FA` canvas. Role-specific workspaces use a shared sticky header, desktop sidebar / mobile horizontal navigation, visible focus outlines, reduced-motion support, and persistent “Simulated FPC — no cash value” labelling.
- **Customer dashboard** (`/customer/dashboard`): Home, Wallet, Pay, Receive, Activity, Insights, Alerts, Profile, Security, and Help sections. Home shows the wallet balance, total received/sent, biometric setup status, quick actions, and recent activity. Pay creates server-created payment intents; the review screen requires face → palm → gesture verification against the customer's enrolled templates before confirm is enabled. Retries reuse a payer-scoped idempotency key, and an unknown network outcome is checked against server status first. Pay also includes an optional QR reader (browser `BarcodeDetector` with a paste fallback) for receive links, merchant request links, and FacePay IDs; QR content only pre-fills or opens a request and never authorizes a payment. Receive shows the FacePay ID, receive link, QR code (copy/share/download), and a `/pay?to=…` deep link. Activity supports search, status/direction filters, and expandable receipts. Insights and Alerts are computed client-side from the customer's own participant-scoped activity (alerts keep read/cleared state in local browser storage only). Security summarises session, biometric setup, and protection details.
- **Mandatory biometric setup** (`/enroll-face`): customer-only, explicit consent before capture, one current 128-value numeric face template and one current palm template per user. Face self-check shows match/no-match only (no similarity score shown). Palm enrollment captures 21 MediaPipe hand landmarks and lets the server derive and store a rotation/scale-normalised 42-value hand-landmark geometry descriptor. Templates can be replaced or deleted from Profile; deleting the face template also removes the palm template and withdraws consent.
- **Payment biometric verification**: intent-bound endpoints verify face (128-value embedding cosine match), then open palm (geometry check + 42-value descriptor match), then a deliberate thumbs-up or open-palm gesture (server-side classification). Proofs expire quickly, are bound to one intent and payer, and are consumed atomically by confirmation. Direct legacy transfer RPC execution is revoked; client-supplied verification flags are rejected by payload validation and never accepted by the server.
- **Merchant dashboard** (`/merchant/dashboard`): Overview & analytics (today's collected, pending requests, recent volume, six-month bars, top customers), create fixed-amount expiring payment requests, copy the payment link, show a QR code, view status, cancel open requests, view incoming payments and receipts, a minimal customer insights view, and edit business details. Merchant accounts receive FPC and do not need biometric enrollment.
- **Public payment request page** (`/pay/request/<token>`): signed-in customers see the merchant, fixed amount, note, and expiry, then create and verify a payment intent from that request.
- **Help & support** (`/help` and the customer Help tab): searchable FAQ covering simulated FPC, merchant requests/QR, mandatory face/palm/gesture verification and its limits, air-writing, and account security, plus receipt-reference guidance. No support emails or tickets are sent.
- **Admin console** (`/admin/dashboard`): read-only, least-data overview of accounts, transactions, intents, requests, and audit events, with browser-side summary analytics, status/role breakdowns, and per-table search/filter controls. It shows no emails, phone numbers, request tokens, payment challenges, or face/palm templates, and performs no privileged edits (including no suspend/reactivate actions).
- **Optional air-writing amount helper**: fills the amount field in the Pay tab only after the customer confirms the recognised digits; the customer can always type the amount instead. It never authorises a payment and is separate from the required confirmation gesture.
- **Server-authoritative ledger**: PostgreSQL RPCs enforce balances, state transitions, row locks, idempotency, biometric consent/enrollment/proof sequence and expiry, paired debit/credit ledger entries, participant-scoped receipts, and audit events.

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 14 App Router, React 18, TypeScript 5 |
| Styling | Tailwind CSS v4 |
| Backend / data | Supabase Auth, PostgreSQL, Row-Level Security, PL/pgSQL RPCs |
| Face recognition | `@vladmandic/face-api` with local model assets in `public/models/` |
| Palm & gesture landmarks / air-writing | `@mediapipe/tasks-vision`, `tesseract.js`, local assets in `public/models/` and `public/mediapipe/wasm/` |

## Local setup

### 1. Install dependencies

```powershell
npm install
```

### 2. Configure environment

Create `.env.local` from `.env.example` and set at least:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Only the public URL and anon key are required by this app. Never place a service-role key in browser code.

### 3. Apply database migrations

The application depends on the hardened server RPCs, collections migration, and mandatory biometric payments migration.

- **Existing Supabase project with data:** back up first, then apply `supabase/migrations/20261220_security_hardening_and_collections.sql` (if not already applied) and then `supabase/migrations/20261221_mandatory_biometric_payments.sql` in the Supabase SQL editor or through your migration workflow. The biometric migration is additive and must not be applied without the project owner's approval. Do **not** run `supabase/reset_and_init.sql` on a data-bearing project; it drops and recreates data.
- **New empty Supabase project:** initialize the baseline schema (for example from the ordered files in `supabase/migrations/`, or `supabase/reset_and_init.sql` only on an empty database), then apply `supabase/migrations/20261220_security_hardening_and_collections.sql` and `supabase/migrations/20261221_mandatory_biometric_payments.sql`.
- **Demo seed:** `supabase/seed.sql` contains older demo identities (password `Password123!` if applied) and has not been verified against the hardened schema or a live Supabase project. Do not assume seeded accounts exist until the migration/seed have been applied and checked by the project owner.
- **Admin accounts:** admin accounts are provisioned by an operator (role assignment in SQL / operator tooling), never through signup. Signup always creates a customer or merchant.

### 4. Start the app

```powershell
npm run dev
```

Open `http://localhost:3000`. Camera capture for face, palm, and gesture requires HTTPS or `http://localhost:3000` and explicit browser permission. Receiving FPC with a FacePay ID or request link does not require a camera; making a payment does.

## Tests and verification

```powershell
npm run test:unit        # Node unit tests for pure FPC / validation / state / rate-limit helpers
npm run lint             # ESLint
npx tsc --noEmit         # TypeScript check
npm run build            # Production build
npm run test:sql         # Local PostgreSQL SQL suite (requires local PG16 cluster as configured in the script)
npm run test:concurrency # Local PostgreSQL concurrency/race suite
npm run test:smoke       # HTTP smoke checks (with `npm run start` running, or pass a base URL / SMOKE_BASE_URL)
```

`npm run test:sql` and `npm run test:concurrency` run against throwaway local PostgreSQL databases on port 55432 via the isolated harness in `supabase/tests/`. They never point at a remote Supabase project. See `FACEPAY-FINAL-IMPLEMENTATION-AND-VERIFICATION-REPORT.md` for recorded results, unverified items, and owner actions.

## Troubleshooting

- **Banner says "Database setup incomplete" or APIs return `503 SETUP_REQUIRED`:** the app is running, but the Supabase project has not had both migrations applied. Paste `supabase/migrations/20261220_security_hardening_and_collections.sql` (if not already applied) and `supabase/migrations/20261221_mandatory_biometric_payments.sql` into the Supabase SQL editor, run each once, then reload. Never run `reset_and_init.sql` against a project that already has data.
- **`/api/health` shows `"database_ready": false, "setup_required": true`:** same cause. It flips to `true` within about 15 seconds of the migrations being applied (the probe result is cached briefly).
- **Sign-in works but every screen shows a server error:** check `/api/health` first; an unmigrated database breaks all authenticated APIs because the profile query selects consent and palm columns the migrations add.
- **Port 3000 already in use:** run `npm run dev -- -p 3001`.

## Honest limitations

- FPC is simulated and has no cash value; there are no deposits, payouts, refunds, or real payment rails.
- Face, palm, and gesture checks are prototype payment-verification factors, not certified identity verification or liveness detection. The face blink cue is a visual capture cue only. Face and hand matching can fail or be fooled.
- Palm verification uses MediaPipe 21-point hand-landmark geometry and a server-derived 42-value descriptor. It is **not** palmprint or palm-vein recognition.
- Face and palm templates are stored as numeric arrays in Supabase, protected by RLS/grants and bounded RPCs, but are not application-encrypted at rest. Only enroll biometrics you are comfortable storing for this prototype.
- The built-in API rate limiter is in-memory per server instance. Multi-instance or serverless deployments should replace it with a shared store.
- Customer Insights and Alerts, merchant analytics/customer views, and admin summary analytics are calculated in the browser from recent server-returned records (up to 50 transactions/requests); they are not historical data warehouses. Customer alert read/cleared state is local to the browser, and FacePay sends no alert emails or SMS.
- The admin console is intentionally read-only and least-data; account suspension/reactivation and balance or role edits are not implemented and would require backend/schema changes.
- In-app QR detection depends on browser `BarcodeDetector` support; the paste fallback and external phone-camera links always work. QR scanning was not exercised with a physical camera in this environment.
- Authenticated browser end-to-end verification, physical-camera face/palm/gesture capture, and live email delivery depend on the Supabase project being migrated, configured with SMTP, and tested by the owner.
