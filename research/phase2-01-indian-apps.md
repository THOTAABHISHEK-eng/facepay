# Indian payments app product discovery notes

**Snapshot date:** 20 December 2026. These notes distinguish documented behavior from unavailable or unverified details. Official help pages describe intended flows; they are not direct observation of the current installed apps. Live screenshots were not captured. PhonePe's official UPI Circle announcement includes process imagery/text; Google Pay's official help page links a demonstration video. Store listing and platform screenshot assets were not verified in this pass.

## Verified cross-product distinctions

UPI payment apps initiate bank-account payments through UPI; a wallet is a stored-value prepaid instrument and may be subject to separate KYC and usage rules. BHIM explicitly says it is not a wallet and transfers directly from a bank account. Amazon itself documents separate wallet-UPI and bank-UPI handles. Google Pay calls UPI Lite an on-device wallet balance with separate loading and transaction limits. [1] [2] [3]

Paytm Payments Bank restrictions must not be generalized to the Paytm app's UPI capability or to balances held at other banks. The RBI FAQ, dated 16 February 2024, says existing Paytm Payments Bank wallet funds could be spent/transferred up to balance, while top-ups and most new credits were barred after 15 March 2024; minimum-KYC wallet use was merchant-only. This is dated regulatory guidance, not proof of the current status of every Paytm wallet product. [4]

## PhonePe

**Operator and audience.** PhonePe Limited operates the PhonePe app as a third-party UPI application provider through sponsor PSP banks; NPCI owns and operates UPI. The company's UPI terms require an app account and a bank/payment account linked to the user's active mobile number. [5]

**Feature inventory and onboarding.** Official terms describe UPI, multiple bank/payment accounts and VPAs, choosing a primary VPA/default bank, merchant QR and online payments, P2P, recharges, bill payments and other PhonePe services. Registration may use the phone's mobile network to send an SMS for verification and bank-account linking. [5]

**QR, payment and UPI Circle flow.** Terms confirm paying merchant QR codes and online merchants. PhonePe's 15 April 2025 release says UPI Circle can be enabled from the home screen; a primary invites a secondary by scanning QR or entering UPI ID, the secondary accepts in PhonePe, and then selects the primary account as payment source. The primary can review requests, track secondary expenses, inspect records and delink access. The release does not detail all current merchant/payment steps or authorization modes. [5] [6]

**Account/history/rewards/security/settings/support.** Multiple accounts, default selection and payment account controls are documented. The cited UPI terms cover PIN/OTP confidentiality and user responsibility for checking recipient details. Detailed current navigation for transaction receipts/history, rewards, app lock, notification controls and support was not verified. [5]

**Strengths, weaknesses and FacePay lessons.** Evidenced strength: the delegated-payment announcement describes review, expense tracking, detailed circle records and revocation, useful models for shared/family access. Potential design burden (inference): account, VPA, SMS verification and consent concepts need plain-language explanations. No attributable independent usability study or current app review was verified, so comparative usability strengths/weaknesses remain unassessed. Feature eligibility and supported banks may vary; the terms state sponsor-bank and active-mobile requirements. [5] [6]

## Google Pay India

**Operator and audience.** Google Pay India resident terms identify Google India Digital Services Private Limited as service provider and specify India-resident terms, with teen use described as subject to parent/guardian permission. [7]

**Feature inventory and onboarding.** Official help describes UPI bank payments, UPI Lite, Pocket Money on UPI Circle, transaction history, bill payment, Autopay, recharge, RuPay credit card and Tap & Pay among its help topics. Its documented account recovery/setup sequence asks for language, 10-digit mobile number, permissions, Google account, app security selection, and bank account. [8] [9]

**UPI Lite and QR/payment flow.** Google says UPI Lite is an on-device wallet: setup is Profile picture → UPI Lite → amount → UPI PIN; balance top-up is capped at ₹5,000 in the cited article. Its cited help page states payments up to ₹1,000 each and up to ₹5,000 total per day, with no UPI PIN or identity verification for the Lite payment itself. Standard payment selection describes contact/business, amount, blue arrow and choosing UPI Lite. [8] Limits are as displayed in the accessed help page, dated/accessed 20 Dec 2026, and can change with NPCI/bank rules.

