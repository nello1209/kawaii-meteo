// Interfaccia: stesse schermate dell'app Android (Home, scheda giorno, ricerca, impostazioni, informazioni).
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('km2_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('km2_' + k, JSON.stringify(v)); } catch (e) { /* spazio pieno o privato */ } },
};

// ---------- impostazioni (come AppSettings) ----------
const DEFAULTS = { appName: 'Kawaii Meteo', theme: 'system', memeEnabled: true, reducedMotion: false, roundedTemps: false, introSeen: false, customJokes: [], onlyCustomJokes: false,
  locationMode: 'manual', autoUpdate: true, updateInterval: 60, style: 'bears', language: 'auto', snapToComune: true, showAirQuality: true, showIceRisk: false };
const S = Object.assign({}, DEFAULTS, store.get('settings', {}));
const saveS = () => store.set('settings', S);
const state = { screen: S.introSeen ? 'home' : 'intro', introFromSettings: false, place: store.get('place', null), manual: store.get('manual', null), recents: store.get('recents', []),
  forecast: null, loading: false, error: null, saved: false, marine: null, mood: null, joke: null, recent: [], tick: 0, alertsOpen: false, lastOk: store.get('lastOk', 0), locating: false, locMsg: null };

// prima volta: Mondragone come nella demo, con le stesse coordinate della ricerca
if (!state.place && !state.manual) { state.place = { name: 'Mondragone', region: 'Campania', country: 'Italia', lat: 41.11409, lon: 13.89156 }; state.manual = state.place; }

const isMetal = () => S.style === 'volty';
const isDark = () => isMetal() || S.theme === 'dark' || (S.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
const showsMascot = () => S.style !== 'none';
const decimals = () => !S.roundedTemps;
const t1 = v => decimals() ? deg1(v) : deg(v);

// ---------- immagini personali (solo su questo telefono, IndexedDB) ----------
const imgDB = {
  db: null, cache: {},
  async open() { if (this.db) return this.db; this.db = await new Promise((ok, ko) => { const r = indexedDB.open('kawaii-imgs', 1); r.onupgradeneeded = () => r.result.createObjectStore('i'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); return this.db; },
  async all() { try { const db = await this.open(); return await new Promise(ok => { const out = {}; const tx = db.transaction('i'); const st = tx.objectStore('i'); const c = st.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } else ok(out); }; c.onerror = () => ok({}); }); } catch (e) { return {}; } },
  async put(k, v) { const db = await this.open(); await new Promise(ok => { const tx = db.transaction('i', 'readwrite'); tx.objectStore('i').put(v, k); tx.oncomplete = ok; tx.onerror = ok; }); this.cache[k] = v; },
  async del(k) { const db = await this.open(); await new Promise(ok => { const tx = db.transaction('i', 'readwrite'); tx.objectStore('i').delete(k); tx.oncomplete = ok; tx.onerror = ok; }); delete this.cache[k]; },
};
async function fileToDataUrl(file, max = 900) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.85);
}
const SLOTS = [...MOODS, 'night'];
const keysOf = slot => [1, 2, 3].map(i => `${slot.toUpperCase()}_${i}`);
function personalImage(mood, night) {
  const has = k => k in imgDB.cache;
  const nk = keysOf('night').filter(has);
  const keys = night && nk.length ? nk : keysOf(mood).filter(has);
  return keys.length ? imgDB.cache[keys[state.tick % keys.length]] : null;
}

// ---------- tema e cielo ----------
function applyTheme() {
  const root = document.documentElement, dark = isDark(), metal = isMetal();
  root.classList.toggle('dark', dark && !metal); root.classList.toggle('metal', metal);
  document.body.classList.toggle('reduced', S.reducedMotion);
  const night = state.forecast ? !state.forecast.current.isDay : false;
  const nightSky = dark || night;
  root.style.setProperty('--on-sky', nightSky ? '#F5ECF7' : '#5B4038');
  // contrasto del pulsante «Un'altra!» sul fumetto chiaro
  root.style.setProperty('--cta', dark ? 'var(--primary)' : '#B03A65');
  $('meta[name=theme-color]').content = metal ? '#07050C' : nightSky ? '#1E1B33' : '#FFF8EE';
  drawSky();
}
function drawSky() {
  const bg = $('#skybg'), fx = $('#skyfx');
  const mood = state.screen === 'home' ? state.mood : state.screen === 'intro' ? 'sun' : null;
  const dark = isDark(), metal = isMetal(), night = state.forecast ? !state.forecast.current.isDay : false;
  const bgImg = S.style === 'personal' && state.screen === 'home' ? imgDB.cache.BACKGROUND : null;
  if (bgImg) {
    bg.className = 'photo'; bg.style.background = `linear-gradient(180deg,#0006,#0003 50%,#000c),url("${bgImg}") center/cover`;
    fx.innerHTML = ''; return;
  }
  bg.className = ''; bg.style.background = '';
  let top, bot;
  if (metal) [top, bot] = ['#000000', '#1E1233'];
  else if (dark || night) [top, bot] = ['#17142B', '#3A3263'];
  else [top, bot] = { storm: ['#B7B2D9', '#EDE7F7'], rain: ['#B4D6EE', '#EFF4FA'], hot: ['#FFD6B8', '#FFF4E6'], cold: ['#CFE6FB', '#F7FAFF'], cloudy: ['#D6E3F3', '#FFF8EE'] }[mood] || ['#AEDFF7', '#FFF3F7'];
  bg.style.setProperty('--sky-top', top); bg.style.setProperty('--sky-bot', bot);
  const stars = dark || night || metal, out = [];
  if (metal) for (let i = 0; i < 3; i++) out.push(`<span class="beam" style="left:${10 + i * 30}%;animation-delay:${-i * 3}s"></span>`);
  if (stars) [[8, 9], [22, 14], [35, 10], [52, 13], [68, 9], [83, 12], [93, 20], [14, 26], [45, 22], [74, 24], [5, 40], [95, 38], [30, 34], [60, 31]].forEach(([x, y], i) =>
    out.push(`<span class="star" style="left:${x}%;top:${y}%;font-size:${10 + (i % 3) * 3}px;animation-delay:${(i % 7) * 0.6}s">✦</span>`));
  const cc = metal ? '#ffffff1f' : dark || night ? '#ffffff33' : '#ffffffcc';
  [[12, 110, 34, 0], [28, 160, 44, -20], [48, 90, 28, -38], [70, 140, 40, -12]].forEach(([y, w, h, d]) => out.push(`<span class="cloud" style="--cloud:${cc};top:${y}%;width:${w}px;height:${h}px;animation-delay:${d}s;animation-duration:${70 + w / 4}s"></span>`));
  if (mood === 'rain' || mood === 'storm') for (let i = 0; i < 26; i++) out.push(`<span class="drop" style="--dropc:${dark || night ? '#99CCFF55' : '#6FA8D666'};left:${(i * 37) % 100}%;animation-delay:${-(i * 0.13) % 1.1}s"></span>`);
  if (mood === 'cold') for (let i = 0; i < 18; i++) out.push(`<span class="flake" style="left:${(i * 53) % 100}%;font-size:${10 + (i % 3) * 4}px;animation-delay:${-(i * 0.7) % 7}s">❄</span>`);
  if ((mood === 'sun' || mood === 'hot') && !stars) [[15, 30], [80, 26], [60, 45], [30, 55]].forEach(([x, y], i) => out.push(`<span class="spark" style="left:${x}%;top:${y}%;font-size:14px;animation-delay:${i * 0.7}s">✦</span>`));
  fx.innerHTML = out.join('');
}

// ---------- caricamento ----------
const CACHE_KEY = 'forecast';
function restoreCache() {
  const c = store.get(CACHE_KEY, null);
  if (!c || !state.place || c.place.lat !== state.place.lat || c.place.lon !== state.place.lon) return;
  state.forecast = reviveForecast(c); state.saved = true;
}
function reviveForecast(f) {
  f.current.time = new Date(f.current.time);
  f.hourly.forEach(h => { h.time = new Date(h.time); });
  if (f.extras?.ice) f.extras.ice.forEach(h => { h.time = new Date(h.time); });
  if (f.alerts) f.alerts.forEach(a => { a.expires = new Date(a.expires); a.onset = a.onset ? new Date(a.onset) : null; });
  return f;
}
async function refresh(silent = false) {
  if (!state.place || state.loading) return;
  state.loading = true; state.silent = silent; render();
  try {
    const [f, m] = await Promise.all([fetchForecast(state.place, S), fetchMarine(state.place)]);
    state.forecast = f; state.marine = m; state.error = null; state.saved = false; state.lastOk = Date.now(); store.set('lastOk', state.lastOk);
    store.set(CACHE_KEY, f);
    updateMood(true);
  } catch (e) {
    state.error = navigator.onLine === false ? T('Sei offline: controlla Wi‑Fi o dati mobili e riprova.') : T('Il servizio meteo non risponde. Riprova tra poco.');
    if (state.forecast) state.saved = true;
  }
  state.loading = false; render();
}
function updateMood(newJoke) {
  const f = state.forecast; if (!f) return;
  const m = moodFrom(f.current.code, f.current.temp, f.current.wind);
  const changed = m !== state.mood; state.mood = m;
  if (newJoke || changed || !state.joke) nextJoke(false);
}
function nextJoke(rerender = true) {
  const f = state.forecast; if (!f || !state.mood) return;
  const j = pickJoke(state.mood, f.current.isDay, S.customJokes, S.onlyCustomJokes, S.style, state.recent);
  state.joke = j; state.recent = [...state.recent, j].slice(-12); state.tick++;
  if (rerender) render();
}
let timer = null;
function schedule() {
  clearInterval(timer);
  if (S.autoUpdate) timer = setInterval(() => refresh(true), S.updateInterval * 60e3);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.screen === 'home' && (!state.forecast || Date.now() - state.forecast.fetchedAt > 15 * 60e3)) {
    if (S.locationMode === 'auto') locate(false); else refresh(true);
  }
});

