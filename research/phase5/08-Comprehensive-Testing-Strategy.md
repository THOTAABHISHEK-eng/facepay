# FacePay Phase 5 — Comprehensive testing strategy

## Unit tests

Test amount validation, FacePay ID normalization, state transition guards, error-code mapping, balance calculation, FPC label formatting, receipt formatting and retry decision logic. Test that unknown/processing states do not enable a fresh submit.

## Integration and database tests

Use customer A, customer B, merchant and admin identities. Verify RLS for profiles, wallets, payment sessions, transactions, ledger entries and biometric rows. Attempt role promotion, wallet update, direct transaction insert, direct ledger insert, cross-user reads, merchant/customer cross-access and admin-only reads.

Test valid P2P transfer, wrong recipient, self-transfer, invalid amount, insufficient balance, missing wallet, expired intent, stale intent, wrong owner, cancelled intent, duplicate idempotency key, cross-user key reuse, concurrent transfers and transaction rollback. Assert exactly one debit and one credit for success and no ledger change for rejected attempts.

## Security tests

Tamper client-supplied face confidence, gesture flags, amount, recipient, session ID and status. Invoke RPCs without authentication and with wrong roles. Test SSR/session expiry, revoked sessions, refresh behavior and service key absence from browser bundles. Inspect logs for secrets, OTPs, tokens, embeddings and camera media.

## Merchant tests

Create a valid request, scan/use code, confirm as a customer, observe merchant status, cancel before confirmation, expire request, repeat code and try a forged/altered code. Verify only one terminal result and no inferred success from a client callback.

## Biometric and privacy tests

Skip enrollment, deny camera permission, use no camera, stop camera, fail model load, fail face detection, delete/revoke enrollment and confirm remaining account/payment access. Check UI copy for absence of `liveness confirmed`, `palm verified`, real-money or secure-financial-auth claims. Ensure ordinary roles cannot read templates or scores.

## UI and accessibility tests

Run keyboard-only and screen-reader checks for forms, dialogs, tabs, tables, camera controls, QR alternatives and status announcements. Test text scaling, contrast, reduced motion, 320px mobile, tablet and desktop. Verify every essential action works without color, audio, camera, gesture or fine motor precision.

## End-to-end release criteria

Release requires successful authenticated onboarding, independent recovery, customer standard payment, receipt/detail, timeout status lookup, merchant collection status, admin isolation and complete empty/loading/error/success states. Release is blocked by self-promotion, duplicate debit, blind retry, raw biometric exposure, camera-only access, failed RLS isolation, or unsupported biometric/FPC claims.

Record actual commands, environment, test identities, timestamps, failures and fixes. Do not mark a behavior `TESTED` from source inspection alone.