import "./fonts.css";
import "./style.css";
import "./chrome.css";

import { applyThemeMeta } from "./theme";

type ThemeName = "light" | "dark";

function applyTheme(theme: ThemeName): void {
  applyThemeMeta(theme);
}
applyTheme("dark");
