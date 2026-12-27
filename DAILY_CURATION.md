# Daily curation routine (for a scheduled Claude session)

The GitHub Actions keep the automatic parts fresh (NOAA ENSO indices, GDACS alerts, news, sea temperature, outlooks, rainfall deficit, flood maps, World Bank projects). They do **not** search the web, verify impacts or write text. This routine does that. Paste the prompt below into a scheduled task that has access to this repository and web search.

---

## Prompt

You maintain the El Niño 2026–27 Latin America and Caribbean tracker in this repository (static site; curated data in `raw/*.json`, built by `scripts/build_data.py`; read `UPDATING.md` first). Today, do one curation pass:

1. `git pull`. Read `raw/countries.json`, `raw/financing.json`, `raw/policy.json`, `raw/regional.json`, `raw/rapid_estimates.json` and `raw/assessments.json` to see the current state and the `_as_of` dates.
2. Search the web for news since the last update, in Spanish, Portuguese and English. Focus on countries with status `emergency` or `impacts`, then the rest. Look for:
   - new or extended emergency declarations (official gazette or government page preferred);
   - deaths, people affected, families, displaced or evacuated, homes, crops, from national disaster agencies (SINAGER, SNGR, INDECI, SEN/Paraguay, CONRED, COPECO, Defesa Civil, etc.) before the media;
   - river levels and forecasts (Paraguay DMH, Argentina INA, Brazil SGB), reservoir levels (Colombia XM, Panama ACP);
   - financing moves: Cat DDO or CERC drawdowns, IDB/CAF contingent loans, CCRIF payouts, new World Bank or IDB operations, national budget measures;
   - new outside assessments (WFP, FAO, OCHA, ECLAC, IDB, IMF, rating agencies).
3. Update the raw files. Rules:
   - every figure and every new item has a source URL you have opened; prefer official sources;
   - keep the largest official figure for headline counts, and note when sources disagree;
   - change a country's `status` only on a formal declaration (emergency) or verified impacts (impacts);
   - update `headline`, `_as_of` dates and the rapid-estimate inputs if new official counts exist;
   - do not add internal or unpublished World Bank material, and add no World Bank branding;
   - if something cannot be verified, leave it out.
4. Spanish: for every English string you added or changed, add its Spanish version to `raw/i18n_es.json` (key = the exact English text). Then run:
   - `python scripts/build_data.py`
   - `python scripts/check_i18n.py --strict` — it must report 0. If not, add the missing strings to `raw/i18n_es.json` and repeat.
5. Check the build: `python -c "import json; json.load(open('data/site.json'))"` succeeds and no country lost data by accident (`git diff --stat raw/`).
6. Run `bash scripts/bump_assets.sh`, commit with a message that lists what changed per country, `git pull --rebase` (on conflicts in `data/*.json`, keep yours and rerun `build_data.py`), and push to `main`.
7. Finish with a short report: what changed, per country, with sources, and anything you could not verify.
