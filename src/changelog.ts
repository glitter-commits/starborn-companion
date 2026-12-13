import "@fontsource/cinzel/latin-500.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/cinzel/latin-ext-500.css";
import "@fontsource/cinzel/latin-ext-700.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-ext-400.css";
import "@fontsource/inter/latin-ext-500.css";
import "@fontsource/inter/latin-ext-600.css";
import "./style.css";
import { THEME_KEY } from "./storage";

type ThemeName = "light" | "dark";

const themeButton = document.querySelector<HTMLButtonElement>("#themeToggle");
const status = document.querySelector<HTMLElement>("#status");

function themeName(): ThemeName {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function applyTheme(theme: ThemeName, persistTheme: boolean): void {
  document.documentElement.dataset.theme = theme;
  const toLight = theme === "dark";
  if (themeButton) {
    themeButton.textContent = toLight ? "Light mode" : "Dark mode";
    themeButton.setAttribute("aria-label", toLight ? "Switch to light mode" : "Switch to dark mode");
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#eef1ea" : "#080d1f");
  if (!persistTheme) return;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    if (status) status.textContent = "The theme changed for this visit, and this browser did not store it.";
  }
}

themeButton?.addEventListener("click", () => {
  applyTheme(themeName() === "dark" ? "light" : "dark", true);
});

applyTheme(themeName(), false);
