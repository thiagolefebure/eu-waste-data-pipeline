/*
 * Batch-generate country fact sheets headlessly with the SAME jsPDF builder
 * the dashboard uses. Demonstrates the "disseminate" step producing one PDF
 * per country from the indicator data.
 *
 *   node scripts/generate_factsheets.mjs            # all countries, 2022
 *   node scripts/generate_factsheets.mjs 2020 DE FR # pick year + countries
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { DATA, TARGET } from "../frontend/src/data.js";
import { buildFactSheet } from "../frontend/src/factSheet.js";

const [, , yearArg, ...geoArgs] = process.argv;
const year = yearArg || "2022";
const prev = Object.fromEntries(DATA["2020"].map((r) => [r.geo, r.rate]));
const targets = geoArgs.length ? geoArgs : DATA[year].map((r) => r.geo);

mkdirSync("samples", { recursive: true });
for (const geo of targets) {
  const r = DATA[year].find((x) => x.geo === geo);
  if (!r) { console.warn(`skip ${geo} (no data)`); continue; }
  const doc = buildFactSheet({ ...r, prevRate: prev[geo] ?? null, target: TARGET, year });
  const path = `samples/${geo}_${year}_municipal-waste-fact-sheet.pdf`;
  writeFileSync(path, Buffer.from(doc.output("arraybuffer")));
  console.log("wrote", path);
}
