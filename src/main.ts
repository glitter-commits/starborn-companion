import "./fonts.css";
import "./style.css";
import "./chrome.css";
import "./goalCard.css";
import { startApp } from "./app";
import { installNativeShell } from "./nativeShell";
import { installIphoneHint } from "./iphoneHint";
import { installSfx } from "./sfx";

import { installSettings } from "./settings";

startApp();
installSettings();
installNativeShell();
installIphoneHint();
installSfx();

// Dev-only preview clock. Vite drops this branch from the production bundle.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).get("dev") === "1") {
  void import("./devclock").then((mod) => {
    mod.mountDevClock();
  });
}
