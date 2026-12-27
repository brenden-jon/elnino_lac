/* Situation report: region or one country, built in the browser from the same data as the tracker, printed to PDF. */
const LANG = (() => { const q = new URLSearchParams(location.search).get("lang"); let v = ["en", "es"].includes(q) ? q : null; try { v ||= localStorage.getItem("lang"); if (v) localStorage.setItem("lang", v); } catch (e) { } return v === "es" ? "es" : "en"; })();
const LOC_SKIP = new Set(["url", "link", "id", "iso3", "status", "kind", "hazard", "name_en", "name_es", "i18n_es", "wb_projects", "grids", "enso", "floods", "drought", "focus", "readiness"]);
function localize(o, M, top = true) {
  if (typeof o === "string") return M[o.trim()] ?? o;
  if (Array.isArray(o)) return o.map(x => localize(x, M, false));
  if (o && typeof o === "object") { const r = {}; for (const k in o) { if (k.endsWith("_es") && k !== "name_es") continue; const v = o[k]; r[k] = o[k + "_es"] != null ? o[k + "_es"] : LOC_SKIP.has(k) || (top && k === "events") ? v : localize(v, M, false); } return r; }
  return o;
}
/* readiness keeps its English values (they are CSS classes); show them translated */
const trd = v => LANG === "es" ? (SITE_EN?.i18n_es?.[String(v ?? "").trim()] ?? T(v)) : v;
const ES = {
 "already drawn": "ya desembolsado",
 "Pre-impact risk model (October 2026)": "Modelo de riesgo previo al impacto (octubre de 2026)", "expected damage and loss": "daños y pérdidas esperados", "of GDP": "del PIB", "median": "mediana", "Damage to assets": "Daños a activos", "lost flows": "flujos perdidos", "largest sectors": "sectores principales", "agriculture": "agricultura", "infrastructure": "infraestructura", "productive": "sectores productivos", "property": "vivienda y propiedad", "other": "otros", "expected damage and loss (pre-impact model)": "daños y pérdidas esperados (modelo previo al impacto)", "Expected damage and loss (pre-impact risk model)": "Daños y pérdidas esperados (modelo de riesgo previo al impacto)", "Expected": "Esperado", "% of GDP": "% del PIB", "Region": "Región", "Countries under US$300m expected are not listed.": "No se listan los países con menos de US$300 millones esperados.",
 "Whole region": "Toda la región", "Emergency declared": "Emergencia declarada", "Impacts reported": "Impactos reportados", "Watch": "Vigilancia",
 "deaths": "muertes", "people affected": "personas afectadas", "families affected": "familias afectadas", "displaced or evacuated": "desplazados o evacuados", "homes damaged": "viviendas dañadas", "ha of crops hit": "ha de cultivos afectadas", "in food crisis (IPC 3+)": "en crisis alimentaria (CIF 3+)",
 "Latin America and the Caribbean": "América Latina y el Caribe", "Situation report": "Informe de situación", "Information as of": "Información al", "data built": "datos generados", "flood products": "productos de inundación",
 "DISC": "<b>Producto en elaboración, no finalizado. No oficial y sin confirmar: la información puede ser incorrecta o incompleta.</b> Este informe se compiló automáticamente a partir de fuentes públicas y notas curadas, y se investigó y redactó con ayuda de herramientas de inteligencia artificial. Las cifras no han sido verificadas por los gobiernos ni por las organizaciones citadas, pueden cambiar rápidamente y pueden contener errores. <b>Puede faltar información interna del Banco Mundial (por ejemplo, operaciones en preparación, estado de desembolsos o evaluaciones de los equipos).</b> No es un documento oficial del Banco Mundial ni representa sus opiniones. Verifique las fuentes numeradas antes de usar cualquier cifra.",
 "NOTE_SRC": "Los títulos de noticias y documentos citados se muestran en su idioma original.",
 "Sources": "Fuentes", "Generated": "Generado", "from the El Niño 2026–27 LAC impact tracker": "con el monitor de impactos de El Niño 2026–27 en ALC", "Preliminary and unofficial.": "Preliminar y no oficial.",
 "Flood situation": "Situación de inundación", "Forecast": "Pronóstico", "River gauge": "Estación fluvial", "River": "Río", "Level (m)": "Nivel (m)", "Change, 24 h": "Cambio, 24 h", "Record (m)": "Récord (m)", "Date": "Fecha",
 "Impacts": "Impactos", "No verified impacts recorded.": "No hay impactos verificados registrados.", "Economic losses": "Pérdidas económicas", "No loss figures available.": "No hay cifras de pérdidas.",
 "Assessments by other organizations": "Evaluaciones de otras organizaciones", "(as reported in the press)": "(según la prensa)",
 "Government response": "Respuesta del gobierno", "No emergency declaration recorded.": "No hay declaratoria de emergencia registrada.", "Financing and response moves": "Medidas de financiamiento y respuesta",
 "World Bank and other pre-arranged financing": "Financiamiento preacordado del Banco Mundial y otros", "Committed or approved amounts, not confirmed undrawn balances.": "Montos comprometidos o aprobados, no saldos disponibles confirmados.",
 "Response options": "Opciones de respuesta", "Readiness of national delivery systems (September 2026 assessment)": "Preparación de los sistemas nacionales de entrega (evaluación de septiembre de 2026)", "System": "Sistema", "Readiness": "Preparación", "MDB-financed": "Financiado por BMD",
 "Disaster risk management": "Gestión del riesgo de desastres", "Social protection": "Protección social", "Agriculture": "Agricultura", "Water": "Agua", "Energy": "Energía",
 "Active World Bank projects": "Proyectos activos del Banco Mundial", "Project": "Proyecto", "Tags": "Etiquetas", "Commitment": "Compromiso", "Closes": "Cierre",
 "From the World Bank Projects API. Contingent Emergency Response Components (CERCs) are not flagged there; check project documents.": "Según la API de proyectos del Banco Mundial. Los componentes de respuesta a emergencias (CERC) no se identifican allí; revise los documentos del proyecto.",
 "Policy assessment: opportunities and gaps": "Evaluación de políticas: oportunidades y brechas", "Opportunities": "Oportunidades", "Gaps": "Brechas", "None identified.": "Ninguna identificada.",
 "El Niño state": "Estado de El Niño", "Status": "Estado", "main hazards": "amenazas principales", "Highlights": "Puntos destacados", "Country situation": "Situación por país", "Country": "País", "Deaths": "Muertes", "People affected": "Personas afectadas", "Situation": "Situación", "On watch": "En vigilancia",
 "Government response: recent declarations": "Respuesta de los gobiernos: declaratorias recientes", "Financing moves": "Medidas de financiamiento", "World Bank contingent instruments": "Instrumentos contingentes del Banco Mundial",
 "Rapid Response Option": "Opción de Respuesta Rápida", "Other pre-arranged": "Otros preacordados", "What we don't know yet": "Lo que aún no sabemos",
 "countries with an emergency declared": "países con emergencia declarada", "deaths reported (official counts, partial)": "muertes reportadas (cifras oficiales, parciales)", "expected net impact, strong El Niño (pre-season model)": "impacto neto esperado, El Niño fuerte (modelo previo)",
 "Back to the tracker": "Volver al monitor", "Report for": "Informe de", "Download PDF": "Descargar PDF", "Opens your browser's print dialog: choose \"Save as PDF\".": "Abre el diálogo de impresión: elija \"Guardar como PDF\".",
 "Loading the latest data…": "Cargando los datos más recientes…", "Gauge readings in metres at the gauge, not depth": "Lecturas en metros en la regla, no profundidad", "Red: at or above the record.": "Rojo: en o sobre el récord.",
 "No information on pre-arranged instruments.": "Sin información sobre instrumentos preacordados.",
 "Map: flood water seen by satellite radar (red, darker = more recent), where people live (brown), river gauges (m; dark red = at record) and verified impacts (!).": "Mapa: agua de inundación detectada por radar satelital (rojo; más oscuro = más reciente), dónde vive la gente (marrón), estaciones fluviales (m; rojo oscuro = récord) e impactos verificados (!).",
 "Map: verified impacts (!) and news reports located in the country.": "Mapa: impactos verificados (!) y noticias ubicadas en el país.",
 "Map: country status (red = emergency declared, orange = impacts reported, grey = watch) and verified impacts (!).": "Mapa: estado por país (rojo = emergencia declarada, naranja = impactos reportados, gris = vigilancia) e impactos verificados (!).",
 "Map data": "Datos del mapa", "At a glance": "En síntesis", "Flood": "Inundación", "of flood water mapped": "de agua de inundación cartografiada", "people live in the flooded area": "personas viven en la zona inundada", "of": "de", "river gauges at a record level": "estaciones fluviales en nivel récord", "still rising": "aún subiendo",
 "Rapid loss estimate": "Estimación rápida de pérdidas", "indicative": "indicativa", "Latest declaration": "Última declaratoria", "World Bank contingent financing": "Financiamiento contingente del Banco Mundial", "none in place": "ninguno vigente", "other lines": "otras líneas", "Options to consider": "Opciones a considerar",
 "deaths reported": "muertes reportadas", "Main hotspots": "Principales focos", "countries hold an effective or approved World Bank Cat DDO": "países tienen un Cat DDO del Banco Mundial vigente o aprobado", "emergency countries without World Bank contingent financing": "países en emergencia sin financiamiento contingente del Banco Mundial"
};
const T = s => LANG === "es" && ES[s] ? ES[s] : s;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtN = v => v == null ? "–" : Number(v).toLocaleString(LANG === "es" ? "es" : "en-US");
const compact = v => v == null ? "–" : v >= 1e6 ? (v / 1e6).toLocaleString(LANG === "es" ? "es" : "en-US", { maximumFractionDigits: v >= 1e7 ? 0 : 1 }) + (LANG === "es" ? " millones" : " million") : v >= 1e4 ? fmtN(Math.round(v / 1e3) * 1e3) : fmtN(v);
const money = v => { if (v == null || isNaN(v)) return "–"; const a = Math.abs(v), s = v < 0 ? "−" : ""; return a >= 1e9 ? `${s}US$${(a / 1e9).toFixed(a >= 1e10 ? 0 : 1)}bn` : a >= 1e6 ? `${s}US$${Math.round(a / 1e6)}m` : `${s}US$${fmtN(Math.round(a))}`; };
const date = s => { if (!s) return ""; const d = new Date(s.length <= 10 ? s + "T12:00:00Z" : s); return d.toLocaleDateString(LANG === "es" ? "es" : "en-GB", { day: "numeric", month: "short", year: "numeric" }); };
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
const HZE = { flood: "inundación", drought: "sequía", fisheries: "pesca", marine: "mar", energy: "energía", canal: "canal", food: "alimentos", health: "salud", fire: "incendio", heat: "calor", cyclone: "ciclón", landslide: "deslizamiento", storm: "tormenta", coral: "corales", agriculture: "agricultura", water: "agua" };
const hzN = h => LANG === "es" ? (HZE[h] || h) : h;
const KINDE = { loss: "pérdida", projection: "proyección", response: "respuesta", indicator: "indicador", context: "contexto", government: "gobierno", trigger: "detonante" };
const kindN = k => LANG === "es" ? (KINDE[k] || k) : k;
const has = v => v && !/^(none|no|n\/a|ninguno|ninguna)\b|^[—–-]*$/i.test(String(v).trim());
const ST0 = { emergency: "Emergency declared", impacts: "Impacts reported", watch: "Watch" };
const ST_LABEL = new Proxy(ST0, { get: (o, k) => T(o[k]) });
const TERR = ["ABW", "CUW", "SXM", "MAF", "AIA", "MSR", "VGB", "VIR", "CYM", "TCA", "BLM", "BES", "GLP", "MTQ", "GUF"];
const KF0 = { deaths: "deaths", affected: "people affected", families: "families affected", displaced: "displaced or evacuated", homes: "homes damaged", crop_ha: "ha of crops hit", ipc3: "in food crisis (IPC 3+)" };
const KF = new Proxy(KF0, { get: (o, k) => typeof k === "string" && o[k] ? T(o[k]) : o[k] });

