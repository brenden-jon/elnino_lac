# Updating the El Niño LAC tracker

## What runs by itself (GitHub Actions)

| Workflow | When | Does |
|---|---|---|
| `feeds.yml` | every 3 h | `update_feeds.py enso gdacs news`: CPC Niño indices, ONI, RONI and ENSO discussion; GDACS events; Google News per country (publisher link, lead image, geolocation); then `build_data.py` |
| `daily.yml` | 06:40 UTC | `update_grids.py` (OISST 7-day SST anomaly, NMME rain and temperature outlooks, country shares) and `update_feeds.py wb` (World Bank active projects) |

Both commit to `data/` themselves. **Always `git pull` before editing**, because the bot commits several times a day.
Live satellite layers (VIIRS floods, IMERG, SMAP, Coral Reef Watch) load straight from NASA and NOAA in the visitor's browser.

## What is edited by hand (in `raw/`), then `python3 scripts/build_data.py`

| File | Content |
|---|---|
| `raw/regional.json` | Regional headline, key points (each with a URL), unknowns, `as_of` date |
| `raw/countries.json` | Per country: `status` (emergency / impacts / watch), `headline`, `pattern`, `declarations[]`, `impacts[]` (date, hazard, place, lat, lon, text, figures, source, url), `money_reported[]`. The headline figures on the country page (deaths, people or families affected, displaced, homes, crops, IPC 3+) are taken automatically as the largest value in `impacts[].figures` (keys `deaths`, `affected`, `families_affected`, `damnificados`/`displaced`/`evacuated`/`people_sheltered`, `homes_affected`(+`homes_destroyed`), `crop_ha_lost`/`crop_ha`, `ipc3plus`); to override, add `key_figures: {"deaths": {"v": 90, "date": "...", "source": "...", "url": "...", "hazard": "flood"}}` |
| `raw/rapid_estimates.json` | Inputs for each active flood (people, homes, bridges, roads, crops), unit costs and the analogue. Update the counts and `as_of` when official figures change |
| `raw/financing.json` | Pre-arranged instruments, readiness ratings, `events[]` (drawdowns, government funds, MDB announcements) |
| `raw/expected_losses.json` | Pre-season model estimates and revision direction |
| `raw/image_review.json` | `{"<news id or image url>": "ok" | "hide" | "generic"}`. Hidden and generic images are dropped |
| `raw/news_hide.json` | List of news ids to drop (wrong country, irrelevant) |
| `raw/country_names.json` | Country names and the news queries per country (language, query) |

Rules: every figure needs a source URL; never estimate a number that a source does not give, except in the rapid estimates, where the method is shown; mark projections as projections.

## A curated update, step by step

1. `git pull`
2. Read the latest official sources: SNGR (Ecuador), INDECI/COEN (Peru), SEN and DMH (Paraguay), Defensa Civil and VIDECI (Bolivia), XM (Colombia), ACP (Panama), CONRED and COPECO (Guatemala, Honduras), PAHO situation reports, OCHA and ReliefWeb, IFRC GO, FEWS NET and the WFP/FAO hunger hotspots, CariCOF.
3. Edit `raw/countries.json` (status, headline, new declarations and impacts), `raw/regional.json` and the rapid-estimate inputs.
4. `python3 scripts/build_data.py`, then preview with `python3 -m http.server 8766` and open http://127.0.0.1:8766
5. After changing `index.html` or `assets/`, run `scripts/bump_assets.sh` so browsers fetch the new files.
6. `git add -A && git commit -m "Curated update YYYY-MM-DD" && git push`

## Running the automatic parts locally

```
python3 scripts/update_feeds.py enso gdacs news wb   # standard library only
pip install -r requirements.txt && python3 scripts/update_grids.py
```

`scripts/setup_geo.py` rebuilds `data/geo/` (World Bank boundaries, GeoNames gazetteer); it only needs to run again if the boundaries change.

## Country hazard focus and flood situation products (Dec 2026)

- `raw/hazard_focus.json`: main hazards per country (first = default map view when the country opens: flood situation, drought situation or impacts) and `flood_products` (`gfm` = Copernicus GFM observed floods + people (WorldPop) + localities (GeoNames); `gauges_dmh` = Paraguay DMH river gauges). Add a country by giving it `iso2`, `bbox` and `flood_products: ["gfm"]`.
- `scripts/update_floods.py [ISO3 ...]` runs daily in `daily.yml` and writes `data/floods/{ISO3}.json` plus the overlay PNGs. About 1–2 min per country; `SKIP_GFM=1` reuses the last flood map and only refreshes gauges.
- Curated per country in `raw/countries.json`: `response_options` (World Bank options, shown in the panel and report) and `flood_outlook` (forecast line with source).
- `raw/policy.json`: brief policy assessment per country (summary, opportunities, gaps; every point has a source), plus `_region`.
- `raw/assessments.json`: reviewed impact assessments by other organizations. `update_feeds.py assess` (daily) adds candidates to `data/assessment_candidates.json`; review them, copy good ones into `raw/assessments.json`, and set `"status": "hide"` on the rest.
- `report.html#ISO3?lang=es`: printable situation report (browser "Save as PDF"), built from the same data.

## Spanish version

The site and the situation report switch fully between English and Spanish. The choice is saved in the browser (`localStorage.lang`) and only changes when the reader clicks the switch; a `?lang=` in a link is applied once and then removed from the address.

- Interface strings: `assets/i18n.js` (site) and the `ES` object at the top of `assets/report.js` (report).
- Curated text in `raw/*.json` is written in English. `raw/i18n_es.json` maps each English string (exact text) to Spanish; `build_data.py` copies it into `data/site.json` as `i18n_es`, and the page swaps the strings when Spanish is on. Any field `x` can also be given a `x_es` sibling, which wins over the map.
- **When you add or edit a curated English string, add its Spanish version to `raw/i18n_es.json`**, or it will show in English on the Spanish page. Auto-generated response options carry their own Spanish (`title_es`/`text_es`).
- Not translated on purpose: news headlines, World Bank project names and the titles of cited sources stay in their original language. The NOAA CPC outlook sentence is rendered in Spanish from its standard wording, with the English original as fallback.
- **Check:** `python scripts/check_i18n.py` lists every curated string without Spanish (also written to `data/i18n_missing.json`; `--strict` exits 1). The daily Action runs it and shows a warning on the run when anything is missing.

## Daily curation

The Actions refresh the automatic feeds only. Web searching, verifying impacts and writing text is done by a curation pass: see `DAILY_CURATION.md` for the routine and a prompt for a scheduled Claude session.
