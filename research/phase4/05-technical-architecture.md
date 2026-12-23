# FacePay Phase 4 — Technical architecture specification

## Baseline

Keep Next.js App Router, React, TypeScript, Tailwind, Supabase Auth/Postgres, `@vladmandic/face-api`, MediaPipe and Tesseract where their current roles remain justified. Do not replace the stack without evidence. This document distinguishes current source findings from proposed architecture.

## Route structure

```text
/                         landing
/register                 role selection or shared registration
/customer/register        customer-specific registration if retained
/merchant/register        merchant-specific registration if retained
/login                    login
/recover                  password/account recovery
/verify-contact           optional approved contact verification
/enroll-face              optional face demo enrollment
/customer                 customer shell
/customer/dashboard       Home
/customer/pay             Pay hub
/customer/pay/person      recipient and amount flow
/customer/pay/merchant    QR/request flow
/customer/receive         receive code
/customer/activity        history
/customer/activity/[id]   receipt/detail
/customer/profile         profile/settings/help
/merchant                 merchant shell
/merchant/dashboard       Overview
/merchant/collect         collection creation/presentation
/merchant/transactions    list
/merchant/transactions/[id] detail
/merchant/business        business settings
/admin                    admin shell
/admin/dashboard          operations overview
/admin/customers          directory
/admin/merchants          directory
/admin/transactions       explorer
/admin/transactions/[id]  investigation
/admin/audit              audit events
```

Route protection is a convenience layer. Server-side authorization is authoritative.

## Frontend structure

Use role shells and shared primitives. Keep camera components isolated behind `FaceAuthorizationPanel`, `GestureChoice`, `QRScanner` and `AirWritingInput`. The payment UI owns a client-side draft, but the server-created intent owns recipient, amount, expiry and authorization state.

Suggested modules:

```text
src/components/{layout,payment,transaction,forms,biometric,feedback}
src/lib/{supabase,auth,permissions,formatters,errors}
src/server/{payment-intents,transfers,merchant-requests,admin,audit}
app/{customer,merchant,admin}/...
supabase/migrations/...
```

## Responsibility split

**Browser:** render forms, request camera permission after opt-in, display local scanner signals, call authenticated server endpoints, show status. It does not set role, balance, transaction status or authorization truth.

**Server actions/Route Handlers/Edge Functions:** validate session and role, create and expire intents, enforce ownership, validate amount and recipient, consume one-time challenges, call an atomic ledger function, return stable references, and write audit events.

**Database:** enforce foreign keys, check constraints, unique scoped idempotency, immutable ledger writes, allowed state transitions, RLS and stored procedure authorization. Do not expose service-role secrets to the browser.

## Payment lifecycle

1. `create_payment_intent` validates payer, payee/merchant, amount and expiry.
2. UI renders the returned intent and balance snapshot.
3. `authorize_payment_intent` checks session, ownership, current state, expiry, amount and one-time challenge.
4. `complete_transfer` locks both wallets in deterministic order, inserts one transaction and paired ledger entries, updates balance cache if retained, and marks the intent consumed.
5. `get_payment_status` returns the same reference after timeout or retry.
6. Merchant and customer screens read server status, never infer success from a camera callback or QR scan.

## Error contract

Return machine-readable `code`, stable `reference`, safe user-facing `message`, `retryable` and `status`. Do not return embeddings, raw SQL, similarity scores, access tokens or account-enumeration signals. Log correlation ID, actor, object, outcome and timing without secrets or biometric material.

## Optional biometric boundary

Face and hand components may emit local signals for demonstration. They cannot authorize a debit. If face matching remains in the prototype, restrict it to explicit 1:1 or sandbox recipient discovery, rate-limit it, minimize returned attributes and remove similarity values from ordinary UI. Never call MediaPipe hand landmarks palm identity.

## Performance and device constraints

Use low-resolution camera input, bounded frame rates, one model at a time, cleanup on route exit and a text fallback. Benchmark the production build on the target laptop and a lower-end device before setting claims about FPS, memory or battery. Self-host and version-pin model assets where licensing allows.

## Technical acceptance

Test authenticated customer A, customer B, merchant and admin identities. Verify server role checks, RLS, stale intents, expiry, concurrent transfers, duplicate submissions, timeouts, wrong owners, direct profile updates, raw biometric access and admin route bypasses.