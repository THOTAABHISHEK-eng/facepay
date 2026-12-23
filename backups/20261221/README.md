# FacePay

> **Simulated FPC — no cash value.** FacePay Coin (FPC) is a demonstration ledger unit. This project does not connect to UPI, banks, cards, payment processors, or any real-money settlement, and it cannot be used to withdraw or deposit money.

FacePay is a Next.js 14 + Supabase prototype demonstrating a server-authoritative payment flow for customers, merchants, and a read-only administrator console. The default payment path does not need a camera: a signed-in customer chooses a recipient or opens a merchant payment request, reviews the details, and explicitly confirms the payment. Face and hand features are optional demonstrations and never authorize a payment.

## What is implemented

- **Authentication and roles**: `/register` (customer or merchant), `/login`, `/forgot-password`, `/reset-password`, and `/auth/callback` for email confirmation and password recovery. Roles route to `/customer/dashboard`, `/merchant/dashboard`, or `/admin/dashboard`.
- **Clear Signal interface**: light-first design system with ink `#10253F`, blue `#2563EB`, teal `#0F766E`, indigo `#4F46E5` accents on a `#F7F8FA` canvas. Role-specific workspaces use a shared sticky header, desktop sidebar / mobile horizontal navigation, visible focus outlines, reduced-motion support, and persistent “Simulated FPC — no cash value” labelling.
- **Customer dashboard** (`/customer/dashboard`): Home, Wallet, Pay, Receive, Activity, Insights, Alerts, Profile, Security, and Help sections. Home shows the wallet balance, total received/sent, quick actions, and recent activity. Pay creates server-created payment intents that move through a review screen and one explicit confirmation; retries reuse a payer-scoped idempotency key, and an unknown network outcome is checked against server status first. Pay also includes an optional QR reader (browser `BarcodeDetector` with a paste fallback) for receive links, merchant request links, and FacePay IDs; QR content only pre-fills or opens a request and never authorizes a payment. Receive shows the FacePay ID, receive link, QR code (copy/share/download), and a `/pay?to=…` deep link. Activity supports search, status/direction filters, and expandable receipts. Insights and Alerts are computed client-side from the customer's own participant-scoped activity (alerts keep read/cleared state in local browser storage only). Security summarises session, consent, and protection details.
- **Merchant dashboard** (`/merchant/dashboard`): Overview & analytics (today's collected, pending requests, recent volume, six-month bars, top customers), create fixed-amount expiring payment requests, copy the payment link, show a QR code, view status, cancel open requests, view incoming payments and receipts, a minimal customer insights view, and edit business details.
- **Public payment request page** (`/pay/request/<token>`): signed-in customers see the merchant, fixed amount, note, and expiry, then create and confirm a payment intent from that request.
- **Help & support** (`/help` and the customer Help tab): searchable FAQ covering simulated FPC, merchant requests/QR, the optional face demo, air-writing, and account security, plus receipt-reference guidance. No support emails or tickets are sent.
- **Admin console** (`/admin/dashboard`): read-only, least-data overview of accounts, transactions, intents, requests, and audit events, with browser-side summary analytics, status/role breakdowns, and per-table search/filter controls. It shows no emails, phone numbers, request tokens, payment challenges, or face templates, and performs no privileged edits (including no suspend/reactivate actions).
- **Optional face demo** (`/enroll-face`): customer-only, explicit consent before capture, one current 128-value numeric template per user, optional self-check with match/no-match only (no similarity score shown), and deletion/withdrawal of consent from Profile. The blink cue is labelled “Blink cue detected — experimental demo”; it is not identity verification or certified liveness proof.
- **Optional air-writing amount helper**: fills the amount field in the Pay tab only after the customer confirms the recognised digits; the customer can always type the amount instead. It never authorises a payment.
- **Server-authoritative ledger**: PostgreSQL RPCs enforce balances, state transitions, row locks, idempotency, paired debit/credit ledger entries, participant-scoped receipts, and audit events.

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 14 App Router, React 18, TypeScript 5 |
| Styling | Tailwind CSS v4 |
| Backend / data | Supabase Auth, PostgreSQL, Row-Level Security, PL/pgSQL RPCs |
| Optional face demo | `@vladmandic/face-api` with local model assets in `public/models/` |
| Optional hand / air-writing | `@mediapipe/tasks-vision`, `tesseract.js`, local assets in `public/models/` and `public/mediapipe/wasm/` |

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

The application depends on the hardened server RPCs and collections migration.

- **Existing Supabase project with data:** back up first, then apply `supabase/migrations/20261220_security_hardening_and_collections.sql` once in the Supabase SQL editor or through your migration workflow. Do **not** run `supabase/reset_and_init.sql` on a data-bearing project; it drops and recreates data.
- **New empty Supabase project:** initialize the baseline schema (for example from the ordered files in `supabase/migrations/`, or `supabase/reset_and_init.sql` only on an empty database), then apply `supabase/migrations/20261220_security_hardening_and_collections.sql`.
- **Demo seed:** `supabase/seed.sql` contains older demo identities (password `Password123!` if applied) and has not been verified against the hardened schema or a live Supabase project. Do not assume seeded accounts exist until the migration/seed have been applied and checked by the project owner.
- **Admin accounts:** admin accounts are provisioned by an operator (role assignment in SQL / operator tooling), never through signup. Signup always creates a customer or merchant.

### 4. Start the app

```powershell
npm run dev
```

Open `http://localhost:3000`. Camera features need HTTPS or `http://localhost:3000` and explicit browser permission; the payment flow itself does not need a camera.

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

- **Banner says "Database setup incomplete" or APIs return `503 SETUP_REQUIRED`:** the app is running, but the Supabase project has not had `supabase/migrations/20261220_security_hardening_and_collections.sql` applied. Paste that file (identical to the copy at the repo root) into the Supabase SQL editor, run it once, then reload. Never run `reset_and_init.sql` against a project that already has data.
- **`/api/health` shows `"database_ready": false, "setup_required": true`:** same cause. It flips to `true` within about 15 seconds of the migration being applied (the probe result is cached briefly).
- **Sign-in works but every screen shows a server error:** check `/api/health` first; an unmigrated database breaks all authenticated APIs because the profile query selects consent columns the migration adds.
- **Port 3000 already in use:** run `npm run dev -- -p 3001`.

## Honest limitations

- FPC is simulated and has no cash value; there are no deposits, payouts, refunds, or real payment rails.
- The built-in API rate limiter is in-memory per server instance. Multi-instance or serverless deployments should replace it with a shared store.
- Face and hand features are optional visual demos only. They are not identity verification, liveness detection, or payment authorization. Face templates are stored as numeric arrays in Supabase, protected by RLS/grants and bounded RPCs, but are not application-encrypted at rest; only enroll a demo face you are comfortable storing for this prototype.
- Customer Insights and Alerts, merchant analytics/customer views, and admin summary analytics are calculated in the browser from recent server-returned records (up to 50 transactions/requests); they are not historical data warehouses. Customer alert read/cleared state is local to the browser, and FacePay sends no alert emails or SMS.
- The admin console is intentionally read-only and least-data; account suspension/reactivation and balance or role edits are not implemented and would require backend/schema changes.
- In-app QR detection depends on browser `BarcodeDetector` support; the paste fallback and external phone-camera links always work. QR scanning was not exercised with a physical camera in this environment.
- Authenticated browser end-to-end verification and live email delivery depend on the Supabase project being migrated, configured with SMTP, and tested by the owner.
