"""Automatic feed refresh, run by .github/workflows/update.yml (standard library only).

  - NOAA CPC: weekly Niño indices, ONI, ENSO diagnostic discussion (status, synopsis, next issue)
  - GDACS: flood, drought, tropical cyclone and wildfire events in Latin America and the Caribbean
  - Google News RSS: El Niño and hazard news per country (es / pt / en / fr), geolocated with the
    GeoNames gazetteer (data/geo/gazetteer.json), publisher link decoded and lead image (og:image) read
Writes data/enso.json, data/events.json, data/news_feed.json (accumulating, de-duplicated), then runs build_data.py.
No judgement here: anything that needs checking is done by hand in raw/ (see UPDATING.md).
"""
import email.utils, hashlib, html as H, http.client, json, os, re, subprocess, sys, time, unicodedata
import urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = lambda *p: os.path.join(ROOT, *p)
NOW = datetime.now(timezone.utc)
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
START = datetime(2026, 6, 1, tzinfo=timezone.utc)          # El Niño declared by NOAA June 2026
KEEP_DAYS = 150
MAX_DECODE = int(os.environ.get("MAX_DECODE", "150"))      # new articles to resolve per run
T_BUDGET = float(os.environ.get("T_BUDGET", "900"))         # seconds for the news part
T0 = time.time()


def get(url, data=None, headers=None, timeout=40, limit=None):
    req = urllib.request.Request(url, data=data, headers=headers or UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        if limit:
            try:
                return r.read(limit)
            except http.client.IncompleteRead as e:
                return e.partial
        return r.read()


def iso(dt):
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def load(p, default):
    try:
        return json.load(open(p, encoding="utf-8"))
    except Exception:
        return default


def save(p, obj, indent=None):
    tmp = p + ".tmp"
    json.dump(obj, open(tmp, "w", encoding="utf-8"), ensure_ascii=False, indent=indent)
    os.replace(tmp, p)


fold = lambda s: unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()

# ---------------------------------------------------------------- ENSO
MONTHS = {m: i for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(), 1)}


def enso():
    out = load(D("data", "enso.json"), {})
    try:
        txt = get("https://www.cpc.ncep.noaa.gov/data/indices/wksst9120.for").decode()
        weekly = []
        for line in txt.splitlines():
            m = re.match(r"\s*(\d{2})([A-Z]{3})(\d{4})\s+([-\d. ]+)$", line)
            if not m:
                continue
            v = [float(x) for x in re.findall(r"-?\d+\.\d", m.group(4))]
            d = datetime(int(m.group(3)), MONTHS[m.group(2)], int(m.group(1)))
            if d.year >= 2022:
                weekly.append({"week": d.strftime("%Y-%m-%d"), "nino12": v[1], "nino3": v[3], "nino34": v[5], "nino4": v[7]})
        out["weekly"] = weekly
        out["weekly_source"] = "https://www.cpc.ncep.noaa.gov/data/indices/wksst9120.for"
    except Exception as e:
        print("weekly fail", e, file=sys.stderr)
    try:
        txt = get("https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt").decode()
        oni = []
        for line in txt.splitlines()[1:]:
            f = line.split()
            if len(f) == 4 and int(f[1]) >= 1950:
                oni.append({"season": f[0], "year": int(f[1]), "anom": float(f[3])})
        out["oni"] = oni
        # analogue peaks for comparison
        peaks = {}
        for r in oni:
            y = r["year"] if r["season"] in ("SON", "OND", "NDJ") else r["year"] - 1 if r["season"] in ("DJF", "JFM") else None
            if y is None:
                continue
            peaks[y] = max(peaks.get(y, -9), r["anom"])
        out["oni_peaks"] = {str(y): v for y, v in sorted(peaks.items()) if v >= 1.5}
    except Exception as e:
        print("oni fail", e, file=sys.stderr)
    try:   # relative ONI: CPC's official index for ENSO strength since 2026
        txt = get("https://www.cpc.ncep.noaa.gov/data/indices/RONI.ascii.txt").decode()
        out["roni"] = [{"season": f[0], "year": int(f[1]), "anom": float(f[-1])} for f in (l.split() for l in txt.splitlines())
                       if len(f) >= 3 and f[1].isdigit() and int(f[1]) >= 1950]
        peaks = {}
        for r in out["roni"]:
            y = r["year"] if r["season"] in ("SON", "OND", "NDJ") else r["year"] - 1 if r["season"] in ("DJF", "JFM") else None
            if y is not None:
                peaks[y] = max(peaks.get(y, -9), r["anom"])
        out["roni_peaks"] = {str(y): v for y, v in sorted(peaks.items()) if v >= 1.5}
    except Exception as e:
        print("roni fail", e, file=sys.stderr)
    try:
        raw = get("https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml").decode("utf-8", "ignore")
        t = H.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", raw)))
        st = re.search(r"ENSO Alert System Status:\s*(.+?)\s+Synopsis:", t)
        syn = re.search(r"Synopsis:\s*(.+?)\s{2,}", t)
        nxt = re.search(r"next ENSO Diagnostics Discussion is scheduled for ([^.]+)\.", t)
        issued = re.search(r"issued by.{0,300}?(\d{1,2} [A-Z][a-z]+ 20\d\d)", t, re.S)
        summary = re.search(r"In summary,\s*(.+?\.)\s", t)
        body = re.search(r"Synopsis:.*?\.\s+(During .+?)\s+In summary", t)
        out["cpc"] = {"status": st and st.group(1).strip(), "synopsis": syn and syn.group(1).strip(),
                      "summary": summary and summary.group(1).strip(), "discussion": body and body.group(1).strip(),
                      "next": nxt and nxt.group(1).strip(), "issued": issued and issued.group(1),
                      "url": "https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml"}
    except Exception as e:
        print("cpc disc fail", e, file=sys.stderr)
    out["updated"] = iso(NOW)
    save(D("data", "enso.json"), out)


