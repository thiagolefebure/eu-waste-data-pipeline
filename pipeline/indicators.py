"""
Indicator engine: turn validated waste data into policy-relevant indicators.

Flow-agnostic. With `group_dim` set (e.g. "material" for packaging), the
recycling rate is computed per group and compared to a per-group target vector;
without it, behaviour is the single-rate municipal case.

Implemented:
  - recycling rate                = recycled / generated * 100
  - distance/gap to target        = target - rate  (negative = behind)
  - waste not recycled            = generated - recycled  (absolute)

Policy anchors:
  - Municipal (WFD 2008/98/EC am. 2018): 55/60/65% by 2025/30/35.
  - Packaging (PPWD 94/62/EC am. 2018): per-material recycling targets.

NOTE: official rates depend on the prescribed calculation point; the simplified
ratio here is for demonstration.

TODO (next): decoupling indicator lives in pipeline/decoupling.py.
"""
from __future__ import annotations

import pandas as pd


def _next_target(year: int, targets: dict[int, float]):
    """Return the next binding (target_year, target_pct) at or after `year`."""
    future = sorted(ty for ty in targets if ty >= year)
    if not future:
        return None, None
    return future[0], targets[future[0]]


def compute_indicators(
    df: pd.DataFrame, *, total_op: str, recycled_ops: list[str],
    targets: dict[int, float] | None = None,
    group_dim: str | None = None,
    targets_by_group: dict[str, dict[int, float]] | None = None,
) -> pd.DataFrame:
    """One row per (geo, time[, group]) with recycling rate, target and gap."""
    index_cols = ["geo", "time"] + ([group_dim] if group_dim else [])
    wide = df.pivot_table(index=index_cols, columns="wst_oper", values="value", aggfunc="first")

    out = []
    for idx, row in wide.iterrows():
        if group_dim:
            geo, t, grp = idx
        else:
            geo, t = idx
            grp = None

        gen = row.get(total_op)
        if pd.isna(gen) or gen in (0, None):
            continue

        if all(op not in row or pd.isna(row.get(op)) for op in recycled_ops):
            rate = not_recycled = None
        else:
            recycled = sum(row[op] for op in recycled_ops if op in row and not pd.isna(row.get(op)))
            rate = recycled / gen * 100
            not_recycled = gen - recycled

        year = int(t)
        if group_dim:
            tmap = (targets_by_group or {}).get(grp, {})
            tmap = {int(k): float(v) for k, v in tmap.items()}
        else:
            tmap = {int(k): float(v) for k, v in (targets or {}).items()}
        ty, tpct = _next_target(year, tmap)
        gap = (tpct - rate) if (rate is not None and tpct is not None) else None

        rec = {"geo": geo, "time": t}
        if group_dim:
            rec[group_dim] = grp
        rec.update({
            "generated_kt": gen,
            "recycling_rate_pct": round(rate, 1) if rate is not None else None,
            "target_year": ty, "target_pct": tpct,
            "gap_to_target_pp": round(gap, 1) if gap is not None else None,
            "on_track": (gap is not None and gap <= 0),
            "not_recycled_kt": round(not_recycled, 0) if not_recycled is not None else None,
        })
        out.append(rec)

    sort_cols = ["geo", "time"] + ([group_dim] if group_dim else [])
    return pd.DataFrame(out).sort_values(sort_cols).reset_index(drop=True)
