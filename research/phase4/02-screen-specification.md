# FacePay Phase 4 — Complete screen-by-screen UI/UX specification

**Legend:** Existing route = verified route exists. Proposed = required redesign or new screen. Current behavior is not inferred from route existence.

## Shared and authentication screens

| Screen | Status and purpose | Components and actions | Required states and navigation |
|---|---|---|---|
| Landing | Existing `/`; explain simulated product and role entry | Product statement, `Simulated FPC — no cash value`, Customer, Merchant, Login, Learn how face demo works | Loading none; error route retry; success to role/register/login. Mobile single column; desktop centered content |
| Role selection | Proposed; distinguish paying from collecting | Customer and Merchant cards; Admin is never public signup | Empty N/A; error retry; success to role registration |
| Customer registration | Existing `/register`, redesign | Name, email, password, password confirmation, terms/privacy links, optional gesture preference; submit and login link | Validate required fields, email, password strength and duplicate safely; loading disables submit; errors preserve input; success continues to consent or Home |
| Merchant registration | Existing route family, redesign | Name, email, password, business name/category, contact and policy links | Same form states; success to Merchant Overview; no settlement claim |
| Login | Existing `/login` | Email/password, show password, forgot password, register link | Loading; invalid credentials; rate limit; network error; success role-based redirect; never expose account existence unnecessarily |
| Email/contact verification | Proposed only if product approves it | Code field, expiry, resend timer, channel summary | Incorrect, expired, capped and network states; success to setup; do not describe current signup as OTP-verified |
| Password recovery | Proposed | Email request, neutral confirmation, reset form, success route | Never reveal whether account exists; expiry and rate-limit handling; success to Login |
| Face consent/enrollment | Existing `/enroll-face`, redesign | Plain-language purpose, data captured, processing/storage statement, retention/deletion statement only when verified, Enroll, Skip, camera permission, retry, delete later | Pre-consent; camera loading; denied; no face; timeout; saved; skipped. Camera is never a gate |
| Profile setup | Proposed | Display name, FacePay ID, gesture preference, accessibility and notification choices | Loading profile; validation; saved; retry. Success to role Home |

## Customer screens

| Screen | Purpose and primary action | Components | Empty/loading/error/success behavior |
|---|---|---|---|
| Home dashboard | Orientation and quick actions | Simulated FPC balance card, Pay, Receive, recent activity, pending banner | Skeleton; first-use welcome; retry without fabricated balance; populated with last-updated time |
| Wallet details | Explain balance composition | Balance, earned/spent or ledger-derived values, disclaimer, activity link | Zero state; loading; unavailable balance; refreshed state |
| Pay hub | Separate payment intent types | Person, Merchant QR/request, unavailable methods labeled | Loading method availability; empty explanation; route selection |
| Recipient selection | Select a person before amount | Search by permitted identifier, recent recipients only if supported, identity summary | Loading results; no match; service error; selected recipient with change action |
| Merchant scan | Scan a merchant request | QR camera, manual code option, merchant identity, editable amount only when allowed | Camera denied, invalid code, expired request, manual fallback, merchant selected |
| Amount entry | Collect amount and note | Numeric AmountField, FPC unit, optional note, recipient/merchant summary | Empty amount; non-positive/non-integer/limit error; preserved input; continue to review |
| Payment review | Final intent boundary | Counterpart, identifier, type, amount, note, source, balance after, disclaimer, Confirm and pay, Edit, Cancel | Stale/expired intent; loading validation; no valid intent; success starts confirmation; no passive camera |
| Optional face interaction | Demonstration route after review | FaceScanner, explicit start, status text, cancel, Use another method | Model/camera/no-face/timeout; `face detected` or `blink detected`; fallback preserves intent |
| Payment result | Communicate terminal or unresolved state | Status icon plus text, amount, counterpart, reference, View receipt, Check status, Retry safely | Completed, processing, failed, cancelled, unknown. Unknown disables blind retry |
| Receive | Present receiving identity | Receive QR/code if protocol exists, FacePay ID, copy/share, close | Loading generation; unsupported feature explanation; code ready; regenerate only if supported |
| Activity | Find records | Search, status/type/date filters, transaction rows | Skeleton; no activity; no filter match; retry; populated list without color-only status |
| Transaction detail/receipt | Persistent proof and support | Parties, amount, source, status, timestamps, reference, ledger context, help | Loading; not found/no access; retry; complete detail. Download/share only if implemented |
| Pending resolution | Prevent duplicate payment | Status timeline, last update, Check status, Help, no-repeat message | Refreshing; prior data retained on failure; updated terminal result |
| Failed/cancelled resolution | Explain next step | Reason if safe, transaction reference, new attempt, change method, help | Retry creates a new intent; cancelled remains distinct from failed |
| Profile | Manage personal details | Name, FacePay ID, contact, role, save | Loading; validation; saved; retry preserving changes |
| Security and privacy | Account and biometric controls | Password, sessions, revoke, face consent state, delete/revoke, gesture preference | Re-auth where needed; deletion pending/completed; no biometric-only recovery |
| Help and recovery | Self-service support | Search/help categories, account recovery, transaction reference | Empty help; loading; unavailable; support reference when actually created |

