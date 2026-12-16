# Newsletter free subscription (ordinary PAGE/BOOK)
- The existing standard PAGE editor, panel insertion, design/WYSIWYG and SSOT save are reused. No newsletter editor or duplicate issue body.
- Make a normal PAGE, add it as a PAGE_REF to an owned reference BOOK, and place SUBSCRIBE on the PAGE using the standard panel menu. Choose the BOOK and save. Keep SUBSCRIBE public. Publish the BOOK. The BOOK is the subscription identity, not the individual issue.
- Add the same public SUBSCRIBE PANEL to each issue PAGE which should receive subscriber privileges. Multiple conflicting target BOOK references on one PAGE fail closed. A private, expired, deleted, sold, or membership-only BOOK cannot grant free newsletter access. A PAGE must belong to the same author and be included in the BOOK. Ordinary work-level authorization still applies.
- SSOT example:

```
[SUBSCRIBE]
bookId: 12345678-1234-4234-8234-123456789abc
description: 最新号をあなたの書棚にお届けします。
```

- Existing panel audience tags remain authoritative; server-side `compileAuthorizedWork` grants subscriber only after authenticating the reader and verifying the subscription and BOOK/PAGE_REF association. Paid stays unavailable. The reader projection, TOC and reader access guard remain in the existing pipeline.
- Canonical authenticated reader `/p/{id}` and ordinary bookshelf `/my/bookshelf` (購読中). Public author slug routes remain public projections; the subscribed reader can follow the "読む" link to the authenticated viewer.
- Free subscriptions and cancellation use server-verified user IDs. DB stores the relationship only, no content duplication. RLS denies direct anon/authenticated access, server-only enrollment RPC serializes the 100-reader per BOOK cap and is idempotent.
- No membership changes, billing, issue sending/scheduling, unread tracking, or latest-cover link.
- DB migration is applied to development only before preview. Production must receive the same migration before any release.
- Tests: `npm run test:newsletter-subscriptions` (isolated Postgres/PGlite, mocked auth/API/reader and standard composer DOM), plus existing reader matrix and security tests.
