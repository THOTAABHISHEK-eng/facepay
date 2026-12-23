# FACEPAY: COMPLETE PRODUCT INTELLIGENCE, COMPETITOR ANALYSIS, UI/UX TRANSFORMATION & FEATURE INNOVATION BLUEPRINT

**Research status:** Consolidated research and design blueprint; no application, database, configuration, dependency, deployment or replacement application changes were made.

**Repository inspected:** `C:\Users\ABHI\Desktop\projects\Complete_Projects\facepay`

**Research date:** 20 December 2026

**Evidence convention**

- **Verified / implemented:** observed in repository source or SQL. This does not mean runtime-tested.
- **Tested:** only used when an execution or test result exists. Runtime screens and deployed database behavior were not tested in this research pass.
- **Partial / unverified:** a route, component or concept exists, but the complete behavior, security boundary or runtime outcome is not established.
- **Research finding:** supported by the linked external product documentation or design-system source.
- **Assessment:** reasoned interpretation of observed evidence.
- **Recommendation:** proposed future direction.
- **Unresolved:** evidence was unavailable, conflicting or not suitable for a confident claim.

---

## 1. Executive summary

FacePay is a closed, simulated FPC wallet prototype with a credible technical foundation and an unusually strong concept: identity-aware payments can be demonstrated through face interaction, hand pose and air-writing. The product should not be positioned as a real bank, live UPI application, certified biometric payment rail or secure biometric authorization system. FPC has no cash value, cannot be withdrawn and must remain explicitly labelled as simulated.

The current product is not failing because it lacks more cards, more neon or more biometric animation. Its central problem is product hierarchy. The customer experience combines balance, recipient discovery, payment, face matching, air-writing, palm verification, face verification, transactions and ledger records into a dense dark dashboard. Merchant and admin surfaces use the same broad card-and-tab grammar even though their jobs are different. The result is a prototype that communicates implementation effort but not calm professional confidence. The user’s criticism that the UI feels like something built by a generic, outdated AI dashboard template is directionally correct: the visual language overuses dark navy surfaces, borders, large cards and technical labels while under-investing in hierarchy, progressive disclosure, status clarity and role-specific workflows.

The recommended reset is **FacePay Clear Signal**: a warm-white, navy-led, blue-action product with a restrained indigo-to-teal accent reserved for biometric interaction and high-salience states. It should feel like a serious wallet first and a biometric experiment second. The home screen must answer three questions immediately: “What is my simulated balance?”, “What can I do now?”, and “What happened recently?” Face, hand and air-writing should be optional, clearly explained interaction modes that appear at the point of intent—not mandatory gates that make the product feel less reliable.

The implementation order is equally important. Before polishing biometric visuals, correct role authorization, server-side payment intent binding, scoped idempotency, status recovery, consent and deletion semantics. The current source sends client-derived face confidence and gesture flags into the transfer path; the browser cannot be trusted to authorize a payment. The current `FaceScanner` displays “Liveness confirmed” after a blink-like heuristic; that wording is not supported by the implementation and must be replaced with precise language such as “Blink detected” or “Face interaction signal received.”

### Final strategic decisions

1. Preserve the current Next.js App Router, React, TypeScript, Tailwind, Supabase Auth/Postgres, face-api, MediaPipe and Tesseract foundation.
2. Preserve existing authentication, wallet, ledger, transaction history and role routes wherever possible.
3. Reframe FacePay as a **simulated, closed-loop wallet prototype with optional multimodal interaction**.
4. Make the conventional non-camera payment path the primary reliable path.
5. Make visual quality come from hierarchy, typography, spacing, status design and motion restraint—not decorative glow.
6. Use separate information architecture for customer, merchant and admin.
7. Treat biometric results as untrusted signals until a server-controlled challenge, policy and testing programme exists.
8. Do not claim liveness, anti-spoofing, palm identity, tokenization, issuer approval, PCI compliance, fairness or secure financial authorization without evidence.
9. Build the report’s recommended features incrementally as additive, backward-compatible work.
10. Do not deploy or attach real money, bank, UPI, Aadhaar, card acquiring or external settlement functionality under the current product boundary.

---

## 2. Existing product audit

### 2.1 Verified technical baseline

The repository contains a Next.js App Router application using React 18, TypeScript, Tailwind CSS 4, Supabase Auth/PostgreSQL, `@vladmandic/face-api`, MediaPipe Tasks Vision and Tesseract.js. Verified route files include:

- `/`
- `/register`
- `/login`
- `/enroll-face`
- `/customer/dashboard`
- `/merchant/dashboard`
- `/admin/dashboard`

Reusable biometric or camera-related components include `FaceScanner`, `HandGestureScanner`, `PalmVerificationScanner` and `AirWritingScanner`. SQL defines profiles, wallets, payment sessions, transactions, ledger entries and face enrollments. RLS is enabled on major tables; direct transaction and ledger inserts are denied; the transfer RPC locks wallet rows and writes paired debit/credit ledger entries.

These are **source findings**, not a claim that runtime behavior, deployed Supabase behavior or end-to-end workflows pass. No runtime application audit, browser camera test or automated test execution was performed during this assignment.

### 2.2 Status matrix

| Area | Evidence status | What exists | What cannot be claimed |
|---|---|---|---|
| Registration | Verified / implemented in source | Email/password sign-up, role metadata, customer face-enrollment routing when session exists | Successful OTP/session behavior was not runtime-tested |
| Login | Route exists | Login surface is present | Session refresh, SSR cookies and recovery behavior remain unverified |
| Customer wallet | Verified / implemented in source | Profile, wallet, transactions and ledger reads | Data freshness and deployed policies were not tested |
| Customer transfer | Partial / risk | FacePay ID validation, positive integer amount, face match, air-writing, palm and face flows, RPC call | Browser-derived signals are not trustworthy authorization; status recovery is incomplete/unverified |
| Face interaction | Verified / implemented in source | 128-dimensional descriptor, face landmarks and blink-like heuristic | It is not certified liveness, presentation-attack detection or secure identity proofing |
| 1:N face matching | Verified / implemented in source | Candidate names, FacePay IDs and similarity percentages can be returned | Enumeration, privacy exposure, rate limits and production suitability are unresolved |
| Merchant dashboard | Verified / implemented in source | Requests, activity and business profile tabs; balance and received totals | Merchant QR, settlement, export and robust server status lifecycle are not established |
| Admin dashboard | Verified / implemented in source | Read-only accounts, transactions, payment intents, requests and audit tabs | It is not a complete enterprise operations system; data breadth and runtime authorization need testing |
| Ledger transfer | Verified / implemented in SQL | Wallet row locking and paired ledger writes | Client input boundary, authorization, idempotency ordering and status model need correction/testing |
| RLS | Verified / implemented in SQL | Major tables have RLS; direct transaction/ledger inserts denied | Profile self-update field allowlist and every function security boundary need review |
| FPC boundary | Verified product constraint | Simulated, non-redeemable demo points | It must not be described as bank money, live UPI or cash-equivalent value |

