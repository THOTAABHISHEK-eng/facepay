# International payment and wallet app discovery notes

**Snapshot:** 20 December 2026. Scope is the named products only. Sources are official product and help materials accessed for this pass. No app-store screenshot gallery, interactive app, or demo-video walkthrough was accessible for direct screen inspection; screen-level observations below are therefore restricted to named controls and sequences explicitly documented in official written walkthroughs. These notes do not infer colors, layout, or undocumented screens.

## Venmo

**Operator and audience.** Venmo is a PayPal-owned US consumer payments product, with personal social payments and separately designated business profiles. Venmo’s help materials document both personal and business profile functions and US-dollar QR payments. [1] [2]

**Availability, eligibility, issuer.** The sources reviewed describe US-facing Venmo features. Do not treat the Venmo app as a generally available global wallet. Account eligibility and card products should be checked against the current US help and legal terms before implementation. This pass did not independently verify issuer details for Venmo debit/credit products.

**Registration and onboarding.** Official support is organized around getting started, profile/account, wallet, payments, security, disputes, and business profiles. The specific signup screens and identity-check sequence were not verified in an accessible walkthrough. [1]

**Home and navigation observations.** Written business QR directions document a business profile, a **Charge** action, and a QR Code screen. A personal payment/refund can be found from the **Me** tab. These are actual named controls in support documentation, not a reconstruction of the full home layout. [2] [3]

**Payment, transfer, QR, merchant.** Each personal profile has an individual QR code, and a customer can scan a business profile QR in Venmo to initiate payment. Business QR can be price-prefilled; the payer can still edit the amount. One live preset QR amount is available at a time, but users can save/print separate codes. A business profile is distinct from a personal profile and supports business-facing payments. [2] [4]

**Wallet and card management.** Venmo help provides a Wallet area for managing banks, cards, and crypto. Feature availability depends on account and eligibility; this pass did not validate a complete wallet/card walkthrough. [1]

**History and receipts.** The original transaction can be found in the Me tab to identify the payment method. A merchant refund can take 1–5 business days after the merchant issues it, depending on the merchant. [3]

**Rewards.** No general consumer rewards program was verified in the reviewed official material. Business QR may prefill an amount but is not itself a rewards feature. [2]

**Authentication and safety UX.** Venmo’s help center surfaces security/privacy and dispute topics, and eligible purchases may have Purchase Protection. A business purchase and an ordinary personal transfer should not be conflated: protection applies only to eligible purchases and is not a general P2P guarantee. [1] [5]

**Settings, support, notifications.** A documented support path for a purchase issue is **Me > Settings > Get Help > Chat With Us**. [3] This shows a route to support, not a comprehensive settings map. Notification controls were not verified.

**Strengths and weaknesses; FacePay lessons.** Strength: person-to-person discovery plus merchant separation and scannable, preset-amount QR are documented together. Tradeoff: payer-editable amounts and only one active preset create merchant-side ambiguity; labels should make personal payment versus purchase/business payment explicit. The limited support promise (“not guaranteed” refund) makes clear expectation-setting and transaction-type explanation important. [2] [3]

## Cash App

**Operator and audience.** Cash App is a Block product positioned for US and UK users for core account features, with card use abroad under restrictions. The operator’s product page describes payments, Cash App Card, savings, direct deposit, investing, and Cash App Green; each is subject to eligibility and product terms. [6] [7]

**Availability, platform, issuer.** Cash App states that the app’s other features—including P2P sending, adding funds, and withdrawing funds—are unavailable outside the US or UK. The Cash App Card can be used in supported countries internationally, but a 3% international use fee applies; Green can waive it for card-present transactions when qualified. Thus “card works abroad” does not mean the account’s P2P or funding functions are globally available. [6] Cash App Card is described as a Visa debit card on the card help topic; precise issuer depends on the current cardholder terms and is not asserted here. [8]

**Registration and onboarding.** The product page offers a “Get started” entry point, but this pass did not verify the signup, identity verification, or age eligibility sequence. [7]

**Home and navigation observations.** No actual in-app home screen or navigation was inspected. The official consumer site describes the feature set but not a full screen flow. [7]

**Payment, transfer, QR, merchant.** Official product copy describes sending money, synced contacts, pools for group collections, and personalized payments with text/stickers. Cash App Pay is referenced in Green eligibility. Do not infer a universal QR flow from these sources. [6] [7]

