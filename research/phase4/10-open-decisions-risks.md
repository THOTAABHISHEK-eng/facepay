# FacePay Phase 4 — Open decisions and unresolved risks

## Decisions required before implementation

| Decision | Recommended default | Owner/evidence needed |
|---|---|---|
| Contact verification | Keep current email/password baseline unless OTP is explicitly required; if OTP is required, implement it as onboarding verification only | Product owner plus Supabase/Auth configuration review |
| Payment status model | Add explicit intent and processing states rather than stretching `pending/success/failed` | Backend review and migration plan |
| Merchant QR | Implement only after payload, expiry, one-use and status semantics are written | Product and backend |
| Face matching | Exclude from P0 authorization; retain only as an opt-in demo or bounded recipient experiment | Security/privacy review and usability evidence |
| Biometric retention | Store no raw media; define template deletion and backup expiry before enrollment ships | Privacy/legal review |
| Admin actions | Read-only investigation first; defer suspension, refund, role changes and ledger correction | Named operations owner and approval policy |
| Receive flow | Build only if the server can generate a valid personal receive identifier and incoming ledger path | Product/backend |
| Support channel | Provide contextual help and stable references; do not promise live support until a channel exists | Product/operations |
| Analytics and rewards | Defer until core payments, transaction metadata and non-cash rules are stable | Product decision |

## Unresolved technical risks

**Role escalation risk:** The reviewed profile policy appears to permit self-row updates, and role is a mutable column. Until field-level restrictions and trusted role provisioning are tested, the admin surface must not be considered protected.

**Client authorization risk:** Current transfer parameters include face confidence and gesture flags supplied by the client. These values cannot establish authorization. Payment must be bound to a server-created intent and one-time challenge.

**Idempotency race and ownership risk:** The current lookup is global and occurs before caller validation. A scoped key and authenticated-first ordering are required. Concurrency tests are mandatory.

**Biometric privacy risk:** A stored embedding is sensitive data. The current column name does not prove encryption, deletion coverage or restricted access. Face enrollment should remain optional and can be deferred if the lifecycle cannot be explained precisely.

**Status ambiguity risk:** Existing SQL status values do not cover the product’s intended processing, cancelled, expired and unknown states. Mapping must be settled before receipt and retry UI are implemented.

**QR protocol risk:** A visually generated code without a server-owned request, expiry and one-use rule can create duplicate or forged requests. QR work should wait for the collection contract.

**Performance risk:** Camera inference performance, memory, thermal behavior and browser compatibility were not measured. The app must not promise a frame rate or universal device support before benchmarking.

**Privacy and minors risk:** A student or classroom audience may include minors. Biometric collection requires a specific privacy and age/guardian review. The non-biometric route is the safe default.

**Regulatory perimeter risk:** Expanding FPC beyond a closed simulation could change the payment and stored-value analysis. Do not add real rails, redemption, cash-out or third-party settlement in this project phase.

## Evidence gaps

The prior competitor work is mainly based on official written flows and listing claims. It does not establish competitor screen layouts, current error states, accessibility behavior or a visual ranking. Phase 5 should validate FacePay itself through runtime screenshots, device testing and moderated tasks rather than infer additional UI from uninspected competitor pixels.

The repository audit did not prove that the current app’s runtime screens, server session behavior, complete dashboard controls or recovery flows work as the route names imply. Phase 5 must test those paths directly and mark any mismatch as implementation work.

## Release blockers

Do not release a Phase 5 build if a customer can promote itself to admin, submit a duplicate debit, retry an unknown transfer blindly, access another user’s biometric record, or complete an essential flow only through a camera. Do not release copy that calls the current blink heuristic liveness, calls hand landmarks palm identity, or calls FPC real money.