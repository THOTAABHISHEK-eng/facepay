# FacePay Phase 4 — User journey diagrams

These diagrams describe proposed product behavior. Existing route names are shown where the repository verified them.

## Customer onboarding

```mermaid
flowchart TD
 A[Landing] --> B[Choose Customer]
 B --> C[Create account]
 C --> D{Contact verification approved?}
 D -- No --> E[Show retry, expiry or recovery]
 E --> D
 D -- Yes --> F[Gesture preference, optional]
 F --> G{Face demo opt-in?}
 G -- Skip --> H[Customer Home]
 G -- Enroll --> I[Consent and camera permission]
 I --> J{Capture available?}
 J -- No --> K[Explain failure and continue without face]
 K --> H
 J -- Yes --> L[Save demo enrollment]
 L --> H
```

## Customer P2P payment

```mermaid
flowchart TD
 A[Home] --> B[Pay > Person]
 B --> C[Select recipient]
 C --> D{Recipient found and allowed?}
 D -- No --> E[No match; edit search]
 E --> C
 D -- Yes --> F[Enter amount and note]
 F --> G{Valid positive FPC amount?}
 G -- No --> F
 G -- Yes --> H[Server creates payment intent]
 H --> I[Review recipient, amount, source, balance after]
 I --> J{User decision}
 J -- Edit --> F
 J -- Cancel --> K[Cancelled intent]
 J -- Confirm --> L{Optional face demo?}
 L -- No --> M[Server authorization]
 L -- Yes --> N[Face interaction]
 N --> O{Camera or cue unavailable?}
 O -- Yes --> P[Use another method]
 P --> M
 O -- No --> M
 M --> Q{Server result}
 Q -- Completed --> R[Receipt]
 Q -- Processing --> S[Status lookup; block duplicate]
 Q -- Failed --> T[Reason and new attempt]
```

## Merchant collection

```mermaid
flowchart TD
 A[Merchant Overview] --> B[Create collection]
 B --> C[Enter amount, note, expiry]
 C --> D{Valid request?}
 D -- No --> C
 D -- Yes --> E[Server creates request]
 E --> F[Present QR or request code]
 F --> G{Customer scans or enters code}
 G --> H[Customer sees merchant and amount]
 H --> I{Customer confirms?}
 I -- No --> J[Cancelled request]
 I -- Yes --> K[Server processes one intent]
 K --> L{Status}
 L -- Completed --> M[Merchant receipt and transaction]
 L -- Processing --> N[Refresh status; no inference]
 L -- Failed --> O[Failure reason]
 L -- Expired --> P[New request]
```

## Admin investigation

```mermaid
flowchart TD
 A[Admin login] --> B{Server role check}
 B -- Fail --> C[Denied and logged]
 B -- Pass --> D[Operations overview]
 D --> E[Search transaction or account]
 E --> F[Open least-data detail]
 F --> G[Inspect intent, transaction, ledger and audit references]
 G --> H{Approved privileged action?}
 H -- No --> I[Read-only result]
 H -- Yes --> J[Permission, reason and approval check]
 J --> K{Authorized?}
 K -- No --> L[Forbidden; audit outcome]
 K -- Yes --> M[Apply explicit action and append audit event]
```

## Failure rules

- Recipient missing: show no match and preserve entered search; never reveal unrelated account existence.
- Invalid amount: field error, no intent creation.
- Insufficient balance: explain current simulated balance and return to edit; no ledger write.
- User cancel: mark the intent cancelled if it exists.
- Face failure or camera denial: offer standard authorization without losing the reviewed intent.
- Network disconnect or timeout: show unknown/processing and query status using the same intent and idempotency key.
- Pending: show last update and disable duplicate submit.
- Retry: create a new intent only after the server confirms the original is terminal.
- Duplicate submit: return the original transaction reference for the same payer, operation and idempotency key.
- QR duplicate scan: resolve the request once; show already completed, cancelled or expired rather than creating a second charge.

## Success measures

Measure verified account completion, first and repeat successful payment, wrong-recipient cancellation, pending-to-terminal resolution, duplicate prevention, fallback use, merchant reconciliation, accessibility task completion and whether users can state who was paid, how much, from which source and with what status.