# Indian payment platforms: evidence stream

**Research date:** 2026-12-20  
**Use:** FacePay product intelligence and UI/UX redesign  
**Evidence labels:** **Documented flow** means an official help, terms, or how-to page describes the interaction. **Official marketing claim** means a product page describes positioning or benefits. **Visual reference** means an official page exposes a named UI pattern or flow; it is not a substitute for an in-app screenshot. **Expert assessment** is an interpretation for FacePay. **Unresolved gap** means the evidence was not verified in this pass.

## Cross-platform findings

- UPI apps converge on four payment intents: person-to-person transfer, merchant QR scan, collect/request money, and bill or recharge payment. Google Pay documents search by name, phone/UPI number, VPA, bank account/IFSC, and QR, with quick actions for scan, pay anyone, bank transfer, and recharge. [1]
- Bank linking is usually phone/SIM dependent. Amazon Pay explicitly requires the bank-registered SIM/mobile number, SMS verification, bank selection, and then on-screen setup. Samsung's documented flow similarly requires the phone number to match the selected bank account. [2] [3]
- UPI PIN is consistently placed at authorization, not receipt. Google Pay and BHIM both warn that receiving money does not require a PIN. [1] [4]
- Security communication is mostly anti-fraud education plus authentication cues. Paytm documents OTP, KYC, app lock, screenshot protection, and fraud detection. BHIM documents multi-layer authentication in its terms. CRED markets alias UPI IDs and a payment-failure refund promise. [5] [6] [7]
- Merchant support ranges from QR and payment collection to hardware and gateway tooling. PhonePe lists QR, SmartSpeaker, EDC, payment gateway, payment links, merchant lending, and ads. Paytm lists QR, Soundbox, card machine, and business acceptance. Google Pay documents business acceptance. [8] [9] [1]
- History is treated as a trust and control surface. Google Pay links transaction history from its send-money help. Amazon says all payments can be tracked on its transactions page. CRED Money markets a consolidated account view with balances and transaction tracking. [1] [2] [10]

## Platform findings

