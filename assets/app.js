/* El Niño 2026–27 LAC impact tracker — static front end (data/site.json, data/news.json, data/geo/*).
   One scope (region or one country) drives every tab; the URL hash is #ISO/tab, e.g. #ECU/losses. */
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = { site: null, news: [], lang: "en", iso: null, tab: "map", map: null, L: {}, mode: "impacts", grid: "none", season: 0, live: {}, pts: { status: true, impacts: true, news: true, gdacs: true, rapid: true, hydro: true } };
const t = s => (S.lang === "es" && window.ES && ES[s]) || s;
const HZ = { flood: "#2f6f9f", drought: "#b0782b", fisheries: "#127a77", marine: "#c9483e", energy: "#6b4fa0", canal: "#3a5f8f", food: "#8a6d1d", health: "#b0306a", fire: "#d1501f", heat: "#c2410c", cyclone: "#4a5b8c", wildfire: "#d1501f" };
const HZ_ES = { flood: "inundación", drought: "sequía", fisheries: "pesca", marine: "mar", energy: "energía", canal: "canal", food: "alimentos", health: "salud", fire: "incendio", heat: "calor", cyclone: "ciclón", wildfire: "incendio" };
const ST = { emergency: "#c0222f", impacts: "#d9822b", watch: "#9aa5b1" };
const ST_LABEL = { emergency: "Emergency declared", impacts: "Impacts reported", watch: "Watch" };
const ST_RANK = { emergency: 0, impacts: 1, watch: 2 };
const REGION = [[-48, -105], [27, -36]];
const TERRITORIES = ["ABW", "CUW", "SXM", "MAF", "AIA", "MSR", "VGB", "VIR", "CYM", "TCA", "BLM", "BES", "GLP", "MTQ", "GUF"];
const REV = { up: ["▲", "losses likely higher than modelled"], down: ["▼", "likely lower than modelled"], hold: ["●", "holds"], later: ["→", "shifts into 2027"], na: ["", ""] };
const hzTag = h => `<span class="hz" style="background:${HZ[h] || "#777"}">${esc(S.lang === "es" ? (HZ_ES[h] || h) : h)}</span>`;
const fmtN = v => v == null ? "–" : Number(v).toLocaleString(S.lang === "es" ? "es" : "en-US");
const compact = v => v == null ? "–" : v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + "M" : v >= 1e4 ? Math.round(v / 1e3) + "k" : fmtN(v);
const money = (v, d = 0) => {
  if (v == null || !isFinite(v)) return "–";
  const a = Math.abs(v), sg = v < 0 ? "−" : "";
  if (a >= 1e9) return `${sg}US$${(a / 1e9).toFixed(a >= 1e10 ? 0 : 1)}${S.lang === "es" ? " mil M" : "bn"}`;
  if (a >= 1e6) return `${sg}US$${(a / 1e6).toFixed(a >= 1e8 ? 0 : d || (a >= 1e7 ? 0 : 1))}M`;
  return `${sg}US$${fmtN(Math.round(a))}`;
};
const date = s => { if (!s) return ""; const d = new Date(s.length <= 10 ? s + "T12:00:00Z" : s); return d.toLocaleDateString(S.lang === "es" ? "es" : "en-GB", { day: "numeric", month: "short", year: d.getFullYear() !== 2026 ? "numeric" : undefined }); };
const C = iso => S.site.countries[iso];
const cname = iso => { const c = C(iso); return c ? (S.lang === "es" ? c.name_es : c.name_en) : iso; };
const src = (s, u) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(s || t("source"))}</a>` : esc(s || "");
const ext = (u, label = "source") => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(label)}</a>` : "";
async function getJSON(u) { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); }
const rapidOf = iso => (S.site.rapid?.events || []).filter(e => e.iso3 === iso);
const rLo = e => Math.min(e.component.lo ?? Infinity, e.analogue.lo ?? Infinity), rHi = e => Math.max(e.component.hi || 0, e.analogue.hi || 0);
const rapidRange = e => `${money(rLo(e))} – ${money(rHi(e))}`;
/* items can overlap (e.g. one crop inside all crops), so use the largest single reported loss, not a sum */
const lossTop = c => (c.money_reported || []).filter(m => m.kind === "loss" && m.usd != null).sort((a, b) => b.usd - a.usd)[0];
const lossReported = c => lossTop(c)?.usd || 0;
/* curated text (headlines, impacts, notes, policy, financing, options) is English in raw/*.json; raw/i18n_es.json maps each string to Spanish, and k_es fields override k */
const LOC_SKIP = new Set(["url", "link", "id", "iso3", "status", "kind", "hazard", "name_en", "name_es", "i18n_es", "wb_projects", "grids", "enso", "floods", "drought", "focus", "readiness"]);
function localize(o, M, top = true) {
  if (typeof o === "string") return M[o.trim()] ?? o;
  if (Array.isArray(o)) return o.map(x => localize(x, M, false));
  if (o && typeof o === "object") { const r = {}; for (const k in o) { if (k.endsWith("_es") && k !== "name_es") continue; const v = o[k]; r[k] = o[k + "_es"] != null ? o[k + "_es"] : LOC_SKIP.has(k) || (top && k === "events") ? v : localize(v, M, false); } return r; }
  return o;
}
/* readiness keeps its English values (they are CSS classes); show them translated */
const trd = v => S.lang === "es" ? (S.siteEN?.i18n_es?.[String(v ?? "").trim()] ?? t(v)) : v;
/* GDACS names ("Flood in Peru, Bolivia") and World Bank sector names come from the APIs in English */
const GD_ES = { "Forest fires": "Incendios forestales", "Flood": "Inundación", "Drought": "Sequía", "Tropical Cyclone": "Ciclón tropical" };
const gdName = n => { if (S.lang !== "es" || !n) return n || ""; const m = n.match(/^(Forest fires|Flood|Drought|Tropical Cyclone)( in (.*))?(.*)$/); if (!m) return n;
  const iso = Object.values(S.site.countries); const cn = (m[3] || "").split(/,\s*/).filter(Boolean).map(x => { const c = iso.find(c => c.name_en === x.replace(/\s+and\s+/g, " and ").trim()); return c ? c.name_es : x; }).join(", ");
  return GD_ES[m[1]] + (m[2] ? " en " + cn : "") + (m[4] || ""); };
const SECT_ES = { "Agriculture": "Agricultura", "Digital Development": "Desarrollo digital", "Education": "Educación", "Energy and Extractives": "Energía e industrias extractivas", "Energy and Mineral Resources": "Energía y recursos minerales", "Financial Sector": "Sector financiero", "Fishing and Forestry": "Pesca y silvicultura", "Health": "Salud", "Industry": "Industria", "Information and Communications Technologies": "Tecnologías de la información y las comunicaciones", "Public Administration": "Administración pública", "Sanitation and Waste Management": "Saneamiento y gestión de residuos", "Social Protection": "Protección social", "Social Sustainability and Inclusion": "Sostenibilidad social e inclusión", "Trade and Services": "Comercio y servicios", "Transportation": "Transporte", "Water": "Agua" };
const ALERT_ES = { Red: "roja", Orange: "naranja", Green: "verde" };
/* NOAA CPC text arrives in English with every update: give Spanish readers a Spanish rendering of the key sentence, with the English original as fallback */
const CPC_ST = { "El Niño Advisory": "Aviso de El Niño", "El Niño Watch": "Vigilancia de El Niño", "La Niña Advisory": "Aviso de La Niña", "La Niña Watch": "Vigilancia de La Niña", "Final El Niño Advisory": "Aviso final de El Niño", "Final La Niña Advisory": "Aviso final de La Niña", "Not Active": "No activo" };
const MES = { January: "enero", February: "febrero", March: "marzo", April: "abril", May: "mayo", June: "junio", July: "julio", August: "agosto", September: "septiembre", October: "octubre", November: "noviembre", December: "diciembre" };
const STR_ES = { "weak": "débil", "moderate": "moderado", "strong": "fuerte", "very strong": "muy fuerte", "strong-to-very strong": "fuerte a muy fuerte", "moderate-to-strong": "moderado a fuerte", "weak-to-moderate": "débil a moderado" };
function cpcStatusEs(s) { return CPC_ST[s] || s || ""; }
function cpcSummaryEs(s) {
  s = s || ""; const m = s.match(/^An? ([a-z -]*?) ?El Niño is (?:likely|expected|favored) (?:to continue )?through ([A-Za-z]+)-([A-Za-z]+) (\d{4})/i), p = s.match(/(\d+)% chance/);
  if (!m || !MES[m[2]] || !MES[m[3]]) return "Resumen del CPC de la NOAA (original en inglés): " + s;
  const str = m[1].trim().toLowerCase();
  return `Es probable que continúe un El Niño${str ? " " + (STR_ES[str] || str) : ""} hasta ${MES[m[2]]}–${MES[m[3]]} de ${m[4]}` + (p ? ` (probabilidad superior al ${p[1]}%)` : "") + (/weaken/i.test(s) ? ", antes de debilitarse durante la primavera del hemisferio norte" : "") + ".";
}
const has = v => v && !/^(none|no|n\/a|ninguno|ninguna)\b|^[—–-]*$/i.test(String(v).trim());
const mainList = () => Object.values(S.site.countries).filter(c => !TERRITORIES.includes(c.iso3));

// ------------------------------------------------------------------ boot and navigation
(async function boot() {
  const [site, news, geo, ctx] = await Promise.all([getJSON("data/site.json"), getJSON("data/news.json"), getJSON("data/geo/countries.geojson"), getJSON("data/geo/context.geojson")]);
  S.siteEN = site; S.site = site; S.news = news.items || []; S.geo = geo; S.ctx = ctx;
  setUpdated();
  document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => go(S.iso, b.dataset.tab));
  $("#home").onclick = e => { e.preventDefault(); if (S.mode !== "impacts") setMode("impacts"); go(null, "map"); };
  $("#lang-en").onclick = () => setLang("en"); $("#lang-es").onclick = () => setLang("es");
  buildScope(); buildMap();
  /* language: an explicit ?lang (e.g. from the report's back link) wins once and is saved; afterwards the saved choice rules, so a refresh never flips it */
  const qs = new URLSearchParams(location.search), urlLang = ["en", "es"].includes(qs.get("lang")) ? qs.get("lang") : null; let saved = null; try { saved = localStorage.getItem("lang"); } catch (e) { }
  const startLang = urlLang || (["en", "es"].includes(saved) ? saved : null) || ((navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en");
  try { localStorage.setItem("lang", startLang); } catch (e) { }
  if (qs.has("lang")) { qs.delete("lang"); history.replaceState(null, "", location.pathname + (qs.toString() ? "?" + qs : "") + location.hash); }
  S.lang = startLang; if (startLang === "es") S.site = S.siteES = localize(S.siteEN, S.siteEN.i18n_es || {});
  const [a, b] = location.hash.slice(1).split("/");
  const iso = a && C(a.toUpperCase()) ? a.toUpperCase() : null, tab = ["losses", "finance", "news", "about", "explain"].includes(iso ? b : a) ? (iso ? b : a) : "map";
  go(iso, tab, true);
  setLang(startLang, true);
  const fromHash = () => { const [x, y] = location.hash.slice(1).split("/"); const i = x && C(x.toUpperCase()) ? x.toUpperCase() : null; const tb = ["losses", "finance", "news", "about", "explain"].includes(i ? y : x) ? (i ? y : x) : "map"; if (i !== S.iso || tb !== S.tab) go(i, tb, false, true); };
  window.addEventListener("popstate", fromHash); window.addEventListener("hashchange", fromHash);
})().catch(e => { document.body.insertAdjacentHTML("beforeend", `<div class="note" style="position:fixed;top:70px;left:20px;z-index:9999">Data failed to load: ${esc(e.message)}</div>`); console.error(e); });

function setUpdated() { $("#updated").textContent = new Date(S.site.built).toLocaleString(S.lang === "es" ? "es" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"; }

/* go(iso|null, tab): the single entry point. Country scope persists across tabs. */
function go(iso, tab = S.tab, first = false, fromHistory = false) {
  const changed = iso !== S.iso || first;
  S.iso = iso; S.tab = tab;
  $("#scope").value = iso || "";
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  document.querySelectorAll(".tab").forEach(s => s.classList.toggle("on", s.id === "tab-" + tab));
  const h = "#" + [iso, tab !== "map" ? tab : null].filter(Boolean).join("/");
  if (!fromHistory && location.hash !== h && !(h === "#" && !location.hash)) history[first ? "replaceState" : "pushState"](null, "", h === "#" ? location.pathname : h);
  if (changed) { restyle(); buildNewsLayer(); if (S.map) iso ? flyTo(iso) : S.map.flyToBounds(REGION, { padding: [10, 10], duration: .6 }); setMode(defaultMode(iso)); }
  if (tab === "map") { setTimeout(() => S.map.invalidateSize(), 50); iso ? renderCountry(iso) : renderRegion(); }
  if (tab === "losses") renderLosses();
  if (tab === "finance") renderFinance();
  if (tab === "news") renderNews();
  if (tab === "about") renderAbout();
  if (tab === "explain") renderExplainer();
  const rb = $("#repbtn"); if (rb) { rb.href = "report.html?lang=" + S.lang + (iso ? "#" + iso : ""); rb.title = t("Printable situation report (PDF)") + ": " + (iso ? cname(iso) : t("whole region")); }
  document.title = (iso ? cname(iso) + " · " : "") + "El Niño 2026–27 · " + (S.lang === "es" ? "América Latina y el Caribe" : "Latin America and the Caribbean");
}
const linkIso = (iso, label) => `<a href="#" data-iso="${iso}">${esc(label ?? cname(iso))}</a>`;
function bindIsoLinks(root) { root.querySelectorAll("[data-iso]").forEach(el => el.onclick = e => { e.preventDefault(); go(el.dataset.iso, el.dataset.tab || S.tab); }); root.querySelectorAll("[data-go]").forEach(el => el.onclick = e => { e.preventDefault(); go(el.dataset.goIso === "" ? null : (el.dataset.goIso || S.iso), el.dataset.go); }); }

function buildScope() {
  const groups = ["emergency", "impacts", "watch"].map(st => {
    const list = mainList().filter(c => c.status === st).sort((a, b) => cname(a.iso3).localeCompare(cname(b.iso3)));
    return `<optgroup label="${esc(t(ST_LABEL[st]))}">${list.map(c => `<option value="${c.iso3}">${esc(cname(c.iso3))}</option>`).join("")}</optgroup>`;
  }).join("");
  $("#scope").innerHTML = `<option value="">${esc(t("Whole region"))}</option>${groups}`;
  $("#scope").value = S.iso || "";
  $("#scope").onchange = e => go(e.target.value || null, S.tab);
}

function setLang(l, boot) {
  S.lang = l; try { localStorage.setItem("lang", l); } catch (e) { }
  S.site = l === "es" ? (S.siteES ||= localize(S.siteEN, S.siteEN.i18n_es || {})) : S.siteEN;
  if (S.map && S.L.labels) { const on = S.map.hasLayer(S.L.labels); S.map.removeLayer(S.L.labels); buildLabels(); if (on) S.L.labels.addTo(S.map); }
  $("#lang-en").classList.toggle("on", l === "en"); $("#lang-es").classList.toggle("on", l === "es");
  document.documentElement.lang = l;
  document.querySelectorAll("[data-i18n]").forEach(el => { el.dataset.en ??= el.textContent; el.textContent = t(el.dataset.en); });
  setUpdated(); buildScope(); buildModeBar(); buildLayerControl(); updateLegend(); go(S.iso, S.tab);
}

/* page header used by the Losses / Finance / News tabs: shows scope and a way back */
function scopeHead(title, sub) {
  const iso = S.iso, c = iso && C(iso);
  return `<div class="scopehead"><div class="crumb"><a href="#" data-go="${S.tab}" data-go-iso="">${t("Region")}</a>${iso ? ` › <b>${esc(cname(iso))}</b> <span class="badge ${c.status}">${esc(t(ST_LABEL[c.status]))}</span>` : ""}</div>
    <h2>${esc(title)}${iso ? `: ${esc(cname(iso))}` : ""}</h2>${sub ? `<p class="muted">${sub}</p>` : ""}
    ${iso ? `<div class="scopebtns"><a href="#" class="btn" data-go="map">◱ ${t("Country map and summary")}</a><a href="#" class="btn ghost" data-go="${S.tab}" data-go-iso="">${t("Show whole region")}</a></div>` : ""}</div>`;
}

// ------------------------------------------------------------------ map
function buildMap() {
  const m = S.map = L.map("map", { zoomControl: false, minZoom: 2, maxZoom: 12, zoomSnap: .25 }).fitBounds(REGION, { padding: [10, 10] });
  L.control.zoom({ position: "topright" }).addTo(m);
  m.createPane("grid").style.zIndex = 330; m.createPane("live").style.zIndex = 340;
  m.createPane("ctry").style.zIndex = 400; m.createPane("labels").style.zIndex = 450; m.getPane("labels").style.pointerEvents = "none";
  m.createPane("hydro").style.zIndex = 420; m.getPane("hydro").style.pointerEvents = "none";
  const att = "Basemap &copy; Esri, HERE, Garmin, USGS, &copy; OpenStreetMap contributors";
  S.base = {
    light: [L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 16, attribution: att }),
            L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { pane: "labels", maxNativeZoom: 16 })],
    topo: [L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 19, attribution: att })],
  };
  S.basemap = "light"; S.base.light.forEach(l => l.addTo(m));
  // rivers and lakes, drawn above the country shading so flood-prone rivers stay visible
  S.L.hydro = L.tileLayer("https://tiles.arcgis.com/tiles/P3ePLMYs2RVChkJx/arcgis/rest/services/Esri_Hydro_Reference_Overlay/MapServer/tile/{z}/{y}/{x}", { pane: "hydro", maxNativeZoom: 13, opacity: .9, attribution: "Rivers &copy; Esri" }).addTo(m);
  m.attributionControl.addAttribution('Boundaries: <a href="https://datacatalog.worldbank.org/search/dataset/0038272" target="_blank">World Bank Official Boundaries</a>');
  // context land (not clickable): Falkland Islands (UK)/Islas Malvinas grey per World Bank rules
  L.geoJSON(S.ctx, { pane: "ctry", interactive: false, style: { color: "#b9c1c9", weight: .6, fillColor: "#d9dde1", fillOpacity: .35 } }).addTo(m);
  S.L.countries = L.geoJSON(S.geo, {
    pane: "ctry", style: f => ctryStyle(f.properties.iso3),
    onEachFeature: (f, lyr) => {
      const iso = f.properties.iso3;
      /* short hover label only; none over the selected country, whose details are already in the side panel */
      lyr.bindTooltip(() => tipShort(iso), { sticky: true, direction: "top", offset: [0, -10], className: "ctip ctip-s" });
      lyr.on("tooltipopen", () => { if (iso === S.iso) lyr.closeTooltip(); });
      lyr.on("click", () => go(iso, "map"));
      lyr.on("mouseover", () => lyr.setStyle({ weight: 2.4 })); lyr.on("mouseout", () => lyr.setStyle(ctryStyle(iso)));
    }
  }).addTo(m);
  buildPoints(); buildModeBar(); buildLayerControl(); setGrid(S.grid); updateLegend();
  $("#layers").classList.add("collapsed");
  if (window.innerWidth < 900) $("#legend").classList.add("collapsed");
}
function tipShort(iso) {
  const c = C(iso);
  return `<span class="tip-c">${esc(cname(iso))}</span> · <span style="color:${ST[c.status]}">${esc(t(ST_LABEL[c.status]))}</span><span class="tip-go">${t("click to open")}</span>`;
}
function tipCountry(iso) {
  const c = C(iso), kf = c.kf || {}, r = rapidOf(iso);
  const bits = [kf.deaths && `${fmtN(kf.deaths.v)} ${t("dead")}`, kf.affected ? `${compact(kf.affected.v)} ${t("affected")}` : kf.families && `${compact(kf.families.v)} ${t("families affected")}`, r.length && `${t("est. loss")} ${rapidRange(r[0])}`].filter(Boolean);
  return `<span class="tip-c">${esc(cname(iso))}</span> · <span style="color:${ST[c.status]}">${esc(t(ST_LABEL[c.status]))}</span>${bits.length ? "<br>" + bits.join(" · ") : ""}${c.headline ? `<div class="tip-h">${esc(c.headline.slice(0, 140))}${c.headline.length > 140 ? "…" : ""}</div>` : ""}<div class="faint small">${t("Click for country view")}</div>`;
}
function ctryStyle(iso) {
  const st = C(iso)?.status || "watch", sel = iso === S.iso, focus = !!S.iso;
  const sit = S.mode === "fsit" || S.mode === "dsit";
  if (focus && !sel) return { color: "#b4bec8", weight: .6, fillColor: "#eef1f4", fillOpacity: sit || Object.values(S.live).some(Boolean) ? .12 : S.grid === "none" ? .5 : .2 };
  if (sel) return { color: "#0f2a43", weight: sit ? 2 : 3, fillColor: ST[st], fillOpacity: S.grid === "none" && !sit ? .06 : 0 };
  const fillOn = S.pts.status;
  return { color: st === "watch" ? "#8a96a3" : ST[st], weight: st === "watch" ? .7 : 1.4, fillColor: ST[st], fillOpacity: fillOn ? (st === "watch" ? .04 : (S.grid === "none" ? .32 : .08)) : 0 };
}
function restyle() { S.L.countries?.eachLayer(l => l.setStyle(ctryStyle(l.feature.properties.iso3))); }
function flyTo(iso) {
  let lyr; S.L.countries.eachLayer(l => { if (l.feature.properties.iso3 === iso) lyr = l; });
  if (!lyr) return;
  // keep the mainland in view where far-off islands would shrink the zoom
  const MAINLAND = { ECU: [[-5.1, -81.2], [1.6, -75.2]], CHL: [[-56, -76], [-17.5, -66]], COL: [[-4.3, -79.2], [12.6, -66.8]], VEN: [[0.6, -73.4], [12.3, -59.8]] };
  S.map.flyToBounds(MAINLAND[iso] || lyr.getBounds(), { padding: [30, 30], maxZoom: 7, duration: .7 });
}

