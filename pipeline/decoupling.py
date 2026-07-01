"""
Decoupling indicator: is waste generation growing more slowly than the economy?

This is a core circular-economy monitoring concept (8th Environment Action
Programme; EEA's "waste generation and decoupling" indicator). We index both
waste generation and GDP to a base year (= 100) and classify the relationship
over the period with a Tapio-style elasticity:

    elasticity e = %change(waste) / %change(GDP)   (GDP growing)

    waste falling while GDP rises        -> absolute decoupling   (best)
    both rising, waste slower (e < 0.8)  -> relative decoupling
    e in [0.8, 1.2]                      -> coupling
    e > 1.2                              -> no decoupling          (worst)

Inputs are tidy long frames (columns: geo, time, value), i.e. exactly what
`ingest.parse_jsonstat` produces - so in production this is fed by Eurostat
env_wasgen (waste) and nama_10_pc (GDP per capita).
"""
from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

FIXTURE = Path(__file__).resolve().parent.parent / "tests" / "fixtures" / "decoupling_sample.json"


def classify(waste_change_pct: float, gdp_change_pct: float) -> str:
    if gdp_change_pct <= 0:
        return "inconclusive (GDP not growing)"
    if waste_change_pct <= 0:
        return "absolute decoupling"
    e = waste_change_pct / gdp_change_pct
    if e < 0.8:
        return "relative decoupling"
    if e <= 1.2:
        return "coupling"
    return "no decoupling"


def _series(df: pd.DataFrame, geo: str) -> dict[int, float]:
    sub = df[df["geo"] == geo].copy()
    sub["time"] = sub["time"].astype(int)
    return dict(zip(sub["time"], sub["value"]))


def compute_decoupling(
    waste_df: pd.DataFrame, gdp_df: pd.DataFrame, base_year: int
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Return (index_df, summary_df).

    index_df : geo, time, waste_index, gdp_index   (base year = 100)
    summary_df : geo, base_year, end_year, waste_change_pct, gdp_change_pct,
                 elasticity, classification
    """
    geos = sorted(set(waste_df["geo"]) & set(gdp_df["geo"]))
    idx_rows, summ_rows = [], []

    for g in geos:
        w, d = _series(waste_df, g), _series(gdp_df, g)
        years = sorted(set(w) & set(d))
        if base_year not in years:
            continue
        wb, db = w[base_year], d[base_year]
        for y in years:
            idx_rows.append({
                "geo": g, "time": str(y),
                "waste_index": round(w[y] / wb * 100, 1),
                "gdp_index": round(d[y] / db * 100, 1),
            })
        end = years[-1]
        wch = (w[end] - wb) / wb * 100
        dch = (d[end] - db) / db * 100
        e = wch / dch if dch != 0 else None
        summ_rows.append({
            "geo": g, "base_year": base_year, "end_year": end,
            "waste_change_pct": round(wch, 1), "gdp_change_pct": round(dch, 1),
            "elasticity": round(e, 2) if e is not None else None,
            "classification": classify(wch, dch),
        })

    return pd.DataFrame(idx_rows), pd.DataFrame(summ_rows)


def plot_decoupling(index_df: pd.DataFrame, summary_df: pd.DataFrame, out_path: str) -> str:
    """Render a styled small-multiples figure (waste index vs GDP index)."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    INK, MOSS, CLAY, SOFT, LINE = "#14302A", "#2F7A66", "#C26B3C", "#4A6258", "#D2D9D2"
    geos = sorted(index_df["geo"].unique())
    fig, axes = plt.subplots(1, len(geos), figsize=(4.7 * len(geos), 4.3), sharey=True)
    if len(geos) == 1:
        axes = [axes]

    for ax, g in zip(axes, geos):
        sub = index_df[index_df["geo"] == g].copy()
        sub["t"] = sub["time"].astype(int)
        sub = sub.sort_values("t")
        ax.plot(sub["t"], sub["gdp_index"], color=MOSS, marker="o", lw=2.2, label="GDP per capita")
        ax.plot(sub["t"], sub["waste_index"], color=CLAY, marker="o", lw=2.2, label="Waste generated")
        ax.axhline(100, color=INK, lw=0.8, ls=":")
        row = summary_df[summary_df["geo"] == g].iloc[0]
        ax.set_title(f"{g}  ·  {row['classification']}", color=INK, fontsize=12,
                     fontweight="bold", loc="left", pad=10)
        ax.set_xlabel(f"e = {row['elasticity']}", color=SOFT, fontsize=9)
        for s in ("top", "right"):
            ax.spines[s].set_visible(False)
        for s in ("left", "bottom"):
            ax.spines[s].set_color(LINE)
        ax.tick_params(colors=SOFT, labelsize=9)
        ax.set_facecolor("white")

    axes[0].set_ylabel("Index (base year = 100)", color=INK, fontsize=10)
    axes[-1].legend(frameon=False, fontsize=9, loc="upper left")
    fig.suptitle("Decoupling of waste generation from economic growth",
                 color=INK, fontsize=14, fontweight="bold", x=0.02, ha="left")
    fig.text(0.02, 0.005,
             "Illustrative series shaped from published EEA ranges - not official values.   "
             "Source model: Eurostat env_wasgen + nama_10_pc.",
             color=SOFT, fontsize=7.5, ha="left")
    fig.patch.set_facecolor("#F2F4F0")
    fig.tight_layout(rect=[0, 0.03, 1, 0.94])
    fig.savefig(out_path, dpi=130, facecolor=fig.get_facecolor())
    return out_path


def _long(nested: dict) -> pd.DataFrame:
    rows = [{"geo": g, "time": t, "value": v}
            for g, series in nested.items() for t, v in series.items()]
    return pd.DataFrame(rows)


def demo(out_path: str = "data/processed/decoupling.png") -> None:
    raw = json.loads(FIXTURE.read_text(encoding="utf-8"))
    waste, gdp = _long(raw["waste_kt"]), _long(raw["gdp_eur_pc"])
    index_df, summary_df = compute_decoupling(waste, gdp, raw["base_year"])
    print(summary_df.to_string(index=False))
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    plot_decoupling(index_df, summary_df, out_path)
    print(f"\nfigure -> {out_path}")


if __name__ == "__main__":
    demo()
