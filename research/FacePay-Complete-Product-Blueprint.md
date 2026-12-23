# FacePay product discovery and redesign blueprint

**Research snapshot:** 20 December 2026. **Prepared by:** Manus AI. **Scope:** Product requirements, competitor evidence, UI/UX patterns, technical feasibility, database architecture, threat model, implementation roadmap, and read-only codebase audit for a simulated FPC wallet. The attached evidence notes hold detailed competitor-by-competitor source records. No application code or database files were changed.

## Product decision

FacePay should be a **closed, simulated-balance prototype** that demonstrates clear payment intent and accessible account recovery, not a claim of bank-grade face authentication. The current webcam stack can demonstrate local face similarity and gesture interaction, but it cannot establish that camera input came from a genuine sensor or that a real person authorized a real payment. Keep FPC explicitly non-redeemable, use server-owned transaction authorization, and do not expand into real funds, UPI, Aadhaar, or third-party settlement without a separate legal and security program. [1] [2]

The differentiated prototype proposition should be **“confirm the exact payment, then use a biometric interaction as a local demonstration signal.”** Make face verification optional in usability studies, retain a manual alternative, and avoid treating a gesture as a secret factor. The most valuable work is not adding more biometric modes. It is closing gaps between account setup, consent, payment confirmation, failure recovery, transaction receipts, and merchant reconciliation.

## 1. Product context and verified repository audit

### Existing implementation found

The repository is a Next.js App Router application with React, TypeScript, Tailwind, Supabase Auth/Postgres, `@mediapipe/tasks-vision`, `@vladmandic/face-api`, and Tesseract.js. The package manifest currently resolves Next.js in the 14.2 line, React 18.3, and Tailwind 4. The README describes FPC as demo currency and lists customer, merchant, and admin routes.

Verified pages include `/`, `/register`, `/login`, `/enroll-face`, `/customer/dashboard`, `/merchant/dashboard`, and `/admin/dashboard`. Role-specific placeholder login/register paths also exist. Reusable scanner components include `FaceScanner`, `HandGestureScanner`, `PalmVerificationScanner`, and `AirWritingScanner`. Local model assets include a face-recognition weight file of about 6.45 MB, a hand-landmarker model of about 7.82 MB, and additional face detector/landmark weights. These figures describe individual checked files, not total download or browser-memory use.

The SQL reset script defines `profiles`, `wallets`, `payment_sessions`, `transactions`, `ledger_entries`, and `face_enrollments`. Wallet balances are generated from earned minus spent values. RLS is enabled on those tables. Transfer logic in `transfer_fpc` checks the sender role, locks both wallet rows, prevents insufficient balance, writes paired debit/credit ledger rows, updates the wallet totals, and records an idempotency key. `verify_my_face` compares an authenticated user’s submitted embedding to the current stored embedding. `match_face_embedding` performs cross-user matching and returns candidate IDs and similarity values. These are prototype-grade code behaviors, not independent security validation.

Registration currently collects role, name, email, password, phone, and (for customer) a choice among thumbs-up, closed fist, or hold still. It calls Supabase email/password `signUp`; the reviewed flow does not implement the brief’s required OTP verification. Customer enrollment navigates to `/enroll-face`; merchant signup navigates to the merchant dashboard. The registration UI does not show a separate biometric consent/retention decision in the code reviewed. The face scanner computes a 128-dimensional descriptor and uses blink/eye-landmark heuristics for a displayed “liveness” status. The palm component tracks eight MediaPipe hand points and stable open-palm frames; it does not perform palmprint or palm-vein identity matching. Air-writing uses hand landmarks and OCR for an amount. These implementation facts must be described accurately in the product UI.

### Audit findings requiring security review before further use

1. **Potential role escalation through profile updates.** The `profiles` policy allows a user to update their own row using `auth.uid() = id`, but the inspected SQL does not add column-level restrictions or a trigger preventing changes to `role`. A user may be able to promote their own profile to `admin` if direct updates are granted. Test this with two non-production accounts; then move role assignment to a trusted backend and deny client changes to role and other privileged fields.
2. **Payment RPC trusts client-side verification claims.** `transfer_fpc` accepts `face_match_confidence` and `gesture_verified` parameters but does not itself verify a biometric, gesture, fresh challenge, or payment confirmation. An authenticated customer able to invoke the RPC can supply those values. The current function protects balance/ledger atomicity, not biometric authorization.
3. **Idempotency key is not scoped to the caller.** The function checks for an existing transaction by global key before checking `auth.uid()`. A random UUID is hard to guess, but this ordering and global lookup are unnecessary information leakage. Bind the key to authenticated principal and operation; authenticate before any lookup.
4. **Profile self-update needs field allowlisting.** Beyond role, editable identity, face-enrollment flags, model version, and business fields should be server-controlled or explicitly column-limited. RLS row ownership alone does not constrain which columns a user may change.
5. **Biometric data boundary.** `face_enrollments.protected_embedding` is stored in the database. “Protected” is the column name, not evidence of encryption. Verify encryption/key controls, function execution grants, backup retention, deletion, and access logging. Do not expose embeddings or similarity values to unrelated users.
6. **Face matching endpoint and scores.** Authenticated `match_face_embedding` searches all current enrollments and returns similarity. Restrict it to a deliberately designed recipient-discovery task, minimize disclosed attributes, rate-limit it, and do not use it to authorize debit. Prefer 1:1 verification for account security over open-ended 1:N identification.
7. **Authentication/session design needs server review.** `createServerSupa` in `src/lib/supabase.ts` has cookie `get` returning `undefined` in the inspected file. Confirm whether server-side session handling is actually used and correct before introducing protected server routes. Keep service-role secrets out of browser code.
8. **Registration and recovery.** Email/password signup and email verification are not the requested OTP registration flow. There is no verified separate recovery screen or biometric-delete flow in the inspected route inventory. Build them before describing those capabilities as available.

The initial terminal could not obtain a reliable Git status because Git returned access denied. No command in this research task intentionally edited source files; verify the repository’s working-tree status locally before implementation. The `.env.local` file was not read.

### Existing behavior to preserve

Keep the current role dashboards, Supabase authentication, wallet summary, transaction history, scanner components, and atomic ledger transfer while adding tests and better boundaries. The double-entry ledger and row locks are useful prototype foundations. Do not replace the transfer mechanism without evidence that it fails its intended FPC demo invariants. Separate improvements to authorization from the ledger implementation itself.

## 2. Competitor research report