# ---------------------------------------------------------------- GDACS
COUNTRY_NAMES = load(D("raw", "country_names.json"), {})   # iso3 -> {en, es, pt, fr, q:[...], lang}
NAME2ISO = {}
for k, v in COUNTRY_NAMES.items():
    for n in [v.get("en"), v.get("es"), v.get("pt")] + v.get("alt", []):
        if n:
            NAME2ISO[fold(n)] = k


def gdacs():
    old = {e["id"]: e for e in load(D("data", "events.json"), {"events": []}).get("events", [])}
    feats = []
    for et in ("FL", "DR", "TC", "WF"):
        for page in range(1, 30):
            url = (f"https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist={et}"
                   f"&alertlevel=Green;Orange;Red&fromdate={START:%Y-%m-%d}&todate={NOW:%Y-%m-%d}&pagenumber={page}")
            try:
                f = json.loads(get(url, timeout=60)).get("features", [])
            except Exception as e:
                print("gdacs fail", et, page, e, file=sys.stderr)
                break
            feats += f
            if len(f) < 100:
                break
    d = {"features": feats}
    for f in d.get("features", []):
        p = f["properties"]
        lon, lat = f["geometry"]["coordinates"][:2]
        isos = sorted({NAME2ISO[fold(c.strip())] for c in (p.get("country") or "").split(",") if fold(c.strip()) in NAME2ISO})
        if not isos:
            continue
        eid = f"gdacs-{p['eventtype']}-{p['eventid']}"
        old[eid] = {"id": eid, "source": "GDACS", "type": {"FL": "flood", "DR": "drought", "TC": "cyclone", "WF": "wildfire"}[p["eventtype"]],
                    "name": p.get("name"), "countries": isos, "alert": p.get("alertlevel"), "lat": lat, "lon": lon,
                    "from": (p.get("fromdate") or "")[:10], "to": (p.get("todate") or "")[:10],
                    "ongoing": (p.get("todate") or "")[:10] >= (NOW - timedelta(days=4)).strftime("%Y-%m-%d"),
                    "severity": (p.get("severitydata") or {}).get("severitytext"),
                    "url": f"https://www.gdacs.org/report.aspx?eventid={p['eventid']}&eventtype={p['eventtype']}"}
    save(D("data", "events.json"), {"updated": iso(NOW), "events": sorted(old.values(), key=lambda e: e["to"], reverse=True)})
    print("gdacs events", len(old))


