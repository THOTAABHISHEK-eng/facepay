# FacePay — Complete Product Discovery, Feature Expansion & UI/UX Redesign Specification

**Product/UX discovery snapshot:** 20 December 2026  
**Scope:** Product vision, evidenced competitor journeys, current FacePay UI/flow audit, role-specific redesign, screen inventory, feature prioritization, and implementation-ready behavior. This is not a security or architecture assessment. FPC remains simulated. No source files were edited.

> **Evidence legend** — **Verified** means directly stated in an identified first-party source or in the supplied parent code audit. **Vendor/operator claim** means a metric or assertion attributed to the product operator and not independently validated. **Unavailable / not verified** means this research did not establish the claim or inspect the interface. A help-page flow verifies documented steps, not a live app walkthrough. Screenshot-gallery availability is not evidence of the pixels where the notes state they were inaccessible.

## 1. Executive direction

FacePay should become a **clear, dependable, face-assisted payments product with conventional recovery always available**, not a novelty biometric demo. The core promise is: *know who or what you are paying, see the exact amount and source, deliberately confirm, and understand what happened next.* Face match is an optional interaction layer; it must not obscure payment intent, source of funds, transaction state, receipt, or human support.

The experience should serve three distinct products in one system: (1) customer wallet and payments, (2) merchant collection and reconciliation, and (3) internal administration. Customer, merchant, and admin information architecture and permissions must remain visibly distinct. The three roles should share design primitives, status language, and transaction references—not an indiscriminate dashboard.

**Recommended product principles**

1. **Clarity before speed:** recipient/merchant, amount, purpose, source, and any fee must be reviewable before authorization.
2. **Biometrics are an opt-in payment method, not proof of liveness or identity by assertion:** offer an accessible non-biometric fallback and explain what the current interface does. FacePay's reviewed face descriptor and blink/eye heuristic are not validated liveness evidence (parent audit).
3. **Payment states are honest:** distinguish submitted, processing/pending, failed, cancelled, and completed; do not equate “sent” with “credited” when settlement confirmation is absent.
4. **A useful receipt is part of payment:** make status, transaction reference, parties, amount, time, source, and contextual help discoverable from success and history.
5. **Separate payment types:** P2P, merchant purchase, merchant collection, wallet movement, and simulated FPC must not be visually conflated.
6. **Design for real-world fallback:** cancel/retry, alternate authorization, standard merchant payment, and staff/admin recovery should be deliberate paths, never hidden in biometric-only UX.
7. **Measure repeat successful use and recovery, not enrollments alone.**

### Intended product outcomes

- A first-time customer understands the product, completes account creation and optional face enrollment, and can make or receive a low-friction payment without confusion about consent or status.
- A returning customer can quickly pay a known person or merchant, inspect wallet/ledger activity, and resolve pending or failed payments.
- A merchant can present a collection method, monitor collections, inspect transactions, and handle failed or pending payment without access to internal admin tools.
- An admin can investigate accounts/transactions and maintain operational visibility with explicit safeguards and audit context; admin controls must be grounded in actual requirements, not presumed to exist today.

## 2. Evidence basis and limitations

Four research files were read: `phase2-01-indian-apps.md`, `phase2-02-international-apps.md`, `phase2-03-biometric-ux.md`, and `phase2-04-visual-evidence.md`. Competitor documentation is mostly official terms/help/product material. No competitors were installed or directly tested in the notes. **Visual benchmark limitation:** Play Store galleries for PhonePe, Paytm, BHIM, CRED and Venmo were identified, but their image pixels were not exposed. Amazon One's official image is a physical reader/product image, not app UI. Apple and Square sources are procedural or marketing text. Therefore this report makes no claims about competitor color palettes, visual hierarchy, actual screen composition, tab placement, responsive layouts, or unobserved recovery screens.

All factual competitor assertions below have adjacent source references and regional/status caveats. **Verified** does not mean independently usability-tested. Metrics and marketing descriptions are labeled **vendor/operator claim**. Products whose current details were not established are labeled **unavailable / not verified** rather than filled by inference.

## 3. Product vision and value proposition

**Vision:** Make everyday digital payments feel intentional and understandable—whether initiated by face, QR, recipient details, or merchant collection—while giving every role a trustworthy record of what happened.

**Customer value:** simple, direct P2P and merchant payments; a comprehensible wallet and ledger; optional face-assisted confirmation; immediate proof of outcome; predictable recovery.

**Merchant value:** fast, legible collection; easy amount/QR presentation; collection status and transaction records; a clear route to reconcile discrepancies.

**Operations value:** a role-separated view of people, merchants, payment sessions and ledger records that supports investigation without changing or obscuring the underlying transaction history.

**Scope guardrail:** This specification does not assert that FacePay currently performs live settlement, has external payment-rail integrations, or issues a real wallet balance. Treat FPC as simulated and label it as such anywhere it appears. Do not present demo values as withdrawable money or real payment outcomes. No source edits are included in this work.

## 4. Competitor product and journey profiles

### 4.1 India-focused products

| Product | Evidence-backed profile and journey | Availability/status and evidence confidence | FacePay implication |
|---|---|---|---|
| **PhonePe** | UPI terms describe account registration, linked bank/payment account tied to the active mobile number, multiple bank/payment accounts and VPAs, default selection, QR/online merchant payment, and P2P. Its 2025 UPI Circle announcement documents primary invitation by QR or UPI ID, secondary acceptance, payment-source selection, primary review/tracking, records, and delinking. [1][2] | India UPI product; exact supported banks/eligibility depend on sponsor-bank and active-mobile requirements. Official terms/announcement; no direct app test or verified screenshot pixels. | Make account/source selection explicit; use permission review, transaction history and revocation patterns for any delegated access. Do not assume the undocumented current visual flow. |
| **Google Pay India** | Official help documents mobile/account setup, bank linking, UPI Lite setup and payment, transaction history, and UPI Circle/Pocket Money. Circle allows a monthly limit or approval-per-payment; cited source lists prerequisites, including registered app and app lock. History includes only Google Pay transactions, not all bank/UPI activity. [3][4][5] | India resident terms. Limits and eligibility are help-page values as accessed 20 Dec 2026 and may change. Written official help, not hands-on inspection. | Label balance type, funding source, transaction-history scope, and limits at decision points. Keep simulated FacePay credit distinct from bank-linked sources. |
| **Paytm** | The sourced evidence is the RBI's dated FAQ about Paytm Payments Bank restrictions, not a current app manual. It described use of existing balance and limits on top-ups/new credits after 15 March 2024, with wallet-type distinctions. [6] | RBI FAQ dated 16 Feb 2024; must not be generalized to Paytm UPI or other-bank balances, nor treated as a current comprehensive service status. Current app onboarding, QR, receipts and support are unavailable in this evidence set. | Name the actual product/source and settlement destination; a brand label must not collapse bank, wallet and payment rail. |
| **BHIM** | Official FAQ identifies a UPI interface, not a wallet; documents P2P, QR, merchant/web payment, history, account defaults, multiple linked accounts, PIN setup/reset, passcode and complaint/pending guidance. It describes SMS/SIM/network registration dependencies and potential session expiry when switching apps. [7][8] | India; exact supported account types and current limits can change. First-party FAQ/site; no visual screen capture. | Preflight registration prerequisites, preserve form state where possible, provide specific retry/recovery guidance, and keep bank-account vs stored value distinct. |
| **Amazon Pay India** | Amazon help distinguishes wallet + gift cards/vouchers from bank UPI; documents separate wallet-UPI and bank-UPI handles, mobile-app-only wallet-UPI setup, phone/SIM verification and KYC-dependent wallet functions. Exact QR, receipts and reward screens were not verified. [9] | India-specific help; source tier and KYC rules matter. Amazon help is official, but some cited notices/limits are time-sensitive. | Use unmistakable labels for source and balance, show post-payment balance impact, and gate unavailable features with a reason. |
| **CRED** | Official Play listing advertises credit-card/bill-related services and eligibility/verification themes; current detailed help, reward economics, eligibility and flows were not established in research. [10] | India listing; features and member rules not verified beyond listing copy. Screenshot pixels uninspected. | Do not copy exclusivity or rewards assumptions. Use rewards only if terms, cost and eligibility are confirmed. |
| **Freecharge** | Current official help and direct app flow were not verified. | India comparator; current feature inventory, eligibility and screens unavailable. | Follow-up research candidate only; no feature recommendation based on assumed wallet/UPI behavior. |
| **Jupiter** | Current official help and direct app flow were not verified. | India comparator; current product, account and screen details unavailable. | Follow-up research candidate only; do not infer bank/UPI proposition or app navigation. |
| **MobiKwik** | A company RHP was surfaced, but current app wallet/UPI, reward and user flows were not verified. [11] | India comparator; legacy assumptions are not evidence of current behavior. | Follow-up research candidate for wallet/source presentation only. |

