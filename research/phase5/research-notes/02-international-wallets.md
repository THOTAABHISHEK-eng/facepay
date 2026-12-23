# International payment and wallet platforms

**Research date:** 2026-12-20  
**Scope:** Apple Pay/Wallet, Venmo, Cash App, PayPal, Revolut, Wise, and Google Wallet as an additional relevant wallet.  
**Evidence labels:** **Documented flow** means an official help or product page describes the flow. **Official claim** means the provider describes a capability or policy. **Observed reference** means a visual asset surfaced from an official page or image result; it is not a substitute for hands-on product testing. **Assessment** is a design interpretation from the documented evidence. **Gap** marks a point the reviewed sources did not establish.

## Cross-platform findings

- Wallet onboarding is usually gated by eligibility and identity or card verification. Apple documents device, supported issuer, Apple Account, and Face ID/Touch ID/passcode prerequisites, with optional issuer authentication. Revolut requires phone, email, personal details, government ID, and a selfie. Wise requires signup and verification before sending. PayPal exposes Personal versus Business choice at signup. [1] [2] [3] [4]
- Payment review is explicit in the strongest documented money-transfer flows. Wise shows fees and delivery estimates before confirmation, then asks the user to review and choose “Continue and Send.” Venmo lets the user inspect and change the funding method before sending, but not after. Apple Pay’s reviewed sources document card setup and transaction history rather than a full in-checkout review screen. [5] [6] [7]
- Status is treated as a first-class post-payment object. Venmo exposes Pending in transaction history and lets users tap a payment for status or destination. PayPal distinguishes Pending, On hold, Held, Temporary hold, Refunded, Returned, Denied, Unclaimed, and Completed. Wise exposes a staged tracker. Revolut exposes a pending card payment’s reversal date inside the transaction detail. [6] [8] [9] [10]
- Receipts and transaction evidence vary by platform. Wise offers a PDF transfer receipt and recommends sharing it when a recipient has not received funds. Apple Wallet shows recent card transactions and details, but Apple says the card issuer is the most accurate source. The reviewed Venmo, Cash App, PayPal, and Revolut pages document activity/status support but do not establish a universal downloadable receipt flow. [11] [12]
- Merchant/customer separation is explicit in PayPal and Cash App. PayPal has Personal and Business account types; Business supports company names, employee-limited access, and business products. Cash App lets a user create a linked Business account from a personal account, adds a green business badge and separate $cashtag, and says business and personal payments should be kept separate. Venmo exposes Business Profiles and Charity Profiles in its help taxonomy, but the reviewed payment FAQ does not define the full role model. [13] [14] [6]
- Navigation patterns are concrete in the help documentation. Venmo uses a bottom **Me** tab, Settings, and Get Help; Wise starts sending from **Home > Send** and tracks from the Home activity list; Revolut uses **Home > transactions > card payment**; Apple uses Wallet > card > transaction; Cash App business setup starts from the profile icon on the home screen. [6] [7] [10] [14] [12]
- Support is embedded near failure states. Venmo routes users to **Me > Settings > Get Help > Chat With Us**. Cash App advertises in-app chat 24/7 and a phone line. Apple links to guided support from its transaction-history page. Revolut directs users to the mobile app or card phone number. Wise provides an accessibility email and Extra Care Team route. [6] [14] [12] [10] [15]
- Accessibility disclosure is uneven. Apple documents system-level VoiceOver, braille, Voice Control, Head Tracking, and Eye Tracking. Wise publishes a detailed accessibility statement, including screen-reader/browser support and known mobile-app limitations. The reviewed Venmo, Cash App, PayPal, and Revolut product/help pages did not provide equivalent app-specific accessibility detail. [16] [15]

## Platform findings

### Apple Pay and Wallet

**Documented flow:** On iPhone, the user opens Wallet, taps Add Card, selects a debit/credit card or a previously used card, continues, scans/holds the card or enters details manually, and may complete issuer authentication. Apple requires a compatible device and OS, supported issuer card, Apple Account, and Face ID, Touch ID, Optic ID, or passcode. [1]

**Payment review, status, and receipt:** Apple documents viewing latest transactions by opening Wallet, selecting a card, and tapping a transaction for details or issue reporting. Apple says some receipts can be detected in Mail and Photos when Apple Intelligence is enabled, and says the issuer is the most accurate transaction record. The reviewed sources do not document a universal Apple Pay merchant-review screen or a downloadable receipt for every purchase. [12]