/* map views: one click sets the right layers for a question */
const MODES = [
  ["impacts", "Impacts", { grid: "none", live: [] }],
  ["fsit", "Flood situation", { grid: "none", live: [], country: true }],
  ["dsit", "Drought situation", { grid: "obs", live: [], country: true }],
  ["flood", "Flood water now", { grid: "none", live: ["flood"] }],
  ["sst", "Sea temperature", { grid: "sst", live: [] }],
  ["rain", "Rain outlook", { grid: "rain", live: [] }],
  ["temp", "Heat outlook", { grid: "temp", live: [] }],
];
function buildModeBar() {
  const g = S.site.grids.layers, seas = k => (g[k]?.seasons || []).map((s, i) => `<option value="${i}" ${i === S.season ? "selected" : ""}>${esc(S.lang === "es" ? s.label_es : s.label)}</option>`).join("");
  const fc = S.iso ? (C(S.iso).focus || []) : [];
  const show = ([k]) => k === "fsit" ? !!(S.iso && C(S.iso).floods) : k === "dsit" ? !!(S.iso && C(S.iso).drought) : true;
  $("#modes").innerHTML = MODES.filter(show).map(([k, l]) => `<button data-mode="${k}" class="${S.mode === k ? "on" : ""}">${esc(t(l))}</button>`).join("") +
    ((S.mode === "rain" || S.mode === "temp") ? `<select id="season" title="${t("Season")}">${seas(S.mode)}</select>` : "") +
    `<button class="more ${S.basemap === "topo" ? "on2" : ""}" id="basetoggle" title="${t("Detailed: towns, roads, terrain")}">${S.basemap === "topo" ? t("Light map") : t("Detailed map")}</button>` +
    `<button class="more" id="morelayers">${t("More layers")} ▾</button>`;
  document.querySelectorAll("#modes [data-mode]").forEach(b => b.onclick = () => setMode(b.dataset.mode));
  const se = $("#season"); if (se) se.onchange = () => { S.season = +se.value; setGrid(S.grid); };
  $("#basetoggle").onclick = () => { setBase(S.basemap === "topo" ? "light" : "topo"); buildLayerControl(); };
  $("#morelayers").onclick = () => $("#layers").classList.toggle("collapsed");
}
function setMode(k) {
  const m = MODES.find(x => x[0] === k)[2]; S.mode = k;
  setSituation(k === "fsit" ? S.iso : null); if (S.sitSwap && k !== "fsit") { S.map.off("zoomend", S.sitSwap); S.sitSwap = null; }
  setTimeout(togglePts, 0);
  Object.keys(LIVE).forEach(l => setLive(l, m.live.includes(l)));
  setGrid(m.grid); buildModeBar(); buildLayerControl();
}
function setGrid(key) {
  S.grid = key;
  if (S.L.grid) { S.map.removeLayer(S.L.grid); S.L.grid = null; }
  const g = S.site.grids, b = g.bounds;
  let file = null;
  if (key === "sst" && g.layers.sst) file = g.layers.sst.file;
  if ((key === "rain" || key === "temp") && g.layers[key]) file = g.layers[key].seasons[S.season]?.file;
  const dm = S.site.drought_meta || {};
  if (key === "obs" && dm.windows) { file = dm.windows[S.dwin || "90"]?.file; S.L.grid = file && L.imageOverlay("data/grids/" + file + "?v=" + encodeURIComponent(dm.updated), b, { pane: "grid", opacity: .8, interactive: false }).addTo(S.map); restyle(); updateLegend(); return; }
  if (file) S.L.grid = L.imageOverlay("data/grids/" + file + "?v=" + encodeURIComponent(g.updated), b, { pane: "grid", opacity: .85, interactive: false }).addTo(S.map);
  restyle(); updateLegend();
}

