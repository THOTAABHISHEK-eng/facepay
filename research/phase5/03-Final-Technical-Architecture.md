# FacePay Phase 5 — Final technical architecture

## Decision

Retain Next.js App Router, React, TypeScript, Tailwind, Supabase Auth/Postgres, the existing wallet/ledger model and optional browser CV components. Do not rewrite the application or introduce a new payment rail. Add server-side boundaries and focused routes around the current foundation.

## Layers

**Browser:** renders role-specific screens, validates basic form shape, requests camera permission only after opt-in, displays local face/gesture signals and calls authenticated server operations. It never owns role, balance, payment status or authorization truth.

**Next.js server boundary:** reads the authenticated session, checks role and ownership, creates payment intents, validates request data, maps safe errors and calls database RPCs. Protected UI routes are not sufficient without this layer.

**Supabase/Postgres:** enforces foreign keys, RLS, state transitions, scoped idempotency and atomic ledger updates. Database functions authenticate the caller before lookup and validate all payment invariants internally.

## Proposed route shells

Customer: `/customer/dashboard`, `/customer/pay`, `/customer/pay/person`, `/customer/pay/merchant`, `/customer/receive`, `/customer/activity`, `/customer/activity/[id]`, `/customer/profile`.

Merchant: `/merchant/dashboard`, `/merchant/collect`, `/merchant/transactions`, `/merchant/transactions/[id]`, `/merchant/business`.

Admin: `/admin/dashboard`, `/admin/customers`, `/admin/merchants`, `/admin/transactions`, `/admin/transactions/[id]`, `/admin/audit`.

Existing routes remain entry points. New routes are proposed and must not be claimed as implemented until created and tested.

## Payment architecture

A customer selects a recipient or merchant. The server creates an immutable payment intent with payer, counterpart, amount, type, note, expiry, one-time challenge and correlation ID. The review screen displays the server snapshot. Confirmation invokes a server operation that validates session, role, ownership, current state, expiry, amount, one-time challenge and scoped idempotency. The atomic transfer locks wallets in deterministic order, creates one transaction plus paired ledger entries, updates wallet cache if retained and consumes the intent.

A client timeout invokes status lookup using the original intent and idempotency key. It never submits a fresh transfer automatically. Merchant collection uses the same intent model with a merchant-owned request, opaque request token, expiry and one-use terminal state.

## Optional biometric architecture

`FaceScanner`, `HandGestureScanner`, `PalmVerificationScanner` and `AirWritingScanner` remain isolated UI/demo adapters. Their outputs are untrusted observations. A blink heuristic is not presentation-attack detection. MediaPipe hand landmarks are not palm identity. No biometric output authorizes a debit. The non-camera path is the default fallback and must be fully functional.

## Error and observability

Return `code`, safe `message`, `retryable`, stable `reference`, `correlation_id` and current status. Do not return SQL, tokens, embeddings, raw frames, or unnecessary similarity values. Audit state transitions and privileged operations with actor, object, outcome, reason and correlation ID. Never log passwords, OTPs, access tokens or biometric material.

## Architecture acceptance

The architecture is ready for implementation when M0 proves the build baseline, M1 proves role/session boundaries, M2 proves atomic transfer and idempotency, and only then does UI expansion proceed. See [07-Definitive-OpenCode-Implementation-Backlog.md](07-Definitive-OpenCode-Implementation-Backlog.md).