**Merchant/customer separation and navigation:** Wallet is presented as a consumer wallet for cards, passes, keys, and payment history. The reviewed sources do not establish an in-app merchant account mode. The primary navigation model is card-centric: Wallet > selected card > recent transactions. [1] [12]

**Accessibility/support:** Apple’s platform accessibility page documents VoiceOver with audio and braille, Voice Control, Head Tracking, and Eye Tracking. Apple links transaction questions to guided support and tells users to contact the bank or issuer for charge questions. [16] [12]

**Assessment:** Apple’s strongest reusable pattern is a compact, card-first transaction history with a clear escalation boundary to the issuer. The main FacePay lesson is to show merchant, amount, status, and issue/report action in one detail surface while making ownership of support explicit.

### Venmo

**Documented flow:** Venmo’s payment FAQ says payments typically reach the recipient immediately, while some bank-funded payments can take up to five business days and show as Pending. Before sending, the user can check or change the funding method at the bottom of the payment composition screen. [6]

**Payment review, status, and receipt:** The recipient or sender can tap a payment in the transaction feed to see status or destination. The reviewed source documents transaction history and status, but not a universal downloadable receipt. [6]

**Merchant/customer separation and navigation:** Venmo’s help center exposes separate topics for personal payments, Business Profiles, Charity Profiles, buying/selling, and disputes. The reviewed FAQ states Venmo is intended for payments between separate individuals and not for moving money between a user’s own payment methods. This supports a person-to-person mental model, with business capability present but not fully described in the reviewed flow. [6]

**Privacy/support:** Payment privacy is adjustable in **Me > Settings > Privacy**, with Public, Friends, or Private options. Support is reachable at **Me > Settings > Get Help > Chat With Us**. [17] [6]

**Assessment:** Venmo makes social visibility a payment-level control rather than a hidden account preference. FacePay should separate recipient identity, payment note, visibility, and funding source before confirmation, then keep the same fields visible in the receipt/status view.

### Cash App

**Documented flow:** The reviewed official business-account page starts from an existing personal account. The user opens the profile icon on the home screen, selects Create a business account, verifies the business, and receives a green business badge. [14]

**Payment review, status, and receipt:** The reviewed official sources establish in-app support and business payment handling, but do not establish a complete consumer send-money confirmation screen or a standardized downloadable receipt. The Cash App support result for account activity states activity can be viewed in-app or online, but that page was not available as a stable direct fetch in this research pass. [14]

**Merchant/customer separation:** Cash App links personal and business accounts to the same email and/or phone number while giving the business account a new or transferred $cashtag. It explicitly says business payments are for goods or services and that keeping personal and business payments separate helps money management and tax preparation. [14]

**Navigation/support:** Business setup is profile-icon driven from the home screen. The official page advertises in-app chat 24/7 and phone support daily during published hours. [14]

**Assessment:** The linked-account model reduces account switching while the badge and $cashtag provide role signalling. FacePay can use a visible role switch or badge, but should prevent accidental mixing of personal transfers and merchant sales records.

### PayPal

**Documented flow:** PayPal signup offers Personal and Business account types. PayPal describes Personal accounts for shopping, personal transfers, shared expenses, gifts, and casual selling. Business accounts support a company/group name, card/bank acceptance, limited employee access, and PayPal business products. [13] [18]

**Payment review, status, and receipt:** PayPal’s status guide defines a broad state vocabulary. Pending means review or payment-source verification; On hold and Held indicate temporary or review-related restrictions; Refunded, Returned, Denied, Unclaimed, and Completed describe distinct outcomes. PayPal’s help flow for paying a request or invoice instructs the user to select the request from Dashboard or Activity, choose Send Payment, review, and send. [8] [19]

**Merchant/customer separation and support:** PayPal provides separate business help and a Resolution Center alongside general help. The account model directly supports customer versus merchant role separation and employee access. [13] [8]

**Assessment:** PayPal is the clearest reference for a state taxonomy that explains why a payment is not complete. FacePay should avoid a single ambiguous “processing” label and instead map each state to an owner, next action, and expected timing.

### Revolut

**Documented flow:** Revolut’s US help page requires a supported-country residence, phone, email, personal details, government-issued ID, and selfie. It limits users to one personal Revolut account. [20]

**Payment review, status, and receipt:** For pending card payments, Revolut defines Pending as authorised but not fully processed. The documented path is **Home** on the bottom menu > transactions > card payment > Status. The detail view shows an estimated reversal date. Revolut says the amount is temporarily blocked and becomes available after merchant completion, cancellation, or expiry. [10]