# ---------------------------------------------------------------- News
HAZ = {
    "flood": r"inunda|desbord|crecida|aluvi|huaico|huayco|deslav|desliza|lluvia|precipitaci|enchente|alagamento|chuva|transbord|flood|landslide|heavy rain|mudslide|inondation|crue",
    "drought": r"sequ[ií]a|seca\b|estiaje|d[eé]ficit h[ií]drico|escasez de agua|falta de agua|racionamiento de agua|estiagem|drought|water shortage|s[eé]cheresse|canicule",
    "fisheries": r"pesca|anchoveta|anchova|pescador|camar[oó]n|langost|marea roja|fish|shrimp|p[eê]che",
    "marine": r"temperatura del mar|mar caliente|calentamiento del mar|ola de calor marina|blanqueamiento|coral|marine heat|sea temperature|bleaching|oleaje|marejada|aguaje|swell|storm surge",
    "energy": r"apag[oó]n|racionamiento de energ|cortes de luz|hidroel[eé]ctric|embalse|represa|reservorio|blackout|apag[aã]o|hydropower|power cut|reservoir|energ[ií]a",
    "canal": r"canal de panam|panama canal|calado|draft restriction",
    "food": r"inseguridad alimentaria|hambre|cosecha|cultivo|ma[ií]z|frijol|caf[eé]|agricult|ganad|p[eé]rdidas agr|food insecurity|crop|harvest|safra|lavoura|soja|trigo",
    "health": r"dengue|malaria|chikungun|c[oó]lera|leptospir|zika|epidemi|health",
    "fire": r"incendio|queimada|wildfire|forest fire|feu de for",
    "heat": r"ola de calor|calor extremo|onda de calor|temperaturas r[eé]cord|heatwave|heat wave",
}
HAZ = {k: re.compile(v, re.I) for k, v in HAZ.items()}
ELNINO = re.compile(r"el ni[ñn]o|fen[oó]meno del ni|enos\b|enso\b|ni[ñn]o costero", re.I)
ROUTINE = re.compile(r"pron[oó]stico del (clima|tiempo)|clima (en .{0,30})?hoy|clima hoy|en vivo|previs[aã]o do tempo|"
                     r"weather forecast|hor[oó]scopo|cielo parcialmente|nubosidad", re.I)
IMPACT = re.compile(r"muert|fallec|damnific|afectad|evacu|desaparec|emergencia|alerta|declar|decreto|p[eé]rdida|da[ñn]o|"
                    r"desabrigad|desalojad|destru|colaps|dead|killed|displaced|affected|evacuat|emergency|damage|loss|"
                    r"mortos|desalojados|desabrigados|preju[ií]zo|emerg[eê]ncia|sinistr|morts|d[eé]g[aâ]ts", re.I)
GAZ = [g for g in load(D("data", "geo", "gazetteer.json"), [])
       if fold(g["n"]) not in {fold(n) for v in COUNTRY_NAMES.values() for n in [v.get("en"), v.get("es"), v.get("pt")] + v.get("alt", []) if n}]
GAZ_BY = {}
for g in GAZ:
    GAZ_BY.setdefault(g["c"], []).append((re.compile(r"(?<![a-z])" + re.escape(fold(g["n"])) + r"(?![a-z])"), g))
for k in GAZ_BY:   # longer names first, then admin1 before towns of the same length, then bigger places
    GAZ_BY[k].sort(key=lambda t: (-len(t[1]["n"]), t[1]["k"] != "admin1", -t[1].get("pop", 0)))
COUNTRY_RX = {k: re.compile("|".join(r"(?<![a-z])" + re.escape(fold(n)) + r"(?![a-z])"
                                     for n in [v.get("en"), v.get("es"), v.get("pt"), v.get("fr")] + v.get("alt", []) if n))
              for k, v in COUNTRY_NAMES.items()}
LOCALE = {"es": ("es-419", "{cc}", "{cc}:es-419"), "pt": ("pt-BR", "BR", "BR:pt-419"), "en": ("en-US", "US", "US:en"),
          "fr": ("fr", "FR", "FR:fr")}


def geolocate(text, iso3):
    t = fold(text)
    for rx, g in GAZ_BY.get(iso3, []):
        if rx.search(t):
            return g
    return None