**Wallet and card management.** Cash App Card is a debit card linked to the account; advertised functions include customizable card designs, weekly cash-back offers, and real-time transaction alerts. Cash App also advertises savings, direct deposit, borrow/Afterpay, stocks and bitcoin, with terms and eligibility varying. [7]

**History and receipts.** Real-time transaction alerts are documented; the reviewed pages do not explain a receipt/history detail screen. [7]

**Rewards.** Weekly custom Cash App Card cash-back offers are advertised. Cash App Green benefits and qualifying thresholds are distinct from card cash back. [6] [7]

**Authentication and security UX.** Cash App advertises Security Lock for sending and real-time monitoring. It also describes fraud protection, though exact controls and claims are governed by terms. [7]

**Settings, support, notifications.** Cash App’s help site is the primary support route. Real-time card alerts are documented; notification controls and support pathways inside the app were not inspected. [6] [7]

**Strengths and weaknesses; FacePay lessons.** Strength: visible money-management breadth paired with expressive P2P and card alerts. Tradeoff: product surface and eligibility can become complex; prominently separate supported home-country functions from international card acceptance and show international fees before spend. [6] [7]

## PayPal

**Operator and audience.** PayPal operates a consumer digital wallet and a large merchant checkout/business ecosystem. Its US help taxonomy separates payments/transfers, disputes/limitations, account, wallet, login/security, and seller tools. [9]

**Availability, platform, issuer.** PayPal is an international service, but payment methods, consumer wallet features, cards, and protections vary by country and account. This profile uses US-facing help and product pages; it is not a claim that US feature availability is global. PayPal connects to banks and cards; card issuer details depend on specific product/market.

**Registration and onboarding.** US personal help addresses account setup and linking a card, with billing-address mismatch handled as a dedicated problem. A full registration flow was not inspected. [9]

**Home and navigation observations.** No real app screen was accessible. Officially documented destination surfaces include the Resolution Center and Message Center; these should not be mistaken for observed mobile navigation placement. [9]

**Payment, transfer, QR, merchant.** PayPal supports sending/requesting money and a wide checkout network, with business online checkout, invoices, payment links, POS, and Tap to Pay presented on its US site. [9] [10] Its merchant ecosystem is a differentiator from a P2P-only product. Exact availability varies by market and merchant.

**Wallet and card management.** US-facing PayPal product/help pages include adding cards and banks, PayPal Debit Card, direct deposit, add cash, bill pay, savings/goals, and crypto. Not every feature is available in every jurisdiction or to every customer. [9] [10]

**History and receipts.** Activity/transaction records are part of account support; transaction-specific issues can be raised through the Resolution Center. The exact app activity screen and receipt presentation were not observed. [9]

**Rewards.** US site lists Rewards and shopping benefits. The offer and eligibility are market-specific. [9]

**Authentication and security UX.** Help provides login/security and unauthorized-activity reporting, and the Resolution Center supports issues such as unauthorized transactions, billing problems, and buyer/seller disputes. [9] Disputes are a structured resolution service, not an instant refund guarantee.

**Settings, support, notifications.** The US help center provides Contact Us and Message Center; the Resolution Center is linked as a separate route for transaction/account issues. [9]

**Strengths and weaknesses; FacePay lessons.** Strength: checkout acceptance, linked funding sources, merchant tools, and a dedicated dispute framework create purchase continuity beyond the send action. Tradeoff: breadth, multiple issue pathways, and market-specific features can confuse users; FacePay should label payment purpose and protection eligibility before confirmation, then place help directly in transaction context. [9] [10]

## Revolut

**Operator and audience.** Revolut provides a multi-service consumer financial app, with plans and products that differ by jurisdiction. Its US help site describes cards, accounts, transfers, adding money, investments, credit, and loans; the US legal footer identifies separate banking and securities providers. [11] [12]

**Availability, issuer and eligibility.** US help lists sign-up locations including Australia, Brazil, EEA, Japan, New Zealand, Singapore, Switzerland, UK, US, and Mexico waiting-list-only until launch in 2026, alongside named overseas territories. In the US, Revolut states that prepaid Visa/Mastercard accounts and banking services are provided through Lead Bank; savings vaults and investment products can involve other providers. Do not assume the US issuer/service structure applies to the UK or EEA. [11]

**Registration and onboarding.** Revolut help has a Getting Started and identity-verification document flow. Country and requested documents are gating factors. The detailed screens were not inspected. [11]

