# FacePay Phase 3: competitor audit and redesign research

**Research snapshot:** 20 December 2026. **Prepared by:** Manus AI. **Scope:** 14 named payment apps, relevant biometric-payment experiences, a source-grounded audit of the current FacePay application, feature priorities, role-specific information architecture, design directions and screen concepts. This is research only. No application source, database, configuration, or project structure was modified.

FacePay should be redesigned as a **clearly simulated FPC product whose primary job is to make payment intent, status and recovery understandable**. The strongest cross-app patterns are explicit recipient-and-amount review, clear distinction between balance/source types, findable activity and support, and role-specific merchant workflows. None authorizes FacePay to claim real UPI, banking, settlement, real-wallet, dispute or liveness capability. The current customer payment path over-relies on webcam interactions; conventional access and confirmation should remain available.

## Evidence labels and scope

This report uses these labels:

- **Documented flow:** a first-party help or product page states user steps or behavior. It supports the documented journey, not a live screen inspection.
- **Official listing/marketing claim:** a current store listing or product page describes a capability. It does not establish that the capability is available to every user or that a specific screen looks as described.
- **Observed screen:** a directly viewed app interface or screenshot. The Square seller reference below is documented as a sandbox dashboard screenshot. No FacePay runtime screenshot was captured.
- **Promotional/third-party visual:** a marketing asset or third-party flow image. It is not treated as a verified current interface.
- **Inference:** a recommendation or risk derived from the documented flow/code, not a measured usability outcome.
- **Not established:** the reviewed evidence did not establish the feature. This does not prove the app lacks it.

The competitor evidence largely covers current official product/help copy and store claims, not hands-on walkthroughs. Market, account, device, bank, issuer, and eligibility rules differ. The original evidence notes retain per-source detail: [India core](phase3-01-india-core.md), [India fintech](phase3-02-india-fintech.md), [international apps](phase3-03-international.md), and [cross-app synthesis](phase3-04-cross-app-synthesis.md). This report extends rather than replaces the earlier [Phase 2 report](FacePay-Complete-Product-Discovery-UI-UX-Redesign.md) and [product blueprint](FacePay-Complete-Product-Blueprint.md).

## Comparison of the 14 payment apps