let SITE, SITE_EN, SRC, NEWS, GEO, MAP;
const cite = (label, url) => { if (!url) return label ? ` <span class="meta">(${esc(label)})</span>` : ""; let i = SRC.findIndex(s => s.url === url); if (i < 0) { SRC.push({ label: label || url, url }); i = SRC.length - 1; } return `<sup>[${i + 1}]</sup>`; };
const rLo = e => Math.min(e.component.lo ?? Infinity, e.analogue.lo ?? Infinity), rHi = e => Math.max(e.component.hi || 0, e.analogue.hi || 0);

(async function () {
  [SITE, NEWS, GEO] = await Promise.all(["data/site.json", "data/news.json", "data/geo/countries.geojson"].map(u => fetch(u, { cache: "no-cache" }).then(r => r.json())));
  NEWS = NEWS.items || []; SITE_EN = SITE; if (LANG === "es") SITE = localize(SITE, SITE.i18n_es || {});
  const cs = Object.values(SITE.countries).filter(c => !TERR.includes(c.iso3)).sort((a, b) => a.name_en.localeCompare(b.name_en));
  const rank = { emergency: 0, impacts: 1, watch: 2 };
  $("#rscope").innerHTML = `<option value="">${T("Whole region")}</option>` + ["emergency", "impacts", "watch"].map(st => `<optgroup label="${ST_LABEL[st]}">${cs.filter(c => c.status === st).map(c => `<option value="${c.iso3}">${esc(LANG === "es" ? c.name_es : c.name_en)}</option>`).join("")}</optgroup>`).join("");
  const iso = (location.hash.slice(1) || "").toUpperCase();
  $("#rscope").value = SITE.countries[iso] ? iso : "";
  $("#rscope").onchange = () => { location.hash = $("#rscope").value; };
  window.addEventListener("hashchange", render);
  $("#pdf").onclick = () => window.print();
  document.documentElement.lang = LANG;
  document.querySelectorAll("[data-t]").forEach(el => el.textContent = T(el.dataset.t));
  $("#backlink").textContent = "← " + T("Back to the tracker");
  render();
})().catch(e => { $("#report").innerHTML = `<p>Could not load the data: ${esc(e.message)}</p>`; });