const GIBS = (layer, lvl, lag) => {
  const d = new Date(Date.now() - lag * 864e5).toISOString().slice(0, 10);
  return L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer}/default/${d}/GoogleMapsCompatible_Level${lvl}/{z}/{y}/{x}.png`, { pane: "live", maxNativeZoom: lvl, opacity: .85, attribution: `NASA GIBS ${layer} ${d}` });
};
const LIVE = {
  flood: { label: "Flood water, 3-day (VIIRS)", make: () => GIBS("VIIRS_Combined_Flood_3-Day", 9, 1), legend: () => `<div class="t">${t("Flood water, 3-day (VIIRS)")}</div><div class="row"><span class="sw" style="background:#c03030"></span>flood water <span class="sw" style="background:#3aa0e0"></span>normal water</div><div class="src">NASA/NOAA VIIRS, 375 m; gaps where clouds persist. Zoom in to see detail.</div>` },
  imerg: { label: "Rain rate (IMERG)", make: () => GIBS("IMERG_Precipitation_Rate", 6, 1), legend: () => `<div class="t">${t("Rain rate (IMERG)")}</div><div class="src">NASA GPM IMERG, latest day (mm/h)</div>` },
  smap: { label: "Root-zone soil moisture (SMAP)", make: () => GIBS("SMAP_L4_Analyzed_Root_Zone_Soil_Moisture", 6, 4), legend: () => `<div class="t">${t("Root-zone soil moisture (SMAP)")}</div><div class="bar"><span style="background:#a0522d"></span><span style="background:#e8c07a"></span><span style="background:#9fd39a"></span><span style="background:#2e8bc0"></span></div><div class="ticks"><span>dry</span><span>wet</span></div><div class="src">NASA SMAP L4, ~4 days ago</div>` },
  crw: {
    label: "Coral bleaching alert (CRW)",
    make: () => L.tileLayer.wms("https://coastwatch.pfeg.noaa.gov/erddap/wms/NOAA_DHW/request", { layers: "dhw_5km:CRW_BAA_7D_MAX", format: "image/png", transparent: true, version: "1.3.0", pane: "live", opacity: .8, attribution: "NOAA Coral Reef Watch" }),
    legend: () => `<div class="t">${t("Coral bleaching alert (CRW)")}</div><div class="row"><span class="sw" style="background:#fef200"></span>watch <span class="sw" style="background:#f8a51a"></span>warning <span class="sw" style="background:#ef1c24"></span>alert 1 <span class="sw" style="background:#8c1414"></span>alert 2+</div><div class="src">NOAA Coral Reef Watch, 7-day max</div>`
  },
};
function setLive(k, on) {
  if (on && !S.L["live_" + k]) S.L["live_" + k] = LIVE[k].make().addTo(S.map);
  if (!on && S.L["live_" + k]) { S.map.removeLayer(S.L["live_" + k]); delete S.L["live_" + k]; }
  S.live[k] = on; restyle(); updateLegend();
}
function buildLayerControl() {
  const radio = (k, label) => `<label><input type="radio" name="grid" value="${k}" ${S.grid === k ? "checked" : ""}> ${esc(t(label))}</label>`;
  const chk = (grp, k, label) => `<label><input type="checkbox" data-${grp}="${k}" ${(grp === "live" ? S.live[k] : S.pts[k]) ? "checked" : ""}> ${esc(t(label))}</label>`;
  $("#layers").innerHTML = `<div class="lhead"><span>${t("All layers")}</span><span class="x">×</span></div><div class="lbody">
    <div class="grp"><div>${t("Impacts")}</div>${chk("pts", "status", "Country status")}${chk("pts", "impacts", "Verified impacts")}${chk("pts", "news", "News photos and reports")}${chk("pts", "rapid", "Rapid loss estimates")}${chk("pts", "gdacs", "Disaster alerts (GDACS)")}</div>
    <div class="grp"><div>${t("Base map")}</div><label><input type="radio" name="base" value="light" ${S.basemap === "light" ? "checked" : ""}> ${t("Light")}</label><label><input type="radio" name="base" value="topo" ${S.basemap === "topo" ? "checked" : ""}> ${t("Detailed: towns, roads, terrain")}</label>${chk("pts", "hydro", "Rivers and lakes")}</div>
    <div class="grp"><div>${t("Ocean and forecasts")}</div>${radio("sst", "Sea temperature anomaly (7-day)")}${radio("rain", "Rainfall outlook")}${radio("temp", "Temperature outlook")}${radio("none", "None")}</div>
    <div class="grp"><div>${t("Live satellite (NASA, NOAA)")}</div>${Object.keys(LIVE).map(k => chk("live", k, LIVE[k].label)).join("")}</div></div>`;
  $("#layers .lhead").onclick = () => $("#layers").classList.add("collapsed");
  document.querySelectorAll('#layers input[name="grid"]').forEach(r => r.onchange = () => { setGrid(r.value); S.mode = ({ sst: "sst", rain: "rain", temp: "temp" })[r.value] || "impacts"; buildModeBar(); });
  document.querySelectorAll('#layers input[name="base"]').forEach(r => r.onchange = () => setBase(r.value));
  document.querySelectorAll("#layers input[data-live]").forEach(c => c.onchange = () => setLive(c.dataset.live, c.checked));
  document.querySelectorAll("#layers input[data-pts]").forEach(c => c.onchange = () => { S.pts[c.dataset.pts] = c.checked; togglePts(); });
}

function setBase(k) {
  S.base[S.basemap].forEach(l => S.map.removeLayer(l)); S.basemap = k; S.base[k].forEach(l => l.addTo(S.map)); S.base[k][0].bringToBack();
  buildModeBar();
}
function pinIcon(color, size = 12, ring = "#fff") { return L.divIcon({ className: "", html: `<div class="pin" style="width:${size}px;height:${size}px;background:${color};border-color:${ring}"></div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }); }
const photoIcon = (img, color, n) => { const z = S.iso ? 56 : 44; return L.divIcon({ className: "", html: `<div class="ph" style="width:${z}px;height:${z}px;border-color:${color}"><img src="${esc(img)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('noimg');this.remove()">${n > 1 ? `<span>${n}</span>` : ""}</div>`, iconSize: [z, z], iconAnchor: [z / 2, z / 2] }); };
function buildPoints() {
  const site = S.site;
  S.L.impacts = L.layerGroup();
  Object.values(site.countries).forEach(c => (c.impacts || []).forEach(i => {
    if (i.lat == null) return;
    const icon = L.divIcon({ className: "", html: `<div class="imp" style="background:${HZ[i.hazard] || "#555"}">!</div>`, iconSize: [20, 20], iconAnchor: [10, 10] });
    L.marker([i.lat, i.lon], { icon, zIndexOffset: 800 }).bindTooltip(`${esc(i.place || cname(c.iso3))}`, { direction: "top", offset: [0, -8] }).bindPopup(
      `<div class="pk">${t("Verified impact")} · ${esc(cname(c.iso3))}</div><b>${esc(i.place || "")}</b><br>${hzTag(i.hazard)} <span class="faint">${date(i.date)}</span><br>${esc(i.text)}<br><span class="faint">${src(i.source, i.url)}</span>`, { maxWidth: 320 }).addTo(S.L.impacts);
  }));
  S.L.rapid = L.layerGroup();
  (site.rapid?.events || []).forEach(e => {
    const r = 8 + Math.sqrt(rHi(e) / 1e6) * 1.3;
    L.circleMarker([e.lat, e.lon], { radius: r, color: "#0f2a43", weight: 1.5, dashArray: "3 3", fillColor: "#0f2a43", fillOpacity: .05 }).bindTooltip(`${esc(e.name)}: ${rapidRange(e)}`).bindPopup(
      `<div class="pk">${t("Rapid loss estimate")}</div><b>${esc(e.name)}</b><br><b>${rapidRange(e)}</b><br><span class="faint">${date(e.as_of)} · <a href="#${e.iso3}/losses">${t("method and detail")}</a></span>`).addTo(S.L.rapid);
  });
  S.L.gdacs = L.featureGroup();
  const cut = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  (site.events || []).filter(e => e.ongoing || (e.alert !== "Green" && e.to >= cut)).forEach(e => {
    const col = e.alert === "Red" ? "#c0222f" : e.alert === "Orange" ? "#e8892c" : "#3f9c5a", z = e.alert === "Green" ? 9 : 14;
    L.marker([e.lat, e.lon], { icon: L.divIcon({ className: "", html: `<div style="width:${z}px;height:${z}px;transform:rotate(45deg);background:${col};border:1.5px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.3)"></div>`, iconSize: [z, z], iconAnchor: [z / 2, z / 2] }) })
      .bindPopup(`<div class="pk">GDACS</div><b>${esc(gdName(e.name || e.type))}</b><br>${hzTag(e.type)} ${S.lang === "es" ? "Alerta " + esc(ALERT_ES[e.alert] || e.alert) : esc(e.alert) + " alert"} · ${date(e.from)} – ${date(e.to)}${e.ongoing ? (S.lang === "es" ? " (en curso)" : " (ongoing)") : ""}<br>${esc(e.severity || "")}<br><a href="${esc(e.url)}" target="_blank" rel="noopener">GDACS report</a>`).addTo(S.L.gdacs);
  });
  buildLabels();
  buildNewsLayer();
  S.map.on("zoomend", () => { if (!S.iso) togglePts(); });
}
/* regional map: one summary label per affected country (hazards + headline figure); details appear when zoomed in */
const DETAIL_ZOOM = 5.5;
const detail = () => !!S.iso || (S.map && S.map.getZoom() >= DETAIL_ZOOM);
function labelPoint(c) {
  const pts = (c.impacts || []).filter(i => i.lat != null);
  if (pts.length) return [pts.reduce((a, i) => a + i.lat, 0) / pts.length, pts.reduce((a, i) => a + i.lon, 0) / pts.length];
  let lyr; S.L.countries.eachLayer(l => { if (l.feature.properties.iso3 === c.iso3) lyr = l; });
  return lyr ? lyr.getBounds().getCenter() : null;
}
function countryFigure(c) {
  const kf = c.kf || {};
  if (kf.deaths) return `${fmtN(kf.deaths.v)} ${t("dead")}${kf.affected ? ` · ${compact(kf.affected.v)} ${t("affected")}` : kf.families ? ` · ${compact(kf.families.v)} ${t("fam.")}` : ""}`;
  if (kf.affected) return `${compact(kf.affected.v)} ${t("affected")}`;
  if (kf.families) return `${compact(kf.families.v)} ${t("families affected")}`;
  if (kf.ipc3) return `${compact(kf.ipc3.v)} ${t("in food crisis")}`;
  if (kf.displaced) return `${compact(kf.displaced.v)} ${t("displaced")}`;
  return "";
}
/* crowded areas: labels sit offshore with a leader line to the country */
const LABEL_AT = { GTM: [18.5, -101], SLV: [13.8, -100], NIC: [9.1, -98], CRI: [4.4, -96], HND: [18.6, -81.5], PAN: [13.6, -76], DOM: [23.5, -67.5], PRI: [18.8, -61.5], URY: [-37, -50], ARG: [-31.5, -45.5] };
function buildLabels() {
  S.L.labels = L.layerGroup();
  mainList().filter(c => c.status !== "watch").forEach(c => {
    const at = labelPoint(c); if (!at) return;
    const p = LABEL_AT[c.iso3] || at;
    if (LABEL_AT[c.iso3]) {
      L.polyline([at, p], { color: "#5b6875", weight: 1, opacity: .7, interactive: false }).addTo(S.L.labels);
      L.circleMarker(at, { radius: 3, color: "#fff", weight: 1, fillColor: ST[c.status], fillOpacity: 1, interactive: false }).addTo(S.L.labels);
    }
    const hz = [...new Set((c.impacts || []).map(i => i.hazard))].slice(0, 4), fig = countryFigure(c);
    const html = `<div class="clab ${c.status}"><span class="l1"><b>${esc(cname(c.iso3))}</b><span class="hzd">${hz.map(h => `<i style="background:${HZ[h] || "#777"}" title="${esc(S.lang === "es" ? (HZ_ES[h] || h) : h)}"></i>`).join("")}</span></span>${fig ? `<span class="fig">${fig}</span>` : ""}</div>`;
    L.marker(p, { icon: L.divIcon({ className: "clab-wrap", html, iconSize: null, iconAnchor: [0, 0] }), zIndexOffset: c.status === "emergency" ? 900 : 700, riseOnHover: true })
      .bindTooltip(() => tipCountry(c.iso3), { direction: "top", className: "ctip", offset: [40, -4] })
      .on("click", () => go(c.iso3, "map")).addTo(S.L.labels);
  });
}
/* news: photos as thumbnails, reports as dots; in country view only that country's items */
function buildNewsLayer() {
  if (!S.map) return;
  if (S.L.news) S.map.removeLayer(S.L.news);
  S.L.news = L.markerClusterGroup({
    maxClusterRadius: S.iso ? 28 : 45, showCoverageOnHover: false, spiderfyOnMaxZoom: true,
    iconCreateFunction: cl => {
      const ms = cl.getAllChildMarkers(), withImg = ms.find(m => m.options.img);
      if (withImg) return photoIcon(withImg.options.img, "#0f2a43", cl.getChildCount());
      return L.divIcon({ className: "", html: `<div class="cl">${cl.getChildCount()}</div>`, iconSize: [28, 28] });
    }
  });
  S.news.filter(n => n.lat != null && (!S.iso || n.countries.includes(S.iso))).forEach(n => {
    const h = n.hazards[0], col = h ? HZ[h] : "#555";
    const mk = n.image ? L.marker([n.lat, n.lon], { icon: photoIcon(n.image, col, 1), img: n.image, zIndexOffset: 300 }) : L.marker([n.lat, n.lon], { icon: pinIcon(col, 9) });
    mk.bindPopup(newsPopup(n), { maxWidth: 300, minWidth: n.image ? 260 : 0 }).addTo(S.L.news);
  });
  togglePts();
}
function newsPopup(n) {
  return `<div class="pk">${t("News report")} · ${t("not verified")}</div>${n.image ? `<a href="${esc(n.link)}" target="_blank" rel="noopener"><img src="${esc(n.image)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></a>` : ""}
   <b><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a></b><br>
   <span class="faint">${esc(n.source)} · ${date(n.date)} · ${esc(n.place || "")}${n.precision === "admin1" ? " (region)" : ""}</span><br>${n.hazards.map(hzTag).join("")}${n.elnino ? ' <span class="faint">El Niño</span>' : ""}`;
}
function togglePts() {
  const d = detail();
  const on = { impacts: S.pts.impacts && d, news: S.pts.news && d && S.mode !== "fsit" && S.mode !== "dsit", rapid: S.pts.rapid && d, gdacs: S.pts.gdacs, hydro: S.pts.hydro, labels: S.pts.impacts && !d };
  Object.keys(on).forEach(k => { const l = S.L[k]; if (!l) return; on[k] ? l.addTo(S.map) : S.map.removeLayer(l); });
  restyle(); updateLegend();
}

function updateLegend() {
  if (!S.site) return;
  const g = S.site.grids.layers; let h = "";
  if (S.grid === "sst" && g.sst) {
    const cols = g.sst.colors, lev = g.sst.levels;
    h += `<div class="t">${t("Sea temperature anomaly (7-day)")}, °C</div><div class="bar">${cols.map(c => `<span style="background:${c || "transparent"}"></span>`).join("")}</div>
      <div class="ticks">${lev.slice(1, -1).map(v => `<span>${v > 0 ? "+" : ""}${v}</span>`).join("")}</div><div class="src">NOAA OISST v2.1, ${date(g.sst.from)}–${date(g.sst.to)}, vs 1991–2020</div>`;
  }
  if ((S.grid === "rain" || S.grid === "temp") && g[S.grid]) {
    const L_ = g[S.grid], s = L_.seasons[S.season], dry = S.grid === "rain", c = L_.colors;
    h += `<div class="t">${t(dry ? "Rainfall outlook" : "Temperature outlook")}: ${esc(S.lang === "es" ? s.label_es : s.label)}</div>
      <div class="row">${dry ? "Drier" : "Colder"} <span class="bar" style="width:80px">${c.slice(0, 3).map(x => `<span style="background:${x}"></span>`).join("")}</span>
      <span class="bar" style="width:80px">${c.slice(4).map(x => `<span style="background:${x}"></span>`).join("")}</span> ${dry ? "Wetter" : "Warmer"}</div>
      <div class="src">Chance of the most likely tercile (≥ 40% shown; 33% = normal odds). NMME, ${esc(L_.init)} run.</div>`;
  }
  if (S.grid === "obs" && S.site.drought_meta?.windows) {
    const dm = S.site.drought_meta, w = dm.windows[S.dwin || "90"];
    h += `<div class="t">${t("Rainfall, % of normal")}: ${date(w.from)} – ${date(w.to)}</div>
      <div class="bar">${["#7f2704", "#c4501b", "#f09a4e", "#fbd9a9", "#ffffff", "#b7dfe4", "#4fa6c2", "#1d5f8f"].map(c => `<span style="background:${c}"></span>`).join("")}</div>
      <div class="ticks"><span>25</span><span>50</span><span>75</span><span>90–110</span><span>150</span><span>200</span></div>
      <div class="row" style="margin-top:4px">${["30", "90"].map(k => `<label style="margin-right:10px"><input type="radio" name="dwin" value="${k}" ${(S.dwin || "90") === k ? "checked" : ""}> ${k} ${t("days")}</label>`).join("")}</div>
      <div class="src">${t("Observed rain gauges, 0.5°; blank = near normal or dry season.")} ${src("NOAA CPC", dm.url)}</div>`;
  }
  if (S.mode === "fsit") h += sitLegend();
  Object.keys(LIVE).forEach(k => { if (S.live[k]) h += LIVE[k].legend(); });
  if (S.pts.status && !S.iso) h += `<div class="t">${t("Country status")}</div>${["emergency", "impacts", "watch"].map(k => `<div class="row"><span class="sw" style="background:${ST[k]}"></span>${esc(t(ST_LABEL[k]))}</div>`).join("")}`;
  if (!detail()) h += `<div class="row" style="margin-top:5px"><span class="clab-sw"></span>${t("country summary: hazards, deaths, people affected, loss estimate")}</div><div class="row">${["flood", "drought", "fisheries", "food", "energy", "canal", "health", "marine"].map(k => `<i class="hzdot" style="background:${HZ[k]}"></i>${esc(S.lang === "es" ? HZ_ES[k] : k)}`).join(" ")}</div><div class="src">${t("Zoom in or pick a country to see verified impacts, news photos and reports.")}</div>`;
  else h += `<div class="row" style="margin-top:5px"><span class="imp sm" style="background:#555">!</span>${t("verified impact")} <span class="ph sm"></span>${t("news photo")} <span class="pin" style="width:8px;height:8px;background:#555;display:inline-block"></span>${t("news report")} <span class="ring"></span>${t("loss estimate")}</div>`;
  $("#legend").innerHTML = `<div class="lgh">${t("Legend")} <span>▾</span></div><div class="lgb">${h}</div>`;
  $("#legend .lgh").onclick = () => $("#legend").classList.toggle("collapsed");
  document.querySelectorAll('#legend input[name="dwin"]').forEach(r => r.onchange = () => { S.dwin = r.value; setGrid("obs"); });
}

// ------------------------------------------------------------------ ENSO card
function ensoCard(compactView) {
  const e = S.site.enso, w = e.weekly || [], last = w[w.length - 1] || {}, ro = e.roni_last || [], rl = ro[ro.length - 1] || {};
  const peaks = e.roni_peaks || {}, top = Object.entries(peaks).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const pts = w.filter(r => r.week >= "2026-01-01"), W = 380, H = 80, mx = Math.max(7, ...pts.map(p => p.nino12)), mn = Math.min(-1, ...pts.map(p => p.nino34));
  const x = i => 24 + i * (W - 30) / Math.max(1, pts.length - 1), y = v => 6 + (mx - v) * (H - 20) / (mx - mn);
  const line = k => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const ticks = [0, 2, 4, 6].map(v => `<line x1="22" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#2d4a66" stroke-width="1"/><text x="2" y="${y(v) + 3}">${v > 0 ? "+" : ""}${v}</text>`).join("");
  const mlab = pts.map((p, i) => p.week.slice(8, 10) <= "07" ? `<text x="${x(i) - 4}" y="${H + 4}">${"JFMAMJJASOND"[+p.week.slice(5, 7) - 1]}</text>` : "").join("");
  return `<div class="enso"><div class="st">${esc(S.lang === "es" ? cpcStatusEs(e.cpc?.status) : e.cpc?.status || "")} · NOAA CPC ${esc(e.cpc?.issued || "")}</div>
    <div class="big"><div><b>+${rl.anom ?? "–"}°C</b><span>RONI ${esc(rl.season || "")} ${rl.year || ""}: ${t("official strength")}</span></div>
      <div><b>${last.nino34 > 0 ? "+" : ""}${last.nino34 ?? "–"}°C</b><span>Niño-3.4, ${date(last.week)}</span></div>
      <div><b>${last.nino12 > 0 ? "+" : ""}${last.nino12 ?? "–"}°C</b><span>Niño-1+2, ${t("off Peru/Ecuador")}</span></div></div>
    ${compactView ? "" : `<svg viewBox="0 0 ${W} ${H + 8}" width="100%">${ticks}<path d="${line("nino12")}" fill="none" stroke="#ff9f6b" stroke-width="2"/><path d="${line("nino34")}" fill="none" stroke="#fff" stroke-width="2"/>${mlab}</svg>
    <div class="small" style="color:#b9c7d4"><span style="color:#fff">━</span> Niño-3.4 &nbsp; <span style="color:#ff9f6b">━</span> Niño-1+2 · ${S.lang === "es" ? "semanal, °C frente a 1991–2020" : "weekly, °C vs 1991–2020"}</div>`}
    <p>${t("Strongest RONI peaks since 1950")}: ${top.map(([yy, v]) => yy === "2026" ? `<b style="color:#ffd1a8">2026 (${S.lang === "es" ? "hasta ahora" : "so far"}) +${v}</b>` : `${yy} <b>+${v}</b>`).join(" · ")}${peaks["2026"] && !top.some(([yy]) => yy === "2026") ? ` · <b>2026 ${S.lang === "es" ? "hasta ahora" : "so far"} +${peaks["2026"]}</b>` : ""}</p>
    <p>${esc(S.lang === "es" ? cpcSummaryEs(e.cpc?.summary) : e.cpc?.summary || "")} <a style="color:#ffd1a8" href="${esc(e.cpc?.url)}" target="_blank" rel="noopener">CPC</a>; ${t("next update")} ${esc(e.cpc?.next || "")}.</p></div>`;
}

// ------------------------------------------------------------------ panel: region
function regionTotals() {
  const cs = mainList();
  const deaths = cs.reduce((a, c) => a + (c.kf?.deaths?.v || 0), 0);
  const R = S.site.rapid?.events || [];
  return { cs, deaths, nEm: cs.filter(c => c.status === "emergency").length, nIm: cs.filter(c => c.status === "impacts").length,
    rlo: R.reduce((a, e) => a + rLo(e), 0), rhi: R.reduce((a, e) => a + rHi(e), 0), nR: R.length, rep: cs.reduce((a, c) => a + lossReported(c), 0) };
}
function situationRows(list) {
  return list.map(c => {
    const kf = c.kf || {}, r = rapidOf(c.iso3), f = c.financing || {};
    const ppl = kf.affected ? compact(kf.affected.v) : kf.families ? compact(kf.families.v) + ` <span class="faint">${t("fam.")}</span>` : kf.displaced ? compact(kf.displaced.v) + ` <span class="faint">${t("displ.")}</span>` : "–";
    const pre = [has(f.wb_catddo) && "Cat DDO", has(f.idb_ccf) && "IDB", has(f.caf) && "CAF", has(f.ccrif) && "CCRIF"].filter(Boolean);
    return `<tr data-iso="${c.iso3}" data-tab="map" class="rowlink"><td><span class="dot" style="background:${ST[c.status]}"></span>${esc(cname(c.iso3))}</td>
      <td class="n">${kf.deaths ? fmtN(kf.deaths.v) : "–"}</td><td class="n">${ppl}</td><td class="n">${r.length ? rapidRange(r[0]).replace(/US\$/g, "") : "–"}</td>
      <td class="small">${pre.length ? pre.join(", ") : '<span class="faint">${t("none")}</span>'}</td></tr>`;
  }).join("");
}
function renderRegion() {
  const r = S.site.regional, T = regionTotals(), ex = S.site.expected.regional;
  const list = T.cs.filter(c => c.status !== "watch").sort((a, b) => (ST_RANK[a.status] - ST_RANK[b.status]) || ((b.kf?.deaths?.v || 0) - (a.kf?.deaths?.v || 0)) || cname(a.iso3).localeCompare(cname(b.iso3)));
  const watch = T.cs.filter(c => c.status === "watch").sort((a, b) => cname(a.iso3).localeCompare(cname(b.iso3)));
  $("#panel").innerHTML = `<div class="kicker">${t("Regional overview")} · ${date(r.as_of)}</div><h2>${t("Where things stand")}</h2>
    <p class="lead">${esc(r.headline)}</p>
    <div class="kpis">
      <div class="kpi em"><b>${T.nEm}</b><span>${t("countries with an emergency declared")}</span><i>+ ${T.nIm} ${t("with impacts")}</i></div>
      <div class="kpi"><b>${fmtN(T.deaths)}</b><span>${t("deaths reported")}</span><i>${t("official counts, partial")}</i></div>
      <div class="kpi"><b>${money(T.rlo)}–${money(T.rhi).replace("US$", "")}</b><span>${t("rapid loss estimates")}</span><i>${T.nR} ${t("active floods")} · <a href="#" data-go="losses" data-go-iso="">${t("method")}</a></i></div>
      <div class="kpi"><b>${money(ex.usd)}</b><span>${t("expected damage and loss (pre-impact model)")}</span><i>${pctS(ex.pct_gdp)} ${t("of GDP")} · 1-in-10: ${money(ex.ep.p90)} · <a href="#" data-go="losses" data-go-iso="">${t("model")}</a></i></div>
    </div>
    <div class="sec">${t("Country situation")} <span class="hint">${t("click a row or the map")}</span></div>
    <table class="t sit"><tr><th>${t("Country")}</th><th class="n">${t("Deaths")}</th><th class="n">${t("Affected")}</th><th class="n">${t("Est. loss, US$")}</th><th>${t("Pre-arranged")}</th></tr>${situationRows(list)}</table>
    <div class="small faint" style="margin-top:4px">${t("Watch")}: ${watch.map(c => linkIso(c.iso3)).join(", ")}</div>
    <div class="sec">${t("Highlights")}</div>
    <ul class="kp">${r.key_points.map(k => `<li>${esc(k.text)} ${ext(k.url)} · ${linkIso(k.iso3, cname(k.iso3) + " →")}</li>`).join("")}</ul>
    <div class="sec">${t("Ocean and El Niño state")}</div>${ensoCard()}
    <div class="sec">${t("What we don't know yet")}</div><ul class="kp small">${r.unknowns.map(u => `<li>${esc(u)}</li>`).join("")}</ul>
    <div class="small faint">${fmtN(S.site.counts.news)} ${t("news items collected")} (${fmtN(S.site.counts.news_geo)} ${t("on the map")}) · ${fmtN(S.site.counts.events_active)} ${t("active GDACS alerts")}.</div>`;
  bindIsoLinks($("#panel")); $("#panel").scrollTop = 0;
}

