# EU Waste Data Reporting & Indicator Pipeline

[![CI](https://github.com/thiagolefebure/eu-waste-data-pipeline/actions/workflows/ci.yml/badge.svg)](https://github.com/thiagolefebure/eu-waste-data-pipeline/actions/workflows/ci.yml)

An end-to-end demonstrator of a managed environmental **data flow** for
municipal waste: it acquires data from the Eurostat API, runs a
**Reportnet-style quality-assurance layer**, computes **policy indicators**
against EU Waste Framework Directive targets, and produces public-facing
outputs — mirroring how the European Environment Agency tracks progress on
waste and the circular economy.

> Built as a portfolio piece for the EEA *Expert in Waste Data Reporting* role
> (Circular Economy and Clean Industry unit). It deliberately exercises the
> three pillars of that role — data-lifecycle management, reporting-exchange
> tooling, and public-facing indicator products — plus the translation of
> policy needs into data requirements (see `docs/policy-to-data-spec.md`).

## Architecture

```
[1] SOURCES        [2] INGESTION       [3] QA ENGINE         [4] INDICATORS        [5] PRODUCTS
Eurostat API   ->  fetch JSON-stat  -> severity model     -> recycling rate     -> dashboard (React)
 env_wasmun        parse -> tidy       BLOCKER/ERROR/         vs WFD target          QA transparency
 env_waspac        snapshot raw pull   WARNING/INFO:          gap-to-target          fact sheet (PDF)
 env_wasgen                            schema                 not-recycled (kt)      policy->data doc
GDP (nama_10_pc)                       completeness           decoupling (TODO)
WFD targets (config)                   internal consistency
                                       plausibility (YoY)
                                       -> QA report / country
```

- **Acquire** — `pipeline/eurostat_client.py`. Official Eurostat dissemination
  API; raw pulls are snapshotted with a dated filename for traceability.
- **Parse** — `pipeline/ingest.py`. Decodes JSON-stat 2.0 into a tidy long table.
- **QA** — `pipeline/qa.py`. Rule set with the Reportnet 3 severity model. The
  output is a machine-readable report you hand back to a national authority.
- **Indicators** — `pipeline/indicators.py`. Recycling rate, gap-to-target vs
  WFD (55% / 60% / 65% by 2025 / 2030 / 2035), municipal waste not recycled.
  Missing values stay undefined — never fabricated.
- **Disseminate** — `frontend/` (design fixed, see its README) + the fact sheet.
- **Warehouse** — `pipeline/warehouse.py` + `warehouse/schema.sql`. Star schema
  in SQLite (ports to Postgres) so status / trend / distance-to-target are
  simple SQL joins; captures source metadata for lineage. See `docs/data-model.md`.

**Multiple waste flows, one engine.** The flow (municipal, packaging, …) is
selected by a config file in `config/flows/`. The config declares the dataset,
the operation codes, an optional breakdown dimension (`group_dim`, e.g. material
for packaging), the target structure (a scalar series or a per-group vector) and
the QA thresholds. Adding a flow is a config + a fixture, not new code — the
ingest, QA, indicator and warehouse layers are flow-agnostic. Two flows ship
working: municipal (single WFD target) and packaging (per-material PPWD targets).

## Quickstart

```bash
pip install -r requirements.txt

# Offline demo against the bundled fixture (no network needed):
# Offline demo against the bundled fixture (no network needed):
python -m pipeline.run --fixture tests/fixtures/env_wasmun_sample.json

# A second waste flow (packaging) through the SAME orchestrator, driven only by
# config — per-material targets, no code change:
python -m pipeline.run --config config/flows/packaging.yaml \
    --fixture tests/fixtures/env_waspac_sample.json

# Tests:
pytest -q

# Decoupling indicator (waste vs GDP) + styled figure:
python -m pipeline.decoupling

# Build the SQLite data warehouse + run example assessment queries:
python -m pipeline.warehouse

# Live pull from Eurostat (needs network access to ec.europa.eu):
python -m pipeline.run --live --geo DE --geo FR --geo RO --time 2020 --time 2022
```

The fixture contains three planted data-quality issues so the QA engine has
something to catch:

```
[ERROR  ] RO 2022  completeness: Missing required operation 'RCY'
[WARNING] DE 2022  internal_consistency: Components sum 49800 vs total 49000 (1.6% off)
[WARNING] RO 2022  plausibility_yoy: GEN changed +60% from 2020 to 2022
```

## Outputs (`data/processed/`)
- `qa_report.json` — findings with severity, ready to return to a data provider
- `indicators.csv` — recycling rate, target, gap-to-target, not-recycled tonnage

## Notes & honesty
- Fixture values are illustrative, not real Eurostat figures.
- Confirm dataset / dimension codes in the Eurostat Data Browser before
  production use; methodology and codes are occasionally revised.
- The recycling rate here is simplified; the official rate depends on the WFD
  *calculation point* (Decision (EU) 2019/1004). See `docs/policy-to-data-spec.md`.

## Documents
- `docs/policy-to-data-spec.md` — translating a policy need into a data requirement
- `docs/data-model.md` — the data warehouse star schema and its rationale
- `docs/reporting-tool-business-case.md` — options analysis for improving the data exchange

## Roadmap
- [x] Decoupling indicator (waste index vs GDP index; Tapio-style classification)
- [x] Data warehouse (SQLite star schema; ports to Postgres) — see `docs/data-model.md`
- [x] Packaging flow (`env_waspac`) — per-material targets via config, same engine
- [ ] WEEE / batteries / ELV flows (config + per-flow rules; schema already supports)
- [x] React dashboard (distance-to-target + QA transparency) — see `frontend/`
- [x] Reporter pre-submission validation tool (client-side port of the QA engine)
- [x] Metadata & lineage explorer (data catalogue + quality score from QA)
- [x] Country fact-sheet PDF (jsPDF; in-app button + batch via `scripts/`)
- [ ] Cross-dataset coherence rules (e.g. recycled <= generated across datasets)

## Tech
Python (pandas, PyYAML, requests) for the data flow; React 18 + Vite for the
public product. Vocabulary follows the EEA / Eionet ecosystem: Reportnet 3,
ETC CE, Circularity Metrics Lab, 8th EAP, Waste Framework Directive.
