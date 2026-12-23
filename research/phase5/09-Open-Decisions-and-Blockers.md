# FacePay Phase 5 — Open decisions and blockers

| Question | Why it matters | Options | Recommendation | Impact | Approval |
|---|---|---|---|---|---|
| Is contact OTP required? | Changes onboarding and provider dependency | Keep email/password; add email OTP; add SMS OTP | Keep current baseline unless product explicitly requires OTP | M3/Auth configuration | Product approval |
| What exact payment statuses ship? | Drives schema, receipt and retry behavior | Minimal pending/success/failed; full intent state model | Full model with processing/unknown/expired/cancelled | M1/M2 migrations | Developer/backend approval |
| Should face matching remain? | 1:N search creates privacy and false-match risk | Remove; demo-only; bounded recipient discovery | Demo-only, never payment authorization | M4/M7 | Security/privacy approval |
| What data is retained for face demo? | Templates are sensitive and irreversible | No storage; encrypted template; local-only | Defer or use explicit versioned retention/deletion policy | M3/M7 | Privacy/legal approval |
| What merchant code protocol ships? | QR without server ownership is forgeable | No QR; opaque request code; signed/expiring QR | Opaque one-use server request | M2/M5 | Product/backend approval |
| Are refunds/suspensions allowed? | High-impact admin and ledger mutation | Defer; audited correction/refund; dual approval | Defer from first implementation | M6 | Operations approval |
| What support channel exists? | Receipt needs a real next step | In-app reference only; email; ticket system | Stable contextual reference; no unsupported live-support promise | M4/M6 | Product approval |
| Does the app need rewards/analytics? | Adds scope and can imply real financial insight | Defer; FPC-only summaries; rewards | Defer until core flow passes | M8 | Product approval |
| Is the requested repository path authoritative? | `C:\Users\ABHI\Desktop\facepay` is absent | Use active workspace; locate another repo; stop | Use active workspace and record mismatch | All milestones | Developer confirmation if another repo exists |

## Current blockers

The requested path mismatch is documented. No prior Phase 5 reports were present. Runtime, deployed Supabase and executed-test evidence are absent from this research pass. The architecture cannot be signed off until M1/M2 security and payment tests run. Optional biometric work is blocked on consent, deletion, terminology and fallback decisions.

Do not silently resolve high-impact questions during implementation. Record the decision, owner, date, affected files/migrations and test changes.