| App | Evidence-backed product and journey | UX pattern relevant to FacePay | Limits and evidence quality |
|---|---|---|---|
| **PhonePe** | The current India Play listing describes UPI transfers by UPI ID/mobile number, QR scan-and-pay, UPI Lite, linked bank accounts, transaction history, autopay and additional commerce/financial products. PhonePe's UPI Circle release documents invitation by QR/UPI ID, secondary-user acceptance, source selection, primary-user review and delinking. [1] [2] | Keep primary payment actions easy to find; make delegated access and its revocation explicit. | Listing claims and documented Circle steps, not an inspected current payment screen. Bank availability and requirements vary. Circle is delegation, not a FacePay merchant flow. |
| **Google Pay India** | Help documents UPI Lite setup and payment selection. The current help page states up to â‚¹1,000 per payment and a â‚¹5,000 balance/load limit. Setup goes through the profile menu, amount entry and UPI PIN; payment selects a contact/business, amount and UPI Lite as source. [3] | Show source, balance type, limits and recovery information before the user commits. | Official help text, not a current app walkthrough. The â‚¹ figures describe UPI, not FacePay FPC. |
| **Paytm** | The current India Play listing describes bank-linked UPI, payments by mobile number, QR scan-and-pay, history/balance checks, UPI Lite, RuPay credit on UPI, merchant/online payments, bills and rewards. [4] | Label each payment source and transaction type rather than using one undifferentiated â€œwalletâ€ concept. | Official store claims. The listingâ€™s broad feature mix is not proof of navigation complexity; no screen-level flow was inspected. Avoid conflating Paytm's app with Paytm Payments Bank. |
| **BHIM** | NPCI's â€œhow it worksâ€ page documents a bank-registered SIM, app passcode, bank account link, UPI PIN, P2P by UPI ID/account/QR, request by UPI ID, personal QR, history and failed/pending dispute escalation. [5] | Expose prerequisites early and give users status-specific recovery routes. | First-party instructional page and Play listing, not a live screen capture. Its website and listing differ on UPI PIN setup methods; confirm eligibility in-product before relying on either path. |
| **Amazon Pay India** | Amazon help documents bank-UPI setup using the bank-registered SIM and bank selection, P2P by UPI ID/contact/bank details/recent recipient, requests and a UPI statement. Amazon distinguishes bank-linked UPI from Amazon Pay wallet balance. [6] | Name the exact source and show resulting balance impact; do not collapse wallet, voucher and bank payment into one label. | Official documented flow, with some details requiring account/eligibility conditions. The reviewed sources did not establish Amazon's current QR flow or receipt screen. |
| **CRED** | The current Play listing and CRED FAQ describe membership eligibility, credit-card verification, UPI and card/bill services, QR scan-and-pay, autopay, card alerts, rewards and spending insights. The current sources state a 750+ credit-score admission rule. [7] [8] | Secondary services, benefits and eligibility should be explained without obscuring the core task. | Store/product claims; no current screens were inspected. Rewards and offers are conditional, not a guaranteed return. A members-only gate is not suitable for FacePay's core payment access. |
| **MobiKwik** | The current listing distinguishes bank UPI, RuPay credit on UPI and Pocket UPI from wallet balance. It describes wallet top-up, QR merchant payments, transfers and additional services including spend tracking. [9] | Explicit source naming is a strong pattern: show whether a demo action spends simulated FPC or another source. | Primarily official store claims; requests, detailed receipts and recovery screens were not established. The product's broader service set does not prove a usability problem. |
| **Jupiter** | The current listing and official site describe UPI, partner-bank savings, external-account tracking, categories/budgets and variable reward offerings. Jupiter identifies Federal Bank as the savings-account host. [10] [11] | Explain who holds an account or balance and what each insight actually covers. Keep analytics scope truthful. | Product/listing claims; reward rates vary by context. A surfaced thumbnail is only 137Ã—296 and cannot support detailed layout claims. |
| **Venmo** | The current evidence note found an official listing and help-center entry points, but its current business-profile article content did not return enough information to confirm the full QR/business journey. [12] [13] | Preserve distinct customer-versus-merchant intent in FacePay's own IA; do not copy an unverified Venmo flow. | US-oriented product. Business QR, onboarding, activity, recovery and screen layout remain unverified in this pass. |
| **PayPal** | Its US QR page documents a personal QR flow: open the app, show the QR, let the other person scan, enter the amount and receive confirmation. Both sides need the app for personal QR. The page distinguishes business QR acceptance. PayPal's Resolution Center documents issue reporting and case-status interactions. [14] [15] | Separate personal receive/share from merchant acceptance; put contextual help beside transaction detail. | Official US product/help copy, not live interface inspection. Protection depends on eligibility and terms; a QR payment is not automatically protected. |
| **Revolut** | The reviewed US product page presents a broad multi-service financial offer, with plan-, product- and market-dependent details. [16] | Use progressive disclosure if FacePay later adds secondary features; keep the first payment task focused. | The source is US-facing. It did not establish a full current onboarding, payment, receipt, recovery or global navigation flow. Claims about complexity would be inference, not observed usability. |
| **Wise** | The US transfer page documents entering transfer details, seeing fees and estimated arrival, adding recipient details, satisfying any required identity checks, choosing a funding method and tracking the transfer. [17] | Keep payment state and next update findable; show relevant amount/source and any conditions before confirmation. | Country, currency, route, method and banking schedule affect availability and timing. An estimate is not a guaranteed arrival time. Exact app screens were not inspected. |
| **Cash App** | The official guide documents sending and requesting by entering an amount, choosing a recipient, adding a note and using Pay/Request. It documents pending acceptance in Activity and select-merchant QR checkout in a separate help page. [18] [19] | Bind recipient, amount and purpose together before confirming; distinguish a pending state from a completed one. | US-oriented sources and eligibility conditions. The guide says sent payments can be instant and uncancelable; do not copy irreversibility as a FacePay design goal. |
| **Samsung Wallet** | Official Samsung material and device guidance describe a compatible Galaxy/device and payment authentication options such as fingerprint or Wallet PIN. [20] | State device/account prerequisites early and preserve an ordinary authentication alternative. | Device, issuer, region and software version affect availability. Setup, activity and recovery steps were only partially established; promotional assets are not screen evidence. |

### Cross-app decision points

The strongest transferable evidence is procedural rather than visual. Cash App documents amount, recipient and note before a send action. Amazon Pay and MobiKwik distinguish payment source or balance type. BHIM documents history and escalation for failed or pending transactions. PayPal distinguishes personal and business QR use. Wise describes fees, estimated arrival and tracking. These are useful process patterns; their payment networks, bank links, seller protections and settlement arrangements do not carry over to FacePay. [5] [6] [9] [14] [17] [18]

Do not rank these apps by visual quality from this evidence set. Most screenshot galleries could not be exposed as usable pixels, and no consistent version/device/market walkthrough was conducted. Several claims above are official listings or product descriptions. They verify that operators advertise a feature, not that the feature appears for every user. The [cross-app synthesis](phase3-04-cross-app-synthesis.md) details those limits and the missing journey coverage.

## Relevant biometric-payment experiences

