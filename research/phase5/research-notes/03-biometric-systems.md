# Biometric payment and authentication systems

FacePay can credibly present webcam face matching and hand-landmark interaction as a local prototype interaction layer. It cannot claim payment-grade biometric security, liveness, anti-spoofing, encrypted biometric vaults, tokenization, or regulated authentication without additional systems and independent testing.

## Evidence by system

| System | Modality and documented flow | Security / privacy claim type | Consent, fallback, and failure UX evidence | FacePay relevance |
|---|---|---|---|---|
| **Amazon One** | Palm recognition uses the palm and underlying vein structure to create a numerical “palm signature.” Users can pre-enroll online with a card, Amazon account, and mobile number, then finish on a device; in-store enrollment is also documented. At checkout, the user hovers a palm over the reader. [1] | **Official marketing claim:** raw palm images are not used for identity matching; customer palm data is safeguarded in AWS; devices have multiple controls and tamper detection. Amazon says the signature cannot be replicated, but this is not an independent security evaluation. [1] | Enrollment is voluntary in Amazon’s related Whole Foods launch material, with payment and loyalty linking presented as choices. The fetched page documents enrollment and use but does not specify a user-visible retry, decline, or alternate-payment screen. [1] | The “enroll → present → match → pay” structure is a useful interaction reference. FacePay should not borrow the claim that a webcam face template cannot be replicated, or imply vein sensing when it only uses RGB webcam frames. |
| **Payface** | Mastercard’s official case study documents a PayFace pilot at St. Marche in Brazil. The app collected consent, stored a payment card, and captured a selfie. The facial image was converted to an encrypted digital file stored with other personal data on PayFace servers. At POS, the customer confirmed the amount and looked at a camera; the live image was matched to the enrollment image. [2] | **Documented pilot architecture:** app enrollment, server-stored encrypted facial file, POS capture, and Mastercard network tokenization. The case study reports zero false positives and disputes during that pilot, but that is a pilot result, not a general accuracy or security guarantee. [2] | Consent is explicitly part of enrollment. Amount confirmation before looking at the camera is a strong payment-specific consent cue. The case study does not document the retry limit, mismatch messaging, or alternate tender behavior. [2] | FacePay can use “confirm amount before camera check” as a safer prototype pattern. It should label its result as a demo match, not “payment authorized,” unless a real payment processor and server-side controls exist. |
| **PayEye** | A 2024 industry report describes Mastercard’s Poland pilot with Empik and PayEye. Customers paid by looking at an eyePOS terminal; the terminal combined iris and facial biometrics. The report identifies the modality and pilot locations, but it is not an official PayEye technical specification. [3] | **Reported product/pilot description:** eyePOS combines iris and face recognition. The fetched source does not establish liveness method, template storage, error rates, or independent certification. | The report does not document enrollment screens, explicit consent copy, retries, fallback tender, or failure recovery. | Do not describe FacePay as eye, iris, or gaze authentication. MediaPipe hand landmarks can support a hand gesture, not palm-vein or iris verification. |
| **KEYO** | KEYO’s official page documents palm-print plus palm-vein identification using IR and RGB data. Enrollment captures and encrypts millions of data points and transforms them into a Palm ID; identification is a wave over a scanner. KEYO lists payments, loyalty, access, check-in, and ticketing. [4] | **Official marketing claim:** “highly accurate and secure,” “low FAR and FRR,” “advanced encryption,” and a privacy-forward ID Vault with 1:N matching. The pages do not give the actual FAR/FRR values, threat model, audit report, or certification. [4] [5] | The official flow shows account creation, palm enrollment, and waving to identify. The fetched pages do not document consent wording, retry limits, decline UX, or a fallback payment method. The product page says users can manage payment methods through a mobile app and admins can manage devices. [5] | FacePay has neither IR palm-vein capture nor a 1:N biometric vault. It can model the enrollment state machine and device/account management, but must not copy KEYO’s security language. |
| **Wink** | A January 2026 industry report describes Wink’s Clover integration as supporting face, palm, and voice modalities, with device intelligence for payments, fraud prevention, and identity-linked experiences. It reports support across Clover Station Duo, Mini, Flex, and Kiosk. [6] | **Reported company claim:** a secure token vault manages biometric profiles and sensitive biometric data is not stored alongside payment credentials. The source is an industry report citing company/partner announcements, not an independent audit. | The report mentions identity, loyalty enrollment, age-restricted commerce, and reduced manual ID checks. It does not document consumer enrollment screens, consent copy, retry behavior, or payment fallback. | FacePay should avoid “multimodal,” “voice,” “age verification,” or “fraud prevention” claims unless those capabilities are actually implemented and evaluated. |
| **Mastercard Biometric Checkout Program** | Mastercard’s official developer documentation says consumers enroll payment credentials and face or palm biometrics in-store or at home through a merchant or provider app. At checkout they wave over a reader or smile into a camera; a match triggers processing with a tokenized payment credential and issuer approval. [7] | **Official program requirements:** accreditation, security and biometric-performance testing, privacy by design, PCI-DSS compliance, and tokenization. Mastercard says it does not collect or process personal data in the program; providers and merchants operate the biometric layer. [7] The PayFace case study adds GDPR-level privacy requirements and network tokenization. [2] | Enrollment can occur in-store or at home. The official flow documents issuer approval behind the scenes, but not an end-user mismatch/retry or alternate tender UI. The program page acknowledges the ecosystem is still fragmented and proprietary. [7] | FacePay can borrow the separation between biometric match and payment authorization as a conceptual architecture. A local webcam match alone is not Mastercard-style checkout and does not provide issuer approval or tokenization. |

