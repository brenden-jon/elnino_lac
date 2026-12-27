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
exp = load(R("risk_model.json"))   # pre-impact model (Oct 2026); replaces expected_losses.json (Sept model)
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
drought = load(D("drought", "index.json")) if os.path.exists(D("drought", "index.json")) else {}

# ---------------- World Bank response options, generated from instruments, readiness and the portfolio (curated ones come first)
import re as _re
_has = lambda v: bool(v) and not _re.match(r"^(none|no|n/a|—|-|tbc)\b", str(v).strip(), _re.I)
_num = lambda v: None if not _has(v) else _re.search(r"(?<![A-Za-z])(\d[\d,.]*)(?!\d)(?! ?[A-Z]\d)", _re.sub(r"\(.*?\)", "", str(v)))
_has = lambda v: bool(v) and not _re.match(r"^(none|no|n/a|—|-|tbc)\b", str(v).strip(), _re.I)
GTM_PENDING = _re.compile(r"pending Congress", _re.I)
PURL = "https://projects.worldbank.org/en/projects-operations/project-detail/"


ES_MAP = load(R("i18n_es.json")) if os.path.exists(R("i18n_es.json")) else {}


def _es(v):
    return ES_MAP.get(str(v).strip(), str(v)) if v else v


def auto_options(iso3, c, fin_i, ready, projects, focus):
    """Response options from the financing table and the project list, in English (title/text) and Spanish (title_es/text_es)."""
    out = []
    f = fin_i or {}
    declared = bool(c.get("declarations"))
    cat, rro = str(f.get("wb_catddo") or ""), str(f.get("wb_rro") or "")
    catp = next((p for p in projects if p.get("catddo")), None)
    cat_np = _re.sub(r"\(.*?\)", "", cat)
    pend = bool(_re.search(r"pending|preparation", cat_np, _re.I)) or (cat.strip().lower().startswith("in preparation"))
    if GTM_PENDING.search(cat): pend = True
    url = PURL + catp["id"] if catp else None
    def add(kind, t, t_es, x, x_es, u=None):
        out.append({"kind": kind, "title": t, "text": x, "title_es": t_es, "text_es": x_es, "url": u})
    if _num(cat) and not pend and _re.search(r"\bdisbursed\b|\bdrawn\b", cat, _re.I):
        add("contingent", "Cat DDO already drawn", "Cat DDO ya desembolsado",
            f"{cat}. The contingent line is used; further World Bank support would come from restructuring or emergency components (CERC) of existing projects, or a new operation.",
            f"{_es(cat)}. La línea contingente ya se usó; más apoyo del Banco Mundial tendría que venir de reestructurar proyectos existentes o activar sus componentes de emergencia (CERC), o de una nueva operación.", url)
    elif _num(cat) and not pend:
        n = _num(cat).group(1)
        add("contingent", f"Cat DDO available: US${n}m", f"Cat DDO disponible: US${n} millones",
            f"{cat}. " + ("An emergency declaration is in place, which is the usual drawdown trigger: the priority is confirming the request and the eligible expenditure." if declared else "No national emergency declaration is recorded yet; a declaration (or the agreed trigger) is needed before drawdown.") + " Confirm the undrawn balance with the country team.",
            f"{_es(cat)}. " + ("Hay una declaratoria de emergencia vigente, que es el detonante habitual del desembolso: la prioridad es confirmar la solicitud y el gasto elegible." if declared else "Aún no consta una declaratoria de emergencia nacional; se necesita una declaratoria (o el detonante acordado) antes del desembolso.") + " Confirmar el saldo no desembolsado con el equipo de país.", url)
    elif pend:
        add("contingent", "Cat DDO not yet available", "Cat DDO aún no disponible",
            f"{cat}. Until it is effective there is no World Bank contingent money to draw; accelerating approval or effectiveness is the main lever.",
            f"{_es(cat)}. Hasta que entre en vigor no hay dinero contingente del Banco Mundial para desembolsar; acelerar la aprobación o la entrada en vigor es la principal palanca.", url)
    if _re.match(r"\s*yes", rro, _re.I):
        ne = "not yet effective" in rro
        add("contingent", "Rapid Response Option signed", "Opción de Respuesta Rápida firmada",
            f"RRO: {rro}. It lets the government redirect undisbursed balances of the existing portfolio to the emergency quickly." + (" It still needs to become effective." if ne else ""),
            f"RRO: {_es(rro)}. Permite al gobierno redirigir rápidamente a la emergencia los saldos no desembolsados de la cartera existente." + (" Aún tiene que entrar en vigor." if ne else ""))
    if not out:
        other = [x for x in [_has(f.get("idb_ccf")) and ("IDB ", "BID ", f["idb_ccf"]), _has(f.get("caf")) and not str(f["caf"]).startswith("Member") and ("CAF ", "CAF ", f["caf"]), _has(f.get("ccrif")) and ("CCRIF ", "CCRIF ", f["ccrif"])] if x]
        add("contingent", "No World Bank contingent financing in place", "Sin financiamiento contingente del Banco Mundial",
            "There is no Cat DDO or signed Rapid Response Option." + (" Pre-arranged lines with other partners: " + "; ".join(a + v for a, _, v in other) + "." if other else " No other pre-arranged line was identified."),
            "No hay Cat DDO ni Opción de Respuesta Rápida firmada." + (" Líneas preacordadas con otros socios: " + "; ".join(b + _es(v) for _, b, v in other) + "." if other else " No se identificó otra línea preacordada."))
    ipf = [p for p in projects if not p.get("catddo") and not _re.search(r"development policy|DPL|DPF|DPC|DDO|budget support", p["name"], _re.I)]
    if ipf:
        cand = sorted(ipf, key=lambda p: (not p.get("drm"), -(p.get("usd") or 0)))[:3]
        lst = "; ".join(f"{p['name']} ({p['id']}, US${round((p.get('usd') or 0)/1e6)}m)" for p in cand)
        lst_es = "; ".join(f"{p['name']} ({p['id']}, US${round((p.get('usd') or 0)/1e6)} millones)" for p in cand)
        add("cerc", "Check investment projects for emergency components (CERC)", "Revisar los componentes de emergencia (CERC) de los proyectos de inversión",
            f"{len(ipf)} active investment projects. Those with a Contingent Emergency Response Component can be activated after a declaration" + (" (one is in place)" if declared else "") + ". Candidates to check first: " + lst + ". The projects database does not flag CERCs; check the project documents.",
            f"{len(ipf)} proyecto{'s' if len(ipf) != 1 else ''} de inversión activo{'s' if len(ipf) != 1 else ''}. Los que tienen un Componente Contingente de Respuesta a Emergencias pueden activarse tras una declaratoria" + (" (hay una vigente)" if declared else "") + ". Candidatos a revisar primero: " + lst_es + ". La base de proyectos no marca los CERC; revisar los documentos de los proyectos.")
    sp = (ready or {}).get("sp")
    spp = [p for p in projects if p.get("sp")]
    if sp:
        txt = {"Strong": "Social protection systems are rated strong: pre-agreed top-ups through existing cash transfers can reach affected households within weeks.",
               "Adequate": "Social protection is rated adequate: top-ups for registered households in affected areas are feasible; newly affected households may need temporary enrolment.",
               "Weak": "Social protection is rated weak: cash support will be slow; consider partners' channels (WFP, NGOs) and readiness investment.",
               "Absent": "No usable social protection delivery system was identified."}.get(sp, f"Social protection readiness: {sp}.")
        txt_es = {"Strong": "Los sistemas de protección social se califican como fuertes: los complementos preacordados a través de las transferencias existentes pueden llegar a los hogares afectados en semanas.",
                  "Adequate": "La protección social se califica como adecuada: los complementos para hogares registrados en las zonas afectadas son factibles; los hogares recién afectados pueden necesitar inscripción temporal.",
                  "Weak": "La protección social se califica como débil: el apoyo en efectivo será lento; considerar los canales de socios (PMA, ONG) e invertir en preparación.",
                  "Absent": "No se identificó un sistema de entrega de protección social utilizable."}.get(sp, "Preparación de la protección social: " + {"Unknown": "desconocida"}.get(sp, sp) + ".")
        if spp:
            pl = "; ".join(f"{p['name']} ({p['id']})" for p in spp[:3])
            txt += " Projects with social protection: " + pl + "."
            txt_es += " Proyectos con protección social: " + pl + "."
        add("sp", "Reach households through social protection", "Llegar a los hogares a través de la protección social", txt, txt_es, PURL + spp[0]["id"] if spp else None)
    if "drought" in focus or "food" in focus:
        ag = [p for p in projects if not p.get("catddo") and not _re.search(r"development policy|DPL|DPF|DPC", p["name"], _re.I) and any(s in (p.get("sectors") or []) for s in ("Agriculture, Fishing and Forestry", "Agriculture", "Water"))]
        if ag:
            add("project", "Agriculture and water projects that could support a drought response", "Proyectos de agricultura y agua que podrían apoyar la respuesta a la sequía",
                "; ".join(f"{p['name']} ({p['id']}, US${round((p.get('usd') or 0)/1e6)}m)" for p in ag[:4]) + ". Options include restructuring towards seeds and inputs before planting, water trucking or emergency water supply.",
                "; ".join(f"{p['name']} ({p['id']}, US${round((p.get('usd') or 0)/1e6)} millones)" for p in ag[:4]) + ". Las opciones incluyen reestructurar hacia semillas e insumos antes de la siembra, distribución de agua en camiones o abastecimiento de agua de emergencia.", PURL + ag[0]["id"])
    return out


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
        "response_options": (c.get("response_options") or []) + ([] if c.get("response_options") else auto_options(iso3, c, fin.get("instruments", {}).get(iso3), fin.get("readiness", {}).get(iso3), wbp.get(iso3, []), (focus.get(iso3) or {}).get("focus", []))) if (fin.get("instruments", {}).get(iso3) or wbp.get(iso3)) else [],
        "response_options_auto": not c.get("response_options"),
        "kf": key_figures(c),
        "focus": (focus.get(iso3) or {}).get("focus", []), "floods": flood_idx.get(iso3), "drought": (drought.get("countries") or {}).get(iso3),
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
    "grids": grids, "drought_meta": {k: v for k, v in drought.items() if k != "countries"}, "countries": countries, "events": events,
    "expected": {k: v for k, v in exp.items() if k != "countries"},
    "financing_note": fin.get("_note"), "rapid": rapid(),
    "assessments": load(R("assessments.json")).get("items", []) if os.path.exists(R("assessments.json")) else [],
    "assess_candidates": [i for i in (load(D("assessment_candidates.json")) or {}).get("items", []) if i.get("status") != "hide"][:20] if os.path.exists(D("assessment_candidates.json")) else [],
    "policy_region": policy.get("_region"),
    "i18n_es": ES_MAP,
    "counts": {"news": len(out_news), "news_geo": sum(1 for i in out_news if "lat" in i), "events_active": sum(1 for e in events if e.get("ongoing")),
               "emergency": sorted(k for k, v in countries.items() if v.get("status") == "emergency")},
}
json.dump(site, open(D("site.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump({"updated": site["built"], "items": out_news}, open(D("news.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("site.json built:", len(countries), "countries,", len(out_news), "news,", len(site["rapid"]["events"]), "rapid estimates")