// ---------- posizione ----------
function setPlace(p, manual) {
  state.place = p; store.set('place', p);
  if (manual) { state.manual = p; store.set('manual', p); S.locationMode = 'manual'; saveS(); }
  if (!p.gps) { state.recents = [p, ...state.recents.filter(c => !(Math.abs(c.lat - p.lat) < 0.01 && Math.abs(c.lon - p.lon) < 0.01))].slice(0, 8); store.set('recents', state.recents); }
  state.forecast = null; state.marine = null; restoreCache(); state.screen = 'home'; render(); refresh();
}
function locate(userInitiated) {
  if (!navigator.geolocation) { state.locMsg = T("Posizione non disponibile al momento. Resto sull'ultima città valida: riprova più tardi o scegline una a mano."); render(); return; }
  state.locating = true; render();
  navigator.geolocation.getCurrentPosition(async p => {
    try { const c = await cityFromPosition(p.coords.latitude, p.coords.longitude, S.snapToComune); state.locating = false; state.locMsg = null; setPlace(c, false); }
    catch (e) { state.locating = false; render(); }
  }, () => {
    state.locating = false;
    state.locMsg = T("Posizione non disponibile al momento. Resto sull'ultima città valida: riprova più tardi o scegline una a mano.");
    if (!state.forecast) refresh(); else render();
  }, { enableHighAccuracy: false, maximumAge: 10 * 60e3, timeout: 15e3 });
}

// ---------- rendering ----------
const go = s => { state.screen = s; window.scrollTo(0, 0); render(); };
function render() {
  setLang(S.language);
  applyTheme();
  const sc = $('#screen');
  const html = state.screen === 'home' ? homeHtml() : state.screen === 'search' ? searchHtml() : state.screen === 'settings' ? settingsHtml() : introHtml();
  sc.innerHTML = html;
  if (state.screen === 'home') afterHome();
  if (state.screen === 'search') afterSearch();
  if (state.screen === 'settings') afterSettings();
}
const card = (inner, cls = '') => `<section class="card ${cls}">${inner}</section>`;
function mascotSvg(mood, night, cls = 'mascot') {
  const m = showsNightPose(mood, night) ? 'cloudy' : mood;
  if (S.style === 'personal') {
    const img = personalImage(mood, night);
    if (img) return `<button class="${cls}" id="mascot" aria-label="${esc(moodLabel(mood))}"><img src="${img}" alt=""></button>`;
  }
  const key = (S.style === 'cats' ? 'cat_' : S.style === 'volty' || S.style === 'personal' ? 'idol_' : 'bear_') + m;
  const a = MASCOTS[key];
  return `<button class="${cls}" id="mascot" aria-label="${esc(moodLabel(m))}"><svg viewBox="${a.vb}" width="100%" height="100%" role="img">${a.svg}</svg></button>`;
}

function homeHtml() {
  const f = state.forecast, p = state.place;
  const top = `<div class="top"><button class="who" id="goSearch" aria-label="${esc(T('Cerca città'))}"><div class="app">${esc(S.appName)}</div>
    <div class="city"><span class="pin ${S.locationMode === 'auto' ? 'auto' : ''}">📍</span>${esc(p ? p.name : T('Scegli una città'))}</div></button>
    <button class="ibtn" id="goSearch2" aria-label="${esc(T('Cerca città'))}">🔍</button>
    ${p ? `<button class="ibtn ${state.loading ? 'spin' : ''}" id="refresh" aria-label="${esc(T('Aggiorna previsioni'))}"><span>↻</span></button>` : ''}
    <button class="ibtn" id="goSettings" aria-label="${esc(T('Impostazioni'))}">⚙️</button></div>`;
  const parts = [];
  if (state.locMsg) parts.push(`<div class="card small">📍 ${esc(state.locMsg)}<div style="text-align:right"><button class="tbtn" id="locChoose">${esc(T('Scegli città'))}</button><button class="tbtn" id="locOk">Ok</button></div></div>`);
  if (!p && state.locating) parts.push(placeholder('wind', T("L'orsetto sta annusando l'aria per capire dove sei…"), null, true));
  else if (!p) parts.push(placeholder('cloudy', T("L'orsetto non sa ancora dove guardare fuori dalla finestra."), T('Cerca una città'), false, 'goSearch3'));
  else if (!f && state.loading) parts.push(placeholder('cloudy', T("L'orsetto sta controllando il cielo…"), null, true));
  else if (!f) parts.push(placeholder('storm', (state.error || T('Nessun dato disponibile.')) + T('\nNessuna previsione salvata da mostrare.'), T('Riprova'), false, 'retry'));
  else {
    if (state.error) parts.push(`<div class="err"><div style="flex:1"><b>${esc(state.error)}</b>${state.saved ? `<br>${esc(T('Stai vedendo i dati salvati ${formatUpdated(savedAt)}.', formatUpdated(f.fetchedAt)))}` : ''}</div><button class="tbtn" id="retry">${esc(T('Riprova'))}</button></div>`);
    if (showsMascot() && S.memeEnabled && state.joke) parts.push(`<div><div class="bubble"><p>${esc(state.joke)}</p><button class="again" id="again">${esc(T("Un'altra! ✨"))}</button></div><div class="tail"></div></div>`);
    if (showsMascot()) parts.push(mascotSvg(state.mood, !f.current.isDay));
    if (f.alerts && f.alerts.length) parts.push(alertsHtml(f.alerts));
    parts.push(currentHtml(f));
    parts.push(`<div class="updated">${esc((state.saved ? T('Dati salvati, scaricati ') : T('Aggiornato ')) + formatUpdated(f.fetchedAt))}</div>`);
    parts.push(hoursHtml(f));
    parts.push(detailsHtml(f));
    parts.push(card(`<div style="display:flex;align-items:center;gap:6px"><h2 style="flex:1">${esc(T('Radar pioggia'))}</h2><span class="small muted" id="rtime"></span><button class="tbtn" id="rplay" hidden></button></div>
      <div class="map" id="map"></div><div class="small muted" id="rnote" style="margin-top:8px">${esc(T('Più è scuro il blu, più piove. Giallo e arancio: pioggia forte.'))}</div>
      <div class="xs muted" style="margin-top:2px">${esc(T('Mappa © OpenStreetMap contributors · Radar: LibreWXR, dati Protezione Civile (DPC)'))}</div>`));
    if (state.marine) parts.push(marineHtml(state.marine, f.current.time));
    parts.push(dailyHtml(f));
    parts.push(`<div class="foot"><span class="fan">${esc(T('Progetto fan-made non ufficiale'))}</span><p>${esc(T('Dati meteo: Open-Meteo.com (CC BY 4.0)'))}</p></div>`);
  }
  return top + `<div class="col">${parts.join('')}</div>`;
}
function placeholder(mood, msg, action, loading, id) {
  return `<div style="padding-top:24px">${showsMascot() ? mascotSvg(mood, false) : ''}<div class="card center" style="margin-top:12px"><div style="white-space:pre-line">${esc(msg)}</div>
    ${loading ? '<div style="margin-top:12px;font-size:28px" class="ibtn spin" ><span>↻</span></div>' : ''}${action ? `<button class="btn" style="margin-top:12px" id="${id}">${esc(action)}</button>` : ''}</div></div>`;
}
function formatUpdated(ms) {
  const d = new Date(ms), now = new Date();
  if (dayKey(d) === dayKey(now)) return T('alle ') + hhmm(d);
  const md = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }).format(d);
  return T('il ') + md + ' ' + tr('alle', 'at', 'um', 'à', 'a las', 'às', 'om') + ' ' + hhmm(d);
}

