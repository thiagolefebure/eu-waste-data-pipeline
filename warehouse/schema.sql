-- Waste data warehouse — dimensional (star) schema.
-- Grain of fact_waste: one reported measure per
--   country x year x waste stream x management operation x unit.
-- Designed so status / trend / distance-to-target queries are simple joins.
-- SQLite dialect; portable to Postgres with minimal changes.

PRAGMA foreign_keys = ON;

-- ---------- Dimensions ----------
CREATE TABLE dim_country (
  geo   TEXT PRIMARY KEY,        -- ISO-style Eurostat geo code, e.g. 'DE'
  name  TEXT NOT NULL
);

CREATE TABLE dim_year (
  year  INTEGER PRIMARY KEY
);

CREATE TABLE dim_stream (
  stream TEXT PRIMARY KEY,       -- e.g. 'MUN' municipal, 'PKG' packaging
  label  TEXT NOT NULL
);

CREATE TABLE dim_operation (
  oper     TEXT PRIMARY KEY,     -- waste management operation code
  label    TEXT NOT NULL,
  category TEXT NOT NULL         -- generation | recycling | disposal
);

CREATE TABLE dim_unit (
  unit  TEXT PRIMARY KEY,
  label TEXT NOT NULL
);

-- ---------- Provenance / metadata (governance) ----------
CREATE TABLE meta_dataset (
  dataset       TEXT,            -- e.g. 'env_wasmun'
  label         TEXT,
  source        TEXT,
  updated       TEXT,            -- as reported by the source
  snapshot_date TEXT             -- when this pipeline pulled it
);

-- ---------- Facts ----------
CREATE TABLE fact_waste (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  geo           TEXT NOT NULL REFERENCES dim_country(geo),
  year          INTEGER NOT NULL REFERENCES dim_year(year),
  stream        TEXT NOT NULL REFERENCES dim_stream(stream),
  oper          TEXT NOT NULL REFERENCES dim_operation(oper),
  unit          TEXT NOT NULL REFERENCES dim_unit(unit),
  value         REAL,
  dataset       TEXT,
  snapshot_date TEXT
);

CREATE TABLE fact_indicator (
  geo        TEXT NOT NULL REFERENCES dim_country(geo),
  year       INTEGER NOT NULL REFERENCES dim_year(year),
  stream     TEXT NOT NULL REFERENCES dim_stream(stream),
  indicator  TEXT NOT NULL,      -- e.g. 'municipal_recycling_rate'
  value      REAL,
  target     REAL,
  gap_pp     REAL,
  on_track   INTEGER             -- 0/1
);

CREATE TABLE fact_qa (
  geo      TEXT REFERENCES dim_country(geo),
  year     INTEGER REFERENCES dim_year(year),
  rule     TEXT NOT NULL,
  severity TEXT NOT NULL,        -- BLOCKER | ERROR | WARNING | INFO
  message  TEXT
);

CREATE INDEX ix_fact_waste_geo_year ON fact_waste(geo, year);
CREATE INDEX ix_fact_indicator_ind  ON fact_indicator(indicator, year);