## Device biometrics and established fallback patterns

Apple’s LocalAuthentication documentation says the system can show a fallback button after biometric failure, allowing the user to use the device passcode or password. The fallback can be hidden by the app, but the documented default is a clear alternate path such as “Use Passcode.” [8]

Android’s official biometric guide distinguishes Class 3 (`BIOMETRIC_STRONG`), Class 2 (`BIOMETRIC_WEAK`), and device credentials. Apps can allow a strong biometric or PIN/pattern/password, check whether hardware or enrollment is available, identify which method succeeded, and use a system-provided prompt. Android’s examples include explicit “Use account password” fallback and separate callbacks for error, success, and failed attempts. [9]

FIDO explains that passkeys use public-key cryptography. The local biometric, PIN, or pattern unlocks a credential on the user’s device; biometric information stays on the device and the remote service receives an assurance that the local check succeeded. [10] This is materially different from FacePay’s webcam model, where the application itself receives camera frames and performs computer-vision inference.

## Security guidance that limits product claims

NIST defines presentation attacks as presenting an artifact or human characteristic to interfere with a biometric capture subsystem. Examples include printed photos, replayed face videos, gummy fingers, iris photos, and contact lenses. NIST’s FATE PAD work evaluates passive software-based presentation-attack detection on conventional 2D imagery and reports that attack instruments are varied and not fully known. [11]

NIST SP 800-63B treats biometrics as part of an authentication process rather than a standalone replacement for an authenticator. Its stronger assurance levels require additional factors and, at the highest level, a non-exportable public-key credential. [12] This supports describing FacePay’s webcam check as a prototype recognition signal or interaction demo rather than a high-assurance authenticator.

## Realistic FacePay claims and UX implications

