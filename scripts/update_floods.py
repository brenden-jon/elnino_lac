#!/usr/bin/env python3
"""Daily flood-situation products for flood-focus countries (raw/hazard_focus.json, "flood_products").

For each country:
  1. Observed flood extent: Copernicus EMS Global Flood Monitoring (GFM, Sentinel-1 radar, ~20 m) via the
     GloFAS WMS, composited over the last N days. Flood pixels are taken by their colour, so the satellite
     footprints and date stamps the WMS draws are dropped. Output: data/floods/{ISO}_observed.png (Web Mercator,
     coloured by how recent the observation is) + stats.
  2. People in the mapped flood area: WorldPop 2020 1 km (UN-adjusted) x flooded share of each cell (lower bound)
     and all people in cells touching flood water (upper bound).
  3. Localities in or next to flood water: GeoNames populated places (feature class P).
  4. River gauges (Paraguay: DMH, conventional stations; 15-day series accumulated over time).
Writes data/floods/{ISO}.json and data/floods/index.json. Needs numpy and pillow.
"""
import io, json, math, os, re, sys, time, html, zipfile, urllib.request
from datetime import datetime, timedelta, timezone
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = lambda *p: os.path.join(ROOT, "data", *p)
R = lambda *p: os.path.join(ROOT, "raw", *p)
CACHE = os.path.join(ROOT, ".cache"); os.makedirs(CACHE, exist_ok=True); os.makedirs(D("floods"), exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (elnino-lac tracker; open data)"}
WMS = "https://ows.globalfloods.eu/glofas-ows/ows.py"
DAYS = int(os.environ.get("GFM_DAYS", "12"))
RES = float(os.environ.get("GFM_RES", "250"))      # metres per pixel in Web Mercator
FLOOD_RGB = np.array([232, 76, 120])               # GFM observed flood extent colour in the GloFAS WMS
R_EARTH = 6378137.0


def get(url, timeout=90, tries=3):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except Exception as e:
            if k == tries - 1:
                raise
            time.sleep(3 * (k + 1))


def merc(lon, lat):
    return R_EARTH * math.radians(lon), R_EARTH * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def inv_y(y):
    return math.degrees(2 * math.atan(math.exp(y / R_EARTH)) - math.pi / 2)


def cached(url, name, max_age_days=30):
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) == 0 or time.time() - os.path.getmtime(p) > max_age_days * 86400:
        data = get(url, timeout=180)
        open(p, "wb").write(data)
    return p


# ------------------------------------------------------------------ 1. observed flood (GFM)
FAILED = [0, 0]   # failed, ok tile requests


def gfm_composite(bbox):
    FAILED[0] = FAILED[1] = 0
    x0, y0 = merc(bbox[0], bbox[1]); x1, y1 = merc(bbox[2], bbox[3])
    W, H = int((x1 - x0) / RES), int((y1 - y0) / RES)
    tw, th = 2048, 2048
    nx, ny = math.ceil(W / tw), math.ceil(H / th)
    W, H = nx * tw, ny * th
    x1, y1 = x0 + W * RES, y0 + H * RES
    age = np.zeros((H, W), np.uint8)               # 0 = no flood seen; otherwise 1 + days before today (most recent wins)
    seen = []
    today = datetime.now(timezone.utc).date()
    for d in range(DAYS):
        day = today - timedelta(days=d)
        hit = 0
        for j in range(ny):
            for i in range(nx):
                bx0, bx1 = x0 + i * tw * RES, x0 + (i + 1) * tw * RES
                by1, by0 = y1 - j * th * RES, y1 - (j + 1) * th * RES
                url = (f"{WMS}?service=WMS&request=GetMap&version=1.3.0&layers=gfm_observed_flood_extent_group_layer&styles="
                       f"&crs=EPSG:3857&bbox={bx0:.0f},{by0:.0f},{bx1:.0f},{by1:.0f}&width={tw}&height={th}"
                       f"&format=image/png&transparent=true&time={day}T00:00:00Z")
                try:
                    a = np.asarray(Image.open(io.BytesIO(get(url))).convert("RGBA"))
                except Exception as e:
                    print("  gfm tile failed", day, e); FAILED[0] += 1; continue
                FAILED[1] += 1
                m = (np.abs(a[..., :3].astype(int) - FLOOD_RGB).max(axis=2) <= 8) & (a[..., 3] > 200)
                if m.any():
                    sub = age[j * th:(j + 1) * th, i * tw:(i + 1) * tw]
                    sub[m & (sub == 0)] = d + 1
                    hit += int(m.sum())
        if hit:
            seen.append({"date": str(day), "pixels": hit})
        print(f"  GFM {day}: {hit} flood pixels")
    if FAILED[0] > 0.2 * (FAILED[0] + FAILED[1]):
        raise RuntimeError(f"too many failed GFM tiles ({FAILED[0]} of {sum(FAILED)}); keeping the previous map")
    lat0, lat1 = inv_y(y0), inv_y(y1)
    return age, {"bounds": [[lat0, bbox[0]], [lat1, merc_inv_x(x1)]], "x0": x0, "y1": y1, "W": W, "H": H, "passes": seen}