// ------------------------------------------------------------------ panel: country
const KF_LABEL = { deaths: "deaths", affected: "people affected", families: "families affected", displaced: "displaced or homeless", homes: "homes damaged", crop_ha: "ha of crops hit", ipc3: "in food crisis (IPC 3+)" };
function kfCards(c) {
  const kf = c.kf || {}, order = ["deaths", "affected", "families", "displaced", "homes", "crop_ha", "ipc3"].filter(k => kf[k]);
  if (!order.length) return `<div class="note">${t("No impact figures reported yet.")}${c.status === "watch" ? " " + t("This country is on watch: outlook only.") : ""}</div>`;
  return `<div class="kpis">${order.slice(0, 4).map(k => `<div class="kpi"><b>${k === "deaths" ? fmtN(kf[k].v) : compact(kf[k].v)}</b><span>${t(KF_LABEL[k])}</span><i>${hzTag(kf[k].hazard)}${date(kf[k].date)} · ${ext(kf[k].url)}</i></div>`).join("")}</div>`;
}
function renderCountry(iso) {
  const c = C(iso); if (!c) return renderRegion();
  const news = S.news.filter(n => n.countries.includes(iso)), photos = news.filter(n => n.image).slice(0, 6);
  const g = c.grid || {}, f = c.financing || {}, ex = c.expected, w = c.wdi || {};
  const rapid = rapidOf(iso), top = lossTop(c), nRep = (c.money_reported || []).length;
  const gdacs = (S.site.events || []).filter(e => e.countries.includes(iso) && e.ongoing);
  const decl = (c.declarations || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  const fev = (c.fin_events || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  const inst = [["World Bank Cat DDO", f.wb_catddo], ["World Bank RRO", f.wb_rro], ["IDB contingent credit", f.idb_ccf], ["CAF contingent", f.caf], ["CCRIF", f.ccrif]];
  const outlook = (k, a, b) => (g[k] || []).map(s => `<tr><td>${esc(s.season)}</td><td class="n">${s[a]}%</td><td class="n">${s[b]}%</td></tr>`).join("");
  const imps = (c.impacts || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  $("#panel").innerHTML = `<div class="crumb"><a href="#" id="back">${t("Region")}</a> › <b>${esc(cname(iso))}</b></div>
    <h2>${esc(cname(iso))} <span class="badge ${c.status}">${esc(t(ST_LABEL[c.status]))}</span></h2>
    ${c.headline ? `<p class="lead">${esc(c.headline)}</p>` : ""}
    <nav class="pnav"><a data-sec="p-imp">${t("Impacts")}</a>${c.floods ? `<a data-sec="p-ops">${t("Flood situation")}</a>` : ""}${c.drought || c.indicators ? `<a data-sec="p-dry">${t((c.focus || []).includes("drought") ? "Drought situation" : "Rainfall")}</a>` : ""}<a data-sec="p-loss">${t("Losses")}</a><a data-sec="p-resp">${t("Response")}</a><a data-sec="p-out">${t("Outlook")}</a><a data-sec="p-news">${t("News & photos")}</a></nav>

    <div id="p-imp"></div>${kfCards(c)}
    <div id="p-ops"></div><div id="p-dry">${droughtBlock(c)}</div>
    ${photos.length ? `<div class="photos">${photos.map(n => `<a href="${esc(n.link)}" target="_blank" rel="noopener" title="${esc(n.title)}"><img src="${esc(n.image)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"><span class="cap">${esc(n.title.slice(0, 70))}${n.title.length > 70 ? "…" : ""}<br><i>${esc(n.source)} · ${date(n.date)}</i></span></a>`).join("")}</div>` : ""}
    ${imps.length ? `<div class="sec">${t("Verified impacts")} <span class="hint">${imps.length}</span></div>${imps.map((i, k) => `<div class="item ${k > 3 ? "more" : ""}">${hzTag(i.hazard)} <b>${esc(i.place || "")}</b> · <span class="faint">${date(i.date)}</span>${i.lat != null ? ` <a href="#" class="zoom" data-lat="${i.lat}" data-lon="${i.lon}" title="${t("show on map")}">⌖</a>` : ""}<br>${esc(i.text)}<div class="meta">${src(i.source, i.url)}</div></div>`).join("")}${imps.length > 4 ? `<a href="#" class="small showmore">${t("Show all")} ${imps.length} →</a>` : ""}` : ""}
    ${gdacs.length ? `<div class="small" style="margin-top:6px"><b>${t("Active GDACS alerts")}:</b> ${gdacs.slice(0, 5).map(e => `${hzTag(e.type)}<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(gdName(e.name))}</a> (${esc(S.lang === "es" ? ALERT_ES[e.alert] || e.alert : e.alert)})`).join(" · ")}</div>` : ""}

    <div class="sec" id="p-loss">${t("Losses")} <a href="#" class="hint" data-go="losses">${t("full detail")} →</a></div>
    <div class="lossgrid">
      <div class="lbox"><span>${t("Rapid estimate, active floods")}</span>${rapid.length ? rapid.map(e => `<b>${rapidRange(e)}</b><i>${esc(e.name)} · ${date(e.as_of)}</i>`).join("") : `<b class="faint">–</b><i>${t("no active-flood estimate")}</i>`}</div>
      <div class="lbox"><span>${t("Largest loss reported so far")}</span>${top ? `<b>${top.approx ? "~" : ""}${money(top.usd)}</b><i>${esc(top.item)} · ${nRep} ${t("money items in all")}</i>` : `<b class="faint">–</b><i>${t("none with a figure")}</i>`}</div>
      <div class="lbox"><span>${t("Expected damage and loss (model)")}</span>${ex && ex.usd != null ? `<b class="neg">${money(ex.usd)}</b><i>${pctS(ex.pct_gdp)} ${t("of GDP")} · 1-in-10: ${money(ex.ep.p90)}</i>` : `<b class="faint">–</b><i>${t("not modelled")}</i>`}</div>
    </div>
    ${ex && ex.note ? `<div class="small muted">${esc(ex.note)}</div>` : ""}

    <div class="sec" id="p-resp">${t("Response")} <a href="#" class="hint" data-go="finance">${t("full detail")} →</a></div>
    ${decl.length ? decl.slice(0, 3).map(d => `<div class="item small"><span class="badge emergency">${t("declared")}</span> <b>${date(d.date)}</b> · ${esc(d.title)} ${ext(d.url)}</div>`).join("") : `<div class="small faint">${t("No emergency declaration recorded.")}</div>`}
    <table class="t inst">${inst.map(([l, v]) => `<tr><td>${t(l)}</td><td class="${has(v) ? "" : "faint"}">${esc(v || "—")}</td></tr>`).join("")}</table>
    ${fev.slice(0, 3).map(e => `<div class="item small"><b>${date(e.date)}</b> · <span class="faint">${esc(t(e.kind))}</span> · ${esc(e.text)} ${ext(e.url)}</div>`).join("")}

    ${assessBlock(iso)}
    ${respOptions(c)}
    ${policyBlock(c.policy)}
    <div class="sec" id="p-out">${t("Outlook")}</div>
    ${c.pattern ? `<p class="small"><b>${t("Typical El Niño pattern")}:</b> ${esc(c.pattern)}</p>` : ""}
    ${g.rain ? `<table class="t"><tr><th>${t("Season")}</th><th class="n">${t("Area likely drier")}</th><th class="n">${t("Area likely wetter")}</th></tr>${outlook("rain", "dry", "wet")}</table>` : ""}
    ${g.temp ? `<table class="t" style="margin-top:6px"><tr><th>${t("Season")}</th><th class="n">${t("Likely warmer")}</th><th class="n">${t("Likely colder")}</th></tr>${outlook("temp", "hot", "cold")}</table>` : ""}
    ${g.rain ? `<div class="small faint" style="margin:4px 0">${t("Share of land where the NMME forecast gives ≥ 40% to the below- or above-normal tercile.")} <a href="#" class="setmode" data-mode="rain">${t("Show on map")}</a></div>` : ""}
    ${g.sst_max != null ? `<p class="small">${t("Nearby sea, last 7 days")}: ${t("anomaly up to")} <b>${g.sst_max > 0 ? "+" : ""}${g.sst_max}°C</b> (${t("mean")} ${g.sst_mean > 0 ? "+" : ""}${g.sst_mean}°C). <a href="#" class="setmode" data-mode="sst">${t("Show on map")}</a></p>` : ""}

    <p class="small">${t("Where water is now")}: <a href="#" class="setmode" data-mode="flood">${t("satellite flood water, last 3 days")}</a></p>

    <div class="sec" id="p-news">${t("Latest news")} <a href="#" class="hint" data-go="news">${fmtN(news.length)} ${t("items")} →</a></div>
    ${news.slice(0, 8).map(n => `<div class="item small">${n.hazards.slice(0, 2).map(hzTag).join("")}<a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${esc(n.source)} · ${date(n.date)}${n.place ? " · " + esc(n.place) : ""}</div></div>`).join("") || `<div class="small faint">${t("No news collected yet.")}</div>`}
    <div class="ctx small faint">${t("Population")} ${w.pop ? (w.pop / 1e6).toFixed(1) + "M" : "–"} (${w.pop_year || ""}) · ${t("GDP")} ${money(w.gdp)} (${w.gdp_year || ""}) · ${t("GDP per person")} ${money(w.gdppc)}</div>`;
  const P = $("#panel");
  $("#back").onclick = e => { e.preventDefault(); go(null, "map"); };
  P.querySelectorAll(".pnav a").forEach(a => a.onclick = () => { const el = $("#" + a.dataset.sec); if (P.scrollHeight > P.clientHeight + 5) P.scrollTo({ top: el.offsetTop - 70, behavior: "smooth" }); else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 110, behavior: "smooth" }); });
  P.querySelectorAll(".zoom").forEach(a => a.onclick = e => { e.preventDefault(); S.map.flyTo([+a.dataset.lat, +a.dataset.lon], 9, { duration: .6 }); });
  P.querySelectorAll(".setmode").forEach(a => a.onclick = e => { e.preventDefault(); setMode(a.dataset.mode); });
  const sm = P.querySelector(".showmore"); if (sm) sm.onclick = e => { e.preventDefault(); P.querySelectorAll(".item.more").forEach(x => x.classList.remove("more")); sm.remove(); };
  bindIsoLinks(P); P.scrollTop = 0;
  if ($("#p-dry")) bindOps($("#p-dry"));
  if (c.floods) loadFloods(iso).then(F => { if (S.iso === iso && $("#p-ops")) { $("#p-ops").innerHTML = opsBlock(F, c); bindOps($("#p-ops")); } }).catch(console.error);
}

// ------------------------------------------------------------------ Losses tab
function rapidBox(e, maxv) {
  const bar = (lo, hi, col) => `<div class="track"><div class="rng" style="left:${100 * lo / maxv}%;width:${Math.max(.6, 100 * (hi - lo) / maxv)}%;background:${col}"></div></div>`;
  return `<div class="box"><h3>${esc(e.name)}</h3><div class="small faint">${t("Counts as of")} ${date(e.as_of)}${S.iso ? "" : ` · ${linkIso(e.iso3, cname(e.iso3) + " →")}`}</div>
    <div class="est"><div class="lbl">A · ${t("Reported damage × unit costs")}: <b>${money(e.component.lo)} – ${money(e.component.hi)}</b></div>${bar(e.component.lo, e.component.hi, "#2f6f9f")}</div>
    ${e.analogue.lo ? `<div class="est"><div class="lbl">B · ${t("Peru 2017 analogue, per affected person")}: <b>${money(e.analogue.lo)} – ${money(e.analogue.hi)}</b></div>${bar(e.analogue.lo, e.analogue.hi, "#b0782b")}</div>` : ""}
    ${e.gdp_share ? `<div class="small">${t("Method A equals")} ${e.gdp_share[0]}–${e.gdp_share[1]}% ${t("of GDP")}.</div>` : ""}
    <details class="small" ${S.iso ? "open" : ""}><summary>${t("Inputs and components")}</summary><table class="t">${e.component.items.map(it => `<tr><td>${esc(it.item)}</td><td class="n">${Array.isArray(it.qty) ? fmtN(Math.round(it.qty[0])) + "–" + fmtN(Math.round(it.qty[1])) : fmtN(Math.round(it.qty))}</td><td class="n">${money(it.lo)}–${money(it.hi)}</td></tr>`).join("")}</table>
      <div>${e.displaced_note ? t("Displaced") + ": " + esc(e.displaced_note) + ". " : ""}${(e.reported_usd || []).map(r => `${t("Also reported")}: ${esc(r.item)} ${money(r.usd)}. `).join("")}</div>
      <div><b>${t("Not included")}:</b> ${esc(e.missing)}</div><div>${t("Sources")}: ${(e.sources || []).map(s => src(s.title, s.url)).join("; ")}</div></details></div>`;
}
const pctS = v => (S.lang === "es" ? String(v).replace(".", ",") : String(v)) + "%";
const SEC = { agriculture: ["Agriculture", "#7aa95c"], infrastructure: ["Infrastructure", "#5b7fa6"], productive: ["Productive sectors", "#c79a4a"], property: ["Property", "#a6766b"], other: ["Other", "#a3a3a3"] };
function riskBlock(e, meta, rows, iso) {
  const M = S.site.expected;
  if (!e || e.usd == null) return `<p class="small muted">${t("Not modelled for this country.")}</p>`;
  const tot = Object.values(e.sectors).reduce((a, b) => a + b, 0) || 1;
  const EP = [["p50", "1-in-2"], ["p75", "1-in-4"], ["p80", "1-in-5"], ["p90", "1-in-10"], ["p95", "1-in-20"], ["p98", "1-in-50"], ["p99", "1-in-100"]], epmax = e.ep.p99 || 1;
  const rmax = Math.max(...rows.map(([, c]) => c.expected.ep.p90));
  return `<p class="small muted">${esc(M._note)}</p>
  <div class="kpis"><div class="kpi"><b class="neg">${money(e.usd)}</b><span>${t("expected (mean) damage and loss")}</span><i>${pctS(e.pct_gdp)} ${t("of GDP")} (${t("not a GDP contraction")})</i></div>
   <div class="kpi"><b>${money(e.ep.p50)}</b><span>${t("median (1-in-2)")}</span></div>
   <div class="kpi"><b>${money(e.ep.p90)}</b><span>${t("1-in-10 (10% chance of more)")}</span><i>${(e.ep.p90 / e.usd).toFixed(1)}× ${t("the mean")}</i></div>
   <div class="kpi"><b>${money(e.damage_usd)} / ${money(e.loss_usd).replace("US$", "")}</b><span>${t("damage to assets / lost flows")}</span><i>${Math.round(100 * e.loss_usd / (e.usd || 1))}% ${t("is lost production and disruption")}</i></div></div>
  ${e.note ? `<p class="small"><b>${esc(e.note)}</b></p>` : ""}
  <div class="grid2"><div><div class="small"><b>${t("By sector")}</b></div><div class="secbar">${Object.entries(e.sectors).map(([k, v]) => `<span title="${esc(t(SEC[k][0]))}: ${money(v)}" style="width:${100 * v / tot}%;background:${SEC[k][1]}"></span>`).join("")}</div>
   <div class="exleg small">${Object.entries(e.sectors).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span><i style="background:${SEC[k][1]}"></i>${esc(t(SEC[k][0]))} ${money(v)}</span>`).join("")}</div></div>
   <div><div class="small"><b>${t("Range of outcomes")}</b></div><table class="t ep">${EP.map(([k, l]) => `<tr><td>${l}</td><td class="n">${money(e.ep[k])}</td><td style="width:45%"><span class="pbar" style="width:100%"><i style="width:${100 * e.ep[k] / epmax}%;background:${k === "p90" ? "#c0392b" : "#e8a27b"}"></i></span></td></tr>`).join("")}</table></div></div>
  ${meta ? `<div class="small" style="margin-top:8px"><b>${t("Key messages")}</b><ul>${(meta.messages || []).map(m => `<li>${esc(m)}</li>`).join("")}</ul>
   ${t("Benefits, kept separate and not netted off")}: ${money(meta.benefits_usd[0])}–${money(meta.benefits_usd[1]).replace("US$", "")} (${t("fewer Caribbean hurricanes, stronger harvests in parts of Brazil")}).</div>` : ""}
  <div style="margin-top:12px"><div class="small"><b>${t("Expected and 1-in-10 by country")}</b> <span class="faint">(${t("bar = 1-in-10, dark = expected")})</span></div>${rows.filter(([, c]) => c.expected.usd >= 5e7).map(([i, c]) => { const x = c.expected; return `<div class="exprow ${i === iso ? "sel" : ""}">${linkIso(i)}<div class="exbar" style="position:relative"><div style="left:0;width:${100 * x.ep.p90 / rmax}%;background:#f1c3a8"></div><div style="left:0;width:${100 * x.usd / rmax}%;background:#c9483e"></div></div><span>${money(x.usd)} <span class="faint">${pctS(x.pct_gdp)}</span></span></div>`; }).join("")}</div>
  <p class="small faint">${esc(M.source)}. ${t("Damage and loss as % of GDP is not a forecast of GDP contraction: the macro effect depends on the type of loss, substitution, reconstruction, imports and fiscal response.")}</p>`;
}
function renderLosses() {
  const R = S.site.rapid, ex = S.site.expected, iso = S.iso, cs = S.site.countries;
  const events = R.events.filter(e => !iso || e.iso3 === iso);
  const maxv = Math.max(1, ...events.map(e => rHi(e)));
  const uc = R.method.unit_costs_usd, an = R.method.analogue;
  const reported = []; Object.values(cs).filter(c => !iso || c.iso3 === iso).forEach(c => (c.money_reported || []).forEach(m => reported.push({ ...m, iso3: c.iso3 })));
  const expRows = Object.entries(cs).filter(([, c]) => c.expected && c.expected.usd != null).sort((a, b) => b[1].expected.usd - a[1].expected.usd);
  const sumRows = mainList().filter(c => c.status !== "watch" || (c.expected && c.expected.usd != null)).sort((a, b) => (ST_RANK[a.status] - ST_RANK[b.status]) || ((b.expected?.usd ?? 0) - (a.expected?.usd ?? 0)));
  const ce = iso && C(iso).expected;
  $("#losses").innerHTML = scopeHead(t("Losses"), t("Three things that should not be added together: (1) money already reported by governments, industry or media; (2) rapid, indicative estimates for active floods; (3) the pre-impact risk model of damage and loss for the whole event. No government has yet published a damage and loss assessment.")) +
  (iso ? "" : `<h3 style="margin-top:14px">${t("By country")}</h3><div style="overflow:auto"><table class="t sit"><tr><th>${t("Country")}</th><th class="n">${t("Rapid estimate (active floods)")}</th><th class="n">${t("Largest loss reported")}</th><th class="n">${t("Expected damage and loss (model)")}</th><th class="n">${t("% of GDP")}</th><th class="n">1-in-10</th></tr>
    ${sumRows.map(c => { const r = rapidOf(c.iso3), rp = lossReported(c), e = c.expected || null; return `<tr class="rowlink" data-iso="${c.iso3}"><td><span class="dot" style="background:${ST[c.status]}"></span>${esc(cname(c.iso3))}</td><td class="n">${r.length ? rapidRange(r[0]) : "–"}</td><td class="n">${rp ? money(rp) : "–"}</td><td class="n">${e && e.usd != null ? money(e.usd) : "–"}</td><td class="n">${e && e.usd != null ? pctS(e.pct_gdp) : "–"}</td><td class="n faint">${e && e.usd != null ? money(e.ep.p90) : "–"}</td></tr>`; }).join("")}</table></div>
    <p class="small faint">${t("Click a country to see its losses in detail.")}</p>`) +
  `<h3 style="margin-top:20px">1 · ${t("Rapid loss estimates for active floods")}</h3>
  ${events.length ? `<p class="small muted">${t("Two independent methods.")} <b>A</b>: ${t("reported physical damage multiplied by unit costs (planning ranges, scaled by GDP per capita).")} <b>B</b>: ${t("loss per affected person in the")} ${esc(an.name)} (US$${fmtN(Math.round(an.loss_usd[0] / an.people))}–${fmtN(Math.round(an.loss_usd[1] / an.people))} ${t("per person at 2017 prices), scaled by GDP per capita. Method A captures only what has been counted; method B carries in everything a full event damaged. Read the gap as uncertainty, not error.")}</p>
    <div class="${events.length > 1 ? "grid2" : ""}">${events.map(e => rapidBox(e, maxv)).join("")}</div>
    <details class="small" style="margin-top:10px"><summary>${t("Unit-cost assumptions (US$, before scaling)")}</summary><table class="t" style="max-width:640px">
    <tr><td>${t("Home destroyed (replacement)")}</td><td class="n">${fmtN(uc.home_destroyed[0])}–${fmtN(uc.home_destroyed[1])}</td></tr><tr><td>${t("Home damaged (repair)")}</td><td class="n">${fmtN(uc.home_affected_repair[0])}–${fmtN(uc.home_affected_repair[1])}</td></tr>
    <tr><td>${t("Bridge")}</td><td class="n">${fmtN(uc.bridge[0])}–${fmtN(uc.bridge[1])}</td></tr><tr><td>${t("Road, per km")}</td><td class="n">${fmtN(uc.road_km[0])}–${fmtN(uc.road_km[1])}</td></tr>
    <tr><td>${t("Crops lost, per ha")}</td><td class="n">${fmtN(uc.crop_ha_lost[0])}–${fmtN(uc.crop_ha_lost[1])}</td></tr><tr><td>${t("Emergency response, per displaced person")}</td><td class="n">${fmtN(uc.displaced_person_response[0])}–${fmtN(uc.displaced_person_response[1])}</td></tr></table>
    <p>${t("Scaling")}: ${esc(uc._scaling)}. ${t("Analogue")}: ${src(an.loss_source, an.loss_url)}; ${t("affected population")} ${src(an.people_source, an.people_url)}. ${t("These are planning assumptions until national unit costs or a PDNA are available.")}</p></details>`
    : `<p class="small muted">${t("No active-flood estimate for this country. Estimates are made where an event has official counts of affected people and damage.")}</p>`}

  <h3 style="margin-top:26px">2 · ${t("Money reported so far")}</h3>
  ${reported.length ? `<table class="t"><tr>${iso ? "" : `<th>${t("Country")}</th>`}<th>${t("Item")}</th><th>${t("Type")}</th><th class="n">${t("Amount")}</th><th>${t("Source")}</th></tr>
  ${reported.map(m => `<tr>${iso ? "" : `<td>${linkIso(m.iso3)}</td>`}<td>${esc(m.item)}</td><td>${esc(t(m.kind))}</td><td class="n">${m.usd != null ? (m.approx ? "~" : "") + money(m.usd) : m.ars ? "ARS " + fmtN(m.ars) : "–"}</td><td>${src(m.source, m.url)}</td></tr>`).join("")}</table>
  <p class="small faint">${t("Types: loss = reported damage or lost output; projection = official or industry projection; response = money committed to the response; indicator = trade or output data.")}</p>` : `<p class="small muted">${t("Nothing with a figure reported yet.")}</p>`}

  <h3 style="margin-top:26px">3 · ${t("Expected damage and loss (pre-impact risk model)")}</h3>
  ${riskBlock(iso ? ce : ex.regional, iso ? null : ex, expRows, iso)}
  ${assessBlock(iso, true)}`;
  bindIsoLinks($("#losses"));
}

// ------------------------------------------------------------------ Finance tab
function renderFinance() {
  const cs = S.site.countries, iso = S.iso, rc = v => `<td><span class="rd ${esc(v)}">${esc(trd(v))}</span></td>`;
  if (iso) {
    const c = C(iso), f = c.financing || {}, r = c.readiness, proj = (c.wb_projects || []).slice().sort((a, b) => (b.catddo - a.catddo) || (b.drm - a.drm) || ((b.sp || 0) - (a.sp || 0)) || b.approved.localeCompare(a.approved));
    const decl = (c.declarations || []).slice().sort((a, b) => b.date.localeCompare(a.date)), fev = (c.fin_events || []).slice().sort((a, b) => b.date.localeCompare(a.date));
    const inst = [["World Bank Cat DDO (US$m)", f.wb_catddo], ["World Bank RRO", f.wb_rro], ["IDB contingent credit (US$m)", f.idb_ccf], ["CAF contingent", f.caf], ["CCRIF SP", f.ccrif], ["Other", f.other]];
    $("#finance").innerHTML = scopeHead(t("Response and financing"), esc(S.site.financing_note)) + `
    <div class="grid2" style="margin-top:12px"><div class="box"><h3>${t("Emergency declarations")}</h3>${decl.length ? decl.map(d => `<div class="item"><b>${date(d.date)}</b> · ${esc(d.title)}<div class="meta">${src(d.source, d.url)}</div></div>`).join("") : `<p class="small faint">${t("None recorded.")}</p>`}
      <h3 style="margin-top:14px">${t("Latest moves")}</h3>${fev.length ? fev.map(e => `<div class="item"><b>${date(e.date)}</b> · <span class="faint">${esc(t(e.kind))}</span><br>${esc(e.text)} ${ext(e.url)}</div>`).join("") : `<p class="small faint">${t("None recorded.")}</p>`}</div>
    <div class="box"><h3>${t("Pre-arranged instruments")}</h3><table class="t inst">${inst.map(([l, v]) => `<tr><td>${t(l)}</td><td class="${has(v) ? "" : "faint"}">${esc(v || "—")}</td></tr>`).join("")}</table>
      <p class="small faint">${t("Committed or approved amounts, not confirmed undrawn balances.")}</p>
      ${r ? `<h3 style="margin-top:14px">${t("Readiness of national delivery systems")}</h3><table class="t"><tr><th>${t("System")}</th><th>${t("Readiness")}</th><th>${t("MDB-financed")}</th></tr>${[["Disaster risk management", "drm"], ["Social protection", "sp"], ["Agriculture", "agri"], ["Water", "water"], ["Energy", "energy"]].map(([l, k]) => `<tr><td>${t(l)}</td>${rc(r[k])}<td>${esc(trd(r[k + "_mdb"]))}</td></tr>`).join("")}</table>${has(r.other) ? `<div class="small">${esc(trd(r.other))}</div>` : ""}<div class="small faint">${t("Assessment, Sept 2026. Confidence")}: ${esc(trd(r.confidence))}.</div>` : ""}</div></div>
    ${respOptions(c, true)}${policyBlock(c.policy, true)}
    <h3 style="margin-top:22px">${t("Active World Bank projects")} (${proj.length})</h3>
    <p class="small muted">${t("From the World Bank Projects API, refreshed daily. Many investment projects carry a Contingent Emergency Response Component (CERC), which the API does not flag; check project documents.")}</p>
    ${proj.length ? `<div style="overflow:auto"><table class="t"><tr><th>${t("Project")}</th><th class="n">${t("Commitment")}</th><th>${t("Approved")}</th><th>${t("Closes")}</th></tr>
    ${proj.map(p => `<tr><td><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a> ${projTags(p)}<div class="faint">${esc(p.id)}${p.sectors?.length ? " · " + esc(p.sectors.map(x => S.lang === "es" ? SECT_ES[x] || x : x).join(", ")) : ""}</div></td><td class="n">${money(p.usd)}</td><td>${date(p.approved)}</td><td>${date(p.closing)}</td></tr>`).join("")}</table></div>` : `<p class="small faint">${t("None found.")}</p>`}`;
    return bindIsoLinks($("#finance"));
  }
  const polR = policyBlock(S.site.policy_region, true);
  const rows = mainList().filter(c => c.financing).sort((a, b) => (ST_RANK[a.status] - ST_RANK[b.status]) || cname(a.iso3).localeCompare(cname(b.iso3)));
  const evs = []; Object.values(cs).forEach(c => (c.fin_events || []).forEach(e => evs.push(e))); evs.sort((a, b) => b.date.localeCompare(a.date));
  const proj = []; Object.values(cs).forEach(c => (c.wb_projects || []).forEach(p => proj.push({ ...p, iso3: c.iso3 })));
  const drm = proj.filter(p => p.drm || p.catddo || p.relevant === undefined).sort((a, b) => (b.catddo - a.catddo) || b.approved.localeCompare(a.approved));
  const rdRows = mainList().filter(c => c.readiness).sort((a, b) => (ST_RANK[a.status] - ST_RANK[b.status]) || cname(a.iso3).localeCompare(cname(b.iso3)));
  const cell = v => `<td class="${has(v) ? "" : "faint"}">${esc(v || "—")}</td>`;
  $("#finance").innerHTML = scopeHead(t("Response and financing"), esc(S.site.financing_note)) + `${polR}
  <h3 style="margin-top:18px">${t("Latest moves")}</h3>${evs.map(e => `<div class="item"><b>${date(e.date)}</b> · ${linkIso(e.iso3)} · <span class="faint">${esc(t(e.kind))}</span><br>${esc(e.text)} ${ext(e.url)}</div>`).join("")}
  <h3 style="margin-top:22px">${t("Pre-arranged instruments by country")}</h3>
  <div style="overflow:auto"><table class="t"><tr><th>${t("Country")}</th><th>${t("World Bank Cat DDO (US$m)")}</th><th>${t("WB RRO")}</th><th>${t("IDB contingent credit (US$m)")}</th><th>${t("CAF contingent")}</th><th>CCRIF SP</th><th>${t("Other")}</th></tr>
  ${rows.map(c => { const f = c.financing; return `<tr><td><span class="dot" style="background:${ST[c.status]}"></span>${linkIso(c.iso3)}</td>${cell(f.wb_catddo)}${cell(f.wb_rro)}${cell(f.idb_ccf)}${cell(f.caf)}${cell(f.ccrif)}${cell(f.other)}</tr>`; }).join("")}</table></div>
  <p class="small faint">${t("Countries ordered by status: emergency first. CCRIF SP has no drought product (perils: tropical cyclone, excess rainfall, earthquake). Cat DDOs are capped at the lesser of 0.5% of GDP or US$1bn, and several are triggered by an emergency declaration, which in a slow-onset drought often comes late.")}</p>
  <h3 style="margin-top:22px">${t("Readiness of national delivery systems (Sept 2026)")}</h3>
  <div style="overflow:auto"><table class="t"><tr><th>${t("Country")}</th><th>${t("Disaster risk mgmt")}</th><th>${t("Social protection")}</th><th>${t("Agriculture")}</th><th>${t("Water")}</th><th>${t("Energy")}</th><th>${t("Other mechanism")}</th></tr>
  ${rdRows.map(c => { const r = c.readiness; return `<tr><td><span class="dot" style="background:${ST[c.status]}"></span>${linkIso(c.iso3)}</td>${rc(r.drm)}${rc(r.sp)}${rc(r.agri)}${rc(r.water)}${rc(r.energy)}<td class="small">${esc(trd(r.other))}</td></tr>`; }).join("")}</table></div>
  <h3 style="margin-top:22px">${t("Active World Bank projects with disaster, resilience or emergency focus")} (${drm.length})</h3>
  <p class="small muted">${t("From the World Bank Projects API, refreshed daily. Many investment projects carry a Contingent Emergency Response Component (CERC), which the API does not flag; check project documents.")} ${t("All relevant active projects")}: ${fmtN(proj.length)}; ${t("pick a country to see them")}.</p>
  <div style="overflow:auto;max-height:520px"><table class="t"><tr><th>${t("Country")}</th><th>${t("Project")}</th><th class="n">${t("Commitment")}</th><th>${t("Approved")}</th><th>${t("Closes")}</th></tr>
  ${drm.map(p => `<tr><td>${linkIso(p.iso3)}</td><td><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a> ${p.catddo ? '<span class="badge emergency">Cat DDO</span>' : ""}<div class="faint">${esc(p.id)}</div></td><td class="n">${money(p.usd)}</td><td>${date(p.approved)}</td><td>${date(p.closing)}</td></tr>`).join("")}</table></div>`;
  bindIsoLinks($("#finance"));
}

// ------------------------------------------------------------------ News tab
function renderNews() {
  const f = S.newsFilter || {}, iso = S.iso;
  const hz = Object.keys(HZ).filter(h => S.news.some(n => n.hazards.includes(h)));
  $("#news").innerHTML = scopeHead(t("News & photos"), t("Collected automatically every few hours from Google News in Spanish, Portuguese, English and French, filtered for El Niño and hazard terms, and geolocated from place names in the headline. Items are not verified; verified impacts are on the country pages.")) + `
   <div class="filters"><select id="f-hz"><option value="">${t("All hazards")}</option>${hz.map(h => `<option value="${h}" ${f.hz === h ? "selected" : ""}>${esc(S.lang === "es" ? HZ_ES[h] : h)}</option>`).join("")}</select>
     <label><input type="checkbox" id="f-ph" ${f.ph ? "checked" : ""}> ${t("With photos only")}</label>
     <label><input type="checkbox" id="f-en" ${f.en ? "checked" : ""}> ${t("Mentions El Niño only")}</label>
     <input id="f-q" placeholder="${t("Search headlines")}" value="${esc(f.q || "")}"><span id="f-n" class="faint"></span></div><div class="newsgrid" id="ng"></div>`;
  const draw = () => {
    const F = S.newsFilter = { hz: $("#f-hz").value, en: $("#f-en").checked, ph: $("#f-ph").checked, q: $("#f-q").value.trim().toLowerCase() };
    const list = S.news.filter(n => (!iso || n.countries.includes(iso)) && (!F.hz || n.hazards.includes(F.hz)) && (!F.en || n.elnino) && (!F.ph || n.image) && (!F.q || n.title.toLowerCase().includes(F.q)))
      .sort((a, b) => b.date.localeCompare(a.date));
    $("#f-n").textContent = `${fmtN(list.length)} ${t("items")}`;
    $("#ng").innerHTML = list.slice(0, 240).map(n => `<div class="nc">${n.image ? `<a class="im" href="${esc(n.link)}" target="_blank" rel="noopener" style="background-image:url('${esc(n.image).replace(/'/g, "%27")}')"></a>` : ""}
      <div class="bd">${n.hazards.slice(0, 3).map(hzTag).join("")}<br><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a>
      <div class="meta">${iso ? "" : esc(n.countries.map(cname).join(", ")) + " · "}${esc(n.source)} · ${date(n.date)}${n.place ? " · " + esc(n.place) : ""}${n.elnino ? " · El Niño" : ""}</div></div></div>`).join("") + (list.length > 240 ? `<div class="faint">${t("Showing 240 of")} ${fmtN(list.length)}.</div>` : "");
  };
  ["#f-hz", "#f-en", "#f-ph"].forEach(s => $(s).onchange = draw); $("#f-q").oninput = draw; draw();
  bindIsoLinks($("#news"));
}

// ------------------------------------------------------------------ About tab
function renderAbout() {
  const g = S.site.grids.layers, es = S.lang === "es", b = (en, sp) => es ? sp : en;
  const row = (en, sp, when, whenEs, srcHtml) => `<tr><td>${b(en, sp)}</td><td>${b(when, whenEs)}</td><td>${srcHtml}</td></tr>`;
  $("#about").innerHTML = `<h2>${t("Methods and sources")}</h2>
  <div class="note"><b>${t("Preliminary and unofficial.")}</b> ${b("A living situational-awareness page compiled from public sources: NOAA, NASA, GDACS, the World Bank, national agencies and the media. It is not a formal damage or risk assessment and is not a product of any government, the World Bank, the IDB or any other institution. Figures change daily; always check the linked source before using a number.",
    "Una página viva de conciencia situacional compilada a partir de fuentes públicas: NOAA, NASA, GDACS, el Banco Mundial, agencias nacionales y medios de comunicación. No es una evaluación formal de daños ni de riesgo y no es un producto de ningún gobierno, del Banco Mundial, del BID ni de ninguna otra institución. Las cifras cambian a diario; verifique siempre la fuente enlazada antes de usar un número.")}</div>
  <div class="box" style="margin:14px 0"><h3>${b("How to use this page", "Cómo usar esta página")}</h3><p class="small">${b(
    "Start from the <b>regional overview</b>: the country situation table ranks countries by status and reported deaths. <b>Pick a country</b> on the map, in the table or in the selector at the top: the map zooms in and shows that country's verified impacts (!), news photos and loss estimates, and the side panel summarises impacts, losses, response and outlook. The country stays selected when you switch to <b>Losses</b>, <b>Response &amp; financing</b> or <b>News &amp; photos</b>; choose “Whole region” to go back. The buttons above the map switch between impacts, live flood water, sea temperature and the seasonal outlooks. Every view has its own link (for example <code>#ECU/losses</code>) that can be shared.",
    "Empiece por la <b>vista regional</b>: la tabla de situación ordena los países por estado y muertes reportadas. <b>Elija un país</b> en el mapa, en la tabla o en el selector de arriba: el mapa se acerca y muestra los impactos verificados de ese país (!), fotos de noticias y estimaciones de pérdidas, y el panel lateral resume impactos, pérdidas, respuesta y perspectiva. El país sigue seleccionado al pasar a <b>Pérdidas</b>, <b>Respuesta y financiamiento</b> o <b>Noticias y fotos</b>; elija “Toda la región” para volver. Los botones sobre el mapa alternan entre impactos, agua de inundación en vivo, temperatura del mar y las perspectivas estacionales. Cada vista tiene su propio enlace (por ejemplo <code>#ECU/losses</code>) que se puede compartir.")}</p></div>
  <div class="grid2"><div class="box"><h3>${b("What updates automatically", "Qué se actualiza automáticamente")}</h3><table class="t">
   ${row("Weekly Niño indices, ONI and RONI, CPC ENSO discussion", "Índices Niño semanales, ONI y RONI, discusión ENSO del CPC", "every 3 h", "cada 3 h", `<a href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml" target="_blank">NOAA CPC</a>`)}
   ${row("Disaster alerts (flood, drought, cyclone, wildfire)", "Alertas de desastre (inundación, sequía, ciclón, incendio)", "every 3 h", "cada 3 h", `<a href="https://www.gdacs.org" target="_blank">GDACS</a>`)}
   ${row("News, publisher links and lead images; geolocation with GeoNames", "Noticias, enlaces a los medios e imágenes principales; geolocalización con GeoNames", "every 3 h", "cada 3 h", `Google News RSS; <a href="https://www.geonames.org" target="_blank">GeoNames</a>`)}
   ${row("Sea-surface temperature anomaly, 7-day mean", "Anomalía de la temperatura superficial del mar, media de 7 días", "daily", "diario", src(g.sst?.source, g.sst?.url))}
   ${row("Seasonal rainfall and temperature outlooks (3 seasons)", "Perspectivas estacionales de lluvia y temperatura (3 trimestres)", "daily (new run monthly)", "diario (nueva corrida mensual)", src(g.rain?.source, g.rain?.url))}
   ${row("Rainfall over the last 30 and 90 days, % of the 1991–2020 normal", "Lluvia de los últimos 30 y 90 días, % de la normal 1991–2020", "daily", "diario", `<a href="https://psl.noaa.gov/data/gridded/data.cpc.globalprecip.html" target="_blank">NOAA CPC Unified</a>`)}
   ${row("Observed flood extent (country flood maps)", "Extensión observada de la inundación (mapas de inundación por país)", "daily", "diario", `<a href="https://global-flood.emergency.copernicus.eu" target="_blank">Copernicus GloFAS / GFM</a>`)}
   ${row("Active World Bank projects", "Proyectos activos del Banco Mundial", "daily", "diario", `<a href="https://search.worldbank.org/api/v3/projects" target="_blank">World Bank Projects API</a>`)}
   ${row("Flood water (VIIRS 3-day), rain rate (IMERG), soil moisture (SMAP)", "Agua de inundación (VIIRS 3 días), intensidad de lluvia (IMERG), humedad del suelo (SMAP)", "live in your browser", "en vivo en su navegador", `<a href="https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api" target="_blank">NASA GIBS</a>`)}
   ${row("Coral bleaching alert area", "Área de alerta de blanqueamiento de corales", "live in your browser", "en vivo en su navegador", `<a href="https://coralreefwatch.noaa.gov" target="_blank">NOAA Coral Reef Watch</a>`)}</table></div>
  <div class="box"><h3>${b("What is curated by hand", "Qué se cura manualmente")}</h3><p class="small">${b(
    "Country status, declarations, verified impacts and money reported (each with its source), regional highlights, the inputs to the rapid loss estimates, and the financing tables. Country status: <b>emergency</b> = a formal emergency or disaster declaration linked to El Niño is in force (national, or state-level in Brazil); <b>impacts</b> = impacts reported without a national declaration; <b>watch</b> = outlook only. Headline figures on country pages (deaths, people affected, displaced, homes) are the largest official figure among the verified impacts, with its source.",
    "El estado de cada país, las declaratorias, los impactos verificados y los montos reportados (cada uno con su fuente), los puntos destacados regionales, los insumos de las estimaciones rápidas de pérdidas y las tablas de financiamiento. Estado del país: <b>emergencia</b> = rige una declaratoria formal de emergencia o desastre vinculada a El Niño (nacional, o estatal en Brasil); <b>impactos</b> = impactos reportados sin declaratoria nacional; <b>vigilancia</b> = solo perspectiva. Las cifras principales de las páginas de país (muertes, personas afectadas, desplazados, viviendas) son la mayor cifra oficial entre los impactos verificados, con su fuente.")}</p>
   <p class="small">${b("Text is written in English and translated into Spanish for this page; news headlines and the titles of cited documents stay in their original language.", "Los textos se redactan en inglés y se traducen al español para esta página; los titulares de noticias y los títulos de los documentos citados se mantienen en su idioma original.")}</p>
   <h3>${t("Pre-impact risk model")}</h3><p class="small">${esc(S.site.expected._note)} ${t("Source")}: ${esc(S.site.expected.source)}.</p>
   <h3>${t("Rapid loss estimates")}</h3><p class="small">${esc(S.site.rapid.method._note)}</p></div></div>
  <div class="box" style="margin-top:16px"><h3>${b("Boundaries", "Límites")}</h3><p class="small">${b(
    "World Bank Official Boundaries (admin 0, 10 m). The boundaries, colours, denominations and any other information shown on these maps do not imply any judgement on the legal status of any territory, or any endorsement or acceptance of such boundaries. Falkland Islands (UK)/Islas Malvinas shown in grey.",
    "Límites oficiales del Banco Mundial (nivel 0, 10 m). Los límites, colores, denominaciones y cualquier otra información que se muestran en estos mapas no implican juicio alguno sobre la situación jurídica de ningún territorio, ni el respaldo o la aceptación de dichos límites. Islas Malvinas/Falkland Islands (RU) en gris.")}</p>
   <h3>${b("Images", "Imágenes")}</h3><p class="small">${b("Photos are the lead images of news articles, shown with a link to the publisher; rights remain with the publishers. Generic or mismatched images are removed when reviewed.", "Las fotos son las imágenes principales de artículos de prensa y se muestran con un enlace al medio; los derechos son de los medios. Las imágenes genéricas o que no corresponden se retiran al revisarlas.")}</p>
   <h3>${b("Data files", "Archivos de datos")}</h3><p class="small">${b("Everything on this page is in the public repository as JSON:", "Todo lo que aparece en esta página está en el repositorio público en formato JSON:")} <code>data/site.json</code>, <code>data/news.json</code>, <code>data/events.json</code>, <code>data/enso.json</code>, <code>data/grids/</code>.</p></div>`;
}

// ------------------------------------------------------------------ country hazard focus: flood situation map + operational panel
const defaultMode = iso => {
  if (!iso) return "impacts";
  const c = C(iso), f = (c.focus || [])[0];
  if (f === "flood" && c.floods) return "fsit";
  if (f === "flood") return "flood";
  if (f === "drought") return c.drought ? "dsit" : "rain";
  return "impacts";
};
S.F = {};
async function loadFloods(iso) {
  if (!S.F[iso]) S.F[iso] = await getJSON(`data/floods/${iso}.json?v=${encodeURIComponent(C(iso).floods || "")}`);
  return S.F[iso];
}
const gaugeState = g => {
  if (g.level == null || g.max == null) return ["#7b8794", "no record"];
  if (g.level >= g.max - 0.005) return ["#7a0019", "at or above record"];
  const r = g.level / g.max;
  return r >= .95 ? ["#c0222f", "within 5% of record"] : r >= .85 ? ["#e8892c", "high"] : ["#2f6f9f", "normal to elevated"];
};
const spark = (ser, w = 120, h = 28, rec) => {
  const v = (ser || []).filter(r => r.v != null).slice(-30); if (v.length < 2) return "";
  const vals = v.map(r => r.v).concat(rec != null ? [rec] : []), lo = Math.min(...vals), hi = Math.max(...vals), sx = i => (i / (v.length - 1)) * (w - 2) + 1, sy = x => h - 2 - ((x - lo) / ((hi - lo) || 1)) * (h - 4);
  const pts = v.map((r, i) => `${sx(i).toFixed(1)},${sy(r.v).toFixed(1)}`).join(" ");
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${rec != null ? `<line x1="0" x2="${w}" y1="${sy(rec)}" y2="${sy(rec)}" stroke="#c0222f" stroke-dasharray="3 2" stroke-width="1"/>` : ""}<polyline points="${pts}" fill="none" stroke="#0f2a43" stroke-width="1.6"/></svg>`;
};
function setSituation(iso) {
  if (S.L.sit) { S.map.removeLayer(S.L.sit); S.L.sit = null; }
  if (!iso || !C(iso).floods) return;
  loadFloods(iso).then(F => {
    if (S.mode !== "fsit" || S.iso !== iso) return;
    const g = S.L.sit = L.layerGroup(), v = encodeURIComponent(F.updated);
    if (!S.map.getPane("sitpop")) { S.map.createPane("sitpop").style.zIndex = 335; S.map.createPane("sitflood").style.zIndex = 345; S.map.createPane("sitpts").style.zIndex = 610; }
    if (F.pop && S.pts.popd !== false) L.imageOverlay(`data/floods/${F.pop.file}?v=${v}`, F.pop.bounds, { pane: "sitpop", opacity: .75, interactive: false }).addTo(g);
    if (S.pts.fcst) L.tileLayer.wms("https://ows.globalfloods.eu/glofas-ows/ows.py", { layers: "sumAL42EGE", format: "image/png", transparent: true, version: "1.3.0", pane: "sitflood", opacity: .9, attribution: "GloFAS (Copernicus EMS)" }).addTo(g);
    if (F.observed) {
      const lo = L.imageOverlay(`data/floods/${F.observed.file_lo || F.observed.file}?v=${v}`, F.observed.bounds, { pane: "sitflood", opacity: .95, interactive: false });
      const hi = L.imageOverlay(`data/floods/${F.observed.file}?v=${v}`, F.observed.bounds, { pane: "sitflood", opacity: .95, interactive: false });
      const swap = () => { if (!S.L.sit) return; const z = S.map.getZoom() >= 8.5; (z ? hi : lo).addTo(g); g.removeLayer(z ? lo : hi); };
      S.sitSwap && S.map.off("zoomend", S.sitSwap); S.sitSwap = swap; S.map.on("zoomend", swap); setTimeout(swap, 0);
    }
    (F.localities?.items || []).filter(l => l.pop >= 500).slice(0, 80).forEach(l => L.circleMarker([l.lat, l.lon], { pane: "sitpts", radius: 3 + Math.min(6, Math.log10(l.pop + 1) * 1.3), color: "#5b1a6e", weight: 1.4, fillColor: "#fff", fillOpacity: .9 })
      .bindTooltip(`<b>${esc(l.name)}</b>${l.admin1 ? ", " + esc(l.admin1) : ""}<br>${l.pop ? t("population") + " ~" + fmtN(l.pop) + "<br>" : ""}${t("flood water within")} ${fmtN(F.localities.radius_m)} m · ${l.days_ago === 0 ? t("seen today") : t("seen") + " " + l.days_ago + " " + t("days ago")}`).addTo(g));
    (F.gauges?.stations || []).filter(s => s.lat != null).forEach(s => {
      const [col, lab] = gaugeState(s);
      L.marker([s.lat, s.lon], { pane: "sitpts", zIndexOffset: 900, icon: L.divIcon({ className: "", html: `<div class="gauge" style="background:${col}">${s.level != null ? s.level.toFixed(1) : "?"}</div>`, iconSize: [34, 18], iconAnchor: [17, 9] }) })
        .bindPopup(`<div class="pk">${t("River gauge")} · ${esc(s.river)}</div><b>${esc(s.name)}</b><br><b>${s.level} m</b> ${t("on")} ${date(s.date)} (${s.change_cm > 0 ? "+" : ""}${s.change_cm} cm ${t("in a day")})<br>${t("Record")}: ${s.max} m (${date(s.max_date)})<br><span style="color:${col}">${esc(t(lab))}</span><br>${spark(s.series, 200, 40, s.max)}<br><span class="faint">${src("DMH Paraguay", s.url)}</span>`).addTo(g);
    });
    g.addTo(S.map); updateLegend();
  }).catch(console.error);
}
function sitLegend() {
  const F = S.iso && S.F[S.iso]; if (!F) return `<div class="t">${t("Flood situation")}</div><div class="src">${t("loading…")}</div>`;
  const o = F.observed;
  return `<div class="t">${t("Flood situation")}</div>
    ${o ? `<div class="row"><span class="sw" style="background:#c8001e"></span>${t("flood water, last 3 days")} <span class="sw" style="background:#e83e5a"></span>4–7 <span class="sw" style="background:#f68096"></span>8–${o.days} ${t("days")}</div>` : ""}
    ${F.pop ? `<div class="row">${t("People per km²")} <span class="bar" style="width:90px">${F.pop.colors.map(c => `<span style="background:${c}"></span>`).join("")}</span> 25 → 5,000+</div>` : ""}
    <div class="row"><span class="gauge sm" style="background:#7a0019">9.1</span>${t("river gauge, m (red = at record)")}</div>
    <div class="row"><span class="locdot"></span>${t("locality next to flood water")}</div>
    ${S.pts.fcst ? `<div class="row"><span class="sw" style="background:#c900ff"></span>&gt;20y <span class="sw" style="background:#e51a1a"></span>5–20y <span class="sw" style="background:#ffa500"></span>2–5y ${t("forecast flow, days 4–10")}</div>` : ""}
    <label class="row small"><input type="checkbox" id="sit-fcst" ${S.pts.fcst ? "checked" : ""}> ${t("River flow forecast (GloFAS, days 4–10)")}</label>
    <label class="row small"><input type="checkbox" id="sit-pop" ${S.pts.popd !== false ? "checked" : ""}> ${t("Where people live (WorldPop)")}</label>
    <div class="src">${t("Observed flood")}: Copernicus GFM (Sentinel-1 radar), ${o ? date(o.passes.at(-1)?.date) + "–" + date(o.passes[0]?.date) : ""}. ${t("Radar sees through cloud but not under dense forest or in built-up areas.")}</div>`;
}
document.addEventListener("change", e => {
  if (e.target.id === "sit-fcst") { S.pts.fcst = e.target.checked; setSituation(S.iso); }
  if (e.target.id === "sit-pop") { S.pts.popd = e.target.checked; setSituation(S.iso); }
});
function opsBlock(F, c) {
  const o = F.observed, x = F.exposure, L_ = F.localities, G = (F.gauges?.stations || []).filter(s => s.level != null && s.date >= new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10));
  const main = G.filter(s => /Paraguay/i.test(s.river)).concat(G.filter(s => !/Paraguay/i.test(s.river))).sort((a, b) => (b.level / (b.max || 99)) - (a.level / (a.max || 99))).slice(0, 10);
  const nRec = G.filter(s => s.max != null && s.level >= s.max - .005).length;
  const top = (L_?.items || []).filter(l => l.pop > 0).slice(0, 10);
  return `<div class="sec">${t("Flood situation")} <span class="hint">${t("updated")} ${date(F.updated.slice(0, 10))}</span></div>
  <div class="lossgrid ops">
    ${o ? `<div class="lbox"><span>${t("Flood water mapped")}</span><b>${fmtN(o.area_km2)} km²</b><i>${t("last")} ${o.days} ${t("days")}, Sentinel-1 · ${o.passes.length} ${t("passes")}</i></div>` : ""}
    ${x ? `<div class="lbox"><span>${t("People living in the flooded area")}</span><b>${compact(x.lo)} – ${compact(x.hi)}</b><i>${t("WorldPop 2020; low = flooded share of each 1 km cell")}</i></div>` : ""}
    ${L_ ? `<div class="lbox"><span>${t("Localities next to flood water")}</span><b>${fmtN(L_.n)}</b><i>${t("GeoNames places within")} ${fmtN(L_.radius_m)} m</i></div>` : ""}
    ${G.length ? `<div class="lbox"><span>${t("River gauges at record")}</span><b class="${nRec ? "neg" : ""}">${nRec} / ${G.length}</b><i>DMH, ${date(G.map(s => s.date).sort().at(-1))}</i></div>` : ""}
  </div>
  ${c.flood_outlook ? `<div class="item opt small"><b>${t("Forecast")}:</b> ${esc(c.flood_outlook.text)} <span class="faint">${date(c.flood_outlook.date)} · ${src(c.flood_outlook.source, c.flood_outlook.url)}</span></div>` : ""}
  ${main.length ? `<table class="t gauges"><tr><th>${t("Gauge")}</th><th class="n">${t("Level")}</th><th class="n">${t("24 h")}</th><th class="n">${t("Record")}</th><th>${t("Trend")}</th></tr>${main.map(s => { const [col] = gaugeState(s); return `<tr><td>${s.lat != null ? `<a href="#" class="zoom" data-lat="${s.lat}" data-lon="${s.lon}">${esc(s.name)}</a>` : esc(s.name)}<div class="faint">${esc(s.river)}</div></td><td class="n"><b style="color:${col}">${s.level.toFixed(2)}</b></td><td class="n">${s.change_cm > 0 ? "+" : ""}${s.change_cm}</td><td class="n">${s.max ?? "–"}<div class="faint">${s.max_date ? s.max_date.slice(0, 4) : ""}</div></td><td>${spark(s.series, 90, 22, s.max)}</td></tr>`; }).join("")}</table>
  <div class="small faint">${t("Metres at the gauge (not depth). Where the record date is this month, the river has set a new record.")} ${src(F.gauges.source, F.gauges.url)}</div>` : ""}
  ${top.length ? `<div class="small" style="margin-top:8px"><b>${t("Largest localities next to flood water")}:</b> ${top.map(l => `<a href="#" class="zoom" data-lat="${l.lat}" data-lon="${l.lon}">${esc(l.name)}</a> <span class="faint">(${compact(l.pop)})</span>`).join(", ")}</div>` : ""}
  <div class="small faint" style="margin-top:6px">${t("Mapped from satellite radar by Copernicus GFM; people from WorldPop; places from GeoNames. A first indication for targeting, not a damage assessment.")} ${o ? src("Copernicus GFM", o.url) : ""}</div>
  ${S.mode !== "fsit" ? `<p class="small"><a href="#" class="setmode" data-mode="fsit">${t("Show the flood situation map")} →</a></p>` : ""}`;
}
function droughtBlock(c) {
  const d = c.drought, dm = S.site.drought_meta || {}, w = d?.["90"], w3 = d?.["30"], g = c.grid || {};
  const ind = c.indicators || [];
  if (!d && !ind.length) return "";
  const pc = v => v == null ? "–" : v > 300 ? ">300%" : v + "%", col = v => v == null ? "" : v < 50 ? "neg" : v < 75 ? "warnc" : v > 150 ? "wetc" : "";
  const bar = v => v == null ? "" : `<span class="pbar"><i style="width:${Math.min(v, 200) / 2}%;background:${v < 50 ? "#c4501b" : v < 75 ? "#f09a4e" : v > 150 ? "#4fa6c2" : "#b9b9b9"}"></i><s></s></span>`;
  const dry = (c.focus || []).includes("drought");
  return `<div class="sec">${t(dry ? "Drought situation" : "Rainfall and key indicators")} ${dm.last_day ? `<span class="hint">${t("rain to")} ${date(dm.last_day)}</span>` : ""}</div>
  ${d ? `<div class="lossgrid ops">
    ${w ? `<div class="lbox"><span>${t("Rain in the last 90 days")}</span><b class="${col(w.mean_pct)}">${pc(w.mean_pct)}</b><i>${t("of normal, country average")}</i></div>` : ""}
    ${w ? `<div class="lbox"><span>${t("Land with under 75% of normal rain")}</span><b class="${w.below75 > .3 ? "neg" : ""}">${Math.round(w.below75 * 100)}%</b><i>${t("90 days")}; ${Math.round(w.below50 * 100)}% ${t("under half")}</i></div>` : ""}
    ${w3 ? `<div class="lbox"><span>${t("Last 30 days")}</span><b class="${col(w3.mean_pct)}">${pc(w3.mean_pct)}</b><i>${Math.round(w3.below50 * 100)}% ${t("of land under half of normal")}</i></div>` : ""}
    ${g.rain_dry != null ? `<div class="lbox"><span>${t("Outlook: drier than normal")}</span><b>${Math.round(g.rain_dry * 100)}%</b><i>${t("of land, next 3 months (NMME)")}</i></div>` : ""}
  </div>` : ""}
  ${ind.map(i => `<div class="item opt small"><b class="${i.state === "bad" ? "neg" : ""}">${esc(i.label)}: ${esc(i.value)}</b> — ${esc(i.note)} <span class="faint">${date(i.date)} · ${src(i.source, i.url)}</span></div>`).join("")}
  ${d?.cities?.length ? `<table class="t gauges"><tr><th>${t("City")}</th><th class="n">${t("90 days")}</th><th></th><th class="n">${t("30 days")}</th></tr>${d.cities.slice(0, 8).map(x => `<tr><td><a href="#" class="zoom" data-lat="${x.lat}" data-lon="${x.lon}">${esc(x.name)}</a> <span class="faint">${compact(x.pop)}</span></td><td class="n ${col(x.pct90)}">${pc(x.pct90)}</td><td>${bar(x.pct90)}</td><td class="n ${col(x.pct30)}">${pc(x.pct30)}</td></tr>`).join("")}</table>` : ""}
  ${d ? `<div class="small faint">${t("Observed rainfall as % of the 1991–2020 normal for the same days, from NOAA CPC gauge analysis (0.5°, about 50 km). Dry-season cells, where normal rain is very low, are left out.")} ${src("NOAA CPC", dm.url)}</div>` : ""}
  ${d && S.mode !== "dsit" ? `<p class="small"><a href="#" class="setmode" data-mode="dsit">${t("Show the rainfall map")} →</a></p>` : ""}`;
}
function bindOps(root) {
  root.querySelectorAll(".zoom").forEach(a => a.onclick = e => { e.preventDefault(); S.map.flyTo([+a.dataset.lat, +a.dataset.lon], 10, { duration: .6 }); });
  root.querySelectorAll(".setmode").forEach(a => a.onclick = e => { e.preventDefault(); setMode(a.dataset.mode); });
}
const projTags = p => (p.catddo ? '<span class="badge emergency">Cat DDO</span> ' : "") + (p.drm && !p.catddo ? '<span class="badge impacts">DRM</span> ' : "") + (p.sp ? '<span class="badge sp">Social protection</span> ' : "");
const RO_ICON = { contingent: "⚠", cerc: "⚡", project: "▣", sp: "♥", budget: "$" };
function respOptions(c, full) {
  const ro = c.response_options || [], proj = (c.wb_projects || []);
  const sp = proj.filter(p => p.sp), drm = proj.filter(p => p.drm || p.catddo);
  if (!ro.length && !proj.length) return "";
  return `<${full ? "h3" : "div class=\"sec\""} id="p-opt" style="${full ? "margin-top:22px" : ""}">${t("World Bank response options")}</${full ? "h3" : "div"}>
    ${ro.map(o => `<div class="item opt"><b>${RO_ICON[o.kind] || "•"} ${esc(o.title)}</b><br>${esc(o.text)} ${o.url ? ext(o.url) : ""}</div>`).join("")}
    ${!full && proj.length ? `<div class="small">${t("Active portfolio")}: ${proj.length} ${t("projects")} (${money(proj.reduce((a, p) => a + (p.usd || 0), 0))})${drm.length ? `; ${drm.length} DRM/Cat DDO` : ""}${sp.length ? `; ${sp.length} ${t("with social protection")}: ${sp.slice(0, 3).map(p => `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>`).join(", ")}` : ""}. <a href="#" data-go="finance">${t("All projects")} →</a></div>` : ""}`;
}
function policyBlock(p, full) {
  if (!p) return "";
  const li = x => `<li>${esc(x.t)} <span class="faint">— ${x.url ? src(x.s, x.url) : esc(x.s)}</span></li>`;
  return `<${full ? "h3" : "div class=\"sec\""} id="p-pol" style="${full ? "margin-top:22px" : ""}">${t("Policy assessment")}</${full ? "h3" : "div"}>
    ${p.summary ? `<p class="small"><b>${esc(p.summary)}</b></p>` : ""}
    <div class="grid2 pol"><div><div class="polh ok">${t("Opportunities")}</div><ul class="small">${(p.opportunities || []).map(li).join("") || `<li class="faint">${t("None identified.")}</li>`}</ul></div>
    <div><div class="polh gap">${t("Gaps")}</div><ul class="small">${(p.gaps || []).map(li).join("") || `<li class="faint">${t("None identified.")}</li>`}</ul></div></div>
    <div class="small faint">${t("Brief assessment drafted with AI help from the sources shown; not an official view. Check with country teams before operational use.")}</div>`;
}

