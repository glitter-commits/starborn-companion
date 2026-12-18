#!/usr/bin/env node
/*
 * Release guardrails for a built web bundle (dist/ for the site, android/app/src/main/assets/public for the APK).
 * Fails (exit 1) when the bundle ships any of:
 *   - the admin page (admin/), unless --allow-admin is passed for a Cloudflare Access build
 *   - a nested archive (.zip, .apk, .aab, .jar, .7z, .rar, .tar, .gz)
 *   - a cordova.js file (the recovered APK bundle carried a 0-byte stub; Capacitor needs none)
 *   - a world.json, or any JSON sample with a single resident (LaRobotica data; Starborn has no towns)
 *   - anything that names LaRobotica or TownLink
 *   - a PNG pyjama tile (the build ships the WebP copies)
 * Usage: node scripts/check-bundle.mjs <dir> [--allow-admin]
 */
import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const args = process.argv.slice(2);
const allowAdmin = args.includes("--allow-admin") && !args.includes("--mobile");
const rootArg = args.find((arg) => !arg.startsWith("--"));
if (!rootArg) {
  console.error("Usage: node scripts/check-bundle.mjs <dir> [--allow-admin]");
  process.exit(2);
}

let root;
try {
  root = realpathSync(resolve(rootArg));
} catch (error) {
  console.error(`check-bundle: cannot read ${rootArg}: ${error.message}`);
  process.exit(2);
}

/** Only read regular files that really sit inside the bundle: symlinks are reported, never followed. */
function insideRoot(full) {
  const rel = relative(root, full);
  return rel !== "" && !rel.startsWith("..") && !rel.includes(`..${sep}`) && resolve(root, rel) === full;
}

const ARCHIVE = /\.(zip|apk|aab|jar|7z|rar|tar|gz|tgz)$/i;
const TEXT = /\.(html|js|mjs|css|json|txt|webmanifest|svg)$/i;
const FOREIGN = /larobotica|townlink/i;

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (!insideRoot(full)) continue;
    const info = lstatSync(full);
    const rel = relative(root, full).split(sep).join("/");
    if (info.isSymbolicLink()) out.push({ full, size: 0, rel, link: true });
    else if (info.isDirectory()) out.push(...walk(full));
    else if (info.isFile()) out.push({ full, size: info.size, dev: info.dev, ino: info.ino, rel });
  }
  return out;
}

function residentCount(value) {
  if (!value || typeof value !== "object") return -1;
  for (const key of ["residents", "townResidents"]) if (Array.isArray(value[key])) return value[key].length;
  for (const child of Object.values(value)) {
    const found = residentCount(child);
    if (found >= 0) return found;
  }
  return -1;
}

let files;
try {
  files = walk(root);
} catch (error) {
  console.error(`check-bundle: cannot read ${root}: ${error.message}`);
  process.exit(2);
}

const problems = [];
for (const file of files) {
  const lower = file.rel.toLowerCase();
  if (file.link) {
    problems.push(`${file.rel}: symlink in the bundle`);
    continue;
  }
  if (!allowAdmin && (lower === "admin" || lower.startsWith("admin/"))) problems.push(`${file.rel}: the admin page must stay out of public and mobile builds`);
  if (ARCHIVE.test(lower)) problems.push(`${file.rel}: nested archive`);
  if (/(^|\/)cordova\.js$/.test(lower)) problems.push(`${file.rel}: cordova.js stub (${file.size} bytes)`);
  if (/(^|\/)world\.json$/.test(lower)) problems.push(`${file.rel}: world.json sample`);
  if (/(^|\/)art\/companions\/pj-tiles\/[^/]+\.png$/.test(lower)) problems.push(`${file.rel}: PNG pyjama tile (ship the .webp)`);
  if (TEXT.test(lower) && file.size < 8_000_000 && insideRoot(file.full)) {
    const safePath = realpathSync(file.full);
    if (!insideRoot(safePath) || safePath !== file.full) {
      problems.push(file.rel + ": path escapes bundle or changed during scan");
      continue;
    }
    // Read the same file we inspected, even if its path is replaced during the scan.
    const fd = openSync(safePath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    let text;
    try {
      const opened = fstatSync(fd);
      if (!opened.isFile() || opened.dev !== file.dev || opened.ino !== file.ino || opened.size !== file.size) {
        problems.push(file.rel + ": file changed during scan");
        continue;
      }
      text = readFileSync(fd, "utf8");
    } finally {
      closeSync(fd);
    }
    if (FOREIGN.test(text) || FOREIGN.test(lower)) problems.push(`${file.rel}: names LaRobotica or TownLink`);
    if (lower.endsWith(".json")) {
      try {
        if (residentCount(JSON.parse(text)) === 1) problems.push(`${file.rel}: one-resident world sample`);
      } catch {
        /* not JSON we need to read */
      }
    }
  }
}

if (problems.length) {
  console.error(`check-bundle: ${root} failed ${problems.length} guardrail(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`check-bundle: ${root} OK (${files.length} files${allowAdmin ? ", admin allowed" : ""})`);
