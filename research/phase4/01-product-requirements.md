# FacePay Phase 4 — Final product requirements document

**Status:** Authoritative Phase 4 blueprint  
**Audience:** Solo developer implementing Phase 5 in OpenCode  
**Evidence rule:** **Verified** means present in reviewed source or SQL. **Proposed** means a Phase 4 requirement. **Unverified** means the repository contains a route or concept but the complete behavior was not established.

## Product decision

FacePay is a closed, simulated FPC wallet prototype. FPC has no cash value, cannot be withdrawn, cannot connect to UPI, banks, cards, Aadhaar, or external settlement, and must be labeled as simulated wherever it appears.

The product promise is: identify the intended recipient or merchant, show the exact simulated amount and source, request an explicit confirmation, and explain the resulting state. Face interaction is an optional demonstration signal. It is not a required login method, a certified liveness check, or a secure financial authorization factor.

The application has three separate products:

| Role | Core job | Allowed scope |
|---|---|---|
| Customer | Pay, receive, inspect and recover simulated FPC activity | Own profile, own wallet, own transactions, permitted recipient discovery |
| Merchant | Create and monitor simulated collection requests | Own business profile, own requests, own transaction records |
| Admin | Investigate platform operations | Least-privilege read-only monitoring first; privileged actions only after policy and audit design |

## Verified baseline and decisions

The repository is a Next.js App Router application using React, TypeScript, Tailwind, Supabase Auth/Postgres, face-api, MediaPipe and Tesseract. Verified routes include `/`, `/register`, `/login`, `/enroll-face`, `/customer/dashboard`, `/merchant/dashboard`, and `/admin/dashboard`. SQL defines profiles, wallets, payment sessions, transactions, ledger entries and face enrollments. The transfer RPC creates paired debit/credit ledger entries and uses an idempotency key, but the current implementation accepts client-provided face and gesture fields and checks a globally unique idempotency key before caller validation.

Preserve these routes and the existing atomic ledger concept. Modify the authorization boundary before expanding the UI. Existing face descriptors, blink heuristics, hand landmarks and OCR remain optional prototype components until separately validated.

## Scope

### Customer requirements

- Create and access an account with email/password and an independent recovery route.
- View a clearly labeled simulated FPC balance and ledger activity.
- Pay a person by permitted FacePay ID or supported recipient search.
- Pay a merchant through a supported request or QR protocol, if implemented.
- Receive through a personal identifier or QR/code, if the server protocol supports it.
- Review recipient, merchant, amount, note, source and balance impact before confirmation.
- View completed, pending, failed, cancelled and unknown outcomes with a stable reference.
- Open a receipt and contextual help route.
- Choose whether to enroll a face demonstration and delete or revoke it when supported.
- Use the account and payment flow without camera, face, hand gesture or air-writing input.

### Merchant requirements

- Register a merchant profile with business name and category.
- View dated simulated collection totals and recent activity.
- Create an amount-bound collection request with optional reference and expiry.
- Present a server-generated request code or QR only after the protocol is defined.
- See server-confirmed waiting, completed, failed, expired and cancelled states.
- Search and inspect own transaction records without seeing customer biometric data.
- Manage business profile and collection preferences.

### Admin requirements

- See timestamped demo-platform counts and data freshness.
- Search customers, merchants and transactions using least necessary data.
- Inspect transaction and ledger context without editing immutable records.
- View audit events when the audit table and event writers exist.
- Defer suspension, refund, role changes and other high-impact actions until owner, permission, dual-control and audit requirements are approved.

## Non-goals

Real money, cash-out, bank or UPI connectivity, card acquiring, external merchant settlement, Aadhaar or government identity verification, certified presentation-attack detection, palmprint or palm-vein identity, a gesture as a secret, guaranteed refunds, and real-world dispute handling are outside this release.

## Product rules

1. Every balance says `Simulated FPC — no cash value`.
2. Every payment begins with a server-created intent containing the payer, payee or merchant, amount, expiry and one-time challenge reference.
3. The browser never decides that a transfer is authorized. Client camera results are untrusted input.
4. A timeout leads to status lookup. It never silently submits a second transfer.
5. A retry creates a new attempt only after the original state is terminal or the server explicitly returns the original result for the same idempotency key.
6. A success receipt includes the amount, counterpart, timestamp, status and reference.
7. Face UI says `face detected`, `blink detected`, or `match signal received` where applicable. It never says `liveness confirmed`.
8. Hand UI says `gesture detected` or `hand pose detected`. It never says `palm verified`.
9. No essential path requires a camera.
10. Admin views do not expose raw embeddings, camera frames or similarity scores.

## Payment state contract

| State | Meaning | Customer action |
|---|---|---|
| `created` | Intent exists but is not yet ready for confirmation | Review or cancel |
| `awaiting_confirmation` | User is on the final review step | Confirm, edit or cancel |
| `processing` | Server accepted the attempt and outcome is not terminal | Check status; do not duplicate |
| `completed` | Paired ledger entries were committed | View receipt |
| `failed` | No successful transfer was committed | Review reason and start a new attempt |
| `cancelled` | User or merchant cancelled before completion | Return to edit or start again |
| `expired` | Intent or request passed its expiry | Create a new intent |
| `unknown` | Client lost the response and server status is not yet known | Refresh status or contact support |

The existing SQL uses narrower `pending`, `success` and `failed` values. Phase 5 must map or migrate those values deliberately before the UI claims the richer contract.

## Acceptance criteria for the product

- A new customer can skip all camera features and reach Home.
- A customer can identify a recipient, enter a positive FPC amount, review it, confirm it, and receive a stable result.
- A wrong recipient or insufficient balance cannot create a completed ledger transfer.
- Duplicate submits return one transaction result and one debit.
- A network timeout never causes a blind duplicate transfer.
- A merchant can see whether its request is waiting, completed, failed, expired or cancelled from server data.
- An admin cannot be reached by changing a browser profile field or client route.
- All important states are understandable without color, camera, audio or gesture.
- No screen suggests FPC is redeemable or that the webcam is certified biometric security.

## Phase 5 dependency order

Implement authorization and payment state correctness first. Then add onboarding/recovery and consent. Then build customer payment and receipt screens. Add merchant collection and admin investigation after their server contracts exist. Revisit optional biometric demonstrations last.

See [02-screen-specification.md](02-screen-specification.md), [05-technical-architecture.md](05-technical-architecture.md), [07-security-privacy.md](07-security-privacy.md), and [08-implementation-backlog.md](08-implementation-backlog.md).