# Newsletter free subscription (ordinary PAGE/BOOK)
- Existing standard PAGE editor, PANEL menus, ARTICLE nested composer, design/WYSIWYG and SSOT save are reused. No newsletter-specific editor, database content or viewer.
- SUBSCRIBE is an invitation region shown to non-subscribers only. Its design header and the nested TEXT/IMAGE/BUTTON headers have a read-only audience label rather than a generic audience selector, because the entire region inherits the target BOOK subscription gate. Any older explicit restriction is preserved until the author chooses to reset it; no existing SSOT is silently made public. Ordinary panels retain their audience controls. The ordinary nested composer supports TEXT, IMAGE, BUTTON. The CTA's author-defined label is saved in SSOT; sign-in required text is localized.
- The first choice of the existing BOOK dropdown is "この作品"/"This work". No bookId field is written for this choice. The reader resolves the currently viewed reference BOOK, never the PAGE ID. A directly opened standalone PAGE without an explicit target has no enrollment action. The same PAGE can work in multiple BOOKs.
- To promote another BOOK from a PAGE or BOOK, choose that BOOK in the dropdown. Only this invitation targets the selected BOOK. Its subscription never grants access to otherwise unrelated panels in the host PAGE or BOOK. The targeted BOOK needs its own publicly visible SUBSCRIBE invitation on an included, same-author issue, either contextual or explicitly naming itself.
- A BOOK subscription grants existing subscriber-only panels within its same-author PAGE_REFs, not paid or membership-only panels. Ordinary work-level authorization remains unchanged. Private, expired, deleted, sold or membership-only BOOKs cannot grant free subscription. Direct PAGE grants for legacy explicit bindings still require actual same-owner containment.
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
- Database table and server-only RPC unchanged. Existing 100-reader free cap, no payment, issue sending, unread tracking, latest-cover linkage or new membership behavior.
- Tests: `npm run test:newsletter-subscriptions` (isolated Postgres/PGlite, actual API/reader code with mock auth/data, standard composer and compiled reader DOM), plus existing reader matrix and security tests.
