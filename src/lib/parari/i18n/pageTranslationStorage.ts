// Internal storage adapter; no direct client or public API exposure.
// A caller must obtain an authorized, current manifest from the server.
// This module does not authorize requests or mark translations published.
import { isCompletePageEdition, type PageTranslationManifest, type PageTranslationEdition } from "./pageContentLocale";

export const PAGE_TRANSLATION_MAX_BYTES = 1048576;
export type PageTranslationRow = {
  page_id: string;
  locale: PageTranslationEdition["locale"];
  source_locale: NonNullable<PageTranslationManifest["sourceLocale"]>;
  grammar_version: string;
  source_revision: string;
  status: PageTranslationEdition["status"];
  translated_values: Record<string,string>;
};
const fits = (values: Readonly<Record<string,string>>) =>
  new TextEncoder().encode(JSON.stringify(values)).byteLength <= PAGE_TRANSLATION_MAX_BYTES;

// Only prepare drafts. Publishing requires separate owner approval, current
// revision recheck, grammar validation and an atomic DB transaction.
export function preparePageTranslationDraft(manifest: PageTranslationManifest, candidate: unknown): PageTranslationRow | null {
  if (!isCompletePageEdition(manifest,candidate) || candidate.status !== "draft" ||
      !manifest.sourceLocale || !fits(candidate.values)) return null;
  return {
    page_id:manifest.pageId, locale:candidate.locale, source_locale:manifest.sourceLocale,
    grammar_version:manifest.grammarVersion, source_revision:manifest.sourceRevision,
    status:"draft", translated_values:{...candidate.values},
  };
}

// Map only the fields in the contract. Stale, malformed, mismatched source
// language or grammar editions are rejected before they reach any reader.
export function decodePageTranslationRow(manifest: PageTranslationManifest, row: unknown): PageTranslationEdition | null {
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const data = row as Record<string,unknown>;
  if (!manifest.sourceLocale || data.source_locale !== manifest.sourceLocale) return null;
  const candidate = {
    version:1, pageId:data.page_id, locale:data.locale, grammarVersion:data.grammar_version,
    sourceRevision:data.source_revision, status:data.status, values:data.translated_values,
  };
  if (!isCompletePageEdition(manifest,candidate) || !fits(candidate.values)) return null;
  return candidate;
}