The following is a decision-oriented summary. Detailed feature, onboarding, authentication, payment, rewards, merchant, strengths/limits, and source notes are in [the wallet-app evidence report](01-wallet-apps.md) and [the biometric-payment evidence report](02-biometric-payments.md).

| Product | Operator / audience | Verified product pattern | UI/UX evidence quality | FacePay lesson |
|---|---|---|---|---|
| PhonePe | PhonePe; Indian consumers and businesses | UPI, QR, bills, recharges, wallet, merchant tools; official page advertises UPI Lite, UPI Circle, and biometric authorization for small payments | Official store listing exposes screenshot gallery, but images were not visually inspected in this review | Keep core pay/find actions prominent; make secondary finance services searchable |
| Google Pay India | Google; Indian UPI users | UPI Lite setup and individual payment steps documented in help; ₹1,000 per-payment and ₹5,000 load/day limits in reviewed guide | Text-based flow evidence; no live screen audit | Show payment limits, funding source, device balance, and recovery explicitly |
| Paytm | One97 Communications / Paytm ecosystem | Bank-linked UPI, bill/recharge, online payments, merchant QR/Soundbox/gateway; reviewed source does not establish universal stored-value wallet availability | Official homepage and store link; no screen inspection | Distinguish bank-linked payment from stored balance; do not assume old wallet behavior |
| Amazon Pay India | Amazon; shoppers and UPI users | Official UPI FAQ explains SIM/mobile verification, bank linking, UPI PIN, send/request, AutoPay and checkout | Strong procedural flow, no full screen sequence | Surface prerequisites and selected funding instrument before confirmation |
| Samsung Wallet | Samsung; compatible Galaxy users | Wallet for cards, IDs, keys and passes; India UPI details were not established from reviewed official extraction | Official page, region/device claims remain incomplete | Explain compatibility, wallet credential state, and fallback |
| Apple Wallet / Apple Pay | Apple; supported devices, issuers and countries | Device Account Number, Secure Element, dynamic security code, device authentication, lost-device controls; India availability not verified | Official security/help flow, not screenshot-level review | Make device credentials and suspend/remove-device controls understandable |
| CRED | Dreamplug Technologies; eligible/members-focused consumers | Credit-card payment/rewards plus Wallet, Money, Pay and other services in official terms; eligibility/reward availability varies | Official terms and app listing; visual screens not inspected; independent reviews are historical | Reward value and eligibility must be clear; never gate basic payment utility |
| BHIM | NPCI; UPI users | Bank-to-bank UPI transfer, QR and request flows; UPI Circle information available | Official description, no app screen audit | Preserve a narrow, understandable core transfer journey |
| Venmo | PayPal; US social P2P | P2P, requests/group splits and business profiles; explicitly designed for trusted-person payments and no buyer/seller protection | Store screenshots not inspected; reviews are anecdotal | Separate peer transfers from merchant purchases and explain protections |
| Amazon One | Amazon; historic US retail users | Palm-linked retail payment was deployed; Payments Dive reports the retail service ended in 2026 | Historic app and checkout UX described; current availability ended | A novel modality alone does not guarantee adoption; enrollment and merchant acceptance are costly |
| Mastercard Biometric Checkout Program | Mastercard framework with local partners | Documented pilots: Payface face payments in Brazil and PayEye iris/face at Empik in Poland; not universal product | Pilot pages provide enrollment/terminal descriptions and photos | Design opt-in enrollment, calibrated terminals, explicit partner/data roles |
| Payface | Payface; Brazil | Face enrollment/payment marketed commercially; official deployment totals and liveness claims remain vendor-reported | Product page describes flow; named 2022 Mastercard pilot substantiates real pilot | Treat “live at stores” and liveness as claims until independently evidenced |
| PayEye | PayEye/partners; Poland | 2024 five-store Empik pilot used iris + face with dedicated eyePOS terminal | Official launch description; 2026 ongoing availability unconfirmed | Dedicated hardware and calibration materially change the product and cost |
| KEYO | Keyo; B2B platform | Vendor markets palm print + vein enrollment/payment/access use cases; active named merchant deployment not verified | Product/device imagery and vendor FAQ | Palm identity requires specialized sensor and validated matching; hand landmarks are not enough |
| Wink | Wink Inc.; merchant/identity partners | Face, palm, voice identity integrations and terminal partner announcements; named live merchant checkout not verified | Vendor/partner announcement evidence | Distinguish integrations announced from payments customers can actually use |
| PayByFace | PayByFace; historical startup/POC | 2020-era accelerator coverage described a proof of concept; current service not verified | Historical coverage only | Do not position abandoned or unverified pilots as direct competitors |
| Thales biometric payment card | Thales and issuing banks | Fingerprint sensor on a contactless card authorizes a card payment; issuer availability-dependent | Product and historic issuer description | On-card template and issuer-controlled provisioning are different from webcam biometrics |

### Competitor comparison matrix

`Yes` means a source directly supports the capability in the product context checked. `No evidence` means this review did not verify it; it is not proof the feature is absent. “OS biometric” is distinct from vendor face recognition. Current availability is region, device, bank, and eligibility-dependent.