**Circle, history and receipt.** Pocket Money setup is profile → UPI Circle → Set up pocket money; primary chooses a contact or UPI ID, or scans secondary's Circle QR. The primary can choose a monthly limit (up to ₹15,000 per secondary per month in the page) or approve every payment. The source says up to five secondaries, a saved contact, registered Google Pay app, UPI ID/Circle QR and app lock are prerequisites; monthly-limit setup also requires relationship and government-ID details for bank verification. Transaction history is accessed by scrolling to “See transaction history” and opening an item; Google notes this history only includes transactions made through Google Pay, not all UPI/bank activity. [9] [10]

**Wallet/account, rewards, security, support.** UPI Lite balance is distinct from linked bank account funding. The cited sources mention screen lock or Google PIN during setup, app lock for Circle, and help-center contact. Rewards and comprehensive settings/notification controls were not verified here. [8] [9] [10]

**Strengths, weaknesses and FacePay lessons.** The explicit split between Lite and bank account, visible limits and clear history scope are useful patterns. Multiple account layers (bank, Lite and delegated Circle) risk confusion; make the funding source and ledger scope explicit. Eligibility includes supported bank/account, phone and app prerequisites; Circle has KYC identity checks in full-delegation setup. Direct app testing and attributable independent UX feedback were not available. [8] [9] [10]

## Paytm

**Operator/audience and feature boundary.** Paytm is a consumer payments app with distinct UPI, wallet and Paytm Payments Bank services. This pass verified the RBI's official Paytm Payments Bank FAQ, not a current comprehensive Paytm app manual. Keep bank-issued balance and wallet identity explicit in any comparison. [4]

**Verified wallet rules.** RBI's 16 Feb 2024 FAQ says wallet funds could be used, withdrawn or transferred up to the existing balance after 15 March 2024, while top-up/transfer-in and most incoming credits were prohibited; cashback/refunds could still credit. Minimum-KYC wallets could be used only for merchant payments. Full-KYC customers could close the wallet and transfer balance to another bank; minimum-KYC users could spend or request refund. [4]

**Payment/QR, onboarding, home/navigation, history, rewards, security/support.** Current Paytm app onboarding, bank linking, QR scan flow, receipts/history navigation, reward mechanics, support and notification/settings UX were not established from the sources retrieved. Do not infer these from the RBI wallet FAQ or marketing pages. The FAQ says merchant acceptance using Paytm QR/soundbox/POS linked to a non-Paytm Payments Bank account could continue after the restriction date; setups linked to Paytm Payments Bank needed alternative settlement arrangements. [4]

**Strength/weakness and FacePay lesson.** A core product lesson is to label UPI-from-bank, stored wallet, and regulated bank-account balances separately, show funding/settlement destination before confirmation, and explain which product a restriction affects. The operational downside of conflated Paytm brand/product terminology is an inference, not an independent UX finding. Current eligibility/platform limits beyond the historical RBI orders are unverified. [4]

## BHIM

**Operator/audience.** BHIM's official site identifies the app as developed by NPCI and describes it as a UPI payment interface. It targets direct interoperable bank payments. [11]

**Feature inventory and setup.** BHIM FAQ describes person-to-person payments, merchant web payments, QR scan, transaction history and account/IFSC transfer; it says BHIM is not a wallet. FAQ instructions say mobile verification can fail if SMS/network is unavailable, SMS charges/balance may matter, and switching apps during registration can expire the session. It advises selecting the SIM number registered with the bank, including dual-SIM users. [11] [12]

**Home/payment/account/history.** The official FAQ confirms QR payments and history, and its bank-account instructions give Bank Account → choose Make Default or Remove. Up to five accounts can be linked according to the FAQ. Setting/resetting UPI PIN requires linked debit-card details and OTP. It documents bank/IFSC transfer and UPI ID payments, but does not provide a full current home-screen map or receipt visual. [12]

