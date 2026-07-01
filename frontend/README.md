# frontend/ — public-facing products (React + Vite)

The *disseminate* layer. A lightweight nav (no router dependency) switches
between two views; add a view by dropping a component in `src/views/`.

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
```

## Views

**Indicators dashboard** (`src/views/Dashboard.jsx`)
- Distance-to-target hero: each country's recycling rate vs the WFD 55% (2025)
  line; bars coloured on-track / behind.
- QA transparency: every country carries a data-quality dot, with a panel
  listing flagged records — the signature of a data-flow custodian.
- Country detail with a **Download fact sheet (PDF)** button (jsPDF).

**Reporter validation** (`src/views/ReporterTool.jsx`)
- Mirrors the EEA <-> data-provider exchange: upload a CSV (or load the
  example), get a Reportnet-style validation report (severity + plain-language
  fix), correct values in place, re-validate, and submit once clean.
- The validation rules are a JavaScript port of `pipeline/qa.py`, so the demo
  runs fully client-side. In production the same rules run server-side at
  submission — see `docs/reporting-tool-business-case.md`.

**Metadata & lineage** (`src/views/MetadataExplorer.jsx`)
- A data-catalogue view: DCAT-style metadata per flow (publisher, licence,
  update frequency, temporal/geographic coverage, legal basis, snapshot date),
  a source→product lineage chain, and a quality score derived transparently
  from the QA findings. Mirrors the warehouse `meta_dataset` + `fact_qa` tables.

## Data contract
`src/data.js` holds the indicator data in the exact shape the pipeline emits.
To go live, replace it with a loader over `../data/processed/`. Missing values
stay undefined — never fabricated.

## Reuse map (existing assets -> this module)
- chart components / Recharts        ->  from your App.jsx
- PDF builder (jsPDF + sanitise)     ->  from WindSound's sanitizePdf
- CSV parsing (papaparse)            ->  reporter tool ingestion
- Vite + React 18 layout             ->  same pattern as eia-platform

## Next
- [ ] Choropleth (EU map) view
- [ ] Wire `data.js` to the live pipeline output
