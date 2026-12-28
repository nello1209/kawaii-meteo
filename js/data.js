// Scaricamento dati: stesso metodo dell'app Android (OpenMeteoApi, LocalNowModel, EnsembleTemp, WeatherExtras, MeteoAlarm, SlfAvalanche, RadarNow, MarineForecast).
const API = 'https://api.open-meteo.com/v1/forecast';
const fx = v => Number(v).toFixed(4);
const num = v => v == null || Number.isNaN(+v) ? null : +v;
async function getJSON(u) { const r = await fetch(u); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.reason || r.status); return j; }

// modelli locali per paese (LocalNowModel.modelsFor)
const LOCAL = { IT: 'italia_meteo_arpae_icon_2i', CH: 'meteoswiss_icon_ch2', D2: 'icon_d2', FR: 'meteofrance_arome_france', UK: 'ukmo_uk_deterministic_2km', NORD: 'metno_nordic', EU: 'dmi_harmonie_arome_europe', ICONEU: 'icon_eu' };
const LOCAL_NAMES = { [LOCAL.IT]: ['ICON-2i', 'Italia · 2 km'], [LOCAL.CH]: ['MeteoSwiss', 'Svizzera · 2 km'], [LOCAL.D2]: ['ICON-D2', 'Germania · 2 km'], [LOCAL.FR]: ['AROME', 'Météo-France · 2,5 km'], [LOCAL.UK]: ['Met Office UK', 'Regno Unito · 2 km'], [LOCAL.NORD]: ['MET Nordic', 'Scandinavia · 1 km'], [LOCAL.EU]: ['HARMONIE', 'Europa · 2 km'], [LOCAL.ICONEU]: ['ICON-EU', 'Europa · 7 km'] };
const SETS = {
  CH: ['svizzera', 'switzerland', 'schweiz', 'suisse', 'svizra', 'liechtenstein'],
  IT: ['italia', 'italy', 'italien', 'italie', 'san marino', 'città del vaticano', 'vaticano', 'vatican city', 'malta'],
  D2: ['germania', 'germany', 'deutschland', 'allemagne', 'austria', 'österreich', 'osterreich', 'autriche', 'paesi bassi', 'olanda', 'netherlands', 'nederland', 'pays-bas', 'belgio', 'belgium', 'belgië', 'belgique', 'lussemburgo', 'luxembourg', 'cechia', 'repubblica ceca', 'czechia', 'czech republic', 'česko'],
  FR: ['francia', 'france', 'frankreich', 'monaco', 'principato di monaco'],
  IB: ['spagna', 'spain', 'españa', 'espana', 'spanien', 'espagne', 'portogallo', 'portugal', 'andorra', 'gibilterra', 'gibraltar'],
  UK: ['regno unito', 'united kingdom', 'uk', 'gran bretagna', 'great britain', 'inghilterra', 'england', 'scozia', 'scotland', 'galles', 'wales', 'irlanda del nord', 'northern ireland', 'irlanda', 'ireland', 'éire'],
  NORD: ['norvegia', 'norway', 'norge', 'svezia', 'sweden', 'sverige', 'finlandia', 'finland', 'suomi', 'danimarca', 'denmark', 'danmark', 'estonia', 'eesti', 'lettonia', 'latvia', 'latvija', 'lituania', 'lithuania', 'lietuva'],
  SE: ['grecia', 'greece', 'ελλάδα', 'bulgaria', 'българия', 'romania', 'românia', 'albania', 'shqipëri', 'shqiperia', 'macedonia del nord', 'north macedonia', 'cipro', 'cyprus', 'turchia', 'turkey', 'türkiye', 'ucraina', 'ukraine', 'moldavia', 'moldova', 'kosovo', 'bielorussia', 'belarus'],
};
function localModels(pl) {
  const c = pl.country && pl.country.trim().toLowerCase(), { lat, lon } = pl, eu = lat >= 34 && lat <= 72 && lon >= -25 && lon <= 45, L = LOCAL, has = k => SETS[k].includes(c);
  if (c) {
    if (has('CH')) return [L.CH, L.D2, L.ICONEU]; if (has('IT')) return [L.IT, L.ICONEU]; if (has('D2')) return [L.D2, L.EU, L.ICONEU];
    if (has('FR') || has('IB')) return [L.FR, L.EU, L.ICONEU]; if (has('UK')) return [L.UK, L.EU, L.ICONEU]; if (has('NORD')) return [L.NORD, L.EU, L.ICONEU];
    if (has('SE')) return [L.ICONEU]; return eu ? [L.EU, L.ICONEU] : [];
  }
  if (lat >= 45.82 && lat <= 47.81 && lon >= 5.96 && lon <= 10.49) return [L.CH, L.D2, L.ICONEU];
  if (lat >= 35 && lat <= 47.8 && lon >= 5.5 && lon <= 19.5) return [L.IT, L.ICONEU];
  if (lat >= 47.2 && lat <= 55.1 && lon >= 5.8 && lon <= 17.2) return [L.D2, L.EU, L.ICONEU];
  return eu ? [L.EU, L.FR, L.ICONEU] : [];
}
// modelli del confronto e della media (ModelCompare.MODELS)
const COMPARE = [['ecmwf_ifs', 'ECMWF', 'Europa · 9 km'], [LOCAL.IT, 'ICON-2i', 'Italia · 2 km'], ['icon_seamless', 'ICON DWD', 'Germania'], ['meteofrance_seamless', 'Météo France', 'Francia'], ['ukmo_seamless', 'Met Office', 'Regno Unito'], ['gfs_seamless', 'GFS', 'NOAA · USA']];
function compareModels(pl) {
  const loc = localModels(pl)[0];
  if (!loc || COMPARE.some(m => m[0] === loc)) return COMPARE;
  const n = LOCAL_NAMES[loc];
  return [COMPARE[0], [loc, n[0] === 'MeteoSwiss' ? 'Meteo Swiss' : n[0], n[1]], ...COMPARE.slice(1)];
}