async function render() {
  SRC = [];
  const iso = (location.hash.slice(1) || "").toUpperCase(), c = SITE.countries[iso];
  $("#rscope").value = c ? iso : "";
  $("#backlink").href = "./?lang=" + LANG + (c ? "#" + iso : "");
  let F = null;
  if (c && c.floods) { try { F = await (await fetch(`data/floods/${iso}.json`, { cache: "no-cache" })).json(); } catch (e) { } }
  const name = c ? (LANG === "es" ? c.name_es : c.name_en) : T("Latin America and the Caribbean");
  document.title = `El Niño 2026–27 · ${T("Situation report")} · ${name} · ${date(SITE.built)}`;
  const body = c ? countryReport(c, F) : regionReport();
  $("#report").innerHTML = `
    <div class="meta">El Niño 2026–27 · ${T("Situation report")}</div>
    <h1>${esc(name)}</h1>
    <div class="meta">${T("Information as of")} <b>${date(SITE.built)}</b> (${T("data built")} ${esc(SITE.built.replace("T", " "))} UTC)${c && F ? ` · ${T("flood products")} ${esc(F.updated.replace("T", " "))}` : ""}</div>
    <div class="disc">${LANG === "es" ? ES.DISC + " " + ES.NOTE_SRC : `<b>Work in progress, not a finalized product. Unofficial and unconfirmed: information may be incorrect or incomplete.</b> This report was compiled automatically from public sources and curated notes, and was researched and written with the help of AI tools. Figures have not been verified by governments or the organizations named, can change quickly and may contain errors. <b>Internal World Bank information (for example pipeline operations, disbursement status or team assessments) may be missing.</b> It is not an official World Bank document and does not represent the views of the World Bank. Check the numbered sources before using any figure.`}</div>
    ${body}
    <h2>${T("Sources")}</h2><ol class="src">${SRC.map(s => `<li>${esc(s.label)}: <a href="${esc(s.url)}">${esc(s.url)}</a></li>`).join("")}</ol>
    <div class="foot">${T("Map data")}: © Esri, OpenStreetMap contributors; World Bank Official Boundaries; Copernicus GFM; WorldPop. ${T("Generated")} ${date(new Date().toISOString())} ${T("from the El Niño 2026–27 LAC impact tracker")} (${esc(location.origin + location.pathname.replace(/report\.html$/, ""))}). ${T("Preliminary and unofficial.")}</div>`;
  drawMap(c, F);
}

