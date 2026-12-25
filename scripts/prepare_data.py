"""Turn the CBS accident files into the compact JSON that the web app loads.

Input : data/raw/h20231331data.csv, h20241331data.csv  (CBS, "accidents with casualties")
Output: src/generated/accidents.json (one array per column, both years, with a year column)

What it does
  * converts coordinates from the Israel Transverse Mercator grid (EPSG:2039) to WGS84
  * turns the 15-minute time code (1-96) into an hour (0-23) and a minute
  * merges the two carriageway columns (single / divided) into one
Run with: pip install pandas pyproj && python3 scripts/prepare_data.py
"""
import json
from pathlib import Path

import pandas as pd
from pyproj import Transformer

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "generated"
OUT.mkdir(parents=True, exist_ok=True)

# The two files have the same columns, codes and grid.
YEARS = (2023, 2024)
files = [pd.read_csv(ROOT / f"data/raw/h{y}1331data.csv", encoding="utf-8-sig", low_memory=False) for y in YEARS]
assert all(list(f.columns) == list(files[0].columns) for f in files)
df = pd.concat(files, ignore_index=True)

to_wgs = Transformer.from_crs(2039, 4326, always_xy=True)
has_xy = df.X.notna() & df.Y.notna()
lon, lat = to_wgs.transform(df.X.where(has_xy, 200000), df.Y.where(has_xy, 600000))
df["lon"] = pd.Series(lon, index=df.index).round(5).where(has_xy)
df["lat"] = pd.Series(lat, index=df.index).round(5).where(has_xy)

df["hour"] = (df.SHAA - 1) // 4
df["quarter"] = (df.SHAA - 1) % 4
# HAD_MASLUL is filled for single carriageways, RAV_MASLUL (shifted by 10 here) for divided roads.
df["carriageway"] = df.HAD_MASLUL.where(df.HAD_MASLUL > 0, df.RAV_MASLUL + 10)

names = pd.read_csv(ROOT / "scripts/localities.csv").set_index("code").name_he.to_dict()

columns = {
    "year": "SHNAT_TEUNA",
    "severity": "HUMRAT_TEUNA", "type": "SUG_TEUNA", "road": "SUG_DEREH",
    "district": "MAHOZ", "town": "SEMEL_YISHUV", "month": "HODESH_TEUNA",
    "weekday": "YOM_BASHAVUA", "hour": "hour", "quarter": "quarter",
    "daynight": "YOM_LAYLA", "daytype": "SUG_YOM", "speed": "MEHIRUT_MUTERET",
    "carriageway": "carriageway", "width": "ROHAV", "lighting": "TEURA",
    "weather": "MEZEG_AVIR", "surface": "PNE_KVISH", "precision": "STATUS_IGUN",
    "subdistrict": "NAFA", "region": "EZOR_TIVI", "territory": "THUM_GEOGRAFI",
    "council": "MAAMAD_MINIZIPALI", "settlement": "ZURAT_ISHUV", "police": "YEHIDA",
    "condition": "TKINUT", "signs": "SIMUN_TIMRUR", "object": "SUG_EZEM", "objectDist": "MERHAK_EZEM",
    "notCrossing": "LO_HAZA", "crossing": "OFEN_HAZIYA", "crossPlace": "MEKOM_HAZIYA", "crossDir": "KIVUN_HAZIYA",
    "route": "KVISH1",
}
# -1 marks an empty cell (no council recorded, or a street rather than a numbered road).
data = {k: df[v].fillna(-1).astype(int).tolist() for k, v in columns.items()}
for k in ("lon", "lat"):
    data[k] = [None if pd.isna(v) else v for v in df[k]]
data["id"] = df.pk_teuna_fikt.tolist()

# Official Hebrew labels for the long code lists, straight from the CBS dictionary.
codes = pd.read_csv(ROOT / "data/raw/h20241331dictionary.csv", encoding="cp1255")
tables = {"police": 1, "council": 78, "subdistrict": 79, "region": 80, "settlement": 81}
labels = {}
for dim, table in tables.items():
    rows = codes[(codes.MS_TAVLA == table) & codes.KOD.isin(data[dim])]
    labels[dim] = {str(k): " ".join(t.split()) for k, t in zip(rows.KOD, rows.TEUR)}

# The dictionary calls subdistrict 77 "Hebron", but the file gives it to every
# accident in Judea and Samaria, from its south to its north.
if (df[df.NAFA == 77].MAHOZ == 7).all() and (df[df.MAHOZ == 7].NAFA == 77).all():
    labels["subdistrict"]["77"] = "יהודה ושומרון"

out = {"n": len(df), "columns": data, "towns": {str(k): v for k, v in names.items()}, "labels": labels}
(OUT / "accidents.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print(f"{len(df)} accidents, {int(has_xy.sum())} with coordinates")
print("lon", df.lon.min(), df.lon.max(), "lat", df.lat.min(), df.lat.max())