// ------------------------------------------------------------------ other organizations' impact assessments
function assessBlock(iso, full) {
  const A = (S.site.assessments || []).filter(a => !iso || a.countries.includes(iso) || (a.scope === "region" && !a.countries.length && full)).sort((a, b) => b.date.localeCompare(a.date));
  const cand = full ? (S.site.assess_candidates || []).filter(i => !iso || i.countries.includes(iso)).slice(0, 8) : [];
  if (!A.length && !cand.length) return "";
  const H = full ? "h3" : "div";
  return `<${H} class="${full ? "" : "sec"}" style="${full ? "margin-top:22px" : ""}">${t("Assessments by other organizations")}</${H}>
   ${A.map(a => `<div class="item small"><b>${esc(a.org)}</b> · ${date(a.date)} · <span class="faint">${esc(t(a.kind))}${a.basis === "secondary" ? " · " + t("press report") : ""}</span>${a.figure ? ` · <b>${esc(a.figure)}</b>` : ""}<br>${esc(a.text)} ${ext(a.url)}</div>`).join("")}
   ${cand.length ? `<div class="small" style="margin-top:6px"><b>${t("Found automatically, not yet reviewed")}:</b><ul>${cand.map(i => `<li>${i.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a>` : esc(i.title)} <span class="faint">${esc(i.source)} · ${date(i.date)}</span></li>`).join("")}</ul></div>` : ""}`;
}

// ---------------- El Niño explained (bilingual explainer with maps)
const EXZONES = [
  { k: "wet", c: "#1f6fb2", pts: [[1.6, -80.6], [1.6, -78.6], [-3, -79.4], [-8.5, -78.4], [-8.5, -80.2], [-5, -81.6], [-1, -81.2]], en: "Coastal Ecuador and northern Peru: very heavy rain and river floods (peak Jan–Apr)", es: "Costa de Ecuador y norte de Perú: lluvias muy intensas y crecidas (pico ene–abr)" },
  { k: "wet", c: "#1f6fb2", pts: [[-19, -62], [-19, -54.5], [-24, -50], [-29, -49], [-33.5, -52.5], [-35, -58], [-31.5, -61.5], [-26, -63]], en: "Paraguay, NE Argentina, Uruguay and southern Brazil: wetter, big river floods (Nov–Apr)", es: "Paraguay, NE de Argentina, Uruguay y sur de Brasil: más lluvia y grandes crecidas (nov–abr)" },
  { k: "wet", c: "#1f6fb2", pts: [[-30, -72], [-30, -70], [-38, -70.8], [-38, -73.6]], en: "Central Chile: wetter winter (May–Aug)", es: "Chile central: invierno más lluvioso (may–ago)" },
  { k: "dry", c: "#b5651d", pts: [[15.8, -92.2], [15.6, -86], [14, -83.4], [11, -85.6], [12.3, -87.6], [13.6, -91.6]], en: "Central America Dry Corridor: failed rains, crop losses, food insecurity (May–Oct)", es: "Corredor Seco centroamericano: lluvias que fallan, pérdida de cosechas, inseguridad alimentaria (may–oct)" },
  { k: "dry", c: "#b5651d", pts: [[11.5, -75], [11, -61], [6.5, -55], [1.5, -50], [-5, -55], [-8, -65], [-2, -72], [2, -77.5], [7.5, -77.5]], en: "Colombia, Venezuela, the Guianas and northern Amazon: drought, low rivers and reservoirs, wildfires (Dec–Apr)", es: "Colombia, Venezuela, las Guayanas y norte amazónico: sequía, ríos y embalses bajos, incendios (dic–abr)" },
  { k: "dry", c: "#b5651d", pts: [[-2, -45], [-3.5, -36.5], [-10, -35.8], [-13.5, -41.5], [-8, -46.5]], en: "Northeast Brazil: drier rainy season (Feb–May)", es: "Nordeste de Brasil: temporada de lluvias más seca (feb–may)" },
  { k: "dry", c: "#b5651d", pts: [[-14, -71.5], [-14, -67], [-21.5, -65], [-22.5, -68.5], [-17.5, -71.5]], en: "Andean Altiplano (southern Peru, western Bolivia): drought and frost (Dec–Mar)", es: "Altiplano andino (sur de Perú, occidente de Bolivia): sequía y heladas (dic–mar)" },
  { k: "dry", c: "#b5651d", pts: [[21.5, -85], [22.5, -74], [19.5, -64], [16.5, -61], [17.6, -72], [18.3, -78.5], [19.6, -86]], en: "Caribbean: drier, water shortages; fewer Atlantic hurricanes", es: "Caribe: más seco, escasez de agua; menos huracanes en el Atlántico" },
  { k: "sea", c: "#c0392b", pts: [[-2, -84], [-2, -81], [-15, -76], [-15, -79]], en: "Peru–Ecuador sea: much warmer water, anchovy and fisheries collapse, coral bleaching", es: "Mar de Perú y Ecuador: agua mucho más cálida, colapso de la anchoveta y la pesca, blanqueamiento de corales" },
];
const EX = {
  en: {
    title: "El Niño explained", lead: "What El Niño is, how strong the 2026–27 event is, and why it brings floods to some countries and drought to others.",
    q1: "What is El Niño?",
    p1: "Normally, steady trade winds push warm surface water west across the tropical Pacific towards Asia. Along South America, cold, nutrient-rich water wells up from the deep: that is why Peru has one of the world's richest fisheries and a dry coastal desert. During El Niño the trade winds weaken or reverse, the warm water sloshes back east, and the sea off Peru and Ecuador can warm by several degrees. The rising warm, moist air shifts with it, and so do the main rain belts and jet streams. That reorganisation of the atmosphere is what changes rainfall and temperatures across Latin America and the Caribbean, often for many months.",
    p1b: "El Niño is the warm phase of the El Niño–Southern Oscillation (ENSO); La Niña is the cold phase. Events recur every 2–7 years, usually peak around December (hence the name, “the Child”, after Christmas) and fade by mid-year. Their impacts on the ground often come later: harvests, food prices and water supply can be hit well into the following year.",
    normal: "Normal conditions", nino: "El Niño conditions",
    sNormal: "Trade winds push warm water west; cold water rises off South America; rain falls over Asia and the western Pacific.",
    sNino: "Trade winds weaken; warm water and rain move east to the central and eastern Pacific; the sea off Peru and Ecuador warms.",
    q2: "How strong is this El Niño?",
    p2: "The 2026–27 El Niño is among the strongest on record. Scientists measure strength with the Oceanic Niño Index (ONI): the three-month average sea-temperature anomaly in the central Pacific (Niño 3.4). Above +1.5 °C is a strong event and above +2.0 °C a very strong one. Because the whole ocean is warming, NOAA now also uses a relative index (RONI) that compares the central Pacific with the rest of the tropics; on that measure too, this event is in the same class as 1982–83, 1997–98 and 2015–16, the events that caused the largest losses in the region.",
    p2b: "Unusually, the warming is strongest right off the South American coast (the Niño 1+2 region). That “coastal El Niño” pattern is what drove the catastrophic rains in Peru and Ecuador in 1983, 1998 and 2017.",
    cOni: "Peak ONI (°C) of the strongest El Niño events", cRoni: "Peak relative ONI (RONI, °C)",
    now: "Latest weekly sea-temperature anomalies", wk: "week of",
    mapSst: "Sea-surface temperature anomaly now (°C, 7-day mean)",
    q3: "Why does it hit Latin America and the Caribbean so differently?",
    p3: "El Niño does not affect every place the same way. The shifted rain belts and jet streams create a broadly repeatable pattern, which the map shows in simplified form:",
    b3: ["<b>Flooding along the Pacific coast of Ecuador and northern Peru.</b> The warm sea right offshore evaporates huge amounts of water and turns the normally dry coast into a rain zone.",
      "<b>Floods in south-eastern South America</b> (Paraguay, north-east Argentina, Uruguay, southern Brazil). A stronger subtropical jet stream steers storm systems over the La Plata basin, and the great rivers (Paraguay, Paraná, Uruguay) swell for months.",
      "<b>Drought in the north</b>: Central America's Dry Corridor, Colombia, Venezuela, the Caribbean and the Amazon. Air sinks over these areas instead of rising, so fewer rain clouds form. Hydropower, the Panama Canal, city water supplies and small farmers are most exposed.",
      "<b>Drought and frost on the Andean Altiplano</b> of southern Peru and western Bolivia.",
      "<b>Collapse of fisheries</b> off Peru and Ecuador as the cold upwelling that feeds the anchovy stops.",
      "<b>Heat</b> almost everywhere, which raises water demand, fire risk and the spread of dengue."],
    p3b: "Every El Niño is different, and local conditions matter: this map shows the typical pattern, not a forecast. Some countries face both hazards: Bolivia has floods in the lowlands and drought in the highlands; Brazil has drought in the north and floods in the south.",
    mapZones: "Typical El Niño impacts in the region (simplified)", wet: "Wetter, floods", dry: "Drier, drought", sea: "Marine heatwave",
    q4: "What happens next?",
    p4: "Forecasters expect this El Niño to peak around December–January and weaken from March–April 2027. The impacts will not end with it. The heaviest rain on the coast of Peru and Ecuador usually comes in February–April; river floods in the La Plata basin can last into the autumn; and in Central America the main concern is the next planting season (May–August), when depleted food stocks and another poor harvest could deepen food insecurity. Reservoirs drained during the dry season will take time to refill.",
    mapOut: "Seasonal rainfall outlook", more: "See the current situation for each country on the map, and the losses and response tabs, for what is happening now.",
    srcs: "Sources",
  },
  es: {
    title: "El Niño explicado", lead: "Qué es El Niño, qué tan fuerte es el evento 2026–27 y por qué trae inundaciones a unos países y sequía a otros.",
    q1: "¿Qué es El Niño?",
    p1: "Normalmente, los vientos alisios empujan el agua superficial cálida del Pacífico tropical hacia el oeste, hacia Asia. Frente a Sudamérica, agua fría y rica en nutrientes sube desde el fondo: por eso Perú tiene una de las pesquerías más ricas del mundo y un desierto costero. Durante El Niño los alisios se debilitan o se invierten, el agua cálida regresa hacia el este y el mar frente a Perú y Ecuador puede calentarse varios grados. El aire cálido y húmedo que asciende se desplaza con ella, y con él los principales cinturones de lluvia y las corrientes en chorro. Esa reorganización de la atmósfera es lo que cambia las lluvias y temperaturas en América Latina y el Caribe, a menudo durante muchos meses.",
    p1b: "El Niño es la fase cálida de El Niño–Oscilación del Sur (ENOS); La Niña es la fase fría. Los eventos se repiten cada 2 a 7 años, suelen alcanzar su pico hacia diciembre (de ahí el nombre, por la Navidad) y se disipan hacia mediados de año. Sus impactos sobre el terreno suelen llegar después: cosechas, precios de alimentos y abastecimiento de agua pueden verse afectados hasta bien entrado el año siguiente.",
    normal: "Condiciones normales", nino: "Condiciones de El Niño",
    sNormal: "Los alisios empujan el agua cálida al oeste; agua fría sube frente a Sudamérica; llueve sobre Asia y el Pacífico occidental.",
    sNino: "Los alisios se debilitan; el agua cálida y la lluvia se desplazan al Pacífico central y oriental; el mar frente a Perú y Ecuador se calienta.",
    q2: "¿Qué tan fuerte es este El Niño?",
    p2: "El Niño 2026–27 está entre los más fuertes registrados. Su intensidad se mide con el Índice Oceánico de El Niño (ONI): la anomalía media de tres meses de la temperatura del mar en el Pacífico central (Niño 3.4). Por encima de +1,5 °C es un evento fuerte y por encima de +2,0 °C muy fuerte. Como todo el océano se está calentando, la NOAA usa ahora también un índice relativo (RONI) que compara el Pacífico central con el resto de los trópicos; también con esa medida este evento está en la misma categoría que 1982–83, 1997–98 y 2015–16, los eventos que causaron las mayores pérdidas en la región.",
    p2b: "De forma inusual, el calentamiento es más fuerte justo frente a la costa sudamericana (región Niño 1+2). Ese patrón de “Niño costero” es el que provocó las lluvias catastróficas en Perú y Ecuador en 1983, 1998 y 2017.",
    cOni: "ONI máximo (°C) de los eventos de El Niño más fuertes", cRoni: "ONI relativo máximo (RONI, °C)",
    now: "Últimas anomalías semanales de temperatura del mar", wk: "semana del",
    mapSst: "Anomalía actual de la temperatura del mar (°C, media de 7 días)",
    q3: "¿Por qué afecta de forma tan distinta a América Latina y el Caribe?",
    p3: "El Niño no afecta igual a todos los lugares. El desplazamiento de los cinturones de lluvia y de las corrientes en chorro crea un patrón bastante repetible, que el mapa muestra de forma simplificada:",
    b3: ["<b>Inundaciones en la costa pacífica de Ecuador y el norte de Perú.</b> El mar cálido frente a la costa evapora enormes cantidades de agua y convierte la costa, normalmente seca, en una zona de lluvias.",
      "<b>Inundaciones en el sudeste de Sudamérica</b> (Paraguay, noreste de Argentina, Uruguay, sur de Brasil). Una corriente en chorro subtropical más intensa dirige sistemas de tormenta sobre la cuenca del Plata, y los grandes ríos (Paraguay, Paraná, Uruguay) crecen durante meses.",
      "<b>Sequía en el norte</b>: Corredor Seco centroamericano, Colombia, Venezuela, el Caribe y la Amazonía. El aire desciende sobre estas zonas en lugar de ascender, por lo que se forman menos nubes de lluvia. La hidroelectricidad, el Canal de Panamá, el agua de las ciudades y los pequeños agricultores son los más expuestos.",
      "<b>Sequía y heladas en el Altiplano andino</b> del sur de Perú y el occidente de Bolivia.",
      "<b>Colapso de la pesca</b> frente a Perú y Ecuador al detenerse el afloramiento de agua fría que alimenta a la anchoveta.",
      "<b>Calor</b> en casi todas partes, que aumenta la demanda de agua, el riesgo de incendios y la propagación del dengue."],
    p3b: "Cada El Niño es distinto y las condiciones locales importan: el mapa muestra el patrón típico, no un pronóstico. Algunos países enfrentan ambas amenazas: Bolivia tiene inundaciones en las tierras bajas y sequía en el altiplano; Brasil, sequía en el norte e inundaciones en el sur.",
    mapZones: "Impactos típicos de El Niño en la región (simplificado)", wet: "Más lluvia, inundaciones", dry: "Más seco, sequía", sea: "Ola de calor marina",
    q4: "¿Qué viene ahora?",
    p4: "Los pronósticos prevén que este El Niño alcance su pico hacia diciembre–enero y se debilite a partir de marzo–abril de 2027. Los impactos no terminarán con él. Las lluvias más intensas en la costa de Perú y Ecuador suelen llegar en febrero–abril; las crecidas en la cuenca del Plata pueden durar hasta el otoño; y en Centroamérica la principal preocupación es la próxima siembra (mayo–agosto), cuando reservas de alimentos agotadas y otra mala cosecha podrían agravar la inseguridad alimentaria. Los embalses vaciados durante la estación seca tardarán en recuperarse.",
    mapOut: "Perspectiva estacional de lluvias", more: "Consulte la situación actual de cada país en el mapa y en las pestañas de pérdidas y respuesta.",
    srcs: "Fuentes",
  },
};
function exSchematic(nino, X) {
  const warmX = nino ? 330 : 90, warmW = nino ? 230 : 190, cloudX = nino ? 380 : 120;
  return `<svg viewBox="0 0 600 230" class="exsvg" role="img" aria-label="${esc(nino ? X.nino : X.normal)}">
   <rect x="0" y="0" width="600" height="230" fill="#eef5fb"/>
   <text x="10" y="222" font-size="12" fill="#555">Asia / Australia</text><text x="590" y="222" font-size="12" fill="#555" text-anchor="end">${S.lang === "es" ? "Sudamérica" : "South America"}</text>
   <rect x="0" y="120" width="600" height="110" fill="#bcd7ee"/>
   <path d="M${warmX - warmW / 2},120 Q${warmX},${nino ? 160 : 175} ${warmX + warmW / 2},120 Z" fill="#e8743b" opacity=".85"/>
   ${nino ? "" : `<path d="M470,230 Q520,170 560,120 L600,120 L600,230 Z" fill="#4a90c8"/><text x="545" y="150" font-size="11" fill="#fff" text-anchor="middle">${S.lang === "es" ? "agua fría" : "cold"}</text>`}
   <rect x="0" y="120" width="12" height="110" fill="#8a7a5a"/><rect x="588" y="80" width="12" height="150" fill="#8a7a5a"/>
   <g fill="#fff" stroke="#9aa7b4"><ellipse cx="${cloudX}" cy="55" rx="55" ry="22"/><ellipse cx="${cloudX + 40}" cy="45" rx="40" ry="20"/><ellipse cx="${cloudX - 35}" cy="48" rx="30" ry="16"/></g>
   <g stroke="#3c78b5" stroke-width="2">${[0, 1, 2, 3].map(i => `<line x1="${cloudX - 50 + i * 30}" y1="80" x2="${cloudX - 58 + i * 30}" y2="100"/>`).join("")}</g>
   <g stroke="#333" stroke-width="2.2" fill="none" marker-end="url(#ah${nino ? 1 : 0})">
     ${nino ? `<path d="M520,108 L440,108"/><path d="M200,108 L260,108"/>` : `<path d="M560,108 L330,108"/>`}
   </g>
   <defs><marker id="ah${nino ? 1 : 0}" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#333"/></marker></defs>
   <text x="${nino ? 480 : 445}" y="102" font-size="11" fill="#333" text-anchor="middle">${nino ? (S.lang === "es" ? "alisios débiles" : "weak trade winds") : (S.lang === "es" ? "vientos alisios" : "trade winds")}</text>
   <text x="${warmX}" y="140" font-size="11" fill="#5a2000" text-anchor="middle">${S.lang === "es" ? "agua cálida" : "warm water"}</text>
  </svg>`;
}
function exBars(peaks, cur, title) {
  const ys = Object.keys(peaks).sort(), max = 3, W = 560, H = 190, bw = W / ys.length;
  return `<figure class="exfig"><figcaption>${esc(title)}</figcaption><svg viewBox="0 0 ${W} ${H + 34}" class="exsvg">
   ${[1, 1.5, 2, 2.5].map(v => `<line x1="0" x2="${W}" y1="${H - v / max * H}" y2="${H - v / max * H}" stroke="${v === 1.5 || v === 2 ? "#c9a" : "#ddd"}" stroke-dasharray="3 3"/><text x="${W - 2}" y="${H - v / max * H - 3}" font-size="10" fill="#888" text-anchor="end">+${v}</text>`).join("")}
   ${ys.map((y, i) => { const v = peaks[y], h = v / max * H, me = y === cur; return `<rect x="${i * bw + bw * .18}" y="${H - h}" width="${bw * .64}" height="${h}" fill="${me ? "#c0392b" : "#e8a27b"}"/><text x="${i * bw + bw / 2}" y="${H - h - 4}" font-size="11" text-anchor="middle" font-weight="${me ? 700 : 400}">${v.toFixed(1)}</text><text x="${i * bw + bw / 2}" y="${H + 15}" font-size="11" text-anchor="middle" font-weight="${me ? 700 : 400}">${y}${me ? "–27" : "–" + String(+y + 1).slice(2)}</text>`; }).join("")}
   <text x="2" y="${H + 30}" font-size="10" fill="#888">${S.lang === "es" ? "+1,5 = fuerte · +2,0 = muy fuerte" : "+1.5 = strong · +2.0 = very strong"}</text></svg></figure>`;
}
function renderExplainer() {
  const X = EX[S.lang] || EX.en, e = S.site.enso || {}, w = (e.weekly || []).slice(-1)[0] || {}, g = S.site.grids || {}, L_ = g.layers || {};
  const oniCur = (e.oni_last || []).slice(-1)[0], rain0 = (L_.rain?.seasons || [])[0];
  const f = v => (v > 0 ? "+" : "") + (S.lang === "es" ? v.toFixed(1).replace(".", ",") : v.toFixed(1));
  (S.exMaps || []).forEach(m => m.remove()); S.exMaps = [];
  $("#explain").innerHTML = `<article class="ex">
   <h2>${esc(X.title)}</h2><p class="lead">${esc(X.lead)}</p>
   <h3>${esc(X.q1)}</h3><p>${esc(X.p1)}</p>
   <div class="grid2"><figure class="exfig"><figcaption>${esc(X.normal)}</figcaption>${exSchematic(false, X)}<p class="small">${esc(X.sNormal)}</p></figure>
   <figure class="exfig"><figcaption>${esc(X.nino)}</figcaption>${exSchematic(true, X)}<p class="small">${esc(X.sNino)}</p></figure></div>
   <p>${esc(X.p1b)}</p>
   <h3>${esc(X.q2)}</h3><p>${esc(X.p2)}</p>
   ${w.week ? `<div class="kpis exk"><div class="kpi"><b>${f(w.nino34)} °C</b><span>Niño 3.4</span></div><div class="kpi"><b>${f(w.nino3)} °C</b><span>Niño 3</span></div><div class="kpi"><b>${f(w.nino12)} °C</b><span>Niño 1+2 (${S.lang === "es" ? "costa de Perú y Ecuador" : "off Peru and Ecuador"})</span></div>${oniCur ? `<div class="kpi"><b>${f(oniCur.anom)} °C</b><span>ONI ${oniCur.season} ${oniCur.year}</span></div>` : ""}</div><p class="small">${esc(X.now)}, ${esc(X.wk)} ${esc(w.week)}. <a href="https://www.cpc.ncep.noaa.gov/data/indices/wksst9120.for" target="_blank">NOAA CPC</a></p>` : ""}
   <div class="grid2">${e.oni_peaks ? exBars(e.oni_peaks, "2026", X.cOni) : ""}${e.roni_peaks ? exBars(e.roni_peaks, "2026", X.cRoni) : ""}</div>
   <p class="small">${S.lang === "es" ? "Valores de 2026 provisionales (último trimestre disponible)." : "2026 values are provisional (latest available season)."} <a href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/ensostuff/ONI_v5.php" target="_blank">NOAA CPC ONI</a> · <a href="https://www.cpc.ncep.noaa.gov/data/indices/RONI.ascii.txt" target="_blank">RONI</a></p>
   <p>${esc(X.p2b)}</p>
   <figure class="exfig"><figcaption>${esc(X.mapSst)}</figcaption><div id="exmap-sst" class="exmap"></div><p class="small">${src(L_.sst?.source, L_.sst?.url)}</p></figure>
   <h3>${esc(X.q3)}</h3><p>${esc(X.p3)}</p><ul class="exl">${X.b3.map(b => `<li>${b}</li>`).join("")}</ul>
   <figure class="exfig"><figcaption>${esc(X.mapZones)}</figcaption><div id="exmap-zones" class="exmap tall"></div>
    <div class="exleg"><span><i style="background:#1f6fb2"></i>${esc(X.wet)}</span><span><i style="background:#b5651d"></i>${esc(X.dry)}</span><span><i style="background:#c0392b"></i>${esc(X.sea)}</span></div>
    <p class="small">${S.lang === "es" ? "Simplificado a partir de" : "Simplified from"} <a href="https://www.climate.gov/news-features/featured-images/global-impacts-el-ni%C3%B1o-and-la-ni%C3%B1a" target="_blank">NOAA Climate.gov</a>, <a href="https://iri.columbia.edu/our-expertise/climate/enso/enso-essentials/" target="_blank">IRI Columbia</a> ${S.lang === "es" ? "y" : "and"} <a href="https://www.cepal.org/" target="_blank">CEPAL</a>. ${S.lang === "es" ? "Toque una zona para ver detalles." : "Tap a zone for details."}</p></figure>
   <p>${esc(X.p3b)}</p>
   <h3>${esc(X.q4)}</h3><p>${esc(X.p4)}</p>
   ${rain0 ? `<figure class="exfig"><figcaption>${esc(X.mapOut)}: ${esc(S.lang === "es" ? rain0.label_es || rain0.label : rain0.label)}</figcaption><div id="exmap-rain" class="exmap"></div><div class="exleg"><span><i style="background:#8c510a"></i>${S.lang === "es" ? "más seco de lo normal" : "drier than normal"}</span><span><i style="background:#01665e"></i>${S.lang === "es" ? "más lluvioso de lo normal" : "wetter than normal"}</span></div><p class="small">${src(L_.rain?.source, L_.rain?.url)}</p></figure>` : ""}
   <p><a href="#" data-go="map" data-go-iso="">${esc(X.more)}</a></p>
   <h3>${esc(X.srcs)}</h3><p class="small"><a href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml" target="_blank">NOAA CPC ENSO discussion</a> · <a href="https://www.climate.gov/enso" target="_blank">NOAA Climate.gov ENSO blog</a> · <a href="https://iri.columbia.edu/our-expertise/climate/forecasts/enso/current/" target="_blank">IRI ENSO forecast</a> · <a href="https://wmo.int/topics/el-nino-la-nina" target="_blank">WMO</a> · <a href="https://www.cepal.org/" target="_blank">CEPAL/ECLAC</a></p>
  </article>`;
  bindIsoLinks($("#explain"));
  const mk = (id, center, z) => { const el = document.getElementById(id); if (!el) return null; const m = L.map(el, { scrollWheelZoom: false, attributionControl: true, zoomSnap: .25 }).setView(center, z); L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { attribution: "Basemap © Esri", maxZoom: 8 }).addTo(m); S.exMaps.push(m); return m; };
  const small = window.innerWidth < 700;
  const ms = mk("exmap-sst", [-5, -95], small ? 1.75 : 2.5);
  if (ms && L_.sst?.file && g.bounds) L.imageOverlay("data/grids/" + L_.sst.file + "?v=" + encodeURIComponent(g.updated), g.bounds, { opacity: .85 }).addTo(ms);
  const mz = mk("exmap-zones", [-8, -72], small ? 2 : 2.75);
  if (mz) EXZONES.forEach(zn => L.polygon(zn.pts, { color: zn.c, weight: 1.5, fillColor: zn.c, fillOpacity: zn.k === "sea" ? .35 : .3, smoothFactor: 2 }).bindPopup(esc(zn[S.lang] || zn.en)).bindTooltip(esc(zn[S.lang] || zn.en), { sticky: true }).addTo(mz));
  const mr = mk("exmap-rain", [-8, -72], small ? 2 : 2.75);
  if (mr && rain0 && g.bounds) L.imageOverlay("data/grids/" + rain0.file + "?v=" + encodeURIComponent(g.updated), g.bounds, { opacity: .8 }).addTo(mr);
  setTimeout(() => S.exMaps.forEach(m => m.invalidateSize()), 60);
}
