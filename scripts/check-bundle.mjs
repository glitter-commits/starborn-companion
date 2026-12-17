// Release guardrail for the built site and the Android assets.
// Fails when a bundle holds: nested zips, a 0-byte cordova.js stub, a sample world.json, or (with --mobile) the admin page.
// Usage: node scripts/check-bundle.mjs [--mobile] <dir> [<dir> ...]
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
const mobile = args.includes("--mobile");
const dirs = args.filter((arg) => arg !== "--mobile");
if (dirs.length === 0) dirs.push("dist");

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

const problems = [];
for (const dir of dirs) {
  if (!existsSync(dir)) {
    problems.push(`${dir}: not found (build first)`);
    continue;
  }
  for (const file of walk(dir)) {
    const rel = relative(dir, file).split("\\").join("/");
    const name = rel.split("/").pop();
    if (/\.zip$/i.test(name)) problems.push(`${dir}/${rel}: zip file inside the bundle`);
    if (name === "cordova.js" && statSync(file).size === 0) problems.push(`${dir}/${rel}: 0-byte cordova.js stub`);
    if (name === "world.json") problems.push(`${dir}/${rel}: sample world.json`);
    if (mobile && (rel === "admin" || rel.startsWith("admin/"))) problems.push(`${dir}/${rel}: admin page in the mobile build`);
  }
}

if (problems.length) {
  console.error("Bundle check failed:\n  " + problems.join("\n  "));
  process.exit(1);
}
console.log(`Bundle check passed (${mobile ? "mobile" : "web"}): ${dirs.join(", ")}`);