**Merchant/customer separation and navigation:** The site visibly separates Personal and Business areas, but the reviewed pending-payment article is a personal card-payment flow. The reviewed sources do not establish the full in-app boundary between personal and business transaction records. [10] [20]

**Support/accessibility:** Revolut points users to the mobile app or the phone number on the back of the card. The reviewed sources do not provide equivalent app-specific accessibility documentation. [10]

**Assessment:** Showing an estimated reversal date turns an uncertain pending state into a time-bounded status. FacePay should show temporary holds, who can resolve them, and the next expected date rather than only a color or spinner.

### Wise

**Documented flow:** Wise requires signup and verification before sending. The documented flow is **Home > Send**, select/add recipient, enter amount and currency, choose payment method, review fees and delivery estimates, then continue and send. Wise emails the sender when funds are received and when they are on the way. [7]

**Payment review, status, and receipt:** Wise’s tracker appears in the Home activity list after selecting a transfer. It exposes stages including money being processed, money received, and transfer sent. Wise provides a PDF transfer receipt, and its help page says the receipt contains payment details a bank can use to track a delayed transfer. [9] [11]

**Merchant/customer separation and navigation:** Wise’s reviewed pages distinguish personal and business contexts in help topics, including business invoice payments, but do not establish the complete product-level role-switching design. [21]

**Accessibility/support:** Wise publishes compatibility with current Chrome, Edge, Firefox, and Safari plus NVDA, VoiceOver, and TalkBack for the website. It documents known issues in verification, zoom/reflow, labels, status announcements, headings, and focus. The statement says the mobile app is still being tested and uplifted against accessibility standards, and gives accessibility@wise.com plus an Extra Care Team route. [15]

**Assessment:** Wise offers the strongest reference for an end-to-end transfer timeline and a receipt that is useful outside the app. FacePay should combine pre-send estimates, a staged tracker, and a shareable receipt with accessible status announcements.

### Google Wallet (additional reference)

**Documented flow/navigation:** Google’s official Wallet help describes adding a card or pass from the Wallet home screen with Add to Wallet and provides a central help hub. The reviewed sources also expose troubleshooting for tap-to-pay transactions. [22]

**Status, receipts, merchant/customer separation, and accessibility:** The reviewed Google Wallet pages establish wallet management and troubleshooting, but did not establish a complete merchant-payment review flow, downloadable receipt model, personal/business separation, or app-specific accessibility statement. These are gaps for this bounded review. [22]

**Assessment:** Google Wallet is a useful secondary reference for a home-screen “add” entry point and centralized troubleshooting, but the sources reviewed here do not support stronger UX conclusions.

## Visual references

These are reference assets, not claims that the full product flows were observed:

- Apple Wallet official product image surfaced by image search: https://files.manuscdn.com/search-media/310519664162331169/xvc2UCAFcKyuFudy4wmqZA/vtjLDhtmUwvs9WhARPKyCa.png. Source title: “Wallet - Apple.”
- Apple Wallet support visual surfaced by image search: https://files.manuscdn.com/search-media/310519664162331169/xvc2UCAFcKyuFudy4wmqZA/i68pRZRdZUJ2GyRHy8zxYU.png. Source title: “Create a pass using Siri Mode in Apple Wallet - Apple Support (ZA).”
- Wise official visual surfaced by image search: https://files.manuscdn.com/search-media/310519664162331169/xvc2UCAFcKyuFudy4wmqZA/w6XVeNCgZnrz6QyLZaAYPA.jpg. Source title: “Spend Less Time Typing: The Faster Way to Pay Invoices with Wise.”
- Venmo app screenshots surfaced through a third-party Page Flows listing: https://files.manuscdn.com/search-media/310519664162331169/xvc2UCAFcKyuFudy4wmqZA/8QWHjpMdxM8C8vWWcu6MUQ.jpg. Treat as a visual reference only, not primary evidence of current behavior.

## FacePay implications

