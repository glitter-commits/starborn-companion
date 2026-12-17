import { isNativeApp } from "./apiBase";

export type ThemeName = "light" | "dark";

/**
 * What the browser chrome is told about each theme. "only dark" / "only light" (not plain "dark" / "light") so a phone browser's
 * Force Dark Mode (Samsung Internet) does not re-invert the page. The theme-color is the page background: Velvet Plum or Moonlit Pearl.
 */
export const THEME_META: Record<ThemeName, { themeColor: string; colorScheme: string }> = {
  dark: { themeColor: "#150c1f", colorScheme: "only dark" },
  light: { themeColor: "#f3effa", colorScheme: "only light" },
};

/** Keep <meta name="theme-color"> and <meta name="color-scheme"> in step with the active theme. */
export function applyThemeMeta(theme: ThemeName, doc: Pick<Document, "querySelector"> = document): void {
  const meta = THEME_META[theme];
  doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", meta.themeColor);
  doc.querySelector('meta[name="color-scheme"]')?.setAttribute("content", meta.colorScheme);
  syncNativeChrome(theme);
}

/** Status icons follow the theme inside the installed app. The website has no native chrome to set. */
function syncNativeChrome(theme: ThemeName): void {
  if (!isNativeApp()) return;
  const color = THEME_META[theme].themeColor;
  void import("@capacitor/status-bar").then(({ StatusBar, Style }) => {
    // Style.Dark is light icons on a dark ground. Style.Light is dark icons on a light ground.
    const style = theme === "dark" ? Style.Dark : Style.Light;
    void StatusBar.setStyle({ style }).catch(() => undefined);
    void StatusBar.setBackgroundColor({ color }).catch(() => undefined);
  });
}