def decode_gnews(link):
    aid = link.split("/articles/")[1].split("?")[0]
    page = get(f"https://news.google.com/rss/articles/{aid}", timeout=20).decode("utf-8", "ignore")
    sg = re.search(r'data-n-a-sg="([^"]+)"', page).group(1)
    ts = re.search(r'data-n-a-ts="([^"]+)"', page).group(1)
    inner = ["garturlreq", [["X", "X", ["X", "X"], None, None, 1, 1, "US:en", None, 1, None, None, None, None, None, 0, 1],
                            "X", "X", 1, [1, 1, 1], 1, 1, None, 0, 0, None, 0], aid, int(ts), sg]
    freq = json.dumps([[["Fbv4je", json.dumps(inner), None, "generic"]]])
    res = get("https://news.google.com/_/DotsSplashUi/data/batchexecute", urllib.parse.urlencode({"f.req": freq}).encode(),
              {**UA, "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"}, timeout=20).decode()
    return json.loads(json.loads(res.split("\n\n")[1])[0][2])[1]


BAD_IMG = re.compile(r"logo|placeholder|default|favicon|sprite|avatar|blank|icon|share-image|og-default|brand", re.I)


def og_image(url):
    h = get(url, timeout=20, limit=350_000).decode("utf-8", "ignore")
    for pat in (r'<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)(?::src)?["\'][^>]*content=["\']([^"\']+)',
                r'<meta[^>]+content=["\']([^"\']+)["\'][^>]*(?:property|name)=["\'](?:og:image|twitter:image)'):
        m = re.search(pat, h, re.I)
        if m:
            u = H.unescape(m.group(1)).strip()
            if u.startswith("//"):
                u = "https:" + u
            if u.startswith("http") and not BAD_IMG.search(u):
                return u
    return None


def news():
    store = load(D("data", "news_feed.json"), {"items": []})
    items = {i["id"]: i for i in store.get("items", [])}
    cutoff = NOW - timedelta(days=KEEP_DAYS)
    new = []
    for iso3, c in COUNTRY_NAMES.items():
        if time.time() - T0 > T_BUDGET * 0.5:
            print("query budget reached", file=sys.stderr)
            break
        for lang, q in c.get("q", []):
            hl, gl, ceid = LOCALE[lang]
            cc = c.get("gl", "US")
            params = {"q": q + " when:3d", "hl": hl, "gl": gl.format(cc=cc), "ceid": ceid.format(cc=cc)}
            try:
                root = ET.fromstring(get("https://news.google.com/rss/search?" + urllib.parse.urlencode(params), timeout=25))
            except Exception as e:
                print("news fail", iso3, q, e, file=sys.stderr)
                continue
            for it in root.iter("item"):
                title = H.unescape(it.findtext("title") or "")
                src = it.findtext("source") or ""
                if src and title.endswith(" - " + src):
                    title = title[: -len(src) - 3]
                try:
                    dt = email.utils.parsedate_to_datetime(it.findtext("pubDate"))
                except Exception:
                    continue
                if dt < max(START, cutoff):
                    continue
                desc = H.unescape(re.sub(r"<[^>]+>", " ", it.findtext("description") or ""))
                text = f"{title} {desc}"
                haz = [k for k, rx in HAZ.items() if rx.search(text)]
                en = bool(ELNINO.search(text))
                if not haz and not en:
                    continue
                if ROUTINE.search(title) or (not en and not IMPACT.search(text)):
                    continue   # routine weather or no impact and no El Niño link
                # the item must be about this country: named in the text, or a local place matched
                place = geolocate(title, iso3)
                if not (COUNTRY_RX[iso3].search(fold(text)) or place or c.get("local_press")):
                    continue
                iid = hashlib.md5(fold(title).encode()).hexdigest()[:12]
                if iid in items:
                    if iso3 not in items[iid]["countries"]:
                        items[iid]["countries"].append(iso3)
                    continue
                item = {"id": iid, "title": title, "source": src, "date": iso(dt), "lang": lang, "countries": [iso3],
                        "hazards": haz, "elnino": en, "impact": bool(IMPACT.search(text)), "gnews": it.findtext("link"),
                        "added": iso(NOW)}
                if place:
                    item.update(place=place["n"], lat=place["lat"], lon=place["lon"], precision=place["k"])
                items[iid] = item
                new.append(item)
            time.sleep(0.4)
    # resolve publisher URL + image for the newest unresolved items (prioritise El Niño impact stories)
    # order: geolocated first (photos go on the map), then El Niño impact stories, newest first
    todo = [i for i in items.values() if "url" not in i and i.get("tries", 0) < 3]
    todo = sorted(todo, key=lambda i: (i.get("lat") is not None, bool(i["elnino"] and i["impact"]), i["date"]), reverse=True)[:MAX_DECODE]
    for i in todo:
        if time.time() - T0 > T_BUDGET:
            break
        i["tries"] = i.get("tries", 0) + 1
        try:
            i["url"] = decode_gnews(i["gnews"])
        except Exception as e:
            continue
        try:
            img = og_image(i["url"])
            if img:
                i["image"] = img
        except Exception:
            pass
        time.sleep(0.3)
    keep = [i for i in items.values() if i["date"] >= iso(cutoff)]
    keep.sort(key=lambda i: i["date"], reverse=True)
    save(D("data", "news_feed.json"), {"updated": iso(NOW), "items": keep[:6000]})
    print("news: new", len(new), "total", len(keep), "resolved", sum(1 for i in keep if "url" in i))