| Capability | PhonePe | GPay India | Paytm | Apple Pay | Samsung Wallet | BHIM | CRED | FacePay opportunity |
|---|---|---|---|---|---|---|---|---|
| Face matching for payee identity | No evidence | No evidence | No evidence | No | No evidence | No evidence | No evidence | Keep recipient discovery separate from payer verification |
| Face as device payment authentication | Advertised biometric authorization for small payments | OS/device credential may apply; not face matching | No evidence reviewed | Face ID on compatible devices | Fingerprint/PIN described | No evidence reviewed | Device auth not reviewed | OS authenticator is safer production direction than webcam claim |
| Liveness/PAD | No evidence | No evidence | No evidence | Not a public remote face PAD claim | No evidence | No evidence | No evidence | Blink heuristic is demo-only; never claim spoof resistance |
| Palm identity payment | No evidence | No evidence | No evidence | No | No verified India UPI palm | No evidence | No evidence | Exclude as identity feature without palm sensor and validated model |
| Gesture authorization | No evidence | No evidence | No evidence | Button/AssistiveTouch interaction | Swipe/fingerprint/PIN | No evidence | No evidence | Gesture as intent cue only, not independent secret factor |
| OTP/phone enrollment | Bank/SIM flows vary | UPI device/SIM setup | UPI onboarding varies | Issuer/card provisioning | Samsung account and permissions | UPI onboarding | Account onboarding | Implement requested verified contact flow with rate limits |
| Digital wallet/balance | Wallet and UPI features advertised | UPI Lite on-device balance | Current general wallet status unresolved | Payment cards/pass wallet | Cards, IDs, passes | Bank-linked UPI rather than comparable balance | Wallet service listed in terms | Explicitly label FPC demo balance and funding semantics |
| Transactions/activity | Yes, app history | Wallet/UPI history varies | Payment history in ecosystem | Card activity by card | Transaction functions depend on feature | UPI history | Payment records | Search/filter, detailed receipt, status and recovery |
| Spending analytics | PhonePe Pulse aggregate public trends | No comprehensive evidence | No evidence | Card activity, no general spend analytics verified | No evidence | No evidence | No evidence | Simple private category/month insights, opt-in |
| Merchant tools | QR/business | Business payments | QR, Soundbox, gateway | Merchant acceptance via NFC | Merchant NFC acceptance | QR | Merchant services in terms | Merchant request, paid status, refund and reconciliation |
| Rewards | Offers/cashback, subject to terms | Offers vary | Cashback/loyalty offers | Rewards/pass programs depend on issuer | Samsung Rewards | Not established | Coins/offers | Optional transparent non-cash prototype reward only |
| Admin controls | Internal, not public | Internal | Internal | Platform/issuer-specific | Platform/issuer-specific | NPCI/app operations | Internal | Minimal role-scoped console, immutable audit and dual approval |

## 3. UI/UX benchmark and visual evidence

The most useful inspected sources describe actual interaction steps rather than generic claims. Amazon One’s 2024 article captions show app signup, hand-photo capture, and later first-use match at an Amazon One device. Apple’s User Guide describes deliberate payment confirmation with side-button/Face ID or passcode and a “Done”/checkmark result. Google Wallet help documents card setup errors, suspended cards, lock-screen verification, a blue checkmark success state, and activity navigation. Samsung’s FAQ exposes required versus optional permissions, biometric skip, and Wallet PIN fallback. Wise describes a transfer flow with fee/arrival estimate, recipient details, payment, and tracking. Square’s seller dashboard documentation includes a sandbox dashboard image and named transaction, receipt, refund, and reporting tasks. These findings and direct evidence URLs are in [the UX evidence appendix](04-ux-evidence.md). [3] [4] [5] [6] [7]

This review did not visually inspect all app-store screenshots or authenticated app screens. It makes no claims about competitor colors, spacing, exact registration step counts, screen-reader behavior, or complete screen-level experiences where the source only provided text or marketing illustrations. Square evidence is merchant-side, not a platform-admin reference. FacePay’s screens need direct usability testing after implementation.

**Patterns to adopt:** quote amount/recipient/funding source before authentication; state the result persistently with a receipt/reference; show pending separately from failed; display actionable recovery; keep alternatives to biometrics; make the primary task discoverable; label history completeness and any retention caveat; keep rewards secondary.

**Patterns to avoid:** generic “payment failed” with no retry-safety advice; a green checkmark without amount/merchant; presenting an inferred webcam match as secure identity; crowded dashboard cards; biometric enrollment hidden inside general terms; a gesture-only confirmation; reporting FacePay as equivalent to UPI/bank/card payment.

### Journey maps

| Journey | Steps and decision points | Recovery/acceptance condition |
|---|---|---|
| Registration | Welcome → choose customer/merchant → email/phone and password → verify OTP/contact → read separate biometric notice → optional face demo enrollment → choose optional confirmation cue → review profile → success | Resend cooldown, incorrect/expired OTP, email already used, camera denied, skip enrollment, cancel/delete partial template; account created only after verified contact |
| Login | Email/phone → password or Supabase session → optional local face demo check → dashboard | Forgot password through independent channel; session/device list; no biometric-only account recovery; rate-limited errors |
| Customer payment | Choose recipient/scan merchant QR → enter amount → show recipient, FPC amount, balance impact and note → confirm intent → optional face demo interaction + registered cue → server-authorized transfer → receipt | Insufficient balance, wrong recipient, camera/model failure, match miss, expired challenge, timeout with status lookup, duplicate submit idempotently returns same receipt |
| Merchant checkout | Merchant login → create request/amount → display QR/request code → customer reviews and authorizes → merchant sees pending/paid/failed → receipt/reconciliation | Request expiry, duplicate request, cancellation, network loss, mismatch; merchant must query status rather than infer paid from client callback |
| Account/biometric recovery | Recover account independently → revoke sessions → review recent activity → re-enroll or delete biometric template → notify user | Support-assisted identity proofing does not expose biometric; preserve transaction records as required; show template deletion outcome and remaining account state |

## 4. FacePay PRD

### Product goal and non-goals

**Goal:** demonstrate a usable, accessible, simulated FPC wallet with customer, merchant, and admin journeys; understandable payment confirmation; a clearly optional local biometric interaction; and safe transaction-state handling.

**Non-goals:** real cash value, bank accounts, UPI, card acquiring, Aadhaar verification, cash-out, cross-merchant settlement with real money, production-grade liveness certification, or marketing the prototype as a secure financial service.

### Users and core jobs

- **Customer:** check demo balance, identify a recipient, make or receive FPC, understand status, find a receipt, change privacy/security settings, recover access.
- **Merchant:** request a specified FPC amount, see trusted server-confirmed status, locate transactions, manage a demo profile, reconcile revenue.
- **Administrator:** manage demo roles and test accounts, review transaction/risk events, suspend a demo account, inspect audit logs without viewing raw biometric samples.

### Functional requirements and acceptance criteria

