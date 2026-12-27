"""Merge curated (raw/) and automatic (data/) inputs into data/site.json, the one file the page reads first.
Also computes the rapid loss estimates (raw/rapid_estimates.json). Standard library only.
"""
import json, math, os
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = lambda *p: os.path.join(ROOT, "raw", *p)
D = lambda *p: os.path.join(ROOT, "data", *p)


def load(p, default=None):
    try:
        return json.load(open(p, encoding="utf-8"))
    except Exception:
        return {} if default is None else default


names = load(R("country_names.json"))
cur = load(R("countries.json"))
fin = load(R("financing.json"))
exp = load(R("expected_losses.json"))
wdi = load(R("wdi.json")).get("data", {})
stats = load(D("grids", "country_stats.json"))
grids = load(D("grids", "grids.json"))
enso = load(D("enso.json"))
events = load(D("events.json"), {"events": []}).get("events", [])
news = load(D("news_feed.json"), {"items": []}).get("items", [])
review = load(R("image_review.json"), {})          # {news_id or image url: "ok" | "hide" | "generic"}
news_hide = set(load(R("news_hide.json"), []))      # news ids to drop (wrong country, not relevant)
wbp = load(D("wb_projects.json"), {}).get("projects", {})
geo = load(D("geo", "countries.geojson"), {"features": []})
SMALL_CARIB = {"ATG", "DMA", "GRD", "KNA", "LCA", "VCT", "ABW", "CUW", "SXM", "MAF", "AIA", "MSR", "VGB", "VIR", "CYM", "TCA", "BLM"}


# ---------------- rapid estimates
def rapid():
    cfg = load(R("rapid_estimates.json"))
    uc, an = cfg.get("unit_costs_usd", {}), cfg.get("analogue", {})
    out = []
    for ev in cfg.get("events", []):
        iso3, x = ev["iso3"], ev["inputs"]
        gdppc = wdi.get(iso3, {}).get("gdppc", 7000)
        k = min(2.0, max(0.6, gdppc / 7000))
        lo, hi, comp = 0.0, 0.0, []

        def add(label, q, rng, note=""):
            nonlocal lo, hi
            if not q:
                return
            a = q[0] if isinstance(q, (list, tuple)) else q
            b = q[1] if isinstance(q, (list, tuple)) else q
            l, h = a * rng[0] * k, b * rng[1] * k
            lo += l; hi += h
            comp.append({"item": label, "qty": q, "unit": [round(rng[0] * k), round(rng[1] * k)], "lo": round(l), "hi": round(h), "note": note})

        hh = x.get("household_size")
        people = x.get("people_affected")
        if not people and x.get("families_affected") and hh:
            people = [x["families_affected"] * hh[0], x["families_affected"] * hh[1]]
        if not people and x.get("people_displaced") and x.get("people_affected_per_displaced"):
            r_ = x["people_affected_per_displaced"]
            people = [x["people_displaced"] * r_[0], x["people_displaced"] * r_[1]]
        homes_aff = x.get("homes_affected")
        if not homes_aff and x.get("homes_affected_from_families"):
            homes_aff = x["families_affected"]
        if not homes_aff and x.get("homes_affected_from_displaced"):
            r_ = x["homes_affected_from_displaced"]
            homes_aff = [x["people_displaced"] / r_[1], x["people_displaced"] / r_[0]]
        destroyed = x.get("homes_destroyed")
        if destroyed is None and x.get("homes_destroyed_share") and homes_aff:
            ha = homes_aff if isinstance(homes_aff, (int, float)) else homes_aff[1]
            destroyed = [ha * x["homes_destroyed_share"][0], ha * x["homes_destroyed_share"][1]]
        if destroyed and homes_aff and isinstance(homes_aff, (int, float)):
            d_hi = destroyed if isinstance(destroyed, (int, float)) else destroyed[1]
            homes_aff = max(0, homes_aff - d_hi)
        add("Homes destroyed (replacement)", destroyed, uc["home_destroyed"])
        add("Homes damaged (repair)", homes_aff, uc["home_affected_repair"])
        add("Bridges", x.get("bridges"), uc["bridge"])
        add("Roads (km)", x.get("road_km"), uc["road_km"])
        add("Crops lost (ha)", x.get("crop_ha_lost"), uc["crop_ha_lost"])
        if x.get("crop_ha_partial"):
            add("Crops partly damaged (ha)", x["crop_ha_partial"], [uc["crop_ha_lost"][0] * uc["crop_ha_partial_share"][0], uc["crop_ha_lost"][1] * uc["crop_ha_partial_share"][1]])
        add("Emergency response and displacement", x.get("people_displaced"), uc["displaced_person_response"])
        # B: analogue
        a_lo = a_hi = None
        if people and an:
            p_lo = people if isinstance(people, (int, float)) else people[0]
            p_hi = people if isinstance(people, (int, float)) else people[1]
            per = [an["loss_usd"][0] / an["people"], an["loss_usd"][1] / an["people"]]
            s = gdppc / an["gdppc"]
            a_lo, a_hi = p_lo * per[0] * s, p_hi * per[1] * s
        gdp = wdi.get(iso3, {}).get("gdp")
        out.append({**{k2: ev[k2] for k2 in ("id", "iso3", "name", "as_of", "lat", "lon", "sources", "missing", "reported_usd", "displaced_note") if k2 in ev},
                    "inputs": x, "scale": round(k, 2), "gdppc": gdppc,
                    "component": {"lo": round(lo), "hi": round(hi), "items": comp},
                    "analogue": {"lo": round(a_lo) if a_lo else None, "hi": round(a_hi) if a_hi else None,
                                 "people": people},
                    "gdp_share": [round(100 * lo / gdp, 3), round(100 * hi / gdp, 3)] if gdp else None})
    return {"method": {k2: v for k2, v in cfg.items() if k2 in ("_note", "unit_costs_usd", "analogue")}, "events": out}


