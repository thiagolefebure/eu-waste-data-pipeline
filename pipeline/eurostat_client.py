"""
Eurostat dissemination API client.

Builds requests against the official Eurostat REST API and returns raw
JSON-stat 2.0 documents. This is the *acquire* step of the EEA-style data flow.

Live endpoint pattern:
    https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/{dataset}
        ?format=JSON&lang=EN&<dim>=<code>&<dim>=<code>...

NOTE: confirm the exact dataset code and dimension codes in the Eurostat Data
Browser (https://ec.europa.eu/eurostat/databrowser) before relying on them in
production - Eurostat occasionally revises codes and methodology.
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any, Iterable

BASE_URL = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"


def build_url(dataset: str, filters: dict[str, Iterable[str] | str] | None = None) -> str:
    """Build a Eurostat dissemination API URL for a dataset with optional filters."""
    params = ["format=JSON", "lang=EN"]
    if filters:
        for dim, values in filters.items():
            if isinstance(values, str):
                values = [values]
            for v in values:
                params.append(f"{dim}={v}")
    return f"{BASE_URL}/{dataset}?{'&'.join(params)}"


def fetch_dataset(
    dataset: str,
    filters: dict[str, Iterable[str] | str] | None = None,
    snapshot_dir: str | Path | None = "data/raw",
    timeout: int = 60,
) -> dict[str, Any]:
    """
    Fetch a dataset from the live Eurostat API and (optionally) snapshot the raw
    pull to disk with a dated filename. Versioning the raw pull is what makes this
    a *managed data flow* rather than a throwaway script - it gives traceability.

    Requires network access to ec.europa.eu. `requests` is imported lazily so the
    rest of the pipeline (parse / QA / indicators) can be tested offline against a
    fixture without the dependency installed.
    """
    import requests  # lazy import: only needed for live fetch

    url = build_url(dataset, filters)
    resp = requests.get(url, timeout=timeout)
    resp.raise_for_status()
    doc = resp.json()

    if snapshot_dir is not None:
        snapshot_dir = Path(snapshot_dir)
        snapshot_dir.mkdir(parents=True, exist_ok=True)
        stamp = date.today().isoformat()
        out = snapshot_dir / f"{dataset}_{stamp}.json"
        out.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")

    return doc


def load_fixture(path: str | Path) -> dict[str, Any]:
    """Load a local JSON-stat document (used for offline tests / demos)."""
    return json.loads(Path(path).read_text(encoding="utf-8"))
