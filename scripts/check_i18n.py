"""List curated text in data/site.json that has no Spanish version.

The page swaps English strings for Spanish using raw/i18n_es.json (exact text) or an `x_es` sibling field.
Any displayed English string with neither shows in English on the Spanish page. This script finds them.

  python scripts/check_i18n.py            # report, write data/i18n_missing.json, exit 0
  python scripts/check_i18n.py --strict   # exit 1 if anything is missing
  python scripts/check_i18n.py --todo F   # also write the missing strings to F as {"english": ""} to fill in

Run after scripts/build_data.py.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
site = json.load(open(os.path.join(ROOT, "data", "site.json"), encoding="utf-8"))
M = site.get("i18n_es") or {}

# same keys the browser leaves alone (assets/app.js LOC_SKIP), plus fields deliberately kept in the original language
SKIP = {"url", "link", "id", "iso3", "status", "kind", "hazard", "name_en", "name_es", "i18n_es", "wb_projects", "grids", "enso",
        "floods", "drought", "focus", "date", "as_of", "updated", "built", "approved", "closing", "lat", "lon", "season", "wdi", "grid",
        "kf", "state", "assess_candidates", "sectors", "ep", "file", "image", "counts", "drought_meta"}
# readiness values are shown through the same map; source labels, link titles and country names in lists stay as published
KEEP_ORIGINAL = re.compile(r"\.(source|loss_source|people_source)$|\.links\[\]\.title$|\.sources\[\]\.title$|\.expected\.name$|\.assessments\[\]\.countries\[\]$|\.readiness\.(drm|sp|agri|water|energy)$|\.policy\.(gaps|opportunities)\[\]\.s$")

missing = {}


def walk(o, path, top=False):
    if isinstance(o, dict):
        for k, v in o.items():
            if k.endswith("_es") or k in SKIP or (top and k == "events"):
                continue
            if isinstance(v, str) and o.get(k + "_es"):
                continue
            walk(v, f"{path}.{k}")
    elif isinstance(o, list):
        for v in o:
            walk(v, path + "[]")
    elif isinstance(o, str):
        s = o.strip()
        if len(s) < 3 or s.startswith("http") or not re.search(r"[A-Za-z]{3}", s) or s in M:
            return
        p = re.sub(r"\.countries\.[A-Z_]{3,}", ".countries.X", path)
        if KEEP_ORIGINAL.search(p):
            return
        missing.setdefault(s, p)


walk(site, "", top=True)
out = os.path.join(ROOT, "data", "i18n_missing.json")
json.dump({"n": len(missing), "items": [{"en": s, "where": p} for s, p in sorted(missing.items(), key=lambda x: x[1])]},
          open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"Spanish check: {len(missing)} curated string(s) without Spanish" + (" (see data/i18n_missing.json)" if missing else ""))
for s, p in list(sorted(missing.items(), key=lambda x: x[1]))[:40]:
    print(f"  {p}: {s[:110]}")
if "--todo" in sys.argv:
    f = sys.argv[sys.argv.index("--todo") + 1]
    json.dump({s: "" for s in missing}, open(f, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
if missing and os.environ.get("GITHUB_ACTIONS"):
    print(f"::warning title=Spanish missing::{len(missing)} curated string(s) have no Spanish version; they show in English on the Spanish page. See data/i18n_missing.json")
sys.exit(1 if missing and "--strict" in sys.argv else 0)