function alertsHtml(alerts) {
  const now = new Date(), groups = groupAlerts(alerts, now); if (!groups.length) return '';
  const shown = state.alertsOpen || groups.length <= 3 ? groups.length : 2;
  const col = l => l === 3 ? '#EF5350' : l === 2 ? '#FFA040' : '#FFD54F';
  const items = groups.slice(0, shown).map(g => `<div class="alert" style="--c:${col(g.first.level)}"><div class="row1"><span class="badge">⚠ ${esc(alertLevelLabel(g.first.level))}</span><span class="area">${esc(g.first.area)}</span></div>
    <div class="xs muted" style="margin-top:3px">${esc(alertPeriod(g.first, now) + (!g.first.onset || g.first.onset <= now ? '' : ' ' + T('(prevista)')))}</div>
    <div class="chips">${g.types.map(t => `<span class="chip">${ALERT_TYPES[t][0]} ${esc(T(ALERT_TYPES[t][1]))}</span>`).join('')}</div></div>`).join('');
  const more = groups.length > 3 ? `<div class="center"><button class="tbtn" id="alertsMore">${esc(state.alertsOpen ? T('Mostra meno') : T('Mostra altre $hidden', groups.length - 2))}</button></div>` : '';
  const src = alerts[0].country === 'CH' ? T('Fonte: MeteoAlarm · MeteoSvizzera. Allerte meteo (le valanghe non sono comprese).') : T('Fonte: MeteoAlarm · Aeronautica Militare. Allerte meteo, non idrogeologiche della Protezione Civile.');
  return `<section class="card" style="padding:12px 14px;display:flex;flex-direction:column;gap:8px">${items}${more}<div class="xs muted">${esc(src)}</div></section>`;
}
function currentHtml(f) {
  const c = f.current, today = f.daily[0];
  const nextH = f.hourly.find(h => h.time >= new Date(new Date(c.time).setMinutes(0, 0, 0)));
  const rain = nextH?.prob ?? today?.prob;
  const nd = T('n.d.');
  return card(`<div class="nowc"><div class="big">${t1(c.temp)}</div><div style="flex:1">
    <div style="font-size:17px;font-weight:700">${emoji(c.code, c.isDay)} ${esc(c.veiled ? T('Sole velato') : codeText(c.code))}</div>
    ${c.feels != null ? `<div class="muted" style="font-size:14px">${esc(T('Percepita ${it.t()}', t1(c.feels)))}</div>` : ''}
    ${today ? `<div class="muted" style="font-size:14px">Min ${t1(today.min)} · Max ${t1(today.max)}</div>` : ''}</div></div>
    <div class="stats"><div class="stat pill"><i>☔</i><b>${rain != null ? Math.round(rain) + '%' : nd}</b><small>${esc(T('Pioggia'))}</small></div>
    <div class="stat pill"><i>🍃</i><b>${c.wind != null ? Math.round(c.wind) + ' km/h' : nd}</b><small>${esc(T('Vento'))}</small></div>
    <div class="stat pill"><i>💧</i><b>${c.hum != null ? c.hum + '%' : nd}</b><small>${esc(T('Umidità'))}</small></div></div>`);
}
function dropSvg(mm, hourly, w = 14, h = 18) {
  const c = rainColor(mm, hourly), fill = Math.max(0.12, Math.min(1, mm / 5)), id = 'd' + Math.random().toString(36).slice(2, 8);
  const path = `M${w / 2} 0C${w * 0.15} ${h * 0.38} 0 ${h * 0.55} 0 ${h * 0.68}C0 ${h * 0.88} ${w * 0.22} ${h} ${w / 2} ${h}C${w * 0.78} ${h} ${w} ${h * 0.88} ${w} ${h * 0.68}C${w} ${h * 0.55} ${w * 0.85} ${h * 0.38} ${w / 2} 0Z`;
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><clipPath id="${id}"><path d="${path}"/></clipPath><path d="${path}" fill="currentColor" opacity=".18"/><rect clip-path="url(#${id})" x="0" y="${h * (1 - fill)}" width="${w}" height="${h * fill}" fill="${c}"/></svg>`;
}
function hoursHtml(f) {
  const c = f.current, start = new Date(c.time); start.setMinutes(0, 0, 0);
  const hours = f.hourly.filter(h => h.time >= start).slice(0, 24); if (!hours.length) return '';
  return `<section class="card" style="padding:16px 0"><h2 style="padding:0 18px">${esc(T('Prossime ore'))}</h2><div class="hours" style="margin-top:10px">${hours.map((h, i) => {
    const now = i === 0;
    const g = h.mm != null && h.mm > 0 ? `${dropSvg(h.mm, true)}<b style="color:${rainColor(h.mm, true)}">${esc(formatMm(h.mm).replace(' mm', ''))}</b><small>mm</small>` : '';
    return `<div class="hr ${now ? 'now' : ''}"><div class="t">${now ? esc(T('Ora')) : hhmm(h.time)}</div><div class="e">${emoji(now ? c.code : h.code, now ? c.isDay : h.isDay)}</div>
      <b>${deg(now ? c.temp : h.temp)}</b><div class="p">${h.prob != null ? '💧' + Math.round(h.prob) + '%' : '&nbsp;'}</div><div class="gauge">${g}</div></div>`;
  }).join('')}</div></section>`;
}
function detailsHtml(f) {
  const x = f.extras || {}, tiles = [];
  const nowLocal = new Date(f.current.time.getTime() + Math.max(0, Date.now() - f.fetchedAt));
  const tile = (ic, lab, val, sub, dot, id) => `<${id ? `button id="${id}"` : 'div'} class="tile"><div class="lab">${ic} ${esc(lab)}</div><div class="val">${dot ? `<span class="dot" style="--c:${dot}"></span>` : ''}${esc(val)}</div><div class="sub">${esc(sub)}</div></${id ? 'button' : 'div'}>`;
  const uv = x.uv ?? x.uvMax;
  if (uv != null) tiles.push(tile('☀️', T('Indice UV'), String(Math.round(uv)), uvLabel(uv) + (x.uvMax != null ? ` · max ${Math.round(x.uvMax)}` : ''), ['#43A047', '#FBC02D', '#FB8C00', '#E53935', '#8E24AA'][uvLevel(uv)]));
  if (S.showAirQuality && x.aqi != null) tiles.push(tile('🍃', T("Qualità dell'aria"), String(x.aqi), aqiLabel(x.aqi), ['#43A047', '#7CB342', '#FBC02D', '#FB8C00', '#E53935', '#8E24AA'][aqiLevel(x.aqi)]));
  if (x.sunrise && x.sunset) tiles.push(tile('🌅', T('Sole'), '↑ ' + x.sunrise.slice(11, 16), '↓ ' + x.sunset.slice(11, 16)));
  const ice = S.showIceRisk && x.ice ? iceEvaluate(x.ice, nowLocal) : null;
  if (ice) tiles.push(tile('🧊', T('Ghiaccio (stima)'), T(['Basso', 'Medio', 'Alto'][ice.level]), icePeriod(ice, nowLocal) + ' ⓘ', ['#43A047', '#FBC02D', '#E53935'][ice.level], 'iceInfo'));
  const av = f.avalanche && (!f.avalanche.end || new Date(f.avalanche.end) > new Date()) ? f.avalanche : null;
  if (av) tiles.push(tile('⛰️', T('Valanghe'), `${avLevelText(av)} · ${avLevelName(av.level)}`, (avElevationMain(av) || av.region) + ' ⓘ', ['#CCFF66', '#FFFF00', '#FF9900', '#FF0000', '#8B0000'][av.level - 1], 'avInfo'));
  const moon = moonAt(new Date(f.fetchedAt));
  tiles.push(tile(moon.emoji, T('Luna'), moon.percent + '%', moon.name));
  const fog = x.visibility != null && x.visibility < 1000 ? `<div class="fog">🌫️ ${esc(T('Nebbia: visibilità ') + visibilityText(x.visibility))}</div>` : '';
  return card(`<h2>${esc(T('Dettagli'))}</h2>${fog}<div class="tiles">${tiles.join('')}</div>${av ? `<a class="xs muted" style="display:block;margin-top:8px" href="https://www.slf.ch" target="_blank" rel="noopener">${esc(T('Valanghe: WSL Istituto per lo studio della neve e delle valanghe SLF – www.slf.ch'))}</a>` : ''}`);
}
function marineHtml(m, now) {
  const st = seaState(m.h), colors = ['#7FD3F5', '#7FD3F5', '#4FB3E8', '#3D7BF5', '#6A5AF0'], col = l => l <= 4 ? colors[l] : '#B04DE0';
  const bars = waveBars(m.hourly, now);
  let chart = '';
  if (bars.length >= 2) {
    const maxH = Math.max(1, ...bars.map(b => b.h)), firstMid = bars.findIndex(b => b.start.getHours() === 0);
    chart = `<div class="small" style="margin-top:14px;font-weight:700">${esc(T('Onde nei prossimi 3 giorni'))}</div><div class="waves" style="margin-top:6px">${bars.map((b, i) => {
      const lbl = b.start.getHours() === 0 || (i === 0 && (firstMid < 0 || firstMid >= 3)) ? `<em>${esc(weekdayShort(b.start))}</em>` : '';
      return `<div class="b ${b.start.getHours() === 0 && i > 0 ? 'd0' : ''}"><i style="height:${Math.max(2, b.h / maxH * 100)}%;background:${col(seaState(b.h).level)}"></i>${lbl}</div>`;
    }).join('')}<div class="one" style="bottom:${1 / maxH * 100}%"><span>1 m</span></div></div>`;
    const p = bars.reduce((a, b) => b.h > a.h ? b : a);
    const stl = LANG === 'de' ? seaState(p.h).label : seaState(p.h).label.toLowerCase();
    chart += `<div class="small muted" style="margin-top:6px">${esc(T('Onde più alte: ${p.waveHeight.it1()} m, $day verso le $hour ($state)', fmt1(p.h), weekdayLong(p.start), pad2(p.start.getHours() + 1), stl))}</div>`;
  }
  return card(`<div style="display:flex;align-items:center"><h2 style="flex:1">${esc(T('Mare'))}</h2>${m.sea != null ? `<span class="water">${esc(T('💧 acqua ${t.it1()}°', fmt1(m.sea)))}</span>` : ''}</div>
    <div style="display:flex;align-items:center;gap:12px;margin-top:10px"><span style="font-size:34px">🌊</span><div><div style="font-size:21px;font-weight:700;color:${col(st.level)}">${esc(st.label)}</div><div style="font-size:14px">${esc(T('Onde di ${m.waveHeight.it1()} m', fmt1(m.h)))}</div></div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
      <div class="mp">${m.dir != null ? `<span class="arrow" style="transform:rotate(${m.dir}deg)">↓</span>` : ''}<div><b>${m.dir != null ? esc(T('da ${DayDetail.compass(it)}', compass(m.dir))) : '–'}</b><div class="xs muted">${esc(T('Direzione'))}</div></div></div>
      <div class="mp"><div><b>${m.period != null ? fmt1(m.period) + ' s' : '–'}</b><div class="xs muted">${esc(m.period != null ? periodLabel(m.period) : T('Periodo'))}</div></div></div></div>
    ${chart}<div class="xs muted" style="margin-top:8px">${esc(T('Onde nel golfo (modello a circa 8 km), non sulla riva. Dati: Open-Meteo Marine (CC BY 4.0).'))}</div>`);
}
function dayLabel(dk, todayK) {
  if (dk === todayK) return T('Oggi');
  const d = parseLocal(dk), t = parseLocal(todayK); t.setDate(t.getDate() + 1);
  if (dk === dayKey(t)) return T('Domani');
  return weekdayShort(d) + ' ' + d.getDate();
}
function dailyHtml(f) {
  const days = f.daily, todayK = dayKey(f.current.time), gMin = Math.min(...days.map(d => d.min)), gMax = Math.max(...days.map(d => d.max)), range = gMax - gMin > 0.1 ? gMax - gMin : 1;
  return card(`<h2>${esc(T('Prossimi ${days.size} giorni', days.length))}</h2><div class="small muted">${esc(T('Tocca un giorno per vedere tutte le ore'))}</div><div style="margin-top:6px">${days.map(d => {
    const a = (d.min - gMin) / range * 100, b = (d.max - gMin) / range * 100;
    return `<button class="day" data-day="${d.date}"><span class="n">${esc(dayLabel(d.date, todayK))}</span><span class="e">${emoji(d.code)}</span>
      <span class="r">${d.prob ? Math.round(d.prob) + '%' : ''}${d.mm > 0 ? `<br><b style="font-size:11.5px;color:${rainColor(d.mm, false)}">${esc(formatMm(d.mm))}</b>` : ''}</span>
      <span class="mn">${deg(d.min)}</span><span class="tbar"><i style="--l:${a}%;--r:${Math.min(100 - b, 100 - a - 4)}%"></i></span><span class="mx">${deg(d.max)}</span></button>`;
  }).join('')}</div>`);
}

let map = null, radarLayer = null, rTimer = null;
function afterHome() {
  const on = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
  on('goSearch', () => go('search')); on('goSearch2', () => go('search')); on('goSearch3', () => go('search'));
  on('goSettings', () => go('settings')); on('refresh', () => S.locationMode === 'auto' ? locate(true) : refresh()); on('retry', () => refresh());
  on('again', () => nextJoke()); on('mascot', () => { if (S.memeEnabled) nextJoke(); });
  on('alertsMore', () => { state.alertsOpen = !state.alertsOpen; render(); });
  on('locChoose', () => go('search')); on('locOk', () => { state.locMsg = null; render(); });
  on('iceInfo', () => dialog(T('Rischio ghiaccio: come funziona'), T("È una STIMA calcolata dalle previsioni meteo: nessun sensore sulle strade, l'app non misura l'asfalto.\n\nSi guarda la temperatura del terreno in superficie prevista dai modelli (più vicina a quella dell'asfalto di quella dell'aria), il cielo sereno e il vento debole (il suolo si raffredda di più), l'umidità (brina) e la pioggia delle ore prima (strada bagnata che gela).\n\n• Alto: pioggia che gela, neve con suolo a 0°, strada bagnata con suolo sotto zero, suolo sotto -2°.\n• Medio: suolo vicino a 0°, oppure notte serena, calma e umida con suolo sotto +3° (brina).\n• Basso: il resto.\n\nLimiti: è una stima per la zona, non per la singola strada. Ponti, curve all'ombra, conche, vicino a fiumi e in collina possono ghiacciare anche con rischio medio o basso; strade col sale o molto trafficate possono restare asciutte anche con rischio alto. I modelli possono sbagliare la temperatura del suolo di qualche grado e l'ora delle nuvole o del vento. Guida sempre con prudenza.")));
  on('avInfo', () => {
    const a = state.forecast.avalanche, end = a.end ? new Date(a.end) : null;
    const until = end ? T('fino a $t', new Intl.DateTimeFormat(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Zurich' }).format(end).replace('.', '')) : '';
    dialog(T('Bollettino valanghe') + ' · ' + a.region, T('Grado di pericolo') + `: ${avLevelText(a)} (${avLevelName(a.level)})` + (until ? ' · ' + until : '') + '\n\n' +
      a.problems.map(p => '• ' + avProblemName(p.type) + (p.level > 0 ? ` (${p.level})` : '') + ': ' + avElevation(p.lower, p.upper)).join('\n') + '\n\n' + T("Fonte: WSL Istituto per lo studio della neve e delle valanghe SLF (CC BY 4.0). Indicazione per la regione, non per il singolo pendio: prima di un'escursione leggi il bollettino completo su www.slf.ch."),
      [['www.slf.ch', () => window.open('https://www.slf.ch', '_blank', 'noopener')]]);
  });
  document.querySelectorAll('.day[data-day]').forEach(b => b.onclick = () => openDay(b.dataset.day));
  if ($('#map')) initMap();
}
async function initMap() {
  const p = state.forecast.place;
  if (map) { map.remove(); map = null; } clearInterval(rTimer);
  if (!window.L) return;
  map = L.map('map', { zoomControl: false, attributionControl: true, minZoom: 5, maxZoom: 12 }).setView([p.lat, p.lon], 9);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 12, attribution: '© OpenStreetMap contributors' }).addTo(map);
  L.circleMarker([p.lat, p.lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#E5779B', fillOpacity: 1 }).addTo(map);
  const fr = await radarFrames();
  if (!document.getElementById('map')) return;
  if (!fr.past.length) { $('#rnote').textContent = T('Radar non disponibile al momento: si vede solo la mappa.'); return; }
  const all = [...fr.past, ...fr.nowcast], nowIdx = fr.past.length - 1; let idx = nowIdx, playing = false;
  const show = i => {
    const t = all[i], fc = i > nowIdx;
    const l = L.tileLayer(`https://api.librewxr.net/v2/radar/${t}/256/{z}/{x}/{y}/2/1_0.png`, { opacity: fc ? 0.45 : 0.7, maxNativeZoom: 12, maxZoom: 12 });
    l.addTo(map); if (radarLayer) { const old = radarLayer; setTimeout(() => map && map.removeLayer(old), 250); } radarLayer = l;
    const time = hhmm(new Date(t * 1000));
    $('#rtime').textContent = fc ? T('$time · previsione', time) : i === nowIdx ? T('$time · adesso', time) : time;
    $('#rnote').textContent = playing && fc ? T('Previsione radar sperimentale per la prossima ora: il radar più chiaro indica la pioggia prevista.') : playing ? T("Ultime 2 ore e prossima ora, un'immagine ogni 10 minuti.") : T('Più è scuro il blu, più piove. Giallo e arancio: pioggia forte.');
  };
  show(idx);
  const btn = $('#rplay');
  if (all.length > 1) {
    btn.hidden = false; btn.textContent = T('▶ Anima');
    btn.onclick = () => {
      playing = !playing; btn.textContent = playing ? T('⏸ Ferma') : T('▶ Anima'); clearTimeout(rTimer);
      if (!playing) { idx = nowIdx; show(idx); return; }
      idx = 0; const step = () => { show(idx); const d = idx === nowIdx ? 2000 : idx === all.length - 1 ? 1400 : 600; idx = idx >= all.length - 1 ? 0 : idx + 1; rTimer = setTimeout(step, d); }; step();
    };
  }
}