### 4.2 International products

| Product | Evidence-backed profile and journey | Availability/status and evidence confidence | FacePay implication |
|---|---|---|---|
| **Venmo** | US-facing support documents personal and business profiles, individual QR, business QR scanning, a prefilled amount that a payer can edit, and support path `Me > Settings > Get Help > Chat With Us`. A merchant refund may take 1–5 business days after it is issued. Purchase protection is eligibility-bound, not a general P2P guarantee. [12][13][14] | US-focused; not a global-wallet assumption. Official help; signup screens and live navigation were not inspected. | Separate P2P from merchant purchase and make payment purpose/protection limits clear. A business QR amount should be confirmed by payer and merchant. |
| **Cash App** | Operator describes P2P, contacts, group pools, card, alerts, security lock and other financial features. P2P, adding/withdrawing funds are stated unavailable outside US/UK; card use abroad is separately described with fee/eligibility conditions. [15][16] | Core account functions US/UK; international card use is not worldwide account availability. Product terms/eligibility apply; app screens not inspected. | Feature and geographic availability must be explicit; do not imply a feature works simply because a card is accepted abroad. |
| **PayPal** | US help/product pages cover sending/requesting, merchant checkout, invoices, links, POS/Tap to Pay, wallet methods, Activity and structured Resolution Center/Message Center support. [17][18] | International company, but the cited pages are US-facing; products, protections and methods vary by market. No live screen walkthrough. | Put contextual issue support on transaction details; distinguish purchase, P2P, and dispute paths. Avoid promising instant refund/protection. |
| **Revolut** | US-facing help lists multiple financial product categories; support is documented via profile > Chats > Support, with 24/7/100+ languages claimed by the help page. US entity/issuer details differ from other markets. [19][20] | Country, plan and provider differ. US pages do not establish global availability or app tab layout. | Keep eligibility, provider and plan differences contextual; avoid presenting unavailable products as universal. |
| **Wise** | Official help documents a Home activity item → transfer tracker sequence, displayed transfer fees/arrival estimates, status tracking and downloadable PDF receipt; estimates are subject to banking schedules and receiving-bank processing. [21][22][23] | International transfer service with country, payment-method and destination-dependent terms. Written source, not visual walkthrough. | Put fee and ETA before send; distinguish submitted/processing/credited; make receipt and tracker easy to find. |
| **Apple Wallet / Apple Pay** | Apple documents eligible issuer/card provisioning, device account number/tokenization, supported device/region requirements, in-store/in-app payments and device authentication. Wallet history can be incomplete relative to issuer records. Apple Cash is separate and US-only. [24][25] | Country, card, issuer and device dependent. Official security/support documentation; current Wallet screen layout not inspected. | Distinguish FacePay ledger from external issuer activity; allow a supported PIN/passcode or other non-biometric confirmation. |
| **Samsung Wallet** | Official US help documents compatible Samsung device and region constraints, setup with screen lock/biometric/PIN and possible issuer OTP, Quick Access configuration, card activation after device change, and payment authentication. [26] | Compatible Samsung devices only; features vary by region, model, carrier and firmware. US terms must not be generalized. | Communicate device/region prerequisites early; make device change and alternative payment recovery understandable. |

### 4.3 Biometric payment experiences and operational status

| Experience | Verified journey/status | Evidence limits and FacePay lesson |
|---|---|---|
| **Mastercard Biometric Checkout + Payface at St. Marche** | Brazil, São Paulo; a three-month 2022 pilot, not evidence of current retail availability. Reported opt-in, card linking and selfie enrollment; at POS customer confirmed amount then looked at camera; regular payment remained an alternative. Pilot required integrated device/POS/cash-register setup. [27][28] | Mastercard-reported results (including activity, approval and recommendation metrics) are **vendor/operator claims**, not independent validation. Failure/receipt/support detail unavailable. Enrollment is not activation; keep amount confirmation and conventional fallback. |
| **Mastercard + PayEye + Empik** | Five selected Polish stores; 2024 pilot announcement. Iris+face and dedicated eyePOS; positioning/calibration intended to prevent accidental payment. [29] | Do not treat announcement as current deployment. Full enrollment, linked payment credential, failure recovery, receipt and support are unavailable. Specialized hardware and posture are product friction. |
| **Amazon One** | Amazon announced service ended 3 June 2026 for retail and 31 March 2026 for healthcare; historic US palm-reader offering, not a current service. Other local payment/entry methods continued where offered. [30] | Operator discontinuation notice and independent reporting; adoption rationale from GeekWire, not a universal causal finding. A reminder that footprint/investment does not guarantee adoption. Do not design a biometric-only dead end. |
| **Toss Face Pay** | South Korea: beta in Feb 2025, commercial launch Sep 2025 per specialist reporting; app face registration and preferred payment method, in-store face terminal; card reader offers an alternative. [31] | Repeat-use, user and merchant figures are **operator-attributed claims**, not controlled independent adoption data. Current local status does not imply availability elsewhere. Familiar merchant density and fallback matter. |
| **Lotte HandPay / PalmSecure** | Reported airport duty-free deployment at Gimpo, South Korea; kiosk palm-vein enrollment, identity/boarding context, reader use. [31] | Current status and full payment authorization path are **unavailable / not independently established**. Do not conflate identity/access use with payment consent. |
| **Moscow Metro Face Pay** | Historic 2020 announced/tested project, not verified as currently operating or broadly launched. [32] | Public enrollment, fallback, support and actual current use unverified. Transit-like flows need immediate staffed/standard-fare recovery; this is a design requirement, not a confirmed feature. |

**Cross-competitor synthesis:** The strongest transferable patterns are source and balance differentiation (Google Pay/Amazon Pay), explicit history scope (Google Pay/Apple issuer history), permission review/revocation (PhonePe UPI Circle), recipient/merchant separation and support (Venmo/PayPal), fee/ETA/status/receipt continuity (Wise), deliberate biometric intent and fallback (Payface, PayEye, Toss), and transparent device/region gates (Apple/Samsung/Cash App/Revolut). These are product lessons, not assertions that FacePay has equivalent rails or capabilities.

## 5. Evidence-based UX benchmark with actual references

