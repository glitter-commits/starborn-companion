import type { KeyValueStore } from "../storage";

/**
 * Phone restyle: the phone's own colour theme. One theme for the whole phone and every companion (P1), kept in its own key so
 * `starborn.phone.v1` keeps its shape and old saves load unchanged. Letting a companion go never touches it.
 */
export const PHONE_THEME_KEY = "starborn.phoneTheme.v1";
export const PHONE_THEMES = ["pink", "teal"] as const;
export type PhoneTheme = (typeof PHONE_THEMES)[number];
export const DEFAULT_PHONE_THEME: PhoneTheme = "pink";

/** The names shown in Settings and read out when the theme changes. */
export const PHONE_THEME_LABEL: Record<PhoneTheme, string> = { pink: "Dark Pink", teal: "Teal" };

function isTheme(value: unknown): value is PhoneTheme {
  return typeof value === "string" && (PHONE_THEMES as readonly string[]).includes(value);
}

/** Missing, broken, unknown or unreadable values all fall back to Pink. Never throws. */
export function loadPhoneTheme(store: KeyValueStore): PhoneTheme {
  try {
    const raw = store.getItem(PHONE_THEME_KEY);
    if (!raw) return DEFAULT_PHONE_THEME;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return DEFAULT_PHONE_THEME;
    const record = parsed as Record<string, unknown>;
    if (record.version !== 1 || !isTheme(record.theme)) return DEFAULT_PHONE_THEME;
    return record.theme;
  } catch {
    return DEFAULT_PHONE_THEME;
  }
}

/** Returns false when the browser refused the save (the caller announces it, like persist()). Never throws. */
export function savePhoneTheme(store: KeyValueStore, theme: PhoneTheme): boolean {
  try {
    store.setItem(PHONE_THEME_KEY, JSON.stringify({ version: 1, theme }));
    return true;
  } catch {
    return false;
  }
}