1. **Contact verification:** account creation requires verified email or phone OTP with expiry, attempt caps, cooldown, abuse controls, resend feedback, and accessible fallback. OTP is not required for each simulated payment.
2. **Role security:** user cannot change their own role, merchant approval state, wallet balance, biometric status, or audit fields through client-side update. Admin role is issued only by trusted setup tooling.
3. **Consent and data control:** biometric enrollment is a separate opt-in with purpose, data type, processing location, retention/deletion, limitations, and non-biometric alternative. User can defer, revoke, and request deletion.
4. **Payment intent:** confirmation presents recipient identity/merchant, amount in FPC, wallet balance after payment, and an explicit cancel/confirm action. The user sees the same server-created intent ID through success or failure.
5. **Authorization:** server verifies session, ownership, role, amount limits, available balance, transaction state, fresh one-time challenge, expiry, and idempotency. Client-supplied match booleans/confidence and gesture flags never authorize debit.
6. **Atomic ledger:** valid transfers create one transaction with balanced debit/credit entries in one database transaction. Repeated request returns the original result without duplicate debit. Unit/integration tests cover concurrent overspend, duplicate submissions, stale intent, and wrong owner.
7. **Status:** distinguish created, awaiting customer, authorized, completed, failed, expired, reversed/refunded. A network timeout triggers status lookup, not blind resubmission.
8. **Merchant request:** merchant creates amount-bound, short-lived request. Customer must confirm details; merchant UI displays only server-confirmed payment status.
9. **Accessibility:** all operations work without color-only signals, with keyboard/switch input, screen-reader labels/status announcements, adequate text sizing, reduced motion, and a non-camera route.
10. **Auditability:** privileged actions and transaction state transitions record actor, object, timestamp, outcome, correlation ID, and reason. No OTP, access token, raw camera frame, or face embedding is written to application logs.
11. **Analytics:** user sees category/month summaries computed from FPC transactions; it does not imply bank account visibility or predictive financial advice.
12. **Prototype labeling:** persistent UI labels explain “FPC demo balance—no cash value” at registration, wallet, payment review, receipt, and merchant settlement views.

## 5. Complete screen inventory

The state shorthand below is defined for every row: **E** = empty/first-use; **L** = loading; **X** = error with actionable next step; **S** = success/confirmed. Screens that cannot have an empty state use “N/A”; all data-dependent screens must show an explicit empty message rather than a blank panel. Mobile uses a single-column flow, bottom navigation for primary customer areas, safe-area-aware camera controls, and sticky confirmation actions. Desktop uses a centered content width for customers and responsive navigation; merchant/admin use a left rail with dense tables and keyboardable filters. Camera capture is never mandatory for access.

### Customer application

| Screen | Purpose, main content and primary actions | Navigation | E / L / X / S states |
|---|---|---|---|
| Splash | Brand, prototype notice, session restore | Welcome or dashboard | E=N/A; L=restore status; X=continue to login; S=route selected |
| Welcome | Product scope, FPC no-cash disclaimer, sign in/create | Login/register | E=N/A; L=none; X=auth unavailable; S=chosen route |
| Login | Email/phone, password, show/hide, recover link | Dashboard/recovery | E=empty form; L=sign-in; X=invalid/locked; S=role route |
| Create account | Customer/merchant choice, benefits and requirements | Personal info | E=not applicable; L=none; X=account unavailable; S=role chosen |
| Personal information | Name, email, phone, merchant business fields if applicable | OTP verification | E=form; L=submit; X=validation/duplicate; S=OTP sent |
| OTP verification | Code entry, resend timer, channel display | Enrollment/profile | E=code pending; L=verify/resend; X=expired/incorrect/limit; S=verified |
| Face enrollment | Opt-in notice, purpose, capture guide, skip/manual path | Liveness or dashboard | E=not enrolled; L=model/camera; X=permission/model/mismatch; S=template saved |
| Face liveness verification | Explain demo blink cue; show camera status and limitations | Face enrollment | E=prompt; L=tracking; X=no face/timeout; S=cue detected, not certified liveness |
| Palm enrollment | Clarify hand-landmark demo vs palm identity; opt-in capture | Gesture selection/settings | E=not enrolled; L=model; X=permission/hand absent; S=landmark demo saved only |
| Gesture selection | Select optional cue from thumbs-up, wave, peace, OK, open palm, hold still | Success/security | E=default none; L=save; X=unsupported cue; S=preference saved |
| Registration success | Verified contact, enrollment status, next step | Dashboard | E=N/A; L=profile; X=partial setup with resume; S=account ready |
| Customer dashboard | FPC balance, recent activity, pay/receive, alerts | Wallet/pay/history/profile | E=welcome/no activity; L=summary; X=retry; S=balance timestamp |
| Wallet balance | Available/held balance, ledger explanation, FPC disclaimer | Dashboard/history | E=zero; L=wallet; X=balance unavailable; S=balance refreshed |
| Send money | Search FacePay ID/name, recent recipients, amount and note | Review/auth | E=no recipients; L=lookup; X=unknown/invalid recipient; S=recipient selected |
| Receive money | FacePay ID, QR/share, optional request amount | Dashboard/request | E=no requests; L=QR; X=share unavailable; S=share sheet/QR shown |
| Payment authentication | Review bound intent, choose manual or face demo route | Verification/confirmation | E=no pending intent; L=challenge; X=expired/locked; S=challenge accepted |
| Face + gesture verification | Local capture status, guidance, manual fallback | Payment confirmation | E=not started; L=inference; X=unavailable/mismatch; S=demo cues detected |
| Palm + gesture verification | Hand landmarks plus optional gesture cue, disclose non-identity | Payment confirmation | E=not started; L=inference; X=hand/model failure; S=cue detected |
| Payment confirmation | Recipient, amount, balance after, cancel/confirm | Auth/result | E=no intent; L=server check; X=stale or changed intent; S=explicit authorization submitted |
| Transaction success | Persistent receipt ID, amount, recipient, time, next actions | Detail/dashboard | E=N/A; L=receipt; X=receipt fetch with status lookup; S=completed |
| Transaction failure | Failure reason, whether charged, safe retry guidance, support ID | Review/history | E=N/A; L=status reconciliation; X=status unknown, lookup; S=failed/expired confirmed |
| Transaction history | Search/filter/date/status/category list | Transaction details | E=no transactions; L=fetch; X=retry; S=list with status labels |
| Transaction details | Receipt, parties, state transitions, report issue/refund status | History/support | E=not found; L=detail; X=permission/not found; S=record displayed |
| Spending analytics | Monthly/category totals and comparison to own prior period | Dashboard/history | E=not enough data; L=aggregate; X=unavailable; S=period summary |
| Profile management | Contact details, role display, account closure request | Security/settings | E=missing optional details; L=save; X=verification required; S=updated |
| Biometric settings | Enrollment status, consent, revoke/delete, alternative method | Security | E=not enrolled; L=delete/enroll; X=deletion pending; S=disabled/deleted |
| Security settings | Password, sessions/devices, limits, attempt history | Recovery/biometrics | E=one session; L=load/update; X=reauth needed; S=change confirmed |
| Account recovery | Independent email/phone recovery and session revocation | Login/security | E=not started; L=verify; X=expired/unsupported; S=access restored |
| Notifications | Payment alerts and account/security events | Detail/settings | E=no alerts; L=load; X=retry; S=read/cleared state |
| Help and support | Search FAQ, contact, transaction reference, report issue | Detail/recovery | E=no relevant articles; L=search; X=contact unavailable; S=ticket/reference created |

