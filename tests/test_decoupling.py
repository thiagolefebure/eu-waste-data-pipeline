"""Tests for the decoupling indicator."""
import json
from pathlib import Path

import pandas as pd

from pipeline import decoupling

FIXTURE = Path(__file__).parent / "fixtures" / "decoupling_sample.json"


def _load():
    raw = json.loads(FIXTURE.read_text(encoding="utf-8"))
    waste = decoupling._long(raw["waste_kt"])
    gdp = decoupling._long(raw["gdp_eur_pc"])
    return decoupling.compute_decoupling(waste, gdp, raw["base_year"])


def test_base_year_indexed_to_100():
    index_df, _ = _load()
    base = index_df[index_df.time == "2014"]
    assert (base.waste_index == 100).all()
    assert (base.gdp_index == 100).all()


def test_classifications():
    _, summ = _load()
    de = summ[summ.geo == "DE"].iloc[0]
    fr = summ[summ.geo == "FR"].iloc[0]
    # DE: waste +5.4%, GDP +17.4% -> relative decoupling
    assert de.classification == "relative decoupling"
    assert de.elasticity < 0.8
    # FR: waste fell while GDP rose -> absolute decoupling
    assert fr.classification == "absolute decoupling"
    assert fr.waste_change_pct < 0


def test_classify_rules():
    assert decoupling.classify(-3, 10) == "absolute decoupling"
    assert decoupling.classify(4, 10) == "relative decoupling"
    assert decoupling.classify(10, 10) == "coupling"
    assert decoupling.classify(20, 10) == "no decoupling"
    assert decoupling.classify(5, -2) == "inconclusive (GDP not growing)"