- **Supported by the described stack:** “FacePay detects a face in the webcam,” “FacePay compares a live face embedding with a locally configured reference,” and “FacePay uses hand landmarks to recognize a supported gesture.” These are implementation-level claims, not payment-security claims.
- **Do not claim:** liveness detection, presentation-attack resistance, anti-spoofing, demographic fairness, identity proofing, palm-vein recognition, iris recognition, encrypted biometric storage, tokenization, PCI compliance, issuer approval, or guaranteed false-positive/false-rejection rates unless separately implemented and tested.
- **Use explicit consent:** explain camera access, what is captured, whether a template/reference is stored, where it is processed, and how to delete it. Make enrollment opt-in and separate it from any payment or loyalty permission.
- **Design for failure:** show camera unavailable, face not detected, low-quality frame, mismatch, and timeout as distinct states. Give the user a retry path and a non-biometric fallback such as manual confirmation or a simulated payment method.
- **Require active confirmation before a simulated payment:** show merchant, amount, and the action that will occur. Then request the face check. A match should lead to “identity check passed” or “demo payment approved” only if the demo has no real payment rail.
- **Keep the modality honest:** call the hand interaction a gesture or hand-presence signal. MediaPipe hand landmarks do not establish palm identity, palm veins, or a person’s payment credential.
- **Prefer device biometrics for real authentication:** where FacePay becomes a real account-authentication product, WebAuthn/passkeys or native device biometric APIs provide a stronger model because the device keeps biometric data local and returns a cryptographic result. [9] [10]

## Visual references

The following sources contain product-flow imagery or interface/terminal references that can inform a redesign. They are references to observed source material, not evidence that FacePay has the same hardware or capabilities.

- Amazon One device and palm-hover flow: [1]
- Mastercard biometric checkout enrollment and POS flow diagrams: [7]
- PayFace app enrollment and POS camera sequence in the case study: [2]
- KEYO scanner, account/enrollment, and palm-wave flow: [4] [5]
- Android system biometric prompt example: [9]

## Gaps and unresolved questions

- PayEye’s official technical documentation, consent language, enrollment UX, fallback behavior, liveness method, storage model, and independent performance data were not established in the sources used here.
- Wink’s official technical documentation and consumer-facing enrollment/failure UX were not established; the modality and token-vault statements above come from an industry report that cites partner/company announcements.
- Amazon One’s fetched official page does not specify retry limits, mismatch messaging, alternate tender UX, or independent biometric performance results.
- KEYO publishes security and FAR/FRR claims without the numeric rates, test population, test protocol, threat model, or independent certification on the fetched pages.
- The cited Mastercard and PayFace pilot results are bounded to the reported pilots. They do not establish general security, accuracy, adoption, or fairness for all merchants or populations.
- A webcam RGB face matcher and MediaPipe hand landmarks do not provide the dedicated sensors, secure enclave, presentation-attack detection, payment tokenization, or issuer controls described in the strongest commercial systems.

## References

[1]: https://www.aboutamazon.com/news/retail/amazon-one-whole-foods-market-palm-scanning "Amazon One at Whole Foods Market"
[2]: https://www.mastercard.com/businessoutcomes/files/01_protect_build_trust/MCS-MABCOPayFaceStMarcheExternalCaseStudyGLOBALMay23.pdf "Mastercard Biometric Checkout Program: PayFace and St. Marche case study"
[3]: https://idtechwire.com/identity-news-digest-june-11-2024/ "Identity News Digest: Mastercard brings Biometric Checkout Program to Europe"
[4]: https://keyo.com/biometric-palm-identification "KEYO palm identification"
[5]: https://keyo.com/product "KEYO Identity Platform"
[6]: https://idtechwire.com/clover-and-wink-partner-to-bring-multimodal-biometric-payments-to-point-of-sale/ "Clover and Wink partner for multimodal biometric payments"
[7]: https://developer.mastercard.com/blog/biometric-checkout/ "Mastercard: Bringing Biometric Checkout to Life"
[8]: https://developer.apple.com/documentation/localauthentication/lacontext/localizedfallbacktitle "Apple LocalAuthentication fallback title"
[9]: https://developer.android.com/identity/sign-in/biometric-auth "Android: Show a biometric authentication dialog"
[10]: https://fidoalliance.org/passkeys/ "FIDO Alliance passkeys"
[11]: https://pages.nist.gov/frvt/html/frvt_pad.html "NIST Face Analysis Technology Evaluation: Presentation Attack Detection"
[12]: https://pages.nist.gov/800-63-4/sp800-63b.html "NIST SP 800-63B Digital Identity Guidelines"
