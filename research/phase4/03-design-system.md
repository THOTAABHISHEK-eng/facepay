# FacePay Phase 4 — Design system specification

## Direction decision

Choose **Calm Trust** as the primary direction. It fits a simulated wallet because it keeps amount, identity and status legible. Warm Night may be an optional dark theme, but it must not become a neon biometric identity. The supplied direction images are conceptual mockups, not screenshots.

## Tokens

| Category | Token | Value |
|---|---|---|
| Ink | `ink-900` | `#10253F` |
| Action | `blue-600` | `#2563EB` |
| Secondary safe/info | `teal-700` | `#0F766E` |
| Surface | `surface-50` | `#F7F8FA` |
| Card | `white` | `#FFFFFF` |
| Border | `slate-200` | `#D8DEE8` |
| Success | `green-700` | `#15803D` |
| Warning/pending | `amber-700` | `#B45309` |
| Error | `red-700` | `#B91C1C` |
| Info | `sky-700` | `#0369A1` |

Status always includes a word and icon. Never use green alone to imply money moved.

## Typography and spacing

Use Inter or a system sans stack. Body text is 16px with 1.5 line height. Dense metadata is 14px. Page titles are 28–32px. Section titles are 20–24px. Amounts use 28–40px tabular numerals and the `FPC` unit remains visible. Use a 4px base spacing scale: 4, 8, 12, 16, 24, 32, 40, 48.

Use 12–16px card radius, 1px borders and restrained shadows. Keep forms at 420–560px readable width. Keep receipts and review panels narrow and focused.

## Layout and breakpoints

- Under 640px: one column, customer bottom navigation, stacked cards, bottom sheets.
- 640–1023px: two-column content where useful, collapsible navigation.
- 1024px and above: persistent merchant/admin rail, centered customer content, responsive tables.
- 1280px and above: optional secondary detail column, never at the cost of review readability.

## Components

`AppShell`, `RoleShell`, `PrimaryNavigation`, `BalanceSourceCard`, `AmountField`, `RecipientMerchantSummary`, `PaymentReview`, `FaceAuthorizationPanel`, `GestureChoice`, `ConsentDisclosure`, `TransactionStatusBadge`, `StatusTimeline`, `TransactionRow`, `ReceiptDetail`, `FilterBar`, `ResponsiveDataList`, `InlineError`, `LoadingSkeleton`, `Dialog`, `BottomSheet`, `SupportEntry` and `ValidationSummary` are the shared component vocabulary.

Buttons use solid blue for the primary action, outline for secondary actions, and isolated red only for destructive actions. All touch targets are at least 44px. Dialogs trap focus, support Escape, and state their consequence in the title.

## Copy rules

Use `Review payment`, `Confirm and pay`, `Check status`, `Use another method`, `Show receive code`, and `View receipt`. Avoid `instant`, `secure biometric`, `liveness confirmed`, `palm verified`, `guaranteed`, `real funds`, and `settled` unless the implementation proves the claim.

The persistent label is `Simulated FPC — no cash value`. Face status examples are `Face centered`, `Blink detected`, and `Face interaction unavailable`. Gesture status examples are `Gesture detected` and `Hand pose detected`.

## Accessibility and motion

Meet keyboard operation, screen-reader names, focus visibility, text resizing, contrast, reduced motion and non-color status requirements. Camera and gesture paths must expose text instructions and a non-camera alternative. Announce only meaningful status changes. Do not use an animated face frame as evidence of security.

## Conceptual screen set

The six requested concepts are: Landing, Customer Home, Payment Review, Payment Result/Receipt, Merchant Overview and Admin Overview. They should share the same warm-white surface, navy hierarchy, blue primary action, visible simulated-FPC badge and plain status language. The concepts are specifications for implementation, not runtime screenshots.

## Visual QA checklist

Check contrast in light and dark themes, long names, large text, 320px width, keyboard focus, screen-reader order, pending/error states, reduced motion, and camera-denied fallback before calling the design system complete.