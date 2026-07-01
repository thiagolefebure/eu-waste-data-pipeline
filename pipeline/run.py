"""
Pipeline orchestrator: acquire -> parse -> QA -> indicators -> disseminate.

Flow-agnostic: the waste flow (municipal, packaging, ...) is selected by config.
Which QA rules run, and whether indicators are computed per group (e.g. per
packaging material), is driven entirely by the flow config.

Usage
-----
Municipal (default), offline fixture:
    python -m pipeline.run --fixture tests/fixtures/env_wasmun_sample.json

Packaging (per-material targets), offline fixture:
    python -m pipeline.run --config config/flows/packaging.yaml \
        --fixture tests/fixtures/env_waspac_sample.json

Live pull from Eurostat (needs network + requests):
    python -m pipeline.run --live --geo DE --geo FR --time 2022
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import pandas as pd
import yaml

from pipeline import eurostat_client, ingest, qa, indicators


def load_config(path: str) -> dict:
    return yaml.safe_load(Path(path).read_text(encoding="utf-8"))


def run_flow_qa(df, ops: dict, group_dim, thresholds: dict):
    """Assemble the QA rule set for this flow from config."""
    findings = []
    findings += qa.rule_schema(df)
    findings += qa.rule_completeness(df, ops["required"], group_dim=group_dim)
    if ops.get("components"):
        findings += qa.rule_internal_consistency(
            df, ops["total"], ops["components"],
            warn_pct=thresholds.get("internal_consistency_warn_pct", 1.0),
            error_pct=thresholds.get("internal_consistency_error_pct", 5.0),
        )
    findings += qa.rule_plausibility_yoy(
        df, ops["total"], max_pct_change=thresholds.get("yoy_max_pct_change", 25.0),
        group_dim=group_dim,
    )
    findings += qa.rule_recycled_not_exceeding_generated(
        df, ops["total"], ops["recycled"], group_dim=group_dim,
    )
    return findings


def main() -> None:
    ap = argparse.ArgumentParser(description="EU waste data reporting pipeline")
    ap.add_argument("--config", default="config/flows/municipal.yaml")
    ap.add_argument("--fixture", help="Path to a local JSON-stat file")
    ap.add_argument("--live", action="store_true", help="Fetch from the Eurostat API")
    ap.add_argument("--geo", action="append", default=None)
    ap.add_argument("--time", action="append", default=None)
    ap.add_argument("--out", default="data/processed")
    args = ap.parse_args()

    cfg = load_config(args.config)
    ops = cfg["operations"]
    group_dim = cfg.get("group_dim")
    thresholds = cfg.get("qa_thresholds", {})
    stream = cfg.get("stream", "")

    # 1. ACQUIRE
    if args.live:
        filters = {"unit": cfg["unit"]}
        if args.geo:
            filters["geo"] = args.geo
        if args.time:
            filters["time"] = args.time
        doc = eurostat_client.fetch_dataset(cfg["dataset"], filters)
    elif args.fixture:
        doc = eurostat_client.load_fixture(args.fixture)
    else:
        ap.error("Provide --fixture <path> or --live")

    # 2. PARSE
    df = ingest.parse_jsonstat(doc)

    # 3. QA (rule set selected by flow config)
    findings = run_flow_qa(df, ops, group_dim, thresholds)
    counts = qa.summarise(findings)

    # 4. INDICATORS (per group when the flow has a breakdown dimension)
    ind = indicators.compute_indicators(
        df, total_op=ops["total"], recycled_ops=ops["recycled"],
        targets=cfg.get("targets"), group_dim=group_dim,
        targets_by_group=cfg.get("targets_by_group"),
    )

    # 5. DISSEMINATE
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    tag = stream.lower() or "flow"
    (out / f"qa_report_{tag}.json").write_text(
        json.dumps({"stream": stream, "summary": counts,
                    "findings": [f.to_dict() for f in findings]}, indent=2),
        encoding="utf-8",
    )
    ind.to_csv(out / f"indicators_{tag}.csv", index=False)

    # Console summary
    print(f"\n=== FLOW: {cfg.get('stream_label', stream)} ({stream}) ===")
    print("QA:", "  ".join(f"{k}: {v}" for k, v in counts.items()))
    print("\n=== QA FINDINGS ===")
    for f in findings:
        print(f"  [{f.severity.value:<7}] {f.geo or '--'} {f.time or '----'}  {f.rule}: {f.message}")
    print("\n=== INDICATORS ===")
    with pd.option_context("display.max_columns", None, "display.width", 130):
        print(ind.to_string(index=False))


if __name__ == "__main__":
    main()
