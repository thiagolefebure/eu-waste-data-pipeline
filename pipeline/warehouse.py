"""
Data warehouse loader.

Materialises the pipeline output (parsed facts + indicators + QA findings +
source metadata) into a SQLite star schema, so status / trend /
distance-to-target assessments become simple SQL. SQLite is used for a
zero-dependency demo; the same schema and loader port to Postgres.

This closes the loop on the EEA tasks "data modelling" and "definition of data
warehouses and storage solutions", and captures source metadata for governance.
"""
from __future__ import annotations

import sqlite3
from datetime import date
from pathlib import Path
from typing import Any

import pandas as pd

from pipeline import eurostat_client, ingest, qa, indicators

SCHEMA = Path(__file__).resolve().parent.parent / "warehouse" / "schema.sql"

# Minimal operation taxonomy (extend per data flow).
OPER_CATEGORY = {
    "GEN": "generation",
    "RCY": "recycling",
    "DSP_L": "disposal",
    "DSP_I": "disposal",
}


def _labels(doc: dict[str, Any], dim: str) -> dict[str, str]:
    return doc["dimension"][dim]["category"].get("label", {})


def build_warehouse(
    doc: dict[str, Any],
    db_path: str = ":memory:",
    *,
    stream: str = "MUN",
    stream_label: str = "Municipal waste",
    dataset: str = "env_wasmun",
    targets: dict[int, float] | None = None,
) -> sqlite3.Connection:
    """Build and populate the warehouse from a JSON-stat document."""
    targets = targets or {2025: 55.0, 2030: 60.0, 2035: 65.0}
    df = ingest.parse_jsonstat(doc)
    snapshot = date.today().isoformat()

    findings = qa.run_qa(
        df, expected_oper=list(OPER_CATEGORY), total_op="GEN",
        component_ops=["RCY", "DSP_L", "DSP_I"],
    )
    ind = indicators.compute_indicators(
        df, total_op="GEN", recycled_ops=["RCY"], targets=targets,
    )

    geo_lbl = _labels(doc, "geo")
    oper_lbl = _labels(doc, "wst_oper")
    unit_lbl = _labels(doc, "unit")

    conn = sqlite3.connect(db_path)
    conn.executescript(SCHEMA.read_text(encoding="utf-8"))
    cur = conn.cursor()

    # Dimensions
    cur.executemany("INSERT OR IGNORE INTO dim_country VALUES (?,?)",
                    [(g, geo_lbl.get(g, g)) for g in df["geo"].unique()])
    cur.executemany("INSERT OR IGNORE INTO dim_year VALUES (?)",
                    [(int(y),) for y in df["time"].unique()])
    cur.execute("INSERT OR IGNORE INTO dim_stream VALUES (?,?)", (stream, stream_label))
    cur.executemany("INSERT OR IGNORE INTO dim_operation VALUES (?,?,?)",
                    [(o, oper_lbl.get(o, o), OPER_CATEGORY.get(o, "other"))
                     for o in df["wst_oper"].unique()])
    cur.executemany("INSERT OR IGNORE INTO dim_unit VALUES (?,?)",
                    [(u, unit_lbl.get(u, u)) for u in df["unit"].unique()])

    # Metadata / provenance
    cur.execute("INSERT INTO meta_dataset VALUES (?,?,?,?,?)",
                (dataset, doc.get("label"), doc.get("source"),
                 doc.get("updated"), snapshot))

    # Facts
    cur.executemany(
        "INSERT INTO fact_waste (geo,year,stream,oper,unit,value,dataset,snapshot_date) "
        "VALUES (?,?,?,?,?,?,?,?)",
        [(r.geo, int(r.time), stream, r.wst_oper, r.unit, r.value, dataset, snapshot)
         for r in df.itertuples()],
    )
    cur.executemany(
        "INSERT INTO fact_indicator (geo,year,stream,indicator,value,target,gap_pp,on_track) "
        "VALUES (?,?,?,?,?,?,?,?)",
        [(r.geo, int(r.time), stream, "municipal_recycling_rate",
          r.recycling_rate_pct, r.target_pct, r.gap_to_target_pp, int(bool(r.on_track)))
         for r in ind.itertuples()],
    )
    cur.executemany(
        "INSERT INTO fact_qa (geo,year,rule,severity,message) VALUES (?,?,?,?,?)",
        [(f.geo, int(f.time) if f.time else None, f.rule, f.severity.value, f.message)
         for f in findings],
    )
    conn.commit()
    return conn


# --- Example analytical queries (the reason the warehouse exists) ----------- #
Q_DISTANCE_TO_TARGET = """
SELECT c.name AS country, i.value AS recycling_rate, i.gap_pp,
       CASE i.on_track WHEN 1 THEN 'on track' ELSE 'behind' END AS status
FROM fact_indicator i
JOIN dim_country c ON c.geo = i.geo
WHERE i.indicator = 'municipal_recycling_rate' AND i.year = ?
ORDER BY i.value DESC;
"""

Q_NEEDS_ATTENTION = """
SELECT c.name AS country, q.year, q.severity, q.rule
FROM fact_qa q JOIN dim_country c ON c.geo = q.geo
ORDER BY CASE q.severity
  WHEN 'BLOCKER' THEN 0 WHEN 'ERROR' THEN 1
  WHEN 'WARNING' THEN 2 ELSE 3 END;
"""


def demo(db_path: str = "data/processed/waste.db") -> None:
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    Path(db_path).unlink(missing_ok=True)
    doc = eurostat_client.load_fixture("tests/fixtures/env_wasmun_sample.json")
    conn = build_warehouse(doc, db_path)

    counts = {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
              for t in ("fact_waste", "fact_indicator", "fact_qa")}
    print("loaded:", counts, "\n")

    print("=== distance to target (2022) ===")
    print(pd.read_sql(Q_DISTANCE_TO_TARGET, conn, params=(2022,)).to_string(index=False))
    print("\n=== records needing attention ===")
    print(pd.read_sql(Q_NEEDS_ATTENTION, conn).to_string(index=False))
    print(f"\nwarehouse -> {db_path}")
    conn.close()


if __name__ == "__main__":
    demo()