| Experience | What the source supports | Design lesson and boundary |
|---|---|---|
| **Apple Pay / device biometrics** | Apple documents device authentication, such as Face ID or passcode, in a payment flow, with tokenized card credentials and device controls. [22] | This is device/issuer-backed payment authentication, not FacePay webcam recognition. It is a reference for deliberate confirmation and fallback only. |
| **Mastercard + Payface at St. Marche, Brazil** | Mastercard describes an opt-in face/payment-card enrollment pilot and a checkout step in which a customer confirms the amount before looking at a POS camera. The pilot was announced in 2022. [23] [24] | Preserve amount review, opt-in enrollment and a conventional alternative. Operator-reported performance figures are not independent validation or proof of continuing deployment. |
| **Mastercard + PayEye at Empik, Poland** | Mastercard's 2024 announcement describes a five-store pilot using a dedicated eyePOS terminal with iris and face recognition. [25] | Hardware, position and merchant setup materially shape the journey. The announcement does not establish current availability or FacePay feasibility. |
| **Toss Face Pay, South Korea** | Secondary specialist reporting describes a beta and later commercial launch using face registration and store terminals, with conventional payment alternatives. [26] | Familiar merchant coverage and fallback matter; reported adoption figures are attributed to the operator. This is not a transferable market forecast. |
| **Amazon One** | Amazon announced that the retail and healthcare services would end in 2026; independent reporting covered the retail discontinuation. [27] [28] | A novel modality does not guarantee durable adoption. Avoid a biometric-only path that blocks core access if enrollment or acceptance disappears. |
| **Hand-landmark/palm claims** | Amazon One and Lotte HandPay refer to palm-based deployments with dedicated hardware or specialized sensing; FacePay's current component tracks MediaPipe hand landmarks only. [27] [29] | FacePay must not call its webcam hand tracking â€œpalmprintâ€ or â€œpalm-veinâ€ recognition. A gesture is not a secret factor. |

FacePay's current face scanner computes a face descriptor and detects blink/eye-landmark movement. Its interface calls this â€œliveness confirmed.â€ The reviewed code does not validate presentation-attack detection, sensor provenance, replay resistance or real-person authorization. The current label overstates the implemented heuristic. The palm component tracks hand landmarks and a stable open-palm pose; it does not identify a person by palmprint or palm-vein pattern. [Local source: `src/components/FaceScanner.tsx`, `src/components/PalmVerificationScanner.tsx`; see also the prior [code and security blueprint](FacePay-Complete-Product-Blueprint.md).]

## Visual evidence gallery

The gallery separates an observed screenshot from help illustrations, store-listing assets and promotions. It is a visual reference set, not a comparative screen-quality score. The current research did not capture FacePay at runtime.

### PhonePe: public app-listing visual

