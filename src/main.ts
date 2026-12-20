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
import "./chrome.css";
import "./goalCard.css";
import { startApp } from "./app";
import { installNativeShell } from "./nativeShell";
import { installIphoneHint } from "./iphoneHint";
import { installSfx } from "./sfx";

startApp();
installNativeShell();
installIphoneHint();
installSfx();

// Dev-only preview clock. Vite drops this branch from the production bundle.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).get("dev") === "1") {
  void import("./devclock").then((mod) => {
    mod.mountDevClock();
  });
}
