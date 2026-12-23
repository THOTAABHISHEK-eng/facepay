# FacePay Phase 4 — Testing and acceptance checklist

## Product boundary

- [ ] Landing, registration, wallet, review, result, receipt and merchant screens state `Simulated FPC — no cash value`.
- [ ] No copy claims UPI, banking, settlement, cash-out, real money, certified liveness, palm identity or guaranteed protection.
- [ ] Customer, merchant and admin navigation are visibly distinct.

## Authentication and authorization

- [ ] Customer A cannot change their role, status, wallet, face enrollment flag or audit fields.
- [ ] Customer A cannot access customer B's profile, wallet, ledger, intent or transaction.
- [ ] Merchant cannot access another merchant's requests or customer biometric data.
- [ ] Admin access is checked on the server, not only by client route logic.
- [ ] Expired and revoked sessions are denied.
- [ ] Password recovery works without camera or gesture.
- [ ] Contact verification, if enabled, has expiry, resend cooldown, attempt cap and neutral errors.

## Payment correctness

- [ ] Recipient selection precedes amount entry and review.
- [ ] Review shows counterpart, amount, note, source, balance after and intent reference.
- [ ] Invalid amount, self-payment, unknown recipient and insufficient balance create no completed ledger transfer.
- [ ] Confirm uses a server-created intent and one-time challenge.
- [ ] Client-provided face confidence or gesture flags cannot authorize a transfer.
- [ ] Concurrent transfers cannot overspend.
- [ ] Same scoped idempotency key produces one transaction and one debit.
- [ ] Same key from another user cannot return the first user's result.
- [ ] Browser refresh or network timeout leads to status lookup, not blind resubmission.
- [ ] Retry after terminal failure creates a new reference.
- [ ] Ledger entries balance and are immutable from the client.

## State and receipt behavior

- [ ] Created, awaiting confirmation, processing, completed, failed, cancelled, expired and unknown states have distinct copy.
- [ ] Pending/unknown states discourage duplicate payment.
- [ ] Completed receipt shows amount, counterpart, timestamp, status and stable reference.
- [ ] Failed result explains a safe next step without falsely saying money moved.
- [ ] Activity and detail screens agree with the ledger and transaction record.

## Merchant workflow

- [ ] Merchant request binds merchant, amount, expiry and one-use token.
- [ ] Customer sees merchant identity and amount before confirmation.
- [ ] Duplicate scan resolves the existing request instead of creating a second charge.
- [ ] Merchant status comes from server data, not client scan callbacks.
- [ ] Expired and cancelled requests cannot complete.
- [ ] Merchant records do not imply external settlement or payout.

## Biometric and camera behavior

- [ ] Enrollment is optional and consent is separate from account creation.
- [ ] Camera permission is requested only after opt-in.
- [ ] Camera denial, model failure, no-face and timeout states offer a non-camera route.
- [ ] Face labels describe observation, not secure liveness.
- [ ] Hand labels describe pose or gesture, not palm identity.
- [ ] Raw camera frames are not stored by default.
- [ ] Delete/revoke behavior is tested for active and retired templates if biometric storage remains.

## Accessibility and responsive QA

- [ ] All flows work with keyboard and visible focus.
- [ ] Screen readers receive labels, status changes and error associations.
- [ ] Status is not color-only.
- [ ] Text scaling and long names do not clip essential information.
- [ ] Reduced motion removes nonessential transitions.
- [ ] 320px mobile, tablet and desktop layouts are usable.
- [ ] Non-camera route supports every essential account and payment action.

## Admin and logging

- [ ] Admin views are least-data and do not show raw embeddings, frames or similarity scores.
- [ ] Privileged actions are absent or explicitly permissioned, confirmed and audited.
- [ ] Audit events record actor, action, object, outcome, reason and correlation ID.
- [ ] Logs contain no access tokens, passwords, OTPs, embeddings or camera media.
- [ ] Data freshness is visible on operational summaries.

## Release gate

Release is blocked if any role escalation, duplicate debit, blind retry, unsupported biometric claim, missing non-camera path, raw biometric exposure or untested server authorization is found.