### 2.3 Current screen inventory

| Screen | Current role/job | Strengths | Problems and redesign priority |
|---|---|---|---|
| Landing | Explain FacePay and route users | Concept is explainable; can establish simulated-FPC boundary | Needs a precise “what it is / what it is not” promise, not technology-first marketing. **P0/P1 visual reset.** |
| Register | Create customer or merchant account | Role-specific path and customer face-enrollment routing exist | Biometric consent is not a distinct, clear opt-in. Separate account verification from payment authentication. **P0 security, P1 UX.** |
| Login | Authenticate account | Existing route preserves conventional access | Need recovery, loading, invalid credentials, session expiry and camera-independent language. **P0/P1.** |
| Enroll face | Capture face demonstration | Camera/model/no-face paths exist in scanner architecture | Must explain modality, processing, retention, deletion, fallback and limitations before capture. Replace “liveness” language. **P0 privacy, P1 UX.** |
| Customer dashboard | Balance, send, find recipient, biometrics, history, ledger | Existing data and feature concepts are substantial | Too much in one surface; mandatory biometric sequence creates friction; technical and financial actions are visually mixed. **P0 information architecture, P1 visual.** |
| Customer payment review/result | Concept exists in Phase 4 direction; current implementation is distributed inside dashboard | Existing balance/ledger foundation supports a dedicated review | Needs explicit recipient, amount, source, simulated label, confirmation, stable status and receipt. **P0/P1.** |
| Merchant dashboard | Requests, activity, profile | Role is separated; current source includes explicit simulation copy | Same card/tab language as customer; no operational overview, status timeline, QR/request presentation or search/filter hierarchy. **P1.** |
| Admin dashboard | Read-only operational overview | Least-data intent, tabs, audit view and status pills are good foundations | Dense tables need filter/search/detail drawer, freshness, anomaly triage and responsive table behavior. **P1/P2.** |
| Account/settings | Implied by profile components and requirements | Existing role/profile concepts can be retained | A complete security center, sessions, consent version, biometric revoke/delete and recovery surface is not established. **P0/P1.** |

### 2.4 Current UI diagnosis

The current interface’s primary visual problems are structural rather than merely cosmetic:

- **Everything is a card.** Balance, warnings, actions, data, and technical feedback have similar visual weight.
- **The customer dashboard is an implementation console.** It exposes multiple verification mechanisms at once instead of guiding a user through one intent.
- **Dark navy is doing too much work.** It is used for canvas, surfaces, borders and hierarchy, reducing contrast between primary and secondary content.
- **Biometric technology is over-signalled.** Camera components dominate the perceived product even though the reliable wallet job is payment review and activity.
- **Tabs are used as a substitute for information architecture.** Merchant and admin sections need task-oriented navigation and detail states, not just horizontal tab strips.
- **Technical status and user status are mixed.** “Ledger,” confidence percentages and scanner language are not the same as “payment completed,” “needs review” or “try another method.”
- **The system is not sufficiently distinctive.** A modern product identity needs a recognisable treatment for identity, simulated value and status—not generic gradients or glow.

### 2.5 What should be retained

Retain the working architecture, route structure and domain concepts. Retain explicit simulated-FPC copy, role separation, transaction history, ledger visibility where appropriate, merchant requests, read-only admin intent and optional camera components. The right move is not an unnecessary rewrite. The right move is to place those capabilities behind a much clearer product system and correct the trust boundaries before expanding them.

---

## 3. Competitor intelligence

The following findings use official help pages, product pages, developer documentation, design-system documentation and selected credible industry/security sources. Authenticated app layouts and exact current pixel-level navigation were not universally available; where no live observation existed, the report explicitly says so.

### 3.1 Indian payment platforms

| Product | Evidence-backed positioning and patterns | FacePay lesson |
|---|---|---|
| **PhonePe** | Positions itself as an all-in-one payments and financial-services app. Official product material documents UPI Lite, RuPay credit on UPI, split expenses, UPI Circle, bills, travel, international UPI and merchant tooling. Scale language on its site is a company marketing claim, not independently validated here. | Keep the first layer intent-led. Do not copy category breadth; FacePay should make “send, receive, activity” exceptionally clear before adding more modules. |
| **Google Pay India** | Official help documents bank account/Indian phone prerequisites, contact/VPA/bank/IFSC/QR recipient paths, quick home actions and UPI PIN authorization on sending rather than receiving. | Explain prerequisites progressively, distinguish receiving from sending, and put review immediately before authorization. |
| **Paytm** | Positions UPI alongside bills, recharges, tickets, insurance, cards and investments. Official support documents OTP, KYC, app lock, screenshot protection and fraud-safety language. | Security guidance should appear contextually near risky actions. FacePay should avoid an overloaded super-app home. |
| **BHIM UPI** | Presents a simpler NPCI payment app with mobile/UPI-ID transfers, QR merchant payments, bill pay, UPI AutoPay and family features. Its terms document pay/collect review and layered authentication. | A smaller, legible core product can feel more trustworthy than a crowded feature catalogue. |
| **CRED** | CRED Pay documents swipe-left QR scanning, payments, rewards, alias UPI IDs and a failed-payment credit-back promise. CRED Money documents consent-based account aggregation, linked accounts and transaction tracking. | Optional rewards and memorable interaction can differentiate, but the trust loop must work without incentives. |
| **Amazon Pay India** | Official help documents dashboard entry, SIM/mobile verification, bank selection, UPI PIN setup, send/request and transaction tracking. The bank-registered mobile number is central to onboarding. | Make eligibility and ownership dependencies visible. Do not hide why a step is required. |
| **Samsung Wallet India** | Official documentation covers VPA creation, bank linking, debit-card-based UPI PIN setup, send/request, QR scan-and-pay, online checkout and bill pay. | Distinct entry points can remain compact if labels are concrete: Scan, Send, Request, Activity. |

**Common Indian pattern:** person-to-person transfer, merchant QR, collect/request, bills and recharges converge across products. Onboarding usually depends on a phone/SIM/bank relationship. The strongest reusable pattern for FacePay is not feature volume; it is a short chain of eligibility → recipient → amount → review → authentication → durable result.

**Common Indian weakness and opportunity:** many products combine broad utility, promotions, rewards and financial categories. FacePay can win its small prototype category by making simulated value, recipient identity, status and recovery unusually transparent.

### 3.2 International wallets

