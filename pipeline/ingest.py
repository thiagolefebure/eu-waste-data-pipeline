"""
Ingestion: parse a JSON-stat 2.0 document into a tidy long-form table.

Eurostat returns data in JSON-stat 2.0, where `value` is a (sparse) flat map
keyed by a single integer index over the cartesian product of all dimensions,
in row-major (C) order following the `id` / `size` arrays. This module decodes
that flat index back into one row per (dimension..., value) tuple.
"""
from __future__ import annotations

from typing import Any

import pandas as pd


def _strides(sizes: list[int]) -> list[int]:
    """Row-major strides: last dimension varies fastest."""
    strides = [1] * len(sizes)
    for i in range(len(sizes) - 2, -1, -1):
        strides[i] = strides[i + 1] * sizes[i + 1]
    return strides


def parse_jsonstat(doc: dict[str, Any]) -> pd.DataFrame:
    """
    Decode a JSON-stat 2.0 dataset into a tidy DataFrame: one column per
    dimension (holding the category *code*, e.g. 'DE', '2022', 'GEN') plus a
    'value' column. Missing cells in the sparse `value` map are simply absent -
    detecting those gaps is a job for the QA layer, not the parser.
    """
    if doc.get("class") != "dataset":
        raise ValueError("Not a JSON-stat dataset document")

    dims: list[str] = doc["id"]
    sizes: list[int] = doc["size"]
    strides = _strides(sizes)

    # Invert each dimension's code->position map into position->code.
    pos_to_code: dict[str, dict[int, str]] = {}
    for d in dims:
        index = doc["dimension"][d]["category"]["index"]
        pos_to_code[d] = {pos: code for code, pos in index.items()}

    values = doc["value"]
    items = values.items() if isinstance(values, dict) else enumerate(values)

    rows = []
    for k, v in items:
        if v is None:
            continue
        flat = int(k)
        rem = flat
        row: dict[str, Any] = {}
        for di, d in enumerate(dims):
            pos = rem // strides[di]
            rem = rem % strides[di]
            row[d] = pos_to_code[d][pos]
        row["value"] = v
        rows.append(row)

    df = pd.DataFrame(rows)
    # Stable, predictable column order
    cols = [d for d in dims if d in df.columns] + ["value"]
    return df[cols]