// ---------- finestre ----------
function dialog(title, text, extra = []) {
  const d = $('#dialog'), b = $('.dlg-body', d);
  b.innerHTML = `<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="dlg-actions">${extra.map((e, i) => `<button class="tbtn" data-x="${i}">${esc(e[0])}</button>`).join('')}<button class="tbtn" data-close>OK</button></div>`;
  d.hidden = false;
  b.querySelectorAll('[data-x]').forEach(x => x.onclick = () => extra[+x.dataset.x][1]());
  d.querySelectorAll('[data-close]').forEach(x => x.onclick = () => { d.hidden = true; });
}
function openDay(dk, compare = false) {
  const f = state.forecast, sh = $('#sheet'), b = $('.sheet-body', sh), todayK = dayKey(f.current.time);
  const d = f.daily.find(x => x.date === dk), di = Math.round((parseLocal(dk) - parseLocal(todayK)) / 864e5);
  const title = cap1(new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' }).format(parseLocal(dk)));
  const chips = f.daily.map(x => `<button class="dchip ${x.date === dk ? 'sel' : ''}" data-d="${x.date}"><div class="small">${esc(dayLabel(x.date, todayK))}</div><div class="e">${emoji(x.code)}</div><div class="small" style="font-weight:700">${deg(x.min)}/${deg(x.max)}</div></button>`).join('');
  let sum = '';
  if (d) {
    const r = reliability(di);
    sum = `<div class="sum"><div style="display:flex;align-items:center;gap:12px"><span style="font-size:34px">${emoji(d.code)}</span><div><div style="font-size:17px;font-weight:700">${esc(codeText(d.code))}</div><div class="muted">Min ${deg(d.min)} · Max ${deg(d.max)}</div></div></div>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px">
      <div class="spill">💧<br><b>${d.prob != null ? Math.round(d.prob) + '%' : '–'}</b><div class="xs muted">${esc(T('Pioggia'))}</div></div>
      <div class="spill">🌧️<br><b>${d.mm > 0 ? esc(formatMm(d.mm)) : '0 mm'}</b><div class="xs muted">${esc(T('Totale'))}</div></div>
      <div class="spill">🍃<br><b>${d.windMax != null ? Math.round(d.windMax) + ' km/h' : '–'}</b><div class="xs muted">${esc(T('Vento max'))}</div></div></div>
      <div class="rel"><span>${esc(T('Attendibilità'))}</span><span class="bar"><i style="width:${r[4] * 100}%;background:${r[3]}"></i></span><span>${esc(T(r[0]))} ${r[1]}–${r[2]}%</span></div></div>`;
  }
  const toggle = `<div class="toggle"><button class="${compare ? '' : 'on'}" id="mHours">${esc(T('🕒 Ore'))}</button><button class="${compare ? 'on' : ''}" id="mCmp">${esc(T("📊 Confronta modelli"))}</button></div>`;
  let body = '';
  if (!compare) {
    const slots = daySlots(f.hourly.map(h => ({ ...h })), dk, todayK, f.current.time);
    body = `<div class="small muted" style="margin:14px 4px 4px;font-weight:700">${esc(di < 3 ? T('Ora per ora') : T('Ogni 3 ore'))}</div>` + (slots.length ? slots.map((s, i) => {
      const isNow = dk === todayK && i === 0 && s.start.getHours() === f.current.time.getHours();
      const code = isNow ? f.current.code : s.code, day = isNow ? f.current.isDay : s.isDay, temp = isNow ? f.current.temp : s.temp;
      return `<div class="slot ${isNow ? 'now' : ''}"><div class="h">${isNow ? esc(T('Ora')) : pad2(s.start.getHours())}${s.hours > 1 ? `<small>→ ${pad2((s.start.getHours() + s.hours) % 24)}</small>` : ''}</div>
        <div class="e">${emoji(code, day)}</div><div class="t" style="width:${decimals() ? 58 : 44}px">${decimals() ? deg1(temp) : deg(temp)}</div>
        <div class="rn"><span class="pp">${s.prob != null ? Math.round(s.prob) + '%' : '–'}</span>${s.mm > 0 ? `<span style="color:var(--on-sv)">${dropSvg(s.mm, s.hours === 1, 12, 16)}</span><b style="color:${rainColor(s.mm, s.hours === 1)}">${esc(formatMm(s.mm))}</b>` : `<span class="muted">${esc(T('assenti'))}</span>`}</div>
        <div class="w">${s.dir != null ? `<span class="arrow" style="transform:rotate(${s.dir}deg)">↓</span>` : ''}${s.wind != null ? Math.round(s.wind) : '–'}<small>km/h${s.dir != null ? ' ' + compass(s.dir) : ''}</small></div></div>`;
    }).join('') : `<div class="muted" style="padding:8px">${esc(T('Nessun dato orario per questo giorno.'))}</div>`);
    const ens = f.current.ensemble, ln = LOCAL_NAMES[f.current.localModel];
    const note = ens ? T('Dati: ECMWF tramite Open-Meteo. Temperature dei primi giorni: media di $ens modelli. Tempo, pioggia e vento: modello locale$l.', ens, ln ? ` (${ln[0]})` : '')
      : ln ? T('Dati: ECMWF tramite Open-Meteo. Temperature dei primi giorni: modello locale ${it.name} (${it.detail}).', ln[0], T(ln[1])) : T('Dati: ECMWF tramite Open-Meteo.');
    body += `<div class="xs muted" style="margin-top:12px">${esc(note)}</div>`;
  } else body = `<div id="cmp" class="center" style="padding:32px"><span class="ibtn spin" style="display:inline-grid"><span>↻</span></span></div>`;
  b.innerHTML = `<div class="grab"></div><div style="padding:0 4px"><div style="font-size:21px;font-weight:800">${esc(title)}</div><div class="muted">${esc(f.place.name)}</div></div>
    <div class="dchips" style="margin-top:12px">${chips}</div>${sum}${toggle}${body}`;
  sh.hidden = false;
  const sel = b.querySelector('.dchip.sel'); if (sel) sel.scrollIntoView({ inline: 'center', block: 'nearest' });
  sh.querySelectorAll('[data-close]').forEach(x => x.onclick = () => { sh.hidden = true; });
  b.querySelectorAll('.dchip').forEach(x => x.onclick = () => openDay(x.dataset.d, compare));
  $('#mHours').onclick = () => openDay(dk, false); $('#mCmp').onclick = () => openDay(dk, true);
  if (compare) loadCompare(dk, todayK);
}
async function loadCompare(dk, todayK) {
  const f = state.forecast, box = $('#cmp'), dayMap = {};
  f.hourly.forEach(h => { dayMap[isoLocal(h.time)] = h.isDay; });
  const foot = `<div class="xs muted" style="margin-top:14px;text-align:left">${esc(T("Ogni modello è calcolato da un centro meteo diverso: quando sono d'accordo la previsione è più sicura, quando sono lontani c'è incertezza. I modelli locali (ICON-2i, MeteoSwiss, ICON-D2, HARMONIE) arrivano a 2–5 giorni, Météo-France a 4, Met Office e ICON DWD a circa 7. Dati: Open-Meteo."))}</div>`;
  try {
    const series = await fetchCompare(f.place, dk, t => dayMap[t] ?? (+t.slice(11, 13) >= 7 && +t.slice(11, 13) <= 17));
    if (!$('#cmp')) return;
    if (!series.length) { box.innerHTML = `<div class="muted">${esc(T('Nessun modello ha dati per questo giorno.'))}</div>` + foot; return; }
    const by = series.map(s => { const m = new Map(); daySlots(s.points, dk, todayK, f.current.time).forEach(x => m.set(x.start.getTime(), x)); return m; });
    const starts = [...new Set(by.flatMap(m => [...m.keys()]))].sort((a, b) => a - b);
    const hourly = by[0] && [...by[0].values()][0]?.hours === 1;
    const head = `<tr><th></th><th style="background:color-mix(in srgb,var(--pc) 55%,transparent)">${esc(T('Media'))}<span class="d">${esc(T('di ${series.size} modelli', series.length))}</span></th>${series.map(s => `<th>${esc(s.name)}<span class="d">${esc(T(s.detail))}</span><span class="d" style="font-size:11px;font-weight:700;color:var(--on-surface)">${deg(s.min)}/${deg(s.max)}</span>${s.totalMm > 0 ? `<span class="d" style="font-weight:700;color:${rainColor(s.totalMm, false)}">${esc(formatMm(s.totalMm))}</span>` : ''}</th>`).join('')}</tr>`;
    const rows = starts.map(st => {
      const cells = by.map(m => m.get(st)), pres = cells.filter(Boolean);
      const avg = pres.length ? Math.round(pres.reduce((a, s) => a + s.temp, 0) / pres.length * 10) / 10 : null, rainy = pres.filter(s => (s.mm || 0) >= 0.1).length;
      const d = new Date(st);
      return `<tr><td>${pad2(d.getHours())}${hourly ? '' : `<div class="xs muted">→ ${pad2((d.getHours() + 3) % 24)}</div>`}</td><td class="avg">${avg == null ? '–' : `<b>${deg(avg)}</b><div style="font-size:10px">${rainy === 0 ? esc(T('asciutto')) : `💧 ${rainy}/${pres.length}`}</div>`}</td>
        ${cells.map(s => !s ? '<td class="muted">–</td>' : `<td><span style="font-size:17px">${emoji(s.code, s.isDay)}</span> <b>${deg(s.temp)}</b><div style="font-size:10px;${s.mm >= 0.1 ? `font-weight:700;color:${rainColor(s.mm, s.hours === 1)}` : 'color:var(--on-sv)'}">${s.mm >= 0.1 ? esc(formatMm(s.mm)) : s.wind != null ? Math.round(s.wind) + ' km/h' : ''}</div></td>`).join('')}</tr>`;
    }).join('');
    box.className = ''; box.style.padding = '0';
    box.innerHTML = `<div class="cmp"><table>${head}${rows}</table></div>` + foot;
  } catch (e) {
    if (!$('#cmp')) return;
    box.innerHTML = `<div class="muted">${esc(T('Confronto non disponibile al momento. Riprova.'))}</div><button class="tbtn" id="cmpRetry">${esc(T('Riprova'))}</button>` + foot;
    $('#cmpRetry').onclick = () => openDay(dk, true);
  }
}

// ---------- ricerca ----------
function searchHtml() {
  return `<div class="top"><button class="ibtn" id="back" aria-label="${esc(T('Indietro'))}">←</button><h1 class="title" style="padding:0 0 0 6px;flex:1">${esc(T('Cerca una città'))}</h1></div>
    <div class="col"><input class="field" id="q" placeholder="${esc(T('Es. Napoli, Milano, Bari…'))}" autocomplete="off" enterkeyhint="search" style="background:color-mix(in srgb,var(--surface) 88%,transparent)">
    <div id="results" style="display:flex;flex-direction:column;gap:8px"></div></div>`;
}
function afterSearch() {
  $('#back').onclick = () => go('home');
  const q = $('#q'), res = $('#results'); let tm = null, seq = 0;
  const row = (c, i, rm) => `<div style="display:flex;gap:6px"><button class="res" data-i="${i}"><span>📍</span><div style="flex:1"><b>${esc(c.name)}</b><span>${esc([c.region !== c.name ? c.region : null, c.country].filter(Boolean).join(', '))}</span></div></button>${rm ? `<button class="ibtn" data-rm="${i}" aria-label="${esc(T('Rimuovi ${city.displayName} dalle recenti', c.name))}">✕</button>` : ''}</div>`;
  const showRecents = () => {
    res.innerHTML = state.recents.length ? `<h2 class="h" style="color:var(--on-sky)">${esc(T('Città recenti'))}</h2>` + state.recents.map((c, i) => row(c, i, true)).join('') : card(`<div class="center">${esc(T("Scrivi almeno due lettere. L'orsetto VIP cercherà la città su Open-Meteo."))}</div>`);
    res.querySelectorAll('[data-i]').forEach(b => b.onclick = () => setPlace(state.recents[+b.dataset.i], true));
    res.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { state.recents.splice(+b.dataset.rm, 1); store.set('recents', state.recents); showRecents(); });
  };
  showRecents();
  q.oninput = () => {
    clearTimeout(tm); const v = q.value.trim(); if (v.length < 2) { showRecents(); return; }
    tm = setTimeout(async () => {
      const my = ++seq;
      try {
        const list = await searchCities(v); if (my !== seq) return;
        res.innerHTML = list.length ? list.map((c, i) => row(c, i, false)).join('') : card(`<div class="center">${esc(T('Nessuna città trovata con questo nome. Il vento si è portato via la mappa: prova a scriverlo diversamente.'))}</div>`);
        res.querySelectorAll('[data-i]').forEach(b => b.onclick = () => setPlace(list[+b.dataset.i], true));
      } catch (e) { res.innerHTML = card(`<div class="center">${esc(T('Il servizio meteo non risponde. Riprova tra poco.'))}</div>`); }
    }, 350);
  };
  q.focus();
}

