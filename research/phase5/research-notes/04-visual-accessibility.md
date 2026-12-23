# Fintech visual and accessibility patterns

FacePay should use a restrained, information-first visual system: strong text hierarchy, semantic status treatment, task-oriented navigation, explicit table structure, and responsive layouts that preserve payment meaning rather than merely shrinking desktop screens. The standards and design systems below provide documented rules; product-page observations are labeled separately.

## Documented guidance from standards and design systems

### Color, typography, focus, motion, and targets

- **Documented standard — WCAG 2.2:** Text must remain readable at the applicable contrast thresholds, text must be resizable to 200% without loss of content or functionality, keyboard focus must be visible, and status messages must be programmatically exposed without moving focus. WCAG 2.2 also defines a Level AA minimum pointer target of 24 × 24 CSS pixels and a Level AAA enhanced target of 44 × 44 CSS pixels. [1]
- **Documented standard — motion:** WCAG 2.2 says interaction-triggered animation can be disabled unless the motion is essential to the function or information being conveyed. This supports short, non-essential transitions and a reduced-motion mode for FacePay. [1]
- **Documented design-system direction — Material 3:** Material describes accessibility as a product-team practice that includes users with different disabilities, literacy, geography, technology proficiency, and other lived experiences. This supports testing wallet, merchant, and admin journeys with varied input and comprehension needs instead of treating accessibility as a final visual audit. [2]
- **Recommendation for FacePay:** Define semantic color roles rather than assigning meaning directly to hue. Pair success, pending, failed, reversed, and review states with text labels and icons or other non-color cues. Keep primary transaction amounts and action labels in a readable type scale, and preserve user text scaling.

### Navigation and responsive behavior

- **Documented design-system pattern — GOV.UK:** GOV.UK separates global identity from service navigation. Its guidance says service name and navigation should use the service-navigation component rather than being added to the global header. The pattern is intended to help people know where they are and move around a service consistently. [3]
- **Documented design-system pattern — Material 3:** Material recommends window-size classes and distinct layouts for compact (<600dp), medium (600–839dp), expanded (840–1199dp), large (1200–1599dp), and extra-large (1600dp+) windows. It recommends starting from canonical layouts and adapting pane structure to available space. [4]
- **Recommendation for FacePay:** Use a stable product header and role-specific navigation. On mobile, prioritize a small set of wallet or merchant tasks in bottom navigation or a compact menu; on wider screens, expose persistent navigation and preserve context with page titles, breadcrumbs where needed, and clear active-state styling. Do not simply compress a dense admin sidebar and transaction table into a narrow viewport.

### Cards and summary surfaces

- **Documented design-system direction — Carbon:** Carbon describes reusable color, type, spacing, grid, motion, theming, and accessibility tokens as foundations for consistent interfaces. Its component model is a useful reference for a tokenized FacePay visual system rather than page-by-page styling. [5]
- **Recommendation for FacePay:** Use cards for bounded summaries such as available balance, pending amount, settlement amount, or a short exception queue. Keep each card focused on one decision and include a clear label, value, time/context, and link or action. Avoid using cards as containers for every row of a transaction ledger; a structured table or list is easier to scan and compare.

### Tables, filters, and admin operations

- **Documented design-system pattern — GOV.UK:** Tables are for comparing information in rows and columns, not for page layout. GOV.UK recommends captions, column and row headers, `scope` attributes for assistive technology, right-aligned numbers, and splitting large data across tables or pages when possible. [6]
- **Documented design-system pattern — Carbon:** Carbon’s data table supports sorting, expandable rows, selection, batch actions, a toolbar for search/filter/settings/export, and simple or advanced pagination. Carbon says hover can help scanning even when rows are not interactive; sorted state should be exposed by an icon and not depend only on hover. [7]
- **Recommendation for FacePay:** For merchant and admin transaction views, provide a caption or visible title, explicit column headings, sortable fields with a programmatic state, filters near the table title, pagination or progressive loading, and a row-detail route that does not hide essential information behind hover. Use right-aligned monetary values and a consistent currency/decimal format. On narrow screens, move secondary fields into an accessible row-detail disclosure or a stacked record layout rather than allowing unreadable horizontal overflow.

### Status, errors, and motion feedback