| Benchmark question | Evidence and what it supports | FacePay criterion |
|---|---|---|
| How should onboarding expose prerequisites? | BHIM's official FAQ names SIM/mobile verification, bank-linked number and PIN steps, and calls out network/SMS/session pitfalls. Google Pay and Samsung help name account/device prerequisites. [3][7][8][26] | Show progress, why a permission is requested, eligibility checks, resumable state, and actionable SMS/network/permission recovery. Exact competitor UI not observed. |
| How should payment intent be confirmed? | Mastercard's St. Marche case study says the customer confirmed the amount before looking at the POS camera; PayEye describes calibrated positioning to reduce accidental payment. [28][29] | Display amount and recipient/merchant immediately before deliberate face-assisted confirmation; never trigger payment from passive capture. |
| How should funding and balance scope appear? | Google distinguishes UPI Lite from bank payments; Amazon distinguishes wallet-UPI and bank-UPI; Apple notes Wallet history is not always issuer-authoritative. [3][9][24][25] | Label simulated FPC, wallet/ledger and external source separately. Explain exactly what ledger/history contains. |
| What transaction follow-through is useful? | Wise documents activity → tracker, arrival estimate, status and PDF receipt. Venmo and PayPal document purchase-related support/dispute routes. [12][17][21][22] | Every transaction has persistent detail, status, reference, timestamp and context-specific help. Never imply a refund or dispute outcome is guaranteed. |
| How should merchant/customer experiences differ? | Venmo documents separate business profiles and QR; Square markets item editing/payment in one POS surface and separate reports/refund capabilities. [12][33] | Customer scan/pay and merchant present/collect should be separate modes; seller dashboard is not admin. Square evidence is marketing copy, not inspected screen pixels. |
| What does visual evidence actually show? | Official store listing pages confirm galleries and advertised capabilities for PhonePe, Paytm, BHIM, CRED, Venmo, but image pixels were unavailable. Amazon One article includes a physical reader image; Apple guide and Square page offer written instructions/product descriptions. [34][35][36][37][38][39][40] | Use these only to identify benchmark tasks. No colors, component hierarchy, exact navigation or screen composition can responsibly be copied from this evidence. Capture real device screenshots before final visual calibration. |
| What accessibility evidence exists? | BHIM listing advertises languages/light-dark modes; Apple documents authentication alternatives. Neither is an accessibility-conformance result. [36][37] | Test screen reader, text resizing, contrast, target size, reduced motion, localization, non-biometric route, and keyboard navigation on FacePay itself. |

