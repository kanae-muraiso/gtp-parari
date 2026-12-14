# Deferred: localized magic-link email

Recorded 2026-12-14 JST at the product owner's request. Not implemented in this change.

- Send friendly authentication emails in the user's selected PARARI UI language (all ten supported locales), rather than English only.
- For new or signed-out users, use the language selected on the login screen; define a safe fallback when unknown.
- Use clear subject, PARARI identification, a clear sign-in link, expiry guidance consistent with actual settings, and wording for unexpected requests. Preserve the secure one-time authentication flow.
- Before implementation, verify Supabase Auth localization options and the current email delivery configuration, then test all locales and fallback behavior. Do not change authentication configuration as part of PANEL UI work.