function ensoPara() {
  const e = SITE.enso, w = (e.weekly || []).at(-1) || {}, r = (e.roni_last || []).at(-1) || {};
  if (LANG === "es") return `<p><b>${esc(cpcStatusEs(e.cpc?.status))}.</b> Índice Oceánico de El Niño Relativo (RONI) ${esc(r.season || "")} ${r.year || ""}: +${r.anom ?? "–"}°C; Niño-3.4 ${w.nino34 > 0 ? "+" : ""}${w.nino34 ?? "–"}°C y Niño-1+2 (frente a Perú y Ecuador) ${w.nino12 > 0 ? "+" : ""}${w.nino12 ?? "–"}°C en la semana del ${date(w.week)}. Perspectiva de la NOAA: ${esc(cpcSummaryEs(e.cpc?.summary))}${cite("NOAA CPC ENSO discussion, " + (e.cpc?.issued || ""), e.cpc?.url)}</p>`;
  return `<p><b>${esc(e.cpc?.status || "")}.</b> Relative Oceanic Niño Index ${esc(r.season || "")} ${r.year || ""}: +${r.anom ?? "–"}°C; Niño-3.4 ${w.nino34 > 0 ? "+" : ""}${w.nino34 ?? "–"}°C and Niño-1+2 (off Peru and Ecuador) ${w.nino12 > 0 ? "+" : ""}${w.nino12 ?? "–"}°C in the week of ${date(w.week)}. NOAA outlook: ${esc(e.cpc?.summary || "")}${cite("NOAA CPC ENSO discussion, " + (e.cpc?.issued || ""), e.cpc?.url)}</p>`;
}
function kfLine(c) {
  const kf = c.kf || {}, ks = Object.keys(KF).filter(k => kf[k]);
  return ks.length ? `<div class="kpis">${ks.slice(0, 4).map(k => `<div><b>${k === "deaths" ? fmtN(kf[k].v) : compact(kf[k].v)}</b><span>${KF[k]}, ${date(kf[k].date)}${cite(kf[k].source, kf[k].url)}</span></div>`).join("")}</div>` : "";
}
function instTable(f) {
  if (!f) return `<p class='meta'>${T("No information on pre-arranged instruments.")}</p>`;
  return `<table>${[["World Bank Cat DDO (US$m)", f.wb_catddo], ["World Bank Rapid Response Option", f.wb_rro], ["IDB contingent credit (US$m)", f.idb_ccf], ["CAF contingent", f.caf], ["CCRIF", f.ccrif], ["Other", f.other]].map(([l, v]) => `<tr><td>${l}</td><td>${esc(v || "—")}</td></tr>`).join("")}</table>`;
}
function policy(p) {
  if (!p) return "";
  const li = x => `<li>${esc(x.t)}${x.url ? cite(x.s, x.url) : ` <span class="meta">(${esc(x.s)})</span>`}</li>`;
  return `<h2>${T("Policy assessment: opportunities and gaps")}</h2>${p.summary ? `<p><b>${esc(p.summary)}</b></p>` : ""}
    <div class="two"><div><h3>${T("Opportunities")}</h3><ul>${(p.opportunities || []).map(li).join("") || `<li>${T("None identified.")}</li>`}</ul></div><div><h3>${T("Gaps")}</h3><ul>${(p.gaps || []).map(li).join("") || `<li>${T("None identified.")}</li>`}</ul></div></div>`;
}
function assessments(iso) {
  const A = (SITE.assessments || []).filter(a => iso ? a.countries.includes(iso) : true).sort((a, b) => b.date.localeCompare(a.date));
  return A.length ? `<h2>${T("Assessments by other organizations")}</h2><ul>${A.map(a => `<li><b>${esc(a.org)}</b>, ${date(a.date)}${a.figure ? `: <b>${esc(a.figure)}</b>` : ""}. ${esc(a.text)}${a.basis === "secondary" ? " " + T("(as reported in the press)") : ""}${cite(a.org + ", " + a.title, a.url)}</li>`).join("")}</ul>` : "";
}