### Merchant application

| Screen | Purpose, main content and primary actions | Navigation | E / L / X / S states |
|---|---|---|---|
| Merchant login | Business account credentials and recovery | Dashboard | E=empty form; L=auth; X=invalid/suspended; S=merchant route |
| Merchant dashboard | Today’s paid/pending totals, request payment, reconciliation | Requests/history/reports | E=no sales; L=KPIs; X=refresh; S=last-updated metrics |
| Customer payment request | Create amount-bound request and expiry | Amount entry/QR | E=no active request; L=create; X=limit/validation; S=request ID created |
| Payment amount entry | Amount in FPC, optional reference, confirmation | Customer request | E=zero amount; L=validate; X=invalid amount; S=review ready |
| Customer authentication interface | Customer-owned device confirms amount; merchant sees no biometric capture | Request status | E=waiting; L=server status; X=expired/cancelled; S=customer confirmed |
| Payment status | Trusted completed/pending/failed state and receipt | Dashboard/history | E=no request; L=poll; X=status unknown; S=paid or terminal state |
| Transaction history | Searchable merchant transactions, date/status filters | Details/revenue | E=no payments; L=query; X=retry; S=results |
| Daily revenue | Gross demo receipts, count, refunds, comparison | Reports/history | E=no revenue; L=aggregate; X=retry; S=dated summary |
| Customer management | Minimal permitted identifiers, receipts and support references | Detail/request | E=no repeat customers; L=load; X=restricted; S=profile summary |
| Merchant profile | Business identity, contact, request settings and verification state | Dashboard/settings | E=incomplete setup; L=save; X=verification issue; S=updated |

### Admin application

| Screen | Purpose, main content and primary actions | Navigation | E / L / X / S states |
|---|---|---|---|
| Admin dashboard | Demo system counts, unresolved alerts, service health | Admin modules | E=no alerts; L=metrics; X=partial metrics; S=timestamped summary |
| Customer management | Search, account status, limited profile fields, suspend/restore | Customer detail | E=no matches; L=query; X=permission/query; S=action logged |
| Merchant management | Review demo merchant details and verification status | Merchant detail | E=no applicants; L=queue; X=missing evidence; S=approved/rejected with reason |
| Transaction monitoring | Search ledger, status, amount, parties, duplicate flags | Transaction detail | E=no activity; L=load; X=filter error; S=traceable record |
| Account verification | Review contact and demo verification state; no admin sees OTP | Customer/merchant | E=no queue; L=review; X=missing data; S=decision audited |
| Security monitoring | Auth failures, throttles, session/device events, model errors | Alert detail | E=no events; L=stream; X=telemetry gap; S=event acknowledged |
| Fraud alerts | Risk queue with reason, severity, linked transaction | Transaction/customer | E=no alerts; L=score; X=insufficient context; S=triaged/escalated |
| Account suspension | Reason, scope, expiry, secondary confirmation for privileged action | Customer/merchant | E=active; L=apply; X=forbidden/conflict; S=suspension audited |
| System analytics | Volume, failure rate, latency, abuse counts; aggregate only | Admin dashboard | E=insufficient sample; L=aggregate; X=source unavailable; S=dated report |
| Audit logs | Append-only actor/action/object/outcome filters and export | Admin modules | E=no records; L=query; X=permission/export; S=log entry visible |

## 6. FacePay design system

### Recommended direction: “calm security”

Use a light-first financial interface with deep ink navigation, warm neutral surfaces, and a restrained blue/teal accent for primary actions. Provide a high-contrast dark mode as an explicit preference, not an auto-only default. Avoid a neon biometric-scanner aesthetic as the main visual language; camera screens can use focused high-contrast overlays. This is a FacePay recommendation, not a claim that any competitor uses this exact system.

| Token | Recommendation |
|---|---|
| Primary | Deep navy `#10253F` for navigation and text emphasis |
| Action | Blue `#2563EB` for primary actions; teal `#0F766E` for verified/safe secondary states |
| Surface | Warm off-white `#F7F8FA`; white cards; slate borders `#D8DEE8` |
| Status | Success `#15803D`, warning `#B45309`, error `#B91C1C`, info `#0369A1`; always pair color with icon and text |
| Typography | Inter/system sans; 16 px body baseline, 14 px dense metadata, 24–32 px key balances; tabular numerals for currency |
| Buttons | Primary solid, secondary outlined, destructive isolated; 44 px minimum touch target; visible focus ring |
| Forms | Persistent labels, inline examples, field-level validation, password reveal, no placeholder-only labels |
| Cards | 12–16 px radius, subtle border, no heavy stacked shadows; key balance card contains amount, unit, as-of time and disclaimer |
| Navigation | Customer bottom bar on narrow view; desktop sidebar/top-level tabs; merchant/admin left rail with clear role badge |
| Modal/dialog | Use only for consequential consent, payment review, suspension, deletion; focus trap and escape handling |
| Alerts/status | Plain-language title, what happened, whether money moved, next step, reference ID |
| Icons | One consistent outline icon set with text labels for critical actions; no gesture-only meaning |
| Motion | 150–200 ms transitions, reduced-motion preference, never animate a camera match as proof of security |

Dark mode should preserve semantic contrast, not simply invert all colors. Every status uses text, icon, and shape. Use labels such as “FPC demo balance” rather than “Available funds.” The biometric notice should explain local processing and any server-stored derived template in plain language, alongside deletion and fallback controls.

## 7. Feature innovation assessment