**Home and navigation observations.** The product surface spans daily finances, savings/funds, credit, portfolio, and lifestyle. US support topics separately list cards, accounts, transfers, adding money, wealth, and credit. These are official information architectures, not direct observation of mobile tab placement. [11] [12]

**Payment, transfer, QR, merchant.** Official US menu lists Send & Receive and International Transfers; transfer availability, payment rails, and fees depend on destination and account. No specific consumer QR flow was verified. [11]

**Wallet and card management.** Revolut advertises cards, plans, accounts, and money-management tools. US plans shown on the page include Standard, Premium, and Metal at stated monthly prices; plans and pricing vary by market and can change. [11] Card controls were not inspected in an app walkthrough.

**History, analytics, receipts.** The product page promotes built-in money-management tools; this pass did not verify a particular spend-analytics chart or receipt detail screen. Avoid claiming exact analytics UI without direct screen evidence.

**Rewards.** US product navigation includes Shops and plan benefits; exact cashback/rewards are plan- and market-dependent. [11]

**Authentication and security UX.** Revolut describes secure in-app support and directs suspected fraud/scam reports to chat. [12] Detailed authentication controls were not verified in this focused pass.

**Settings, support, notifications.** US support says chat is available 24/7 and in 100+ languages, reached by tapping profile icon > Chats > Support. Email is offered if the user cannot access chat. This is a directly documented navigation sequence. [12]

**Strengths and weaknesses; FacePay lessons.** Strength: a single app spans payments, accounts, cards, money management, and adjacent financial products. Tradeoff: country, legal entity, issuer, and plan differences make feature equivalence hard to infer; FacePay should disclose who provides each account/card feature and gate unavailable modules contextually rather than present misleading universal promises. [11] [12]

## Wise

**Operator and audience.** Wise is an international money-transfer and multi-currency account provider serving people and businesses. The reviewed help content describes transfers, pricing, account activity, tracking, and PDF receipts. [13] [14]

**Availability, platform, issuer.** Wise services and payment methods depend on the country sending from and destination. Card issuance and account details vary by location; this pass did not confirm specific issuer or eligibility across all markets. Use the market-specific Wise pricing and card pages before specifying an implementation.

**Registration and onboarding.** This pass did not inspect the account-opening flow or identity verification. Transfer creation requires entering transfer details and funding method; the precise screen sequence was not reviewed.

**Home and navigation observations.** Official tracker directions say log in, go to **Home** to see the activity list, and select a transfer. This is an actual documented navigation sequence. [13]

**Payment, transfer, QR, merchant.** Wise’s core reviewed functionality is international transfer. Fees depend on amount, payment method, exchange rate, and currency; the displayed setup flow shows the cost for the selected payment method. Same-currency transfers between Wise accounts are free. [14]

**Fees and ETA.** Wise says it provides an arrival estimate during transfer setup, and a tracker reports status. Estimates account for banking hours, weekends, and holidays; receiving-bank processing can delay posting after Wise’s due date. Fees differ by amount/currency/payment method, and Wise says it uses the mid-market rate without markup. Some transfers support a time-limited guaranteed rate. [13] [14]

**Wallet and card management.** Wise has account balances in currencies/jars and card features, but specific card-management screen controls and country issuance were not inspected. The help article references statements by currency or jar. [15]

**History and receipts.** A transfer’s Home activity item opens a status tracker. A PDF receipt is accessible from the transfer; Wise says it can include bank details and, for some currencies, tracking numbers. [13]

**Rewards.** No general rewards program was verified in these sources.

**Authentication and security UX.** Identity checks and account security details were outside the evidence obtained for this pass. Do not infer specific biometric or device-auth flows.

**Settings, support, notifications.** Wise Help Centre is the documented help source. Notification settings and in-app support placement were not checked.

**Strengths and weaknesses; FacePay lessons.** Strength: transparent, transfer-specific fee and arrival estimates are paired with status tracking and shareable proof. Tradeoff: estimates remain subject to banking schedules and recipient-bank posting, so FacePay should distinguish “sent,” “processing,” and “credited,” and explain fee inputs before payment. [13] [14]

## Apple Wallet and Apple Pay

**Operator and audience.** Apple Wallet is Apple’s iPhone/Apple Watch and ecosystem app for payment cards and passes; Apple Pay is the payment service using eligible cards issued by participating banks. Apple Cash is a separate US-only person-to-person and stored-value service provided with partner bank Green Dot Bank. Apple Pay is not itself a general-purpose bank account. [16]