- **Documented design-system pattern — Carbon:** Inline notifications belong near the related content and persist until dismissed or resolved. Toasts are short, time-based messages; Carbon says they should be dismissible and that information should remain available elsewhere after a toast disappears. Actionable notifications should provide one concise next action. [8]
- **Documented standard — WCAG 2.2:** Status messages must be available to assistive technologies without requiring focus. [1]
- **Recommendation for FacePay:** Use persistent inline feedback for payment failures, verification blockers, refund exceptions, and reconciliation issues. Use a toast only for low-risk confirmation such as “Copy link” or “Export started,” and mirror important outcomes in the page state or notification history. Never use color alone for pending, failed, or completed payments. Keep loading and success motion brief, optional where non-essential, and compatible with reduced-motion preferences.

## Official product references and observed interface evidence

- **Observed/documented reference — Square Dashboard:** Square’s official developer documentation describes a seller home page with a daily-activity snapshot and a left pane linking to operational areas. It documents reports, transactions, items, customers, team, and orders; the page includes a screenshot of the Sandbox Home page. This is evidence of Square’s documented information architecture and the existence of an illustrative dashboard view, not evidence that every seller sees the same navigation or layout. [9]
- **Observed/documented reference — PayPal wallet:** PayPal’s official wallet page presents the app as one place to view balances, purchases, deliveries, payments, and subscriptions, and to send or request money. The page labels the app as a broad wallet experience and includes download/app-promotion content, but it does not establish a universal screen layout or accessibility conformance for the mobile product. [10]
- **Official marketing claim — PayPal:** The same page makes claims about active accounts, ratings, biometrics/passkeys, encryption, and purchase protection. Those are PayPal’s marketing or product claims. They are not visual evidence and should not be copied into FacePay requirements without separate verification. [10]
- **Unresolved screenshot gap:** Public product pages often provide promotional imagery or documentation descriptions rather than a complete, inspectable set of authenticated wallet, merchant, and admin screens. Treat Square’s documented screenshot and PayPal’s marketing page as reference points, not as a substitute for direct usability testing or a screen-by-screen competitive audit.

## FacePay implications

1. Establish design tokens for surface, text, border, focus, and semantic status roles. Check contrast for normal text, large text, controls, and focus indicators during design review.
2. Define three responsive compositions at minimum: compact mobile, medium/tablet, and expanded desktop. Let navigation, cards, filters, and transaction-detail presentation change by available width.
3. Separate customer, merchant, and admin information architecture. The customer should see balance and payment actions first; merchant and admin surfaces need efficient search, filtering, settlement context, exceptions, and audit-friendly detail.
4. Make transaction state redundant: status text plus icon/shape or explicit label, with color as reinforcement. Include pending, completed, failed, refunded, reversed, and action-required states only where the product’s actual domain model supports them.
5. Treat tables as data components with captions, headers, keyboard-operable sorting/filtering, pagination or a deliberate alternative, and responsive row details. Do not use tables or cards as a substitute for a clear task flow.
6. Keep important feedback persistent and discoverable. A transient toast must not be the only record of a payment result, refund result, or admin action.
7. Test keyboard focus order, screen-reader announcements, 200% text resize, narrow widths, touch targets, reduced motion, color-vision differences, and error recovery with realistic payment and reconciliation data.

## Gaps and unresolved questions

- The public sources do not provide a complete, current, authenticated visual inventory for FacePay’s direct competitors across customer, merchant, and admin roles.
- The sources do not establish FacePay’s actual transaction states, settlement model, supported currencies, or regulatory disclosure requirements. Those product facts must come from the product/domain work before visual states are finalized.
- WCAG is a web accessibility standard; native mobile implementation details and platform-specific assistive-technology behavior need separate iOS and Android checks if FacePay ships native apps.
- Official marketing pages describe product scope and claims but do not, by themselves, prove task success, accessibility conformance, security properties, or adoption.

## References

[1]: https://www.w3.org/TR/WCAG22/ "Web Content Accessibility Guidelines (WCAG) 2.2"
[2]: https://m3.material.io/foundations/building-for-all "Material 3: Building for all"
[3]: https://design-system.service.gov.uk/components/header/ "GOV.UK Design System: Header"
[4]: https://m3.material.io/foundations/layout/understanding-layout/overview "Material 3: Layout basics"
[5]: https://carbondesignsystem.com/getting-started/developing/overview/ "Carbon Design System: Overview"
[6]: https://design-system.service.gov.uk/components/table/ "GOV.UK Design System: Table"
[7]: https://carbondesignsystem.com/components/data-table/usage/ "Carbon Design System: Data table usage"
[8]: https://carbondesignsystem.com/components/notification/usage/ "Carbon Design System: Notification usage"
[9]: https://developer.squareup.com/docs/devtools/seller-dashboard "Square Developer Documentation: Square Dashboard"
[10]: https://www.paypal.com/us/digital-wallet "PayPal: The PayPal app and digital wallet"
