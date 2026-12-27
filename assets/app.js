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
const src = (s, u) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(s || "source")}</a>` : esc(s || "");
const ext = (u, label = "source") => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(label)}</a>` : "";
async function getJSON(u) { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); }
const rapidOf = iso => (S.site.rapid?.events || []).filter(e => e.iso3 === iso);
const rLo = e => Math.min(e.component.lo ?? Infinity, e.analogue.lo ?? Infinity), rHi = e => Math.max(e.component.hi || 0, e.analogue.hi || 0);
const rapidRange = e => `${money(rLo(e))} – ${money(rHi(e))}`;
/* items can overlap (e.g. one crop inside all crops), so use the largest single reported loss, not a sum */
const lossTop = c => (c.money_reported || []).filter(m => m.kind === "loss" && m.usd != null).sort((a, b) => b.usd - a.usd)[0];
const lossReported = c => lossTop(c)?.usd || 0;
const has = v => v && !/^(none|no|n\/a)\b|^[—–-]*$/i.test(String(v).trim());
const mainList = () => Object.values(S.site.countries).filter(c => !TERRITORIES.includes(c.iso3));

// ------------------------------------------------------------------ boot and navigation
(async function boot() {
  const [site, news, geo, ctx] = await Promise.all([getJSON("data/site.json"), getJSON("data/news.json"), getJSON("data/geo/countries.geojson"), getJSON("data/geo/context.geojson")]);
  S.site = site; S.news = news.items || []; S.geo = geo; S.ctx = ctx;
  setUpdated();
  document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => go(S.iso, b.dataset.tab));
  $("#home").onclick = e => { e.preventDefault(); if (S.mode !== "impacts") setMode("impacts"); go(null, "map"); };
  $("#lang-en").onclick = () => setLang("en"); $("#lang-es").onclick = () => setLang("es");
  buildScope(); buildMap();
  const urlLang = new URLSearchParams(location.search).get("lang"); let saved = null; try { saved = localStorage.getItem("lang"); } catch (e) { }
  const startLang = urlLang || saved || ((navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en");
  const [a, b] = location.hash.slice(1).split("/");
  const iso = a && C(a.toUpperCase()) ? a.toUpperCase() : null, tab = ["losses", "finance", "news", "about"].includes(iso ? b : a) ? (iso ? b : a) : "map";
  go(iso, tab, true);
  if (startLang === "es") setLang("es");
  const fromHash = () => { const [x, y] = location.hash.slice(1).split("/"); const i = x && C(x.toUpperCase()) ? x.toUpperCase() : null; const tb = ["losses", "finance", "news", "about"].includes(i ? y : x) ? (i ? y : x) : "map"; if (i !== S.iso || tb !== S.tab) go(i, tb, false, true); };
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

function setLang(l) {
  S.lang = l; try { localStorage.setItem("lang", l); } catch (e) { }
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
      lyr.bindTooltip(() => tipCountry(iso), { sticky: true, className: "ctip" });
      lyr.on("click", () => go(iso, "map"));
      lyr.on("mouseover", () => lyr.setStyle({ weight: 2.4 })); lyr.on("mouseout", () => lyr.setStyle(ctryStyle(iso)));
    }
  }).addTo(m);
  buildPoints(); buildModeBar(); buildLayerControl(); setGrid(S.grid); updateLegend();
  $("#layers").classList.add("collapsed");
  if (window.innerWidth < 900) $("#legend").classList.add("collapsed");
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
  ["dsit", "Drought situation", { grid: "rain", live: ["smap"], country: true }],
  ["flood", "Flood water now", { grid: "none", live: ["flood"] }],
  ["sst", "Sea temperature", { grid: "sst", live: [] }],
  ["rain", "Rain outlook", { grid: "rain", live: [] }],
  ["temp", "Heat outlook", { grid: "temp", live: [] }],
];
function buildModeBar() {
  const g = S.site.grids.layers, seas = k => (g[k]?.seasons || []).map((s, i) => `<option value="${i}" ${i === S.season ? "selected" : ""}>${esc(S.lang === "es" ? s.label_es : s.label)}</option>`).join("");
  const fc = S.iso ? (C(S.iso).focus || []) : [];
  const show = ([k]) => k === "fsit" ? !!(S.iso && C(S.iso).floods) : k === "dsit" ? fc.includes("drought") : true;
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
      .bindPopup(`<div class="pk">GDACS</div><b>${esc(e.name || e.type)}</b><br>${hzTag(e.type)} ${esc(e.alert)} alert · ${date(e.from)} – ${date(e.to)}${e.ongoing ? " (ongoing)" : ""}<br>${esc(e.severity || "")}<br><a href="${esc(e.url)}" target="_blank" rel="noopener">GDACS report</a>`).addTo(S.L.gdacs);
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
    const html = `<div class="clab ${c.status}"><span class="l1"><b>${esc(cname(c.iso3))}</b><span class="hzd">${hz.map(h => `<i style="background:${HZ[h] || "#777"}" title="${esc(h)}"></i>`).join("")}</span></span>${fig ? `<span class="fig">${fig}</span>` : ""}</div>`;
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
  const on = { impacts: S.pts.impacts && d, news: S.pts.news && d && S.mode !== "fsit", rapid: S.pts.rapid && d, gdacs: S.pts.gdacs, hydro: S.pts.hydro, labels: S.pts.impacts && !d };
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
  if (S.mode === "fsit") h += sitLegend();
  Object.keys(LIVE).forEach(k => { if (S.live[k]) h += LIVE[k].legend(); });
  if (S.pts.status && !S.iso) h += `<div class="t">${t("Country status")}</div>${["emergency", "impacts", "watch"].map(k => `<div class="row"><span class="sw" style="background:${ST[k]}"></span>${esc(t(ST_LABEL[k]))}</div>`).join("")}`;
  if (!detail()) h += `<div class="row" style="margin-top:5px"><span class="clab-sw"></span>${t("country summary: hazards, deaths, people affected, loss estimate")}</div><div class="row">${["flood", "drought", "fisheries", "food", "energy", "canal", "health", "marine"].map(k => `<i class="hzdot" style="background:${HZ[k]}"></i>${esc(S.lang === "es" ? HZ_ES[k] : k)}`).join(" ")}</div><div class="src">${t("Zoom in or pick a country to see verified impacts, news photos and reports.")}</div>`;
  else h += `<div class="row" style="margin-top:5px"><span class="imp sm" style="background:#555">!</span>${t("verified impact")} <span class="ph sm"></span>${t("news photo")} <span class="pin" style="width:8px;height:8px;background:#555;display:inline-block"></span>${t("news report")} <span class="ring"></span>${t("loss estimate")}</div>`;
  $("#legend").innerHTML = `<div class="lgh">${t("Legend")} <span>▾</span></div><div class="lgb">${h}</div>`;
  $("#legend .lgh").onclick = () => $("#legend").classList.toggle("collapsed");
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
  return `<div class="enso"><div class="st">${esc(e.cpc?.status || "")} · NOAA CPC ${esc(e.cpc?.issued || "")}</div>
    <div class="big"><div><b>+${rl.anom ?? "–"}°C</b><span>RONI ${esc(rl.season || "")} ${rl.year || ""}: ${t("official strength")}</span></div>
      <div><b>${last.nino34 > 0 ? "+" : ""}${last.nino34 ?? "–"}°C</b><span>Niño-3.4, ${date(last.week)}</span></div>
      <div><b>${last.nino12 > 0 ? "+" : ""}${last.nino12 ?? "–"}°C</b><span>Niño-1+2, ${t("off Peru/Ecuador")}</span></div></div>
    ${compactView ? "" : `<svg viewBox="0 0 ${W} ${H + 8}" width="100%">${ticks}<path d="${line("nino12")}" fill="none" stroke="#ff9f6b" stroke-width="2"/><path d="${line("nino34")}" fill="none" stroke="#fff" stroke-width="2"/>${mlab}</svg>
    <div class="small" style="color:#b9c7d4"><span style="color:#fff">━</span> Niño-3.4 &nbsp; <span style="color:#ff9f6b">━</span> Niño-1+2 · weekly, °C vs 1991–2020</div>`}
    <p>${t("Strongest RONI peaks since 1950")}: ${top.map(([yy, v]) => yy === "2026" ? `<b style="color:#ffd1a8">2026 (so far) +${v}</b>` : `${yy} <b>+${v}</b>`).join(" · ")}${peaks["2026"] && !top.some(([yy]) => yy === "2026") ? ` · <b>2026 so far +${peaks["2026"]}</b>` : ""}</p>
    <p>${esc(e.cpc?.summary || "")} <a style="color:#ffd1a8" href="${esc(e.cpc?.url)}" target="_blank" rel="noopener">CPC</a>; ${t("next update")} ${esc(e.cpc?.next || "")}.</p></div>`;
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
    const ppl = kf.affected ? compact(kf.affected.v) : kf.families ? compact(kf.families.v) + ` <span class="faint">fam.</span>` : kf.displaced ? compact(kf.displaced.v) + ` <span class="faint">displ.</span>` : "–";
    const pre = [has(f.wb_catddo) && "Cat DDO", has(f.idb_ccf) && "IDB", has(f.caf) && "CAF", has(f.ccrif) && "CCRIF"].filter(Boolean);
    return `<tr data-iso="${c.iso3}" data-tab="map" class="rowlink"><td><span class="dot" style="background:${ST[c.status]}"></span>${esc(cname(c.iso3))}</td>
      <td class="n">${kf.deaths ? fmtN(kf.deaths.v) : "–"}</td><td class="n">${ppl}</td><td class="n">${r.length ? rapidRange(r[0]).replace(/US\$/g, "") : "–"}</td>
      <td class="small">${pre.length ? pre.join(", ") : '<span class="faint">none</span>'}</td></tr>`;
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
      <div class="kpi"><b>${money(ex.strong * 1e9)}</b><span>${t("expected net impact, strong El Niño")}</span><i>${t("pre-season model")} (${ex.gdp_share_strong}% GDP)</i></div>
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
    <nav class="pnav"><a data-sec="p-imp">${t("Impacts")}</a>${c.floods ? `<a data-sec="p-ops">${t("Flood situation")}</a>` : ""}<a data-sec="p-loss">${t("Losses")}</a><a data-sec="p-resp">${t("Response")}</a><a data-sec="p-out">${t("Outlook")}</a><a data-sec="p-news">${t("News & photos")}</a></nav>

    <div id="p-imp"></div>${kfCards(c)}
    <div id="p-ops"></div>
    ${photos.length ? `<div class="photos">${photos.map(n => `<a href="${esc(n.link)}" target="_blank" rel="noopener" title="${esc(n.title)}"><img src="${esc(n.image)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"><span class="cap">${esc(n.title.slice(0, 70))}${n.title.length > 70 ? "…" : ""}<br><i>${esc(n.source)} · ${date(n.date)}</i></span></a>`).join("")}</div>` : ""}
    ${imps.length ? `<div class="sec">${t("Verified impacts")} <span class="hint">${imps.length}</span></div>${imps.map((i, k) => `<div class="item ${k > 3 ? "more" : ""}">${hzTag(i.hazard)} <b>${esc(i.place || "")}</b> · <span class="faint">${date(i.date)}</span>${i.lat != null ? ` <a href="#" class="zoom" data-lat="${i.lat}" data-lon="${i.lon}" title="${t("show on map")}">⌖</a>` : ""}<br>${esc(i.text)}<div class="meta">${src(i.source, i.url)}</div></div>`).join("")}${imps.length > 4 ? `<a href="#" class="small showmore">${t("Show all")} ${imps.length} →</a>` : ""}` : ""}
    ${gdacs.length ? `<div class="small" style="margin-top:6px"><b>${t("Active GDACS alerts")}:</b> ${gdacs.slice(0, 5).map(e => `${hzTag(e.type)}<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.name)}</a> (${esc(e.alert)})`).join(" · ")}</div>` : ""}

    <div class="sec" id="p-loss">${t("Losses")} <a href="#" class="hint" data-go="losses">${t("full detail")} →</a></div>
    <div class="lossgrid">
      <div class="lbox"><span>${t("Rapid estimate, active floods")}</span>${rapid.length ? rapid.map(e => `<b>${rapidRange(e)}</b><i>${esc(e.name)} · ${date(e.as_of)}</i>`).join("") : `<b class="faint">–</b><i>${t("no active-flood estimate")}</i>`}</div>
      <div class="lbox"><span>${t("Largest loss reported so far")}</span>${top ? `<b>${top.approx ? "~" : ""}${money(top.usd)}</b><i>${esc(top.item)} · ${nRep} ${t("money items in all")}</i>` : `<b class="faint">–</b><i>${t("none with a figure")}</i>`}</div>
      <div class="lbox"><span>${t("Expected net, strong El Niño")}</span>${ex && typeof ex === "object" ? `<b class="${ex.strong_net_usd_bn < 0 ? "neg" : "pos"}">${ex.strong_net_usd_bn > 0 ? "+" : ""}${money(ex.strong_net_usd_bn * 1e9)}</b><i>${t("pre-season model")} · ${REV[ex.revision]?.[0] || ""} ${esc(t(REV[ex.revision]?.[1] || ""))}</i>` : `<b class="faint">–</b><i>${t("not modelled")}</i>`}</div>
    </div>
    ${ex && ex.note ? `<div class="small muted">${esc(ex.note)}</div>` : ""}

    <div class="sec" id="p-resp">${t("Response")} <a href="#" class="hint" data-go="finance">${t("full detail")} →</a></div>
    ${decl.length ? decl.slice(0, 3).map(d => `<div class="item small"><span class="badge emergency">${t("declared")}</span> <b>${date(d.date)}</b> · ${esc(d.title)} ${ext(d.url)}</div>`).join("") : `<div class="small faint">${t("No emergency declaration recorded.")}</div>`}
    <table class="t inst">${inst.map(([l, v]) => `<tr><td>${t(l)}</td><td class="${has(v) ? "" : "faint"}">${esc(v || "—")}</td></tr>`).join("")}</table>
    ${fev.slice(0, 3).map(e => `<div class="item small"><b>${date(e.date)}</b> · <span class="faint">${esc(e.kind)}</span> · ${esc(e.text)} ${ext(e.url)}</div>`).join("")}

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
      <div>${e.displaced_note ? "Displaced: " + esc(e.displaced_note) + ". " : ""}${(e.reported_usd || []).map(r => `Also reported: ${esc(r.item)} ${money(r.usd)}. `).join("")}</div>
      <div><b>${t("Not included")}:</b> ${esc(e.missing)}</div><div>${t("Sources")}: ${(e.sources || []).map(s => src(s.title, s.url)).join("; ")}</div></details></div>`;
}
function renderLosses() {
  const R = S.site.rapid, ex = S.site.expected, iso = S.iso, cs = S.site.countries;
  const events = R.events.filter(e => !iso || e.iso3 === iso);
  const maxv = Math.max(1, ...events.map(e => rHi(e)));
  const uc = R.method.unit_costs_usd, an = R.method.analogue;
  const reported = []; Object.values(cs).filter(c => !iso || c.iso3 === iso).forEach(c => (c.money_reported || []).forEach(m => reported.push({ ...m, iso3: c.iso3 })));
  const expRows = Object.entries(cs).filter(([, c]) => c.expected && typeof c.expected === "object").sort((a, b) => a[1].expected.strong_net_usd_bn - b[1].expected.strong_net_usd_bn);
  const emax = Math.max(...expRows.map(([, c]) => Math.abs(c.expected.strong_net_usd_bn)));
  const sumRows = mainList().filter(c => c.status !== "watch" || (c.expected && typeof c.expected === "object")).sort((a, b) => (ST_RANK[a.status] - ST_RANK[b.status]) || ((a.expected?.strong_net_usd_bn ?? 0) - (b.expected?.strong_net_usd_bn ?? 0)));
  const ce = iso && C(iso).expected;
  $("#losses").innerHTML = scopeHead(t("Losses"), t("Three things that should not be added together: (1) money already reported by governments, industry or media; (2) rapid, indicative estimates for active floods; (3) pre-season model estimates of the net economic effect of the whole event. No government has yet published a damage and loss assessment.")) +
  (iso ? "" : `<h3 style="margin-top:14px">${t("By country")}</h3><div style="overflow:auto"><table class="t sit"><tr><th>${t("Country")}</th><th class="n">${t("Rapid estimate (active floods)")}</th><th class="n">${t("Largest loss reported")}</th><th class="n">${t("Expected net, strong El Niño")}</th><th>${t("Revision (Nov)")}</th></tr>
    ${sumRows.map(c => { const r = rapidOf(c.iso3), rp = lossReported(c), e = c.expected && typeof c.expected === "object" ? c.expected : null; return `<tr class="rowlink" data-iso="${c.iso3}"><td><span class="dot" style="background:${ST[c.status]}"></span>${esc(cname(c.iso3))}</td><td class="n">${r.length ? rapidRange(r[0]) : "–"}</td><td class="n">${rp ? money(rp) : "–"}</td><td class="n ${e && e.strong_net_usd_bn < 0 ? "neg" : "pos"}">${e ? (e.strong_net_usd_bn > 0 ? "+" : "") + money(e.strong_net_usd_bn * 1e9) : "–"}</td><td class="small">${e ? `${REV[e.revision]?.[0] || ""} ${esc(t(REV[e.revision]?.[1] || ""))}` : ""}</td></tr>`; }).join("")}</table></div>
    <p class="small faint">${t("Click a country to see its losses in detail.")}</p>`) +
  `<h3 style="margin-top:20px">1 · ${t("Rapid loss estimates for active floods")}</h3>
  ${events.length ? `<p class="small muted">${t("Two independent methods.")} <b>A</b>: ${t("reported physical damage multiplied by unit costs (planning ranges, scaled by GDP per capita).")} <b>B</b>: ${t("loss per affected person in the")} ${esc(an.name)} (US$${fmtN(Math.round(an.loss_usd[0] / an.people))}–${fmtN(Math.round(an.loss_usd[1] / an.people))} ${t("per person at 2017 prices), scaled by GDP per capita. Method A captures only what has been counted; method B carries in everything a full event damaged. Read the gap as uncertainty, not error.")}</p>
    <div class="${events.length > 1 ? "grid2" : ""}">${events.map(e => rapidBox(e, maxv)).join("")}</div>
    <details class="small" style="margin-top:10px"><summary>${t("Unit-cost assumptions (US$, before scaling)")}</summary><table class="t" style="max-width:640px">
    <tr><td>Home destroyed (replacement)</td><td class="n">${fmtN(uc.home_destroyed[0])}–${fmtN(uc.home_destroyed[1])}</td></tr><tr><td>Home damaged (repair)</td><td class="n">${fmtN(uc.home_affected_repair[0])}–${fmtN(uc.home_affected_repair[1])}</td></tr>
    <tr><td>Bridge</td><td class="n">${fmtN(uc.bridge[0])}–${fmtN(uc.bridge[1])}</td></tr><tr><td>Road, per km</td><td class="n">${fmtN(uc.road_km[0])}–${fmtN(uc.road_km[1])}</td></tr>
    <tr><td>Crops lost, per ha</td><td class="n">${fmtN(uc.crop_ha_lost[0])}–${fmtN(uc.crop_ha_lost[1])}</td></tr><tr><td>Emergency response, per displaced person</td><td class="n">${fmtN(uc.displaced_person_response[0])}–${fmtN(uc.displaced_person_response[1])}</td></tr></table>
    <p>Scaling: ${esc(uc._scaling)}. Analogue: ${src(an.loss_source, an.loss_url)}; affected population ${src(an.people_source, an.people_url)}. These are planning assumptions until national unit costs or a PDNA are available.</p></details>`
    : `<p class="small muted">${t("No active-flood estimate for this country. Estimates are made where an event has official counts of affected people and damage.")}</p>`}

  <h3 style="margin-top:26px">2 · ${t("Money reported so far")}</h3>
  ${reported.length ? `<table class="t"><tr>${iso ? "" : `<th>${t("Country")}</th>`}<th>${t("Item")}</th><th>${t("Type")}</th><th class="n">${t("Amount")}</th><th>${t("Source")}</th></tr>
  ${reported.map(m => `<tr>${iso ? "" : `<td>${linkIso(m.iso3)}</td>`}<td>${esc(m.item)}</td><td>${esc(m.kind)}</td><td class="n">${m.usd != null ? (m.approx ? "~" : "") + money(m.usd) : m.ars ? "ARS " + fmtN(m.ars) : "–"}</td><td>${src(m.source, m.url)}</td></tr>`).join("")}</table>
  <p class="small faint">${t("Types: loss = reported damage or lost output; projection = official or industry projection; response = money committed to the response; indicator = trade or output data.")}</p>` : `<p class="small muted">${t("Nothing with a figure reported yet.")}</p>`}

  <h3 style="margin-top:26px">3 · ${t("Expected net economic impact (pre-season model)")}</h3>
  <p class="small muted">${esc(ex._note)}</p>
  ${iso ? (ce && typeof ce === "object" ? `<div class="kpis" style="max-width:640px"><div class="kpi"><b class="${ce.strong_net_usd_bn < 0 ? "neg" : "pos"}">${ce.strong_net_usd_bn > 0 ? "+" : ""}${money(ce.strong_net_usd_bn * 1e9)}</b><span>${t("net, strong El Niño")}</span></div><div class="kpi"><b>${REV[ce.revision]?.[0] || ""}</b><span>${esc(t(REV[ce.revision]?.[1] || ""))}</span><i>${esc(ce.note || "")}</i></div></div>` : `<p class="small muted">${t("Not modelled for this country.")}</p>`) :
  `<table class="t" style="max-width:560px"><tr><th>${t("Scenario")}</th><th class="n">${t("Regional net, US$bn")}</th></tr>
  ${[["Weak", "weak"], ["Moderate", "moderate"], ["Strong", "strong"], ["Very strong", "very_strong"]].map(([l, k]) => `<tr><td>${t(l)}</td><td class="n">${ex.regional[k]}</td></tr>`).join("")}</table>`}
  <div style="margin-top:12px">${expRows.map(([i, c]) => { const v = c.expected.strong_net_usd_bn, w = 45 * Math.abs(v) / emax; return `<div class="exprow ${i === iso ? "sel" : ""}">
     ${linkIso(i)}<div class="exbar"><div style="${v < 0 ? `right:50%;width:${w}%;background:#c9483e` : `left:50%;width:${w}%;background:#3f8f5a`}"></div><div class="axis"></div></div>
     <span>${v > 0 ? "+" : ""}${v} <span class="faint">${REV[c.expected.revision]?.[0] || ""}</span></span></div>`; }).join("")}</div>
  <p class="small faint">US$bn. ▲ ${t("losses likely higher than modelled")} · ▼ ${t("lower (or gain smaller)")} · ● ${t("holds")} · → ${t("shifts into 2027")} (${t("November 2026 review")}). ${t("Red = net loss, green = net gain.")}</p>
  ${assessBlock(iso, true)}`;
  bindIsoLinks($("#losses"));
}

// ------------------------------------------------------------------ Finance tab
function renderFinance() {
  const cs = S.site.countries, iso = S.iso, rc = v => `<td><span class="rd ${esc(v)}">${esc(v)}</span></td>`;
  if (iso) {
    const c = C(iso), f = c.financing || {}, r = c.readiness, proj = (c.wb_projects || []).slice().sort((a, b) => (b.catddo - a.catddo) || (b.drm - a.drm) || ((b.sp || 0) - (a.sp || 0)) || b.approved.localeCompare(a.approved));
    const decl = (c.declarations || []).slice().sort((a, b) => b.date.localeCompare(a.date)), fev = (c.fin_events || []).slice().sort((a, b) => b.date.localeCompare(a.date));
    const inst = [["World Bank Cat DDO (US$m)", f.wb_catddo], ["World Bank RRO", f.wb_rro], ["IDB contingent credit (US$m)", f.idb_ccf], ["CAF contingent", f.caf], ["CCRIF SP", f.ccrif], ["Other", f.other]];
    $("#finance").innerHTML = scopeHead(t("Response and financing"), esc(S.site.financing_note)) + `
    <div class="grid2" style="margin-top:12px"><div class="box"><h3>${t("Emergency declarations")}</h3>${decl.length ? decl.map(d => `<div class="item"><b>${date(d.date)}</b> · ${esc(d.title)}<div class="meta">${src(d.source, d.url)}</div></div>`).join("") : `<p class="small faint">${t("None recorded.")}</p>`}
      <h3 style="margin-top:14px">${t("Latest moves")}</h3>${fev.length ? fev.map(e => `<div class="item"><b>${date(e.date)}</b> · <span class="faint">${esc(e.kind)}</span><br>${esc(e.text)} ${ext(e.url)}</div>`).join("") : `<p class="small faint">${t("None recorded.")}</p>`}</div>
    <div class="box"><h3>${t("Pre-arranged instruments")}</h3><table class="t inst">${inst.map(([l, v]) => `<tr><td>${t(l)}</td><td class="${has(v) ? "" : "faint"}">${esc(v || "—")}</td></tr>`).join("")}</table>
      <p class="small faint">${t("Committed or approved amounts, not confirmed undrawn balances.")}</p>
      ${r ? `<h3 style="margin-top:14px">${t("Readiness of national delivery systems")}</h3><table class="t"><tr><th>${t("System")}</th><th>${t("Readiness")}</th><th>${t("MDB-financed")}</th></tr>${[["Disaster risk management", "drm"], ["Social protection", "sp"], ["Agriculture", "agri"], ["Water", "water"], ["Energy", "energy"]].map(([l, k]) => `<tr><td>${t(l)}</td>${rc(r[k])}<td>${esc(r[k + "_mdb"])}</td></tr>`).join("")}</table>${has(r.other) ? `<div class="small">${esc(r.other)}</div>` : ""}<div class="small faint">${t("Assessment, Sept 2026. Confidence")}: ${esc(r.confidence)}.</div>` : ""}</div></div>
    ${respOptions(c, true)}${policyBlock(c.policy, true)}
    <h3 style="margin-top:22px">${t("Active World Bank projects")} (${proj.length})</h3>
    <p class="small muted">${t("From the World Bank Projects API, refreshed daily. Many investment projects carry a Contingent Emergency Response Component (CERC), which the API does not flag; check project documents.")}</p>
    ${proj.length ? `<div style="overflow:auto"><table class="t"><tr><th>${t("Project")}</th><th class="n">${t("Commitment")}</th><th>${t("Approved")}</th><th>${t("Closes")}</th></tr>
    ${proj.map(p => `<tr><td><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a> ${projTags(p)}<div class="faint">${esc(p.id)}${p.sectors?.length ? " · " + esc(p.sectors.join(", ")) : ""}</div></td><td class="n">${money(p.usd)}</td><td>${date(p.approved)}</td><td>${date(p.closing)}</td></tr>`).join("")}</table></div>` : `<p class="small faint">${t("None found.")}</p>`}`;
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
  <h3 style="margin-top:18px">${t("Latest moves")}</h3>${evs.map(e => `<div class="item"><b>${date(e.date)}</b> · ${linkIso(e.iso3)} · <span class="faint">${esc(e.kind)}</span><br>${esc(e.text)} ${ext(e.url)}</div>`).join("")}
  <h3 style="margin-top:22px">${t("Pre-arranged instruments by country")}</h3>
  <div style="overflow:auto"><table class="t"><tr><th>${t("Country")}</th><th>${t("World Bank Cat DDO (US$m)")}</th><th>${t("WB RRO")}</th><th>${t("IDB contingent credit (US$m)")}</th><th>${t("CAF contingent")}</th><th>CCRIF SP</th><th>${t("Other")}</th></tr>
  ${rows.map(c => { const f = c.financing; return `<tr><td><span class="dot" style="background:${ST[c.status]}"></span>${linkIso(c.iso3)}</td>${cell(f.wb_catddo)}${cell(f.wb_rro)}${cell(f.idb_ccf)}${cell(f.caf)}${cell(f.ccrif)}${cell(f.other)}</tr>`; }).join("")}</table></div>
  <p class="small faint">${t("Countries ordered by status: emergency first. CCRIF SP has no drought product (perils: tropical cyclone, excess rainfall, earthquake). Cat DDOs are capped at the lesser of 0.5% of GDP or US$1bn, and several are triggered by an emergency declaration, which in a slow-onset drought often comes late.")}</p>
  <h3 style="margin-top:22px">${t("Readiness of national delivery systems (Sept 2026)")}</h3>
  <div style="overflow:auto"><table class="t"><tr><th>${t("Country")}</th><th>${t("Disaster risk mgmt")}</th><th>${t("Social protection")}</th><th>${t("Agriculture")}</th><th>${t("Water")}</th><th>${t("Energy")}</th><th>${t("Other mechanism")}</th></tr>
  ${rdRows.map(c => { const r = c.readiness; return `<tr><td><span class="dot" style="background:${ST[c.status]}"></span>${linkIso(c.iso3)}</td>${rc(r.drm)}${rc(r.sp)}${rc(r.agri)}${rc(r.water)}${rc(r.energy)}<td class="small">${esc(r.other)}</td></tr>`; }).join("")}</table></div>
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
  const g = S.site.grids.layers;
  $("#about").innerHTML = `<h2>${t("Methods and sources")}</h2>
  <div class="note"><b>${t("Preliminary and unofficial.")}</b> A living situational-awareness page compiled from public sources: NOAA, NASA, GDACS, the World Bank, national agencies and the media. It is not a formal damage or risk assessment and is not a product of any government, the World Bank, the IDB or any other institution. Figures change daily; always check the linked source before using a number.</div>
  <div class="box" style="margin:14px 0"><h3>How to use this page</h3><p class="small">Start from the <b>regional overview</b>: the country situation table ranks countries by status and reported deaths. <b>Pick a country</b> on the map, in the table or in the selector at the top: the map zooms in and shows that country's verified impacts (!), news photos and loss estimates, and the side panel summarises impacts, losses, response and outlook. The country stays selected when you switch to <b>Losses</b>, <b>Response &amp; financing</b> or <b>News &amp; photos</b>; choose “Whole region” to go back. The buttons above the map switch between impacts, live flood water, sea temperature and the seasonal outlooks. Every view has its own link (for example <code>#ECU/losses</code>) that can be shared.</p></div>
  <div class="grid2"><div class="box"><h3>What updates automatically</h3><table class="t">
   <tr><td>Weekly Niño indices, ONI and RONI, CPC ENSO discussion</td><td>every 3 h</td><td><a href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml" target="_blank">NOAA CPC</a></td></tr>
   <tr><td>Disaster alerts (flood, drought, cyclone, wildfire)</td><td>every 3 h</td><td><a href="https://www.gdacs.org" target="_blank">GDACS</a></td></tr>
   <tr><td>News, publisher links and lead images; geolocation with GeoNames</td><td>every 3 h</td><td>Google News RSS; <a href="https://www.geonames.org" target="_blank">GeoNames</a></td></tr>
   <tr><td>Sea-surface temperature anomaly, 7-day mean</td><td>daily</td><td>${src(g.sst?.source, g.sst?.url)}</td></tr>
   <tr><td>Seasonal rainfall and temperature outlooks (3 seasons)</td><td>daily (new run monthly)</td><td>${src(g.rain?.source, g.rain?.url)}</td></tr>
   <tr><td>Active World Bank projects</td><td>daily</td><td><a href="https://search.worldbank.org/api/v3/projects" target="_blank">World Bank Projects API</a></td></tr>
   <tr><td>Flood water (VIIRS 3-day), rain rate (IMERG), soil moisture (SMAP)</td><td>live in your browser</td><td><a href="https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api" target="_blank">NASA GIBS</a></td></tr>
   <tr><td>Coral bleaching alert area</td><td>live in your browser</td><td><a href="https://coralreefwatch.noaa.gov" target="_blank">NOAA Coral Reef Watch</a></td></tr></table></div>
  <div class="box"><h3>What is curated by hand</h3><p class="small">Country status, declarations, verified impacts and money reported (each with its source), regional highlights, the inputs to the rapid loss estimates, and the financing tables. Country status: <b>emergency</b> = a formal emergency or disaster declaration linked to El Niño is in force (national, or state-level in Brazil); <b>impacts</b> = impacts reported without a national declaration; <b>watch</b> = outlook only. Headline figures on country pages (deaths, people affected, displaced, homes) are the largest official figure among the verified impacts, with its source.</p>
   <h3>Expected losses</h3><p class="small">${esc(S.site.expected._note)}</p>
   <h3>Rapid loss estimates</h3><p class="small">${esc(S.site.rapid.method._note)}</p></div></div>
  <div class="box" style="margin-top:16px"><h3>Boundaries</h3><p class="small">World Bank Official Boundaries (admin 0, 10 m). The boundaries, colours, denominations and any other information shown on these maps do not imply any judgement on the legal status of any territory, or any endorsement or acceptance of such boundaries. Falkland Islands (UK)/Islas Malvinas shown in grey.</p>
   <h3>Images</h3><p class="small">Photos are the lead images of news articles, shown with a link to the publisher; rights remain with the publishers. Generic or mismatched images are removed when reviewed.</p>
   <h3>Data files</h3><p class="small">Everything on this page is in the public repository as JSON: <code>data/site.json</code>, <code>data/news.json</code>, <code>data/events.json</code>, <code>data/enso.json</code>, <code>data/grids/</code>.</p></div>`;
}

// ------------------------------------------------------------------ country hazard focus: flood situation map + operational panel
const defaultMode = iso => {
  if (!iso) return "impacts";
  const c = C(iso), f = (c.focus || [])[0];
  if (f === "flood" && c.floods) return "fsit";
  if (f === "flood") return "flood";
  if (f === "drought") return "dsit";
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
