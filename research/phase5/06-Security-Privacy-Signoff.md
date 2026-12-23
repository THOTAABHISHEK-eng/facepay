# FacePay Phase 5 — Security and privacy sign-off

This is a readiness gate, not a claim that current code passes it.

| Severity | Finding | Evidence | Required sign-off test |
|---|---|---|---|
| Critical | Client can influence payment authorization fields | `transfer_fpc` accepts face confidence and gesture flags; dashboard supplies them | Direct RPC/body tampering cannot bypass server policy |
| Critical | Potential self-promotion to admin | Profile self-update policy; role column is mutable | Customer update of role/status fails; non-admin server access denied |
| Critical | Duplicate/replay risk | Global idempotency lookup occurs before caller validation | Same scoped key yields one result; cross-user reuse is denied; concurrent transfers safe |
| High | Payment flow requires camera/biometric path | Dashboard blocks without face and requires gesture/palm/face | Customer completes payment with standard path and camera denied |
| High | Biometric claims overstate implementation | FaceScanner renders `Liveness confirmed`; palm scanner is landmark pose | Copy and APIs describe observation only; no debit depends on it |
| High | 1:N face search exposes identity/similarity | `match_face_embedding` returns names, IDs and similarity | Rate limits, minimal fields and no ordinary score exposure |
| High | Session boundary unverified | `createServerSupa` cookie getter returns undefined | SSR/session tests prove protected route behavior or document safe alternative |
| High | Sensitive template access | `face_enrollments` stores embeddings; admin select policy exists | Raw templates unavailable to ordinary roles; deletion covers active/retired records |
| Medium | Broad admin data reads | Admin dashboard queries profiles and transactions client-side | Least-data server query and audit access |
| Medium | Status ambiguity | Existing transaction values are pending/success/failed | Timeout, pending, expired, cancelled and unknown tests map safely |
| Medium | Secret/log leakage | No complete logging contract verified | Logs contain no tokens, passwords, OTPs, embeddings or camera media |

## Privacy requirements

Face enrollment is explicit opt-in. Explain purpose, data type, processing/storage, retention and deletion before camera permission. Store no raw camera media by default. Provide skip, revoke and deletion controls. Keep biometric records separate from ledger records. Assess minors and Indian privacy obligations before deployment beyond a classroom demonstration.

## Sign-off rule

No release or feature expansion is approved while any Critical item is open. High items must be resolved before optional biometric work. Medium items must have an owner and test plan before release. Never describe face, blink or gesture detection as certified identity verification or secure financial authorization.