## Merchant screens

| Screen | Purpose and primary action | Components | Required states |
|---|---|---|---|
| Merchant Overview | Dated collection summary | FPC demo totals, pending count, Start collection, recent statuses | No collections; loading; stale-data error; populated with timestamp |
| Collection creation | Create request | Amount, optional reference/note, expiry, Create request | Positive amount validation; loading; unauthorized/error; request created |
| Receive QR/code | Present request to customer | Merchant name, amount, request ID, code/QR, expiry, Cancel | Waiting; expired; cancelled; regenerated request only through server |
| Request status | Monitor server result | Status timeline, refresh, receipt link | Poll/refresh loading; unknown; completed/failed/expired/cancelled |
| Merchant transactions | Reconcile own records | Search/filter by date/status/reference, responsive table/list | Empty; loading; no matches; retry; populated |
| Merchant transaction detail | Inspect permitted record | Amount, request, customer context minimized, status, timestamps, help | Not found/no access; loading; populated |
| Business profile/settings | Manage business data | Business name/category/contact, collection preferences | Save loading; validation; success; preserved error |

## Admin screens

All admin screens are proposed. They require server-side role checks and a defined operator owner.

| Screen | Purpose and primary action | Required data and constraints | States |
|---|---|---|---|
| Admin Overview | Read-only operational view | Demo counts, data freshness, unresolved operational alerts only when backed by records | Partial metrics are labeled; loading, empty and retry |
| Customer directory/detail | Locate a customer | Minimum profile fields, status, transaction references; no embedding or raw camera data | Search/no matches/no access/loading |
| Merchant directory/detail | Locate merchant | Business fields, status, request and transaction references | Same states |
| Transaction explorer | Find a record | Reference, parties, amount, status, date, correlation ID | Filter validation, no matches, retry, results |
| Transaction investigation | Explain what happened | Intent, transaction, ledger entries, status transitions, audit references; immutable display | Missing record, permission error, loaded trace |
| Audit view | Show recorded actions | Actor, action, object, outcome, reason, time, correlation ID | Empty, loading, filter error, result |
| Privileged action dialog | Conditional only | Explicit permission, reason, impact, confirmation, audit result, dual approval if required | Forbidden, conflict, pending approval, completed audit; do not build by default |

## Responsive and accessibility rules

Mobile uses one-column flows, bottom navigation for customers, sticky but non-obstructive primary actions, safe-area camera controls and filter bottom sheets. Desktop uses a centered customer content area and left rails for merchant/admin.

Every input has a persistent label, associated error, keyboard path and visible focus. Status uses text, icon and shape. Camera actions have text alternatives. Reduced-motion mode removes nonessential transitions. Browser back, Escape and Cancel never submit a payment. See [03-design-system.md](03-design-system.md).