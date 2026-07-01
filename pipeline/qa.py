"""
Quality-assurance engine for the waste data flow.

Mirrors the severity model used in Reportnet 3 validation (the platform EU
Member States use to report environmental data to the EEA):

    BLOCKER  - data is unusable / would corrupt downstream products
    ERROR    - violates a hard business rule; must be resolved before publishing
    WARNING  - plausible but suspicious; needs a human look
    INFO     - informational note

Each rule returns a list of Finding objects. The point of this layer is the
*reporting exchange with national authorities*: you hand a country back a
machine-readable QA report telling them exactly which records failed and why.

Rules implemented here are illustrative examples - a production rule set would
be larger and parameterised per data flow.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict
from enum import Enum
from itertools import product

import pandas as pd


class Severity(str, Enum):
    BLOCKER = "BLOCKER"
    ERROR = "ERROR"
    WARNING = "WARNING"
    INFO = "INFO"


@dataclass
class Finding:
    rule: str
    severity: Severity
    geo: str | None
    time: str | None
    message: str

    def to_dict(self) -> dict:
        d = asdict(self)
        d["severity"] = self.severity.value
        return d


# ----------------------------------------------------------------------------- #
# Rules
# ----------------------------------------------------------------------------- #
def rule_schema(df: pd.DataFrame) -> list[Finding]:
    """BLOCKER: values must be present, numeric and non-negative."""
    findings: list[Finding] = []
    for _, r in df.iterrows():
        v = r["value"]
        if pd.isna(v) or not isinstance(v, (int, float)) or v < 0:
            findings.append(
                Finding(
                    "schema", Severity.BLOCKER, r.get("geo"), r.get("time"),
                    f"Invalid value '{v}' for {r.get('wst_oper')}",
                )
            )
    return findings


def rule_completeness(df: pd.DataFrame, expected_oper: list[str],
                      group_dim: str | None = None) -> list[Finding]:
    """ERROR: every (geo, time[, group]) should report every expected operation."""
    findings: list[Finding] = []
    geos = sorted(df["geo"].unique())
    times = sorted(df["time"].unique())
    if group_dim:
        groups = sorted(df[group_dim].unique())
        have = set(zip(df["geo"], df["time"], df[group_dim], df["wst_oper"]))
        for g, t, grp, op in product(geos, times, groups, expected_oper):
            if (g, t, grp, op) not in have:
                findings.append(Finding(
                    "completeness", Severity.ERROR, g, t,
                    f"Missing required operation '{op}' [{grp}]",
                ))
    else:
        have = set(zip(df["geo"], df["time"], df["wst_oper"]))
        for g, t, op in product(geos, times, expected_oper):
            if (g, t, op) not in have:
                findings.append(Finding(
                    "completeness", Severity.ERROR, g, t,
                    f"Missing required operation '{op}'",
                ))
    return findings


def rule_internal_consistency(
    df: pd.DataFrame, total_op: str, component_ops: list[str],
    warn_pct: float = 1.0, error_pct: float = 5.0,
) -> list[Finding]:
    """
    Sum of treatment components should reconcile with the reported total.
    Skips (geo, time) cells where the total or any component is missing -
    those are caught by the completeness rule instead.
    """
    findings: list[Finding] = []
    wide = df.pivot_table(index=["geo", "time"], columns="wst_oper", values="value", aggfunc="first")
    for (g, t), row in wide.iterrows():
        if total_op not in row or pd.isna(row.get(total_op)):
            continue
        if any(op not in row or pd.isna(row.get(op)) for op in component_ops):
            continue
        total = row[total_op]
        comp_sum = sum(row[op] for op in component_ops)
        if total == 0:
            continue
        diff_pct = abs(comp_sum - total) / total * 100
        if diff_pct >= error_pct:
            findings.append(Finding(
                "internal_consistency", Severity.ERROR, g, t,
                f"Components sum {comp_sum:.0f} vs total {total:.0f} ({diff_pct:.1f}% off)",
            ))
        elif diff_pct >= warn_pct:
            findings.append(Finding(
                "internal_consistency", Severity.WARNING, g, t,
                f"Components sum {comp_sum:.0f} vs total {total:.0f} ({diff_pct:.1f}% off)",
            ))
    return findings


def rule_plausibility_yoy(
    df: pd.DataFrame, op: str, max_pct_change: float = 25.0,
    group_dim: str | None = None,
) -> list[Finding]:
    """WARNING: implausible year-on-year change in a given operation (e.g. GEN)."""
    findings: list[Finding] = []
    sub = df[df["wst_oper"] == op].copy()
    sub["time_i"] = sub["time"].astype(int)
    keys = ["geo"] + ([group_dim] if group_dim else [])
    for key, grp in sub.sort_values("time_i").groupby(keys):
        geo = key[0] if isinstance(key, tuple) else key
        tag = f" [{key[1]}]" if group_dim and isinstance(key, tuple) else ""
        prev_v = prev_t = None
        for _, r in grp.iterrows():
            if prev_v is not None and prev_v != 0:
                change = (r["value"] - prev_v) / prev_v * 100
                if abs(change) >= max_pct_change:
                    findings.append(Finding(
                        "plausibility_yoy", Severity.WARNING, geo, r["time"],
                        f"{op} changed {change:+.0f}% from {prev_t} to {r['time']}{tag}",
                    ))
            prev_v, prev_t = r["value"], r["time"]
    return findings


def rule_recycled_not_exceeding_generated(
    df: pd.DataFrame, total_op: str, recycled_ops: list[str],
    group_dim: str | None = None,
) -> list[Finding]:
    """ERROR: recycled quantity cannot exceed the amount generated (coherence)."""
    findings: list[Finding] = []
    idx = ["geo", "time"] + ([group_dim] if group_dim else [])
    wide = df.pivot_table(index=idx, columns="wst_oper", values="value", aggfunc="first")
    for i, row in wide.iterrows():
        gen = row.get(total_op)
        if pd.isna(gen):
            continue
        if all(o not in row or pd.isna(row.get(o)) for o in recycled_ops):
            continue
        rec = sum(row[o] for o in recycled_ops if o in row and not pd.isna(row.get(o)))
        if rec > gen * 1.0001:
            geo, t = i[0], i[1]
            tag = f" [{i[2]}]" if group_dim else ""
            findings.append(Finding(
                "coherence", Severity.ERROR, geo, t,
                f"Recycled {rec:.0f} exceeds generated {gen:.0f}{tag}",
            ))
    return findings


def run_qa(df: pd.DataFrame, *, expected_oper: list[str], total_op: str,
           component_ops: list[str], recycled_ops: list[str] | None = None) -> list[Finding]:
    """Run the full example rule set and return all findings."""
    recycled_ops = recycled_ops or component_ops[:1]
    findings: list[Finding] = []
    findings += rule_schema(df)
    findings += rule_completeness(df, expected_oper)
    findings += rule_internal_consistency(df, total_op, component_ops)
    findings += rule_plausibility_yoy(df, total_op)
    findings += rule_recycled_not_exceeding_generated(df, total_op, recycled_ops)
    return findings


def summarise(findings: list[Finding]) -> dict[str, int]:
    counts = {s.value: 0 for s in Severity}
    for f in findings:
        counts[f.severity.value] += 1
    return counts
