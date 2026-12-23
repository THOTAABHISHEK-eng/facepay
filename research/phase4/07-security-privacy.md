# FacePay Phase 4 — Security and privacy requirements

The items below are based on reviewed source and SQL. A requirement is not a claim that the current implementation is safe.

| Issue | Current evidence | Risk | Required correction | Verification test |
|---|---|---|---|---|
| Self-promotion to admin | `profiles` permits self-row update; role is a column in the reviewed SQL | Customer may become admin | Server-provision role; field allowlist; deny client role updates; test trigger/RLS | Customer A attempts role update and admin route/RPC; request fails and event is recorded |
| Client-trusted biometric flags | Transfer RPC accepts `face_match_confidence` and `gesture_verified` | Modified client can claim verification | Remove from authorization decision; use server intent/challenge; keep signals informational | Direct RPC call with false flags cannot bypass payment policy |
| Payment controlled by browser | Current dashboard orchestrates camera and payment; browser is user-controlled | Amount, recipient or confirmation can be altered | Server-created immutable intent and server-side checks | Tamper request body and intent snapshot; server rejects mismatch |
| Global idempotency scope | Current RPC checks global key before caller validation | Information leak and incorrect ownership semantics | Authenticate first; scope key to payer and operation | Same key across users does not return another user's result |
| Face 1:N matching | `match_face_embedding` searches current enrollments and returns names/IDs/similarity | Enumeration, false match and privacy exposure | Restrict purpose, rate-limit, minimize fields; never use for debit | Repeated and cross-role searches are denied or bounded; scores absent from UI |
| Biometric storage | `protected_embedding` is stored; name does not prove encryption | Sensitive template exposure and irreversible harm | Minimize, encrypt/key-separate, restrict function access, delete retired copies and backups per policy | Unauthorized role cannot select template; deletion removes active/retired rows and records outcome |
| Session/recovery | Server Supabase helper and recovery path need verification | Session confusion or biometric-only lockout | Verify SSR cookies, secure refresh, independent password recovery and revoke | Expired/revoked session cannot access protected data; recovery works without camera |
| Admin overexposure | Admin dashboard queries broad profiles and transactions | Excess personal data access | Least-data views, audit access, no raw biometric data | Admin query returns approved columns only |
| Logging | Proposed but not yet fully defined | Tokens, OTPs, embeddings or camera data may leak | Structured logs with correlation ID; explicit secret exclusion | Log inspection contains no secret, OTP, embedding or frame |
| Minor and consent risk | Prototype may be used by students; biometric opt-in is not separate today | Inadequate consent and age safeguards | Prefer no-face route; obtain legal/privacy review before biometric deployment; version consent | User can skip, revoke and delete; consent version is recorded |

## Privacy requirements

Explain purpose, modality, capture, processing location, storage, retention and deletion in plain language before opt-in. Do not store raw camera frames by default. Separate biometric consent from account creation. Withdrawal must disable the feature and invoke deletion of active and retired templates, with backup expiry defined by policy. Keep payment/account records separately from biometric data.

FPC remains fictional and non-redeemable. Do not collect Aadhaar or represent webcam matching as government identity verification. Recheck applicable Indian privacy and payment perimeter requirements before any external deployment.

## Threat handling

Printed images, replay, virtual cameras, modified JavaScript, false matches and endpoint compromise remain possible for webcam signals. The system must not place real value behind those signals. Use them only for optional demonstration, maintain a conventional path and measure false accepts/rejects before any stronger claim.

## Security acceptance gate

Phase 5 cannot call the product secure, production-ready, liveness-capable or biometric-authorized until role boundaries, server authorization, intent binding, scoped idempotency, RLS, session recovery, data deletion and tests pass. The correct product language before that gate is `optional face interaction demo`.