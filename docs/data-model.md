# Waste data warehouse — data model

Why a warehouse, the modelling choices, and how the schema answers the policy
questions. DDL in `warehouse/schema.sql`; loader in `pipeline/warehouse.py`.

## Why model it this way

Waste reporting data is naturally multi-dimensional: a value only means
something once you know *which country, which year, which waste stream, which
management operation, and which unit*. That is a textbook case for a **star
schema** — one fact table at a clear grain, surrounded by small conformed
dimensions — rather than wide one-off tables per dataset.

The grain of `fact_waste` is fixed and explicit:

> one reported measure per country × year × waste stream × operation × unit.

Fixing the grain first is the discipline that keeps later additions (packaging,
C&D, batteries) clean: a new stream is new rows, not a new table.

## Schema

```
            dim_country          dim_year          dim_unit
                 |                   |                 |
                 +---------+---------+--------+--------+
                           |                  |
        dim_stream ----  fact_waste  ----  dim_operation
                           |
            (derived)      |        (validation)        (governance)
        fact_indicator     +        fact_qa             meta_dataset
```

- **Dimensions** — `dim_country`, `dim_year`, `dim_stream`, `dim_operation`
  (with a `category`: generation / recycling / disposal), `dim_unit`. Conformed,
  so every fact table speaks the same country/year vocabulary.
- **`fact_waste`** — the measured values, with `dataset` and `snapshot_date`
  stamped on each row for lineage.
- **`fact_indicator`** — derived values (recycling rate, target, gap-to-target,
  on-track flag). Pre-computed so dashboards and reports read, not recompute.
- **`fact_qa`** — validation findings (rule, severity, message) tied to the
  country/year they concern; this is what feeds the report returned to a data
  provider.
- **`meta_dataset`** — source label, source-reported `updated` date, and the
  pipeline `snapshot_date`: minimal metadata/governance so every figure is
  traceable to a dated pull.

## How it answers the policy questions

Status / trend / distance-to-target become simple joins (see the two queries in
`pipeline/warehouse.py`):

- **Distance to target** — `fact_indicator` filtered to the recycling-rate
  indicator, joined to `dim_country`, ordered by value; `gap_pp` and `on_track`
  are already there.
- **Trend** — `fact_waste` (or `fact_indicator`) across `dim_year` for a geo.
- **Data needing attention** — `fact_qa` ordered by severity, joined to country.

## Storage choices

- **SQLite** here for a zero-dependency, file-based demo that runs anywhere.
- The schema is deliberately ANSI-ish and ports to **PostgreSQL** with trivial
  changes (`AUTOINCREMENT` → `SERIAL`/identity). Postgres is the natural target
  for a shared warehouse: concurrent readers, views for each public product,
  and row-level lineage.
- Raw JSON-stat pulls are snapshotted to `data/raw/` with dated filenames, so
  the warehouse can always be rebuilt deterministically from source.

## Extending to other waste flows

Adding construction & demolition, waste oils, ELV or batteries means: a new row
in `dim_stream`, the flow's operation codes in `dim_operation`, and a per-flow
QA rule set and target config. No schema change — the grain already supports it.
