/* El Niño 2026–27 LAC impact tracker — static front end (data/site.json, data/news.json, data/geo/*). */
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = { site: null, news: [], lang: "en", iso: null, map: null, L: {}, grid: "sst", season: 0, live: {}, pts: { status: true, impacts: true, news: true, gdacs: true, rapid: true } };
const t = s => (S.lang === "es" && window.ES && ES[s]) || s;
const HZ = { flood: "#2f6f9f", drought: "#b0782b", fisheries: "#127a77", marine: "#c9483e", energy: "#6b4fa0", canal: "#3a5f8f", food: "#8a6d1d", health: "#b0306a", fire: "#d1501f", heat: "#c2410c", cyclone: "#4a5b8c", wildfire: "#d1501f" };
const HZ_ES = { flood: "inundación", drought: "sequía", fisheries: "pesca", marine: "mar", energy: "energía", canal: "canal", food: "alimentos", health: "salud", fire: "incendio", heat: "calor", cyclone: "ciclón", wildfire: "incendio" };
const ST = { emergency: "#c0222f", impacts: "#d9822b", watch: "#9aa5b1" };
const ST_LABEL = { emergency: "Emergency declared", impacts: "Impacts reported", watch: "Watch" };
const hzTag = h => `<span class="hz" style="background:${HZ[h] || "#777"}">${esc(S.lang === "es" ? (HZ_ES[h] || h) : h)}</span>`;
const fmtN = v => v == null ? "–" : Number(v).toLocaleString(S.lang === "es" ? "es" : "en-US");
const money = (v, d = 0) => {
  if (v == null) return "–";
  const a = Math.abs(v), sg = v < 0 ? "−" : "";
  if (a >= 1e9) return `${sg}US$${(a / 1e9).toFixed(a >= 1e10 ? 0 : 1)}${S.lang === "es" ? " mil M" : "bn"}`;
  if (a >= 1e6) return `${sg}US$${(a / 1e6).toFixed(a >= 1e8 ? 0 : d || (a >= 1e7 ? 0 : 1))}M`;
  return `${sg}US$${fmtN(Math.round(a))}`;
};
const date = s => { if (!s) return ""; const d = new Date(s.length <= 10 ? s + "T12:00:00Z" : s); return d.toLocaleDateString(S.lang === "es" ? "es" : "en-GB", { day: "numeric", month: "short", year: d.getFullYear() !== 2026 ? "numeric" : undefined }); };
const cname = iso => { const c = S.site.countries[iso]; return c ? (S.lang === "es" ? c.name_es : c.name_en) : iso; };
const src = (s, u) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(s || "source")}</a>` : esc(s || "");
async function getJSON(u) { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); }

// ------------------------------------------------------------------ boot
(async function boot() {
  const [site, news, geo, ctx] = await Promise.all([getJSON("data/site.json"), getJSON("data/news.json"), getJSON("data/geo/countries.geojson"), getJSON("data/geo/context.geojson")]);
  S.site = site; S.news = news.items || []; S.geo = geo; S.ctx = ctx;
  $("#updated").textContent = new Date(site.built).toLocaleString(S.lang === "es" ? "es" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";
  document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  $("#lang-en").onclick = () => setLang("en"); $("#lang-es").onclick = () => setLang("es");
  buildMap();
  const h = location.hash.slice(1);
  if (h && h.length === 3 && site.countries[h.toUpperCase()]) selectCountry(h.toUpperCase()); else renderRegion();
  if (["losses", "finance", "news", "about"].includes(h)) showTab(h);
})().catch(e => { document.body.insertAdjacentHTML("beforeend", `<div class="note" style="position:fixed;top:70px;left:20px;z-index:9999">Data failed to load: ${esc(e.message)}</div>`); console.error(e); });

function setLang(l) {
  S.lang = l; $("#lang-en").classList.toggle("on", l === "en"); $("#lang-es").classList.toggle("on", l === "es");
  document.documentElement.lang = l;
  document.querySelectorAll("[data-i18n]").forEach(el => { el.dataset.en ??= el.textContent; el.textContent = t(el.dataset.en); });
  buildLayerControl(); updateLegend();
  S.iso ? selectCountry(S.iso, false) : renderRegion();
  const on = document.querySelector("#tabs button.on").dataset.tab; if (on !== "map") showTab(on);
}

function showTab(id) {
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === id));
  document.querySelectorAll(".tab").forEach(s => s.classList.toggle("on", s.id === "tab-" + id));
  if (id === "map") { setTimeout(() => S.map.invalidateSize(), 50); }
  if (id === "losses") renderLosses();
  if (id === "finance") renderFinance();
  if (id === "news") renderNews();
  if (id === "about") renderAbout();
  if (id !== "map") history.replaceState(null, "", "#" + id); else history.replaceState(null, "", S.iso ? "#" + S.iso : "#");
}

// ------------------------------------------------------------------ map
function buildMap() {
  const m = S.map = L.map("map", { zoomControl: true, minZoom: 2, maxZoom: 11, worldCopyJump: false, preferCanvas: false }).setView([-8, -72], 3);
  m.createPane("grid").style.zIndex = 330; m.createPane("live").style.zIndex = 340;
  m.createPane("ctry").style.zIndex = 400; m.createPane("labels").style.zIndex = 450; m.getPane("labels").style.pointerEvents = "none";
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 16, attribution: "Basemap &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors" }).addTo(m);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { pane: "labels", maxNativeZoom: 16 }).addTo(m);
  m.attributionControl.addAttribution('Boundaries: <a href="https://datacatalog.worldbank.org/search/dataset/0038272" target="_blank">World Bank Official Boundaries</a>');
  // context land (not clickable) — Falkland Islands (UK)/Islas Malvinas grey per World Bank rules
  L.geoJSON(S.ctx, { pane: "ctry", interactive: false, style: { color: "#b9c1c9", weight: .6, fillColor: "#d9dde1", fillOpacity: .35 } }).addTo(m);
  S.L.countries = L.geoJSON(S.geo, {
    pane: "ctry",
    style: f => ctryStyle(f.properties.iso3),
    onEachFeature: (f, lyr) => {
      lyr.bindTooltip(() => `<span class="tip-c">${esc(cname(f.properties.iso3))}</span><br>${esc(t(ST_LABEL[S.site.countries[f.properties.iso3]?.status || "watch"]))}`, { sticky: true });
      lyr.on("click", () => selectCountry(f.properties.iso3));
      lyr.on("mouseover", () => lyr.setStyle({ weight: 2.2 })); lyr.on("mouseout", () => S.L.countries.resetStyle(lyr));
    }
  }).addTo(m);
  buildPoints(); buildLayerControl(); setGrid(S.grid); updateLegend();
}
function ctryStyle(iso) {
  const st = S.site.countries[iso]?.status || "watch", sel = iso === S.iso;
  const fillOn = S.pts.status;
  return { color: sel ? "#0f2a43" : (st === "watch" ? "#8a96a3" : ST[st]), weight: sel ? 2.5 : (st === "watch" ? .7 : 1.4), fillColor: ST[st], fillOpacity: fillOn ? (st === "watch" ? .03 : (S.grid === "none" ? .22 : .08)) : 0 };
}
function restyle() { S.L.countries.eachLayer(l => l.setStyle(ctryStyle(l.feature.properties.iso3))); }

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
  flood: { label: "Flood water, 3-day (VIIRS)", make: () => GIBS("VIIRS_Combined_Flood_3-Day", 9, 1), legend: () => `<div class="t">${t("Flood water, 3-day (VIIRS)")}</div><div class="row"><span class="sw" style="background:#c03030"></span>flood water <span class="sw" style="background:#3aa0e0"></span>normal water · NASA/NOAA VIIRS</div>` },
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
  S.live[k] = on; updateLegend();
}

function buildLayerControl() {
  const g = S.site.grids.layers, seas = k => (g[k]?.seasons || []).map((s, i) => `<option value="${i}" ${i === S.season ? "selected" : ""}>${esc(S.lang === "es" ? s.label_es : s.label)}</option>`).join("");
  const radio = (k, label) => `<label><input type="radio" name="grid" value="${k}" ${S.grid === k ? "checked" : ""}> ${esc(t(label))}</label>`;
  const chk = (grp, k, label) => `<label><input type="checkbox" data-${grp}="${k}" ${(grp === "live" ? S.live[k] : S.pts[k]) ? "checked" : ""}> ${esc(t(label))}</label>`;
  $("#layers").innerHTML = `<div class="lhead"><span>${t("Layers")}</span><span class="faint">▾</span></div><div class="lbody">
    <div class="grp"><div>${t("Ocean and forecasts")}</div>${radio("sst", "Sea temperature anomaly (7-day)")}
      ${radio("rain", "Rainfall outlook")}${(S.grid === "rain") ? `<select id="season">${seas("rain")}</select>` : ""}
      ${radio("temp", "Temperature outlook")}${(S.grid === "temp") ? `<select id="season">${seas("temp")}</select>` : ""}
      ${radio("none", "None")}</div>
    <div class="grp"><div>${t("Live satellite (NASA, NOAA)")}</div>${Object.keys(LIVE).map(k => chk("live", k, LIVE[k].label)).join("")}</div>
    <div class="grp"><div>${t("Impacts")}</div>${chk("pts", "status", "Country status")}${chk("pts", "impacts", "Verified impacts")}${chk("pts", "rapid", "Rapid loss estimates")}${chk("pts", "gdacs", "Disaster alerts (GDACS)")}${chk("pts", "news", "News (geolocated)")}</div></div>`;
  $("#layers .lhead").onclick = () => $("#layers").classList.toggle("collapsed");
  document.querySelectorAll('#layers input[name="grid"]').forEach(r => r.onchange = () => { setGrid(r.value); buildLayerControl(); });
  const se = $("#season"); if (se) se.onchange = () => { S.season = +se.value; setGrid(S.grid); };
  document.querySelectorAll("#layers input[data-live]").forEach(c => c.onchange = () => setLive(c.dataset.live, c.checked));
  document.querySelectorAll("#layers input[data-pts]").forEach(c => c.onchange = () => { S.pts[c.dataset.pts] = c.checked; togglePts(); });
}

function pinIcon(color, size = 12) { return L.divIcon({ className: "", html: `<div class="pin" style="width:${size}px;height:${size}px;background:${color}"></div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }); }
function buildPoints() {
  const site = S.site;
  // curated impacts
  S.L.impacts = L.layerGroup();
  Object.values(site.countries).forEach(c => (c.impacts || []).forEach(i => {
    if (i.lat == null) return;
    L.marker([i.lat, i.lon], { icon: pinIcon(HZ[i.hazard] || "#555", 14), zIndexOffset: 500 }).bindPopup(
      `<b>${esc(cname(c.iso3))} · ${esc(i.place || "")}</b><br>${hzTag(i.hazard)} <span class="faint">${date(i.date)}</span><br>${esc(i.text)}<br><span class="faint">${src(i.source, i.url)}</span>`, { maxWidth: 320 }).addTo(S.L.impacts);
  }));
  // rapid estimates
  S.L.rapid = L.layerGroup();
  (site.rapid?.events || []).forEach(e => {
    const hi = Math.max(e.component.hi || 0, e.analogue.hi || 0), r = 6 + Math.sqrt(hi / 1e6) * 1.3;
    L.circleMarker([e.lat, e.lon], { radius: r, color: "#0f2a43", weight: 1.5, dashArray: "3 3", fillColor: "#0f2a43", fillOpacity: .06 }).bindPopup(
      `<b>${esc(e.name)}</b><br>${t("Rapid loss estimates")}: <b>${rapidRange(e)}</b><br><span class="faint">${date(e.as_of)} · <a href="#" onclick="showTab('losses');return false">method and detail</a></span>`).addTo(S.L.rapid);
  });
  // GDACS (ongoing, or ended in the last 30 days)
  S.L.gdacs = L.layerGroup();
  const cut = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  (site.events || []).filter(e => e.ongoing || (e.alert !== "Green" && e.to >= cut)).forEach(e => {
    const col = e.alert === "Red" ? "#c0222f" : e.alert === "Orange" ? "#e8892c" : "#3f9c5a", z = e.alert === "Green" ? 9 : 14;
    L.marker([e.lat, e.lon], { icon: L.divIcon({ className: "", html: `<div style="width:${z}px;height:${z}px;transform:rotate(45deg);background:${col};border:1.5px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.3)"></div>`, iconSize: [z, z], iconAnchor: [z / 2, z / 2] }) })
      .bindPopup(`<b>GDACS: ${esc(e.name || e.type)}</b><br>${hzTag(e.type)} ${esc(e.alert)} alert · ${date(e.from)} – ${date(e.to)}${e.ongoing ? " (ongoing)" : ""}<br>${esc(e.severity || "")}<br><a href="${esc(e.url)}" target="_blank" rel="noopener">GDACS report</a>`).addTo(S.L.gdacs);
  });
  // news (geolocated), clustered
  S.L.news = L.markerClusterGroup({ maxClusterRadius: 40, showCoverageOnHover: false, iconCreateFunction: cl => L.divIcon({ className: "", html: `<div style="background:#0f2a43;color:#fff;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:12px;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.2)">${cl.getChildCount()}</div>`, iconSize: [28, 28] }) });
  S.news.filter(n => n.lat != null).forEach(n => {
    const h = n.hazards[0];
    L.marker([n.lat, n.lon], { icon: pinIcon(h ? HZ[h] : "#555", n.image ? 11 : 8) }).bindPopup(newsPopup(n), { maxWidth: 300 }).addTo(S.L.news);
  });
  togglePts();
}
function newsPopup(n) {
  return `${n.image ? `<a href="${esc(n.link)}" target="_blank" rel="noopener"><img src="${esc(n.image)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></a>` : ""}
   <b><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a></b><br>
   <span class="faint">${esc(n.source)} · ${date(n.date)} · ${esc(n.place || "")}${n.precision === "admin1" ? " (region)" : ""}</span><br>${n.hazards.map(hzTag).join("")}${n.elnino ? ' <span class="faint">mentions El Niño</span>' : ""}
   <div class="faint small" style="margin-top:4px">Auto-collected and geolocated from the headline; not verified.</div>`;
}
function togglePts() {
  ["impacts", "news", "gdacs", "rapid"].forEach(k => { const l = S.L[k]; if (!l) return; S.pts[k] ? l.addTo(S.map) : S.map.removeLayer(l); });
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
    const L_ = g[S.grid], s = L_.seasons[S.season], dry = S.grid === "rain";
    const c = L_.colors;
    h += `<div class="t">${t(dry ? "Rainfall outlook" : "Temperature outlook")}: ${esc(S.lang === "es" ? s.label_es : s.label)}</div>
      <div class="row">${dry ? "Drier" : "Colder"} <span class="bar" style="width:90px">${c.slice(0, 3).map(x => `<span style="background:${x}"></span>`).join("")}</span>
      <span class="bar" style="width:90px">${c.slice(4).map(x => `<span style="background:${x}"></span>`).join("")}</span> ${dry ? "Wetter" : "Warmer"}</div>
      <div class="ticks" style="width:250px"><span>60%+</span><span>40%</span><span>40%</span><span>60%+</span></div>
      <div class="src">Probability of the most likely tercile (only ≥ 40% shown; 33% = climatology). NMME, ${esc(L_.init)} run.</div>`;
  }
  Object.keys(LIVE).forEach(k => { if (S.live[k]) h += LIVE[k].legend(); });
  if (S.pts.status) h += `<div class="t">${t("Country status")}</div><div class="row">${["emergency", "impacts", "watch"].map(k => `<span class="sw" style="background:${ST[k]}"></span>${esc(t(ST_LABEL[k]))}`).join(" ")}</div>`;
  if (S.pts.impacts || S.pts.news) h += `<div class="row" style="margin-top:4px">${["flood", "drought", "fisheries", "food", "energy", "canal", "health", "marine", "fire"].map(k => `<span class="pin" style="width:9px;height:9px;background:${HZ[k]};display:inline-block"></span>${esc(S.lang === "es" ? HZ_ES[k] : k)}`).join(" ")}</div>`;
  $("#legend").innerHTML = h || `<span class="faint">No layer selected</span>`;
}

// ------------------------------------------------------------------ panel: region
function ensoCard() {
  const e = S.site.enso, w = e.weekly || [], last = w[w.length - 1] || {}, ro = e.roni_last || [], rl = ro[ro.length - 1] || {};
  const peaks = e.roni_peaks || {}, top = Object.entries(peaks).sort((a, b) => b[1] - a[1]).slice(0, 5);
  // sparkline of Niño 3.4 and 1+2 since Jan 2026
  const pts = w.filter(r => r.week >= "2026-01-01"), W = 380, H = 90, mx = Math.max(7, ...pts.map(p => p.nino12)), mn = Math.min(-1, ...pts.map(p => p.nino34));
  const x = i => 24 + i * (W - 30) / Math.max(1, pts.length - 1), y = v => 6 + (mx - v) * (H - 20) / (mx - mn);
  const line = k => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const ticks = [0, 2, 4, 6].map(v => `<line x1="22" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#2d4a66" stroke-width="1"/><text x="2" y="${y(v) + 3}">${v > 0 ? "+" : ""}${v}</text>`).join("");
  const mlab = pts.map((p, i) => p.week.slice(8, 10) <= "07" ? `<text x="${x(i) - 4}" y="${H + 4}">${"JFMAMJJASOND"[+p.week.slice(5, 7) - 1]}</text>` : "").join("");
  return `<div class="enso"><div class="st">${esc(e.cpc?.status || "")} · NOAA CPC ${esc(e.cpc?.issued || "")}</div>
    <div class="big"><div><b>${last.nino34 > 0 ? "+" : ""}${last.nino34 ?? "–"}°C</b><span>Niño-3.4, week of ${date(last.week)}</span></div>
      <div><b>${last.nino12 > 0 ? "+" : ""}${last.nino12 ?? "–"}°C</b><span>Niño-1+2 (coast of Peru/Ecuador)</span></div>
      <div><b>+${rl.anom ?? "–"}°C</b><span>RONI ${esc(rl.season || "")} ${rl.year || ""} (official strength)</span></div></div>
    <svg viewBox="0 0 ${W} ${H + 8}" width="100%">${ticks}<path d="${line("nino12")}" fill="none" stroke="#ff9f6b" stroke-width="2"/><path d="${line("nino34")}" fill="none" stroke="#fff" stroke-width="2"/>${mlab}</svg>
    <div class="small" style="color:#b9c7d4"><span style="color:#fff">━</span> Niño-3.4 &nbsp; <span style="color:#ff9f6b">━</span> Niño-1+2 · weekly OISST, °C vs 1991–2020</div>
    <p>Strongest RONI peaks since 1950: ${top.map(([y, v]) => y === "2026" ? `<b style="color:#ffd1a8">2026 (so far) +${v}</b>` : `${y} <b>+${v}</b>`).join(" · ")}${peaks["2026"] && !top.some(([y]) => y === "2026") ? ` · <b>2026 so far +${peaks["2026"]}</b>` : ""}</p>
    <p>${esc(e.cpc?.summary || "")} <a style="color:#ffd1a8" href="${esc(e.cpc?.url)}" target="_blank" rel="noopener">CPC discussion</a>; next update ${esc(e.cpc?.next || "")}.</p></div>`;
}
function renderRegion() {
  S.iso = null; restyle(); if (S.map) S.map.flyTo([-8, -72], 3, { duration: .6 });
  history.replaceState(null, "", location.hash.length > 4 ? location.hash : "#");
  const r = S.site.regional, cs = Object.values(S.site.countries);
  const byStatus = st => cs.filter(c => c.status === st && !["ABW", "CUW", "SXM", "MAF", "AIA", "MSR", "VGB", "VIR", "CYM", "TCA", "BLM"].includes(c.iso3)).sort((a, b) => cname(a.iso3).localeCompare(cname(b.iso3)));
  const chips = st => byStatus(st).map(c => `<span class="chip" data-iso="${c.iso3}"><span class="dot" style="background:${ST[st]}"></span>${esc(cname(c.iso3))}</span>`).join("");
  const rapid = (S.site.rapid?.events || []);
  $("#panel").innerHTML = `<div class="kicker">${t("Region")} · ${date(r.as_of)}</div><h2>${t("Where things stand")}</h2>
    <p class="lead">${esc(r.headline)}</p>${ensoCard()}
    <ul class="kp">${r.key_points.map(k => `<li>${esc(k.text)} <a href="${esc(k.url)}" target="_blank" rel="noopener" class="faint small">source</a> · <a class="c small" data-iso="${k.iso3}">${esc(cname(k.iso3))} →</a></li>`).join("")}</ul>
    <div class="sec">${t("Countries in emergency")}</div><div class="chips">${chips("emergency")}</div>
    <div class="kicker">${t("Impacts reported")}</div><div class="chips">${chips("impacts")}</div>
    <div class="kicker">${t("Watch")}</div><div class="chips">${chips("watch")}</div>
    <div class="sec">${t("Rapid loss estimates")}</div>
    ${rapid.map(e => `<div class="item"><a class="c" data-iso="${e.iso3}" style="cursor:pointer;font-weight:600">${esc(e.name)}</a>: <b>${rapidRange(e)}</b> <span class="faint">(${date(e.as_of)})</span></div>`).join("")}
    <div class="small faint">Indicative ranges from reported damage; see the Losses tab for the method.</div>
    <div class="sec">${t("What we don't know yet")}</div><ul class="kp small">${r.unknowns.map(u => `<li>${esc(u)}</li>`).join("")}</ul>
    <div class="small faint">${fmtN(S.site.counts.news)} news items collected (${fmtN(S.site.counts.news_geo)} geolocated) · ${fmtN(S.site.counts.events_active)} active GDACS alerts in the region.</div>`;
  bindIsoLinks($("#panel"));
}
function bindIsoLinks(root) { root.querySelectorAll("[data-iso]").forEach(el => el.onclick = e => { e.preventDefault(); showTab("map"); selectCountry(el.dataset.iso); }); }
function rapidRange(e) {
  const lo = Math.min(e.component.lo || Infinity, e.analogue.lo || Infinity), hi = Math.max(e.component.hi || 0, e.analogue.hi || 0);
  return `${money(lo)} – ${money(hi)}`;
}

