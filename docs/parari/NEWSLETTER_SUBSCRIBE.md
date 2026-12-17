# Newsletter subscription (ordinary PAGE/BOOK)
- Existing standard PAGE editor, PANEL menus, ARTICLE nested composer, design/WYSIWYG and SSOT save are reused. No newsletter-specific editor, database content or viewer.
- SUBSCRIBE is an invitation region shown to non-subscribers only. In mixed mode, free subscribers may see an upgrade button, but never the nested invitation content. Its design header and the nested TEXT/IMAGE/BUTTON headers have a read-only audience label rather than a generic audience selector, because the entire region inherits the target BOOK subscription gate. Any older explicit restriction is preserved until the author chooses to reset it; no existing SSOT is silently made public. Ordinary panels retain their audience controls. The ordinary nested composer supports TEXT, IMAGE, BUTTON. The CTA's author-defined label is saved in SSOT; sign-in required text is localized.
- The first choice of the existing BOOK dropdown is "この作品"/"This work". No bookId field is written for this choice. The reader resolves the currently viewed reference BOOK, never the PAGE ID. A directly opened standalone PAGE without an explicit target has no enrollment action. The same PAGE can work in multiple BOOKs.
- To promote another BOOK from a PAGE or BOOK, choose that BOOK in the dropdown. Only this invitation targets the selected BOOK. Its subscription never grants access to otherwise unrelated panels in the host PAGE or BOOK. The targeted BOOK needs its own publicly visible SUBSCRIBE invitation on an included, same-author issue, either contextual or explicitly naming itself.
- A BOOK subscription grants existing subscriber-only panels within its same-author PAGE_REFs, not paid or membership-only panels unless a distinct paid commerce grant is verified. Ordinary work-level authorization remains unchanged. Private, expired, deleted, sold or membership-only BOOKs cannot grant free subscription. Direct PAGE grants for legacy explicit bindings still require actual same-owner containment.
- SSOT:

```
[SUBSCRIBE]
buttonLabel: 読者になる

[T]
毎週、新しい知識をお届けします。

[/SUBSCRIBE]
```

- Explicit alternative target: add a `bookId: <UUID>` line under the opening tag. Legacy unclosed SUBSCRIBE with bookId/description still reads, and saved metadata is retained when edited. No bulk migration.
- Reader projection compiles nested presentation into existing safe blocks, never source SSOT. The authorized reader removes the whole region for subscribed users; public slug uses the authenticated status lookup and conditionally renders the existing frame only for eligible non-subscribers. Subscription cancellation remains in the existing bookshelf, no space is left in the reading region.
- Existing subscription and commerce tables are reused; no new tables or columns. The 100-reader free cap excludes current paid grants. See the paid subscription section below.
- Tests: `npm run test:newsletter-subscriptions` (isolated Postgres/PGlite, actual API/reader code with mock auth/data, standard composer and compiled reader DOM), plus existing reader matrix and security tests.


## Paid subscriptions (preview; actual checkout disabled until Sandbox verification)

- BOOK `mode: newsletter` uses the original `subscription: free|paid|both`. `subscriptionAccess: everyone` and `archiveAccess: all` remain the only supported policies. No new SSOT fields; existing `audience=public|subscriber|paid` controls actual content visibility. Missing `subscription` remains free.
- Choose the subscription fee type in the existing BOOK settings; save, then use the existing sales-management link to create a monthly recurring product for that BOOK. The existing product amount/currency, seller eligibility, Square checkout and fee ledger apply. A product identity is tied to the BOOK; no checkout can charge a reader for a different BOOK. Ordinary BOOK/PAGE and generic recurring products retain their existing paths.
- Free-only uses the existing enrollment RPC. Paid-only never allows free enrollment, and mixed offers free enrollment plus paid upgrade from the same panel (only the upgrade button remains for free subscribers). A paid subscription grants subscriber and paid panels in the included issues, including prior issues, without granting work-level purchase rights. The reader projection never returns raw SSOT.
- A valid signed Square webhook must verify the merchant, subscription/customer, fully paid invoice and billing amount/currency with the remote Square API. Only the latest verified paid invoice can extend access through its billed period. The existing finite entitlement row is scoped by product and provider subscription, with `work_id=NULL`. Refunds revoke the verified current period; expiry and failed renewal cannot extend it. Duplicate/delayed payment cannot undo a newer refund. Cancel in the existing purchases page; paid access ends at the expiry unless refunded. In mixed mode, after expiry the reader remains a free subscriber; in paid-only, subscriber/paid content, notifications and shelf access are disabled. Authors should stop renewal contracts before converting a paid newsletter to a non-paid work; changing BOOK policy alone does not cancel Square billing.
- Receipt/notification eligibility and publication recipients share the verified paid entitlement check. Reader notification preferences and the existing automatic reminder timing remain unchanged.
- Operations gate: `PARARI_NEWSLETTER_PAID_CHECKOUT_ENABLED=true` is allowed only after Square Sandbox authentication and signed payment/refund webhook verification. In Preview, live Square environment cannot create newsletter products or initiate checkout. Until verified, keep the gate off. Configure `invoice.refunded` alongside existing `invoice.payment_made` / subscription events. Verify renewal, full and partial refund (including platform fee reconciliation if already invoiced), cancellation and checkouts with the real Sandbox before enabling paid checkout in production. Actual Square purchase, renewal and refund were **not** tested in this change. Never use production card data for preview tests.
- Development-only function migration: `20261217210000_newsletter_paid_subscriptions.sql`; existing rows, SSOT, tables and RLS are not changed. Test suite uses synthetic verified invoice and membership data, no charges or sends.
- The internal, digest-pinned SSOT tool remains at its prior private-source version until its source can be updated and verified separately. Do not change its digest or publicize its private HTML.