# ---------------------------------------------------------------- World Bank active projects (relevant themes)
WB_RELEVANT = re.compile(r"disaster|resilien|emergenc|climate|cat[- ]?ddo|risk|water|irrigat|flood|drought|social (safety|protection)|"
                         r"cash transfer|agricultur|food|hydro|energy|electric|health|fisher|coastal|road|reconstruct", re.I)


def wb_projects():
    out = {}
    try:
        prev = json.load(open(D("data", "wb_projects.json"), encoding="utf-8")).get("projects", {})
    except Exception:
        prev = {}
    for iso3, c in COUNTRY_NAMES.items():
        if not c.get("iso2"):
            continue
        url = ("https://search.worldbank.org/api/v3/projects?format=json&status_exact=Active&rows=200"
               f"&countrycode_exact={c['iso2']}&fl=id,project_name,boardapprovaldate,closingdate,totalamt,curr_total_commitment,theme_list,major_sector_name")
        d = None
        for k in range(3):
            try:
                d = json.loads(get(url, timeout=60)); break
            except Exception as e:
                print("wb api fail", iso3, k, e, file=sys.stderr); time.sleep(3)
        if d is None:
            if iso3 in prev:
                out[iso3] = prev[iso3]          # keep the last good list
            continue
        rows = []
        for pid, p in (d.get("projects") or {}).items():
            themes = ", ".join(t.get("name", "") for t in (p.get("theme_list") or []) if isinstance(t, dict))
            ms = p.get("major_sector_name") or ""
            ms = ms if isinstance(ms, str) else ",".join(ms)
            sectors = sorted(set(re.sub(r"^FY\d+\s*-\s*", "", x).strip() for x in ms.split(",") if x.strip()))
            txt = f"{p.get('project_name', '')} {themes} {ms}"
            relevant = bool(WB_RELEVANT.search(txt))   # all active projects are kept; this flags the obviously relevant ones
            amt = p.get("curr_total_commitment") or p.get("totalamt") or "0"
            try:
                amt = float(str(amt).replace(",", ""))
            except ValueError:
                amt = 0
            name = p.get("project_name", "")
            rows.append({"id": pid, "name": name, "approved": (p.get("boardapprovaldate") or "")[:10],
                         "closing": (p.get("closingdate") or "")[:10], "usd": amt,
                         "drm": bool(re.search(r"disaster|cat[- ]?ddo|resilien|emergenc|risk", name, re.I)),
                         "catddo": bool(re.search(r"cat[- ]?ddo|catastrophe deferred", name, re.I)),
                         "sp": any("Social Protection" in x for x in sectors) or bool(re.search(r"social (protection|safety)|cash transfer", name, re.I)),
                         "sectors": sectors, "relevant": relevant,
                         "url": f"https://projects.worldbank.org/en/projects-operations/project-detail/{pid}"})
        rows.sort(key=lambda r: (not r["catddo"], not r["drm"], r["approved"]), reverse=False)
        rows.sort(key=lambda r: (r["catddo"], r["drm"], r["approved"]), reverse=True)
        out[iso3] = rows
        time.sleep(0.3)
    save(D("data", "wb_projects.json"), {"updated": iso(NOW), "source": "World Bank Projects API (search.worldbank.org/api/v3/projects), all active projects with sectors", "projects": out})
    print("wb projects", sum(len(v) for v in out.values()))