| Product | Evidence-backed positioning and patterns | FacePay lesson |
|---|---|---|
| **Apple Pay / Wallet** | Apple documents card-first setup with device, issuer, Apple Account and biometric/passcode prerequisites. Wallet shows recent transactions and issue-reporting paths; Apple notes the issuer is the most accurate record. | Use a clear setup dependency model and distinguish FacePay’s own record from a real external issuer record. |
| **Venmo** | Official help documents person-to-person payments, editable funding method before send, Pending status in the transaction feed, payment-level privacy controls and in-app support/chat patterns. | Put editable funding/source and privacy choices before confirmation; make pending durable and explain next action. |
| **Cash App** | Official business account guidance starts business mode from a personal profile, adds a business badge and business `$cashtag`, and recommends keeping business and personal payments separate. | Role cues should persist. Customer and merchant histories should not be visually or conceptually mixed. |
| **PayPal** | Documents Personal versus Business account selection, review-before-send requests/invoices and a mature status vocabulary: Pending, Held, Refunded, Returned, Denied, Unclaimed and Completed. | FacePay needs a deliberate state contract, not one generic “processing” label. |
| **Revolut** | Official help documents identity-heavy onboarding and a pending card payment detail showing an estimated reversal date under Home → transactions → payment → Status. | Detail views should explain ownership, timing and what happens next. |
| **Wise** | Documents Home → Send onboarding, fee and delivery estimates before confirmation, staged transfer tracking, PDF transfer receipts and a detailed accessibility statement. | Make review informative, make status inspectable and offer a durable receipt even in a simulated wallet. |

**International pattern:** mature wallets treat payment review, status and receipt as first-class surfaces. They reduce anxiety by showing the counterpart, source, timing, status owner and support path. FacePay should borrow that operational clarity while keeping its simulated boundary visible.

### 3.3 Biometric and authentication systems

| Product/system | What the evidence supports | What it does not prove | FacePay implication |
|---|---|---|---|
| **Amazon One** | Amazon documents palm plus underlying-vein recognition, optional pre-enrollment or in-store enrollment and palm-hover checkout. Cloud safeguards and tamper-detection language are vendor claims. | It does not establish FacePay-level feasibility or independent performance. | Dedicated sensors and vendor controls are not equivalent to a webcam. Do not imitate the security claim. |
| **Payface / Mastercard case** | Case study documents consent, card storage, selfie enrollment, encrypted facial-file storage on PayFace servers, amount confirmation before POS camera check, facial matching and Mastercard network tokenization. | A bounded pilot is not universal proof of accuracy, adoption or fairness. | Separate consent, amount confirmation and identity signal; never imply tokenization unless actually integrated. |
| **PayEye** | Industry reporting describes an eyePOS terminal combining iris and facial biometrics in a Mastercard/Empik Poland pilot. | Official technical, liveness, storage and fallback details were not established. | Treat as an example of dedicated hardware, not a directly reproducible web-camera pattern. |
| **KEYO** | Official material documents palm-print plus palm-vein recognition using IR/RGB, encrypted Palm ID enrollment, palm-wave identification, payments and 1:N ID Vault. | Numeric FAR/FRR test population, protocol and independent certification were not established. | Hand landmarks in FacePay are not palm identity or palm-vein recognition. |
| **Wink** | Industry reporting describes face, palm and voice modalities, device intelligence and a token vault in a Clover integration. | Consumer enrollment, failure UX and independent performance were not established. | Do not infer production readiness from partner announcements. |
| **Mastercard Biometric Checkout Program** | Official programme describes face or palm enrollment, POS matching, tokenized payment credentials, issuer approval, accreditation, biometric-performance testing, privacy by design and PCI-DSS requirements. | Those controls are not present in the current FacePay repository. | Any real-money biometric direction would be a major architectural, compliance and partner programme—not a UI enhancement. |
| **Apple/Android device biometrics and FIDO passkeys** | Official platform patterns show explicit success/failure/availability states and fallback to device passcode/password. Passkeys keep biometric processing on-device and use public-key credentials. | A webcam app receiving frames and running face-api is not a passkey. | Prefer WebAuthn/passkeys or native device biometric APIs for real account authentication; keep webcam interaction as optional demo input. |
| **NIST guidance** | NIST discusses presentation attacks and passive software PAD on conventional 2D imagery; SP 800-63B frames biometrics within authentication assurance. | NIST guidance is not a certification of FacePay. | A blink heuristic is not sufficient liveness or PAD evidence. |

### 3.4 Visual and accessibility references

- **Material 3:** window-size classes and canonical layouts support deliberate compact, medium and expanded compositions rather than simply shrinking desktop.
- **GOV.UK Design System:** service navigation and tables emphasise clear structure, captions, scoped headers, right-aligned numbers and responsive handling.
- **Carbon Design System:** tokenised colour/type/spacing/motion, data-table filters/sort/expand/batch/pagination patterns and a distinction between persistent inline notifications and transient toasts are directly relevant to admin and merchant work.
- **Square Seller Dashboard:** official documentation shows a home snapshot, left navigation, reports, transactions, items, customers, team and orders—useful operational information architecture, not proof of every current UI detail.
- **WCAG 2.2:** relevant requirements include contrast, 200% resize, visible keyboard focus, programmatic status messages, minimum 24×24 CSS-pixel pointer targets at Level AA and reduced-motion considerations.

### 3.5 Direct visual references

The following are genuine source-linked references. They are not claims that all pixels or authenticated flows were inspected:

- Apple Wallet official visual: [Apple Wallet image reference](https://files.manuscdn.com/search-media/310519664162331169/xvc2UCAFcKyuFudy4wmqZA/vtjLDhtmUwvs9WhARPKyCa.png)
- Apple Wallet support visual: [Apple Wallet support image reference](https://files.manuscdn.com/search-media/310519664162331169/xvc2UCAFcKyuFudy4wmqZA/i68pRZRdZUJ2GyRHy8zxYU.png)
- Wise official visual reference: [Wise image reference](https://files.manuscdn.com/search-media/310519664162331169/xvc2UCAFcKyuFudy4wmqZA/w6XVeNCgZnrz6QyLZaAYPA.jpg)
- Square seller dashboard documentation: [Square Seller Dashboard](https://developer.squareup.com/docs/devtools/seller-dashboard)
- Mastercard biometric checkout reference: [Mastercard Biometric Checkout Program](https://developer.mastercard.com/blog/biometric-checkout/)
- Existing FacePay conceptual Calm Trust direction: `research/phase3-direction-01-calm-trust.png` — concept art, not runtime evidence.

No universal authenticated competitor screenshot set was available. Do not present marketing images or conceptual mockups as usability evidence.

---

## 4. Product positioning and brand strategy

### 4.1 Recommended positioning

**FacePay is a transparent simulated wallet that lets people explore identity-aware payment interactions without pretending that webcam computer vision is certified financial security.**

This is more defensible than “pay with your face” as a standalone promise. The differentiator is the combination of:

1. recipient identity and payment review,
2. optional face/hand interaction,
3. explicit simulation boundaries,
4. clear status and recovery,
5. a polished, educational demonstration of biometric UX.

### 4.2 Three design directions considered

| Direction | Strength | Failure mode | Decision |
|---|---|---|---|
| Neon biometric future | Memorable, communicates experimentation | Looks like a demo kiosk, reduces trust, overstates security, creates visual fatigue | Reject as primary; use tiny accent moments only |
| Warm premium wallet | Calm, legible, credible, works for amounts and receipts | Could become generic if brand mark, motion and identity treatment are weak | Strongest foundation |
| Dark control-room fintech | Works for admin and technical monitoring | Current product already leans dark; encourages card/border overload and makes consumer payments feel operational | Keep as optional admin theme, not customer default |

### 4.3 Final direction: Clear Signal

Use a warm-white customer experience with deep navy typography, strong blue actions and a restrained signal gradient from indigo to teal. The metaphor is **signal clarity**: the recipient, amount and status are the signal; biometric interaction is an optional input channel that illuminates the signal rather than replacing it.

Brand personality: precise, calm, intelligent, forward-looking, candid.

Avoid: “secure biometric payment,” “liveness confirmed,” “frictionless,” “instant” and “bank-grade” unless independently proven.

---

## 5. Three complete colour systems

### Palette A — Clear Signal (recommended)

| Role | HEX |
|---|---|
| Primary ink | `#10253F` |
| Primary action blue | `#2563EB` |
| Secondary teal | `#0F766E` |
| Accent indigo | `#4F46E5` |
| Background | `#F7F8FA` |
| Surface/card | `#FFFFFF` |
| Primary text | `#10253F` |
| Secondary text | `#526174` |
| Success | `#15803D` |
| Warning | `#B45309` |
| Error | `#B91C1C` |
| Info | `#0369A1` |
| Border | `#D8DEE8` |
| Soft blue tint | `#EFF6FF` |
| Soft teal tint | `#ECFDF5` |
| Gradient | `#4F46E5 → #2563EB → #0F766E` |

Use navy for headings and amount labels, blue for primary actions, teal for optional interaction/signal accents and the gradient only in hero accents, scanner progress or a success moment. This is the most readable, trust-forward and accessible system.

### Palette B — Midnight Signal

| Role | HEX |
|---|---|
| Primary ink | `#F8FAFC` |
| Primary action blue | `#60A5FA` |
| Secondary teal | `#2DD4BF` |
| Accent violet | `#A78BFA` |
| Background | `#0B1220` |
| Surface/card | `#111B2E` |
| Primary text | `#F8FAFC` |
| Secondary text | `#A8B4C7` |
| Success | `#34D399` |
| Warning | `#FBBF24` |
| Error | `#FB7185` |
| Info | `#7DD3FC` |
| Border | `#263650` |
| Gradient | `#312E81 → #1D4ED8 → #0F766E` |

Useful for admin/operations and optional user preference. High contrast must be tested carefully; never use cyan text on dark blue as the only status cue.

### Palette C — Mineral Trust

| Role | HEX |
|---|---|
| Primary ink | `#243447` |
| Primary action | `#0E7490` |
| Secondary | `#475569` |
| Accent coral | `#EA580C` |
| Background | `#F4F1EC` |
| Surface/card | `#FFFEFC` |
| Primary text | `#243447` |
| Secondary text | `#64748B` |
| Success | `#3F6212` |
| Warning | `#A16207` |
| Error | `#B91C1C` |
| Info | `#075985` |
| Border | `#D6D3D1` |
| Gradient | `#0E7490 → #475569 → #EA580C` |

Distinctive and editorial, but the coral accent can feel less conventionally financial and needs careful semantics. Suitable for a later brand experiment, not the first transformation.

### Palette decision

Adopt **Palette A** as the product default with Palette B as an optional admin/dark theme. It combines the existing Calm Trust rationale with enough signal colour to feel designed rather than bland. Do not use gradient backgrounds behind transaction data. Use one dominant action colour, one secondary signal colour and semantic colours with text labels/icons.

---

## 6. Complete design system

### 6.1 Typography

- Primary family: Inter, or an installed system sans stack if adding a font is not justified.
- Headings: same family, 600–700 weight; no decorative display font.
- Body: 16px / 1.5 line height.
- Dense metadata: 14px / 1.4.
- Page title: 28–32px desktop, 24–28px mobile.
- Section title: 20–24px.
- Amounts: 28–40px, tabular numerals, 600–700 weight; always show `FPC`.
- IDs and references: 13–14px monospace only where copying or differentiating identifiers is useful.
- Never use uppercase tracking for whole paragraphs. Use small caps/letter spacing only for short labels.

### 6.2 Spacing, shape and elevation

Use a 4px base scale: 4, 8, 12, 16, 24, 32, 40, 48. Use 12px radius for standard controls, 16px for cards, 20px for feature panels and 24px for bottom sheets. Use one-pixel borders and restrained shadows:

- `shadow-1`: `0 1px 2px rgb(16 37 63 / 0.06)`
- `shadow-2`: `0 8px 24px rgb(16 37 63 / 0.08)`
- `shadow-focus`: blue 0 0 0 3px at 20% opacity

Avoid floating every card. Use flat sections, dividers and one or two elevated decision surfaces per screen.

### 6.3 Shared components

`AppShell`, `RoleShell`, `PrimaryNavigation`, `BalanceSourceCard`, `QuickAction`, `AmountField`, `RecipientSummary`, `PaymentReview`, `PaymentStatusTimeline`, `TransactionRow`, `ReceiptDetail`, `FilterBar`, `ResponsiveDataList`, `InlineError`, `LoadingSkeleton`, `Dialog`, `BottomSheet`, `SupportEntry`, `ConsentDisclosure`, `FaceInteractionPanel`, `GestureChoice`, `SimulationBadge`, `StatusPill` and `ValidationSummary` should become the shared vocabulary.

### 6.4 Button rules

- Primary: filled `#2563EB`, white label, one per decision surface.
- Secondary: white/transparent with blue border or neutral border.
- Tertiary: text button for low-risk navigation.
- Destructive: isolated red, never adjacent to confirm without separation.
- Minimum target: 44px; WCAG AA target minimum of 24px is a floor, not a design goal.
- Disabled state must explain why if the action is blocked.

### 6.5 Status rules

Every state uses icon + word + optional colour. Recommended taxonomy:

- Created — neutral
- Needs review — blue/info
- Awaiting confirmation — indigo
- Processing — amber with progress
- Completed — green with check
- Failed — red with reason and next action
- Cancelled — neutral
- Expired — amber/neutral
- Unknown — purple/neutral with “Check status”

Never imply that green alone means money moved. FPC remains simulated.

### 6.6 Tables and charts

Use captions, explicit headers, scoped cells, right-aligned numeric columns and visible sort/filter state. On small screens, transform rows into labelled detail cards rather than forcing horizontal scrolling for every table. Charts are secondary: use a 30-day activity sparkline or bar chart only when it answers a question; do not add “analytics” as decoration.

### 6.7 Motion

- 150–220ms for hover/focus and local state changes.
- 250–350ms for panels and bottom sheets.
- Respect `prefers-reduced-motion`.
- Scanner animation indicates camera state or progress only; it is never evidence of liveness.
- Payment success should use a short check/confirmation transition, not a celebratory confetti sequence that could mask a delayed server result.

### 6.8 Responsive breakpoints

- Under 640px: one column, bottom customer navigation, bottom sheets, stacked review sections.
- 640–1023px: two-column where content benefits; collapsible merchant/admin rail.
- 1024px+: persistent merchant/admin rail; centred customer content.
- 1280px+: optional secondary detail column; never compress payment review.
- 320px minimum test width; 200% text resizing; keyboard and screen reader order tested.

### 6.9 Light and dark themes

Default customer and merchant theme: light Clear Signal. Optional dark theme: Midnight Signal for admin or user preference. Do not create separate semantic meanings per theme; token names remain semantic and contrast-tested.

---

## 7. Screen-by-screen redesign blueprint

### 7.1 Landing

**Current:** route exists; exact runtime content was not tested.

**Redesign:** hero with one sentence explaining the closed simulated wallet, a compact visual of recipient → review → result, and two actions: `Create account` and `Sign in`. A persistent but calm line says `FPC is simulated and has no cash value.` Put face/gesture in a secondary “Explore optional interactions” section rather than the hero claim.

**Retain/add:** role entry, clear simulation notice, capability explanation, support/privacy links. Add three trust facts: no bank connection, no camera required for core path, delete optional biometric demo data.

### 7.2 Registration and verification

**Layout:** two-step role selection then account form. Keep account verification and payment authentication separate. After account creation, show a choice screen: `Continue without camera` or `Explore face interaction`.

**Consent:** if face is selected, show purpose, capture, processing location, storage, retention, deletion and fallback in plain language. Do not bury consent in a checkbox labelled “I agree.”

**States:** loading, invalid credentials, existing account, OTP/session uncertainty, camera denied and network retry. Never route to a camera gate that blocks home.

### 7.3 Login and recovery

Use a focused narrow form with visible recovery. Add session-expired handling, sign-out confirmation only where needed and a no-camera message: “Camera access is never required to sign in.”

### 7.4 Face enrolment

**Primary panel:** live camera frame with alignment guide, a text instruction, explicit `Face detected` / `Blink detected` / `Face interaction signal received` states, and a fallback link. Use a subtle indigo/teal ring, not a glowing sci-fi HUD.

**Privacy panel:** what is captured, whether a template is stored, retention, delete/revoke path and limitations. The current implementation’s “Liveness confirmed” must be removed. Do not call a blink heuristic liveness.

**Failure states:** camera unavailable, permission denied, no face, multiple faces, poor light, face too far, model loading, timeout, mismatch, retry limit and skip. Every failure has a conventional route.

### 7.5 Customer Home

**Hierarchy:**

1. Small top bar: FacePay mark, `Customer` role switch cue, notification/profile.
2. Balance card: `2,000 FPC`, `Simulated FPC — no cash value`, source or last updated.
3. Four quick actions: `Send`, `Receive`, `Scan`, `Activity`.
4. “Your recent activity” list with status and counterpart.
5. Optional compact signal card: “Face interaction is available” with `Try it` and `Not now`.

No ledger internals, camera panels or technical confidence percentages on the home screen. The user should see a product, not its implementation.

### 7.6 Send flow

Use a dedicated stepper or progressive stack:

1. Recipient: FacePay ID, saved recipient or permitted search.
2. Amount and note.
3. Review: recipient, ID, amount, source, balance after, simulation label.
4. Optional face/gesture interaction choice.
5. Server result.

The current recipient 1:N face matching can remain as an optional discovery tool but should not show similarity percentages to ordinary users and must be bounded by privacy/rate limits. Never let face search become a debit authorization shortcut.

### 7.7 Payment review

Use the existing conceptual direction as the basis: narrow, quiet, high confidence. The primary action should be `Confirm demo payment` or `Confirm and pay`, depending on the final copy decision. Show recipient name/ID, amount, note, source, balance after, simulated-FPC badge and a clear edit/cancel path. The visual reference in `research/phase3-direction-01-calm-trust.png` is a useful conceptual anchor, not evidence of a live implementation.

### 7.8 Payment result and receipt

Use a result header with icon + word, amount and counterpart. Provide reference, timestamp, status timeline, `View activity`, `Copy reference` and `Start another payment`. For `processing` or `unknown`, show `Check status`; never automatically resubmit. For failed, explain whether the user, recipient, balance, camera or server must act.

### 7.9 Activity and transaction detail

Make Activity a first-class destination. Provide search, status filter and date grouping. Detail view includes amount, counterpart, timestamp, reference, note, source, status timeline, simulation label and support entry. Downloadable PDF receipt is proposed only after a reliable server receipt contract exists.

### 7.10 Customer security centre

Sections: account authentication, active sessions, password recovery, optional face interaction, gesture preferences, consent history, revoke/delete biometric demonstration and support. Keep account verification and payment interaction language separate.

### 7.11 Merchant Overview

**Desktop:** persistent left rail: Overview, Requests, Activity, Business profile, Settings. Main content: available simulated balance, received this period, open requests, completed requests, and a compact activity chart. A prominent `Create request` action.

**Request lifecycle:** amount/reference/expiry → review → generated request code/QR only if a server protocol exists → waiting → completed/failed/expired/cancelled. Every request has a detail page and status timeline.

**Activity:** filter by status, date and reference; customer data minimised. Include simulated-FPC copy on all financial totals.

**Profile:** business name/category, merchant ID, request preferences, account security. Do not imply payouts or settlement.

### 7.12 Admin Operations

**Desktop:** left rail: Overview, Accounts, Transactions, Payment intents, Requests, Audit events. Top bar shows freshness timestamp, environment/simulation badge and global search.

**Overview:** four metrics with meaning and timestamp; open work queue; failure distribution; recent audit events. Do not add decorative charts without operational use.

**Tables:** filter/search controls above each table, explicit empty state, detail drawer on row selection, keyboard accessible sort, responsive labelled list on mobile. Preserve the current least-data stance: no emails, phone numbers, raw embeddings, camera frames or similarity scores.

**Safety:** read-only first. Suspending, refunding, role changes and balance changes require separately designed permission, policy, dual control and audit.

---

## 8. Biometric UX and security boundary

### 8.1 Credible current capability

With the reviewed stack, FacePay can plausibly demonstrate webcam face detection, a descriptor comparison, blink-like change detection, hand landmarks, gesture recognition and air-writing interaction. It cannot honestly claim certified liveness, presentation-attack detection, palm-print identity, palm-vein identity, secure enclave processing, tokenization, issuer approval or biometric financial authorization.

### 8.2 Experience model

Use a four-stage interaction:

1. **Explain:** “Optional face interaction. Camera frames are used for this demo flow; core payments work without camera.”
2. **Prepare:** permission, camera check, lighting/position instruction.
3. **Signal:** face detected, blink detected, hand pose detected, gesture detected.
4. **Decide:** user reviews recipient and amount, then confirms. The signal does not decide the transfer.

### 8.3 Required failure states

Camera unavailable, permission denied, model loading, no face, multiple faces, poor light, face too close/far, mismatch, timeout, gesture not recognised, air-writing unavailable, server challenge expired and network loss. Each state needs a human explanation, a retry and `Use another method`.

### 8.4 Privacy requirements

Explain purpose, modality, capture, processing location, storage, retention and deletion before opt-in. Do not store raw camera frames by default. Separate biometric consent from account creation. Withdrawal must disable the feature and invoke deletion of active and retired templates according to policy. Keep payment/account records separate from biometric data. Recheck applicable Indian privacy and payment-perimeter requirements before external deployment.

### 8.5 Security requirements

- Remove client-derived face confidence and gesture flags from the authorization decision.
- Use a server-created intent and one-time challenge; bind payer, payee, amount and expiry server-side.
- Authenticate and validate ownership before idempotency lookup; scope keys to payer/operation.
- Restrict and rate-limit 1:N face matching; do not show similarity scores in normal UI.
- Review profile update policies with field allowlists; role must not be self-promotable.
- Verify Supabase SSR cookie/session behavior before introducing protected server routes.
- Provide password recovery independent of camera and face features.
- Keep FPC simulated and do not place real value behind webcam signals.

---

## 9. Retention, attraction and differentiation

### 9.1 Trust loop

A high-quality FacePay loop is: clear simulation → fast recipient identification → exact review → explicit confirmation → durable receipt → understandable activity. This loop is more valuable than a crowded reward system.

### 9.2 Ethical retention features

- Monthly activity summary with total simulated FPC sent/received and top categories, clearly marked as demo analytics.
- Saved recipients and recent contacts with explicit privacy controls.
- Notification centre for payment results, request expiry and security events—not promotional noise.
- Security centre progress: password, recovery method, session review and optional interaction consent.
- Guided “try a face interaction” demo after the first successful conventional payment, not before.
- Merchant request templates for recurring demo scenarios.

Avoid manipulative streaks, fake scarcity, rewards that imply real financial value and notifications that pressure users into camera consent.

### 9.3 Differentiation thesis

FacePay can stand out through **honest advanced interaction**: the best biometric demo UX in which users understand exactly what the camera is doing, what it is not doing and how to complete the task without it. That is more defensible than claiming to replace a PIN or bank-grade authentication.

---

## 10. Feature opportunity matrix

| Opportunity | Industry problem | FacePay solution | User value | Differentiation | Complexity | Priority |
|---|---|---|---|---|---|---|
| Clear payment review | Users fear wrong recipient/amount | Recipient, ID, amount, source, after-balance and simulation badge in one review | Confidence and error prevention | High honesty | A/B | Essential |
| Stable status timeline | “Processing” is ambiguous | Created → awaiting confirmation → processing → terminal states with next action | Fewer duplicate attempts | Operational clarity | B/C | Essential |
| Camera-independent core path | Biometric prompts can create lock-in | Every essential path has conventional fallback | Accessibility and reliability | Strong trust signal | A/B | Essential |
| Consent centre | Biometric consent is often opaque | Versioned purpose, retention, revoke/delete and fallback | Control | Privacy as product feature | B/C | Essential |
| Receipt and support | History often lacks recovery | Durable reference, timeline and contextual help | Easier recovery | High utility | B/C | Essential |
| Role-specific navigation | Customer/merchant/admin needs differ | Separate shells, rails and metrics | Less cognitive load | Professional quality | A | Essential |
| Safe face discovery | Recipient search can expose people | Purpose-limited search with rate limits and no score display | Convenience without biometric spectacle | Responsible innovation | B/C | High-value |
| Interaction mode chooser | Users do not know what face/gesture does | Optional face, hand or conventional action selected before review | Agency and exploration | Distinctive | A/B | High-value |
| Merchant request templates | Repeated collection setup is tedious | Saved amount/reference/expiry templates | Faster demo collection | Useful merchant detail | B/C | High-value |
| Activity insights | Wallet histories are hard to interpret | Small, accessible summaries and categories | Understanding | Calm personalization | B/C | High-value |
| Passkey account sign-in | Password-only recovery friction | WebAuthn/native platform credentials, if scope approved | Stronger account authentication | Modern without webcam claim | C/D/E | Differentiating |
| Cross-modal recovery | Biometric failure can lock people out | Password/passkey/recovery path with no biometric dependency | Resilience | Trust | B/C | Differentiating |
| Explainable scanner | Biometric UI often overclaims | States say exactly what was detected | Learning and consent | Strong demo identity | A | Differentiating |
| Privacy-preserving on-device mode | Webcam data concern | Explore local-only processing where library/browser support allows | Reduced data exposure | Advanced but honest | E | Experimental |
| Real biometric checkout | Requires sensors, tokenization, issuers, compliance | Out of current scope; feasibility study only | Not a prototype feature | Not recommended now | E | Future only |

---

## 11. Technical feasibility assessment

| Recommendation | Category | Existing baseline | Dependencies and risks |
|---|---|---|---|
| Clear Signal visual system | **A** frontend | Tailwind and shared React components exist | Contrast, responsive regression and component consistency |
| Customer split into Home/Send/Review/Result/Activity | **A/B** | Existing dashboard contains data and transfer orchestration | Preserve routes or add compatible routes; do not duplicate transfer logic |
| Merchant rail, request lifecycle UI | **A/B** | Merchant tabs and request components exist | Server-confirmed statuses and request protocol required |
| Admin filters/detail drawers | **A/B** | Admin overview API and tables exist | API must enforce least-data fields; pagination/search may require backend work |
| Status timeline and unknown recovery | **B/C** | Existing statuses are narrower | Map/migrate state contract deliberately; timeout must not duplicate |
| Server-created payment intent | **B/C** | Current transfer RPC exists | Intent table/constraints, server validation and audit contract |
| Scoped idempotency | **B/C** | Global key check exists | Authenticate first; ownership scope and duplicate result contract |
| Profile field allowlist/role protection | **B/C** | Own-row update policy exists | Trigger/policy/function changes and negative tests |
| Biometric consent/revoke/delete | **B/C** | Face enrollments table and route exist | Consent record, retention/deletion policy, backup implications |
| WebAuthn/passkeys | **C/D/E** | Supabase auth foundation | Browser support, server verification and recovery policy; not necessary for first visual phase |
| QR request protocol | **B/C** | Merchant request concept exists | Signed/server-bound code, expiry, replay protection and UX |
| PDF receipts | **B/C** | Transaction/ledger concepts exist | Server receipt contract, rendering library decision, data retention |
| Dedicated biometric hardware or real payments | **E/D** | Not present | Issuer, tokenization, compliance, sensors, PAD, partner contracts; out of scope |

### Performance and compatibility

Webcam models can be expensive on low-power devices. Load models lazily, release camera tracks on unmount, show model-loading status and keep payment UI usable if model loading fails. MediaPipe hand tracking should be throttled and not run while the camera is hidden. Test Chromium, Safari and mobile browsers separately. Camera permission, HTTPS requirements, virtual cameras, low light and multiple-face scenes are all unresolved until tested.

### Regression policy

Do not rewrite wallet/ledger logic for visual reasons. Introduce a presentation layer around existing reads, then correct authorization and state contracts with focused migrations and tests. Every payment-flow change needs duplicate-submit, insufficient-balance, wrong-recipient, timeout, session-expiry and camera-denied coverage.

---

## 12. Security, privacy and product risk register

| Risk | Severity | Current evidence | Required control |
|---|---:|---|---|
| Self-promotion to admin | Critical | Profile role is mutable through reviewed own-row update policy | Server-provision roles, field allowlist, negative test and audit |
| Client-trusted biometric flags | Critical | Transfer receives client-derived confidence/gesture fields | Remove authorization dependence; server challenge/policy |
| Browser-controlled payment | Critical | Dashboard orchestrates recipient/camera/payment | Immutable server intent and snapshot validation |
| Global idempotency lookup | High | RPC checks key before caller validation | Authenticate first; scope key and return only owner result |
| 1:N face enumeration | High | Candidate names/IDs/similarity returned | Purpose limit, rate limit, minimal fields, no debit authority |
| Biometric template exposure | High | `protected_embedding` stored; protection is not proven by name | Key separation/encryption review, least privilege, deletion and backup policy |
| Session/recovery uncertainty | High | Server cookie getter returns `undefined`; runtime untested | SSR/session test, expiry/revocation tests, conventional recovery |
| Admin overexposure | Medium/High | Read-only overview is broad | Least-data API, access audit and no raw biometrics |
| Misleading liveness copy | High | UI says “Liveness confirmed” after blink heuristic | Replace copy and document exact signal |
| Consent/age/privacy risk | High | No distinct consent screen in reviewed registration | Separate opt-in, age/legal review, revoke/delete and retention record |
| FPC misunderstanding | High | Simulated wallet can look like money | Persistent “Simulated FPC — no cash value” label and no real-money claims |
| Accessibility failure | Medium/High | Dense tabs/cards and camera-first workflow | Keyboard, screen reader, focus, 200% resize, reduced motion and no-camera path |

---

## 13. Prioritized implementation roadmap

This is a roadmap for future implementation, not work performed in this research task.

### Phase 1 — Fix and stabilize

| Task | Benefit | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---:|---|---:|---|
| Protect role updates | Prevent privilege escalation | P0 | SQL policy/trigger review | M | Customer cannot change role; admin access remains server-authorized |
| Remove client biometric authorization | Prevent forged flags | P0 | Payment policy decision | M | False client flags cannot complete a payment |
| Create server payment intent | Bind recipient/amount/expiry | P0 | Schema/API design | L | Tampered body cannot change intent snapshot |
| Fix idempotency scope/order | Prevent duplicates/leaks | P0 | RPC migration | M | Same key across users cannot return another user’s result; duplicate submit returns one result |
| Verify SSR sessions/recovery | Prevent session confusion | P0 | Supabase runtime test | M | Expiry/revocation and camera-independent recovery work |
| Replace liveness copy | Stop unsupported claim | P0 | Copy/component change | S | UI only describes detected signals |

### Phase 2 — Visual transformation

| Task | Benefit | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---:|---|---:|---|
| Introduce semantic tokens | Consistent visual language | P1 | Palette A decision | M | Customer, merchant and admin use shared tokens |
| Split customer dashboard | Lower cognitive load | P1 | Phase 1 intent/status | M | Home, Send, Review, Result and Activity are distinct |
| Build shared status/timeline components | Clear outcomes | P1 | Status contract | M | All states use word/icon/next action |
| Rebuild responsive role shells | Professional quality | P1 | Navigation map | M | 320px, tablet and desktop layouts pass QA |
| Add light default/dark optional themes | Polish and preference | P1 | Token system | M | Contrast and reduced-motion checks pass |

### Phase 3 — High-value functionality

| Task | Benefit | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---:|---|---:|---|
| Activity search/filter/detail | Recovery and transparency | P1 | Stable status/receipt data | M | User can find a payment and understand next action |
| Merchant request lifecycle | Useful business workflow | P1 | Server request protocol | L | Waiting/completed/failed/expired/cancelled are server-confirmed |
| Admin filter/detail/freshness | Operations usability | P1 | least-data API | M | Search and inspect without raw biometric data |
| Security centre | User control | P1 | consent/session schema | M | Sessions, recovery, consent and delete/revoke are understandable |
| Receipts | Durable proof of simulated result | P1 | Result contract | M | Reference, timestamp, counterpart, amount and status are stable |

### Phase 4 — Differentiating experiences

| Task | Benefit | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---:|---|---:|---|
| Optional interaction chooser | Makes biometric exploration safe | P2 | Core path stable | S/M | Camera is never required; user understands the choice |
| Explainable scanner states | Strong demo quality | P2 | Copy and camera QA | M | Every camera failure has text, retry and fallback |
| Safe face discovery | Distinctive convenience | P2 | Privacy/rate-limit design | L | No enumeration, no similarity score in normal UI, no debit authority |
| Gesture/air-writing refinements | Memorable interaction | P2 | Performance testing | M | Works as optional input and does not block core payment |

### Phase 5 — Final polish

| Task | Benefit | Priority | Dependencies | Complexity | Acceptance criteria |
|---|---|---:|---|---:|---|
| Accessibility audit | Inclusion and quality | P1 | All screens | M | Keyboard, screen reader, contrast, resize, reduced motion and touch targets pass |
| Cross-device camera QA | Honest capability | P1 | Biometric flows | M | Browser matrix and fallback results recorded |
| Performance profiling | Faster first impression | P1 | Model loading and charts | M | No unnecessary camera/model work on core pages |
| Usability review | Validate hierarchy | P1 | Visual transformation | M | Representative users can pay without assistance and interpret outcomes |
| Release gate | Prevent overclaiming | P0 | All prior phases | M | No production/security/biometric claim exceeds evidence |

---

## 14. Acceptance criteria for the redesigned product

A future implementation should not be called complete until:

1. A new customer can register, recover access and reach Home without a camera.
2. A customer can identify a recipient, enter a positive simulated-FPC amount, review it, confirm it and receive one stable result.
3. A wrong recipient or insufficient balance cannot create a completed transfer.
4. Duplicate submissions produce one result and one debit.
5. Timeout leads to status lookup rather than blind resubmission.
6. Merchant request status is server-confirmed and inspectable.
7. Admin cannot be reached by changing a browser profile field or client route.
8. Face/gesture screens describe signals, not certified liveness or palm identity.
9. Consent can be declined, revoked and deleted according to a documented policy.
10. Important states are understandable without colour, camera, audio or gesture.
11. Every balance says `Simulated FPC — no cash value`.
12. The visual system passes 320px width, keyboard focus, screen reader order, 200% resize, reduced-motion and contrast checks.

---

## 15. Source register

### FacePay repository evidence

- `app/register/page.tsx`
- `app/login/page.tsx`
- `app/enroll-face/page.tsx`
- `app/customer/dashboard/page.tsx`
- `app/merchant/dashboard/page.tsx`
- `app/admin/dashboard/page.tsx`
- `src/components/FaceScanner.tsx`
- `src/components/HandGestureScanner.tsx`
- `src/components/PalmVerificationScanner.tsx`
- `src/components/AirWritingScanner.tsx`
- `src/lib/supabase.ts`
- `supabase/reset_and_init.sql`
- `supabase/migrations/20241001_profiles.sql` through `20241014_payment_finish_gesture.sql`
- `package.json`
- Phase 4 requirements, screen specification, design system, architecture, database/API, security, backlog, testing and risk documents under `research/phase4/`
- Phase 5 evidence register and implementation-readiness documents under `research/phase5/`

### Indian payment sources

- [PhonePe](https://www.phonepe.com/)
- [Google Pay India: payment methods and onboarding](https://support.google.com/pay/india/answer/7296045?hl=en)
- [Google Pay India: UPI PIN and payment guidance](https://support.google.com/pay/india/answer/7386842?hl=en)
- [Paytm](https://paytm.com/)
- [Paytm account, KYC, OTP and safety support](https://paytm.com/support/upi/securing-your-paytm-account-kyc-otp-safety)
- [BHIM UPI](https://www.bhimupi.org.in/)
- [BHIM terms and conditions](https://www.bhimupi.org.in/terms-conditions.html)
- [CRED Pay](https://cred.club/cred-pay)
- [CRED Money](https://cred.club/money)
- [Amazon Pay help](https://www.amazon.in/gp/help/customer/display.html?nodeId=G3TZ8MZJJ7RAV7C3)
- [Samsung UPI India](https://www.samsung.com/in/samsung-pay/upi/)
- [WhatsApp Payments India reference](https://faq.whatsapp.com/india/payments/about-payments/)
- [Navi UPI reference](https://navi.com/upi)

### International wallet sources

- [Apple Pay setup](https://support.apple.com/en-us/108398)
- [Apple Wallet transaction/help guidance](https://support.apple.com/en-us/104954)
- [Venmo payments and requests](https://help.venmo.com/cs/articles/payments-requests-faq-vhel149)
- [Venmo payment privacy](https://help.venmo.com/cs/articles/changing-payment-privacy-hiding-past-payments-vhel191)
- [Cash App business account](https://cash.app/help/6522-create-a-cash-app-business-account)
- [PayPal payment statuses](https://www.paypal.com/us/cshelp/article/what-does-the-status-of-my-payment-or-money-request-mean-on-my-paypal-account-help668)
- [PayPal personal and business accounts](https://www.paypal.com/us/cshelp/article/what-is-the-difference-between-personal-and-business-accounts%E2%80%AF-help318)
- [Revolut onboarding](https://help.revolut.com/en-US/help/profile-and-plan/getting-started-with-revolut/)
- [Revolut pending payment](https://help.revolut.com/en-US/help/card-payments-withdrawals/cancel-or-revert-a-pending-payment/)
- [Wise sending money](https://wise.com/help/articles/2977959/how-do-i-send-money-with-wise)
- [Wise transfer status](https://wise.com/help/articles/2452305/how-do-i-check-my-transfers-status)
- [Wise transfer confirmation](https://wise.com/help/articles/2977946/how-do-i-download-a-transfer-confirmation)
- [Wise accessibility](https://wise.com/help/articles/473W1lKUiKkVFMNeBQgrAG/accessibility-at-wise)
- [Apple accessibility](https://www.apple.com/accessibility/features/)
- [Google Wallet troubleshooting](https://support.google.com/wallet/answer/11951709?hl=en)

### Biometric and authentication sources

- [Amazon One palm scanning](https://www.aboutamazon.com/news/retail/amazon-one-whole-foods-market-palm-scanning)
- [Mastercard / PayFace case study](https://www.mastercard.com/businessoutcomes/files/01_protect_build_trust/MCS-MABCOPayFaceStMarcheExternalCaseStudyGLOBALMay23.pdf)
- [PayEye industry reference](https://idtechwire.com/identity-news-digest-june-11-2024/)
- [KEYO palm identification](https://keyo.com/biometric-palm-identification)
- [KEYO product](https://keyo.com/product)
- [Wink/Clover industry reference](https://idtechwire.com/clover-and-wink-partner-to-bring-multimodal-biometric-payments-to-point-of-sale/)
- [Mastercard Biometric Checkout Program](https://developer.mastercard.com/blog/biometric-checkout/)
- [Apple LocalAuthentication fallback](https://developer.apple.com/documentation/localauthentication/lacontext/localizedfallbacktitle)
- [Android biometric authentication](https://developer.android.com/identity/sign-in/biometric-auth)
- [FIDO passkeys](https://fidoalliance.org/passkeys/)
- [NIST face presentation-attack evaluation](https://pages.nist.gov/frvt/html/frvt_pad.html)
- [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html)

### Design and accessibility sources

- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [Material 3: building for all](https://m3.material.io/foundations/building-for-all)
- [Material 3 layout](https://m3.material.io/foundations/layout/understanding-layout/overview)
- [GOV.UK header](https://design-system.service.gov.uk/components/header/)
- [GOV.UK table](https://design-system.service.gov.uk/components/table/)
- [Carbon Design System](https://carbondesignsystem.com/getting-started/developing/overview/)
- [Carbon data table](https://carbondesignsystem.com/components/data-table/usage/)
- [Carbon notifications](https://carbondesignsystem.com/components/notification/usage/)
- [Square Seller Dashboard](https://developer.squareup.com/docs/devtools/seller-dashboard)
- [PayPal digital wallet](https://www.paypal.com/us/digital-wallet)

### Research limitations

The competitor research did not include authenticated live-app walkthroughs for every product, universal current screenshots, controlled usability testing, independent biometric performance testing or a deployed FacePay runtime/database test. Marketing pages were treated as marketing claims. Where a product’s official technical or consumer flow was not extractable, the finding is marked unresolved rather than inferred. The research notes supporting the four evidence streams are retained internally under `research/phase5/research-notes/`; this file is the single consolidated user-facing report.

---

## Final recommendation

FacePay should not try to look more advanced by making the current dashboard darker, denser or more animated. It should look more advanced by making every important decision clearer than the competitors: who is receiving the simulated value, how much is moving, what the system knows, what it does not know, what happened, and what the user can do next. Build the reliable wallet experience first, then let optional face and gesture interaction become a beautifully explained layer on top. That combination—calm trust, precise status and honest multimodal interaction—is the product identity most likely to make FacePay feel professionally engineered rather than like a generic dashboard prototype.
