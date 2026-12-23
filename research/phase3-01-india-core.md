# FacePay Phase 3 — India core UPI apps

**Research date: 20 December 2026.** Scope is PhonePe, Google Pay India, Paytm, and BHIM only. This review adds current first-party-documented flows and current official-store claims. No app was installed or operated in a live session, and no screenshot pixels were inspected. Do not treat the notes as observed UI testing.

## Evidence labels and visual access

- **First-party documented flow:** official help or corporate page describes user steps.
- **Official marketing/store claim:** official app listing or product announcement describes a feature, but does not establish the live screen or successful operation.
- **Direct observed screenshot/video:** not obtained in this research pass.
- **Third-party user demonstration:** not relied upon for verified feature claims.

The current Google Play product pages expose screenshot carousels by count, but the text extraction available here returned only “Screenshot 1 of …” labels, not the underlying image-file URLs or pixels. PhonePe’s official release page similarly rendered repeated step captions without screenshot assets. Public visual source pages are linked below. The page URLs are not image asset URLs, so this research does **not** claim to have obtained or inspected actual image assets. Google Pay’s official Pocket Money help page links an official walkthrough video, which is a publicly accessible genuine walkthrough lead; the video itself was not viewed in this pass. No fabricated image URLs are supplied. [1] [4] [5] [6]

## Cross-app comparison

| App | Current visual evidence | Documented journey and supported surfaces | Demonstrated strength | Friction or limitation |
|---|---|---|---|---|
| **PhonePe** | Official UPI Circle announcement is a flow description, not pixel evidence. Play Store page is available through the official app listing linked from BHIM’s store listing, but screenshots were not inspected. | UPI Circle: home screen → enable Circle → invite secondary user by scanning QR or entering UPI ID → secondary accepts invitation in PhonePe → secondary selects primary account for payment. Primary can review requests, track expenses, see records, and delink access. Bank-account setup is separately described in PhonePe help as My Money → Payment Methods → Bank Accounts → choose bank → add account. [1] [2] | **Documented strength:** delegation combines invitation by QR/UPI ID with primary-side review, detailed records, expense tracking, and delinking controls. [1] | **Documented friction:** setup depends on a second user receiving and accepting an invite, then selecting the shared primary account; that is a multi-person handoff, not an instant single-user toggle. This is a journey observation from the documented steps, not a measured usability finding. [1] |
| **Google Pay India** | Current Play listing advertises 14 screenshots; official Pocket Money support article links a Google-hosted video walkthrough. Neither listing screenshots nor video frames were pixel-inspected. [4] [5] | UPI Lite setup: profile picture → UPI Lite → amount → UPI PIN. Payment: choose contact/business → amount → blue arrow → select UPI Lite. Lite supports up to ₹1,000 per transaction and ₹5,000 balance/day as stated in current help. Pocket Money: profile → UPI Circle → Set up pocket money → choose contact/phone → select UPI ID or scan Circle QR → choose monthly-limit or approve-every-payment authorization. Primary may add up to five users; full delegation monthly limit up to ₹15,000. [3] [4] | **Documented strength:** offers both low-friction PIN-less Lite payment (after loading) and two distinct Circle control modes: monthly delegated limit or approval per payment. [3] [4] | **Documented friction:** Circle setup requires the secondary’s number in contacts, their Google Pay registration, UPI ID or Circle QR, and app lock. Monthly-limit delegation also adds relationship and government-ID verification. These dependencies add onboarding steps. [4] |
| **Paytm** | Google Play listing currently exposes an eight-screenshot carousel, but extraction returned no image file URLs or pixels. The listing itself is a current official marketing/store source. [5] | Store listing supports bank-to-bank UPI transfers by mobile number, paying non-Paytm users, QR scan/pay, balance and transaction-history viewing, UPI Lite, RuPay credit-on-UPI, recharges and utility bills, online merchant payments, ticketing, and rewards/cashback claims. The Paytm corporate terms identify One97 Communications Limited as Paytm platform operator. The store listing names partner banks including Axis, HDFC, SBI, and Yes Bank. [5] [6] | **Documented strength:** broad UPI and bill/recharge coverage, with scan/pay, mobile-number transfer, transaction history, balance checks, and Lite all presented together in the current listing. [5] | **Documented friction:** the listing describes many categories beyond payments, so navigation complexity is a **hypothesis**, not an observed UI result. One dated Play Store reviewer (18 Nov 2026) specifically reports lag and difficulty finding tasks; this is an individual user report, not a representative performance test. [5] |
| **BHIM** | NPCI’s official Google Play listing exposes seven screenshots and lists NPCI as developer; screenshots themselves were not inspected. Official BHIM web page is a written instructional flow. [7] [8] | First-time flow: install → choose language → select SIM whose number is registered with bank → set app passcode → link bank account → set UPI PIN → send by UPI ID or scan QR → authenticate with PIN → check transaction status. Official site also documents request money, account number/Aadhaar/UPI ID/QR send routes, QR receiving, downloadable/filterable history, dispute raising for failed/pending transactions, profile/UPI ID management, multiple bank accounts, PIN changes, and balance check. [7] | **Documented strength:** an explicit registration-to-payment sequence plus an in-app transaction “passbook” with filters, downloads, and dispute escalation. [7] | **Documented friction:** SIM selection must match the bank-registered mobile number, and onboarding requires app passcode and bank/PIN setup. The official web flow specifies debit-card details for PIN creation, while the current store listing also says Aadhaar can be used (except Circle users who need a valid SIM); this is a current-source mismatch, so confirm the exact eligible path in app before relying on either. [7] [8] |

## Product-specific evidence notes

### PhonePe

