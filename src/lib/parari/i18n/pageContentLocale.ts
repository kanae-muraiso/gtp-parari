// PAGE content localization is independent of the interface locale and saved SSOT.
// Phase 1: versioned translation contract. No AI, DB or reader wiring here.
import { isUiLocale, normalizeUiLocale, UI_LOCALES, type UiLocale } from "./locale";

// Scope is based on the trusted, immutable database creation timestamp (JST).
export const PAGE_LOCALIZATION_START = "2026-12-07T15:00:00.000Z";
// Translation grammar profile, independent of the manifest transport version.
// Creation/validation wiring must assign this only to conforming SSOT.
export const PAGE_TRANSLATION_GRAMMAR = "page-i18n-v1" as const;
export function isPageLocalizationEligible(createdAt: unknown): boolean {
  if (typeof createdAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(createdAt)) return false;
  const time = Date.parse(createdAt);
  return Number.isFinite(time) && time >= Date.parse(PAGE_LOCALIZATION_START);
}

// PAGEINFO opt-in is per PAGE, not per account. Missing/false is disabled.
// Callers must obtain both values from the saved, authorized PAGE record.
export function isPageLocalizationEnabled(createdAt: unknown, multilingual: unknown): boolean {
  return isPageLocalizationEligible(createdAt) && multilingual === true;
}

export type PageContentLocale = UiLocale;
export type PageTextField = Readonly<{ id: string; text: string }>;
export type PageTranslationManifest = Readonly<{
  version: 1;
  pageId: string;
  createdAt: string;
  multilingual: true;
  grammarVersion: typeof PAGE_TRANSLATION_GRAMMAR;
  // Server-issued SHA-256 of the source snapshot; never a client timestamp.
  sourceRevision: string;
  // Newly eligible pages may still await explicit source-language selection.
  sourceLocale: PageContentLocale | null;
  // IDs come from a server-side, explicit allowlist of translatable fields.
  fields: readonly PageTextField[];
}>;
export type PageTranslationEdition = Readonly<{
  version: 1;
  pageId: string;
  grammarVersion: typeof PAGE_TRANSLATION_GRAMMAR;
  sourceRevision: string;
  locale: PageContentLocale;
  status: "draft" | "published";
  values: Readonly<Record<string, string>>;
}>;

const revisionPattern = /^[a-f0-9]{64}$/;
const fieldPattern = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,191}$/;
const reserved = new Set(["__proto__", "prototype", "constructor"]);
const own = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function isPageTranslationManifest(value: unknown): value is PageTranslationManifest {
  if (!isRecord(value) || value.version !== 1 ||
      typeof value.pageId !== "string" || !value.pageId.trim() ||
      !isPageLocalizationEnabled(value.createdAt, value.multilingual) || value.grammarVersion !== PAGE_TRANSLATION_GRAMMAR ||
      typeof value.sourceRevision !== "string" || !revisionPattern.test(value.sourceRevision) ||
      !(value.sourceLocale === null || isUiLocale(value.sourceLocale)) ||
      !Array.isArray(value.fields)) return false;
  const seen = new Set<string>();
  for (const field of value.fields) {
    if (!isRecord(field) || typeof field.id !== "string" ||
        !fieldPattern.test(field.id) || reserved.has(field.id) || seen.has(field.id) ||
        typeof field.text !== "string" || !field.text.trim()) return false;
    seen.add(field.id);
  }
  return true;
}

// Structural validation only. Markup, protected tokens and field size limits
// are the responsibility of the future per-field import validator. Never
// apply arbitrary translation strings as SSOT or HTML.
export function isCompletePageEdition(
  manifest: PageTranslationManifest,
  candidate: unknown,
): candidate is PageTranslationEdition {
  if (!isPageTranslationManifest(manifest) || !manifest.sourceLocale ||
      !manifest.fields.length || !isRecord(candidate) || candidate.version !== 1 ||
      candidate.pageId !== manifest.pageId || candidate.sourceRevision !== manifest.sourceRevision ||
      candidate.grammarVersion !== manifest.grammarVersion ||
      !isUiLocale(candidate.locale) || candidate.locale === manifest.sourceLocale ||
      !(candidate.status === "draft" || candidate.status === "published") ||
      !isRecord(candidate.values)) return false;
  const values = candidate.values;
  if (Object.keys(values).length !== manifest.fields.length) return false;
  return manifest.fields.every(({ id }) =>
    own(values, id) && typeof values[id] === "string" && values[id].trim().length > 0,
  );
}

export type PageContentSelection = Readonly<{
  requestedLocale: PageContentLocale | null;
  displayedLocale: PageContentLocale | null;
  availableLocales: readonly PageContentLocale[];
  mode: "original" | "translation" | "fallback";
  edition: PageTranslationEdition | null;
}>;

// No mixed-language partial editions. No implicit publication. Duplicate
// published editions are ambiguous and excluded until storage resolves them.
export function selectPageContentLocale(
  manifest: PageTranslationManifest,
  candidates: readonly unknown[],
  requested: unknown,
): PageContentSelection {
  const requestedLocale = normalizeUiLocale(requested) ?? null;
  if (!isPageTranslationManifest(manifest)) {
    return { requestedLocale, displayedLocale: null, availableLocales: [], mode: "original", edition: null };
  }
  const source = manifest.sourceLocale;
  const editions = new Map<PageContentLocale, PageTranslationEdition>();
  const duplicates = new Set<PageContentLocale>();
  for (const candidate of candidates) {
    if (!isCompletePageEdition(manifest, candidate) || candidate.status !== "published") continue;
    if (editions.has(candidate.locale)) duplicates.add(candidate.locale);
    else editions.set(candidate.locale, candidate);
  }
  for (const locale of duplicates) editions.delete(locale);
  const availableLocales = UI_LOCALES.map(({ code }) => code)
    .filter(code => code === source || editions.has(code));
  const edition = requestedLocale ? editions.get(requestedLocale) ?? null : null;
  return {
    requestedLocale,
    displayedLocale: edition?.locale ?? source,
    availableLocales,
    mode: edition ? "translation" : requestedLocale && source && requestedLocale !== source ? "fallback" : "original",
    edition,
  };
}