// ---------- impostazioni ----------
const sw = (id, title, sub, on) => `<label class="srow"><span class="tx"><b>${esc(title)}</b><span>${esc(sub)}</span></span><input type="checkbox" class="sw" id="${id}" ${on ? 'checked' : ''}></label>`;
const radioRow = (id, on, title, sub) => `<div class="mode" id="${id}"><span class="radio ${on ? 'on' : ''}"></span><span class="tx"><b>${esc(title)}</b><br><span class="small muted" style="font-weight:500">${esc(sub)}</span></span></div>`;
let newJokeMood = null;
function settingsHtml() {
  const langs = ['auto', ...LANGS].map(l => `<button class="fchip ${S.language === l ? 'on' : ''}" data-lang="${l}">${l === 'auto' ? '🌐 ' + esc(T('Automatica')) : LANG_NAMES[l].join(' ')}</button>`).join('');
  const styles = [['bears', T('Orsetti')], ['cats', T('Gattini')], ['volty', 'Metal Kawaii'], ['personal', T('Le mie immagini')], ['none', T('Nessuno (solo dati)')]];
  const sdesc = { bears: T("Gli orsetti pastello, con il tema chiaro o scuro che hai scelto in «Aspetto»."), cats: T("Il gattino nero con gli occhi dorati: si nasconde nella scatola quando tuona, si scioglie col caldo e ha battute tutte sue. Tema chiaro o scuro come in «Aspetto»."), volty: T("Volty, la mascotte originale Metal Kawaii: nero, viola e argento, luci da palco e battute da concerto."), personal: T("Le tue immagini al posto della mascotte, una per ogni meteo, più uno sfondo facoltativo. Restano solo su questo telefono. Dove manca un'immagine compare Volty. Nel tema personale le battute sono quelle «da concerto»."), none: T("Solo il meteo: niente mascotte e niente battute.") }[S.style];
  const personal = S.style === 'personal' ? `<div class="small muted" style="margin-top:10px">${esc(T("Fino a 3 immagini per meteo: si alternano a ogni nuova battuta o tocco. Quelle in «Notte» si usano quando fuori è buio, qualunque sia il meteo."))}</div>` +
    SLOTS.map(slot => { const ks = keysOf(slot).filter(k => k in imgDB.cache); return `<div class="slotc"><div style="display:flex;align-items:center;gap:8px"><div style="flex:1"><b>${esc(slot === 'night' ? T('Notte') : moodLabel(slot))}</b><div class="xs muted">${esc(ks.length ? T('${keys.size} di ${MascotSlots.MAX_PER_SLOT} immagini', ks.length, 3) : slot === 'night' ? T('Nessuna: di notte si usano le immagini del meteo') : T('Nessuna: compare Volty'))}</div></div>${ks.length < 3 ? `<button class="obtn" data-add="${slot}">${esc(T('Aggiungi'))}</button>` : ''}</div><div class="thumbs">${ks.map(k => `<span style="text-align:center"><img src="${imgDB.cache[k]}" alt=""><br><button class="tbtn" style="min-height:32px;padding:4px 8px" data-del="${k}">${esc(T('Togli'))}</button></span>`).join('')}</div></div>`; }).join('') +
    `<div class="slotc"><div style="display:flex;align-items:center;gap:8px"><div style="flex:1"><b>${esc(T('Sfondo della Home'))}</b><div class="xs muted">${esc(imgDB.cache.BACKGROUND ? T('Immagine personale') : T('Nessuno sfondo'))}</div></div><button class="obtn" data-add="BACKGROUND">${esc(imgDB.cache.BACKGROUND ? T('Cambia') : T('Scegli'))}</button>${imgDB.cache.BACKGROUND ? `<button class="tbtn" data-del="BACKGROUND">${esc(T('Togli'))}</button>` : ''}</div></div>
    <div class="xs muted" style="margin-top:8px">${esc(T("Consiglio: le immagini con sfondo trasparente (PNG) stanno meglio al posto della mascotte; quelle con sfondo pieno rendono di più come sfondo della Home."))}</div><input type="file" accept="image/*" id="pick" hidden>` : '';
  const moods = [null, ...MOODS].map(m => `<button class="fchip ${newJokeMood === m ? 'on' : ''}" data-jm="${m || ''}">${esc(m ? moodLabel(m) : T('Sempre'))}</button>`).join('');
  const intervals = [[30, '30 min'], [60, T('1 ora')], [180, T('3 ore')], [360, T('6 ore')]].map(([v, l]) => `<button class="fchip ${S.updateInterval === v ? 'on' : ''}" data-int="${v}">${esc(l)}</button>`).join('');
  const pts = PRIVACY().map(p => `<div class="pv" style="margin-top:10px"><span class="ic">${p[0]}</span><div><b>${esc(p[1])}</b><div class="small muted" style="font-weight:500">${esc(p[2])}</div></div></div>`).join('');
  return `<div class="top"><button class="ibtn" id="back" aria-label="${esc(T('Indietro'))}">←</button><h1 class="title" style="padding:0 0 0 6px;flex:1">${esc(T('Impostazioni'))}</h1></div><div class="col">
  ${card(`<h2>${esc(T('🌐 Lingua'))}</h2><div class="small muted" style="font-weight:500">${esc(T('«Automatica» usa la lingua del telefono.'))}</div><div class="fchips">${langs}</div>`)}
  ${card(`<h2>${esc(T('Stile'))}</h2><div class="small muted" style="font-weight:500">${esc(T("Scegli la mascotte e i colori dell'app."))}</div><div class="fchips">${styles.map(([k, l]) => `<button class="fchip ${S.style === k ? 'on' : ''}" data-style="${k}">${esc(l)}</button>`).join('')}</div>
    <div class="small muted" style="margin-top:8px;font-weight:500">${esc(sdesc)}</div>${S.style !== 'none' ? sw('memeEnabled', T('Mostra battute'), T('Il fumetto sopra la mascotte. Spegnilo per una schermata più sobria.'), S.memeEnabled) : ''}${personal}`)}
  ${card(`<h2>${esc(T('Posizione'))}</h2>${radioRow('modeManual', S.locationMode === 'manual', T('Città manuale'), state.manual ? [state.manual.name, state.manual.region, state.manual.country].filter(Boolean).join(', ') : T('Nessuna città scelta: usa la ricerca 🔍'))}
    ${radioRow('modeAuto', S.locationMode === 'auto', T("Automatica durante l'utilizzo"), T("Rileva la città solo quando l'app è aperta."))}
    ${sw('snap', T('Meteo del punto esatto'), T("Facoltativa. Di base l'app usa il punto del comune, uguale su ogni telefono e alla ricerca manuale. Attivala per il meteo di dove sei esattamente (può variare un po' tra telefoni)."), !S.snapToComune)}
    ${S.locationMode === 'auto' ? `<button class="obtn" id="locNow" style="margin-top:6px">${esc(state.locating ? T('Rilevamento…') : T('Rileva ora'))}</button>` : ''}
    <div class="xs muted" style="margin-top:10px">${esc(T("La posizione serve solo a scegliere la città per il meteo: niente pubblicità né profilazione. Basta la posizione approssimativa (quella precisa è facoltativa); le coordinate (arrotondate a ~1 km, o ~500 m con «Meteo del punto esatto») vanno a Open-Meteo, il nome della città lo ricava il servizio di sistema del telefono, se presente. Per tornare alla città manuale basta sceglierla qui sopra; i permessi si revocano da «Gestisci permessi»."))}</div>
    <div class="xs muted" style="margin-top:6px">${esc(tr('Sul web la posizione si rileva solo con l\'app aperta: la modalità in background c\'è solo nell\'app Android.', 'On the web the location is detected only while the app is open: background mode is only in the Android app.', 'Im Web wird der Standort nur bei geöffneter App ermittelt: Der Hintergrundmodus gibt es nur in der Android-App.', 'Sur le web, la position n\'est détectée qu\'avec l\'app ouverte : le mode arrière-plan existe seulement dans l\'app Android.', 'En la web la ubicación solo se detecta con la app abierta: el modo en segundo plano solo está en la app de Android.', 'Na web a localização só é detetada com a app aberta: o modo em segundo plano só existe na app Android.', 'Op het web wordt de locatie alleen bepaald als de app open is: de achtergrondmodus is er alleen in de Android-app.'))}</div>`)}
  ${card(`<h2>${esc(T('Aggiornamento automatico'))}</h2>${sw('autoUpdate', T('Aggiorna il meteo da solo'), tr("Con l'app aperta.", 'While the app is open.', 'Bei geöffneter App.', "Avec l'app ouverte.", 'Con la app abierta.', 'Com a app aberta.', 'Als de app open is.'), S.autoUpdate)}
    <div class="small" style="margin-top:6px;font-weight:700">${esc(T('Frequenza:'))}</div><div class="fchips">${intervals}</div>
    <div class="xs muted" style="margin-top:8px">${esc(T("All'apertura i dati vengono comunque aggiornati se hanno più di 15 minuti."))}</div>
    <div class="xs muted" style="margin-top:4px">${esc(state.lastOk ? T('Ultimo aggiornamento riuscito: ${formatUpdated(state.lastSuccessAt)}', formatUpdated(state.lastOk)) : T('Ultimo aggiornamento riuscito: mai'))}</div>
    <button class="obtn" id="updNow" style="margin-top:8px">${esc(T('Aggiorna ora'))}</button>`)}
  ${card(`<h2>${esc(T('Notifiche'))}</h2><div class="small muted" style="font-weight:500;margin-top:4px">${esc(tr('Sul web le notifiche non sono disponibili: per allerte, pioggia in arrivo e previsione di domani serve l\'app Android. Le allerte ufficiali compaiono comunque in Home quando apri l\'app.', 'Notifications are not available on the web: alerts, incoming rain and tomorrow\'s forecast need the Android app. Official alerts still appear on the home screen when you open the app.', 'Im Web gibt es keine Benachrichtigungen: Für Warnungen, Regen und die Vorhersage für morgen braucht es die Android-App. Offizielle Warnungen erscheinen trotzdem auf dem Startbildschirm, wenn du die App öffnest.', 'Les notifications ne sont pas disponibles sur le web : alertes, pluie en approche et prévision de demain nécessitent l\'app Android. Les alertes officielles apparaissent quand même à l\'accueil quand tu ouvres l\'app.', 'En la web no hay notificaciones: para avisos, lluvia y la previsión de mañana hace falta la app de Android. Los avisos oficiales aparecen igualmente en el inicio al abrir la app.', 'Na web não há notificações: para avisos, chuva a caminho e previsão de amanhã é precisa a app Android. Os avisos oficiais aparecem na mesma no início quando abres a app.', 'Op het web zijn er geen meldingen: voor waarschuwingen, regen en de verwachting voor morgen heb je de Android-app nodig. Officiële waarschuwingen verschijnen wel op het startscherm als je de app opent.'))}</div>`)}
  ${card(`<h2>${esc(T("Nome dell'app"))}</h2><div class="small muted" style="font-weight:500">${esc(T('Compare in alto nella schermata principale.'))}</div><input class="field" id="appName" maxlength="40" value="${esc(S.appName)}" style="margin-top:8px"><button class="tbtn" id="resetName">${esc(T('Ripristina nome predefinito'))}</button>`)}
  ${card(`<h2>${esc(T('Aspetto'))}</h2><div class="fchips">${[['system', T('Automatico')], ['light', T('Chiaro')], ['dark', T('Scuro')]].map(([k, l]) => `<button class="fchip ${S.theme === k ? 'on' : ''}" data-theme="${k}">${esc(l)}</button>`).join('')}</div>
    ${sw('reducedMotion', T('Animazioni ridotte'), T('Ferma nuvole e orsetti: consuma ancora meno batteria.'), S.reducedMotion)}
    ${sw('roundedTemps', T('Temperature arrotondate'), T("Mostra 8° invece di 7,8° nella scheda principale e nel dettaglio ora per ora dei giorni."), S.roundedTemps)}
    ${sw('showAirQuality', T("Qualità dell'aria"), T("Mostra l'indice europeo della qualità dell'aria nella card «Dettagli» (dati CAMS). Una richiesta in più a ogni aggiornamento."), S.showAirQuality)}
    ${sw('showIceRisk', T('Rischio ghiaccio (sperimentale)'), T("Stima dalle previsioni meteo (non da sensori stradali) se nelle prossime 24 ore sulle strade può formarsi ghiaccio o brina. Indicazione per la zona: tocca il riquadro nei Dettagli per i limiti."), S.showIceRisk)}`)}
  ${S.style !== 'none' ? card(`<h2>${esc(T('Modalità meme'))}</h2>${sw('onlyCustomJokes', T('Solo le mie battute'), T('Usa esclusivamente le battute personalizzate (quando ce ne sono per il meteo attuale).'), S.onlyCustomJokes)}`) : ''}
  ${S.style !== 'none' ? card(`<h2>${esc(T('Battute personalizzate'))}</h2><div class="small muted" style="font-weight:500">${esc(T("Aggiungi battute ispirate alle live. Scrivile tu: evita di attribuire frasi inventate a persone reali."))}</div>
    <textarea class="field" id="newJoke" rows="3" maxlength="240" placeholder="${esc(T("Es. L'orsetto ha chiesto alla chat se oggi serve l'ombrello…"))}" style="margin-top:8px"></textarea>
    <div class="small" style="margin-top:8px;font-weight:700">${esc(T('Quando mostrarla:'))}</div><div class="fchips">${moods}</div>
    <button class="btn" id="addJoke" style="margin-top:10px">＋ ${esc(T('Aggiungi battuta'))}</button>
    ${S.customJokes.map((j, i) => `<hr><div style="display:flex;align-items:center;gap:8px"><div style="flex:1"><div>${esc(j.text)}</div><div class="xs muted">${esc(j.mood ? moodLabel(j.mood) : T('Qualsiasi meteo'))}</div></div><button class="ibtn" data-dj="${i}" aria-label="${esc(T('Elimina battuta'))}">🗑️</button></div>`).join('')}`) : ''}
  ${card(`<h2>${esc(T('Progetto e privacy'))}</h2>${pts}<hr><b>${esc(T('Fonti e licenze'))}</b><div class="xs muted">Open-Meteo · Copernicus · LibreWXR · OpenStreetMap · MeteoAlarm · SLF</div>
    <div id="srcList" hidden>${SOURCES().map(s => `<div class="xs muted" style="margin-top:4px"><b>${esc(s[0])}</b> · ${esc(s[1])}</div>`).join('')}</div>
    <button class="tbtn" id="srcToggle">${esc(T('Mostra fonti e licenze'))}</button><br><button class="obtn" id="about" style="margin-top:4px">ⓘ ${esc(T('Informazioni sul progetto'))}</button>`)}
  </div>`;
}
function afterSettings() {
  const on = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
  on('back', () => { normalizeName(); go('home'); });
  const set = (k, v, reload) => { S[k] = v; saveS(); if (reload) { state.forecast && refresh(true); } render(); };
  document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { set('language', b.dataset.lang); slfCache = null; if (state.forecast) refresh(true); });
  document.querySelectorAll('[data-style]').forEach(b => b.onclick = () => { S.style = b.dataset.style; saveS(); state.joke = null; updateMood(true); render(); });
  document.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => set('theme', b.dataset.theme));
  document.querySelectorAll('[data-int]').forEach(b => b.onclick = () => { set('updateInterval', +b.dataset.int); schedule(); });
  [['memeEnabled'], ['reducedMotion'], ['roundedTemps'], ['onlyCustomJokes'], ['showAirQuality', true], ['showIceRisk', true], ['autoUpdate']].forEach(([k, reload]) => {
    const e = document.getElementById(k); if (e) e.onchange = () => { set(k, e.checked, reload); if (k === 'autoUpdate') schedule(); if (k === 'onlyCustomJokes') nextJoke(false); };
  });
  const snap = $('#snap'); snap.onchange = () => { S.snapToComune = !snap.checked; saveS(); if (S.locationMode === 'auto') locate(true); };
  on('modeManual', () => { S.locationMode = 'manual'; saveS(); if (state.manual) setPlace(state.manual, false); else go('search'); });
  on('modeAuto', () => { S.locationMode = 'auto'; saveS(); render(); locate(true); });
  on('locNow', () => locate(true));
  on('updNow', () => refresh());
  const nm = $('#appName'); nm.oninput = () => { S.appName = nm.value; saveS(); };
  on('resetName', () => { S.appName = DEFAULTS.appName; saveS(); render(); });
  document.querySelectorAll('[data-jm]').forEach(b => b.onclick = () => { const v = $('#newJoke').value; newJokeMood = b.dataset.jm || null; render(); $('#newJoke').value = v; });
  on('addJoke', () => { const t = $('#newJoke').value.trim(); if (!t) return; S.customJokes = [...S.customJokes, { text: t, mood: newJokeMood }]; saveS(); render(); });
  document.querySelectorAll('[data-dj]').forEach(b => b.onclick = () => { S.customJokes.splice(+b.dataset.dj, 1); saveS(); render(); });
  on('srcToggle', () => { const l = $('#srcList'); l.hidden = !l.hidden; $('#srcToggle').textContent = l.hidden ? T('Mostra fonti e licenze') : T('Nascondi fonti'); });
  on('about', () => { state.introFromSettings = true; go('intro'); });
  let slot = null; const pick = $('#pick');
  document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { slot = b.dataset.add; pick.click(); });
  if (pick) pick.onchange = async () => {
    const f = pick.files[0]; if (!f || !slot) return;
    const url = await fileToDataUrl(f, slot === 'BACKGROUND' ? 1400 : 700);
    const key = slot === 'BACKGROUND' ? 'BACKGROUND' : keysOf(slot).find(k => !(k in imgDB.cache));
    if (key) await imgDB.put(key, url); pick.value = ''; render();
  };
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await imgDB.del(b.dataset.del); render(); });
}
function normalizeName() { S.appName = (S.appName || '').trim() || DEFAULTS.appName; saveS(); }