| Feature | Problem and FacePay improvement | Existing pattern | Complexity / cost | Security impact | Prototype fit |
|---|---|---|---|---|---|
| Transaction-bound visual confirmation | Prevent wrong-recipient/amount mistakes; bind displayed recipient and amount to a server-created intent | Apple/Google confirmation patterns; wallet payment review | Low–medium; low recurring cost | Reduces client tampering risk only when server validates same intent | P0; implement first |
| Status lookup and safe retry | Users/merchants cannot tell if timeout charged | Wise tracking; Google/Apple history and support guidance | Medium; low recurring | Idempotency plus authenticated status endpoint | P0 |
| Clear FPC receipt and history | Demonstrate trustworthy records and help support | Apple/Google activity, Square transactions | Low; low recurring | Minimize exposed recipient data; audit changes | P0 |
| Manual non-biometric fallback | Camera/model failure should not block access | Apple passcode; Google/Samsung PIN fallback | Low; low cost | Must still require server authorization | P0 |
| Optional local biometric interaction | Demonstrate face/gesture UX without overstating assurance | Mastercard pilots and device biometrics | Medium; model assets/QA cost, no per-use library fee | Adds privacy risk; camera spoofing remains | P1; opt-in demo only |
| Spending categories/monthly summary | Helps explain ledger activity | Payment apps offer history; analytics evidence varies | Low–medium; low compute | Avoid external bank-data claims | P1 |
| Device/session list and revoke | Account takeover response | Apple/Venmo lost-device/session controls | Medium | Strong positive control if server sessions revoke correctly | P1 |
| Attempt history and adaptive cooldown | Make lockout understandable and detect abuse | Existing code README claims 3 tries/5 minutes; confirm actual behavior before relying | Medium | Avoid leaking biometric scores; monitor abusive patterns | P1 |
| Merchant payment request QR with expiry | Reduce amount-entry and reconciliation errors | UPI QR/Square seller workflows | Medium | Bind request to merchant, amount, expiry, one-use status | P1 |
| Refund state and reconciliation | Merchants need a correct operational record | Square transaction/refund workflow | Medium–high | Refund is a separate audited ledger transaction, not delete/edit | P1 |
| Transparent consent/data deletion center | Reduce biometric trust friction | Competitor evidence on fallback is stronger than consent transparency | Medium | Direct privacy control; deletion must cover derived copies/backups | P1 |
| Demo rewards/achievements | Improve engagement without payment necessity | PhonePe/CRED/Paytm reward patterns | Low–medium | Avoid dark patterns and undisclosed value | P2; optional, no monetary value |
| Face-to-face recipient discovery | Novel demo differentiator | FacePay’s current face matching; Payface pilots | High validation burden; model/security effort | Identification risk, false match, enumeration | P2; usability sandbox only |
| Real palm biometrics | Different modality claim | KEYO and specialized terminals | Very high; dedicated sensor/vendor/legal and model cost | High sensitive-data risk | P3; not feasible with laptop webcam landmarks |
| Deepfake-proof face payment | Strong-sounding but not achievable as a promise | No browser library establishes this | Very high and research-dependent | False assurance could enable fraud | Reject as product claim |
| Real wallet/UPI/bank integration | Real utility | PhonePe, Google Pay, BHIM, Paytm | Very high; licensed partners, certification, legal/compliance | Regulated money, fraud/dispute/settlement risk | Out of prototype scope |

## 8. Technical feasibility and stack recommendation

| Technology | Best fit | Limits and maintenance | License/cost snapshot |
|---|---|---|---|
| MediaPipe Tasks Vision | Browser hand/face landmarks and gesture UX | Not identity or liveness; synchronous video inference can block UI; use low resolution, throttling, Worker where supported | Apache-2.0 runtime; no per-inference fee; model assets separately review |
| OpenCV.js | Image processing or custom CV pipeline | Not turnkey face authentication; WASM heap and `cv.Mat.delete()` lifecycle require care; custom model burden | Apache-2.0; no inference fee |
| TensorFlow.js | Running selected JS-compatible models | Framework only; dispose tensors; backend speed varies by browser/GPU | Apache-2.0; model license separate |
| `@vladmandic/face-api` | Existing face descriptor proof-of-concept | Similarity descriptor is not liveness; upstream describes project as superseded by Human; model/dependency licensing and maintenance need review | MIT code; model weights/dependencies separate |
| InsightFace | Research/server-side recognition or converted model evaluation | Not browser-native; conversion and inference overhead; model licensing is restrictive for some pretrained models | Code MIT, but distributed pretrained model/data terms may be non-commercial research only |
| ONNX Runtime Web | Execute a separately selected ONNX model | Runtime has no biometric capability itself; WASM broadly portable; WebGPU compatibility varies and is documented as experimental | MIT runtime; model license separate |

For the Galaxy Book 4 / Core 5 120U / 16 GB / integrated graphics, local inference is plausible for a demonstration, but FPS, RAM, fan/thermal behavior, and browser compatibility were not measured. Benchmark current and lower-end laptops with production build, camera at 480×360 or lower, one model at a time, bounded frame rate, and CPU fallback. Release camera tracks/model resources on route exit. Keep model files self-hosted and version-pinned. Do not count model size as the only storage/resource cost.

Recommended stack: existing Next.js/Supabase for app and simulated ledger; MediaPipe for optional hand/gesture cues; no face matching in P0. If a classroom requirement mandates face similarity, isolate it behind an explicit demo service and label it experimental. Do not introduce InsightFace model weights without legal license review. Do not call a hand landmark score “palm recognition.” [1]

## 9. Database architecture proposal

Separate account and authenticator state, even within a single Postgres project. Never store raw camera video or photos by default.

```text
auth.users
  └── profiles(id PK/FK auth.users.id, role, contact, status, created_at)
        ├── wallets(id, owner_id UNIQUE, demo_currency='FPC', balance/version)
        ├── transactions(id, payer_id, payee_id, merchant_id, amount, status,
        │                intent_hash, idempotency_key, created_at)
        ├── ledger_entries(id, transaction_id, wallet_id, owner_id,
        │                  direction, amount, created_at)
        ├── payment_intents(id, payer_id, payee_id, amount, expires_at,
        │                   nonce_hash, state, consumed_at)
        ├── auth_identities(id, opaque_subject_id, method, status, created_at)
        ├── biometric_templates(id, auth_identity_id, modality, model_version,
        │                       encrypted_template, consent_version, created_at,
        │                       deleted_at)   [optional only]
        ├── sessions/devices(id, owner_id, created_at, last_seen, revoked_at)
        └── audit_events(id, actor_id, action, object_type, object_id,
                         outcome, correlation_id, created_at)
```

Use UUID primary keys; unique normalized email/phone as appropriate; a unique merchant ID; positive integer amounts in FPC; unique idempotency key scoped by payer and operation; one wallet per user; unique ledger direction per transaction; foreign keys; explicit transaction-state constraints. Prefer immutable ledger entries and derive balance from entries or maintain a balance cache updated atomically and periodically reconcile it.

`auth_identities` links to the account through a random opaque key, not a public user identifier. Restrict biometric rows to a server-side role/function with minimal read access. Use encryption at rest plus application/key management where needed; a database column name such as `protected_embedding` does not encrypt it. Protect and rotate encryption keys separately. Do not store raw images. Do not expose biometric similarity values, templates, or all-user face matching to ordinary client roles.