function minMaxFrom(main, byHour) {
  const D = main.daily, g = {};
  for (const [t, v] of Object.entries(byHour)) (g[t.slice(0, 10)] ??= []).push(v);
  D.time.forEach((day, i) => { const v = g[day]; if (v && v.length >= 24) { D.temperature_2m_max[i] = Math.max(...v); D.temperature_2m_min[i] = Math.min(...v); } });
}
function mergeLocal(main, loc, model) {
  const lc = loc.current, mc = main.current;
  if (lc && mc) {
    if (lc.weather_code != null) mc.weather_code = lc.weather_code;
    const ps = [num(lc.precipitation), num(mc.precipitation)].filter(v => v != null); if (ps.length) mc.precipitation = Math.max(...ps);
    for (const k of ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'cloud_cover_low', 'direct_radiation']) if (num(lc[k]) != null) mc[k] = lc[k];
    mc.now_model = model;
  }
  const lt = {}, lh = loc.hourly;
  if (lh) lh.time.forEach((t, i) => { if (num(lh.temperature_2m[i]) != null) lt[t] = lh.temperature_2m[i]; });
  if (Object.keys(lt).length) { const mh = main.hourly; mh.time.forEach((t, i) => { if (t in lt) mh.temperature_2m[i] = lt[t]; }); minMaxFrom(main, lt); }
}
const mean = (vals, min = 3) => vals.length < min ? null : Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10;
function hourlyMeans(eh, ids, key) {
  const out = {}; if (!eh) return out;
  const cols = ids.map(id => eh[key + '_' + id]).filter(Boolean);
  eh.time.forEach((t, i) => { const m = mean(cols.map(c => num(c[i])).filter(v => v != null)); if (m != null) out[t] = m; });
  return out;
}
function interp(time, means) {
  const h0 = time.slice(0, 13) + ':00', a = means[h0]; if (a == null) return null;
  const d = parseLocal(h0); d.setHours(d.getHours() + 1);
  const b = means[isoLocal(d)]; if (b == null) return a;
  return Math.round((a + (b - a) * (+time.slice(14, 16) / 60)) * 10) / 10;
}
function mergeEnsemble(main, ens, ids) {
  const eh = ens.hourly, means = hourlyMeans(eh, ids, 'temperature_2m'), feels = hourlyMeans(eh, ids, 'apparent_temperature'), hum = hourlyMeans(eh, ids, 'relative_humidity_2m');
  if (Object.keys(means).length) { const mh = main.hourly; mh.time.forEach((t, i) => { if (t in means) mh.temperature_2m[i] = means[t]; }); minMaxFrom(main, means); }
  const mc = main.current, ec = ens.current; if (!mc) return;
  const pick = k => ec ? ids.map(id => num(ec[k + '_' + id])).filter(v => v != null) : [];
  const temps = pick('temperature_2m'), now = mean(temps) ?? interp(mc.time, means); if (now == null) return;
  mc.temperature_2m = now;
  mc.now_ensemble = temps.length >= 3 ? temps.length : ids.filter(id => eh && eh['temperature_2m_' + id]).length;
  const f = mean(pick('apparent_temperature')) ?? interp(mc.time, feels); if (f != null) mc.apparent_temperature = f;
  const h = mean(pick('relative_humidity_2m')) ?? interp(mc.time, hum); if (h != null) mc.relative_humidity_2m = Math.round(h);
}