// testi della card «Progetto e privacy» (PrivacyTexts), con le differenze del web
function PRIVACY() {
  return [
    ['🚫', T('Niente account né pubblicità'), T('App fan-made non ufficiale. Nessun servizio Google: funziona anche senza Play Services o con microG.')],
    ['📱', T('I tuoi dati restano qui'), tr('Impostazioni, città, battute e immagini sono salvate solo in questo browser.', 'Settings, cities, jokes and pictures are saved only in this browser.', 'Einstellungen, Orte, Sprüche und Bilder werden nur in diesem Browser gespeichert.', 'Réglages, villes, blagues et images sont enregistrés uniquement dans ce navigateur.', 'Ajustes, ciudades, chistes e imágenes se guardan solo en este navegador.', 'Definições, cidades, piadas e imagens ficam guardadas só neste navegador.', 'Instellingen, steden, grappen en afbeeldingen worden alleen in deze browser bewaard.')],
    ['📍', T('Meteo e radar: coordinate arrotondate'), T('Previsioni, Dettagli, mare e radar ricevono solo una posizione approssimata (~1 km, ~500 m con «Meteo del punto esatto»). Se cerchi una città si invia il suo nome.')],
    ['🗺️', T('Allerte e valanghe: nessuna posizione'), T("L'app scarica il bollettino di tutto il paese (Italia o Svizzera) e trova la tua zona qui sul telefono.")],
    ['🛰️', T('GPS facoltativo'), tr('La posizione precisa non lascia il telefono: viene arrotondata prima di ogni richiesta. Il nome del comune arriva da OpenStreetMap (Nominatim).', 'Your precise location never leaves the phone: it is rounded before every request. The town name comes from OpenStreetMap (Nominatim).', 'Der genaue Standort verlässt das Telefon nicht: er wird vor jeder Anfrage gerundet. Der Ortsname kommt von OpenStreetMap (Nominatim).', 'La position précise ne quitte pas le téléphone : elle est arrondie avant chaque requête. Le nom de la commune vient d\'OpenStreetMap (Nominatim).', 'La ubicación precisa no sale del teléfono: se redondea antes de cada petición. El nombre del municipio viene de OpenStreetMap (Nominatim).', 'A localização precisa não sai do telemóvel: é arredondada antes de cada pedido. O nome do concelho vem do OpenStreetMap (Nominatim).', 'Je precieze locatie verlaat de telefoon niet: die wordt voor elk verzoek afgerond. De plaatsnaam komt van OpenStreetMap (Nominatim).')],
    ['🌐', 'IP', tr('Come ogni sito, i servizi meteo e GitHub (che ospita la pagina) vedono il tuo indirizzo IP.', 'Like any website, the weather services and GitHub (which hosts the page) see your IP address.', 'Wie bei jeder Website sehen die Wetterdienste und GitHub (Host der Seite) deine IP-Adresse.', 'Comme pour tout site, les services météo et GitHub (qui héberge la page) voient ton adresse IP.', 'Como en cualquier web, los servicios meteorológicos y GitHub (que aloja la página) ven tu dirección IP.', 'Como em qualquer site, os serviços meteorológicos e o GitHub (que aloja a página) veem o teu endereço IP.', 'Zoals bij elke website zien de weerdiensten en GitHub (dat de pagina host) je IP-adres.')],
  ];
}
function SOURCES() {
  return [
    [T('Meteo'), T('Open-Meteo.com (CC BY 4.0): ECMWF IFS, media di più modelli, modello locale (ICON-2i o MeteoSwiss)')],
    [T("Qualità dell'aria"), 'Copernicus CAMS'], [T('Mare'), 'Open-Meteo Marine'],
    ['Radar', T('LibreWXR (CC BY 4.0), con dati della Protezione Civile (CC BY-SA 4.0) e della rete OPERA')],
    [T('Mappa'), '© OpenStreetMap contributors (ODbL)'],
    [T('Allerte'), T('MeteoAlarm/EUMETNET (equivalente a CC BY 4.0): Aeronautica Militare, MeteoSvizzera')],
    [T('Valanghe'), T('WSL Istituto per lo studio della neve e delle valanghe SLF, www.slf.ch (CC BY 4.0)')],
    [T('Fase lunare'), T('calcolata sul telefono')],
  ];
}