# ---------------- headline figures per country (largest reported value per figure, with its source)
KF = [("deaths", ["deaths"]), ("affected", ["affected"]), ("families", ["families_affected"]),
      ("displaced", ["damnificados", "displaced", "evacuated", "people_sheltered"]),
      ("homes", ["homes_affected"]), ("crop_ha", ["crop_ha_lost", "crop_ha"]), ("ipc3", ["ipc3plus"])]
def key_figures(c):
    out = {}
    for key, fields in KF:
        best = None
        for i in c.get("impacts", []):
            fg = i.get("figures") or {}
            for fl in fields:
                v = fg.get(fl)
                if key == "homes" and fl == "homes_affected" and v is not None:
                    v = v + (fg.get("homes_destroyed") or 0)
                if isinstance(v, (int, float)) and (best is None or v > best["v"]):
                    best = {"v": v, "date": i.get("date"), "source": i.get("source"), "url": i.get("url"), "hazard": i.get("hazard")}
        if best:
            out[key] = best
    out.update(c.get("key_figures") or {})   # curated override in raw/countries.json
    return out


# ---------------- hazard focus (default map view) and flood products
focus = load(R("hazard_focus.json")).get("countries", {}) if os.path.exists(R("hazard_focus.json")) else {}
policy = load(R("policy.json")) if os.path.exists(R("policy.json")) else {}
flood_idx = load(D("floods", "index.json")) if os.path.exists(D("floods", "index.json")) else {}

# ---------------- per-country records
countries = {}
for f in geo["features"]:
    p = f["properties"]
    iso3 = p["iso3"]
    c = cur.get(iso3) or (cur.get("_caribbean_small") if iso3 in SMALL_CARIB else None) or {"status": "watch", "headline": "", "declarations": [], "impacts": [], "money_reported": []}
    items = [i for i in news if iso3 in i["countries"] and i["id"] not in news_hide]
    ev = [e for e in events if iso3 in e["countries"]]
    countries[iso3] = {
        "iso3": iso3, "name_en": p["name_en"], "name_es": p["name_es"], **{k: v for k, v in c.items() if not k.startswith("_")},
        "wdi": wdi.get(iso3, {}), "grid": stats.get(iso3, {}), "financing": fin.get("instruments", {}).get(iso3),
        "readiness": fin.get("readiness", {}).get(iso3), "fin_events": [e for e in fin.get("events", []) if e["iso3"] == iso3],
        "expected": exp.get("countries", {}).get(iso3), "wb_projects": wbp.get(iso3, []),
        "policy": policy.get(iso3),
        "kf": key_figures(c),
        "focus": (focus.get(iso3) or {}).get("focus", []), "floods": flood_idx.get(iso3),
        "n_news": len(items), "n_news_elnino": sum(1 for i in items if i["elnino"]),
        "n_events_active": sum(1 for e in ev if e.get("ongoing")),
    }

# news for the page: drop hidden, mark images reviewed / hidden
out_news = []
for i in news:
    if i["id"] in news_hide:
        continue
    j = {k: v for k, v in i.items() if k not in ("gnews", "tries", "added")}
    j["link"] = i.get("url") or i.get("gnews")
    if i.get("image"):
        rv = review.get(i["id"]) or review.get(i["image"])
        if rv in ("hide", "generic", "broken"):
            j.pop("image")
        elif rv == "ok":
            j["image_ok"] = True
    out_news.append(j)

site = {
    "built": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
    "regional": load(R("regional.json")),
    "enso": {k: enso.get(k) for k in ("cpc", "updated")} | {
        "weekly": (enso.get("weekly") or [])[-60:], "oni_last": (enso.get("oni") or [])[-12:], "roni_last": (enso.get("roni") or [])[-24:],
        "roni_peaks": enso.get("roni_peaks"), "oni_peaks": enso.get("oni_peaks")},
    "grids": grids, "countries": countries, "events": events,
    "expected": {k: v for k, v in exp.items() if k != "countries"},
    "financing_note": fin.get("_note"), "rapid": rapid(),
    "assessments": load(R("assessments.json")).get("items", []) if os.path.exists(R("assessments.json")) else [],
    "assess_candidates": [i for i in (load(D("assessment_candidates.json")) or {}).get("items", []) if i.get("status") != "hide"][:20] if os.path.exists(D("assessment_candidates.json")) else [],
    "policy_region": policy.get("_region"),
    "counts": {"news": len(out_news), "news_geo": sum(1 for i in out_news if "lat" in i), "events_active": sum(1 for e in events if e.get("ongoing")),
               "emergency": sorted(k for k, v in countries.items() if v.get("status") == "emergency")},
}
json.dump(site, open(D("site.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump({"updated": site["built"], "items": out_news}, open(D("news.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("site.json built:", len(countries), "countries,", len(out_news), "news,", len(site["rapid"]["events"]), "rapid estimates")