// ------------------------------------------------------------------ panel: country
function selectCountry(iso, fly = true) {
  const c = S.site.countries[iso]; if (!c) return;
  S.iso = iso; restyle(); history.replaceState(null, "", "#" + iso);
  if (fly) { let lyr; S.L.countries.eachLayer(l => { if (l.feature.properties.iso3 === iso) lyr = l; }); if (lyr) S.map.flyToBounds(lyr.getBounds(), { padding: [30, 30], maxZoom: 6, duration: .7 }); }
  const news = S.news.filter(n => n.countries.includes(iso));
  const photos = news.filter(n => n.image).slice(0, 9);
  const g = c.grid || {}, ex = c.expected, f = c.financing, rd = c.readiness, w = c.wdi || {};
  const rapid = (S.site.rapid?.events || []).filter(e => e.iso3 === iso);
  const gdacs = (S.site.events || []).filter(e => e.countries.includes(iso) && e.ongoing);
  const outlook = (k, a, b) => (g[k] || []).map(s => `<tr><td>${esc(s.season)}</td><td class="n">${s[a]}%</td><td class="n">${s[b]}%</td></tr>`).join("");
  const small = (g.rain?.[0]?.cells || 0) < 8;
  $("#panel").innerHTML = `<button class="back" id="back">${t("← Regional view")}</button>
    <h2>${esc(cname(iso))} <span class="badge ${c.status}">${esc(t(ST_LABEL[c.status]))}</span></h2>
    ${c.headline ? `<p class="lead">${esc(c.headline)}</p>` : ""}
    <div class="stats"><div class="stat"><b>${w.pop ? (w.pop / 1e6).toFixed(1) + "M" : "–"}</b><span>${t("Population")} ${w.pop_year || ""}</span></div>
      <div class="stat"><b>${money(w.gdp)}</b><span>${t("GDP")} ${w.gdp_year || ""}</span></div>
      <div class="stat"><b>${fmtN(c.n_news)}</b><span>${t("News items")} (${fmtN(c.n_news_elnino)} El Niño)</span></div></div>
    ${rapid.map(e => `<div class="note"><b>${t("Rapid loss estimates")}: ${rapidRange(e)}</b> · ${esc(e.name)}, ${date(e.as_of)}. <a href="#" onclick="showTab('losses');return false">Method and detail →</a></div>`).join("")}
    <div class="sec">${t("Outlook")}</div>${c.pattern ? `<p class="small"><b>Typical El Niño pattern:</b> ${esc(c.pattern)}</p>` : ""}
    ${expectedText(iso)}
    ${g.rain ? `<table class="t"><tr><th>Season</th><th class="n">Area likely drier</th><th class="n">Area likely wetter</th></tr>${outlook("rain", "dry", "wet")}</table>
      <div class="small faint" style="margin:4px 0 8px">Share of land where NMME gives ≥ 40% to the below- or above-normal tercile${small ? " (country covers few 1° cells; read with care)" : ""}.</div>` : ""}
    ${g.temp ? `<table class="t"><tr><th>Season</th><th class="n">Likely warmer</th><th class="n">Likely colder</th></tr>${outlook("temp", "hot", "cold")}</table>` : ""}
    ${g.sst_max != null ? `<p class="small">Nearby sea, last 7 days: anomaly up to <b>${g.sst_max > 0 ? "+" : ""}${g.sst_max}°C</b> (mean ${g.sst_mean > 0 ? "+" : ""}${g.sst_mean}°C) within about 250 km of the coast.</p>` : ""}
    ${(c.declarations || []).length ? `<div class="sec">${t("Declarations")}</div>${c.declarations.map(d => `<div class="item"><b>${date(d.date)}</b> · ${esc(d.title)}<div class="meta">${src(d.source, d.url)}</div></div>`).join("")}` : ""}
    ${(c.impacts || []).length ? `<div class="sec">${t("Reported impacts")}</div>${c.impacts.slice().sort((a, b) => b.date.localeCompare(a.date)).map(i => `<div class="item">${hzTag(i.hazard)} <b>${esc(i.place || "")}</b> · <span class="faint">${date(i.date)}</span><br>${esc(i.text)}<div class="meta">${src(i.source, i.url)}</div></div>`).join("")}` : ""}
    ${(c.money_reported || []).length ? `<div class="sec">${t("Money reported so far")}</div>${c.money_reported.map(m => `<div class="item"><b>${m.usd != null ? (m.approx ? "~" : "") + money(m.usd) : m.ars ? "ARS " + fmtN(m.ars) : ""}</b> ${esc(m.item)} <span class="faint">(${esc(m.kind)})</span><div class="meta">${src(m.source, m.url)}</div></div>`).join("")}` : ""}
    ${gdacs.length ? `<div class="sec">${t("Active alerts (GDACS)")}</div>${gdacs.slice(0, 8).map(e => `<div class="item">${hzTag(e.type)} <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.name)}</a> · ${esc(e.alert)} · since ${date(e.from)}</div>`).join("")}` : ""}
    ${(f || (c.fin_events || []).length) ? `<div class="sec">${t("Pre-arranged financing")}</div>${finBlock(c)}` : ""}
    ${rd ? `<div class="sec">${t("Delivery-system readiness")}</div>${readyBlock(rd)}` : ""}
    ${(c.wb_projects || []).length ? `<div class="sec">${t("Active World Bank projects (relevant)")}</div>${c.wb_projects.slice(0, 10).map(p => `<div class="item small"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a> ${p.catddo ? '<span class="badge emergency">Cat DDO</span>' : ""}<div class="meta">${esc(p.id)} · ${money(p.usd)} · approved ${date(p.approved)} · closes ${date(p.closing)}</div></div>`).join("")}${c.wb_projects.length > 10 ? `<div class="small faint">+ ${c.wb_projects.length - 10} more (Response &amp; financing tab)</div>` : ""}` : ""}
    ${photos.length ? `<div class="sec">${t("Photos from the news")}</div><div class="photos">${photos.map(n => `<a href="${esc(n.link)}" target="_blank" rel="noopener" title="${esc(n.title)}"><img src="${esc(n.image)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"><span class="cap">${esc(n.source)} · ${date(n.date)}</span></a>`).join("")}</div><div class="small faint" style="margin-top:4px">Lead images of news articles, collected automatically and not reviewed unless marked. Rights remain with the publishers.</div>` : ""}
    ${news.length ? `<div class="sec">${t("Latest news")}</div>${news.slice(0, 12).map(n => `<div class="item small">${n.hazards.slice(0, 2).map(hzTag).join("")}<a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${esc(n.source)} · ${date(n.date)}${n.place ? " · " + esc(n.place) : ""}${n.elnino ? " · El Niño" : ""}</div></div>`).join("")}
      <a href="#" id="morenews" class="small">All ${fmtN(news.length)} items →</a>` : ""}`;
  $("#back").onclick = renderRegion;
  const mn = $("#morenews"); if (mn) mn.onclick = e => { e.preventDefault(); S.newsFilter = { iso }; showTab("news"); };
  $("#panel").scrollTop = 0;
}
function expectedText(iso) {
  const ex = S.site.countries[iso].expected;
  if (!ex || typeof ex !== "object") return "";
  const v = ex.strong_net_usd_bn, arrow = { up: "▲ losses likely higher", down: "▼ likely lower", hold: "● holds", later: "→ shifts to 2027", na: "" }[ex.revision] || "";
  return `<div class="item small"><b>Pre-season model, strong El Niño:</b> net ${v < 0 ? "loss" : "gain"} of ${money(Math.abs(v) * 1e9)} (Sept 2026). <b>${esc(arrow)}</b>: ${esc(ex.note)}</div>`;
}
function finBlock(c) {
  const f = c.financing || {};
  const row = (k, v) => v && v !== "—" ? `<tr><td>${k}</td><td>${esc(v)}</td></tr>` : "";
  return `<table class="t">${row("World Bank Cat DDO (US$m)", f.wb_catddo)}${row("World Bank RRO signed", f.wb_rro)}${row("IDB contingent credit (US$m)", f.idb_ccf)}${row("CAF contingent", f.caf)}${row("CCRIF SP", f.ccrif)}${row("Other", f.other)}</table>
    ${(c.fin_events || []).map(e => `<div class="item small"><b>${date(e.date)}</b> · ${esc(e.text)} ${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">source</a>` : ""}</div>`).join("")}
    <div class="small faint">Committed or approved amounts, not confirmed undrawn balances.</div>`;
}
function readyBlock(r) {
  const cell = (lbl, a, b) => `<tr><td>${lbl}</td><td><span class="rd ${esc(a)}">${esc(a)}</span></td><td>${esc(b)}</td></tr>`;
  return `<table class="t"><tr><th>System</th><th>Readiness</th><th>MDB-financed</th></tr>${cell("Disaster risk management", r.drm, r.drm_mdb)}${cell("Social protection", r.sp, r.sp_mdb)}${cell("Agriculture", r.agri, r.agri_mdb)}${cell("Water", r.water, r.water_mdb)}${cell("Energy", r.energy, r.energy_mdb)}</table>
    ${r.other && r.other !== "—" ? `<div class="small">${esc(r.other)}</div>` : ""}<div class="small faint">Assessment of national delivery systems, Sept 2026. Confidence: ${esc(r.confidence)}.</div>`;
}

// ------------------------------------------------------------------ Losses tab
function renderLosses() {
  const R = S.site.rapid, ex = S.site.expected, cs = S.site.countries;
  const maxv = Math.max(...R.events.map(e => Math.max(e.component.hi, e.analogue.hi || 0)));
  const bar = (lo, hi, col) => `<div class="track"><div class="rng" style="left:${100 * lo / maxv}%;width:${Math.max(.6, 100 * (hi - lo) / maxv)}%;background:${col}"></div></div>`;
  const uc = R.method.unit_costs_usd, an = R.method.analogue;
  const reported = [];
  Object.values(cs).forEach(c => (c.money_reported || []).forEach(m => reported.push({ ...m, iso3: c.iso3 })));
  const expRows = Object.entries(cs).filter(([, c]) => c.expected && typeof c.expected === "object").sort((a, b) => a[1].expected.strong_net_usd_bn - b[1].expected.strong_net_usd_bn);
  const emax = Math.max(...expRows.map(([, c]) => Math.abs(c.expected.strong_net_usd_bn)));
  $("#losses").innerHTML = `<h2>Losses: reported, rapid estimates and expected</h2>
  <p class="muted">Three different things, which should not be added together: (1) money already reported by governments, industry or media; (2) our rapid, indicative estimates for active floods; (3) pre-season model estimates of the net economic effect of the whole event. No government has yet published a damage and loss assessment.</p>
  <h3 style="margin-top:20px">1 · Rapid loss estimates for active floods</h3>
  <p class="small muted">Two independent methods. <b>A</b>: reported physical damage multiplied by unit costs (planning ranges, scaled by GDP per capita). <b>B</b>: loss per affected person in the ${esc(an.name)} (US$${fmtN(Math.round(an.loss_usd[0] / an.people))}–${fmtN(Math.round(an.loss_usd[1] / an.people))} per person at 2017 prices), scaled by GDP per capita. Method A captures only the items that have been counted; method B carries in everything a full event damaged, including roads, utilities and lost output. Read the gap between them as uncertainty, not error.</p>
  <div class="grid2">${R.events.map(e => `<div class="box"><h3>${esc(e.name)}</h3><div class="small faint">Counts as of ${date(e.as_of)} · <a data-iso="${e.iso3}" href="#">${esc(cname(e.iso3))} →</a></div>
    <div class="est"><div class="lbl">A · Reported damage × unit costs: <b>${money(e.component.lo)} – ${money(e.component.hi)}</b></div>${bar(e.component.lo, e.component.hi, "#2f6f9f")}</div>
    ${e.analogue.lo ? `<div class="est"><div class="lbl">B · Peru 2017 analogue, per affected person: <b>${money(e.analogue.lo)} – ${money(e.analogue.hi)}</b></div>${bar(e.analogue.lo, e.analogue.hi, "#b0782b")}</div>` : ""}
    ${e.gdp_share ? `<div class="small">Method A equals ${e.gdp_share[0]}–${e.gdp_share[1]}% of GDP.</div>` : ""}
    <details class="small"><summary>Inputs and components</summary><table class="t">${e.component.items.map(it => `<tr><td>${esc(it.item)}</td><td class="n">${Array.isArray(it.qty) ? fmtN(Math.round(it.qty[0])) + "–" + fmtN(Math.round(it.qty[1])) : fmtN(Math.round(it.qty))}</td><td class="n">${money(it.lo)}–${money(it.hi)}</td></tr>`).join("")}</table>
      <div>${e.displaced_note ? "Displaced: " + esc(e.displaced_note) + ". " : ""}${(e.reported_usd || []).map(r => `Also reported: ${esc(r.item)} ${money(r.usd)}. `).join("")}</div>
      <div><b>Not included:</b> ${esc(e.missing)}</div><div>Sources: ${(e.sources || []).map(s => src(s.title, s.url)).join("; ")}</div></details></div>`).join("")}</div>
  <details class="small" style="margin-top:10px"><summary>Unit-cost assumptions (US$, before scaling)</summary><table class="t" style="max-width:640px">
    <tr><td>Home destroyed (replacement)</td><td class="n">${fmtN(uc.home_destroyed[0])}–${fmtN(uc.home_destroyed[1])}</td></tr><tr><td>Home damaged (repair)</td><td class="n">${fmtN(uc.home_affected_repair[0])}–${fmtN(uc.home_affected_repair[1])}</td></tr>
    <tr><td>Bridge</td><td class="n">${fmtN(uc.bridge[0])}–${fmtN(uc.bridge[1])}</td></tr><tr><td>Road, per km</td><td class="n">${fmtN(uc.road_km[0])}–${fmtN(uc.road_km[1])}</td></tr>
    <tr><td>Crops lost, per ha</td><td class="n">${fmtN(uc.crop_ha_lost[0])}–${fmtN(uc.crop_ha_lost[1])}</td></tr><tr><td>Emergency response, per displaced person</td><td class="n">${fmtN(uc.displaced_person_response[0])}–${fmtN(uc.displaced_person_response[1])}</td></tr></table>
    <p>Scaling: ${esc(uc._scaling)}. Analogue: ${src(an.loss_source, an.loss_url)}; affected population ${src(an.people_source, an.people_url)}. These are planning assumptions until national unit costs or a PDNA are available.</p></details>

  <h3 style="margin-top:26px">2 · Money reported so far</h3>
  <table class="t"><tr><th>Country</th><th>Item</th><th>Type</th><th class="n">Amount</th><th>Source</th></tr>
  ${reported.map(m => `<tr><td>${esc(cname(m.iso3))}</td><td>${esc(m.item)}</td><td>${esc(m.kind)}</td><td class="n">${m.usd != null ? (m.approx ? "~" : "") + money(m.usd) : m.ars ? "ARS " + fmtN(m.ars) : "–"}</td><td>${src(m.source, m.url)}</td></tr>`).join("")}</table>
  <p class="small faint">Types: loss = reported damage or lost output; projection = official or industry projection; response = money committed to the response; indicator = trade or output data.</p>

  <h3 style="margin-top:26px">3 · Expected net economic impact (pre-season model)</h3>
  <p class="small muted">${esc(ex._note)}</p>
  <table class="t" style="max-width:560px"><tr><th>Scenario</th><th class="n">Regional net, US$bn</th></tr>
  ${[["Weak", "weak"], ["Moderate", "moderate"], ["Strong", "strong"], ["Very strong", "very_strong"]].map(([l, k]) => `<tr><td>${l}</td><td class="n">${ex.regional[k]}</td></tr>`).join("")}</table>
  <div style="margin-top:12px">${expRows.map(([iso, c]) => { const v = c.expected.strong_net_usd_bn, w = 45 * Math.abs(v) / emax; return `<div style="display:grid;grid-template-columns:120px 1fr 110px;align-items:center;gap:8px;font-size:13px;margin:2px 0">
     <a data-iso="${iso}" href="#">${esc(cname(iso))}</a><div style="position:relative;height:14px;background:#f0f2f4;border-radius:3px"><div style="position:absolute;top:0;height:14px;${v < 0 ? `right:50%;width:${w}%;background:#c9483e` : `left:50%;width:${w}%;background:#3f8f5a`};border-radius:3px"></div><div style="position:absolute;left:50%;top:-2px;bottom:-2px;border-left:1px solid #8a96a3"></div></div>
     <span>${v > 0 ? "+" : ""}${v} <span class="faint">${{ up: "▲", down: "▼", hold: "●", later: "→", na: "" }[c.expected.revision]}</span></span></div>`; }).join("")}</div>
  <p class="small faint">▲ losses likely higher than modelled · ▼ lower (or gain smaller) · ● holds · → shifts into 2027 (November 2026 review). Red = net loss, green = net gain.</p>`;
  bindIsoLinks($("#losses"));
}

// ------------------------------------------------------------------ Finance tab
function renderFinance() {
  const cs = S.site.countries, rows = Object.values(cs).filter(c => c.financing).sort((a, b) => cname(a.iso3).localeCompare(cname(b.iso3)));
  const evs = []; Object.values(cs).forEach(c => (c.fin_events || []).forEach(e => evs.push(e))); evs.sort((a, b) => b.date.localeCompare(a.date));
  const proj = []; Object.values(cs).forEach(c => (c.wb_projects || []).forEach(p => proj.push({ ...p, iso3: c.iso3 })));
  const drm = proj.filter(p => p.drm || p.catddo).sort((a, b) => (b.catddo - a.catddo) || b.approved.localeCompare(a.approved));
  const rdRows = Object.values(cs).filter(c => c.readiness).sort((a, b) => cname(a.iso3).localeCompare(cname(b.iso3)));
  const rc = v => `<td><span class="rd ${esc(v)}">${esc(v)}</span></td>`;
  $("#finance").innerHTML = `<h2>Response and financing</h2>
  <p class="muted">${esc(S.site.financing_note)}</p>
  <h3 style="margin-top:18px">Latest moves</h3>${evs.map(e => `<div class="item"><b>${date(e.date)}</b> · <a data-iso="${e.iso3}" href="#">${esc(cname(e.iso3))}</a> · <span class="faint">${esc(e.kind)}</span><br>${esc(e.text)} ${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">source</a>` : ""}</div>`).join("")}
  <h3 style="margin-top:22px">Pre-arranged instruments by country</h3>
  <div style="overflow:auto"><table class="t"><tr><th>Country</th><th>World Bank Cat DDO (US$m)</th><th>WB RRO</th><th>IDB contingent credit (US$m)</th><th>CAF contingent</th><th>CCRIF SP</th><th>Other</th></tr>
  ${rows.map(c => { const f = c.financing; return `<tr><td><a data-iso="${c.iso3}" href="#">${esc(cname(c.iso3))}</a></td><td>${esc(f.wb_catddo)}</td><td>${esc(f.wb_rro)}</td><td>${esc(f.idb_ccf)}</td><td>${esc(f.caf)}</td><td>${esc(f.ccrif)}</td><td>${esc(f.other)}</td></tr>`; }).join("")}</table></div>
  <p class="small faint">CCRIF SP has no drought product (perils: tropical cyclone, excess rainfall, earthquake). Cat DDOs are capped at the lesser of 0.5% of GDP or US$1bn, and several are triggered by an emergency declaration, which in a slow-onset drought often comes late.</p>
  <h3 style="margin-top:22px">Readiness of national delivery systems (Sept 2026)</h3>
  <div style="overflow:auto"><table class="t"><tr><th>Country</th><th>Disaster risk mgmt</th><th>Social protection</th><th>Agriculture</th><th>Water</th><th>Energy</th><th>Other mechanism</th></tr>
  ${rdRows.map(c => { const r = c.readiness; return `<tr><td><a data-iso="${c.iso3}" href="#">${esc(cname(c.iso3))}</a></td>${rc(r.drm)}${rc(r.sp)}${rc(r.agri)}${rc(r.water)}${rc(r.energy)}<td class="small">${esc(r.other)}</td></tr>`; }).join("")}</table></div>
  <h3 style="margin-top:22px">Active World Bank projects with disaster, resilience or emergency focus (${drm.length})</h3>
  <p class="small muted">From the World Bank Projects API, refreshed automatically. Many investment projects also carry a Contingent Emergency Response Component (CERC), which the API does not flag; check project documents. Full list of relevant active projects: ${fmtN(proj.length)}.</p>
  <div style="overflow:auto;max-height:520px"><table class="t"><tr><th>Country</th><th>Project</th><th class="n">Commitment</th><th>Approved</th><th>Closes</th></tr>
  ${drm.map(p => `<tr><td>${esc(cname(p.iso3))}</td><td><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a> ${p.catddo ? '<span class="badge emergency">Cat DDO</span>' : ""}<div class="faint">${esc(p.id)}</div></td><td class="n">${money(p.usd)}</td><td>${date(p.approved)}</td><td>${date(p.closing)}</td></tr>`).join("")}</table></div>`;
  bindIsoLinks($("#finance"));
}

// ------------------------------------------------------------------ News tab
function renderNews() {
  const f = S.newsFilter || {};
  const isos = [...new Set(S.news.flatMap(n => n.countries))].sort((a, b) => cname(a).localeCompare(cname(b)));
  const hz = Object.keys(HZ).filter(h => S.news.some(n => n.hazards.includes(h)));
  $("#news").innerHTML = `<h2>${t("News & photos")}</h2>
   <p class="small muted">Collected automatically every few hours from Google News in Spanish, Portuguese, English and French, filtered for El Niño and hazard terms, and geolocated from place names in the headline. Items are not verified; verified impacts are in the country pages.</p>
   <div class="filters"><select id="f-iso"><option value="">${t("All countries")}</option>${isos.map(i => `<option value="${i}" ${f.iso === i ? "selected" : ""}>${esc(cname(i))}</option>`).join("")}</select>
     <select id="f-hz"><option value="">${t("All hazards")}</option>${hz.map(h => `<option value="${h}" ${f.hz === h ? "selected" : ""}>${esc(S.lang === "es" ? HZ_ES[h] : h)}</option>`).join("")}</select>
     <label><input type="checkbox" id="f-en" ${f.en ? "checked" : ""}> ${t("Mentions El Niño only")}</label>
     <label><input type="checkbox" id="f-ph" ${f.ph ? "checked" : ""}> ${t("With photos only")}</label>
     <input id="f-q" placeholder="${t("Search")}" value="${esc(f.q || "")}"><span id="f-n" class="faint"></span></div><div class="newsgrid" id="ng"></div>`;
  const draw = () => {
    const F = S.newsFilter = { iso: $("#f-iso").value, hz: $("#f-hz").value, en: $("#f-en").checked, ph: $("#f-ph").checked, q: $("#f-q").value.trim().toLowerCase() };
    const list = S.news.filter(n => (!F.iso || n.countries.includes(F.iso)) && (!F.hz || n.hazards.includes(F.hz)) && (!F.en || n.elnino) && (!F.ph || n.image) && (!F.q || n.title.toLowerCase().includes(F.q)));
    $("#f-n").textContent = `${fmtN(list.length)} ${t("items")}`;
    $("#ng").innerHTML = list.slice(0, 240).map(n => `<div class="nc">${n.image ? `<a class="im" href="${esc(n.link)}" target="_blank" rel="noopener" style="background-image:url('${esc(n.image).replace(/'/g, "%27")}')"></a>` : ""}
      <div class="bd">${n.hazards.slice(0, 3).map(hzTag).join("")}<br><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a>
      <div class="meta">${esc(n.countries.map(cname).join(", "))} · ${esc(n.source)} · ${date(n.date)}${n.place ? " · " + esc(n.place) : ""}${n.elnino ? " · El Niño" : ""}</div></div></div>`).join("") + (list.length > 240 ? `<div class="faint">Showing 240 of ${fmtN(list.length)}; narrow the filters.</div>` : "");
  };
  ["#f-iso", "#f-hz", "#f-en", "#f-ph"].forEach(s => $(s).onchange = draw); $("#f-q").oninput = draw; draw();
}

// ------------------------------------------------------------------ About tab
function renderAbout() {
  const g = S.site.grids.layers;
  $("#about").innerHTML = `<h2>Methods and sources</h2>
  <div class="note"><b>Preliminary and unofficial.</b> A living situational-awareness page compiled from public sources: NOAA, NASA, GDACS, the World Bank, national agencies and the media. It is not a formal damage or risk assessment and is not a product of any government, the World Bank, the IDB or any other institution. Figures change daily; always check the linked source before using a number.</div>
  <div class="grid2"><div class="box"><h3>What updates automatically</h3><table class="t">
   <tr><td>Weekly Niño indices, ONI and RONI, CPC ENSO discussion</td><td>every 3 h</td><td><a href="https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml" target="_blank">NOAA CPC</a></td></tr>
   <tr><td>Disaster alerts (flood, drought, cyclone, wildfire)</td><td>every 3 h</td><td><a href="https://www.gdacs.org" target="_blank">GDACS</a></td></tr>
   <tr><td>News, publisher links and lead images; geolocation with GeoNames</td><td>every 3 h</td><td>Google News RSS; <a href="https://www.geonames.org" target="_blank">GeoNames</a></td></tr>
   <tr><td>Sea-surface temperature anomaly, 7-day mean</td><td>daily</td><td>${src(g.sst?.source, g.sst?.url)}</td></tr>
   <tr><td>Seasonal rainfall and temperature outlooks (3 seasons)</td><td>daily (new run monthly)</td><td>${src(g.rain?.source, g.rain?.url)}</td></tr>
   <tr><td>Active World Bank projects</td><td>daily</td><td><a href="https://search.worldbank.org/api/v3/projects" target="_blank">World Bank Projects API</a></td></tr>
   <tr><td>Flood water (VIIRS 3-day), rain rate (IMERG), soil moisture (SMAP)</td><td>live in your browser</td><td><a href="https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api" target="_blank">NASA GIBS</a></td></tr>
   <tr><td>Coral bleaching alert area</td><td>live in your browser</td><td><a href="https://coralreefwatch.noaa.gov" target="_blank">NOAA Coral Reef Watch</a></td></tr></table></div>
  <div class="box"><h3>What is curated by hand</h3><p class="small">Country status, declarations, verified impacts and money reported (each with its source), regional highlights, the inputs to the rapid loss estimates, and the financing tables. Country status: <b>emergency</b> = a formal emergency or disaster declaration linked to El Niño is in force (national, or state-level in Brazil); <b>impacts</b> = impacts reported without a national declaration; <b>watch</b> = outlook only.</p>
   <h3>Expected losses</h3><p class="small">${esc(S.site.expected._note)}</p>
   <h3>Rapid loss estimates</h3><p class="small">${esc(S.site.rapid.method._note)}</p></div></div>
  <div class="box" style="margin-top:16px"><h3>Boundaries</h3><p class="small">World Bank Official Boundaries (admin 0, 10 m). The boundaries, colours, denominations and any other information shown on these maps do not imply any judgement on the legal status of any territory, or any endorsement or acceptance of such boundaries. Falkland Islands (UK)/Islas Malvinas shown in grey.</p>
   <h3>Images</h3><p class="small">Photos are the lead images of news articles, shown with a link to the publisher; rights remain with the publishers. Generic or mismatched images are removed when reviewed.</p>
   <h3>Data files</h3><p class="small">Everything on this page is in the public repository as JSON: <code>data/site.json</code>, <code>data/news.json</code>, <code>data/events.json</code>, <code>data/enso.json</code>, <code>data/grids/</code>.</p></div>`;
}