**Availability, platform, issuer.** Apple Pay requires supported Apple devices, supported countries/regions, and an eligible issuer/card. Apple says card approval and provisioning involve the issuer/network. Apple Cash P2P is US-only. Exact features depend on country, device, card issuer, and card network. [16]

**Registration and onboarding.** The Apple security overview describes adding a card and issuer approval. The issuer or its authorized provider creates a device-specific Device Account Number and sends it to the Secure Element after approval. It does not describe a single universal issuer-verification screen. [16]

**Home and navigation observations.** This pass verified security mechanisms and Apple support statements, not direct current Wallet screenshots. The official guide describes cards and passes within Wallet but not a full home-screen layout. [16]

**Payment, transfer, QR, merchant.** Apple Pay supports contactless in-store payments and eligible in-app/web checkouts. On-device authentication precedes payment, except Express Mode cases. Apple Cash sends/receives money in Messages and Wallet in the US only. [16]

**Wallet and card management.** Wallet stores eligible payment, transit, and rewards cards and passes. Issuer approval is necessary; available card types vary by market. Device Account Number is device-specific and stored in the Secure Element, not the original card number. [16]

**History and receipts.** Wallet can show Apple Pay transactions, but Apple notes that the issuer remains the source for complete or authoritative transaction history; available details vary by issuer. The reviewed security page confirms Apple does not retain transaction information tied to a person for card transactions, and transaction data stays between user, merchant/developer, and bank/card issuer. [16] [17]

**Rewards.** Contactless rewards cards can be stored and presented with authorization. Apple says reward information is stored on device and rewards-transaction information is not received by Apple beyond what appears on the pass. [16]

**Authentication and security UX.** Apple Pay requires a device passcode and can use Face ID, Touch ID, or Optic ID. In-store payment sends a device account number and transaction-specific dynamic security code, rather than the actual card number. The Secure Element provides these after authentication. [16]

**Settings, support, notifications.** Lost Mode can suspend Apple Pay on a device with Find My enabled; remote erase also disables card payments. Wallet/iCloud controls exist in device settings. Apple Support is the support surface, while disputes on card purchases are handled through issuers/merchants, not Apple Cash unless that service applies. [16]

**Strengths and weaknesses; FacePay lessons.** Strength: device-level confirmation plus tokenization reduces exposure of underlying card details, and Wallet brings passes/rewards alongside payment credentials. Tradeoff: issuer-specific history and eligibility fragment the experience; FacePay should clearly distinguish its own account ledger from linked-card activity and identify who can resolve a disputed charge. [16] [17]

## Samsung Wallet

**Operator and audience.** Samsung Wallet combines Samsung Pay with features from Samsung Pass and other Samsung services for Samsung Galaxy device owners. US help describes payment cards, membership/gift cards, passwords, keys, cashback and other functions. [18]

**Availability, platform, issuer.** Samsung says Wallet requires Android 9 or later on supported devices; features vary by country/region, device model, carrier, and firmware. It is available only on compatible Samsung devices. US payment-card support is limited to qualifying cards issued by partner banks and networks; this US description should not be extrapolated globally. [18]

**Registration and onboarding.** Samsung documents this setup: grant requested permissions, accept terms, configure a secure screen lock, verify/register biometrics, set a Samsung Wallet PIN, then add a card. Issuer OTP may be requested during card provisioning. [18]

**Home and navigation observations.** Samsung documents a Quick Access gesture that can open Wallet from the bottom edge when enabled. The path for changing it is Wallet > Menu > Settings > Quick access > Quick access and default card. This is from official text, not independent visual inspection. [18]

**Payment, transfer, QR, merchant.** Wallet enables in-store, web, and participating-app purchases with eligible cards. The documented payment flow requires fingerprint or Samsung Wallet PIN authentication before the payment token reaches the terminal. No P2P transfer or QR payment feature was verified in this pass. [18]

**Wallet and card management.** Samsung Wallet can hold qualifying credit/debit/gift/membership cards, keys, passwords, and other supported items. After moving to a new phone, previously registered payment cards must be activated on the new device. [18]

**History and receipts.** The source explains card display with last four digits for management, but this pass did not verify transaction history detail or receipt screens. [18]

**Rewards.** Samsung’s US FAQ lists Cash Back Awards and gift cards, but availability is region-dependent. [18]

