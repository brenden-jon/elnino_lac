"""Observed rainfall deficit, run daily by the GitHub Action.

NOAA CPC Unified Gauge-Based daily precipitation (0.5 deg), last 30 and 90 days, as a percentage
of the 1991-2020 normal for the same days (raw/cpc_normal_pentad_lac.npz, built once from
precip.day.ltm.1991-2020.nc, pentad sums in 0.1 mm).

Writes data/grids/rain30_pct.png, rain90_pct.png and data/drought/index.json with, per country:
mean % of normal, share of land below 50% / 75% and above 150% of normal, and the largest cities
with their 90-day % of normal. Cells whose normal 90-day rain is under 40 mm (dry season) are left out.
"""
import io, json, os, sys, urllib.request, zipfile
from datetime import date, datetime, timedelta, timezone
import numpy as np, netCDF4 as N

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "drought"); os.makedirs(OUT, exist_ok=True)
CACHE = os.path.join(ROOT, ".cache"); os.makedirs(CACHE, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (elnino-lac-tracker)"}
URL = "https://downloads.psl.noaa.gov/Datasets/cpc_global_precip/precip.{y}.nc"
SRC = "NOAA CPC Unified Gauge-Based Precipitation (0.5°), vs 1991–2020 normal"
SRC_URL = "https://psl.noaa.gov/data/gridded/data.cpc.globalprecip.html"
LEV = [0, 25, 50, 75, 90, 110, 150, 200, 1e9]
COL = ["#7f2704", "#c4501b", "#f09a4e", "#fbd9a9", None, "#b7dfe4", "#4fa6c2", "#1d5f8f"]


G = os.path.join(ROOT, "data", "grids")
W, E, S, N_ = -125.0, -25.0, -60.0, 33.0
from PIL import Image
import geopandas as gpd
from shapely.geometry import Point


def merc(lat):
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def to_png(rgba_fn, data, lats, lons, name, height=900):
    """data[lat, lon] on a regular grid (any lat order) -> PNG whose rows are uniform in Mercator y."""
    if lats[0] > lats[-1]:
        data, lats = data[::-1], lats[::-1]
    lon_t = np.linspace(W, E, int(height * (E - W) / (merc(N_) - merc(S)) / 57.3) or 1)
    y_t = np.linspace(merc(N_), merc(S), height)
    lat_t = np.degrees(2 * np.arctan(np.exp(y_t)) - np.pi / 2)
    iy = np.clip(np.searchsorted(lats, lat_t), 1, len(lats) - 1)
    iy = np.where(np.abs(lats[iy - 1] - lat_t) < np.abs(lats[iy] - lat_t), iy - 1, iy)
    ix = np.clip(np.searchsorted(lons, lon_t), 1, len(lons) - 1)
    ix = np.where(np.abs(lons[ix - 1] - lon_t) < np.abs(lons[ix] - lon_t), ix - 1, ix)
    sub = data[np.ix_(iy, ix)]
    Image.fromarray(rgba_fn(sub)).save(os.path.join(G, name), optimize=True)
    return name


def classify(sub, levels, colors, alpha=215):
    out = np.zeros(sub.shape + (4,), np.uint8)
    for lo, hi, col in zip(levels[:-1], levels[1:], colors):
        m = (sub >= lo) & (sub < hi)
        if col is None:
            continue
        out[m, :3] = [int(col[i:i + 2], 16) for i in (1, 3, 5)]
        out[m, 3] = alpha
    return out


def cells_by_country(lats, lons, buffer_deg=0.0):
    """Map each grid cell centre to an ISO3 (land) — returns array of iso3 or ''."""
    LO, LA = np.meshgrid(lons, lats)
    pts = gpd.GeoDataFrame(geometry=[Point(x, y) for x, y in zip(LO.ravel(), LA.ravel())], crs=COUNTRIES.crs)
    j = gpd.sjoin(pts, COUNTRIES[["iso3", "geometry"]], how="left", predicate="within")
    j = j[~j.index.duplicated()]
    # plain numpy strings: pandas 3 returns an extension array from .values, which breaks 2-D comparisons
    return np.array([x if isinstance(x, str) else "" for x in j["iso3"].tolist()], dtype=object).reshape(LO.shape)



COUNTRIES = None


def get(url, timeout=600):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read()


def year_file(y):
    p = os.path.join(CACHE, f"cpc_precip_{y}.nc")
    if (y < date.today().year or os.environ.get("CPC_CACHE")) and os.path.exists(p):
        return p
    open(p, "wb").write(get(URL.format(y=y)))
    return p


def main():
    nz = np.load(os.path.join(ROOT, "raw", "cpc_normal_pentad_lac.npz"))
    pent, lat, lon = nz["pentad_mm10"].astype("f4") / 10, nz["lat"], nz["lon"]
    daily_norm = np.repeat(pent / 5, 5, axis=0)          # 365 x lat x lon, mm/day
    today = date.today()
    years = [today.year] if today.timetuple().tm_yday > 100 else [today.year - 1, today.year]
    obs, days = [], []
    for y in years:
        h = N.Dataset(year_file(y))
        la, lo = h["lat"][:], h["lon"][:]
        lo180 = np.where(lo > 180, lo - 360, lo)
        iy = [int(np.argmin(abs(la - v))) for v in (lat[0], lat[-1])]
        ix = [int(np.argmin(abs(lo180 - v))) for v in (lon[0], lon[-1])]
        p = np.ma.filled(h["precip"][:, iy[0]:iy[1] + 1, ix[0]:ix[1] + 1].astype("f4"), np.nan)
        # keep only days with data over most of the region (the last days are often still empty)
        ok = np.isfinite(p).reshape(len(p), -1).mean(1) > 0.15
        t0 = datetime(1900, 1, 1)
        for k in np.where(ok)[0]:
            obs.append(p[k]); days.append((t0 + timedelta(hours=float(h["time"][k]))).date())
    obs = np.array(obs); last = days[-1]
    doy = np.array([min(d.timetuple().tm_yday, 365) - 1 for d in days])
    res = {"updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "last_day": last.isoformat(),
           "source": SRC, "url": SRC_URL, "windows": {}, "countries": {}}
    global COUNTRIES
    COUNTRIES = gpd.read_file(os.path.join(ROOT, "data", "geo", "countries.geojson"))
    land = cells_by_country(lat, lon)
    pct = {}
    for n in (30, 90):
        sel = slice(len(days) - n, len(days))
        o = np.nansum(obs[sel], 0); cnt = np.isfinite(obs[sel]).sum(0)
        nm = daily_norm[doy[sel]].sum(0)
        v = np.where((cnt >= n * .8) & (nm >= (40 if n == 90 else 15)), 100 * o / np.maximum(nm, .1), np.nan)
        v = np.where(land != "", v, np.nan)
        pct[n] = v
        name = f"rain{n}_pct.png"
        to_png(lambda s: classify(np.nan_to_num(s, nan=-1), LEV, COL, 200), v, lat, lon, name, 900)
        res["windows"][str(n)] = {"file": name, "from": days[-n].isoformat(), "to": last.isoformat()}
    # cities
    cp = os.path.join(CACHE, "ne_places.geojson")
    if not os.path.exists(cp):
        open(cp, "wb").write(get("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson"))
    cities = {}
    for ft in json.load(open(cp, encoding="utf-8"))["features"]:
        q = ft["properties"]
        if (q.get("pop_max") or 0) < 50000: continue
        cities.setdefault(q.get("adm0_a3"), []).append((q["name"], float(q["latitude"]), float(q["longitude"]), int(q["pop_max"])))
    iso2 = {v.get("iso2"): k for k, v in json.load(open(os.path.join(ROOT, "raw", "hazard_focus.json")))["countries"].items()}
    for iso3 in sorted(set(land[land != ""])):
        m = land == iso3
        rec = {}
        for n in (30, 90):
            v = pct[n][m]; v = v[np.isfinite(v)]
            if len(v) < 2: continue
            w = np.cos(np.radians(np.repeat(lat[:, None], len(lon), 1)[m]))[np.isfinite(pct[n][m])]
            rec[str(n)] = {"mean_pct": round(float(np.average(np.minimum(v, 300), weights=w))),
                           "below50": round(float(w[v < 50].sum() / w.sum()), 2), "below75": round(float(w[v < 75].sum() / w.sum()), 2),
                           "above150": round(float(w[v > 150].sum() / w.sum()), 2), "cells": int(len(v))}
        cl = []
        for nm_, la_, lo_, pop in sorted(cities.get(iso3, []), key=lambda c: -c[3])[:40]:
            i, j = int(np.argmin(abs(lat - la_))), int(np.argmin(abs(lon - lo_)))
            v90, v30 = pct[90][i, j], pct[30][i, j]
            if np.isfinite(v90) or np.isfinite(v30):
                cl.append({"name": nm_, "lat": la_, "lon": lo_, "pop": pop,
                           "pct90": None if not np.isfinite(v90) else round(float(v90)), "pct30": None if not np.isfinite(v30) else round(float(v30))})
        if cl: rec["cities"] = cl[:12]
        if rec: res["countries"][iso3] = rec
    json.dump(res, open(os.path.join(OUT, "index.json"), "w"), ensure_ascii=False, indent=1)
    print("drought: last day", last, "countries", len(res["countries"]))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        import traceback
        print("drought products failed, keeping previous:", e, file=sys.stderr)
        # keep the reason in the repository: Action logs need a GitHub login to read
        open(os.path.join(OUT, "last_error.txt"), "w").write(datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC\n") + traceback.format_exc())
        sys.exit(1)
    else:
        p = os.path.join(OUT, "last_error.txt")
        if os.path.exists(p): os.remove(p)
