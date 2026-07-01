"""Tests for the packaging flow: per-material targets and the coherence rule."""
from pathlib import Path

import pandas as pd

from pipeline import eurostat_client, ingest, qa, indicators

FIXTURE = Path(__file__).parent / "fixtures" / "env_waspac_sample.json"
TARGETS = {"PL": {2025: 50, 2030: 55}, "GL": {2025: 70}, "PA": {2025: 75}}


def _df():
    return ingest.parse_jsonstat(eurostat_client.load_fixture(FIXTURE))


def test_per_material_indicators():
    ind = indicators.compute_indicators(
        _df(), total_op="GEN", recycled_ops=["RCY"],
        group_dim="material", targets_by_group=TARGETS,
    )
    de_pl = ind[(ind.geo == "DE") & (ind.time == "2022") & (ind.material == "PL")].iloc[0]
    assert round(de_pl.recycling_rate_pct) == 53      # 1600/3000
    assert de_pl.on_track                              # >= 50% target

    fr_pl = ind[(ind.geo == "FR") & (ind.time == "2022") & (ind.material == "PL")].iloc[0]
    assert not fr_pl.on_track                          # 30% < 50%

    # DE glass 2022 recycling missing -> rate undefined, not fabricated
    de_gl = ind[(ind.geo == "DE") & (ind.time == "2022") & (ind.material == "GL")].iloc[0]
    assert pd.isna(de_gl.recycling_rate_pct)


def test_completeness_flags_missing_de_glass():
    findings = qa.rule_completeness(_df(), ["GEN", "RCY"], group_dim="material")
    assert any(f.geo == "DE" and f.time == "2022" and "GL" in f.message for f in findings)


def test_coherence_flags_fr_glass():
    findings = qa.rule_recycled_not_exceeding_generated(
        _df(), "GEN", ["RCY"], group_dim="material"
    )
    # FR glass 2022: recycled 2500 > generated 2400
    assert any(f.geo == "FR" and f.time == "2022" and f.severity == qa.Severity.ERROR
               for f in findings)