| Product | Positioning and documented flow | Security communication | Merchant / history evidence | FacePay relevance |
|---|---|---|---|---|
| **PhonePe** | **Official marketing claim:** “one device, one app” and an all-in-one payments, investments, insurance, and lending proposition. The official page names UPI Lite, RuPay credit on UPI, split expenses, UPI Circle, bills, travel, and international UPI. [11] | **Official marketing claim:** payments are “safe, reliable, and quick”; the page says security systems help minimise fraud. | **Official marketing claim:** QR, SmartSpeaker, EDC, payment gateway, payment links, merchant lending, and ads. It also publishes registered-user, postal-code, and merchant figures; treat those figures as company claims, not independent adoption evidence. [11] | Strong benchmark for breadth and merchant ecosystem. FacePay should avoid copying breadth before making the primary send/scan/history loop clear. |
| **Google Pay India** | **Documented flow:** requires internet, Indian bank account, and Indian phone number. Users can pay by contact search, VPA/UPI ID, bank account plus IFSC, or QR. The home quick-actions bar exposes scan, pay anyone, bank transfer, and recharge. [1] UPI IDs are created and managed under bank-account payment methods. [12] | **Documented flow:** PIN is needed to send, not receive; Google masks phone numbers not saved in local contacts to follow NPCI privacy guidance. [1] | **Documented flow:** transaction-history help is linked from the send-money page; business acceptance is listed in related help. [1] | Best evidence for intent-led home shortcuts and recipient disambiguation. FacePay should make beneficiary, amount, and irreversible-PIN warning explicit before authorization. |
| **Paytm** | **Official marketing claim:** pay anyone directly from a bank account, in stores or online, with UPI; the platform also bundles bills, recharges, tickets, insurance, cards, and investments. [13] | **Documented / official support:** KYC, OTP, PIN and recipient checks; Paytm also documents Security Shield with fingerprint, Face ID, or PIN, screenshot/screen-recording protection, and real-time fraud detection. [5] | **Official marketing claim:** Paytm QR, Soundbox, and card machine for merchants. The home page promises transaction notifications and real-time updates. [13] | Useful benchmark for security education and a broad services architecture. FacePay should separate payment tasks from cross-sell to reduce navigation competition. |
| **BHIM UPI** | **Official positioning:** NPCI's app is a simple UPI payment solution. The home page says users need a bank account, registered mobile number, and debit card; users can send/request via mobile number or UPI ID and pay retailers by VPA or QR. It also promotes UPI AutoPay and an onboarding video. [4] | **Documented:** terms describe pay and collect, checking collect-request details before PIN entry, and multi-layered authentication. [6] | **Documented:** bill pay through Bharat BillPay; family onboarding can support bills, expense analysis, transfers, and splits. [6] | Useful baseline for low-complexity onboarding and plain-language safety prompts. FacePay should preserve a visible collect-request review state. |
| **CRED** | **Official marketing claim:** members-only “CRED pay” for scan-and-pay UPI with rewards and collectible “skins.” **Documented flow on product page:** open CRED, swipe left to scan, pay, then claim rewards. [7] | **Official marketing claim:** alias UPI ID can hide sensitive details from merchants; CRED also promises to credit money back when a failed payment is nevertheless charged. CRED Money claims ISO 27001/27701 certification and RBI account-aggregator framework use. [10] | CRED Pay names merchant partner outlets and online checkout; CRED Money supports multiple linked accounts, balances, and transaction tracking. [7] [10] | Benchmark for branded payment moments and reward-led motivation. Treat the “secure,” certification, and refund language as company claims unless independently audited evidence is needed. |
| **Amazon Pay India** | **Documented flow:** Amazon app only; open Amazon Pay, tap Amazon Pay UPI, choose the bank-linked SIM, verify the mobile number, choose a bank, and follow the prompts. Checkout then selects the linked account and asks for the UPI PIN. [2] | **Documented flow:** SIM/mobile-number matching and SMS verification are prominent. The help page distinguishes UPI bank payments from wallet balance and describes receiving-payment controls. [2] | **Documented:** payments can be tracked on the Amazon Pay transactions page; official help covers send, request, checkout, and transaction history. Amazon's category page was not extractable in this pass, so broader merchant positioning is not assessed. [2] | Useful benchmark for contextual onboarding inside a broader commerce app. FacePay should show why SIM verification is needed and where a payment will land. |
| **Samsung Wallet India** | **Documented flow:** Samsung Pay/Wallet's UPI page describes VPA creation, bank linking, UPI PIN generation with debit-card verification, send/request, online VPA payments, QR scan-and-pay, cab payments, and bill pay. [3] | **Documented:** UPI PIN is described as the authorization mechanism. The page calls transfers instant and secure, which is an official product statement. [3] | **Documented:** QR merchant payments, online UPI checkout, cab payment method, and biller flows are described. Transaction-history navigation is not specified on the page. [3] | Useful benchmark for a wallet-style “payment card” entry point and multi-context payment methods. FacePay should not assume users understand whether a wallet, bank account, or UPI ID is being used. |
| **WhatsApp Pay India** | **Unresolved gap:** the official WhatsApp FAQ page did not return extractable content in this pass. Do not infer navigation or onboarding from third-party descriptions. | **Unresolved gap.** | **Unresolved gap.** | Consider only after direct in-app or official help evidence is available. |
| **Navi UPI** | **Unresolved gap:** the official Navi UPI page did not return extractable content in this pass. Third-party or social snippets were not used as feature evidence. | **Unresolved gap.** | **Unresolved gap.** | Defer comparison until an official, directly readable source is available. |

## Visual references and UI/UX observations

These are **visual references from official page language and documented interaction structure**, not screenshots captured from live apps:

