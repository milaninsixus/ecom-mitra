import { DEFAULT_OPTIONS, OPTIONS_STORAGE_KEY, STORAGE_KEY } from '../constants';
import type { BannerStyleOptions } from '../types';

const VALID_LANGUAGES = new Set(['en', 'hi', 'en-hi']);
const VALID_PRESETS = new Set([
  'thank-you',
  'five-star',
  'made-with-love',
  'follow-shop',
  'happy-unboxing',
  'custom',
]);
const VALID_PICTURES = new Set(['stars', 'heart', 'smile', 'gift', 'none']);
const VALID_BORDERS = new Set(['solid', 'dashed', 'double', 'none']);
const VALID_ALIGNS = new Set(['left', 'center', 'right']);
const VALID_FORMATS = new Set(['full-a4', 'cropped-label']);

/**
 * Loads ONLY the seller's customized message & look-and-feel preferences from localStorage.
 * No PDFs, customer names, addresses, or generated outputs are ever stored.
 */
export function loadSavedOptions(): BannerStyleOptions {
  try {
    const raw = window.localStorage.getItem(OPTIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BannerStyleOptions>;
      return {
        language: VALID_LANGUAGES.has(parsed.language ?? '')
          ? (parsed.language as BannerStyleOptions['language'])
          : DEFAULT_OPTIONS.language,
        presetId: VALID_PRESETS.has(parsed.presetId ?? '')
          ? (parsed.presetId as BannerStyleOptions['presetId'])
          : DEFAULT_OPTIONS.presetId,
        message:
          typeof parsed.message === 'string' ? parsed.message : DEFAULT_OPTIONS.message,
        secondLine:
          typeof parsed.secondLine === 'string'
            ? parsed.secondLine
            : DEFAULT_OPTIONS.secondLine,
        picture: VALID_PICTURES.has(parsed.picture ?? '')
          ? (parsed.picture as BannerStyleOptions['picture'])
          : DEFAULT_OPTIONS.picture,
        border: VALID_BORDERS.has(parsed.border ?? '')
          ? (parsed.border as BannerStyleOptions['border'])
          : DEFAULT_OPTIONS.border,
        textAlign: VALID_ALIGNS.has(parsed.textAlign ?? '')
          ? (parsed.textAlign as BannerStyleOptions['textAlign'])
          : DEFAULT_OPTIONS.textAlign,
        printFormat: VALID_FORMATS.has(parsed.printFormat ?? '')
          ? (parsed.printFormat as BannerStyleOptions['printFormat'])
          : DEFAULT_OPTIONS.printFormat,
      };
    }

    // Migrate seamlessly from v1 plain-text template if present
    const legacy = window.localStorage.getItem(STORAGE_KEY);
    if (typeof legacy === 'string' && legacy.trim().length > 0) {
      return {
        ...DEFAULT_OPTIONS,
        presetId: legacy === DEFAULT_OPTIONS.message ? 'thank-you' : 'custom',
        message: legacy,
      };
    }
  } catch {
    // Ignore storage access errors (private mode / blocked storage)
  }
  return { ...DEFAULT_OPTIONS };
}

/**
 * Persists ONLY the seller's customized message & look-and-feel preferences to localStorage.
 */
export function saveOptions(options: BannerStyleOptions): void {
  try {
    window.localStorage.setItem(OPTIONS_STORAGE_KEY, JSON.stringify(options));
    window.localStorage.setItem(STORAGE_KEY, options.message);
  } catch {
    // Ignore storage quota/access errors
  }
}

/**
 * Clears saved preferences and restores the default Ecom Mitra settings.
 */
export function resetSavedOptions(): BannerStyleOptions {
  try {
    window.localStorage.removeItem(OPTIONS_STORAGE_KEY);
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_OPTIONS };
}