![PhonePe app listing visual surfaced in image search](https://files.manuscdn.com/search-media/310519664153279371/Z8PVwsJOi2mYd8PQUCck0Q/EHkq9kcFCzDYgHpuwn2YpU.jpg)

*Evidence label: Google Play listing visual surfaced in image search; returned thumbnail 166Ã—296. Listing source: [PhonePe on Google Play](https://play.google.com/store/apps/details?id=com.phonepe.app). The thumbnail's current in-app context and app version were not independently captured. It is not a live walkthrough or proof of a complete flow.*

### Google Pay: UPI Lite help visual

![Google Pay UPI Lite Autopay help visual](https://files.manuscdn.com/search-media/310519664153279371/Z8PVwsJOi2mYd8PQUCck0Q/atoq2JCswLEqrv95KRV4q5.jpg)

*Evidence label: official help-page visual associated with UPI Lite top-up/Autopay, not a direct screen capture from a live app session. The written flow and current help limits are available at [Google Pay Help](https://support.google.com/pay/india/answer/13327133?hl=en).*

### Square: seller-dashboard sandbox screenshot

![Square Seller Dashboard sandbox screenshot](https://files.manuscdn.com/search-media/310519664153279371/Z8PVwsJOi2mYd8PQUCck0Q/d2U8x829mw9ABf8M8MbmH6.png)

*Evidence label: documentation screenshot of Square's **sandbox seller dashboard**, a direct interface image in official developer documentation. It is seller-side, not a platform-admin console. The documentation describes transaction, receipt, refund and reporting tasks; none implies corresponding FacePay capabilities. [Square Dashboard documentation](https://developer.squareup.com/docs/devtools/seller-dashboard).*

### Jupiter: listing thumbnail with limited legibility

![Jupiter Play Store listing thumbnail](https://files.manuscdn.com/search-media/310519664153279371/Z8PVwsJOi2mYd8PQUCck0Q/3FKBSVbBV4vEdkt3cJtoyM.jpg)

*Evidence label: official Play listing thumbnail surfaced by image search, 137Ã—296. It is too small to support detailed layout or navigation claims. Source: [Jupiter on Google Play](https://play.google.com/store/apps/details?id=money.jupiter).*

### PayPal: official QR-page visual asset

![PayPal QR payments page visual asset](https://files.manuscdn.com/search-media/310519664153279371/Z8PVwsJOi2mYd8PQUCck0Q/cnPraDm8fMm9GP6Xa8wS3C.png)

*Evidence label: image asset surfaced for PayPal's official QR marketing page, not verified as a current app screen. PayPal's page documents the personal and merchant QR propositions in text. Source: [PayPal QR payments](https://www.paypal.com/us/digital-wallet/ways-to-pay/pay-with-qr-code).*

### FacePay conceptual design directions

These two generated images are **proposed, non-functional mockups**, not screenshots of the current app. Both show the same payment-review scenario and the same simulated FPC facts so their visual systems can be compared. Their example recipient and amounts are illustrative data only.

#### Direction 1 â€” Calm trust

![Conceptual FacePay design direction 1: Calm trust](phase3-direction-01-calm-trust.png)

A light-first system with warm-white surfaces, deep navy labels, restrained blue action color and teal status cues. It suits a familiar wallet task, supports dense transaction detail and keeps the demo disclaimer close to the amount. In implementation, the optional face interaction should remain visually secondary to the standard confirmation route.

#### Direction 2 â€” Warm night

![Conceptual FacePay design direction 2: Warm night](phase3-direction-02-warm-night.png)

A dark plum/charcoal system with warm ivory type, coral primary action and mint secondary cues. It has stronger visual character and could distinguish an optional face-demo mode, but should not use camera glow, face framing or â€œverifiedâ€ green states to suggest stronger assurance. Both directions need a browser-responsive evaluation before the palette or components are selected.

## Existing FacePay application audit

This audit is grounded in a read-only review of current route and component source. It is not a screenshot-based visual critique. A live app preview was not open, and no desktop/mobile runtime screenshots were obtained. Source paths below are relative to the repository root.

| Existing surface | Verified implementation | Audit finding and redesign target |
|---|---|---|
| **Landing page** â€” `app/page.tsx` | Dark navy/cyan layout; login/register links; feature cards describe â€œBiometric Face Pay,â€ â€œInstant FPC Walletâ€ and â€œAtomic Ledger.â€ Footer states FPC is demo-only and new accounts start with 1,000 FPC. | The hero copy says â€œBiometric Digital Payments,â€ promises face recognition and â€œinstantâ€ transfer/settlement. It competes with the demo disclaimer and can imply real payment capability. Keep role entry and prototype disclosure, but replace promotional certainty with â€œsimulated FPC demoâ€ language. |
| **Registration** â€” `app/register/page.tsx` | Two-step role selection; customer/merchant fields; email/password signup; customer gesture choice (thumbs-up, closed fist, hold still); merchant business name/category. Customer route continues to face enrollment; merchant routes to merchant dashboard if an auth session exists. | Email verification is mentioned in a message when no session is returned, but no OTP flow is implemented in the reviewed code. Camera/face is framed as a required customer setup step even though the later route offers â€œSkip for now.â€ Consent, retention, deletion and reasons for the requested camera are not separate. Add a real choice, not a claim that verification or consent already exists. |
| **Login** â€” `app/login/page.tsx` | Email/password sign-in; profile lookup; role-based customer, merchant and admin redirect; inline error. | No password-reset or account-recovery link appears in this route. Role-specific register links target `/customer/register` and `/merchant/register`, while unified `/register` also exists. Verify route handling and add independent recovery. |
| **Face enrollment** â€” `app/enroll-face/page.tsx` | Authenticated user/role check; FaceScanner auto-start with three samples; save via `enroll_face`; â€œSkip for nowâ€ link. | It asks users to capture a face so others can recognize the account. The choice is not preceded by separate consent language describing descriptor processing or deletion. The code's lack of consent text should not be papered over by adding a marketing assurance. Preserve skip, clarify the demo behavior and data lifecycle before use. |
| **Customer dashboard** â€” `app/customer/dashboard/page.tsx` | Shows FacePay ID/email and face-enrollment state; three wallet totals; FPC send form; manual recipient FacePay ID and recipient-face lookup; optional air-writing toggle; recent transaction and ledger lists; payment modal. | Main page combines distinct jobs and multiple camera modes. No focused activity detail, receipt, receive flow or support entry was verified. Face lookup is a cross-account 1:N candidate search that exposes IDs/names/similarity to the UI; keep recipient discovery separate from payer authorization and assess enumeration/privacy exposure. |
| **Customer send/approval flow** â€” same dashboard file | `handleTransfer` blocks if face is not enrolled, checks recipient ID and positive integer amount, and requires air-writing plus a finishing gesture. It then asks for open-palm verification and face verification before calling `transfer_fpc`. A 3-attempt failure threshold starts a 5-minute client-local cooldown. | This mixes amount entry, an input gesture, open-hand pose and face matching into one required workflow. The user sees recipient and amount in the modal, but there is no separate transaction-bound review showing purpose, current FPC balance impact and standard authorization alternative. The client-side flags passed to the RPC are not independent proof of those signals. Replace the default path with manual input â†’ review â†’ explicit action; retain modalities only as optional demonstrations. |
| **Face scanner** â€” `src/components/FaceScanner.tsx` | face-api model loads a 128-value descriptor; a blink/eye-aspect-ratio heuristic updates labels â€œBlink once to confirm livenessâ€ and â€œLiveness confirmed.â€ | Rename the UI state to a literal observation such as â€œBlink detectedâ€ and â€œFace centered.â€ The heuristic cannot substantiate liveness or spoof resistance. Require separate technical validation before stronger claims. |
| **Palm verification scanner** â€” `src/components/PalmVerificationScanner.tsx` | MediaPipe hand landmarks; open-hand finger-extension score; eight selected landmark points displayed; stable frames trigger `onVerified`. | It detects a pose and landmarks, not palm identity. â€œPalm verifiedâ€/â€œ8 palm pointsâ€ phrasing overstates the function and may imply biometric recognition. Present as an optional hand-pose demo or remove from payment authorization. |
| **Air-writing scanner** â€” `src/components/AirWritingScanner.tsx` | Tracks index-finger landmarks, traces motion and OCRs digits with Tesseract; calls the finish gesture and passes the detected amount to the payment form. | Experimental input adds camera, motor and OCR error burden to a routine amount field. Keep ordinary numeric entry primary. If retained, show recognized amount for explicit correction before payment review. |
| **Merchant dashboard** â€” `app/merchant/dashboard/page.tsx` | Shows business/profile IDs, â€œActive Merchant,â€ FPC balance, total received, transaction count, business category, and recent records. Queries up to 20 transactions; table has ID/amount/status/time. | No collection request, receive QR, request expiry, status polling, receipt detail, refund or reconciliation action was verified. â€œLive wallet balance,â€ â€œLive records from Supabase,â€ and â€œActive Merchantâ€ wording can overstate real-world funds/status. Label simulated demo data. Build merchant collection only after its request/status contract is defined. |
| **Admin dashboard** â€” `app/admin/dashboard/page.tsx` | Client-side role check; fetches profiles and transactions; counts users/customers/merchants/transactions; client-side user search and role filter; transaction table. | It presents â€œReal platform transactions,â€ though amounts are FPC. Source queries broad profile and transaction sets. No audit-log, risk queue, suspension, refund or approval controls were verified. Keep a read-oriented, least-data operations view and replace â€œrealâ€ with â€œdemo.â€ Admin route existence does not verify server-side authorization. |

**Direct runtime status:** no current FacePay desktop or mobile screenshot was captured. The audit above is source-based. A local runtime was not started because this research was required to avoid modifying project structure or configuration, and a safe, already-running preview was unavailable. Therefore layout, responsive behavior, visual defects, browser accessibility and actual operation at desktop/mobile widths remain unverified.

## Feature inventory and prioritized roadmap

Priorities describe product order, not implementation authorization. P0 means establish truthful boundaries and safe state semantics before expanding features. Any work that changes database authorization or payment code needs a separate implementation task and review.

| Priority | Feature or issue | Decision | Value and dependency |
|---|---|---|---|
| **P0 â€” Truthful product boundary** | Put â€œSimulated FPC â€” no cash valueâ€ on welcome, balances, payment review, result, receipt and merchant view. Replace real-settlement/instant-biometric copy. | **Modify** existing text; **remove** unsupported capability claims. | Prevent users reading FPC as bank money or merchant settlement. State exact data source and status semantics before polishing screens. |
| **P0 â€” Optional face demo and accessible standard path** | Separate consent from registration; describe descriptor and processing/retention accurately; allow skip, revoke/delete, and standard access/payment route. | **Modify** `/register`, `/enroll-face`, `FaceScanner`; **build** data-control and recovery screens only after requirements are decided. | Current flow pressures customers toward enrollment and couples approval to face. Consent and data deletion require a product/privacy decision. |
| **P0 â€” Authorization and role boundary** | Review role self-update/RLS, client-trusted `face_match_confidence`/`gesture_verified`, payment intent ownership, idempotency scope and server-side role gate. | **Retain** the ledger concept; **modify** backend authorization in a separately approved engineering task. | Prior blueprint identifies high-risk authorization questions; see the [code and security audit](FacePay-Complete-Product-Blueprint.md). Do not present front-end scanner results as authorization controls. |
| **P1 â€” Simple customer payment path** | Recipient or merchant selection â†’ editable amount/note â†’ review party, amount, balance-after and demo source â†’ standard confirm or optional face interaction â†’ accurate outcome. | **Build** focused pay hub/review/result; **modify** dashboard. | Uses documented recipient-and-amount patterns without inheriting any competitor rails. An intent/status contract is needed. |
| **P1 â€” Activity, transaction details, safe retry** | Search/filter history, stable receipt/reference, completed/pending/failed/cancelled states, status lookup and context-specific help. | **Build** activity/detail/support; **modify** recent list. | Current tables show recent records but no verified detail or safe retry screen. Map UI states to actual DB semantics first. |
| **P1 â€” Account recovery and settings** | Independent password recovery, session/security controls if supported, accessibility preferences, face opt-out/delete and support route. | **Build** after auth/session and data-retention requirements are confirmed. | Current login offers no visible recovery. A face interaction must never be the only way back into an account. |
| **P2 â€” Merchant collection and records** | Create amount-bound demo request, display receive QR/code if supported, expiry/cancel, server-confirmed pending/paid/failed state, transaction search and reconciliation view. | **Build** distinct merchant tasks; **modify** merchant dashboard. | Current merchant view has totals/table only. Do not add real settlement, chargeback, refund or export promises without a defined demo ledger lifecycle. |
| **P2 â€” Admin operations** | Read-only queue/search, timestamps, transaction trace and narrowly scoped audit view; add privileged actions only with owner, permissions and audit requirement. | **Modify** current dashboard; **defer** suspensions, refunds and risk decisions until authorized. | Current dashboard is a summary plus user/transaction tables, not a complete operations console. Minimize exposed customer data. |
| **P3 â€” Optional analytics** | FPC-only period/category summary with low-volume/empty state and explicit ledger scope. | **Build** after metadata and category semantics are agreed. | Can help explain prototype use; must not imply linked bank history or a real financial-health score. |
| **P3 â€” Novel input/rewards** | Air-writing, additional gesture modes and demo rewards. | **Defer** pending user testing; **retain** as opt-in experiments only. | These are not prerequisites to reliable payment intent, receipts or access recovery. No measured benefit was established. |
| **Out of scope** | Real UPI, bank accounts, card acquiring, settlement, cash-out, real-money wallet, biometric identity proof, palmprint/vein, certified liveness/PAD, or guaranteed dispute outcomes. | **Remove** from the prototype proposition; revisit only in a separate legal, partner, security and operations program. | This research does not establish integrations, licensing, authorization or operational support for any of these. FPC remains fictional and simulated. |

### Retain / modify / build / defer / remove summary

- **Retain:** existing role separation, core routes, ledger/session/transaction concepts, the manual FacePay ID path, visible FPC denomination, recent transaction records and non-biometric amount-entry capability. Retention does not certify current security or completeness.
- **Modify:** landing claims, registration and face-enrollment framing, scanner wording, payment order, amount entry, customer dashboard density, merchant FPC labels and admin transaction labels.
- **Build:** focused payment review and result, transaction detail/history/help, account recovery/settings, merchant collection/status/reconciliation, and an admin view grounded in actual operator tasks.
- **Defer:** broader financial products, rewards, advanced analytics, more biometric modalities, new QR capabilities, and high-impact admin actions until scope and evidence exist.
- **Remove:** â€œliveness confirmed,â€ â€œpalm verifiedâ€ as biometric identity, unqualified â€œinstant settlement,â€ â€œreal platform transactionsâ€ for FPC, and any implication that FacePay is connected to UPI/banks or can resolve regulated payment disputes.

## Role-specific information architecture

### Customer

**Mobile primary navigation:** Home, Pay, Activity, Profile. Keep Receive as a visible action on Home and within Pay. **Desktop:** persistent navigation with a centered content region and source/balance summary. Camera flows are optional and never gate access.

- **Home:** simulated FPC balance and last-updated time; Pay and Receive; recent transactions; pending/error notices.
- **Pay:** Person and Merchant QR as separate entry points; conventional/manual entry first; current supported method and demo-source label.
- **Review:** recipient/merchant, FacePay ID, amount in FPC, purpose/note, balance after, source, and a plain no-cash-value notice. Confirm and Cancel are distinct. Face interaction is a separately chosen optional route.
- **Activity:** searchable/filterable list; status and type visible without color alone.
- **Transaction detail:** receipt/reference, counterpart, amount, timestamp, status explanation and support.
- **Profile:** account data, password/access recovery, face consent/enrollment/delete, gesture preference, accessibility and help.

### Merchant

**Navigation:** Overview, Collect, Transactions, Business. On mobile, Collect and current request status should be easy to reach; desktop can show date filters and totals. Never place customer biometrics on the merchant device.

- **Overview:** dated FPC demo totals, count, pending requests and latest activity.
- **Collect:** create amount or open-value demo request, optional description/reference, expiry and presentable QR/code only if supported by the demo protocol.
- **Request status:** waiting, completed, failed, expired or cancelled from server-confirmed records; manual refresh/status lookup with timestamp.
- **Transactions:** filters, details and reconciliation context; no implied payout/settlement.
- **Business:** profile/category, contact and demo account state.

### Admin

**Navigation:** Operations, Transactions, Customers, Merchants, Audit. A review queue exists only if an actual review workflow and owner are defined. Admin is separate from merchant and customer shells.

- **Operations:** account/transaction counts with â€œdemo dataâ€ label and last refreshed time; no invented risk score.
- **Transactions:** search and trace underlying transaction/ledger records; prioritize read-only investigation.
- **Customers/Merchants:** minimum identity and role data needed for a specified admin job.
- **Audit:** actor/action/time/outcome when event records exist. Do not expose raw face embeddings or camera media in ordinary administration.
- **Privileged actions:** hide until access policy, review owner, dual approval and audit requirements are explicitly agreed.

## Screen-by-screen redesign concepts

| Screen / journey | Proposed content and interaction | Design/evidence decision |
|---|---|---|
| **Welcome / landing** | Explain the prototype, simulated FPC, no cash value, roles and available flows. Offer customer/merchant entry and login. | Replace â€œBiometric Digital Paymentsâ€ and instant-settlement framing. Keep clear role entry, not biometric-first marketing. |
| **Choose role** | Two cards describing customer and merchant tasks; note the difference between paying and collecting. | Keep the existing customer/merchant choice, but remove promises of face as a required setup step or â€œaccepting paymentsâ€ as a real rail. |
| **Register** | Persistent field labels, step progress, validation, role-appropriate details and an optional face-demo invitation separated from account creation. | Keep email/password only as actually implemented until another verification mechanism exists. Do not label email notice as OTP. |
| **Face consent/enrollment** | Explain face descriptor demo, purpose, capture, storage location and retention/deletion only after verified; actions â€œEnrollâ€ and â€œSkip.â€ Show camera permission and retry errors. | Modify current `/enroll-face`. Do not use â€œlive,â€ â€œspoof-proofâ€ or â€œliveness confirmed.â€ If data lifecycle cannot be clearly stated, defer enrollment. |
| **Login / recovery** | Email/password, password reveal, field-specific error and a real independent recovery path. Role redirect follows authenticated profile. | Login exists; recovery is not visible in reviewed route. Keep face out of account recovery. |
| **Customer Home** | Simulated FPC balance; Pay, Receive, latest transactions, status banners. | Redesign current dashboard from a camera-rich task page into an orientation/home page. Keep FPC label visible at balance. |
| **Choose recipient** | Search by permitted FacePay ID/name; show a confirmed selection card and an explicit change action. | Manual identifier route already exists. Keep face-based recipient lookup separate and optional; hide confidence percentages from customer-facing payment authorization. |
| **Enter amount** | Standard numeric input, FPC unit, purpose/note and optional recipient summary. Show recognized air-written amount only as editable draft if experimental input remains. | Make camera input secondary. No amount should be sent directly from OCR or gesture recognition without human review. |
| **Scan merchant QR / receive QR** | Clearly distinguish â€œScan to payâ€ from â€œShow my receive code.â€ After scan, show merchant identity and amount/purpose before confirmation. | Proposed only. No merchant QR flow was verified in current FacePay source. Keep QR payload/merchant lookup as an open requirement. |
| **Payment review** | Counterparty, amount, purpose, post-payment FPC balance, payment source and demo disclaimer, with separate Confirm and Cancel. Optional face interaction is clearly labeled. | Build as the transaction-intent boundary. The two conceptual directions depict this screen. |
| **Optional face interaction** | User explicitly opens camera, sees plain-language prompt and sensor state, can stop or switch to standard confirmation. Label â€œface interaction detectedâ€ or â€œblink detected.â€ | Modify/reuse scanner if research testing justifies it. The scanner signal must not be treated as proof of liveness or secure authorization. |
| **Result / receipt** | Clear completed, pending, failed, cancelled or unknown state; amount, counterparty, ID, time, stable reference and next action. A timeout triggers status lookup, not a blind second send. | Build; current source only shows green success text and recent list. Align labels to actual database/RPC meanings first. |
| **Activity / transaction detail** | Filter by date/type/status; select a transaction for detail, ledger/source context and help. | Build; current records appear in a table/list but no focused detail or support journey was verified. |
| **Merchant Overview / Collect** | Dated demo metrics, create request, display QR/code, request countdown and server-backed status. | Build only after defining the demo request lifecycle. Do not imply payout, settlement, real funds or reversibility. |
| **Merchant Transactions** | Searchable transaction records with exact status/time and reconciliation fields appropriate to the demo. | Extend existing list; remove â€œliveâ€/real-money implication. Refund controls are deferred unless an audited demo refund flow is specified. |
| **Admin Overview / investigation** | Role-scoped summaries, search, transaction trace and audit trail with visible demo status. | Keep existing admin route but scope data, test server-side access and define jobs. Don't equate merchant seller tools with platform administration. |
| **Settings / privacy / help** | Password recovery, data notice, optional face status/revoke/delete, contact/help entry and accessibility preferences. | Build after authentication and retention decisions; never promise a deletion or recovery operation that has not been implemented. |

## Two visual directions and selection criteria

The provided images are concept art for the payment-review screen, not functional UI or a rendering of current FacePay. They use identical transaction facts and action labels to isolate visual differences.

| Attribute | Direction 1: Calm trust | Direction 2: Warm night |
|---|---|---|
| Palette | Warm-white surfaces, deep navy text, cobalt primary action, teal status. | Deep plum/charcoal surface, warm ivory text, coral primary action, mint secondary cues. |
| Tone | Familiar, restrained and legible for everyday wallet tasks. | Expressive, memorable and suitable for optional demo mode without camera theatrics. |
| Strong use | Payment review, activity and receipts with substantial explanatory content. | Optional face-interaction screens or a user-selected dark theme, provided status semantics stay clear. |
| Risks to test | Can look generic; ensure error and pending states remain prominent. | Coral/mint and glow could imply success/assurance too strongly; test contrast and color-independent states. |
| Recommendation | **Default candidate** for core wallet and payment tasks. | Keep as alternative theme study or limited optional-demo accent, not a separate payment logic. |

Evaluate both with customer comprehension and accessibility tasks: can someone identify the receiver, amount, source and status; find the standard path; distinguish simulated FPC from real value; and stop or recover without a camera? Also inspect keyboard/touch targets, screen-reader labels, text scaling, reduced motion, contrast and narrow-screen overflow. No preference is established by this desk review.

## Research gaps and decisions needed

### Competitor evidence gaps

1. No consistent direct walkthrough was completed for all 14 apps. Most products were reviewed through official documentation/store copy, not authenticated current screens.
2. PhonePe, Paytm, BHIM, Amazon Pay, CRED, MobiKwik, Jupiter, Venmo, Revolut, Wise, Cash App and Samsung Wallet need dated, region/device/account-specific screen captures for onboarding, payment review, result, receipt, recovery and settings.
3. Venmo's current business-profile/QR sequence remains unverified. Samsung Wallet setup and account recovery need an eligible Galaxy device and issuer. BHIM's UPI PIN setup discrepancy needs current in-app confirmation.
4. Merchant workflows and analytics are thin for most consumer-first comparators. Square is the best available seller-dashboard screenshot here, but it is sandbox seller evidence and not a FacePay admin precedent.
5. No usability benchmark or direct test established task success, error rate, readability, navigation complexity or performance for competitor apps.

### FacePay product decisions

- Is FacePay an internal/demo tool or intended for real consumer use? The current scope and every FPC label depend on this answer.
- Should face enrollment remain a demo-only optional interaction, be removed from default flows, or be limited to a research sandbox? Who owns the consent, retention and deletion specification?
- Should payment use a manual confirmation path, or should face be an optional secondary cue? What does the server actually verify for each FPC transfer?
- What does each existing transaction status mean? Does the system support a stable status lookup after network timeout, and which record is authoritative for a receipt?
- Which merchant actions are real within the simulated ledger: create request, receive code, expire, cancel, refund, reconciliation? What is explicitly not supported?
- What admin tasks are needed, who may perform them, and what is logged? Which profile fields can operators see?
- Does the business need a mobile app, a responsive website, or both? Which widths/devices and accessibility needs should be prioritized?
- Is there a legitimate receive identifier/QR format? No QR/merchant collection implementation was established in the reviewed dashboard source.

## Source references

### Payment apps

[1]: https://play.google.com/store/apps/details?id=com.phonepe.app "PhonePe on Google Play"
[2]: https://www.phonepe.com/press/phonepe-goes-live-with-upi-circle/ "PhonePe goes live with UPI Circle"
[3]: https://support.google.com/pay/india/answer/13327133?hl=en "Google Pay India Help: UPI Lite"
[4]: https://play.google.com/store/apps/details?id=net.one97.paytm "Paytm on Google Play"
[5]: https://www.bhimupi.org.in/what-we-do.html "BHIM official how-it-works page"
[6]: https://www.amazon.in/gp/help/customer/display.html?nodeId=G3TZ8MZJJ7RAV7C3 "Amazon Pay UPI frequently asked questions"
[7]: https://play.google.com/store/apps/details?id=com.dreamplug.androidapp "CRED on Google Play"
[8]: https://cred.club/ "CRED official site and membership FAQ"
[9]: https://play.google.com/store/apps/details?id=com.mobikwik_new&hl=en_IN&gl=IN "MobiKwik on Google Play"
[10]: https://play.google.com/store/apps/details?id=money.jupiter "Jupiter on Google Play"
[11]: https://jupiter.money/ "Jupiter official homepage"
[12]: https://help.venmo.com/hc/en-us/articles/235225088-Business-Profiles-on-Venmo "Venmo business profiles help page"
[13]: https://apps.apple.com/us/app/venmo/id351727428 "Venmo on the US App Store"
[14]: https://www.paypal.com/us/digital-wallet/ways-to-pay/pay-with-qr-code "PayPal US personal and business QR payments"
[15]: https://www.paypal.com/us/cshelp/article/what-is-the-resolution-center-help246 "PayPal Resolution Center"
[16]: https://www.revolut.com/en-US/ "Revolut US product page"
[17]: https://wise.com/us/money-transfer-app "Wise US transfer app and tracking"
[18]: https://cash.app/learn/getting-started/how-to-send-and-receive-money "Cash App send and receive guide"
[19]: https://cash.app/help/us/en-us/90129-make-in-person-payments-with-cash-app-pay "Cash App Pay in-person payments"
[20]: https://www.samsung.com/us/support/answer/ANS10001346/ "Samsung Wallet US support and FAQs"

### Biometric payment experiences and merchant reference

[22]: https://support.apple.com/en-us/101554 "Apple Pay security and privacy overview"
[23]: https://www.mastercard.com/us/en/news-and-trends/stories/2022/brazil-biometric-verification.html "Mastercard report on Brazil Payface pilot"
[24]: https://www.mastercard.com/businessoutcomes/files/01_protect_build_trust/MCS-MABCOPayFaceStMarcheExternalCaseStudyGLOBALMay23.pdf "Mastercard Payface and St. Marche case study"
[25]: https://www.mastercard.com/news/europe/en/newsroom/press-releases/en/2024/pay-with-your-glance/ "Mastercard, Empik and PayEye pilot announcement"
[26]: https://www.biometricupdate.com/202612/toss-face-pays-65-repeat-usage-signals-growing-adoption-of-biometric-payments "Biometric Update report on Toss Face Pay; operator figures attributed"
[27]: https://one.amazon.com/ "Amazon One service-end notice"
[28]: https://www.paymentsdive.com/news/amazon-to-halt-palm-payments/810723/ "Payments Dive report on Amazon One discontinuation"
[29]: https://www.aboutamazon.com/news/innovation-at-amazon/introducing-amazon-one-a-new-innovation-to-make-everyday-activities-effortless "Amazon One launch article and reader image"