def merc_inv_x(x):
    return math.degrees(x / R_EARTH)


def pool_age(age, k):
    """Overview: k x k blocks keep their most recent flood observation, so thin river floods stay visible zoomed out."""
    H, W = age.shape[0] // k * k, age.shape[1] // k * k
    a = age[:H, :W].astype(np.int16).reshape(H // k, k, W // k, k)
    a = np.where(a == 0, 999, a).min(axis=(1, 3))
    return np.where(a == 999, 0, a).astype(np.uint8)


def write_overlay(age, path):
    rgba = np.zeros(age.shape + (4,), np.uint8)
    for lo, hi, col in [(1, 3, (200, 0, 30, 245)), (4, 7, (232, 62, 90, 235)), (8, 99, (246, 128, 150, 225))]:
        m = (age >= lo) & (age <= hi)
        rgba[m] = col
    # thin out: a 250 m grid is plenty for the web; keep PNG small with a palette
    Image.fromarray(rgba, "RGBA").quantize(colors=8, method=Image.Quantize.FASTOCTREE).save(path, optimize=True)


def pixel_latlons(meta, rows, cols):
    lon = np.degrees((meta["x0"] + (cols + .5) * RES) / R_EARTH)
    y = meta["y1"] - (rows + .5) * RES
    lat = np.degrees(2 * np.arctan(np.exp(y / R_EARTH)) - np.pi / 2)
    return lat, lon


# ------------------------------------------------------------------ 2. people in the flood area (WorldPop)
def exposure(iso3, age, meta):
    url = f"https://data.worldpop.org/GIS/Population/Global_2000_2020_1km_UNadj/2020/{iso3}/{iso3.lower()}_ppp_2020_1km_Aggregated_UNadj.tif"
    im = Image.open(cached(url, f"pop_{iso3}.tif", 365))
    pop = np.asarray(im, dtype="float64").copy(); pop[pop < 0] = 0
    tie, scale = im.tag_v2.get(33922), im.tag_v2.get(33550)
    lon0, lat0, dx, dy = tie[3], tie[4], scale[0], scale[1]
    rr, cc = np.nonzero(age)
    if not len(rr):
        return {"lo": 0, "hi": 0, "pop_total": round(float(pop.sum()))}, pop, (lon0, lat0, dx, dy)
    lat, lon = pixel_latlons(meta, rr, cc)
    pi = ((lat0 - lat) / dy).astype(int); pj = ((lon - lon0) / dx).astype(int)
    ok = (pi >= 0) & (pi < pop.shape[0]) & (pj >= 0) & (pj < pop.shape[1])
    pi, pj, lat = pi[ok], pj[ok], lat[ok]
    px_area = (RES * np.cos(np.radians(lat))) ** 2                      # true m2 of each flood pixel
    flooded = np.zeros(pop.shape); np.add.at(flooded, (pi, pj), px_area)
    rows_lat = lat0 - (np.arange(pop.shape[0]) + .5) * dy
    cell_area = (dx * 111320.0) * (dy * 111320.0) * np.cos(np.radians(rows_lat))[:, None]
    frac = np.clip(flooded / cell_area, 0, 1)
    return {"lo": round(float((pop * frac).sum())), "hi": round(float(pop[flooded > 0].sum())), "pop_total": round(float(pop.sum()))}, pop, (lon0, lat0, dx, dy)


# ------------------------------------------------------------------ 3. localities in or next to flood water (GeoNames)
def localities(iso2, age, meta, radius_px=4):
    z = zipfile.ZipFile(cached(f"https://download.geonames.org/export/dump/{iso2}.zip", f"gn_{iso2}.zip", 60))
    adm = {}
    for line in open(cached("https://download.geonames.org/export/dump/admin1CodesASCII.txt", "admin1.txt", 120), encoding="utf-8"):
        k, name = line.split("\t")[:2]; adm[k] = name
    out = []
    H, W = age.shape
    for line in z.read(f"{iso2}.txt").decode("utf-8").splitlines():
        f = line.split("\t")
        if len(f) < 15 or f[6] != "P":
            continue
        lat, lon = float(f[4]), float(f[5])
        x, y = merc(lon, lat)
        c, r = int((x - meta["x0"]) / RES), int((meta["y1"] - y) / RES)
        if not (radius_px <= r < H - radius_px and radius_px <= c < W - radius_px):
            continue
        win = age[r - radius_px:r + radius_px + 1, c - radius_px:c + radius_px + 1]
        if win.any():
            out.append({"name": f[1], "admin1": adm.get(f"{iso2}.{f[10]}", ""), "lat": round(lat, 4), "lon": round(lon, 4),
                        "pop": int(f[14] or 0), "fcode": f[7], "days_ago": int(win[win > 0].min()) - 1})
    out.sort(key=lambda o: (-o["pop"], o["name"]))
    return out


def localities_ne(iso3, age, meta, radius_px=4):
    """Fallback when GeoNames is unreachable: Natural Earth populated places (towns and cities only)."""
    p = cached("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson", "ne_places.geojson", 365)
    H, W = age.shape
    out = []
    for ft in json.load(open(p, encoding="utf-8"))["features"]:
        q = ft["properties"]
        if q.get("adm0_a3") != iso3:
            continue
        lat, lon = float(q["latitude"]), float(q["longitude"])
        x, y = merc(lon, lat)
        c, r = int((x - meta["x0"]) / RES), int((meta["y1"] - y) / RES)
        rr = radius_px * 2
        if not (rr <= r < H - rr and rr <= c < W - rr):
            continue
        win = age[r - rr:r + rr + 1, c - rr:c + rr + 1]
        if win.any():
            out.append({"name": q["name"], "admin1": q.get("adm1name") or "", "lat": round(lat, 4), "lon": round(lon, 4),
                        "pop": int(q.get("pop_max") or 0), "fcode": "PPL", "days_ago": int(win[win > 0].min()) - 1})
    out.sort(key=lambda o: (-o["pop"], o["name"]))
    return out


# ------------------------------------------------------------------ 4. river gauges (Paraguay DMH)
def num(s):
    m = re.search(r"-?\d+(?:\.\d+)?", s.replace(",", "."))
    return float(m.group()) if m else None


def dmh_gauges(iso2, prev):
    base = "https://www.meteorologia.gov.py/nivel-rio/"
    page = get(base + "indexconvencional.php", timeout=45, tries=3).decode("utf-8", "replace")
    parts = page.split("<table")
    gn = {}
    z = zipfile.ZipFile(cached(f"https://download.geonames.org/export/dump/{iso2}.zip", f"gn_{iso2}.zip", 60))
    for line in z.read(f"{iso2}.txt").decode("utf-8").splitlines():
        f = line.split("\t")
        if len(f) > 14 and f[6] == "P":
            key = re.sub(r"[^a-z]", "", f[2].lower())
            if key not in gn or int(f[14] or 0) > gn[key][2]:
                gn[key] = (float(f[4]), float(f[5]), int(f[14] or 0))
    manual = {"puertoladariobrasil": (-19.0, -57.6), "puertomurtinhobrasil": (-21.70, -57.88), "caceresbrasil": (-16.07, -57.68),
              "islamargarita": (-21.69, -57.86), "itaenramada": (-25.40, -57.62), "panchitolopez": (-27.39, -55.86),
              "estacionarirai": (-26.0, -57.3), "bahianegra": (-20.23, -58.17), "vallemi": (-22.15, -57.95), "rosario": (-24.45, -57.13), "puertoantequera": (-24.08, -57.20), "sancosmeysandamian": (-27.31, -56.33), "pasodepatria": (-27.30, -58.57)}
    stations, prevmap = [], {s["code"]: s for s in (prev or {}).get("stations", [])}
    t_start, fails = time.time(), 0
    for k, p in enumerate(parts[1:]):
        heads = [html.unescape(re.sub(r"<[^>]+>", "", m)).strip() for m in re.findall(r"<h\d[^>]*>.*?</h\d>|<strong>.*?</strong>|<b>.*?</b>", re.sub(r"<script.*?</script>", "", parts[k][-1500:], flags=re.S), flags=re.S)]
        river = next((h for h in reversed(heads) if h.upper().startswith("RIO")), "").title().replace("Rio ", "Río ")
        tbl = p.split("</table>")[0]
        for row in re.findall(r"<tr.*?</tr>", tbl, flags=re.S):
            cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<t[dh].*?</t[dh]>", row, flags=re.S)]
            code = re.search(r"code=(\d+)", row)
            if len(cells) < 6 or not code or cells[0] == "LOCALIDAD":
                continue
            mx = re.match(r"\s*(-?[\d.]+)m\s*-->\s*([\d-]+)", cells[5]); mn = re.match(r"\s*(-?[\d.]+)m\s*-->\s*([\d-]+)", cells[4])
            d = datetime.strptime(cells[1], "%d-%m-%Y").date()
            key = re.sub(r"[^a-z]", "", cells[0].lower().replace("á", "a").replace("é", "e").replace("í", "i").replace("ó", "o").replace("ú", "u").replace("ñ", "n"))
            ll = manual.get(key) or (gn.get(key)[:2] if gn.get(key) else None)
            st = {"code": code.group(1), "name": cells[0], "river": river, "date": str(d), "level": num(cells[2]), "change_cm": num(cells[3]),
                  "max": float(mx.group(1)) if mx else None, "max_date": str(datetime.strptime(mx.group(2), "%d-%m-%Y").date()) if mx else None,
                  "min": float(mn.group(1)) if mn else None, "lat": ll[0] if ll else None, "lon": ll[1] if ll else None,
                  "url": base + "vermas_convencional.php?code=" + code.group(1)}
            # 15-day series, merged with what we already hold
            series = {r["d"]: r["v"] for r in prevmap.get(st["code"], {}).get("series", [])}
            if d >= datetime.now(timezone.utc).date() - timedelta(days=40) and time.time() - t_start < 240 and fails < 4:
                try:
                    det = get(st["url"], timeout=25, tries=1).decode("utf-8", "replace")
                    for r in re.findall(r"<tr.*?</tr>", det, flags=re.S):
                        c2 = [re.sub(r"<[^>]+>", "", c).strip() for c in re.findall(r"<td.*?</td>", r, flags=re.S)]
                        if len(c2) >= 2 and re.match(r"\d\d-\d\d-\d{4}", c2[0]):
                            series[str(datetime.strptime(c2[0], "%d-%m-%Y").date())] = num(c2[1])
                    time.sleep(.3)
                except Exception as e:
                    fails += 1
                    print("  gauge series failed", cells[0], e)
            if st["level"] is not None:
                series[st["date"]] = st["level"]          # always keep today's reading, so the series builds up daily
            st["series"] = [{"d": k2, "v": v} for k2, v in sorted(series.items())][-120:]
            stations.append(st)
    return {"source": "Dirección de Meteorología e Hidrología (DMH), Paraguay", "url": base + "indexconvencional.php", "stations": stations}


# ------------------------------------------------------------------ 5. where people live (WorldPop density, Web Mercator PNG)
def pop_overlay(iso3, bbox):
    url = f"https://data.worldpop.org/GIS/Population/Global_2000_2020_1km_UNadj/2020/{iso3}/{iso3.lower()}_ppp_2020_1km_Aggregated_UNadj.tif"
    im = Image.open(cached(url, f"pop_{iso3}.tif", 365))
    pop = np.asarray(im, dtype="float64").copy(); pop[pop < 0] = 0
    tie, scale = im.tag_v2.get(33922), im.tag_v2.get(33550)
    lon0, lat0, dx, dy = tie[3], tie[4], scale[0], scale[1]
    lat1 = lat0 - pop.shape[0] * dy; lon1 = lon0 + pop.shape[1] * dx
    y0, y1 = merc(0, lat1)[1], merc(0, lat0)[1]
    H = pop.shape[0]
    ys = y1 - (np.arange(H) + .5) * (y1 - y0) / H                  # rows uniform in Mercator y
    lats = np.degrees(2 * np.arctan(np.exp(ys / R_EARTH)) - np.pi / 2)
    rows = np.clip(((lat0 - lats) / dy).astype(int), 0, pop.shape[0] - 1)
    p = pop[rows]
    # people per km2 classes: 25, 100, 500, 1500, 5000+
    lev = [25, 100, 500, 1500, 5000]
    cols = [(0, 0, 0, 0), (226, 220, 208, 120), (196, 184, 164, 150), (156, 138, 112, 180), (110, 92, 70, 205), (62, 50, 38, 225)]
    k = np.digitize(p, lev)
    rgba = np.array(cols, np.uint8)[k]
    Image.fromarray(rgba, "RGBA").save(D("floods", f"{iso3}_pop.png"), optimize=True)
    return {"file": f"{iso3}_pop.png", "bounds": [[lat1, lon0], [lat0, lon1]], "levels": lev,
            "colors": ["#%02x%02x%02x" % c[:3] for c in cols[1:]], "source": "WorldPop 2020, 1 km, UN-adjusted"}


# ------------------------------------------------------------------ main
def main():
    focus = json.load(open(R("hazard_focus.json"), encoding="utf-8"))
    only = set(a.upper() for a in sys.argv[1:])
    index = {}
    if os.path.exists(D("floods", "index.json")):
        index = json.load(open(D("floods", "index.json")))
    for iso3, f in focus["countries"].items():
        prod = f.get("flood_products") or []
        if not prod or (only and iso3 not in only):
            continue
        print(iso3, prod)
        prev = json.load(open(D("floods", f"{iso3}.json"))) if os.path.exists(D("floods", f"{iso3}.json")) else {}
        out = {"iso3": iso3, "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")}
        if "gfm" in prod and os.environ.get("SKIP_GFM") and "observed" in prev:
            for k in ("observed", "exposure", "localities"):
                if k in prev: out[k] = prev[k]
        elif "gfm" in prod:
            try:
                age, meta = gfm_composite(f["bbox"])
                write_overlay(age, D("floods", f"{iso3}_observed.png"))
                write_overlay(pool_age(age, 4), D("floods", f"{iso3}_observed_lo.png"))
                rr, cc = np.nonzero(age)
                lat, _ = pixel_latlons(meta, rr, cc)
                area = float(((RES * np.cos(np.radians(lat))) ** 2).sum() / 1e6)
                recent = age[(age >= 1) & (age <= 3)].size
                out["observed"] = {"file": f"{iso3}_observed.png", "file_lo": f"{iso3}_observed_lo.png", "bounds": meta["bounds"], "days": DAYS, "res_m": RES,
                                   "passes": meta["passes"], "area_km2": round(area), "pixels_last3": int(recent),
                                   "source": "Copernicus EMS Global Flood Monitoring (Sentinel-1), via GloFAS WMS",
                                   "url": "https://global-flood.emergency.copernicus.eu/"}
                ex, _, _ = exposure(iso3, age, meta)
                out["exposure"] = {**ex, "source": "WorldPop 2020, 1 km, UN-adjusted", "url": "https://hub.worldpop.org/"}
                try:
                    locs = localities(f["iso2"], age, meta)
                    out["localities"] = {"n": len(locs), "items": locs[:300], "source": "GeoNames populated places", "radius_m": int(4 * RES)}
                except Exception as e:
                    print("  GeoNames failed, using Natural Earth towns:", e)
                    locs = localities_ne(iso3, age, meta)
                    out["localities"] = {"n": len(locs), "items": locs[:300], "source": "Natural Earth populated places (towns and cities only)", "radius_m": int(8 * RES)}
                print(f"  area {area:.0f} km2; people {ex['lo']:,}-{ex['hi']:,}; localities {len(locs)}")
            except Exception as e:
                print("  GFM product failed:", e)
                for k in ("observed", "exposure", "localities"):
                    if k in prev: out[k] = prev[k]
        try:
            out["pop"] = pop_overlay(iso3, f["bbox"])
        except Exception as e:
            print("  pop overlay failed:", e)
            if "pop" in prev: out["pop"] = prev["pop"]
        if "gauges_dmh" in prod:
            try:
                out["gauges"] = dmh_gauges(f["iso2"], prev.get("gauges"))
                print("  gauges", len(out["gauges"]["stations"]))
            except Exception as e:
                print("  gauges failed:", e)
                if "gauges" in prev: out["gauges"] = prev["gauges"]
        json.dump(out, open(D("floods", f"{iso3}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        index[iso3] = out["updated"]
    json.dump(index, open(D("floods", "index.json"), "w"), indent=0)


if __name__ == "__main__":
    main()