- Make onboarding progressive but explicit: show eligibility, identity verification, and any issuer or bank dependency before the user reaches payment.
- Use a dedicated review step that surfaces recipient/merchant identity, amount, funding source, fees, delivery estimate, and an editable error path.
- Model status as a vocabulary with distinct meanings such as pending review, held, completed, refunded, returned, denied, and expired. Pair every non-final state with owner, next action, and expected timing.
- Keep a transaction detail page that can be reached from the main activity list and that includes receipt/share/export where the payment type supports it.
- Separate customer and merchant modes with persistent role cues. A linked-account model can reduce switching, but personal and business histories must remain visibly distinct.
- Put support beside failure states. Use in-app chat or guided help for routine issues, then show the external owner when the bank, issuer, merchant, or recipient must act.
- Treat privacy as an explicit payment-review field when payment notes, counterparties, or activity visibility can be shared.
- Design for screen readers and low vision from the start. Announce status changes, expose programmatic labels and roles, preserve focus after modals, support reflow at narrow widths, and provide a non-app support route.
- Use restrained visual hierarchy: strong identity and amount, a plain-language state label, timeline or expected date for delayed states, and one primary next action.

## Gaps and unresolved questions

- Hands-on current-app observation was not possible in this research pass, so the note does not claim exact screen layouts, colors, typography, motion, or interaction behavior beyond the documented navigation labels.
- The reviewed sources do not establish a universal receipt/download flow for Venmo, Cash App, PayPal, Revolut, or Google Wallet.
- The reviewed sources do not provide comparable app-specific accessibility statements for Venmo, Cash App, PayPal, or Revolut. Wise’s statement explicitly documents mobile-app limitations; Apple’s evidence is primarily platform-level.
- Cash App’s consumer payment confirmation and activity details were not fully verifiable from a stable direct page in this pass. The business-account separation and support pattern are documented.
- The complete in-app merchant/customer role model for Venmo, Revolut, Wise, and Google Wallet remains unresolved from the reviewed primary pages.
- Regional availability, supported payment rails, and exact status timing vary by market and funding method. The cited pages should be rechecked before converting these patterns into FacePay requirements.

## References

[1]: https://support.apple.com/en-us/108398 "Set up Apple Pay"
[2]: https://help.revolut.com/en-US/help/profile-and-plan/getting-started-with-revolut/ "Getting started with Revolut"
[3]: https://wise.com/help/articles/2977959/how-do-i-send-money-with-wise "How do I send money with Wise?"
[4]: https://www.paypal.com/us/cshelp/article/how-do-i-sign-up-for-a-paypal-account--help315 "How do I sign up for a PayPal account?"
[5]: https://wise.com/help/articles/2977959/how-do-i-send-money-with-wise "How do I send money with Wise?"
[6]: https://help.venmo.com/cs/articles/payments-requests-faq-vhel149 "Payments & Requests FAQ"
[7]: https://wise.com/help/articles/2977959/how-do-i-send-money-with-wise "How do I send money with Wise?"
[8]: https://www.paypal.com/us/cshelp/article/what-does-the-status-of-my-payment-or-money-request-mean-on-my-paypal-account-help668 "PayPal Payment and Money Request Status Guide"
[9]: https://wise.com/help/articles/2452305/how-do-i-check-my-transfers-status "How do I check my transfer's status?"
[10]: https://help.revolut.com/en-US/help/card-payments-withdrawals/cancel-or-revert-a-pending-payment/ "My card payment is pending"
[11]: https://wise.com/help/articles/2977946/how-do-i-download-a-transfer-confirmation "How do I download a transfer confirmation?"
[12]: https://support.apple.com/en-us/104954 "See your Apple Pay transaction history"
[13]: https://www.paypal.com/us/cshelp/article/what-is-the-difference-between-personal-and-business-accounts%E2%80%AF-help318 "What is the difference between Personal and Business accounts?"
[14]: https://cash.app/help/6522-create-a-cash-app-business-account "Create a Cash App Business account"
[15]: https://wise.com/help/articles/473W1lKUiKkVFMNeBQgrAG/accessibility-at-wise "Accessibility at Wise"
[16]: https://www.apple.com/accessibility/features/ "Accessibility features"
[17]: https://help.venmo.com/cs/articles/changing-payment-privacy-hiding-past-payments-vhel191 "Changing Payment Privacy & Hiding Past Payments"
[18]: https://www.paypal.com/us/cshelp/article/what-is-the-difference-between-personal-and-business-accounts%E2%80%AF-help318 "What is the difference between Personal and Business accounts?"
[19]: https://www.paypal.com/us/cshelp/article/how-do-i-pay-a-money-request-or-invoice-help316 "How do I pay a money request or invoice?"
[20]: https://help.revolut.com/en-US/help/profile-and-plan/getting-started-with-revolut/ "Getting started with Revolut"
[21]: https://wise.com/help/articles/2932870/tips-for-paying-invoices "Tips for paying invoices"
[22]: https://support.google.com/wallet/answer/11951709?hl=en "About Google Wallet"
