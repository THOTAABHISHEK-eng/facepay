# FacePay

> **Quick Navigation:** [About Project](#about-project) · [Tech Stack](#tech-stack) · [Node Modules](#node-modules) · [Running Instructions](#running-instructions) · [Demo Accounts](#demo-accounts)

---

## About Project

**FacePay** is a biometric digital payment prototype built with Next.js and Supabase. It combines in-browser facial recognition with an atomic double-entry ledger so users can enroll their face, recognize recipients by camera scan, and authorize FacePay Coin (FPC) transfers with face verification.

### Key Features
- **Unified Auth & Role Routing**: Single `/register` flow (Customer or Merchant) and single `/login` that routes to `/customer/dashboard`, `/merchant/dashboard`, or `/admin/dashboard`.
- **Biometric Face Enrollment & Recognition**: Customers enroll a 3-frame averaged 128-dimensional face embedding via webcam (`/enroll-face`) and can update it anytime from their dashboard. Merchants and Admins do not use face enrollment.
- **Face-Approved Payments**: Sending FPC requires the sender to verify their own face (`verify_my_face` RPC), with a **3-attempt limit** followed by a **5-minute cooldown**.
- **Circular Face Liveness UI**: Face scanning shows a circular guide, live face detection status, and blink feedback before capture.
- **Air-Writing Payments**: During customer registration, users choose one finish action—thumbs-up, closed fist, or hold hand still. They can later write an amount such as `100` in the air with their index finger; MediaPipe tracks the trail and browser OCR reads the digits before face approval.
- **Aadhaar-Style Face Liveness UI**: Face scanning uses a vertical face-shaped oval, live face detection, and blink feedback.
- **Three-Factor Payment Approval**: Customer transfers now require the selected air-writing finish gesture, an open-palm verification holding eight highlighted palm points steady, and face/blink verification before the transfer RPC is called.
- **Atomic Debit & Credit Ledger**: Transfers run inside `transfer_fpc` with row-level wallet locks (`FOR UPDATE`), idempotency keys, and paired `debit` + `credit` entries in `ledger_entries`.
- **Demo Starting Balance**: Newly registered accounts automatically receive **1,000 FPC** via the `handle_new_user` trigger.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 14 (App Router) + React 18 |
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

### 3. Configure Environment Variables
Create `.env.local` in the project root:
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

The air-writing and palm scanners use the MediaPipe hand-landmarker model and WASM runtime served from `public/models/hand_landmarker.task` and `public/mediapipe/wasm`, with a CPU fallback when browser GPU support is unavailable. Tesseract OCR is loaded for air-written digits. Camera permission is required. Run `supabase/migrations/20241014_payment_finish_gesture.sql` on an existing Supabase database before using the saved registration preference.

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
