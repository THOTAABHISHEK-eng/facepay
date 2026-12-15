# FacePay

> **Quick Navigation:** [About Project](#about-project) · [Tech Stack](#tech-stack) · [Node Modules](#node-modules) · [Running Instructions](#running-instructions) · [Testing](#testing) · [Demo Accounts](#demo-accounts)

---

## About Project

**FacePay** is a biometric digital payment prototype built with Next.js and Supabase. It combines in-browser facial recognition with an atomic double-entry ledger so users can enroll their face, recognize recipients by camera scan, and authorize FacePay Coin (FPC) transfers with face verification.

### Key Features
- **Unified Auth & Role Routing**: Single `/register` flow (Customer or Merchant) and single `/login` that routes to `/customer/dashboard`, `/merchant/dashboard`, or `/admin/dashboard`.
- **Biometric Face Enrollment & Recognition**: Customers enroll a 3-frame averaged 128-dimensional face embedding via webcam (`/enroll-face`) and can update it anytime from their dashboard. Merchants and Admins do not use face enrollment.
- **Face-and-Hand Payment Review**: The dashboard sends the captured face and hand samples to `transfer_fpc_verified`, which compares them with the current account templates using fixed server-side thresholds in the same database call as the atomic transfer.
- **Circular Face Liveness UI**: Face scanning shows a circular guide, live face detection, and requires a blink before accepting a face sample. This client-side check is a prototype liveness signal, not presentation-attack detection.
- **Hand-Pose Enrollment**: Customers can store four normalized MediaPipe pose templates (open palm, fist, thumbs-up, and two-finger/peace) at `/enroll-hand`. Payment review compares a selected pose with that account's saved template. This is experimental pose matching, not validated identity biometrics.
- **Amount Entry**: An editable numeric field and on-screen keypad support any positive whole-number amount, with 10/20/50/100 FPC quick presets. Optional air-writing locks one digit at a time when the index finger is lowered (or “Lock digit” is pressed); finger-count mode remains available for 10/20/30/40/100 FPC. Hand-pose verification is still required during payment approval.
- **Atomic Debit & Credit Ledger**: Transfers run inside `transfer_fpc` with row-level wallet locks (`FOR UPDATE`), idempotency keys, and paired `debit` + `credit` entries in `ledger_entries`.
- **Demo Starting Balance**: Newly registered accounts automatically receive **1,000 FPC** via the `handle_new_user` trigger.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 16 (App Router) + React 19 |
| **Language** | TypeScript 5 |
| **Styling** | Tailwind CSS v4 |
| **Backend & Database** | Supabase (Auth, PostgreSQL, Row-Level Security, PL/pgSQL RPCs) |
| **Face Recognition** | `@vladmandic/face-api` (TinyFaceDetector, 68-point landmarks, 128-d ResNet descriptor in `public/models/`) |

---

## Node Modules

### Production Dependencies
- `@supabase/ssr` - Creates browser and server Supabase clients with cookie/session handling for Next.js.
- `@vladmandic/face-api` - Runs client-side face detection, landmark alignment, and 128-dimensional face embedding extraction in the browser.
- `next` - Full-stack React framework providing App Router, routing, bundling, and dev/production servers.
- `react` - Core UI library for building component-based interfaces and managing client state.
- `react-dom` - Renders React components into the browser DOM.

### Development Dependencies
- `@tailwindcss/postcss` - PostCSS plugin that compiles Tailwind CSS v4 utility classes.
- `@tailwindcss/turbopack` - Tailwind CSS integration for Next.js Turbopack builds.
- `@types/node` - TypeScript type definitions for Node.js APIs.
- `@types/react` - TypeScript type definitions for React.
- `@types/react-dom` - TypeScript type definitions for React DOM.
- `eslint` - Static code linter for catching syntax and style issues.
- `eslint-config-next` - Next.js recommended ESLint ruleset.
- `tailwindcss` - Utility-first CSS framework used to style all pages and components.
- `typescript` - Static type checker (`tsc`) for `.ts` and `.tsx` files.

---

## Running Instructions

### 1. Install Dependencies
```powershell
cd C:\Anirudh\Coding\facepay
npm install
```

### 2. Initialize Supabase Database
Open your Supabase project → **SQL Editor** and run:
1. `supabase/reset_and_init.sql` — Drops old tables/data and creates all tables, RLS policies, signup triggers, face RPCs, and `transfer_fpc`.
2. `supabase/seed.sql` *(optional)* — Populates demo accounts, wallets, sample embeddings, and sample transactions.
3. `supabase/update_face_rpcs.sql` *(only if updating RPCs on an existing DB without wiping data)*.
4. `supabase/migrations/20241014_hand_gesture_enrollments.sql` — Adds restrictive hand-pose storage and owner-scoped enrollment/verification RPCs. Apply this to an existing database before using hand enrollment or payment pose checks. Do not run `reset_and_init.sql` merely to install this feature because it deletes application data.
5. `supabase/migrations/20241015_verified_transfers.sql` — Adds the biometric transfer RPC and revokes authenticated access to the older unverified `transfer_fpc` RPC. Apply after the hand-pose migration before using the updated payment flow.

### 3. Configure Environment Variables
Create `.env.local` in the project root:
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

The hand scanners load the MediaPipe hand-landmarker WASM runtime and model in the browser from the jsDelivr and Google Cloud public CDNs. Camera permission and a network connection are required.

> **Security note:** The current migration compares submitted face and hand vectors with account templates inside the same server-side transfer RPC, and revokes authenticated access to the old unverified transfer function. However, both vectors and blink/liveness capture originate in the browser, so an authenticated client could submit replayed or fabricated vectors. MediaPipe tracks hand poses; it does not identify a person, and the hand template is not a validated biometric. Do not use this prototype to authorize real-money payments without trusted capture, robust anti-spoofing, rate limits, and a professional security review.

### 4. Start the App
```powershell
npm run dev
```
Open `http://localhost:3000`.

### Useful Scripts
- `npm run dev` — Starts the Next.js development server.
- `npm run build` — Builds the production bundle.
- `npm run start` — Runs the production server.
- `npm run lint` — Runs ESLint.
- `npm test` — Runs the Vitest unit tests.

## Testing

Run `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run build` before submitting changes. The current unit tests cover digit recognition (0–9), separate-stroke entry such as `100`, input limits, and required hand-pose/payment approval prerequisites.

---

## Demo Accounts

If you ran `supabase/seed.sql`, all seeded accounts use password **`Password123!`**:

| Role | Email | FacePay ID | Notes |
| --- | --- | --- | --- |
| **Admin** | `admin@facepay.demo` | `FP-ADMIN001` | Redirects to `/admin/dashboard` |
| **Customer** | `alice@facepay.demo` | `FP-ALICE001` | Starts with 880 FPC (after seeded tx) |
| **Customer** | `bob@facepay.demo` | `FP-BOB00002` | Starts with 450 FPC |
| **Customer** | `charlie@facepay.demo` | `FP-CHARLIE3` | Starts with 225 FPC |
| **Merchant** | `coffee@facepay.demo` | `FP-COFFEE01` | Brew & Bean Cafe (`MER-COFFEE01`) |
| **Merchant** | `books@facepay.demo` | `FP-BOOKS002` | PageTurner Books (`MER-BOOKS002`) |
