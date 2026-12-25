import csv
import logging
from datetime import date, datetime, time
from io import BytesIO, StringIO

from fastapi import HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from openpyxl import Workbook, load_workbook

logger = logging.getLogger(__name__)


def _cell_to_str(val) -> str | None:
    """Convert an Excel cell to a clean string without data-loss artifacts.

    Fixes the classic import bugs:
      - numeric phone cells arriving as floats (``251911000000.0``)
      - date cells arriving as datetimes (``2012-05-15 00:00:00``)
      - stray ``\\r`` characters (Windows line endings) breaking validation
    """
    if val is None:
        return None
    if isinstance(val, datetime):
        text = val.isoformat()
        # Midnight datetimes are almost always pure dates from Excel
        if val.hour == 0 and val.minute == 0 and val.second == 0 and val.microsecond == 0:
            text = val.date().isoformat()
        return text
    if isinstance(val, date):
        return val.isoformat()
    if isinstance(val, time):
        return val.isoformat()
    if isinstance(val, float):
        # Excel stores integers as floats; drop the trailing ".0"
        if val.is_integer():
            return str(int(val))
        return repr(val)
    if isinstance(val, bool):
        return str(val)
    text = str(val).replace("\r", " ").replace("\n", " ").strip()
    return text if text != "" else None


def _parse_csv_text(text: str) -> list[dict]:
    """Parse CSV text (handles UTF-8 BOM, quoted fields and \\r\\n endings)."""
    text = text.lstrip("\ufeff")
    sample = text[:2048]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel
    reader = csv.reader(StringIO(text), dialect)
    rows = [row for row in reader if any(str(c).strip() for c in row)]
    if len(rows) < 2:
        raise HTTPException(status_code=400, detail="CSV must have header + at least 1 row")
    headers = [str(h).strip() for h in rows[0]]
    result = []
    for row in rows[1:]:
        d = {}
        for i, h in enumerate(headers):
            if not h:
                continue
            d[h] = _cell_to_str(row[i] if i < len(row) else None)
        result.append(d)
    return result


def parse_excel(file: UploadFile) -> list[dict]:
    """Parse an uploaded .xlsx / .xls / .csv file into a list of row dicts.

    Every value is normalized through ``_cell_to_str`` so downstream
    validation sees clean strings (numbers without ``.0``, ISO dates,
    no stray whitespace).
    """
    filename = (file.filename or "").lower()
    if filename.endswith(".csv"):
        try:
            raw = file.file.read()
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Failed to read file: {str(e)}")
        for encoding in ("utf-8-sig", "utf-8", "latin-1"):
            try:
                text = raw.decode(encoding)
                break
            except UnicodeDecodeError:
                continue
        else:
            raise HTTPException(status_code=400, detail="Unsupported CSV encoding")
        return _parse_csv_text(text)

    if not filename.endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="File must be .xlsx, .xls or .csv")
    try:
        wb = load_workbook(file.file, read_only=True, data_only=True)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True))
        wb.close()
        if not rows or len(rows) < 2:
            raise HTTPException(status_code=400, detail="Excel must have header + at least 1 row")
        headers = [str(h).strip() if h else "" for h in rows[0]]
        result = []
        for row in rows[1:]:
            if all(v is None or str(v).strip() == "" for v in row):
                continue
            d = {}
            for i, h in enumerate(headers):
                if not h:
                    continue
                d[h] = _cell_to_str(row[i] if i < len(row) else None)
            result.append(d)
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse Excel: {str(e)}")


def generate_excel(headers: list[str], rows: list[list]) -> BytesIO:
    wb = Workbook()
    ws = wb.active
    ws.append(headers)
    for row in rows:
        ws.append(row)
    for col in ws.columns:
        max_len = 0
        col_letter = col[0].column_letter
        for cell in col:
            try:
                max_len = max(max_len, len(str(cell.value or "")))
            except Exception:
                logger.debug("Could not measure cell width", exc_info=True)
        ws.column_dimensions[col_letter].width = min(max_len + 3, 50)
    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def excel_response(headers: list[str], rows: list[list], filename: str):
    buf = generate_excel(headers, rows)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
