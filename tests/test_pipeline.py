"""
Tests for the offline path: parse -> QA -> indicators against the fixture.
Run with:  pytest -q   (or)  python -m pytest -q
"""
from pathlib import Path

import pandas as pd

from pipeline import eurostat_client, ingest, qa, indicators

FIXTURE = Path(__file__).parent / "fixtures" / "env_wasmun_sample.json"

REQUIRED = ["GEN", "RCY", "DSP_L", "DSP_I"]
COMPONENTS = ["RCY", "DSP_L", "DSP_I"]
TARGETS = {2025: 55.0, 2030: 60.0, 2035: 65.0}


def _df():
    return ingest.parse_jsonstat(eurostat_client.load_fixture(FIXTURE))


def test_parse_shape():
    df = _df()
    # 24 cells minus 1 deliberately-missing RO/2022/RCY = 23 rows
    assert len(df) == 23
    assert set(df["geo"]) == {"DE", "FR", "RO"}
    assert set(df["wst_oper"]) == set(REQUIRED)


def test_completeness_flags_missing_ro_2022_rcy():
    df = _df()
    findings = qa.rule_completeness(df, REQUIRED)
    miss = [(f.geo, f.time) for f in findings]
    assert ("RO", "2022") in miss
    assert all(f.severity == qa.Severity.ERROR for f in findings)


def test_internal_consistency_flags_de_2022():
    df = _df()
    findings = qa.rule_internal_consistency(df, "GEN", COMPONENTS,
                                            warn_pct=1.0, error_pct=5.0)
    hits = {(f.geo, f.time) for f in findings}
    # DE 2022 components sum to 49800 vs 49000 (1.6% off) -> should flag
    assert ("DE", "2022") in hits


def test_plausibility_flags_ro_yoy_jump():
    df = _df()
    findings = qa.rule_plausibility_yoy(df, "GEN", max_pct_change=25.0)
    # RO GEN jumps 5000 -> 8000 (+60%)
    assert any(f.geo == "RO" for f in findings)


def test_recycling_rate_and_gap():
    df = _df()
    ind = indicators.compute_indicators(
        df, total_op="GEN", recycled_ops=["RCY"], targets=TARGETS,
    )
    de_2022 = ind[(ind.geo == "DE") & (ind.time == "2022")].iloc[0]
    assert round(de_2022.recycling_rate_pct) == 67          # 33000/49000
    assert de_2022.on_track  # above the 55% 2025 target

    fr_2022 = ind[(ind.geo == "FR") & (ind.time == "2022")].iloc[0]
    assert not fr_2022.on_track  # 43.6% < 55%

    # RO 2022 recycling is missing -> rate undefined, not fabricated
    ro_2022 = ind[(ind.geo == "RO") & (ind.time == "2022")].iloc[0]
    assert pd.isna(ro_2022.recycling_rate_pct)