- Google Pay: a home quick-actions bar for Scan, pay anyone, bank transfer, and recharge; contact/UPI/QR recipient choices; profile-led settings for privacy and UPI IDs. [1] [12]
- Amazon Pay: dashboard entry into Amazon Pay UPI, SIM selector, mobile verification, bank selector, and separate transaction-history surface. [2]
- Samsung: a UPI card/entry point, “Send,” “Scan Code,” pending payments, and bill-pay paths. [3]
- CRED: a swipe-left scanner, customizable scanner “skins,” rewards after payment, and alias UPI ID messaging. [7]
- BHIM: a download/onboarding video, simple language, mobile-number or UPI-ID payment, and visible anti-fraud notices. [4]
- PhonePe and Paytm: service-dense home propositions with payments alongside bills, travel, financial products, and merchant tooling. [11] [13]

No direct screenshot or screen-recording evidence was collected here. The visual references above should be validated against current app builds before using them as pixel-level design references.

## FacePay implications

1. Make the first screen intent-led: scan QR, send to contact/UPI ID, request money, and view activity should be distinct primary actions.
2. Preserve a short onboarding chain: mobile/SIM verification, bank selection, debit-card verification where required, UPI ID creation, and PIN setup. Explain each permission or SMS step in plain language.
3. Put a beneficiary and amount review immediately before PIN or biometric authorization. State that receiving money never requires a PIN.
4. Treat activity/history as a first-class destination with status, recipient, amount, timestamp, UPI reference, support, and dispute entry points.
5. Separate consumer payment navigation from merchant tools. Merchant QR, payment links, settlement, and soundbox-like alerts should not compete with everyday send/scan actions.
6. Use security as task guidance rather than a generic badge: warn against collect-request scams, fake payment screenshots, unsolicited support calls, and PIN sharing.
7. Keep reward or personalization layers optional. CRED demonstrates engagement value, but FacePay's trust loop should remain legible without rewards.
8. Label company scale, safety, and “instant/seamless” statements as marketing in internal decision records unless independently verified.

## Gaps that remain

- No live app screenshots, screen recordings, or usability tests were obtained. Pixel-level visual comparison is unresolved.
- PhonePe, Paytm, and CRED pages contain broad marketing claims. Their exact current app navigation and version-specific onboarding were not independently observed.
- Google Pay's linked history and business-help pages were identified but not fetched in full during this pass; only the send-money page's links and documented payment steps were used.
- Amazon's broad Amazon Pay category page returned only a shell, so merchant breadth beyond the detailed UPI help page is unresolved.
- Samsung's page documents UPI flows but not a complete current activity/history IA.
- WhatsApp Pay India and Navi UPI official pages were not extractable. Their features, security language, and navigation are intentionally left unresolved.

## References

[1]: https://support.google.com/pay/india/answer/7296045?hl=en "Google Pay India Help: Send money"
[2]: https://www.amazon.in/gp/help/customer/display.html?nodeId=G3TZ8MZJJ7RAV7C3 "Amazon India Help: Set up Amazon Pay UPI"
[3]: https://www.samsung.com/in/samsung-pay/upi/ "Samsung India: BHIM UPI on Samsung Pay"
[4]: https://www.bhimupi.org.in/ "BHIM UPI official home"
[5]: https://paytm.com/support/upi/securing-your-paytm-account-kyc-otp-safety "Paytm Support: Securing your Paytm account"
[6]: https://www.bhimupi.org.in/terms-conditions.html "BHIM UPI terms and conditions"
[7]: https://cred.club/cred-pay "CRED Pay official product page"
[8]: https://business.phonepe.com/ "PhonePe Business official site"
[9]: https://support.google.com/pay/india/answer/7314750?hl=en "Google Pay India Help: Accept payments for your business"
[10]: https://cred.club/money "CRED Money official product page"
[11]: https://www.phonepe.com/ "PhonePe official home"
[12]: https://support.google.com/pay/india/answer/7386842?hl=en "Google Pay India Help: Create or find your UPI ID"
[13]: https://paytm.com/ "Paytm official home"
