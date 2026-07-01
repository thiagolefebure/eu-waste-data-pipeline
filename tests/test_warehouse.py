"""Tests for the SQLite warehouse loader."""
from pathlib import Path

import pandas as pd

from pipeline import eurostat_client, warehouse

FIXTURE = Path(__file__).parent / "fixtures" / "env_wasmun_sample.json"


def _conn():
    doc = eurostat_client.load_fixture(FIXTURE)
    return warehouse.build_warehouse(doc, ":memory:")


def test_dims_and_facts_loaded():
    conn = _conn()
    assert conn.execute("SELECT COUNT(*) FROM dim_country").fetchone()[0] == 3
    assert conn.execute("SELECT COUNT(*) FROM fact_waste").fetchone()[0] == 23
    # metadata captured for governance
    assert conn.execute("SELECT dataset FROM meta_dataset").fetchone()[0] == "env_wasmun"


def test_distance_to_target_query():
    conn = _conn()
    df = pd.read_sql(warehouse.Q_DISTANCE_TO_TARGET, conn, params=(2022,))
    # Germany leads and is on track; some countries are behind
    assert df.iloc[0]["country"] == "Germany"
    assert (df["status"] == "behind").any()


def test_qa_facts_present():
    conn = _conn()
    sev = pd.read_sql(warehouse.Q_NEEDS_ATTENTION, conn)
    assert (sev["severity"] == "ERROR").any()