**Direct visual evidence URLs (with limitations):** [PhonePe Google Play listing](https://play.google.com/store/apps/details?id=com.phonepe.app), [Paytm Google Play listing](https://play.google.com/store/apps/details?id=net.one97.paytm&hl=en_US), [BHIM Google Play listing](https://play.google.com/store/apps/details?id=in.org.npci.upiapp), [CRED Google Play listing](https://play.google.com/store/apps/details?id=com.dreamplug.androidapp), [Venmo Google Play listing](https://play.google.com/store/apps/details?id=com.venmo), [Amazon One launch article and physical reader image](https://www.aboutamazon.com/news/innovation-at-amazon/introducing-amazon-one-a-new-innovation-to-make-everyday-activities-effortless), [Apple Wallet procedural guide](https://support.apple.com/guide/iphone/use-passes-cards-and-keys-iphe7aa3336/ios), and [Square POS product page](https://squareup.com/us/en/point-of-sale). Listing galleries were present but screenshot pixels were uninspected; none should be cited as proof of screen layout.

### Selected official image references

The two figures below were retrieved in a follow-up image search. The Google image is associated with Google Pay Help's UPI Lite Autopay guidance. Square's official developer documentation describes its Dashboard screenshot as a sandbox seller dashboard. They are included as visual reference assets; this report does not infer unseen design details from them. [41] [42]

![Google Pay UPI Lite Autopay help image](https://files.manuscdn.com/search-media/310519664153279371/Z8PVwsJOi2mYd8PQUCck0Q/atoq2JCswLEqrv95KRV4q5.jpg)

*Figure 1. Google Pay UPI Lite Autopay visual reference. Source: [Google Pay Help](https://support.google.com/pay/india/answer/13327133?hl=en).*

![Square Seller Dashboard screenshot](https://files.manuscdn.com/search-media/310519664153279371/Z8PVwsJOi2mYd8PQUCck0Q/d2U8x829mw9ABf8M8MbmH6.png)

*Figure 2. Square seller-dashboard visual reference; seller-side, not a platform-admin interface. Source: [Square Developer Dashboard documentation](https://developer.squareup.com/docs/devtools/seller-dashboard).*

## 6. FacePay implementation-state audit (supplied parent audit facts)

This audit is restricted to the verified facts supplied for this task. It does not infer unreviewed dashboard controls or treat route existence as complete functionality.

**Verified baseline:** Next.js App Router, React, Tailwind and Supabase. Routes exist for `/register`, `/login`, `/enroll-face`, customer dashboard, merchant dashboard and admin dashboard. Reusable `FaceScanner`, `HandGestureScanner`, `PalmVerificationScanner`, and `AirWritingScanner` components exist. Registration uses email/password `signUp`; no OTP verification was verified in reviewed code. At signup a customer selects thumbs-up, closed-fist, or hold-still; the customer face-enrollment route follows signup. No separate biometric-consent UI was verified. `FaceScanner` computes a 128-dimensional face-api descriptor and blink/eye heuristic; this is not validated liveness. `PalmVerificationScanner` tracks MediaPipe hand landmarks/stability, not palmprint/vein identity. `AirWritingScanner` tracks finger and OCR. SQL tables include `profiles`, `wallets`, `payment_sessions`, `transactions`, `ledger_entries`, and `face_enrollments`. Customer dashboard and merchant/admin pages exist. Preserve existing signup/enrollment/dashboard routes and ledger-related flows while filling missing product experience.

### 6.1 Current screen-by-screen assessment

| Role/screen | Status | Current verified state | Product assessment / boundary |
|---|---|---|---|
| Customer registration `/register` | **Partial** | Email/password signup; customer chooses one gesture at signup. No OTP verified. | Add clear steps, consent and optionality, validation/recovery and explicit post-signup continuation. Do not assert verification controls that were not reviewed. |
| Customer login `/login` | **Partial** | Route exists. Detailed login/recovery interaction not verified in supplied facts. | Keep route; audit actual fields and errors before claiming feature behavior. Specify complete login, reset, lockout and recovery states as redesign requirements. |
| Face enrollment `/enroll-face` | **Partial** | Route follows signup. Face descriptor and blink/eye heuristic implemented; no separate biometric consent UI verified. | Explain opt-in, purpose, method and skip/fallback. Never describe current heuristic as validated liveness or robust identity assurance. |
| Customer dashboard | **Partial** | Page exists; specifics of dashboard controls/content not verified. | Preserve route and ledger; do not claim balance actions, send, scan, history or settings controls exist unless independently confirmed. Redesign target is specified below. |
| Merchant dashboard | **Partial** | Page exists; detailed controls and flow not verified. | Do not claim QR/collections/settlement/report controls exist. Design them as proposed capabilities. |
| Admin dashboard | **Partial** | Page exists; detailed controls and flow not verified. | Do not infer user search, refunds, suspension, roles or operational controls. Define proposed requirements only. |
| `FaceScanner` | **Partial** | face-api 128-dimensional descriptor plus blink/eye heuristic. | Reuse as existing scanner with revised explanatory interaction; do not claim liveness validation. Include non-face fallback. |
| `HandGestureScanner` | **Partial** | Reusable scanner; signup gesture choices are verified. Other purpose/validation details unavailable. | Preserve existing gesture choice and define clear instructions/status/timeout/retry; verify actual calling flows before integration assumptions. |
| `PalmVerificationScanner` | **Partial** | MediaPipe hand landmarks/stability tracking only. | Do not label palmprint, palm-vein or biometric identity verification. Keep out of identity/payment claims pending product and technical validation. |
| `AirWritingScanner` | **Partial** | Tracks finger and OCR. | Treat as optional experimental input, never primary or required payment access; offer standard text entry. |
| Customer wallet/ledger | **Partial** | SQL includes wallets and ledger entries; screens/actions/state semantics not verified. | Preserve underlying ledger and current flows. Display demo/simulated FPC explicitly; do not imply real funds or settlement. |
| Transaction/session records | **Partial** | SQL includes payment sessions and transactions. | Preserve data/flow continuity. Proposed UI status mapping must be aligned to actual transaction semantics before implementation. |
| Profile/settings, password recovery, notifications, transaction detail, support | **Missing or unverified** | No reviewed evidence establishes complete screens/flows. | Treat as new build or verification tasks, not existing features. |

## 7. Proposed role-based information architecture and navigation

### Customer navigation

Mobile primary navigation: **Home**, **Pay**, **Activity**, **Profile**. “Receive” is a prominent contextual action from Home and Pay, not hidden in settings. Desktop: persistent left navigation for those destinations, central content column, and a clearly visible account/source summary. Payment confirmation and receipt are focused single-task screens, not dashboard cards.

- **Home:** balance/source panel (explicit “Simulated FPC” where applicable), Pay, Receive, recent activity, explanatory status banners.
- **Pay:** tabs/segmented actions for Person, Merchant QR, and (if supported) other method. Keep flows distinct.
- **Activity:** searchable/filterable transaction list, transaction detail, receipt, support entry.
- **Profile:** account details, optional face enrollment/management, gesture preference, accessibility, notifications, security and help. Do not introduce unsupported security guarantees.

### Merchant navigation

Mobile and desktop merchant shell: **Overview**, **Collect**, **Transactions**, **Business**. Desktop may use a wider summary/reporting grid; mobile prioritizes active collection and recent transaction status. Business profile/settings is separate from an individual customer profile. “Admin” is never a merchant nav item.

### Admin navigation

Admin-only shell: **Operations overview**, **Transactions**, **Customers**, **Merchants**, **Review queue** (only if a real review process exists), **Audit/administration** (only approved capabilities). Proposed operations are permission-gated and must be specified with owners before implementation. Avoid exposing customer biometrics/descriptor data as an ordinary admin screen; this is a product scope caveat and should link to separate security/privacy review, not prescribe technical architecture here.

## 8. Complete screen inventory and implementation-ready behaviors

**State notation:** each screen must define loading, empty, error and success/complete states where applicable. “N/A” should not be a silent blank; explain what to do next. Mobile means narrow/touch; desktop means wider responsive layout, not a separate product. All actions must have visible focus, disabled reason, pending feedback and safe retry behavior. Proposed screens are not claims about existing routes.

### 8.1 Customer screens

| Screen / role | Purpose and content | Primary / secondary action | Components and navigation | Required states and responsive behavior |
|---|---|---|---|---|
| Welcome / value & eligibility — customer, **new** | Explain FacePay's customer use, supported account prerequisites, and that FPC is simulated if shown. | **Create account** / Log in, Learn how face payments work | Brand header, short value proposition, capability/availability note; entry to register/login. | Loading: none; empty: not applicable; error: route unavailable with retry; success: navigate to registration. Mobile single column; desktop concise centered panel. |
| Register — customer, **existing route** | Account creation email/password; concise progress, field guidance, terms and separate optional biometric explanation. | **Create account** / Log in, show/hide password, help | Form, validation summary, password visibility, consent checkbox/links where required, inline status. Preserve current email/password signUp and gesture selection but make selections understandable. | Loading: submission state and prevent duplicate submit; empty: initial form; error: field-specific/email conflict/network recovery and preserve input; success: account-created continuation. Mobile labels above inputs; desktop constrained form width. |
| Gesture preference — customer, **new step or register substep** | Explain thumbs-up, closed-fist, hold-still choices as gesture preference; do not present as security factor without validation. | **Continue** / Change selection, skip if optional | Three accessible radio cards, text instructions, illustrative icons, scanner preview only if actually used. | Loading: scanner setup; empty: no selection; error: camera permission/unsupported/device guidance and text fallback; success: selection summary. Mobile stacked; desktop three cards. |
| Face consent and enrollment — customer, **existing `/enroll-face`, redesigned** | Explicit opt-in, explain what the current enrollment does in plain language; separate consent from account creation. Offer skip/continue. | **Enroll face** / Skip for now, learn more | Consent panel, camera permission request, `FaceScanner`, progress/cancel, retry and alternate route. Explain current descriptor/blink heuristic accurately and avoid “liveness verified.” | Loading: camera initializing/capture; empty: pre-consent; error: permission denied, lighting/camera/timeout, retry or continue without face; success: enrolled confirmation and next action. Never block core account access solely on face. Mobile full-screen camera with prominent close; desktop centered camera panel. |
| Login — customer, **existing route** | Return to account with email/password; show face as optional convenience only if a real flow exists. | **Log in** / Forgot password, register | Form, password visibility, remember/session choice only if implemented. | Loading: progress; empty: initial; error: credentials/network/locked state with actionable recovery; success: customer Home. Mobile single column; desktop compact panel. |
| Password recovery — customer, **new/unverified** | Request recovery and safely resume access. | **Send instructions** / Back to login | Email form, sent confirmation, resend cooldown if supported. | Loading: submit; empty: form; error: invalid/network/rate-limited; success: neutral confirmation. Same layout across widths. |
| Home — customer, **existing dashboard route redesign** | Show available/simulated balance with type, primary payment actions, recent activity, pending status. | **Pay** / Receive, View activity | Source/balance card, Pay/Receive buttons, recent transaction rows, status banner. Never imply unverified dashboard controls already exist. | Loading skeleton; empty welcome with first actions; error retry and do not fabricate balance; success populated. Mobile single-column; desktop balance/actions + activity grid. |
| Pay hub — customer, **new/proposed** | Separate Person, Merchant QR, and supported methods; state availability. | **Choose payment type** / Cancel | Segmented cards, accessible descriptions, source chip, scan entry. | Loading availability; empty if no methods with explanation; error retry; success route to selected flow. Mobile vertical cards; desktop compact grid. |
| Choose person — customer, **new/proposed** | Find recipient by permitted identifier; confirm identity before amount. | **Continue** / Cancel, edit search | Search, recent recipients (only if available), recipient identity confirmation. | Loading results; empty no matches; error retry; success recipient selected. Mobile search-first; desktop split list/detail optional. |
| Enter P2P amount — customer, **new/proposed** | Enter amount, optional note and source; distinguish simulated FPC. | **Review payment** / Back | Numeric amount field, currency/unit label, source selector only where real options exist, optional note, recipient summary. | Loading source; empty amount; error invalid amount/source unavailable; success review. Mobile keypad-friendly; desktop centered form. |
| Scan merchant QR — customer, **new/proposed** | Scan a merchant-presented code, display recognized merchant and prefilled amount if provided; distinguish scan-to-pay from receive QR. | **Review payment** / Enter details manually, Cancel | Camera permission, QR scanner, merchant identity card, amount field if editable. | Loading camera; empty scan frame with instruction; error invalid/unsupported QR, camera denied, manual fallback; success merchant review. Mobile camera full-screen; desktop camera panel plus instructions. |
| Payment review/confirmation — customer, **new/proposed** | Final confirmation of payee/merchant, amount, purpose, source, applicable fee and face/non-face method. | **Confirm and pay** / Edit, Cancel | Summary card, clear primary amount, source and purchase/P2P label, deliberate authorization selector. No passive face capture. | Loading confirm; empty no valid transaction; error stale session/invalid recipient/amount with edit path; success immediately route to status screen. Mobile single-column; desktop narrow focused panel. |
| Face authorization — customer, **new/proposed reuse scanner** | Deliberate capture as optional authorization path after review. | **Confirm with face** / Use another method, Cancel | FaceScanner, explicit instruction, cancel, camera status and timeout. | Loading camera/matching; empty ready; error no match/camera/timeout with retry and alternative, no claim of liveness; success proceeds to payment result. Mobile full-screen; desktop dialog/page. |
| Payment result — customer, **new/proposed** | Communicate success, pending, failure or cancellation accurately. | Success: **View receipt** / Done; pending: **Track status** / Done; failure: **Retry or choose another method** / Cancel | Status icon+text, amount, counterpart, reference where available, next step. | Loading only while outcome unresolved; empty not applicable; error has support/retry and no duplicate-pay ambiguity; success state explicitly labels terminal status. Mobile prominent status; desktop centered summary. |
| Receive — customer, **new/proposed** | Present a personal receive QR/code and identity context; explain code is for receiving, not paying. | **Show QR** / Share or copy details, Done | QR, display name/identifier, amount optional only if supported, share controls. | Loading code; empty setup guidance; error regenerate/retry; success ready-to-scan. Mobile high-contrast full-screen QR; desktop large QR and instructions. |
| Activity — customer, **new/proposed** | Browse ledger transactions with date/status/type/source filters. | **Open transaction** / Filter, search | Transaction rows, status labels, filter sheet/sidebar, pagination. | Loading skeleton; empty first-payment guidance or no filter matches; error retry; success list. Mobile compact rows/filter sheet; desktop table/list with filters. |
| Transaction detail/receipt — customer, **new/proposed** | Provide parties, purpose, amount, timestamp, status, reference, source, any fee and applicable support route. | **Get help** / Share or download receipt if supported, Back | Receipt summary, timeline/status explanation, contextual help. | Loading detail; empty invalid reference; error retry/support; success fully populated. Mobile receipt card; desktop document-like column. |
| Pending resolution — customer, **new/proposed** | Explain what pending means, expected next update only when known, and prevent duplicate retry. | **Check status** / Get help, Done | Status timeline, last update, no-repeat warning, support. | Loading refresh; empty not applicable; error unable to refresh with prior timestamp retained; success updated state. |
| Failed/cancelled resolution — customer, **new/proposed** | Explain known reason and distinguish user cancellation from system failure. | **Try again** / Change method, Get help | Reason message, safe retry action, transaction reference. | Loading retry; empty not applicable; error retry did not start; success new session created. |
| Profile, settings & help — customer, **new/unverified** | Profile, face preference/opt-out, gesture settings, accessible preferences, notifications and help. | **Save changes** / Reset, Contact support | Sectioned settings list, face enrollment state, language/theme/text-size controls when supported. | Loading profile; empty defaults; error save retry and preserve changes; success saved confirmation. Mobile grouped sections; desktop nav + content. |

### 8.2 Merchant screens

| Screen / role | Purpose and content | Primary / secondary action | Components and navigation | Required states and responsive behavior |
|---|---|---|---|---|
| Merchant onboarding/profile — merchant, **new/proposed** | Identify business and explain collection features/eligibility; do not promise settlement capabilities absent integration. | **Continue setup** / Sign out, Help | Business profile form, status/eligibility, contact and policy links. | Loading; empty form; error field/network; success merchant Overview. Mobile step form; desktop two-column details/help. |
| Merchant overview — merchant, **existing dashboard route redesign** | Summary of recent collections and pending/failed items only from actual available data. | **Start collection** / View transactions | Summary cards, collection CTA, recent transactions/statuses. | Loading skeleton; empty no collections with start action; error retry; success populated. Mobile priorities vertical; desktop summary grid + table. |
| Collect amount — merchant, **new/proposed** | Create a collection intent with amount, optional reference/note and expiry if supported. | **Present to customer** / Cancel | Amount input, label/reference, optional preset amount, preview. | Loading create; empty amount; error validation/session; success collection screen. Mobile keypad; desktop compact form. |
| Present collection — merchant, **new/proposed** | Display merchant QR/payment request and clear amount/status for customer. | **Wait for payment** / Cancel request | High-contrast QR, amount, business name, pending timer only if supported, manual fallback instructions. | Loading QR; empty request creation; error expired/invalid regenerate; success paid/pending/failed status update. Mobile full-screen presentation; desktop large QR with status panel. |
| Merchant transactions — merchant, **new/proposed** | Search/filter transaction records relevant to merchant. | **Open transaction** / Export only if implemented | Date/status filters, amount, customer identifier minimized to needed context, reference. | Loading; empty; error retry; success results. Mobile list/filter sheet; desktop sortable table. |
| Merchant transaction detail — merchant, **new/proposed** | Show amount, request and payment status, reference, times and permitted support action. | **Get help** / Back | Detail/receipt, timeline, reconciliation context. | Loading; empty invalid record; error retry; success detail. Mobile card; desktop split detail/history. |
| Merchant settings/help — merchant, **new/proposed** | Business profile, staff access only if supported, collection preferences and help. | **Save** / Contact support | Profile settings, QR identity, support/contact. | Loading; empty defaults; error preserved values; success confirmation. Mobile sections; desktop side navigation. |

### 8.3 Admin screens

The following are **proposed**, not verified current controls. Before implementation, define authorized admin tasks, permissions, escalation, data minimization and audit expectations. Do not build high-impact controls solely because a mockup lists them.

| Screen / role | Purpose and content | Primary / secondary action | Components and navigation | Required states and responsive behavior |
|---|---|---|---|---|
| Admin overview — admin, **existing dashboard route redesign** | Operational summary of transaction states and work queues only where backed by actual data. | **Review item** / Open transactions | Role-restricted summary, filters, clear data freshness. | Loading; empty no workload; error retry/stale-data notice; success summary. Desktop-first table/grid, mobile read-only responsive. |
| Transaction search — admin, **new/proposed** | Find transaction by reference/status/date and inspect record. | **Open record** / Clear filters | Search, date/status filters, result table, role-scoped fields. | Loading; empty/no matches; error retry; success list. Desktop table; mobile stacked records. |
| Transaction investigation — admin, **new/proposed** | Review event/ledger context and status without silently changing records. | **Escalate or annotate** only if approved / Back | Transaction summary, status history, linked references and notes. | Loading; empty invalid ID; error no access/not found; success audit context. Desktop two-column; mobile sections. |
| Customer directory/detail — admin, **new/proposed** | Locate account and review permitted profile/status context. | **Open profile** / Return to results | Searchable directory, limited profile fields, linked transaction references. | Loading; empty; error/no permission; success profile. Minimize sensitive data; desktop table/mobile cards. |
| Merchant directory/detail — admin, **new/proposed** | Locate merchant and inspect business status/context. | **Open merchant** / Return | Directory filters, merchant metadata and transactions. | Loading; empty; error/no permission; success detail. |
| Admin access/operations settings — admin, **new/proposed, conditional** | Manage only formally approved operational settings and access. | **Save/submit for approval** / Cancel | Explicit permission labels, change summary, confirmation and history. | Loading; empty defaults; error validation/authorization; success recorded confirmation. Desktop preferred; mobile safe read-only where feasible. |

## 9. End-to-end journey specifications

### 9.1 New customer

1. Welcome explains what FacePay does, regions/eligibility only when verified, and that FPC is simulated if present.
2. Customer creates email/password account. Errors preserve form and identify the next step; do not represent signup as OTP verified because reviewed code did not verify OTP.
3. Customer selects gesture preference (thumbs-up, closed fist, hold-still) with plain-language guidance. Preference is not framed as a validated authentication factor absent evidence.
4. Before face capture, present separate informed opt-in and a clear “skip / use without face” route. Request camera permission only after the user chooses enroll.
5. Enroll via existing `/enroll-face`; show progress, cancel, permission/camera failure, retry and non-face continuation. Explain actual method without claiming liveness validation.
6. Land on customer Home with a next-step cue and first Pay/Receive actions. Never imply real funds or settlement from simulated FPC.

### 9.2 Returning customer and account recovery

1. Login by email/password, with field errors and a clear recovery link. The presence and behavior of current reset/recovery must be verified; proposed reset flow is new/unverified.
2. Face authorization, if offered, is optional and only after a payment intent has been reviewed. It must not be used as a substitute for account recovery.
3. Login failure offers retry, password recovery, and support route; do not expose whether a specific email is registered more than necessary.
4. Returning user sees Home with current source/balance labeling and pending activity surfaced separately.

### 9.3 Wallet and FPC

1. Home labels each balance by type and availability, e.g. **Simulated FPC — demo only**. Never call it withdrawable or settled unless that is genuinely implemented and verified.
2. Wallet detail shows balance composition and an activity ledger; make clear which transaction records are FacePay's versus any external provider's.
3. A top-up, withdrawal or external funding action is not assumed. If unsupported, show an explanatory non-action state instead of a dead button.
4. Ledger and transactions remain authoritative source flows to preserve; do not create UI summaries that contradict ledger records.

### 9.4 P2P payment

1. Pay → Person → choose recipient via supported identity method; verify selected person before amount entry.
2. Enter amount and optional note; source is clearly labeled, including simulated status.
3. Review recipient, amount, purpose, source and any fee. Edit returns to the relevant step without losing other valid entries.
4. Choose face-assisted or supported alternate confirmation. Face capture is deliberate, cancellable and not described as validated liveness.
5. Result screen reports **success**, **pending**, **failed** or **cancelled** based on actual state. Pending state discourages duplicate payments; detail includes reference and help.

### 9.5 Merchant pay

1. Pay → Merchant QR opens scanner; customer can distinguish scanning merchant code from presenting own receive code.
2. Show recognized merchant identity and any preset amount; user can edit only if allowed and must see final amount.
3. Review as a merchant purchase, separate from P2P. Show source/fee and payment confirmation. Do not imply purchase protection unless an actual policy applies.
4. Authorization may use FacePay's available face interaction or an alternate; on failure return to retry/alternate without losing merchant and amount context.
5. Result and receipt identify merchant, amount, status and support route.

### 9.6 Receive

1. Receive shows a personal/customer QR or payment identifier, clearly labeled **for receiving**.
2. Optional amount is present only if supported; do not assume the payee can create a fixed request.
3. Show the account identity being shared and a share/copy path. Provide safe close and regenerate behavior only if actually supported.
4. Incoming payment appears in Activity only when transaction state confirms it; pending/failed receipt cannot be shown as settled funds.

### 9.7 Pending, failed, cancelled and success

- **Pending:** explain known current state, last update and next check; avoid an unsupported time promise. Disable duplicate submission for the same unresolved session where product semantics support it. Allow status refresh and help.
- **Failed:** show a reason only if known and safe to surface; preserve transaction reference and context. Retry creates a clear new attempt, not an ambiguous duplicate.
- **Cancelled:** distinguish user-cancelled from system timeout; return to the prior intent with edit/continue choices.
- **Success:** show unambiguous completion state, payment counterpart, amount, time, reference and receipt/detail path. If “success” only means accepted by FacePay and not credited, label that precisely.

### 9.8 Merchant collections and transactions

1. Merchant enters amount/reference and creates a collection request only if supported by the actual payment-session flow.
2. Present QR/request with merchant identity, amount and status. The customer remains responsible for reviewing before paying.
3. Merchant sees live state only if backed by actual transaction updates; otherwise refresh and data freshness are explicit.
4. Transactions can be filtered and opened to inspect reference, amount, status and relevant timestamps. Refund, settlement, export and staff controls are not assumed; show only after product/operations requirements are confirmed.

### 9.9 Admin operations

1. Authorized admin enters role-separated operations area; overview displays data freshness and only metrics grounded in actual records.
2. Search and inspect transactions/accounts/merchants with least necessary data. Maintain explicit context and reference IDs when escalating.
3. High-impact changes are excluded from this specification until permissions and operating policy are defined. Do not silently mutate ledger records; any future correction flow must be explicit and auditable.
4. Admin screens must not expose raw face descriptors or imply a biometric decision is independently reliable. This product report links to separate security/privacy review for those caveats.

## 10. Design system specification

### 10.1 Visual and interaction foundation

- **Tone:** calm, direct, human; use reassuring but precise financial language. Avoid celebratory language on pending states and avoid alarmist red for recoverable conditions.
- **Color semantics:** neutral surface/text foundation; one consistent primary action color; distinct but redundant status treatments (success, warning/pending, error, informational). Status must include text/icon, never color alone. Final palette requires contrast testing; no competitor palette is inferred.
- **Type:** scalable type ramp with readable body and tabular numerals for amounts; preserve user text scaling and avoid clipping long recipient/business names.
- **Spacing/layout:** consistent spacing tokens, constrained reading width for forms and receipts, responsive grid for desktop, touch-first stacked flows on mobile.
- **Motion:** short, purposeful scanner state transitions; respect reduced-motion preference; never use animation as the sole progress signal.
- **Copy:** verbs identify action (“Review payment”, “Confirm and pay”, “Check status”); name the actual status/source; errors state recovery action. Avoid “verified,” “secure,” “live,” “instant,” or “liveness” unless evidence supports it.

### 10.2 Component inventory

1. **AppShell / RoleShell:** customer, merchant, admin layouts with role-specific nav and responsive collapse.
2. **PrimaryNavigation:** mobile bottom navigation for customer; merchant/admin appropriate nav with active state, accessible labels and keyboard focus.
3. **BalanceSourceCard:** amount + source/type + simulated badge + as-of time where available.
4. **AmountField:** currency/unit, validation, large numerals, keypad support, limits only when verified.
5. **RecipientMerchantSummary:** avatar/logo placeholder, verified display identity, identifier and edit action; do not falsely certify identity.
6. **PaymentMethod/SourceSelector:** only actual supported sources; clear selected source and limitations.
7. **QRScanner / ReceiveQR:** separate pay-to-scan and receive-to-present components with direction-specific headings.
8. **FaceAuthorizationPanel:** opt-in, deliberate start, permission state, progress, cancel, timeout, retry and alternate authorization. Must not label FaceScanner output as liveness proof.
9. **GestureChoice:** accessible radio-card group with textual instructions and selected state.
10. **ConsentDisclosure:** separate optional biometric choice, concise purpose, data-use links and skip route; implementation content requires privacy review.
11. **TransactionStatusBadge / StatusTimeline:** consistent pending/success/failure/cancelled terminology and timestamps.
12. **TransactionRow / ReceiptDetail:** responsive list/detail, reference, counterpart, amount, source and help.
13. **EmptyState / InlineError / Toast / LoadingSkeleton:** actionable, non-blocking and consistent.
14. **Dialog/BottomSheet:** mobile bottom sheet, desktop dialog; focus management and escape/back behavior.
15. **FilterBar / Search:** transaction and merchant/admin record filtering with removable chips and clear-all.
16. **SupportEntry:** contextual route with relevant transaction reference passed where appropriate, without assuming specific support provider.
17. **FormField / ValidationSummary:** persistent labels, associated errors, summary focus on submit failure.
18. **ResponsiveDataList:** table on desktop, stacked accessible records on mobile; preserve column labels.

### 10.3 Navigation and accessibility acceptance criteria

- Every destination has a visible title and back/cancel route; browser back does not accidentally resubmit a payment.
- Full keyboard operation and visible focus for links, forms, dialogs, tabs, QR alternatives and tables.
- Screen-reader names/state for buttons, amounts, status, scanner progress and camera permission; status updates announced without repeated noisy announcements.
- Minimum touch targets, contrast, text scaling, reduced motion, localization-ready strings and non-color status distinction are verified in product QA.
- Camera/gesture flows offer text-based alternatives; no essential account/payment access depends solely on camera, face, hand gesture, color, audio or fine motor precision.
- Error messages remain adjacent to fields and are summarized on submit. Preserve user-entered amount/recipient where safe.
- Mobile pages support one-handed primary action placement without placing destructive/cancel actions ambiguously; desktop supports keyboard and visible context.

## 11. Feature inventory and prioritization matrix

**Complexity:** S/M/L relative product/UI effort, not engineering estimate. **Implementation class:** reuse = retain existing component/flow; modify = adapt existing; build = new; remove = de-emphasize or prohibit claim. Priorities: P0 foundational/trust; P1 core payment experience; P2 merchant/admin breadth; P3 optional differentiators.

| Existing FacePay feature/state | Competitor inspiration (evidence) | Proposed change / value | Complexity | Dependencies | Priority | Implementation class |
|---|---|---|---|---|---|---|
| Email/password `/register`; gesture choice | BHIM prerequisite clarity [7][8]; Google setup [3] | Keep route and signUp; add progress, validation, understandable gesture explanations and recoverable errors. Value: onboarding completion and fewer abandoned signups. | M | Confirm current form behavior and required terms | P0 | Modify |
| Face enrollment after signup | Payface consent + amount-first pilot [27][28]; Apple auth alternatives [24] | Add separate opt-in/skip, permission explanation, failure path and non-face continuation. Value: informed choice and accessibility. | M | Privacy/product approval; actual scanner flow review | P0 | Modify |
| `FaceScanner` descriptor and blink/eye heuristic | Biometric pilot evidence [27][28][29] | Keep as scanner component only; describe accurately; remove any unsupported liveness/identity claims. Value: expectation integrity. | S/M | Separate technical/security validation before stronger claims | P0 | Modify / Remove claim |
| `HandGestureScanner` and signup gesture selection | Gesture/intentional capture lesson [29] | Retain choices; improve instructions, timeout/retry, text fallback; do not make gesture mandatory. Value: clearer capture and access. | M | Verify actual component call sites and behavior | P0 | Modify |
| `PalmVerificationScanner` uses landmarks/stability | Amazon One / Lotte palm deployment, with caveats [30][31] | Do not call palmprint/vein identity verification; keep experimental/off primary path until evidence supports product meaning. Value: prevent misleading proposition. | S | Product naming and technical review | P0 | Remove claim / Modify |
| `AirWritingScanner` finger tracking + OCR | No direct validated payment benchmark | Keep optional experimental input; standard text entry primary. Value: preserve innovation without blocking usability. | M | Validate user benefit/accessibility | P3 | Reuse / Modify |
| Customer dashboard route | PhonePe/GPay task capabilities, visual limits [1][3][34][36] | Redesign around Pay, Receive, source-labeled balance, activity and pending states. Value: core task discovery. | L | Audit actual controls; preserve current route/data | P1 | Modify |
| Wallets and ledger tables | Google/Amazon source distinction [3][9] | Build clear balance detail and ledger activity; label FPC demo/simulated. Value: reduce source confusion. | M/L | Confirm data semantics and transaction mapping | P0 | Modify / Build |
| `payment_sessions`, `transactions` records | Wise tracker/receipt [21][22]; PayPal issue paths [17] | Build status/result, activity detail, receipt, safe pending/failure/cancel recovery. Value: trust and fewer duplicate attempts. | L | Map actual statuses and session lifecycle | P1 | Build |
| P2P payment journey | PhonePe/Google Pay capabilities; Venmo P2P/business split [1][3][12] | Build recipient → amount → review → authorization → result, with identity check and optional note if supported. Value: primary customer job. | L | Confirm supported recipient identifiers and ledger/session behavior | P1 | Build |
| Merchant QR payment | Venmo business QR, Apple present-vs-scan distinction [12][37] | Build QR scan, merchant confirmation, amount review, receipt; clearly distinct from receive QR. Value: safer checkout. | L | Define supported QR payload and merchant status | P1 | Build |
| Receive customer payment | Venmo/PhonePe QR capability evidence [1][12] | Build present-to-receive QR/identifier only if supported by transaction system. Value: complete two-sided payment. | M/L | Confirm generation/receiving capability | P1 | Build |
| Merchant dashboard route | Square seller-side POS/reporting marketing [40] | Design separate Overview/Collect/Transactions, but expose only controls verified as implemented. Value: merchant task focus. | L | Merchant needs, real QR/collection semantics | P2 | Modify / Build |
| Merchant collection request | Venmo preset QR [12], Square order/payment focus [40] | Build amount/request QR and live status if supported; no assumed settlement/refund/export. Value: operational collection. | L | `payment_sessions` behavior and merchant authorization | P2 | Build |
| Admin dashboard route | No seller/admin equivalence; Square is not admin [40] | Define operational overview and search screens; explicitly no unverified controls. Value: role clarity. | L | Admin job/permission/operating policy discovery | P2 | Modify / Build |
| Profile/settings/help | Revolut contextual support [20], Venmo contextual help [14] | Build profile, face preference, accessibility, notification and context help screens after verifying actual capabilities. Value: self-service and recovery. | M | Confirm account/profile fields and support destination | P1 | Build |
| OTP verification | BHIM/PhonePe document phone/SMS requirements [2][8] | Do not claim OTP exists; decide product requirement separately. If needed, design a verified flow with precise error/retry. | M | Product and identity requirements | P2 | Build only if approved |
| Rewards, offers, credit, complex financial products | CRED/GPay/Cash App marketing/help show breadth but eligibility-specific [3][10][16] | Defer. Do not add broad financial modules or rewards before core payments and eligibility are real. | L | Business model, terms, integrations and support | P3 | Remove from initial scope |
| Simulated FPC balance | Wise/Apple distinction teaches source clarity [21][24] | Keep only as explicit simulation; never represent as real stored value, withdrawable or settled. Value: demo honesty. | S | Consistent labels across Home, review, receipt | P0 | Modify |
| Unsupported security claims | Apple/Samsung describe specific mechanisms [24][26] | Remove unvalidated claims around liveness, biometric identity, palmprint/vein and protection. Value: accurate product promise. | S | Separate security review for any future claims | P0 | Remove claim |

## 12. Roadmap and retained/removal decisions

### Phase 0 — Audit and product truth (P0)

- Preserve `/register`, `/login`, `/enroll-face`, role dashboards, existing scanner components, and ledger/session/transaction data paths.
- Confirm the exact behavior of each existing dashboard and scanner call site; add no claims about unreviewed controls.
- Agree status semantics and how simulated FPC is displayed. Map actual records to pending/success/failed/cancelled before creating receipt UI.
- Approve plain-language face-consent content and the allowed claims. Route descriptor/liveness/palm modality questions to a separate technical/privacy/security caveat review.

### Phase 1 — Onboarding and customer trust (P0/P1)

- Modify registration, gesture preference and face enrollment; separate opt-in from signup and guarantee a no-face path.
- Define login and recovery states after auditing the current route.
- Build Home, source-labeled balance, Activity, transaction detail, and consistent payment status/error patterns.

### Phase 2 — Customer core payment (P1)

- Build separate P2P and merchant QR flows: recipient/merchant selection, amount, review, optional deliberate face authorization, safe result/recovery, and receipt.
- Build Receive only after confirming that existing service/data flows can create a valid receive identifier/QR.
- Add contextual help from transaction detail.

### Phase 3 — Merchant workflow (P2)

- Confirm merchant workflow requirements and session lifecycle. Build collection create/present/status and transactions list/detail only to match verified service behavior.
- Test with merchants; prioritize readability, QR presentation, payment status and reconciliation over speculative analytics.

### Phase 4 — Admin operations (P2)

- Discover actual admin jobs and permissions. Build read-oriented overview/search/investigation first; defer high-impact account/transaction actions until explicitly authorized and specified.

### Phase 5 — Differentiation and expansion (P3)

- Evaluate AirWriting as an optional accessibility/usefulness experiment; do not elevate without observed user benefit.
- Defer rewards, credit, subscriptions, advanced analytics and biometric modalities until core completion, economics, eligibility and evidence are established.

### Retain, modify, defer, remove

- **Retain:** existing framework/routes, scanner components, customer gesture options, and SQL ledger/session/transaction concepts; preserve data continuity.
- **Modify:** registration/enrollment UX, face consent, gesture explanation, customer/merchant/admin route presentation, dashboard content after actual audit, status and error language.
- **Build:** payment hubs and complete customer journeys, activity/receipt/support, profile/settings, merchant collections/records, and carefully scoped admin screens.
- **Defer:** rewards, promotions, broad financial products, speculative reports, unverified OTP or external funding, and new biometric modalities.
- **Remove from product copy/UI:** any assertion that blink/eye heuristic is validated liveness; that MediaPipe hand stability is palmprint/vein identity; that FPC is real/settled/withdrawable; that absent OTP or dashboard controls exist; or that face use is mandatory.

## 13. Measurement and validation plan

Use task completion and reliability-oriented measures rather than signup counts alone:

- onboarding completion and step-level abandonment; proportion choosing face enrollment vs skip (not treated as success metric by itself);
- first successful payment, repeat successful payments, median time to complete review and authorization;
- pending-to-terminal resolution and duplicate-attempt rate; failed-payment recovery rate;
- share of transactions with receipt/detail opened and help contact resolution, if support instrumentation exists;
- merchant collection completion, time to recognize status, and reconciliation mismatch reports;
- accessibility task completion via screen reader, text scaling, keyboard and non-camera route;
- comprehension checks: user can state who was paid, how much, from which source, and current status.

Test evidence should include direct FacePay device/browser recordings, annotated screenshots from current build, and moderated task observations. For competitors, obtain legitimate current device or screenshot-gallery evidence before any visual pattern is treated as observed. Verify regional eligibility and terms locally before shipping market-specific claims.

## 14. Cross-links to technical/security caveats

This is a product/UX report; it is not a security or architecture review. The implementation facts above are included to prevent misleading product claims and to preserve known flows. **Separate review required before representing** face descriptors/eye heuristics as liveness or strong authentication, hand-landmark stability as palm identity, FPC as real money, or biometric storage/processing as compliant or secure. A product consent screen does not by itself establish technical, legal or privacy adequacy. This specification does not evaluate Supabase policies, schema integrity, authentication assurance, payment-rail integration, encryption, regulatory status, fraud controls or production readiness.

## References

### India payments

[1] PhonePe UPI terms: https://www.phonepe.com/terms-conditions/upi/  
[2] PhonePe UPI Circle announcement: https://www.phonepe.com/press/phonepe-goes-live-with-upi-circle/  
[3] Google Pay India UPI Lite help: https://support.google.com/pay/india/answer/13327133?hl=en  
[4] Google Pay India UPI Circle Pocket Money help: https://support.google.com/pay/india/answer/15128460?hl=en  
[5] Google Pay transaction history help: https://support.google.com/pay/india/answer/7430307?hl=en  
[6] RBI FAQ on Paytm Payments Bank restrictions (dated 16 Feb 2024): https://rbi.org.in/scripts/FAQView.aspx?Id=164  
[7] BHIM about page: https://www.bhimupi.org.in/about-bhim.html  
[8] BHIM FAQs: https://www.bhimupi.org.in/faq-s.html  
[9] Amazon Pay Wallet FAQs: https://www.amazon.in/gp/help/customer/display.html?nodeId=202135170  
[10] CRED official Google Play listing (gallery pixels uninspected): https://play.google.com/store/apps/details?id=com.dreamplug.androidapp  
[11] One MobiKwik Systems Limited RHP (not evidence of current app UX): https://www.sbicaps.com/wp-content/uploads/2023/12/ONE-MOBIKWIK-SYSTEMS-LIMITED-RHP.pdf

### International payment products

[12] Venmo QR codes for Business Profiles: https://help.venmo.com/cs/articles/qr-codes-for-business-profiles-vhel305  
[13] Venmo personal QR codes: https://help.venmo.com/cs/articles/personal-qr-codes-on-venmo-faq  
[14] Venmo purchase issue/support help: https://help.venmo.com/cs/articles/what-do-i-do-if-theres-a-problem-with-my-online-purchase  
[15] Cash App international use: https://cash.app/help/6553-does-cash-app-work-internationally  
[16] Cash App official product site: https://cash.app/  
[17] PayPal US Personal Help Center: https://www.paypal.com/us/cshelp/personal  
[18] PayPal US product overview: https://www.paypal.com/us/digital-wallet/how-paypal-works  
[19] Revolut supported signup countries: https://help.revolut.com/en-US/help/profile-and-plan/profile-plan/verifying-identity/what-countries-are-supported/  
[20] Revolut support contact: https://help.revolut.com/en-US/help/profile-and-plan/how-can-i-contact-revolut-support/  
[21] Wise transfer arrival and tracking: https://wise.com/help/articles/2941900/when-will-my-money-arrive  
[22] Wise transfer fees: https://wise.com/help/articles/2522717/fees-for-sending-money  
[23] Wise account statements: https://wise.com/help/articles/how-do-i-download-a-statement  
[24] Apple Pay security and privacy overview: https://support.apple.com/en-us/101554  
[25] Apple Pay transaction history: https://support.apple.com/en-us/118259  
[26] Samsung Wallet FAQs (US; region/device caveats): https://www.samsung.com/us/support/answer/ANS10001346/

### Biometric payments and visual benchmark

[27] Mastercard on Brazil Payface/St. Marche pilot: https://www.mastercard.com/us/en/news-and-trends/stories/2022/brazil-biometric-verification.html  
[28] Mastercard St. Marche pilot case study (operator-reported metrics): https://www.mastercard.com/businessoutcomes/files/01_protect_build_trust/MCS-MABCOPayFaceStMarcheExternalCaseStudyGLOBALMay23.pdf  
[29] Mastercard/Empik/PayEye Poland pilot announcement: https://www.mastercard.com/news/europe/en/newsroom/press-releases/en/2024/pay-with-your-glance/  
[30] Amazon One discontinuation notice: https://one.amazon.com/  
[31] Biometric Update on Toss Face Pay and Korean deployments (figures attributed as reported): https://www.biometricupdate.com/202612/toss-face-pays-65-repeat-usage-signals-growing-adoption-of-biometric-payments  
[32] Biometric Update historic biometric payment / Moscow Metro report: https://www.biometricupdate.com/202012/biometric-payment-tools-deployed-by-paybyface-wee-digital-payeye-and-fujitsu  
[33] Square Point of Sale product page (marketing material): https://squareup.com/us/en/point-of-sale  
[34] PhonePe official Google Play listing; gallery pixels unavailable in evidence pass: https://play.google.com/store/apps/details?id=com.phonepe.app  
[35] Paytm official Google Play listing; gallery pixels unavailable: https://play.google.com/store/apps/details?id=net.one97.paytm&hl=en_US  
[36] BHIM official Google Play listing; gallery pixels unavailable: https://play.google.com/store/apps/details?id=in.org.npci.upiapp  
[37] Apple Wallet procedural guide (not captured screen evidence): https://support.apple.com/guide/iphone/use-passes-cards-and-keys-iphe7aa3336/ios  
[38] Venmo official Google Play listing; gallery pixels unavailable: https://play.google.com/store/apps/details?id=com.venmo  
[39] Amazon One launch article and physical reader photo (not app UI): https://www.aboutamazon.com/news/innovation-at-amazon/introducing-amazon-one-a-new-innovation-to-make-everyday-activities-effortless  
[40] Square Point of Sale product page (seller product marketing, not admin UI): https://squareup.com/us/en/point-of-sale

[41] Google Pay Help: UPI Lite Autopay setup image and instructions: https://support.google.com/pay/india/answer/13327133?hl=en
[42] Square Developer: Seller Dashboard documentation and sandbox screenshot: https://developer.squareup.com/docs/devtools/seller-dashboard

---

**Completion note:** This document is a standalone synthesis of the four research notes plus the supplied parent audit facts. Visual claims are limited to evidence actually present in those notes; unavailable screen evidence is explicitly marked. FPC remains simulated; no source edits were made.
