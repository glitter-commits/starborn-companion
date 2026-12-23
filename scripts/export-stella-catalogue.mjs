// Generate the existing UE table formats without overwriting artist files.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const data = JSON.parse(readFileSync(new URL("../src/room/stellaCatalogue.json", import.meta.url), "utf8"));
const out = process.argv[2];
if (!out) throw new Error("Pass an existing output directory (not the original artist files)");
const escape = value => /[",\r\n]/.test(String(value)) ? '"' + String(value).replaceAll('"', '""') + '"' : String(value);
const linearColour = hex => {
  const linear = n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  const rgb = [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(8));
  return `(R=${rgb[0]},G=${rgb[1]},B=${rgb[2]},A=1.0)`;
};
const robes = data.robes.map((r, i) => {
  const preset = data.heads[i * 4];
  return { Name:r.sign, RobeID:r.sign, DisplayName:r.island, Description:r.line,
    PrimaryRobeColour:linearColour(r.colour), DefaultSunColour:linearColour(r.defaultSunColour),
    SecondaryTrimColour:preset.SecondaryTrimColour, AccentGlowColour:preset.AccentGlowColour,
    MetallicTrimStrength:preset.MetallicTrimStrength };
});
for (const [file, rows] of [["DT_StellaVariants.csv", data.heads], ["DT_StellaCharms.csv", data.charms], ["DT_StellaRobes.csv", robes]]) {
  const columns = Object.keys(rows[0]);
  writeFileSync(resolve(out, file), [columns.join(","), ...rows.map(r => columns.map(c => escape(r[c])).join(","))].join("\n") + "\n", {flag: "wx"});
}