function countryReport(c, F) {
  const iso = c.iso3, imps = (c.impacts || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  const decl = (c.declarations || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  const fev = (c.fin_events || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  const rapid = (SITE.rapid?.events || []).filter(e => e.iso3 === iso), ex = c.expected;
  const losses = (c.money_reported || []).filter(m => m.kind === "loss" && (m.usd != null || m.local)).sort((a, b) => (b.usd || 0) - (a.usd || 0));
  const proj = (c.wb_projects || []).slice().sort((a, b) => (b.catddo - a.catddo) || (b.drm - a.drm) || ((b.sp || 0) - (a.sp || 0)) || (b.usd - a.usd));
  const ro = c.response_options || [];
  let flood = "";
  if (F) {
    const o = F.observed, x = F.exposure, G = (F.gauges?.stations || []).filter(s => s.level != null && s.lat != null);
    const top = G.sort((a, b) => (b.level / (b.max || 99)) - (a.level / (a.max || 99))).slice(0, 8);
    flood = `<h2>${T("Flood situation")}</h2>
      <p>${o ? (LANG === "es" ? `El radar satelital (Copernicus Global Flood Monitoring, Sentinel-1) cartografió unos <b>${fmtN(o.area_km2)} km²</b> de agua de inundación en los últimos ${o.days} días${cite("Copernicus GFM", o.url)}.` : `Satellite radar (Copernicus Global Flood Monitoring, Sentinel-1) mapped about <b>${fmtN(o.area_km2)} km²</b> of flood water over the last ${o.days} days${cite("Copernicus GFM", o.url)}.`) : ""}
      ${x ? (LANG === "es" ? ` Entre <b>${compact(x.lo)}</b> y <b>${compact(x.hi)}</b> personas viven en la zona inundada cartografiada (WorldPop 2020${cite("WorldPop", x.url)}; la cifra baja cuenta solo la parte inundada de cada celda de 1 km).` : ` Between <b>${compact(x.lo)}</b> and <b>${compact(x.hi)}</b> people live in the mapped flood area (WorldPop 2020${cite("WorldPop", x.url)}; the low figure counts only the flooded share of each 1 km cell).`) : ""}
      ${F.localities ? (LANG === "es" ? ` ${fmtN(F.localities.n)} localidades están a menos de ${fmtN(F.localities.radius_m)} m del agua de inundación, entre ellas ${F.localities.items.filter(l => l.pop > 0).slice(0, 8).map(l => esc(l.name)).join(", ")}.` : ` ${fmtN(F.localities.n)} localities lie within ${fmtN(F.localities.radius_m)} m of flood water, including ${F.localities.items.filter(l => l.pop > 0).slice(0, 8).map(l => esc(l.name)).join(", ")}.`) : ""}
      Radar does not detect flooding in built-up areas or under dense forest, so these are a first indication, not a damage assessment.</p>
      ${c.flood_outlook ? `<p><b>${T("Forecast")}:</b> ${esc(c.flood_outlook.text)}${cite(c.flood_outlook.source, c.flood_outlook.url)}</p>` : ""}
      ${top.length ? `<table><tr><th>${T("River gauge")}</th><th>${T("River")}</th><th class="n">${T("Level (m)")}</th><th class="n">${T("Change, 24 h")}</th><th class="n">${T("Record (m)")}</th><th>${T("Date")}</th></tr>${top.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.river)}</td><td class="n ${s.max != null && s.level >= s.max - .005 ? "em" : ""}">${s.level.toFixed(2)}</td><td class="n">${s.change_cm > 0 ? "+" : ""}${s.change_cm} cm</td><td class="n">${s.max ?? "–"} (${(s.max_date || "").slice(0, 4)})</td><td>${date(s.date)}</td></tr>`).join("")}</table><p class="meta">${T("Gauge readings in metres at the gauge, not depth")}${cite(F.gauges.source, F.gauges.url)}. ${T("Red: at or above the record.")}</p>` : ""}`;
  }
  const glance = [];
  const f = c.financing || {};
  if (F?.observed) { const G = (F.gauges?.stations || []).filter(s => s.level != null), nRec = G.filter(s => s.max != null && s.level >= s.max - .005).length, rising = G.filter(s => /Paraguay|Parana|Paraná/i.test(s.river) && s.change_cm > 0).length;
    glance.push(T("Flood") + `: ${fmtN(F.observed.area_km2)} km² ` + T("of flood water mapped") + `; ${compact(F.exposure?.lo)}–${compact(F.exposure?.hi)} ` + T("people live in the flooded area") + (G.length ? `; ${nRec} ${T("of")} ${G.length} ${T("river gauges at a record level")}, ${rising} ${T("still rising")}` : "") + "."); }
  if (rapid.length) glance.push(T("Rapid loss estimate") + `: ${money(rapid.reduce((a, e) => a + rLo(e), 0))} – ${money(rapid.reduce((a, e) => a + rHi(e), 0))} (${T("indicative")}).`);
  if (decl.length) glance.push(T("Latest declaration") + `: ${esc(decl[0].title)} (${date(decl[0].date)}).`);
  glance.push(T("World Bank contingent financing") + ": " + (has(f.wb_catddo) || has(f.wb_rro) ? [has(f.wb_catddo) && "Cat DDO " + esc(f.wb_catddo), has(f.wb_rro) && "RRO " + esc(f.wb_rro)].filter(Boolean).join("; ") : T("none in place")) + (has(f.idb_ccf) || has(f.caf) ? "; " + T("other lines") + ": " + [has(f.idb_ccf) && "IDB " + esc(f.idb_ccf), has(f.caf) && "CAF " + esc(f.caf)].filter(Boolean).join("; ") : "") + ".");
  if (ro.length) glance.push(T("Options to consider") + ": " + ro.filter(o => o.kind !== "contingent").slice(0, 3).map(o => esc(o.title)).join("; ") + ".");
  else if (c.policy?.summary) glance.push(esc(c.policy.summary));
  return `<p class="lead">${esc(c.headline || "")}</p>
    <div class="glance"><b>${T("At a glance")}</b><ul>${glance.map(g => `<li>${g}</li>`).join("")}</ul></div>
    <p class="meta">${T("Status")}: <b>${ST_LABEL[c.status]}</b>${(c.focus || []).length ? ` · ${T("main hazards")}: ${esc(c.focus.map(hzN).join(", "))}` : ""}</p>
    ${kfLine(c)}
    <figure class="rfig"><div id="rmap" class="rmap"></div><figcaption>${F ? T("Map: flood water seen by satellite radar (red, darker = more recent), where people live (brown), river gauges (m; dark red = at record) and verified impacts (!).") : T("Map: verified impacts (!) and news reports located in the country.")}</figcaption></figure>
    ${photos(iso)}
    ${flood}
    <h2>${T("Impacts")}</h2>
    ${imps.length ? `<ul>${imps.slice(0, 12).map(i => `<li><b>${date(i.date)}, ${esc(i.place || "")}</b> (${esc(hzN(i.hazard))}): ${esc(i.text)}${cite(i.source, i.url)}</li>`).join("")}</ul>` : `<p>${T("No verified impacts recorded.")}</p>`}
    <h2>${T("Economic losses")}</h2>
    <ul>
      ${rapid.map(e => `<li>${LANG === "es" ? `Estimación rápida de pérdidas para <b>${esc(e.name)}</b>: <b>${money(rLo(e))} – ${money(rHi(e))}</b> (al ${date(e.as_of)}; estimación del monitor a partir de los daños reportados y de eventos análogos, solo indicativa).` : `Rapid loss estimate for <b>${esc(e.name)}</b>: <b>${money(rLo(e))} – ${money(rHi(e))}</b> (as of ${date(e.as_of)}; tracker estimate from flood extent and past-event analogues, indicative only).`}</li>`).join("")}
      ${losses.slice(0, 6).map(m => `<li>${esc(m.item)}: <b>${m.usd != null ? (m.approx ? "~" : "") + money(m.usd) : esc(m.local)}</b> (${esc(kindN(m.kind || ""))})${cite(m.source, m.url)}</li>`).join("")}
      ${ex && ex.usd != null ? `<li>${T("Pre-impact risk model (October 2026)")}: ${T("expected damage and loss")} <b>${money(ex.usd)}</b> (${ex.pct_gdp}% ${T("of GDP")}); ${T("median")} ${money(ex.ep.p50)}; 1-in-10 <b>${money(ex.ep.p90)}</b>. ${T("Damage to assets")} ${money(ex.damage_usd)}, ${T("lost flows")} ${money(ex.loss_usd)}; ${T("largest sectors")}: ${Object.entries(ex.sectors).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => T(k) + " " + money(v)).join(", ")}.${ex.note ? " " + esc(ex.note) : ""}</li>` : ""}
      ${!rapid.length && !losses.length && !(ex && ex.usd != null) ? `<li>${T("No loss figures available.")}</li>` : ""}
    </ul>
    ${assessments(iso)}
    <h2>${T("Government response")}</h2>
    ${decl.length ? `<ul>${decl.map(d => `<li><b>${date(d.date)}</b>: ${esc(d.title)}${cite(d.source, d.url)}</li>`).join("")}</ul>` : `<p>${T("No emergency declaration recorded.")}</p>`}
    ${fev.length ? `<h3>${T("Financing and response moves")}</h3><ul>${fev.map(e => `<li><b>${date(e.date)}</b> (${esc(kindN(e.kind))}): ${esc(e.text)}${cite("", e.url)}</li>`).join("")}</ul>` : ""}
    <h2>${T("World Bank and other pre-arranged financing")}</h2>
    ${instTable(c.financing)}
    <p class="meta">${T("Committed or approved amounts, not confirmed undrawn balances.")}</p>
    ${ro.length ? `<h3>${T("Response options")}</h3><ul>${ro.map(o => `<li><b>${esc(o.title)}.</b> ${esc(o.text)}${o.url ? cite(o.title, o.url) : ""}</li>`).join("")}</ul>` : ""}
    ${c.readiness ? `<h3>${T("Readiness of national delivery systems (September 2026 assessment)")}</h3><table><tr><th>${T("System")}</th><th>${T("Readiness")}</th><th>${T("MDB-financed")}</th></tr>${[["Disaster risk management", "drm"], ["Social protection", "sp"], ["Agriculture", "agri"], ["Water", "water"], ["Energy", "energy"]].map(([l, k]) => `<tr><td>${T(l)}</td><td>${esc(trd(c.readiness[k]))}</td><td>${esc(trd(c.readiness[k + "_mdb"]))}</td></tr>`).join("")}</table>` : ""}
    ${proj.length ? `<h3>${T("Active World Bank projects")} (${proj.length})</h3><table><tr><th>${T("Project")}</th><th>${T("Tags")}</th><th class="n">${T("Commitment")}</th><th>${T("Closes")}</th></tr>${proj.slice(0, 14).map(p => `<tr><td>${esc(p.name)} <span class="meta">${esc(p.id)}</span>${cite("World Bank projects: " + p.id, p.url)}</td><td>${[p.catddo && "Cat DDO", p.drm && !p.catddo && "DRM", p.sp && "Social protection"].filter(Boolean).join(", ")}</td><td class="n">${money(p.usd)}</td><td>${date(p.closing)}</td></tr>`).join("")}</table><p class="meta">${T("From the World Bank Projects API. Contingent Emergency Response Components (CERCs) are not flagged there; check project documents.")}</p>` : ""}
    ${policy(c.policy)}
    <h2>${T("El Niño state")}</h2>${ensoPara()}`;
}

function regionReport() {
  const r = SITE.regional, cs = Object.values(SITE.countries).filter(c => !TERR.includes(c.iso3));
  const rank = { emergency: 0, impacts: 1, watch: 2 };
  const list = cs.filter(c => c.status !== "watch").sort((a, b) => (rank[a.status] - rank[b.status]) || ((b.kf?.deaths?.v || 0) - (a.kf?.deaths?.v || 0)));
  const deaths = cs.reduce((a, c) => a + (c.kf?.deaths?.v || 0), 0), R = SITE.rapid?.events || [];
  const evs = []; cs.forEach(c => (c.fin_events || []).forEach(e => evs.push({ ...e, name: LANG === "es" ? c.name_es : c.name_en }))); evs.sort((a, b) => b.date.localeCompare(a.date));
  const decl = []; cs.forEach(c => (c.declarations || []).forEach(d => decl.push({ ...d, name: LANG === "es" ? c.name_es : c.name_en }))); decl.sort((a, b) => b.date.localeCompare(a.date));
  const cat = cs.filter(c => c.financing && (has(c.financing.wb_catddo) || has(c.financing.wb_rro))).sort((a, b) => a.name_en.localeCompare(b.name_en));
  const ex = SITE.expected.regional;
  const catOn = v => /^\s*[~\d]|Cat DDO/i.test(String(v || "")) && !/pending|preparation|\bdisbursed\b|\bdrawn\b/i.test(String(v));
  const fEN = c => SITE_EN.countries[c.iso3].financing; /* tests run on the English text */
  const catDrawn = cs.filter(c => c.financing && /\bdisbursed\b|\bdrawn\b/i.test(String(fEN(c).wb_catddo || ""))).map(c => LANG === "es" ? c.name_es : c.name_en);
  const nCat = cs.filter(c => c.financing && catOn(fEN(c).wb_catddo)).length, emNoCat = cs.filter(c => c.status === "emergency" && c.financing && !has(c.financing.wb_catddo) && !has(c.financing.wb_rro)).map(c => LANG === "es" ? c.name_es : c.name_en);
  const glance = [
    `${cs.filter(c => c.status === "emergency").length} ${T("countries with an emergency declared")}, ${fmtN(deaths)} ${T("deaths reported")}.`,
    T("Main hotspots") + ": " + list.filter(c => c.status === "emergency").slice(0, 6).map(c => esc(LANG === "es" ? c.name_es : c.name_en)).join(", ") + ".",
    `${nCat} ${T("countries hold an effective or approved World Bank Cat DDO")}${catDrawn.length ? ` (${T("already drawn")}: ${catDrawn.map(esc).join(", ")})` : ""}; ${T("emergency countries without World Bank contingent financing")}: ${emNoCat.map(esc).join(", ") || "–"}.`,
    esc(SITE.policy_region?.summary || "")].filter(Boolean);
  return `<p class="lead">${esc(r.headline)}</p>
    <div class="glance"><b>${T("At a glance")}</b><ul>${glance.map(g => `<li>${g}</li>`).join("")}</ul></div>
    <div class="kpis"><div><b>${cs.filter(c => c.status === "emergency").length}</b><span>${T("countries with an emergency declared")}</span></div>
      <div><b>${fmtN(deaths)}</b><span>${T("deaths reported (official counts, partial)")}</span></div>
      <div><b>${money(R.reduce((a, e) => a + rLo(e), 0))}–${money(R.reduce((a, e) => a + rHi(e), 0)).replace("US$", "")}</b><span>${LANG === "es" ? `estimaciones rápidas de pérdidas, ${R.length} inundaciones activas` : `rapid loss estimates, ${R.length} active floods`}</span></div>
      <div><b>${money(ex.usd)}</b><span>${T("expected damage and loss (pre-impact model)")}; 1-in-10 ${money(ex.ep.p90)}</span></div></div>
    <figure class="rfig"><div id="rmap" class="rmap"></div><figcaption>${T("Map: country status (red = emergency declared, orange = impacts reported, grey = watch) and verified impacts (!).")}</figcaption></figure>
    ${photos(null)}
    <h2>${T("Highlights")}</h2><ul>${r.key_points.map(k => `<li>${esc(k.text)}${cite(k.iso3, k.url)}</li>`).join("")}</ul>
    <h2>${T("Expected damage and loss (pre-impact risk model)")}</h2>
    <p>${esc(SITE.expected._note)}</p>
    <table><tr><th>${T("Country")}</th><th class="n">${T("Expected")}</th><th class="n">${T("% of GDP")}</th><th class="n">1-in-10</th></tr>${Object.values(SITE.countries).filter(c => c.expected?.usd >= 3e8).sort((a, b) => b.expected.usd - a.expected.usd).map(c => `<tr><td>${esc(LANG === "es" ? c.name_es : c.name_en)}</td><td class="n">${money(c.expected.usd)}</td><td class="n">${c.expected.pct_gdp}%</td><td class="n">${money(c.expected.ep.p90)}</td></tr>`).join("")}
    <tr><td><b>${T("Region")}</b></td><td class="n"><b>${money(ex.usd)}</b></td><td class="n">${ex.pct_gdp}%</td><td class="n">${money(ex.ep.p90)}</td></tr></table>
    <ul>${(SITE.expected.messages || []).slice(1, 6).map(m => `<li>${esc(m)}</li>`).join("")}</ul>
    <p class="meta">${esc(SITE.expected.source)}. ${T("Countries under US$300m expected are not listed.")}</p>
    <h2>${T("Country situation")}</h2>
    <table><tr><th>${T("Country")}</th><th>${T("Status")}</th><th class="n">${T("Deaths")}</th><th class="n">${T("People affected")}</th><th>${T("Situation")}</th></tr>
    ${list.map(c => { const kf = c.kf || {}; const ppl = kf.affected ? compact(kf.affected.v) : kf.families ? compact(kf.families.v) + (LANG === "es" ? " familias" : " families") : kf.displaced ? compact(kf.displaced.v) + (LANG === "es" ? " desplazados" : " displaced") : kf.ipc3 ? compact(kf.ipc3.v) + " IPC 3+" : "–"; return `<tr><td><b>${esc(LANG === "es" ? c.name_es : c.name_en)}</b></td><td>${ST_LABEL[c.status]}</td><td class="n">${kf.deaths ? fmtN(kf.deaths.v) : "–"}</td><td class="n">${ppl}</td><td>${esc(c.headline || "")}</td></tr>`; }).join("")}</table>
    <p class="meta">${T("On watch")}: ${cs.filter(c => c.status === "watch").map(c => esc(LANG === "es" ? c.name_es : c.name_en)).sort().join(", ")}.</p>
    ${assessments(null)}
    <h2>${T("Government response: recent declarations")}</h2><ul>${decl.slice(0, 14).map(d => `<li><b>${esc(d.name)}, ${date(d.date)}</b>: ${esc(d.title)}${cite(d.source, d.url)}</li>`).join("")}</ul>
    <h2>${T("Financing moves")}</h2><ul>${evs.slice(0, 14).map(e => `<li><b>${esc(e.name)}, ${date(e.date)}</b> (${esc(kindN(e.kind))}): ${esc(e.text)}${cite("", e.url)}</li>`).join("")}</ul>
    <h2>${T("World Bank contingent instruments")}</h2>
    <table><tr><th>${T("Country")}</th><th>Cat DDO (US$m)</th><th>${T("Rapid Response Option")}</th><th>${T("Other pre-arranged")}</th></tr>${cat.map(c => `<tr><td>${esc(LANG === "es" ? c.name_es : c.name_en)}</td><td>${esc(c.financing.wb_catddo)}</td><td>${esc(c.financing.wb_rro)}</td><td>${[has(c.financing.idb_ccf) && "IDB " + c.financing.idb_ccf, has(c.financing.caf) && "CAF " + c.financing.caf, has(c.financing.ccrif) && "CCRIF " + c.financing.ccrif].filter(Boolean).map(esc).join("; ")}</td></tr>`).join("")}</table>
    <p class="meta">${LANG === "es" ? "Montos comprometidos o aprobados, no saldos no desembolsados ni desembolsos confirmados. No se listan los países sin Cat DDO ni RRO." : "Committed or approved amounts, not confirmed undrawn balances or disbursements. Countries without a Cat DDO or RRO are not listed."}</p>
    ${policy(SITE.policy_region)}
    <h2>${T("What we don't know yet")}</h2><ul>${r.unknowns.map(u => `<li>${esc(u)}</li>`).join("")}</ul>
    <h2>${T("El Niño state")}</h2>${ensoPara()}`;
}

const STC = { emergency: "#c0222f", impacts: "#d9822b", watch: "#9aa5b1" };
const HZC = { flood: "#2f6f9f", drought: "#b0782b", fisheries: "#127a77", marine: "#c9483e", energy: "#6b4fa0", canal: "#3a5f8f", food: "#8a6d1d", health: "#b0306a", fire: "#d1501f", heat: "#c2410c" };
function photos(iso) {
  const c = iso && SITE.countries[iso], nm = c && new RegExp([c.name_en, c.name_es].map(x => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i");
  const about = n => !c || n.place || nm.test(n.title.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  const P = NEWS.filter(n => n.image && (iso ? n.countries.includes(iso) && about(n) : n.elnino && n.impact)).sort((a, b) => (b.image_ok ? 1 : 0) - (a.image_ok ? 1 : 0) || b.date.localeCompare(a.date)).slice(0, iso ? 4 : 4);
  if (!P.length) return "";
  return `<div class="rphotos">${P.map(n => `<figure><img src="${esc(n.image)}" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"><figcaption>${esc(n.title.slice(0, 90))}${n.title.length > 90 ? "…" : ""} <span class="meta">${esc(n.source)}, ${date(n.date)}${cite(n.source + ": " + n.title.slice(0, 60), n.link)}</span></figcaption></figure>`).join("")}</div>`;
}
function drawMap(c, F) {
  const el = document.getElementById("rmap"); if (!el || !window.L) return;
  if (MAP) { MAP.remove(); MAP = null; }
  const m = MAP = L.map(el, { zoomControl: false, attributionControl: false, dragging: true, scrollWheelZoom: false, zoomSnap: .25, preferCanvas: false });
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 16, crossOrigin: true }).addTo(m);
  m.createPane("ov").style.zIndex = 350; m.createPane("hy").style.zIndex = 420; m.getPane("hy").style.pointerEvents = "none";
  L.tileLayer("https://tiles.arcgis.com/tiles/P3ePLMYs2RVChkJx/arcgis/rest/services/Esri_Hydro_Reference_Overlay/MapServer/tile/{z}/{y}/{x}", { pane: "hy", maxNativeZoom: 13, opacity: .8 }).addTo(m);
  let bounds;
  const g = L.geoJSON(GEO, { style: f => { const iso = f.properties.iso3, st = SITE.countries[iso]?.status || "watch"; return c ? (iso === c.iso3 ? { color: "#0f2a43", weight: 2.5, fillOpacity: 0 } : { color: "#b4bec8", weight: .6, fillColor: "#eef1f4", fillOpacity: .35 }) : { color: st === "watch" ? "#8a96a3" : STC[st], weight: st === "watch" ? .6 : 1.2, fillColor: STC[st], fillOpacity: st === "watch" ? .05 : .35 }; } }).addTo(m);
  g.eachLayer(l => { if (c && l.feature.properties.iso3 === c.iso3) bounds = l.getBounds(); });
  const MAINLAND = { ECU: [[-5.1, -81.2], [1.6, -75.2]], CHL: [[-56, -76], [-17.5, -66]], COL: [[-4.3, -79.2], [12.6, -66.8]], VEN: [[0.6, -73.4], [12.3, -59.8]] };
  if (c && MAINLAND[c.iso3]) bounds = L.latLngBounds(MAINLAND[c.iso3]);
  if (F) {
    if (F.pop) L.imageOverlay("data/floods/" + F.pop.file, F.pop.bounds, { pane: "ov", opacity: .7 }).addTo(m);
    if (F.observed) L.imageOverlay("data/floods/" + (F.observed.file_lo || F.observed.file), F.observed.bounds, { pane: "ov", opacity: .95 }).addTo(m);
    (F.gauges?.stations || []).filter(s => s.lat != null && s.level != null).forEach(s => { const rec = s.max != null && s.level >= s.max - .005, hi = s.max && s.level / s.max >= .95;
      L.marker([s.lat, s.lon], { icon: L.divIcon({ className: "", html: `<div class="rg" style="background:${rec ? "#7a0019" : hi ? "#c0222f" : "#2f6f9f"}">${s.level.toFixed(1)}</div>`, iconSize: [30, 15], iconAnchor: [15, 8] }) }).addTo(m); });
  }
  const list = c ? [c] : Object.values(SITE.countries);
  list.forEach(cc => (cc.impacts || []).forEach(i => { if (i.lat == null) return;
    L.marker([i.lat, i.lon], { icon: L.divIcon({ className: "", html: `<div class="ri" style="background:${HZC[i.hazard] || "#555"}">!</div>`, iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(m); }));
  m.fitBounds(bounds || [[-40, -100], [24, -40]], { padding: [8, 8] });
  if (c && !F) NEWS.filter(n => n.countries.includes(c.iso3) && n.lat != null).slice(0, 60).forEach(n => L.circleMarker([n.lat, n.lon], { radius: 3, color: "#0f2a43", weight: 1, fillColor: "#fff", fillOpacity: 1 }).addTo(m));
}