# ---------------------------------------------------------------- impact assessments by other organizations (candidates for review)
ASSESS_Q = [
    ("es", 'El Niño (CEPAL OR BID OR CAF OR FAO OR PMA OR OCHA OR OPS OR "FEWS NET" OR FICR OR "Banco Mundial") (pérdidas OR daños OR evaluación OR impacto OR "inseguridad alimentaria")'),
    ("en", 'El Niño "Latin America" OR "Central America" OR Caribbean (WFP OR FAO OR ECLAC OR OCHA OR PAHO OR "FEWS NET" OR IFRC OR IDB OR UNICEF) (assessment OR losses OR damage OR "food insecurity" OR appeal)'),
    ("es", 'El Niño (pérdidas OR daños) "millones de dólares" (Perú OR Ecuador OR Paraguay OR Bolivia OR Colombia OR Guatemala OR Honduras)'),
    ("en", 'El Niño (BBVA Research OR Moody\'s OR Fitch OR "S&P Global" OR Oxford Economics) Latin America losses'),
]
ORG_RX = re.compile(r"\b(CEPAL|ECLAC|BID|IDB|CAF|FAO|PMA|WFP|OCHA|OPS|PAHO|OMS|WHO|FEWS ?NET|FICR|IFRC|UNICEF|Banco Mundial|World Bank|BBVA|Moody|Fitch|S&P|Oxford Economics|Conveagro|ministerio|ministry|Midagri|MAG|SNGR|INDECI|CONRED|COPECO)\b", re.I)
MONEY_RX = re.compile(r"(US\$|USD|\$|millones|billion|million|% del PIB|% of GDP|hect[aá]reas|hectares|toneladas|tonnes|IPC|inseguridad alimentaria|food insecur)", re.I)


def assessments():
    store = load(D("data", "assessment_candidates.json"), {"items": []})
    items = {i["id"]: i for i in store.get("items", [])}
    for lang, q in ASSESS_Q:
        hl, gl, ceid = LOCALE[lang]
        params = {"q": q + " when:7d", "hl": hl, "gl": gl.format(cc="US"), "ceid": ceid.format(cc="US")}
        try:
            root = ET.fromstring(get("https://news.google.com/rss/search?" + urllib.parse.urlencode(params), timeout=25))
        except Exception as e:
            print("assess fail", e, file=sys.stderr); continue
        for it in root.iter("item"):
            title = H.unescape(it.findtext("title") or ""); src = it.findtext("source") or ""
            if src and title.endswith(" - " + src):
                title = title[: -len(src) - 3]
            if not (ELNINO.search(title) and ORG_RX.search(title) and MONEY_RX.search(title + " " + (it.findtext("description") or ""))):
                continue
            try:
                dt = email.utils.parsedate_to_datetime(it.findtext("pubDate"))
            except Exception:
                continue
            iid = hashlib.md5(fold(title).encode()).hexdigest()[:12]
            if iid in items:
                continue
            ctry = [k for k, rx in COUNTRY_RX.items() if rx.search(fold(title))]
            items[iid] = {"id": iid, "title": title, "source": src, "date": iso(dt), "org": ORG_RX.search(title).group(0),
                          "countries": ctry[:3], "gnews": it.findtext("link"), "status": "new"}
        time.sleep(0.5)
    keep = sorted(items.values(), key=lambda i: i["date"], reverse=True)[:150]
    for i in keep[:25]:
        if "url" not in i:
            try:
                i["url"] = decode_gnews(i["gnews"])
            except Exception:
                pass
    save(D("data", "assessment_candidates.json"), {"updated": iso(NOW), "items": keep})
    print("assessment candidates", len(keep), "new this run", sum(1 for i in keep if i.get("status") == "new"))


if __name__ == "__main__":
    parts = sys.argv[1:] or ["enso", "gdacs", "news"]
    if "wb" in parts:
        wb_projects()
    if "enso" in parts:
        enso()
    if "gdacs" in parts:
        gdacs()
    if "news" in parts:
        news()
    if "assess" in parts:
        assessments()
    subprocess.run([sys.executable, D("scripts", "build_data.py")], check=False)
