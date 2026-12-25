"""Gridded layers, run daily by the GitHub Action (needs requirements.txt).

  - NOAA OISST v2.1 daily SST anomaly (1991-2020 base), mean of the latest 7 days (ERDDAP, preliminary NRT)
  - NOAA CPC NMME probabilistic seasonal forecasts (precipitation, 2 m temperature), latest initial month,
    first three overlapping 3-month seasons: dominant tercile probability where >= 40% (climatology 33%)

Writes Web-Mercator-stretched PNG overlays to data/grids/ and data/grids/grids.json
(file names, bounds, valid dates, legend) and data/grids/country_stats.json (per-country shares).
"""
import io, json, os, re, sys, urllib.request
from datetime import datetime, timezone
import numpy as np, xarray as xr, geopandas as gpd
from shapely.geometry import Point
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = os.path.join(ROOT, "data", "grids")
os.makedirs(G, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (elnino-lac-tracker)"}
W, E, S, N = -125.0, -25.0, -60.0, 33.0
MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
MON_ES = "ene feb mar abr may jun jul ago sep oct nov dic".split()


def get(url, timeout=180):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read()


def merc(lat):
    return np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def to_png(rgba_fn, data, lats, lons, name, height=900):
    """data[lat, lon] on a regular grid (any lat order) -> PNG whose rows are uniform in Mercator y."""
    if lats[0] > lats[-1]:
        data, lats = data[::-1], lats[::-1]
    lon_t = np.linspace(W, E, int(height * (E - W) / (merc(N) - merc(S)) / 57.3) or 1)
    y_t = np.linspace(merc(N), merc(S), height)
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
        out[m, :3] = [int(col[i:i + 2], 16) for i in (1, 3, 5)]
        out[m, 3] = alpha
    return out


meta = {"bounds": [[S, W], [N, E]], "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "layers": {}}
countries = gpd.read_file(os.path.join(ROOT, "data", "geo", "countries.geojson"))
context = gpd.read_file(os.path.join(ROOT, "data", "geo", "context.geojson"))
land = gpd.GeoDataFrame(geometry=list(countries.geometry) + list(context.geometry), crs=countries.crs)
stats = {r.iso3: {} for r in countries.itertuples()}


def cells_by_country(lats, lons, buffer_deg=0.0):
    """Map each grid cell centre to an ISO3 (land) — returns array of iso3 or ''."""
    LO, LA = np.meshgrid(lons, lats)
    pts = gpd.GeoDataFrame(geometry=[Point(x, y) for x, y in zip(LO.ravel(), LA.ravel())], crs=countries.crs)
    j = gpd.sjoin(pts, countries[["iso3", "geometry"]], how="left", predicate="within")
    j = j[~j.index.duplicated()]
    return j["iso3"].fillna("").values.reshape(LO.shape)


# ---------------- SST anomaly (OISST NRT, ERDDAP) ----------------
SST_LEV = [-30, -2, -1, -0.5, 0.5, 1, 2, 3, 4, 5, 6, 30]
SST_COL = ["#3b6fb6", "#7ea6d6", "#bcd3ec", None, "#fbe2d5", "#f6bfa6", "#ef9374", "#e0634a", "#c43a31", "#99172a", "#5e0a1f"]
try:
    das = get("https://coastwatch.pfeg.noaa.gov/erddap/griddap/ncdcOisst21NrtAgg_LonPM180.das").decode("latin-1")
    tmax = float(re.search(r"time \{.*?actual_range ([\d.e+]+), ([\d.e+]+);", das, re.S).group(2))
    t1 = datetime.fromtimestamp(tmax, timezone.utc)
    t0 = datetime.fromtimestamp(tmax - 6 * 86400, timezone.utc)
    q = (f"anom[({t0:%Y-%m-%dT12:00:00Z}):1:({t1:%Y-%m-%dT12:00:00Z})][(0.0)][({S}):2:({N})][({W}):2:({E})]")
    raw = get("https://coastwatch.pfeg.noaa.gov/erddap/griddap/ncdcOisst21NrtAgg_LonPM180.nc?" + urllib.parse.quote(q, safe=":()[]"), 600)
    ds = xr.open_dataset(io.BytesIO(raw))
    a = ds.anom.mean("time").squeeze()
    lats, lons, v = a.latitude.values, a.longitude.values, a.values
    def sst_rgba(sub):
        out = np.zeros(sub.shape + (4,), np.uint8)
        for lo, hi, col in zip(SST_LEV[:-1], SST_LEV[1:], SST_COL):
            if col:
                m = (sub >= lo) & (sub < hi)
                out[m, :3] = [int(col[i:i + 2], 16) for i in (1, 3, 5)]
                out[m, 3] = 225
        return out
    to_png(sst_rgba, np.where(np.isnan(v), -99, v), lats, lons, "sst_anom.png")
    meta["layers"]["sst"] = {"file": "sst_anom.png", "from": f"{t0:%Y-%m-%d}", "to": f"{t1:%Y-%m-%d}",
                             "levels": SST_LEV, "colors": SST_COL,
                             "source": "NOAA OISST v2.1 (preliminary), anomaly vs 1991-2020, 7-day mean",
                             "url": "https://www.ncei.noaa.gov/products/optimum-interpolation-sst"}
    # per-country: max and mean anomaly in ocean cells within ~250 km of the coast
    LO, LA = np.meshgrid(lons, lats)
    ocean = ~np.isnan(v)
    for r in countries.itertuples():
        minx, miny, maxx, maxy = r.geometry.bounds
        m = ocean & (LO > minx - 2.5) & (LO < maxx + 2.5) & (LA > miny - 2.5) & (LA < maxy + 2.5)
        if m.sum() == 0:
            continue
        idx = np.where(m)
        near = [k for k, (y, x) in enumerate(zip(LA[idx], LO[idx])) if r.geometry.distance(Point(x, y)) < 2.3]
        if not near:
            continue
        vals = v[idx][near]
        stats[r.iso3]["sst_max"] = round(float(np.nanmax(vals)), 1)
        stats[r.iso3]["sst_mean"] = round(float(np.nanmean(vals)), 1)
    print("SST", t0.date(), t1.date())
except Exception as e:
    print("SST failed:", e, file=sys.stderr)

# ---------------- NMME seasonal tercile outlooks ----------------
DRY = ["#efd49b", "#d9a24c", "#a86a1e"]
WET = ["#b9dde6", "#62a9c2", "#22708f"]
HOT = ["#f6d0b8", "#e9906a", "#c4452f"]
COLD = ["#cfdcef", "#8fb0db", "#4a74b5"]
try:
    listing = get("https://ftp.cpc.ncep.noaa.gov/NMME/prob/netcdf/").decode()
    months = sorted(set(re.findall(r'prate\.(\d{6})\.prob\.adj\.seas\.nc', listing)))
    ic = months[-1]
    for var, key, below_cols, above_cols, below_key, above_key in [
            ("prate", "rain", DRY, WET, "dry", "wet"), ("tmp2m", "temp", COLD, HOT, "cold", "hot")]:
        raw = get(f"https://ftp.cpc.ncep.noaa.gov/NMME/prob/netcdf/{var}.{ic}.prob.adj.seas.nc", 600)
        ds = xr.open_dataset(io.BytesIO(raw), decode_times=False).load()
        ds = ds.assign_coords(lon=(((ds.lon + 180) % 360) - 180)).sortby("lon")
        ds = ds.sel(lat=slice(N + 1, S - 1), lon=slice(W - 1, E + 1))
        lats, lons = ds.lat.values, ds.lon.values
        iso = cells_by_country(lats, lons)
        landmask = iso != ""
        # context land too (US, France-Guiana etc.)
        LO, LA = np.meshgrid(lons, lats)
        ctx = gpd.sjoin(gpd.GeoDataFrame(geometry=[Point(x, y) for x, y in zip(LO.ravel(), LA.ravel())], crs=countries.crs),
                        context, how="left", predicate="within")
        ctx = ctx[~ctx.index.duplicated()]["index_right"].notna().values.reshape(LO.shape)
        landmask = landmask | ctx
        layers = []
        for k in range(min(3, ds.sizes["target"])):
            tm = int(ds.target.values[k])                      # months since Jan 1960 = first month of season
            y, m0 = 1960 + tm // 12, tm % 12
            season = "".join(MON[(m0 + i) % 12][0] for i in range(3))
            season_es = "-".join(MON_ES[(m0 + i) % 12] for i in range(3))
            label = f"{MON[m0]} {y} – {MON[(m0 + 2) % 12]} {y + (m0 + 2) // 12}"
            label_es = f"{MON_ES[m0]} {y} – {MON_ES[(m0 + 2) % 12]} {y + (m0 + 2) // 12}"
            pb = ds.prob_below.isel(target=k).values
            pa = ds.prob_above.isel(target=k).values
            pn = ds.prob_norm.isel(target=k).values
            if np.nanmax(pa) <= 1.0:
                pa, pb, pn = pa * 100, pb * 100, pn * 100
            # signed: + above dominant, - below dominant, 0 none
            dom = np.where((pa >= pb) & (pa >= pn) & (pa >= 40), pa, np.where((pb > pa) & (pb >= pn) & (pb >= 40), -pb, 0))
            dom = np.where(landmask, np.nan_to_num(dom), 0)
            cols = below_cols[::-1] + [None] + above_cols
            lev = [-101, -60, -50, -40, 40, 50, 60, 101]
            def rgba(sub, cols=cols, lev=lev):
                out = np.zeros(sub.shape + (4,), np.uint8)
                for lo, hi, col in zip(lev[:-1], lev[1:], cols):
                    if col:
                        mm = (sub >= lo) & (sub < hi)
                        out[mm, :3] = [int(col[i:i + 2], 16) for i in (1, 3, 5)]
                        out[mm, 3] = 230
                return out
            fn = to_png(rgba, dom, lats, lons, f"{key}_{k}.png")
            layers.append({"file": fn, "season": season, "label": label, "label_es": label_es})
            for r in countries.itertuples():
                cm = iso == r.iso3
                n = int(cm.sum())
                if n == 0:
                    continue
                st = stats[r.iso3].setdefault(key, [])
                st.append({"season": season,
                           below_key: round(100 * float((dom[cm] <= -40).sum()) / n),
                           above_key: round(100 * float((dom[cm] >= 40).sum()) / n), "cells": n})
        meta["layers"][key] = {"init": f"{MON[int(ic[4:]) - 1]} {ic[:4]}", "seasons": layers,
                               "levels": lev, "colors": cols,
                               "source": f"NOAA CPC NMME probabilistic forecast ({var}), {ic[:4]}-{ic[4:]} initial conditions",
                               "url": "https://www.cpc.ncep.noaa.gov/products/NMME/"}
        print("NMME", var, ic, [l["season"] for l in layers])
except Exception as e:
    print("NMME failed:", e, file=sys.stderr)

old = {}
p = os.path.join(G, "grids.json")
if os.path.exists(p):
    old = json.load(open(p))
for k, v in old.get("layers", {}).items():   # keep the last good layer if a source failed today
    meta["layers"].setdefault(k, v)
json.dump(meta, open(p, "w"), indent=1)
json.dump(stats, open(os.path.join(G, "country_stats.json"), "w"), indent=1)
