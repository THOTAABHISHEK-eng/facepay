# FacePay Phase 5 — Complete UI/UX implementation handoff

Use the Phase 4 Calm Trust design system as the visual authority: warm-white surfaces, deep navy hierarchy, blue primary action, explicit FPC simulation label, redundant status language and no biometric-first styling.

## Customer handoff

| Screen | Purpose and integration | States and responsive behavior |
|---|---|---|
| Registration/login/recovery | Supabase Auth; registration creates account/profile through trusted metadata; recovery is independent of face | Loading disables submit; field errors preserve input; neutral recovery confirmation; mobile single column, desktop constrained form |
| Home and wallet | Read profile, wallet and recent server data; show `Simulated FPC — no cash value` | Skeleton, first-use empty, retry without fabricated values, populated with as-of time; mobile stack, desktop two-column |
| Recipient selection | Search permitted FacePay ID/name; no similarity scores in ordinary UI | Loading, no matches, service error, selected identity; camera optional and never required |
| Amount and review | Create server intent and display recipient, type, amount, note, source, balance after and expiry | Invalid amount, stale intent and insufficient balance; Edit preserves draft; focused mobile/desktop panel |
| Confirmation/result | Confirm server intent using standard path; optional face demo is a separate choice | Processing, completed, failed, cancelled, expired and unknown; timeout leads to status lookup; no blind retry |
| Receive | Display server-supported personal code/QR and identity context | Unsupported/empty/loading/error/ready; clearly separate receive from scan-to-pay |
| Activity/receipt | Query participant-scoped transactions and ledger detail | Search/filter, empty/no match, permission error, stable receipt reference; responsive list/table |
| Profile/privacy | Profile, password/session controls, consent state, revoke/delete and help | Save loading/error/success; deletion outcome explicit; no camera dependency |

## Merchant handoff

Merchant Overview reads dated simulated totals and pending requests. Collect creates an amount-bound server request with optional reference and expiry. Present displays business identity, amount, opaque code/QR and status. Transactions and detail expose only merchant-permitted records and timestamps. Business settings edits allowlisted fields only. Every screen has loading, no-activity, retry and terminal status states. Mobile prioritizes active collection; desktop may show a wider status grid.

## Admin handoff

Admin Overview is read-only and timestamped. Customer and Merchant directories show minimum fields needed for a defined operation. Transaction inspection shows intent, status history, ledger references and correlation ID. Audit monitoring shows actor, action, object, outcome, reason and timestamp. Privileged dialogs remain absent until authorization, owner, dual approval and audit policy exist. Admin never sees raw face embeddings, frames or ordinary similarity scores.

## Shared component rules

Use `RoleShell`, `BalanceSourceCard`, `AmountField`, `RecipientMerchantSummary`, `PaymentReview`, `TransactionStatusBadge`, `StatusTimeline`, `ReceiptDetail`, `ConsentDisclosure`, `FaceAuthorizationPanel`, `ResponsiveDataList`, `InlineError`, `LoadingSkeleton` and `SupportEntry`. Persistent labels, visible focus, keyboard access, screen-reader announcements, reduced motion and text alternatives are mandatory.

A successful implementation must work at narrow mobile width, desktop width, keyboard-only operation and camera-denied conditions. See [08-Comprehensive-Testing-Strategy.md](08-Comprehensive-Testing-Strategy.md).