// ---------- informazioni sul progetto ----------
function introHtml() {
  const sub = { bears: "Il meteo vero, raccontato da orsetti un po' drammatici.", cats: "Il meteo vero, raccontato da un gattino nero un po' pigro.", volty: 'Il meteo vero, con Volty e lo spirito Metal Kawaii.', personal: 'Il meteo vero, con le tue immagini.', none: 'Il meteo vero, chiaro e senza fronzoli.' }[S.style];
  const row = showsMascot() ? `<div style="display:flex;justify-content:center;gap:4px">${['sun', 'rain', 'cold'].map(m => mascotSvg(m, false, 'mascot" style="width:100px;height:100px')).join('')}</div>` : '';
  return `<div class="col" style="padding-top:28px;text-align:center"><h1 style="margin:0;font-size:30px;color:var(--on-sky)">${esc(S.appName)}</h1><div style="color:var(--on-sky);opacity:.85">${esc(T(sub))}</div>${row}
    ${card(`<h2>${esc(T('Un progetto fatto dai fan'))}</h2><p class="muted" style="text-align:left;white-space:pre-line">${esc(T("Kawaii Meteo è un'app amatoriale, fatta da fan per divertimento. Non è un'app ufficiale e non è collegata, sponsorizzata o approvata da nessun creator, marchio o servizio meteo.\n\nMascotte, disegni e battute sono originali: niente loghi, foto o frasi di persone reali. Le battute personalizzate le scrivi tu e restano solo sul tuo telefono."))}</p>`)}
    ${card(`<h2>${esc(T('Cosa fa'))}</h2><p class="muted" style="text-align:left;white-space:pre-line">${esc(T("☀️ Previsioni reali da Open-Meteo: adesso, ora per ora e 14 giorni. Modello ECMWF, media di più modelli per la temperatura dei primi giorni, modello locale ad alta risoluzione (es. ICON-2i in Italia) e radar per la pioggia di adesso.\n⚠️ Allerte ufficiali in Italia e Svizzera (MeteoAlarm) e valanghe SLF; altrove solo stime calcolate dalle previsioni.\n🔎 Dettagli: UV, qualità dell'aria, sole e luna, nebbia e rischio ghiaccio (facoltativo).\n🎨 Stili a scelta: orsetti, gattino nero, Volty (Metal Kawaii), le tue immagini oppure solo dati, con battute a tema in 7 lingue.\n🔒 Niente account, niente pubblicità, niente servizi Google: funziona anche senza Play Services o con microG. Coordinate arrotondate; allerte e valanghe filtrate sul telefono."))}</p>
      <p class="muted small" style="text-align:left;font-weight:500">${esc(tr('Versione web: stessi dati e stessi calcoli dell\'app Android. Senza notifiche e senza widget, che sul web non sono possibili.', 'Web version: same data and same calculations as the Android app. No notifications and no widget, which are not possible on the web.', 'Web-Version: gleiche Daten und Berechnungen wie die Android-App. Ohne Benachrichtigungen und Widget, die im Web nicht möglich sind.', 'Version web : mêmes données et mêmes calculs que l\'app Android. Sans notifications ni widget, impossibles sur le web.', 'Versión web: mismos datos y cálculos que la app de Android. Sin notificaciones ni widget, que en la web no son posibles.', 'Versão web: os mesmos dados e cálculos da app Android. Sem notificações nem widget, que na web não são possíveis.', 'Webversie: dezelfde gegevens en berekeningen als de Android-app. Zonder meldingen en widget, die op het web niet mogelijk zijn.'))}</p>`)}
    <button class="btn" id="cont">${esc(state.introFromSettings ? T('Torna alle impostazioni') : T('Continua'))}</button></div>`;
}
document.addEventListener('click', e => {
  if (e.target.id === 'cont') { if (state.introFromSettings) { state.introFromSettings = false; go('settings'); } else { S.introSeen = true; saveS(); go('home'); } }
});

// ---------- avvio ----------
(async function start() {
  setLang(S.language);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => render());
  imgDB.cache = await imgDB.all();
  restoreCache();
  if (state.forecast) updateMood(true);
  render();
  if (S.locationMode === 'auto') locate(false); else refresh(!!state.forecast);
  schedule();
})();
