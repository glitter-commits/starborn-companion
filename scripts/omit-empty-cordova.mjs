// Capacitor's sync writes empty cordova.js and cordova_plugins.js when an app has no Cordova plugins.
// Remove only empty generated files from the synced Android assets.
// Usage: node scripts/omit-empty-cordova.mjs <android web assets dir>
import { existsSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? "android/app/src/main/assets/public";
for (const name of ["cordova.js", "cordova_plugins.js"]) {
  const file = join(dir, name);
  if (existsSync(file) && statSync(file).size === 0) {
    unlinkSync(file);
    console.log(`Omitted empty ${file}`);
  }
}
