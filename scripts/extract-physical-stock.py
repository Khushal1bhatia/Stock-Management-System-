#!/usr/bin/env python3
"""Extract the Faridabad physical stock register into the static portal dataset.

Usage:
    python scripts/extract-physical-stock.py [path-to-xlsx]

The workbook is expected to contain the "Stock" sheet with its header on row 2.
Merged cells in the identifying columns are carried down so every stock line is
self-contained. The output is a compact JSON file that the Item Master view
loads on demand.
"""

from __future__ import annotations

import json
import re
import sys
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = Path(r"C:\Users\LENOVO\Desktop\Faridabad Area - Master Sheet Physical Stock.xlsx")
OUTPUT = ROOT / "public" / "stockroom" / "data" / "physical-stock.json"

SHEET_NAME = "Stock"
HEADER_ROW = 2
FIRST_DATA_ROW = 3
SOURCE_COLUMN_COUNT = 11

# Columns A..K in the workbook. S. No. (A) is intentionally omitted: the table
# is a read-only register, so a per-sheet serial adds no useful information.
COLUMNS = [
    ("place", "Satsang Place"),
    ("item", "Name of Item"),
    ("page", "Stock Register Page No."),
    ("approvalNo", "Approval Number"),
    ("approvalDate", "Approval Date"),
    ("qtyA", "Quantity as per Stock Register (A)"),
    ("qtyB", "Physically Available Quantity (B)"),
    ("difference", "Difference (if any) (A-B)"),
    ("reason", "Reason for Difference"),
    ("remarks", "Remarks"),
]

DATE_FORMATS = (
    "%d.%m.%Y",
    "%d-%m-%Y",
    "%d/%m/%Y",
    "%d.%m.%y",
    "%d-%m-%y",
    "%d/%m/%y",
    "%A, %B %d, %Y",
    "%d %B %Y",
    "%d-%b-%Y",
)
DIFFERENCE_ZERO = re.compile(r"^(?:0+(?:\.0+)?|[-–—]+)$")
WHOLE_NUMBER = re.compile(r"^-?\d+\.0+$")


def clean_text(value: object) -> str:
    """Flatten a cell into a single readable line without losing content."""
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.strftime("%d-%m-%Y")
    if isinstance(value, date):
        return value.strftime("%d-%m-%Y")
    if isinstance(value, float) and value.is_integer():
        return str(int(value))

    text = str(value).replace("\xa0", " ")
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
    text = " · ".join(line for line in lines if line)
    text = WHOLE_NUMBER.sub(lambda match: match.group(0).split(".")[0], text)
    return text.strip()


def parse_single_date(text: str) -> str:
    for pattern in DATE_FORMATS:
        try:
            return datetime.strptime(text, pattern).strftime("%d-%m-%Y")
        except ValueError:
            continue
    return ""


def normalize_date(value: object) -> str:
    text = clean_text(value)
    if not text:
        return ""

    parts = [part.strip() for part in re.split(r"\s+·\s+|\s+&\s+", text) if part.strip()]
    if len(parts) > 1:
        parsed = [parse_single_date(part) for part in parts]
        if all(parsed):
            return " · ".join(parsed)

    return parse_single_date(text) or text


def normalize_quantity(value: object) -> str:
    text = clean_text(value)
    if not text:
        return ""
    # "4nos" and "467SQM" read better as "4 nos" and "467 SQM".
    return re.sub(r"^(\d+(?:\.\d+)?)\s*(?=[A-Za-z(])", r"\1 ", text)


def has_difference(text: str) -> bool:
    return bool(text) and not DIFFERENCE_ZERO.fullmatch(text)


def build_merged_values(worksheet) -> dict[tuple[int, int], object]:
    """Map every cell inside a merged range to the range's top-left value."""
    values: dict[tuple[int, int], object] = {}
    for merged in worksheet.merged_cells.ranges:
        top_left = worksheet.cell(merged.min_row, merged.min_col).value
        for row in range(merged.min_row, merged.max_row + 1):
            for column in range(merged.min_col, merged.max_col + 1):
                values[(row, column)] = top_left
    return values


def cell_value(worksheet, merged_values, row: int, column: int) -> object:
    value = worksheet.cell(row, column).value
    if value is None:
        value = merged_values.get((row, column))
    return value


def main() -> int:
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SOURCE
    if not source.exists():
        print(f"Source workbook not found: {source}", file=sys.stderr)
        return 1

    workbook = load_workbook(source, data_only=True)
    if SHEET_NAME not in workbook.sheetnames:
        print(f"Sheet {SHEET_NAME!r} not found in {source.name}", file=sys.stderr)
        return 1

    worksheet = workbook[SHEET_NAME]
    merged_values = build_merged_values(worksheet)

    # Workbook columns B..K map to the ten exported fields.
    source_columns = range(2, SOURCE_COLUMN_COUNT + 1)
    rows: list[list[str]] = []
    places: set[str] = set()
    differences = 0
    difference_places: set[str] = set()
    remarks = 0

    for row_number in range(FIRST_DATA_ROW, worksheet.max_row + 1):
        raw = [cell_value(worksheet, merged_values, row_number, column) for column in source_columns]
        cleaned = [clean_text(value) for value in raw]
        if not any(cleaned):
            continue

        place = cleaned[0]
        item = cleaned[1]
        if not place or not item:
            print(f"Row {row_number} is missing a Satsang Place or item name", file=sys.stderr)
            return 1

        record = [
            place,
            item,
            cleaned[2],
            cleaned[3],
            normalize_date(raw[4]),
            normalize_quantity(raw[5]),
            normalize_quantity(raw[6]),
            normalize_quantity(raw[7]),
            cleaned[8],
            cleaned[9],
        ]

        places.add(place)
        if has_difference(record[7]):
            differences += 1
            difference_places.add(place)
        if record[9]:
            remarks += 1
        rows.append(record)

    summary = {
        "lines": len(rows),
        "places": len(places),
        "differences": differences,
        "differencePlaces": len(difference_places),
        "remarks": remarks,
    }

    payload = {
        "meta": {
            "title": "Faridabad Area - Physical Stock Management FY24-25",
            "source": source.name,
            "sheet": SHEET_NAME,
            "headerRow": HEADER_ROW,
            "totals": summary,
        },
        "columns": [{"key": key, "label": label} for key, label in COLUMNS],
        "places": sorted(places, key=str.casefold),
        "rows": rows,
    }

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(payload, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")

    print(f"Wrote {OUTPUT.relative_to(ROOT)}")
    print(
        "  {lines} stock lines · {places} Satsang Places · "
        "{differences} differences in {differencePlaces} places · {remarks} remarks".format(**summary)
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