Enable RLS on every exposed table and write tests as customer A, customer B, merchant, and admin. Deny direct client writes to role, wallet balance, ledger, transaction authorization state, consent audit, and biometric template. Use trusted server/Edge Function code for authorization. A Supabase service-role key bypasses RLS and must never ship to the browser. Database RPCs should validate caller, role, transaction ownership, amount, expiry, state transition, and one-time challenge internally.

OTP verification should bind to account creation, expire, cap attempts/resends, resist enumeration, and be recorded as a verification event rather than a reusable payment credential. Biometric deletion should remove current/retired template versions and document backup expiry; retain only transaction/account records needed for the demo or applicable legal purpose. Log deletion completion without logging the template itself. [1]

## 10. Security threat model

| Threat | Principal weakness | Mitigation | Residual risk |
|---|---|---|---|
| Printed photo / phone-screen photo | 2D image can resemble a face to recognizer | Do not authorize real value; test PAD separately; random, bounded cues; independent fallback | Passive blink/motion is spoofable; no current scanner certification |
| Video replay / deepfake | Recorded/live generated face may respond to simple prompts | Treat webcam result as untrusted; server-side independent authorization; varied test prompts only for demonstration | Client cannot prove sensor source; new attacks evade tested PAD |
| Virtual camera / injected frame / modified JS | `getUserMedia` can accept virtual media; client code is user-controlled | Never accept client `matched` as sole debit authority; server checks transaction and session; monitor anomalies | Determined local user can control their endpoint |
| Biometric impersonation / false match | Model error, threshold, lighting, demographic performance vary | Avoid 1:N for debit; test diverse users; manual fallback; minimize match data | False accept/reject remains; no deployment-grade validation |
| OTP abuse / SIM swap / phishing | Phone/SMS control is not identity or intent | Rate limits, expiry, attempt lock, resend controls, channel notification, recovery alerts | Carrier/social engineering and compromised email remain |
| Database exposure | Templates/identity/transactions linked | Minimize; RLS; encryption/key separation; backups access control; breach plan | Stolen biometric template cannot be rotated like a password |
| Unauthorized wallet access / privilege escalation | Self-updatable role/profile; weak session boundary | Field-level allowlist, server role provisioning, RLS tests, MFA for admin | Misconfigured trusted backend still high impact |
| Transaction manipulation | Client supplies amount, recipient, confidence, gesture flags | Server-created immutable intent; validate displayed binding; server authorization and limits | Compromised server/service credentials remain |
| Duplicate payment | Retries/timeouts cause repeat request | Scoped idempotency, one-use challenge, unique constraints, atomic ledger, status lookup | Incorrect key scoping or race bugs require tests |
| Session hijacking | Stolen browser/session token | Secure cookies, short lifetime/refresh rotation, revoke device/session, CSRF protections, reauth for sensitive actions | Malware/XSS and endpoint compromise persist |
| Insider misuse | Admin can view personal/biometric data | No raw images, least privilege, time-bound support access, dual approval, immutable logs | Privileged operator collusion/credential theft |
| Minor enrollment | Student cohort can include under-18 users | Avoid biometric collection; age-appropriate design; guardian consent analysis before processing | Age/guardian status may be hard to establish |

Residual risk remains high for any claim that a webcam face+gesture is secure financial authorization. NIST evaluated passive PAD algorithms and found significant variation and attack-specific errors; the results do not certify FacePay’s models. [1] [8]

### Indian privacy and payment perimeter

As of the research snapshot, the DPDP Act 2023 and DPDP Rules 2025 had phased commencement. The notes identify core processing requirements taking effect on 13 May 2027 under the reviewed commencement schedule. Design now for clear purpose, notice, specific consent, withdrawal, reasonable safeguards, breach response, erasure and child protections. A student population may include minors; assess age and applicable guardian-consent duties with counsel before biometric processing. Face templates are personal data when linked to identifiable people even though the Act does not label biometrics as a separate statutory category. Recheck later Gazette notifications and obtain legal advice for the actual deployment. [1]

RBI’s closed-system PPI category is narrow. A value usable only for the issuer’s own goods/services may qualify; outside-merchant acceptance, P2P transfer, cash-out, or third-party settlement can change the regulatory analysis. Keep FPC fictional, non-redeemable, and confined to the prototype. Do not collect Aadhaar or describe generic webcam matching as UIDAI authentication. [1]

## 11. Feature prioritization and effort roadmap

| Priority / workstream | Business and user value | Complexity / effort | Dependencies | Cost |
|---|---|---|---|---|
| P0: privilege and RPC authorization hardening | Prevent role change and unauthorized FPC transfers | High; 4–7 engineering days plus tests | SQL review, RLS test identities | No recurring software cost; engineering time |
| P0: payment intent, idempotency and status lookup | Clear safe payment; eliminates duplicate-on-retry ambiguity | Medium-high; 4–6 days | trusted server path, schema/RPC changes | No per-payment cost for prototype |
| P0: UI labeling, success/failure receipt states | User confidence and demo clarity | Medium; 3–5 days | dashboard routes and transaction schema | Low |
| P0: registration contact verification and recovery | Meets required OTP/contact verification and reduces abandoned accounts | Medium; 3–5 days | Supabase Auth configuration, email/SMS provider | Email may be low cost; SMS and abuse controls can incur fees |
| P0: consent/opt-out and non-biometric route | Informed choice and accessible onboarding | Medium; 2–4 days | biometric storage/deletion function | Low engineering; privacy/legal review if deployed |
| P1: screen-reader/mobile/accessibility pass | Broader usability and fewer camera blockers | Medium; 3–5 days | design tokens and test devices | Low |
| P1: merchant request QR + expiry | Faster checkout and reconciliation | Medium; 4–6 days | payment intent lifecycle | Low |
| P1: device/session controls and alert log | Recovery after account compromise | Medium; 3–5 days | Supabase session architecture | Low |
| P1: categories and monthly analytics | Useful wallet engagement | Low-medium; 2–4 days | transaction metadata | No recurring cost |
| P2: experimental face/gesture demo | Distinctive showcase | Medium-high; 5–10 days testing/integration | consent, camera UX, fallback, diverse-user test | Model hosting/storage only; engineering/QA cost |
| P2: demo rewards and goals | Engagement | Low-medium; 2–4 days | product rules and transparent terms | No recurring cost if non-cash |
| P3: real palm identity, external payment rails, certified PAD | Could become a commercial system only with partners and compliance | Very high; months and specialist assessment | hardware, vendor contracts, licensing, legal, ops, dispute support | Significant recurring/compliance/vendor cost |

