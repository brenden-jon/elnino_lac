"""One-off: build the static geography files the site and the feed scripts use.

  data/geo/countries.geojson  World Bank Official Boundaries (admin0, 10m), LAC countries, simplified
  data/geo/context.geojson    other land in the map window (non-clickable background)
  data/geo/gazetteer.json     GeoNames places (pop >= 15,000) + first-level admin units for LAC, used to geolocate news

usage: python scripts/setup_geo.py <WB_countries_Admin0_10m.shp> <cities15000.txt> <admin1CodesASCII.txt>
Downloads: https://datacatalogfiles.worldbank.org/ddh-published/0038272/DR0046659/wb_countries_admin0_10m.zip
           https://download.geonames.org/export/dump/cities15000.zip, .../admin1CodesASCII.txt
"""
import json, os, sys, unicodedata
import geopandas as gpd
from shapely.geometry import box

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "geo")
os.makedirs(OUT, exist_ok=True)
BBOX = box(-120, -60, -30, 33)

shp, cities, admin1 = sys.argv[1:4]
c = gpd.read_file(shp)
c = c[c.intersects(BBOX)].copy()
c["geometry"] = c.geometry.intersection(BBOX).simplify(0.02, preserve_topology=True)
lac = c[(c.REGION_WB == "Latin America & Caribbean") & (c.ISO_A3 != "-99")].copy()
# WB rules: Falkland Islands shown grey, not as a clickable country; named "Falkland Islands (UK)/Islas Malvinas"
lac = lac[lac.ISO_A3 != "FLK"]
other = c[~c.index.isin(lac.index)].copy()
lac = lac[["ISO_A3", "NAME_EN", "NAME_ES", "NAME_PT", "TYPE", "geometry"]].rename(
    columns={"ISO_A3": "iso3", "NAME_EN": "name_en", "NAME_ES": "name_es", "NAME_PT": "name_pt", "TYPE": "type"})
lac["geometry"] = lac.geometry.buffer(0)
lac.to_file(os.path.join(OUT, "countries.geojson"), driver="GeoJSON", COORDINATE_PRECISION=3)
other["name_en"] = other.apply(lambda r: "Falkland Islands (UK)/Islas Malvinas" if r.ISO_A3 == "FLK" else r.NAME_EN, axis=1)
other[["name_en", "geometry"]].to_file(os.path.join(OUT, "context.geojson"), driver="GeoJSON", COORDINATE_PRECISION=3)
print(len(lac), "LAC polygons,", len(other), "context polygons")

# ---- gazetteer
ISO2 = {r.ISO_A2: r.ISO_A3 for r in c.itertuples() if r.REGION_WB == "Latin America & Caribbean" and r.ISO_A2 not in ("-99", None)}
fold = lambda s: unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
STOP = {fold(w) for w in """paz libertad progreso esperanza victoria union concordia providencia independencia
    constitucion mercedes dolores rosario trinidad colon florida santa santo san general capital centro norte sur
    oriente occidente nueva nuevo puerto villa ciudad la el los las rio lago mar playa monte salto fortaleza
    belen nazaret salvador natal vitoria vitória boa vista campo grande alegria porvenir guadalupe carmen
    america bolivar sucre""".split()}
places = []
a1 = {}
for line in open(admin1, encoding="utf-8"):
    code, name, ascii_name, gid = line.rstrip("\n").split("\t")
    cc = code.split(".")[0]
    if cc in ISO2:
        a1[code] = name
        places.append({"n": name, "c": ISO2[cc], "k": "admin1"})
for line in open(cities, encoding="utf-8"):
    f = line.rstrip("\n").split("\t")
    cc = f[8]
    if cc not in ISO2:
        continue
    places.append({"n": f[1], "c": ISO2[cc], "k": "place", "lat": round(float(f[4]), 3), "lon": round(float(f[5]), 3),
                   "pop": int(f[14] or 0), "a1": a1.get(f"{cc}.{f[10]}", "")})
# admin1 coordinates = population-weighted mean of its places
for p in places:
    if p["k"] == "admin1":
        sub = [q for q in places if q["k"] == "place" and q["c"] == p["c"] and q.get("a1") == p["n"]]
        if sub:
            w = sum(q["pop"] for q in sub) or 1
            p["lat"] = round(sum(q["lat"] * q["pop"] for q in sub) / w, 3)
            p["lon"] = round(sum(q["lon"] * q["pop"] for q in sub) / w, 3)
            p["pop"] = w
places = [p for p in places if "lat" in p and len(fold(p["n"])) >= 4 and fold(p["n"]) not in STOP]
json.dump(places, open(os.path.join(OUT, "gazetteer.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print(len(places), "gazetteer entries")