**Rewards/security/support.** BHIM official site has an Offers section, but current reward eligibility and offer terms were not verified. FAQ describes app passcode, UPI PIN reset, transaction complaint via app, pending status follow-up and reversal guidance. Its FAQ currently states BHIM limits of ₹40,000 per transaction/day and 10 financial transactions per day, with a new-user first-24-hour limit; these are app/help-page statements and may be superseded by bank/NPCI rules. [12]

**Strengths, weaknesses and FacePay lessons.** Simple bank-first, wallet-free mental model and transparent account controls are useful. The SMS registration dependency, network/SMS failure and bank-specific unsupported account types are friction points explicitly acknowledged by BHIM. For FacePay: preflight SIM/bank eligibility, preserve registration state across app switching, and surface precise failure recovery rather than generic errors. Official FAQ states Android 5.0+ and iOS 9.0+; check current store requirements before implementation. [12]

## Amazon Pay India

**Operator/audience and feature inventory.** Amazon Pay is embedded in Amazon.in and supports Amazon Pay Balance, wallet, gift cards/vouchers and UPI. Amazon help says balance comprises Wallet + Gift Cards + Vouchers and its statement breaks these down. [13]

**Onboarding and wallet-UPI distinction.** Official Amazon help says wallet-UPI is set up in the Amazon mobile app, not desktop. The Amazon account mobile number must match the phone's Amazon app number; registration verifies the phone number using the SIM with that number. Amazon distinguishes wallet UPI handle `mobile#@amazonpay` from bank-linked Amazon Pay UPI `mobile#@apl`. The former debits/credits the wallet and does not require linking a bank; the latter uses the bank account. Small-account wallet UPI can receive but sending requires Full KYC. Amazon says Small PPI issuance was temporarily disabled from 1 June 2026. [13]

**Payment/account/history/rewards/security.** Wallet balance can be topped up through Add Money and statements can be checked through Amazon Pay statement. The cited help page covers wallet UPI, cash loading, limits, transfers, refunds, spend limits and account closure; its accessible extract confirms the account-security notice to avoid sharing OTP and to use Amazon Contact Us. Exact QR scan-and-pay flow, current rewards UX, UPI-bank-linking sequence, push notification controls and receipts UI were not verified. [13]

**Strengths, weaknesses and FacePay lessons.** The explicit handle and balance distinction prevents assuming every UPI payment draws on the same source. But parallel bank UPI and wallet UPI handles invite source confusion; show the exact account/wallet and post-payment balance at confirmation. KYC eligibility differs by wallet tier, and app-only signup is a platform limit. A direct SIM-to-bank-link flow for Amazon Pay bank UPI was not verified from the source used; the documented SIM verification above is specifically wallet-UPI onboarding. [13]

## CRED

**Operator/audience and verified scope.** CRED is a credit-focused consumer finance brand. This research pass did not retrieve accessible official CRED help documentation, current eligibility criteria, terms for CRED Coins/rewards, or a verifiable current store listing. Do not treat third-party articles or old reward descriptions as current product evidence.

**Onboarding, home, payments, wallet, history, rewards, security, settings and support.** Current flow details were not verified. CRED reward eligibility, redemption mechanics, UPI availability, credit-card bill payment, account-linking permissions, receipt/history and security controls remain open verification items.

**FacePay lesson and gaps.** Do not copy a “members-only” gate or a rewards mechanic without confirming current qualification rules and reward economics. No attributable independent UX evidence or current screenshot was verified. This profile is intentionally marked unverified rather than filling gaps with historical claims.

## Freecharge

**Operator/audience and verified scope.** Freecharge is included as an Indian payments/financial-services comparator, but this pass did not retrieve current official help material or directly accessible app screens.