Effort estimates are planning ranges for a small experienced developer team, not commitments. P0 order: (1) role/profile update tests and authorization fix, (2) payment intent + server-side RPC authorization, (3) status/retry and receipt semantics, (4) OTP/recovery and consent, (5) accessibility and error-state pass. Only then revisit biometric demonstration.

## 12. User journeys and product success measures

Measure successful verified account creation, completion/skip rate for biometric opt-in, payment intent completion, duplicate transaction prevention, erroneous-recipient cancellation, camera fallback use, transaction status resolution after network loss, merchant reconciliation completion, accessibility task completion, and support issue resolution. Do not set a “face match success” target until a proper data set, error measurement plan, consent basis, and fairness test exist. Do not optimize registration by silently weakening consent or account recovery.

## 13. Final product blueprint

FacePay should present a calm, credible simulated wallet with three clearly separated experiences: customer pay/receive/history, merchant request/status/reconciliation, and tightly privileged admin review. The customer dashboard prioritizes FPC balance, send/receive, and recent activity; merchant dashboard prioritizes request payment and server-confirmed status; admin prioritizes queues, risks, and audited actions. Each payment shows the recipient and amount before authorization and a durable receipt after settlement.

For the first release, retain the existing FPC ledger and role dashboards, but do not rely on them until role escalation and client-trusted RPC fields are tested and fixed. Build OTP/contact verification, explicit biometric consent, manual fallback, server-created payment intent, scoped idempotency, safe status lookup, audit entries, and complete failure/recovery states. Treat local face descriptors and hand gestures as optional demonstration cues only. Remove or relabel any user-facing “liveness confirmed” or “palm verified” language that overstates the underlying model.

The result should teach users what happened and what to do next even when the camera, network, recipient lookup, or payment request fails. That is the product advantage this prototype can credibly deliver before real biometric or payment infrastructure exists.

## 14. Requested deliverables map

| Requested deliverable | Location in this blueprint or appendix |
|---|---|
| Competitor Research Report | Section 2 and [wallet evidence notes](01-wallet-apps.md), [biometric payment notes](02-biometric-payments.md) |
| Feature Comparison Matrix | Section 2 matrix |
| UI/UX Benchmark Report | Section 3 and [UX evidence notes](04-ux-evidence.md) |
| Product Requirements Document | Section 4 |
| Complete Screen Inventory | Section 5 |
| User Journey Maps | Section 3 |
| UI/UX Design System | Section 6 |
| Feature Innovation Report | Section 7 |
| Technical Feasibility Report | Section 8 and [technical/security/legal evidence notes](03-tech-security-law.md) |
| Security Threat Model | Section 10 |
| Database Architecture Proposal | Section 9 |
| Implementation Roadmap | Section 11 |
| Final Product Blueprint | Sections 1, 4, 10, 11, and 13 |

## References

[1]: 03-tech-security-law.md "Technical feasibility, threat/privacy and law evidence notes"
[2]: 02-biometric-payments.md "Biometric payment products and UX evidence"
[3]: 04-ux-evidence.md "FacePay UX evidence notes"
[4]: 01-wallet-apps.md "Wallet and payment app competitor evidence"
[5]: https://support.apple.com/guide/iphone/make-purchases-with-apple-pay-iphbd4cf42b4/ios "Apple iPhone User Guide: Make purchases with Apple Pay"
[6]: https://support.google.com/wallet/answer/12060043?hl=en "Google Wallet Help: Tap to pay with your phone"
[7]: https://developer.squareup.com/docs/devtools/seller-dashboard "Square Developer: Seller Dashboard"
[8]: https://doi.org/10.6028/NIST.IR.8491 "NIST IR 8491: Face Presentation Attack Detection Evaluation"
[9]: https://www.phonepe.com/payments/ "PhonePe payments"
[10]: https://support.google.com/pay/india/answer/13327133?hl=en "Google Pay India: Set up UPI Lite"
[11]: https://paytm.com/ "Paytm official homepage"
[12]: https://www.amazon.in/gp/help/customer/display.html?nodeId=202212990 "Amazon Pay UPI FAQ"
[13]: https://www.samsung.com/in/apps/samsung-wallet/ "Samsung Wallet India"
[14]: https://support.apple.com/en-us/101554 "Apple Pay security and privacy overview"
[15]: https://cred.club/terms "CRED Terms and Conditions"
[16]: https://www.bhimupi.org.in/about-bhim.html "BHIM about page"
[17]: https://venmo.com/about/security "Venmo security"
[18]: https://www.paymentsdive.com/news/amazon-to-halt-palm-payments/810723/ "Payments Dive: Amazon to halt palm payments"
[19]: https://www.mastercard.com/us/en/news-and-trends/stories/2022/brazil-biometric-verification.html "Mastercard: Biometric verification in Brazil"
[20]: https://www.mastercard.com/gb/en/news-and-trends/press/2024/june/pay-with-your-glance.html "Mastercard: Pay with your glance pilot"
[21]: https://www.payfaceapp.com/ "Payface product"
[22]: https://keyo.com/ "Keyo palm identity platform"
[23]: https://wink.cloud/ "Wink biometric commerce platform"
[24]: https://paybyface.io/ "PayByFace historical product website"
[25]: https://www.thalesgroup.com/en/solutions-catalogue/enterprise/financial-services/biometric-payment-card "Thales biometric payment card"
[26]: https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker "MediaPipe Face Landmarker"
[27]: https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker "MediaPipe Hand Landmarker"
[28]: https://github.com/vladmandic/face-api "Vladmandic face-api repository"
[29]: https://github.com/deepinsight/insightface "InsightFace repository and model license notes"
[30]: https://onnxruntime.ai/docs/get-started/with-javascript/web.html "ONNX Runtime Web documentation"
[31]: https://supabase.com/docs/guides/database/row-level-security "Supabase Row Level Security"
[32]: https://supabase.com/docs/guides/database/secure-data "Supabase secure data guidance"
[33]: https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf "Digital Personal Data Protection Act, 2023"
[34]: https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf "Digital Personal Data Protection Rules, 2025"
[35]: https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12156 "RBI Master Directions on Prepaid Payment Instruments"
