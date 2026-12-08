# PARARI NOTIFICATION — implementation plan
1. Server-only events, recipients, preferences; dedupe and recipient-level read state.
2. First producer: contribution delivery. New entries are private drafts until explicitly delivered by the author after saving. Transaction commits delivery and notifications together. No email or copied body.
3. Authenticated inbox and common bell. Unread count, unread/all filtering, read one/all, preference per source, safe internal destination. Poll every 30 seconds while visible and on focus. Never grant access through notification; recheck current membership.
4. Realtime (recipient-only invalidation with RLS), existing message and announcement integration, other producer adapters after separately defining their authorization. No public browser access to event tables.
5. Optional Web Push later; no email between PARARI members by design.
Release gates: isolated DB fixture, dev migration only, two-account browser verification, review before production. Existing dev contribution rows start as drafts, not auto-delivered. First delivery notifies current eligible participants excluding the author. Subsequent edits do not re-notify. Disabled preference prevents new delivery, not history. Initial producer only; sources are extensible, unknown producer types fail closed until a safe access rule exists. No invitation, message, class, system producer yet.

## V1 completion scope (2026-12-08)
- MESSAGE adapter added on actual messages INSERT; existing MESSAGE API, thread context authorization and message body storage unchanged. In-app only, no backfill. Event and recipient commit with message; preference and recipient checks derive from actual thread. Opening a conversation marks only loaded incoming message IDs as read.
- Notification links open the existing /my/messages?threadId=... route, not a duplicate message UI. Only COLLABORATION and MESSAGES preferences are exposed for now.
- Realtime, Web Push, CLASS/WRITERS/APPLICATION and announcement producers deferred by user. 30-second visible polling is the v1 behavior. Final release requires actual two-account preview testing and explicit production migration/release approval.