PhonePe’s 15 April 2025 corporate release documents a UPI Circle journey. A primary user starts from an option on the home screen, invites a secondary user using QR or UPI ID, and the secondary accepts in PhonePe. The secondary can then select the primary’s bank account as a payment source. PhonePe says the primary can review requests, track expenses, inspect records within each Circle, and delink a user. These are **first-party documented flow and official product claims**, not directly observed screens. The release’s Step 2 and Step 3 captions repeat the same invite instruction, so the exact intermediate screen details are not established by that page. [1]

PhonePe’s bank-account help page places bank account linking under “My Money” and “Payment Methods.” [2] The sources reviewed do not document home navigation beyond the Circle entry point, login, general payment/QR flow, request money, transaction receipt, customer support, rewards, merchant flows, or security/settings screens in enough detail to describe their current UI. Do not fill these gaps from general PhonePe brand familiarity.

### Google Pay India

Google’s current UPI Lite help page gives exact profile-menu setup and payment steps. It says Lite payments are up to ₹1,000 each and balance loading is up to ₹5,000. It also links balance check, history, deletion, reactivation, and Autopay topics, and has a Contact us help path. This is a **first-party documented flow**. [3]

Google’s Pocket Money article documents UPI Circle setup, contact prerequisites, QR fallback, secondary-user verification for monthly limits, account controls, and removing a secondary user. It states there can be up to five secondary users; a full-delegation monthly cap can be set up to ₹15,000; the alternative is approval for every payment. A linked Google-hosted video is presented as “How to set up pocket money on UPI Circle,” but this is a walkthrough lead only because the video was not opened. [4]

The current Play Store listing claims QR scan-and-pay, phone/contact payments, direct bank transfers, balance checks, Tap to Pay on select cards, RuPay credit on UPI, bill/recharge payments, biometric access controls, Pocket Money with tracking/alerts/pause controls, and in-app support contact. Those are **official marketing/store claims**, not observed surfaces. [5] The listing was updated 17 December 2026 and identifies 14 screenshots, without exposing image URLs in the extracted text. [5]

### Paytm

The current Google Play listing (last updated 22 November 2026) describes consumer Paytm UPI through bank accounts and names partner banks. It claims transfers by mobile number, payment to people who do not use Paytm, QR scanning, bank balance and transaction history, UPI Lite up to ₹4,000/day, RuPay credit card on UPI, rewards/cashback, merchant/online payment, and recharge/bill payment. These are **official store claims**. The extracted store page contains an eight-image screenshot carousel but no accessible underlying image-file URLs. [6]

Paytm’s terms identify One97 Communications Limited as the Paytm platform operator and describe Paytm Platform/services; this supports distinguishing the consumer Paytm brand/app from the separately named Paytm Payments Bank. The current store listing’s UPI account partner banks are also distinct from a claim that the consumer app itself is Paytm Payments Bank. No current RBI order or Paytm Payments Bank-specific official source was fetched in this budget-limited pass, so no current restriction detail is asserted here. Do not project historical Paytm Payments Bank restrictions onto Paytm’s present consumer UPI offering. [6] [9]

Current store listing claims are not a verified walkthrough. The listing does not document detailed UPI onboarding, login, payment confirmation/receipt, request flow, support flow, or settings screen structure. It does show an official support/ticket response to one reviewer, while the user review reports lag and navigation difficulty; both remain store-page evidence, not an independent service-quality assessment. [6]

### BHIM

NPCI’s BHIM site describes its transaction journey and core actions. Its first-time steps require a SIM carrying the mobile number registered with the bank, a local app passcode, linked bank account, UPI PIN, and PIN authentication for payment. It also documents send routes by UPI ID, account number, Aadhaar, or QR; request money by UPI ID; personal QR sharing; downloadable/filterable transaction history; disputes for failed/pending payments; profile, multiple bank accounts, balance, and UPI PIN controls. These are **first-party documented flow/features**. [7]

The current NPCI-authored Play listing, updated 26 November 2026, claims refreshed navigation, Family Mode, Spend Insights, UPI Lite up to ₹500, RuPay credit on UPI, UPI Circle, bill payment, light/dark themes, and expense splitting. It says registration needs a bank-linked SIM and that a debit card or Aadhaar can be used to generate a UPI PIN, with a valid SIM stated as sufficient for UPI Circle users. These are **official marketing/store claims**. They do not establish the pixels or current in-app availability for every bank/account. [8]

## FacePay relevance boundary

These sources describe the named providers’ UPI implementations only. FacePay Phase 3 should use them as evidence for interface patterns and user journeys, not as evidence that FacePay can initiate UPI, connect to banks, verify UPI credentials, or provide regulated payment rails. FPC remains simulated; nothing in this research establishes real UPI or bank integration for FacePay.

## References

[1]: https://www.phonepe.com/press/phonepe-goes-live-with-upi-circle/ "PhonePe goes live with UPI Circle"
[2]: https://www.phonepe.com/how-to-pay/add-bank-account/ "PhonePe Help Center Adding Bank Account"
[3]: https://support.google.com/pay/india/answer/13327133?hl=en "Pay with UPI Lite on Google Pay"
[4]: https://support.google.com/pay/india/answer/15128460?hl=en "Pocket Money on UPI Circle"
[5]: https://play.google.com/store/apps/details?id=com.google.android.apps.nbu.paisa.user&hl=en_AU&gl=IN "Google Pay India on Google Play"
[6]: https://play.google.com/store/apps/details?id=net.one97.paytm "Paytm on Google Play"
[7]: https://www.bhimupi.org.in/what-we-do.html "BHIM official how it works and registration"
[8]: https://play.google.com/store/apps/details?id=in.org.npci.upiapp "BHIM on Google Play"
[9]: https://paytm.com/company/terms-and-conditions "Paytm Terms and Conditions"
