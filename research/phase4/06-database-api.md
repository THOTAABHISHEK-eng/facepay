# FacePay Phase 4 — Database and API requirements

## Current verified schema

The SQL contains `profiles`, `wallets`, `payment_sessions`, `transactions`, `ledger_entries` and `face_enrollments`. Wallet balance is derived from earned minus spent. `transfer_fpc` locks wallet rows and writes debit/credit entries. Current status values and fields are narrower than the Phase 4 product contract, so migration must be explicit.

## Proposed entities

| Entity | Required fields and rules |
|---|---|
| `profiles` | `id`, normalized contact, role, status, public FacePay ID, merchant fields, created/updated timestamps. Role and status are server-controlled. |
| `wallets` | One per owner, currency fixed to `FPC`, non-negative balance or atomic earned/spent cache, version and timestamps. No direct client update. |
| `payment_intents` | Payer, payee or merchant, amount, type, note, state, expiry, nonce hash, consumed timestamp, correlation ID. Immutable identity and amount after confirmation. |
| `transactions` | Intent ID, payer, payee/merchant, amount, terminal/non-terminal status, idempotency scope, reference, timestamps. |
| `ledger_entries` | Transaction, wallet, owner, debit/credit direction, positive amount, created time. Exactly one debit and one credit for a completed P2P transfer. |
| `merchant_requests` | Merchant, intent, display code hash or opaque token, amount, expiry, state, created/updated times. One-use semantics. |
| `biometric_templates` | Optional, owner, modality, model version, encrypted template, consent version, created/deleted timestamps. Minimal server access; no raw camera media. |
| `audit_events` | Actor, action, object, outcome, reason, correlation ID, timestamp. Append-only. |
| `sessions/devices` | Owner, device/session reference, first/last seen, revoked time where supported by auth architecture. |

## Constraints

Use UUID primary keys, positive integer FPC amounts, foreign keys, unique public IDs, unique wallet owner, state transition checks, scoped unique idempotency `(payer_id, operation, key)`, one active template per modality, and ledger direction uniqueness per transaction. Prefer immutable ledger entries and derive or reconcile balance from them.

## API/server actions

| Operation | Authorization and output |
|---|---|
| `create_payment_intent` | Authenticated customer; validates recipient, role, amount and expiry; returns intent ID, display snapshot, expiry and correlation ID |
| `get_payment_intent` | Payer, payee or merchant for that intent; returns state and display-safe fields |
| `confirm_payment_intent` | Intent owner only; validates one-time challenge and current state; returns processing or terminal reference |
| `get_payment_status` | Authorized participant; returns state, reference, timestamps and safe reason |
| `create_merchant_request` | Authenticated merchant; validates amount and expiry; returns opaque display token |
| `cancel_merchant_request` | Owning merchant before terminal state; records cancellation |
| `search_recipient` | Authenticated customer; rate-limited, minimal fields, no open-ended biometric scores |
| `get_activity` / `get_transaction` | Participant-scoped RLS/server authorization |
| `update_profile` | Field allowlist; role/status/wallet/face flags excluded from client updates |
| `enroll_face_demo` / `delete_face_demo` | Explicit consent, owner scope, audit event, no raw image storage |
| `admin_search_*` | Server role and least-data policy; read-only by default |

## RLS and RPC rules

Enable RLS on every exposed table. Deny direct client inserts into transactions and ledger entries. Deny direct updates to role, wallet balance, ledger, payment status, consent audit and biometric template data. RPCs must authenticate before idempotency lookup, bind keys to caller and operation, validate ownership and enforce state transitions internally.

## Migration policy

Do not edit SQL speculatively during Phase 4. Phase 5 should add migrations in dependency order: authorization hardening, payment intents and scoped idempotency, status contract, merchant requests, audit events, then optional biometric data controls. Every migration gets rollback notes and RLS tests.