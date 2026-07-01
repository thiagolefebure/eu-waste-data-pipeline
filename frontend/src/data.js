/*
 * Single source of the indicator data, in the exact shape the pipeline emits
 * (data/processed/indicators.csv + qa_report.json). Imported by both the
 * dashboard (App.jsx) and the fact-sheet generator (factSheet.js).
 *
 * Figures are ILLUSTRATIVE, shaped from published EEA ranges, not official
 * values. To go live, replace DATA with a loader over the pipeline output.
 */

export const TARGET = 55; // WFD 2025 municipal target (prep-for-reuse + recycling), %

export const DATA = {
  "2020": [
    { geo: "DE", name: "Germany", rate: 66 },
    { geo: "AT", name: "Austria", rate: 58 },
    { geo: "SI", name: "Slovenia", rate: 59 },
    { geo: "NL", name: "Netherlands", rate: 56 },
    { geo: "BE", name: "Belgium", rate: 53 },
    { geo: "IT", name: "Italy", rate: 51 },
    { geo: "LU", name: "Luxembourg", rate: 49 },
    { geo: "CZ", name: "Czechia", rate: 41 },
    { geo: "FR", name: "France", rate: 42 },
    { geo: "PL", name: "Poland", rate: 33 },
    { geo: "ES", name: "Spain", rate: 35 },
    { geo: "RO", name: "Romania", rate: 12 },
  ],
  "2022": [
    { geo: "DE", name: "Germany", rate: 68 },
    { geo: "AT", name: "Austria", rate: 62 },
    { geo: "SI", name: "Slovenia", rate: 59 },
    { geo: "NL", name: "Netherlands", rate: 57 },
    { geo: "BE", name: "Belgium", rate: 54 },
    { geo: "IT", name: "Italy", rate: 52 },
    { geo: "LU", name: "Luxembourg", rate: 51 },
    { geo: "CZ", name: "Czechia", rate: 43 },
    { geo: "FR", name: "France", rate: 44 },
    { geo: "PL", name: "Poland", rate: 40,
      qa: [{ rule: "plausibility_yoy", severity: "WARNING",
             msg: "Rate rose +7 pp since 2020 - confirm methodology break" }] },
    { geo: "ES", name: "Spain", rate: 36,
      qa: [{ rule: "internal_consistency", severity: "WARNING",
             msg: "Treatment components sum 1.8% above reported total" }] },
    { geo: "RO", name: "Romania", rate: 12,
      qa: [{ rule: "completeness", severity: "ERROR",
             msg: "Recycling component missing - value gap-filled from 2020" }] },
  ],
};

export const SEV_COLOR = { OK: "var(--moss)", WARNING: "var(--amber)", ERROR: "var(--red)" };

export function statusOf(row) {
  if (!row || !row.qa || row.qa.length === 0) return "OK";
  return row.qa.some((f) => f.severity === "ERROR") ? "ERROR" : "WARNING";
}
