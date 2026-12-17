// Capacitor's sync writes empty cordova.js and cordova_plugins.js when an app has no Cordova plugins.
// Starborn ships no 0-byte stubs: give each empty one a single comment line so it is a real, harmless file.
// Usage: node scripts/fill-cordova-stubs.mjs <android web assets dir>
import { existsSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? "android/app/src/main/assets/public";
for (const name of ["cordova.js", "cordova_plugins.js"]) {
  const file = join(dir, name);
  if (existsSync(file) && statSync(file).size === 0) {
    writeFileSync(file, "// Starborn Companion uses no Cordova plugins.\n");
    console.log(`Filled empty ${file}`);
  }
}