**Onboarding, home, payment/QR, wallet/account, history, rewards, security, settings/support.** Current features and exact interactions were not verified. No specific claims about its wallet, UPI or rewards status should be used in a design decision until current official sources are checked.

**FacePay lesson and gaps.** No validated lesson beyond treating it as a candidate for follow-up competitive testing. Current operator details, eligibility, OS limits, credible attributable reviews, and store screenshot evidence remain unverified.

## Jupiter

**Operator/audience and verified scope.** Jupiter is included as a finance-app comparator. No current official help source or directly inspected app flow was available in this pass.

**Onboarding, home, UPI/QR, accounts, history, rewards, security, settings/support.** Current product feature inventory and interaction details remain unverified. No inference is made about its bank/UPI proposition, card products, or onboarding requirements.

**FacePay lesson and gaps.** Jupiter should be included in later hands-on benchmarking for finance-app navigation and account presentation, but there is no evidence here to recommend a specific pattern. Operator-specific terms, eligibility, platform limits and independent user feedback remain unverified.

## MobiKwik

**Operator/audience and verified scope.** MobiKwik is included as an Indian wallet/payments comparator. Official current help pages were not retrieved in this pass. A company RHP surfaced in search, but it does not verify present app UX, features or help flows. [14]

**Onboarding, home, UPI/QR, wallet/account, history, rewards, security, settings/support.** Current wallet-versus-UPI status, account setup, transaction flow and reward details are unverified. Do not reuse legacy wallet assumptions as current product facts.

**FacePay lesson and gaps.** This app is a useful candidate for wallet-versus-bank-source inspection, but the present evidence does not establish what features are active. Current platform, eligibility, support, independent feedback and screenshot evidence remain unverified.

## Evidence coverage and next verification boundary

Direct official evidence is strongest for Google Pay, BHIM, PhonePe and Amazon Pay. Paytm evidence is authoritative but narrow and dated to the 2024 RBI restrictions. CRED, Freecharge, Jupiter and MobiKwik need a second, hands-on/source pass before design decisions rely on them. No independent review is cited because search results did not yield attributable, credible app-UX feedback that could be verified in context. No app was directly installed or tested in this pass. URLs are direct primary-source pages; the Google UPI Circle help page itself links a demonstration video, and PhonePe's launch post provides illustrated setup steps. Store screenshot evidence was inaccessible/unverified.

## References

[1]: https://www.bhimupi.org.in/faq-s.html "BHIM App FAQs"
[2]: https://support.google.com/pay/india/answer/13327133?hl=en "Pay with UPI Lite on Google Pay"
[3]: https://www.amazon.in/gp/help/customer/display.html?nodeId=202135170 "Amazon Pay Wallet FAQs"
[4]: https://rbi.org.in/scripts/FAQView.aspx?Id=164 "RBI FAQ on Paytm Payments Bank restrictions"
[5]: https://www.phonepe.com/terms-conditions/upi/ "Terms of Use of PhonePe UPI"
[6]: https://www.phonepe.com/press/phonepe-goes-live-with-upi-circle/ "PhonePe goes live with UPI Circle"
[7]: https://pay.google.com/intl/en_in/about/terms/ "Google Pay Terms of Service for India Residents"
[8]: https://support.google.com/pay/india/answer/13327133?hl=en "Pay with UPI Lite on Google Pay"
[9]: https://support.google.com/pay/india/answer/15128460?hl=en "Pocket Money on UPI Circle"
[10]: https://support.google.com/pay/india/answer/7430307?hl=en "View your transaction history"
[11]: https://www.bhimupi.org.in/about-bhim.html "About BHIM"
[12]: https://www.bhimupi.org.in/faq-s.html "BHIM App FAQs"
[13]: https://www.amazon.in/gp/help/customer/display.html?nodeId=202135170 "Amazon Pay Wallet FAQs"
[14]: https://www.sbicaps.com/wp-content/uploads/2023/12/ONE-MOBIKWIK-SYSTEMS-LIMITED-RHP.pdf "One MobiKwik Systems Limited RHP"