**Authentication and security UX.** Samsung describes tokenization, Samsung Knox, and secure memory for sensitive payment/biometric operations. Card enrollment may require issuer OTP; payment requires fingerprint or Samsung Wallet PIN. [18]

**Settings, support, notifications.** Permissions may be requested during setup; Quick Access can be enabled/disabled. Samsung Members and its support site are documented support options. [18]

**Strengths and weaknesses; FacePay lessons.** Strength: fast launcher access is paired with explicit authentication and tokenization, and the wallet can hold credentials beyond payment cards. Tradeoff: strict device/region/carrier/firmware dependencies and card reactivation during migration create setup/fallback friction; FacePay should explain why a feature is unavailable and offer a usable non-wallet fallback. [18]

## Cross-product design implications for FacePay

- Keep P2P, merchant purchase, and business receipt flows visibly distinct. Venmo’s separate business profile and purchase-protection framing, and PayPal’s dispute ecosystem, show why payment intent changes protections and support expectations. [2] [5] [9]
- Show geography, issuer, and eligibility at the point of feature discovery. Cash App’s abroad card acceptance does not enable its other account functions outside US/UK; Revolut and Samsung explicitly vary offerings by country/device; Apple Pay depends on issuer and region. [6] [11] [16] [18]
- Put amount, fees, recipient amount, and ETA together before send. Wise’s pricing and tracker model gives the user both a cost estimate and a status explanation, including banking-calendar caveats. [13] [14]
- Make transaction status and support contextual. Wise exposes a transfer tracker and PDF receipt; PayPal provides a Resolution Center; Venmo offers chat from purchase-help settings. [3] [9] [13]
- Separate app balance from linked-card activity and explain the responsible institution. Apple Pay does not replace the issuer ledger; Revolut’s US account/card products disclose partner-bank roles. [11] [16] [17]
- Treat security as a visible confirmation contract. Apple documents device authentication and per-transaction dynamic codes; Samsung documents a Wallet PIN/biometric gate and device token. Do not present biometric authentication as universal when a PIN/passcode is a supported fallback. [16] [18]

## Evidence limits for this pass

No first-party app store screenshot gallery or demo video was directly inspected, and the browser was unavailable for interactive app use. Written help walkthroughs support only the named controls/steps cited above. No colors, visual hierarchy, tab bar, screen arrangement, or undocumented flow is claimed. Some source pages are US localized, so feature claims must not be generalized to other countries without checking their local terms and help pages.

## References

[1]: https://help.venmo.com/cs/topic/get_started "Venmo Help Center"
[2]: https://help.venmo.com/cs/articles/qr-codes-for-business-profiles-vhel305 "Venmo QR codes for Business Profiles"
[3]: https://help.venmo.com/cs/articles/what-do-i-do-if-theres-a-problem-with-my-online-purchase "Venmo online purchase issue help"
[4]: https://help.venmo.com/cs/articles/personal-qr-codes-on-venmo-faq "Venmo Personal QR codes FAQ"
[5]: https://help.venmo.com/cs/topic/buying_selling "Venmo Buying and Selling Help"
[6]: https://cash.app/help/6553-does-cash-app-work-internationally "Cash App international use"
[7]: https://cash.app/ "Cash App official product site"
[8]: https://cash.app/help "Cash App Support"
[9]: https://www.paypal.com/us/cshelp/personal "PayPal US Personal Help Center"
[10]: https://www.paypal.com/us/digital-wallet/how-paypal-works "How PayPal works"
[11]: https://help.revolut.com/en-US/help/profile-and-plan/profile-plan/verifying-identity/what-countries-are-supported/ "Revolut supported signup countries"
[12]: https://help.revolut.com/en-US/help/profile-and-plan/how-can-i-contact-revolut-support/ "Revolut support contact"
[13]: https://wise.com/help/articles/2941900/when-will-my-money-arrive "Wise transfer arrival and tracking"
[14]: https://wise.com/help/articles/2522717/fees-for-sending-money "Wise transfer fees"
[15]: https://wise.com/help/articles/how-do-i-download-a-statement "Wise statements help"
[16]: https://support.apple.com/en-us/101554 "Apple Pay security and privacy overview"
[17]: https://support.apple.com/en-us/118259 "Apple Pay transaction history"
[18]: https://www.samsung.com/us/support/answer/ANS10001346/ "Samsung Wallet frequently asked questions"