// radar "adesso" (LibreWXR, coordinate a 2 decimali): pixel centrale 3×3, schema Raw
async function radarNow(pl) {
  try {
    const r = await fetch(`https://api.librewxr.net/v2/radar/0/256/7/${pl.lat.toFixed(2)}/${pl.lon.toFixed(2)}/255/0_0.png`);
    if (!r.ok) return null;
    const frame = +(r.headers.get('X-Frame-Timestamp') || 0) || null;
    const bmp = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0);
    const cx = bmp.width >> 1, cy = bmp.height >> 1, d = ctx.getImageData(cx - 1, cy - 1, 3, 3).data, raw = [];
    for (let i = 0; i < 9; i++) raw.push(d[i * 4 + 3] === 0 ? 0 : d[i * 4]);
    return { frame, raw };
  } catch (e) { return null; }
}

async function fetchExtras(pl, withIce, withAir) {
  const base = `${API}?latitude=${fx(pl.lat)}&longitude=${fx(pl.lon)}`;
  const q = withIce
    ? '&current=uv_index,visibility&daily=uv_index_max,sunrise,sunset&hourly=soil_temperature_0cm,temperature_2m,dew_point_2m,cloud_cover,wind_speed_10m,precipitation,weather_code&timezone=auto&forecast_days=2&wind_speed_unit=kmh'
    : '&current=uv_index,visibility&daily=uv_index_max,sunrise,sunset&timezone=auto&forecast_days=1';
  const [e, a] = await Promise.all([
    getJSON(base + q).catch(() => null),
    withAir ? getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${fx(pl.lat)}&longitude=${fx(pl.lon)}&current=european_aqi,pm2_5&timezone=auto`).catch(() => null) : null,
  ]);
  const x = {};
  if (e) {
    x.uv = num(e.current?.uv_index); x.visibility = num(e.current?.visibility);
    x.uvMax = num(e.daily?.uv_index_max?.[0]); x.sunrise = e.daily?.sunrise?.[0] || null; x.sunset = e.daily?.sunset?.[0] || null;
    const h = e.hourly;
    if (h?.time) x.ice = h.time.map((t, i) => ({ time: parseLocal(t), soil: num(h.soil_temperature_0cm?.[i]), air: num(h.temperature_2m?.[i]), dew: num(h.dew_point_2m?.[i]), cloud: num(h.cloud_cover?.[i]), wind: num(h.wind_speed_10m?.[i]), mm: num(h.precipitation?.[i]), code: h.weather_code?.[i] != null ? Math.round(h.weather_code[i]) : null }));
  }
  if (a?.current) { const v = num(a.current.european_aqi); if (v != null) x.aqi = Math.round(v); x.pm25 = num(a.current.pm2_5); }
  return x;
}

// allerte: file copiati nel sito ogni 30 minuti dall'automazione di GitHub (il sito di MeteoAlarm non si lascia leggere dalle pagine web)
async function fetchAlerts(pl) {
  const country = alertCountry(pl); if (!country) return null;
  const file = country === 'CH' ? 'alerts/switzerland.xml' : 'alerts/italy.xml';
  try { const r = await fetch(file + '?t=' + Math.floor(Date.now() / 300000)); if (!r.ok) return null; return alertsFor(await r.text(), pl, country, new Date()); } catch (e) { return null; }
}

// valanghe SLF: solo Svizzera, il file è grande (riusato per 3 ore)
let slfCache = null;
async function fetchAvalanche(pl) {
  if (alertCountry(pl) !== 'CH') return null;
  const lang = ['it', 'de', 'fr'].includes(LANG) ? LANG : 'en';
  try {
    if (!slfCache || slfCache.lang !== lang || Date.now() - slfCache.at > 3 * 3600e3) slfCache = { lang, at: Date.now(), geo: await getJSON(`https://aws.slf.ch/api/bulletin/caaml/${lang}/geojson`) };
    return avalancheFor(slfCache.geo, pl.lat, pl.lon);
  } catch (e) { return null; }
}

async function fetchMarine(pl) {
  try {
    const j = await getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${fx(pl.lat)}&longitude=${fx(pl.lon)}&current=wave_height,wave_direction,wave_period,sea_surface_temperature&hourly=wave_height,wave_direction,wave_period&timezone=auto&forecast_days=3`);
    const h = num(j.current?.wave_height); if (h == null) return null;
    const hourly = (j.hourly?.time || []).map((t, i) => ({ time: parseLocal(t), h: num(j.hourly.wave_height[i]) })).filter(p => p.h != null);
    return { h, dir: num(j.current.wave_direction), period: num(j.current.wave_period), sea: num(j.current.sea_surface_temperature), hourly };
  } catch (e) { return null; }
}

// previsione completa come nell'app
async function fetchForecast(pl, settings) {
  const base = `${API}?latitude=${fx(pl.lat)}&longitude=${fx(pl.lon)}`;
  const q = '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,is_day,precipitation,cloud_cover_low,direct_radiation' +
    '&hourly=temperature_2m,weather_code,precipitation_probability,is_day,precipitation,wind_speed_10m,wind_direction_10m,cloud_cover_low,direct_radiation' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,precipitation_sum&timezone=auto&forecast_days=14&wind_speed_unit=kmh';
  let main;
  try { main = await getJSON(base + q + '&models=ecmwf_ifs'); } catch (e) { main = await getJSON(base + q); }
  // 1) modello locale
  for (const m of localModels(pl)) {
    try {
      const loc = await getJSON(`${base}&current=weather_code,precipitation,temperature_2m,apparent_temperature,relative_humidity_2m,cloud_cover_low,direct_radiation&hourly=temperature_2m&models=${m}&timezone=auto&forecast_days=3`);
      if (loc.current && num(loc.current.temperature_2m) != null) { mergeLocal(main, loc, m); break; }
    } catch (e) { /* prossimo modello */ }
  }
  // 2) media dei modelli; radar, dettagli, allerte e valanghe in parallelo
  const ids = compareModels(pl).map(m => m[0]);
  const [ens, radar, extras, alerts, avalanche] = await Promise.all([
    getJSON(`${base}&current=temperature_2m,apparent_temperature,relative_humidity_2m&hourly=temperature_2m,apparent_temperature,relative_humidity_2m&models=${ids.join(',')}&timezone=auto&forecast_days=3`).catch(() => null),
    radarNow(pl), fetchExtras(pl, settings.showIceRisk, settings.showAirQuality), fetchAlerts(pl), fetchAvalanche(pl),
  ]);
  if (ens) try { mergeEnsemble(main, ens, ids); } catch (e) { /* nessuna modifica */ }
  return buildForecast(main, radar, extras, alerts, avalanche, pl);
}

// come OpenMeteoParser.parseForecast
function buildForecast(main, radar, extras, alerts, avalanche, pl) {
  const c = main.current, temp = c.temperature_2m, precip = num(c.precipitation), isDay = (c.is_day ?? 1) === 1;
  let dbz = null;
  if (radar && radar.frame && Math.abs(Date.now() / 1000 - radar.frame) <= 1800) dbz = representativeDbz(radar.raw);
  else if (radar && !radar.frame) dbz = null; // senza orario del fotogramma non si sa se è "adesso": il radar non corregge
  const baseCode = withPrecip(radarCode(c.weather_code ?? 0, dbz, temp), precip, temp);
  const veiled = veiledSun(baseCode, isDay, num(c.cloud_cover_low), num(c.direct_radiation));
  const current = { time: parseLocal(c.time), timeStr: c.time, temp, feels: num(c.apparent_temperature), code: veiled ? 2 : baseCode, veiled, wind: num(c.wind_speed_10m),
    hum: c.relative_humidity_2m != null ? Math.round(c.relative_humidity_2m) : null, isDay, precip, localModel: c.now_model || null, ensemble: c.now_ensemble || null };
  const h = main.hourly, hourly = [];
  h.time.forEach((t, i) => {
    const tv = num(h.temperature_2m[i]); if (tv == null) return;
    const day = (h.is_day?.[i] ?? 1) === 1, code = coherent(h.weather_code[i] ?? 0, num(h.precipitation?.[i]), tv, false);
    const v = veiledSun(code, day, num(h.cloud_cover_low?.[i]), num(h.direct_radiation?.[i]));
    hourly.push({ time: parseLocal(t), temp: tv, code: v ? 2 : code, prob: num(h.precipitation_probability?.[i]), isDay: day, mm: num(h.precipitation?.[i]), wind: num(h.wind_speed_10m?.[i]), dir: num(h.wind_direction_10m?.[i]) });
  });
  const D = main.daily, daily = [];
  D.time.forEach((t, i) => {
    const max = num(D.temperature_2m_max[i]), min = num(D.temperature_2m_min[i]); if (max == null || min == null) return;
    daily.push({ date: t, code: coherent(D.weather_code[i] ?? 0, num(D.precipitation_sum?.[i]), max - 1, true), max, min, prob: num(D.precipitation_probability_max?.[i]), windMax: num(D.wind_speed_10m_max?.[i]), mm: num(D.precipitation_sum?.[i]) });
  });
  return { place: pl, current, hourly, daily, extras, alerts, avalanche, fetchedAt: Date.now() };
}

// confronto modelli per un giorno (ModelCompare)
async function fetchCompare(pl, date, isDayAt) {
  const models = compareModels(pl);
  const j = await getJSON(`${API}?latitude=${fx(pl.lat)}&longitude=${fx(pl.lon)}&hourly=temperature_2m,weather_code,precipitation,wind_speed_10m&models=${models.map(m => m[0]).join(',')}&timezone=auto&wind_speed_unit=kmh&start_date=${date}&end_date=${date}`);
  const h = j.hourly;
  return models.map(([id, name, detail]) => {
    const temp = h['temperature_2m_' + id]; if (!temp) return null;
    const pts = [];
    h.time.forEach((t, i) => {
      if (t.slice(0, 10) !== date) return; const tv = num(temp[i]); if (tv == null) return;
      const rain = num(h['precipitation_' + id]?.[i]), time = parseLocal(t);
      pts.push({ time, temp: tv, code: coherent(num(h['weather_code_' + id]?.[i]) ?? 3, rain, tv, false), prob: null, isDay: isDayAt(t), mm: rain, wind: num(h['wind_speed_10m_' + id]?.[i]), dir: null });
    });
    if (!pts.length) return null;
    const mms = pts.map(p => p.mm).filter(v => v != null);
    return { id, name, detail, points: pts, min: Math.min(...pts.map(p => p.temp)), max: Math.max(...pts.map(p => p.temp)), totalMm: mms.length ? mms.reduce((a, b) => a + b, 0) : null };
  }).filter(Boolean);
}

async function searchCities(q) {
  const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=${LANG}&format=json`);
  return (j.results || []).filter(o => o.latitude != null).map(o => ({ name: o.name, region: o.admin1 || null, country: o.country || null, lat: o.latitude, lon: o.longitude }));
}

// GPS → nome del comune (OpenStreetMap Nominatim, coordinate arrotondate) e aggancio al comune come nell'app
async function cityFromPosition(lat, lon, snap) {
  const rl = Math.round(lat * 100) / 100, ro = Math.round(lon * 100) / 100;
  let name = null, region = null, country = null;
  try {
    const j = await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=${LANG}&lat=${rl}&lon=${ro}`);
    const a = j.address || {};
    name = a.city || a.town || a.village || a.municipality || a.hamlet || null; region = a.state || null; country = a.country || null;
  } catch (e) { /* nome generico */ }
  if (snap && name) {
    try {
      const n = s => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '').replace(/[\s'’-]+/g, ' ').trim();
      const dist = (a, b, c, d) => { const R = 6371, dl = (c - a) * Math.PI / 180, dn = (d - b) * Math.PI / 180; const x = Math.sin(dl / 2) ** 2 + Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
      const best = (await searchCities(name)).filter(c => n(c.name) === n(name)).map(c => [c, dist(c.lat, c.lon, lat, lon)]).filter(x => x[1] <= 15).sort((a, b) => a[1] - b[1])[0];
      if (best) return { ...best[0], gps: true };
    } catch (e) { /* coordinate arrotondate */ }
  }
  const fine = v => Math.round(v * 200) * 5 / 1000;
  return { name: name || T('La mia posizione'), region: region || `${rl.toFixed(2)}, ${ro.toFixed(2)}`, country, lat: snap ? rl : fine(lat), lon: snap ? ro : fine(lon), gps: true };
}

// fotogrammi della mappa radar
async function radarFrames() {
  try {
    const j = await getJSON('https://api.librewxr.net/public/weather-maps.json');
    const past = [...new Set((j.radar?.past || []).map(x => x.time))].sort((a, b) => a - b);
    const last = past[past.length - 1]; if (!last) return { past: [], nowcast: [] };
    return { past, nowcast: [...new Set((j.radar?.nowcast || []).map(x => x.time))].filter(t => t > last).sort((a, b) => a - b) };
  } catch (e) { return { past: [], nowcast: [] }; }
}
