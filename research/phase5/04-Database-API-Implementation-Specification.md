# FacePay Phase 5 — Database and API implementation specification

## Preserve and extend

Preserve `profiles`, `wallets`, `payment_sessions`, `transactions`, `ledger_entries` and `face_enrollments` as the compatibility foundation. Add `payment_intents`, `merchant_requests` and `audit_events` only where the corresponding flows are approved. A separate `sessions/devices` table is optional if Supabase session controls cannot provide the required UI.

## Required rules

`profiles.role`, wallet balances, transaction status, consent state, audit rows and biometric templates are server-controlled. `wallets` has one owner and fixed `FPC` denomination. Amounts are positive integers. `ledger_entries` has positive amounts, a valid direction and at most one debit and one credit per completed transaction. Public IDs are unique. Payment intent identity and amount become immutable after review.

Use a scoped unique idempotency constraint such as `(payer_id, operation, idempotency_key)`. Authenticate before reading it. A repeated request from the same payer and operation returns the original safe result. A key from another user cannot reveal or reuse the first result.

## State transitions

```text
created -> awaiting_confirmation -> processing -> completed
created -> cancelled
awaiting_confirmation -> cancelled | expired
processing -> completed | failed | unknown
unknown -> processing | completed | failed
```

Do not mutate completed ledger entries. A future correction or refund is a separately specified transaction, not an edit.

## Server operations

`create_payment_intent`: authenticated customer; validates target, positive amount, supported type and expiry; returns intent ID, safe counterpart snapshot, amount, source label and expiration.

`confirm_payment_intent`: authenticated owner; validates state, ownership, expiry, one-time challenge, current target and amount; invokes atomic transfer and returns status/reference.

`get_payment_status`: participant-scoped; returns status, amount, counterpart, timestamps, reference and safe reason.

`create_merchant_request`: authenticated merchant; creates amount-bound request with opaque token and expiry.

`cancel_merchant_request`: owner-only before terminal state; records cancellation.

`search_recipient`: authenticated customer; prefer FacePay ID or normalized permitted identifiers. Face search, if retained, is rate-limited, bounded and never an authorization path.

## Existing RPC corrections

The current `transfer_fpc` performs useful wallet locking and paired ledger inserts, but accepts `face_match_confidence`, `gesture_verified` and an optional session identifier from the client. Those fields must not decide authorization. The function also checks a globally unique idempotency key before caller validation. Replace this with authenticated-first, payer-scoped lookup and a server-created intent.

The current profile policy allows a user to update its own row. Add a field allowlist or trusted function so role, status, wallet-related flags and biometric state cannot be client-updated. Restrict biometric row reads to owner or a minimal server function; ordinary admin screens must not expose raw templates or scores.

## Error codes

Use stable codes: `AUTH_REQUIRED`, `FORBIDDEN_ROLE`, `NOT_FOUND`, `INTENT_EXPIRED`, `INTENT_STALE`, `INTENT_ALREADY_USED`, `INVALID_AMOUNT`, `INSUFFICIENT_BALANCE`, `DUPLICATE_REQUEST`, `REQUEST_EXPIRED`, `REQUEST_CANCELLED`, `STATUS_UNKNOWN`, `RATE_LIMITED`, `CAMERA_OPTIONAL_FAILURE` and `INTERNAL_ERROR`.

## Migration order and rollback

1. Add tests and field restrictions without changing transfer semantics.
2. Add payment intent and scoped idempotency tables/indexes.
3. Add state constraints and status mapping.
4. Add merchant request protocol.
5. Add audit events and writers.
6. Add biometric deletion/consent metadata only after privacy approval.

Each migration needs a forward validation query, a rollback note and RLS tests using customer A, customer B, merchant and admin identities. Do not run the destructive `reset_and_init.sql` against any environment containing data without an explicit backup and approval.