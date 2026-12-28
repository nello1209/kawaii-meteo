// Logica pura, tradotta dall'app Android (BearMood, WeatherCodes, IceRisk, MoonPhase, MeteoAlarm, SlfAvalanche, MarineLogic, DayDetail, RadarLogic, JokeEngine).

// ---------- codici meteo ----------
function kind(c) {
  if (c === 0 || c === 1) return 'clear';
  if (c === 2 || c === 3) return 'clouds';
  if (c === 45 || c === 48) return 'fog';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c === 95 || c === 96 || c === 99) return 'storm';
  return 'clouds';
}
function codeText(code) {
  const C = {
    0: 'Sereno', 1: 'Poco nuvoloso', 2: 'Parzialmente nuvoloso', 3: 'Coperto', 45: 'Nebbia', 48: 'Nebbia con brina',
    51: 'Pioviggine leggera', 53: 'Pioviggine', 55: 'Pioviggine intensa', 56: 'Pioviggine gelata', 57: 'Pioviggine gelata',
    61: 'Pioggia debole', 63: 'Pioggia', 65: 'Pioggia forte', 66: 'Pioggia gelata', 67: 'Pioggia gelata',
    71: 'Neve debole', 73: 'Neve', 75: 'Neve forte', 77: 'Granuli di neve', 80: 'Rovesci leggeri', 81: 'Rovesci', 82: 'Rovesci violenti',
    85: 'Rovesci di neve', 86: 'Forti rovesci di neve', 95: 'Temporale', 96: 'Temporale con grandine', 99: 'Temporale con grandine',
  };
  return T(C[code] || 'Condizioni non disponibili');
}
function emoji(code, isDay = true) {
  if (code === 0) return isDay ? '☀️' : '🌙';
  if (code === 1) return isDay ? '🌤️' : '🌙';
  if (code === 2) return isDay ? '⛅' : '☁️';
  if (code === 3) return '☁️';
  if (code === 45 || code === 48) return '🌫️';
  if (code >= 51 && code <= 57) return isDay ? '🌦️' : '🌧️';
  if ((code >= 61 && code <= 67) || code === 82) return '🌧️';
  if (code === 80 || code === 81) return isDay ? '🌦️' : '🌧️';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '❄️';
  if (code === 95 || code === 96 || code === 99) return '⛈️';
  return '❔';
}
// pioggia "adesso" dai modelli (WeatherCodes.withPrecipitation)
function withPrecip(code, mm, t) {
  if (mm == null || mm <= 0) return code;
  const k = kind(code); if (k === 'rain' || k === 'snow' || k === 'storm') return code;
  return t <= 0.5 ? 71 : mm < 0.1 ? 51 : mm < 0.5 ? 61 : 63;
}
// icona coerente con i millimetri (WeatherCodes.coherent)
function coherent(code, mm, t, daily) {
  if (mm == null) return code;
  if (mm <= 0) return kind(code) === 'rain' ? 3 : code;
  if (code > 3 || code < 0) return code;
  const heavy = mm >= (daily ? 5 : 1), cold = t != null && t <= 1;
  return cold ? (heavy ? 73 : 71) : code <= 2 ? (heavy ? 81 : 80) : (heavy ? 63 : 61);
}
const veiledSun = (code, day, low, dir) => !!day && code === 3 && low != null && low < 30 && dir != null && dir >= 120;

// ---------- mascotte ----------
const MOODS = ['sun', 'rain', 'storm', 'hot', 'cold', 'wind', 'cloudy'];
function moodFrom(code, t, wind) {
  const k = kind(code);
  if (k === 'storm') return 'storm'; if (k === 'rain') return 'rain'; if (k === 'snow') return 'cold';
  if ((wind || 0) >= 35) return 'wind'; if (t >= 30) return 'hot'; if (t <= 7) return 'cold';
  if (k === 'clear') return 'sun'; return 'cloudy';
}
const showsNightPose = (mood, night) => night && mood === 'sun';
function moodLabel(m) { return T({ sun: 'Sole', rain: 'Pioggia', storm: 'Temporale', hot: 'Caldo', cold: 'Freddo', wind: 'Vento', cloudy: 'Nuvoloso' }[m]); }

// battute (JokeEngine): specifiche contano doppio, si evitano le ultime uscite
function jokeCandidates(mood, isDay, custom, onlyCustom, style) {
  const J = JOKES, L = LANG;
  const customFor = custom.filter(j => !j.mood || j.mood === mood).map(j => j.text);
  if (onlyCustom && customFor.length) return [...new Set(customFor)];
  const cat = style === 'cats', metal = style === 'volty';
  const night = showsNightPose(mood, !isDay);
  let specific;
  if (cat) specific = night ? J.cats.night[L] : (J.cats.by_mood[L][mood] || []);
  else if (night) specific = metal ? J.bears.metal_clear_night[L] : J.bears.clear_night[L];
  else specific = ((metal ? J.bears.metal_by_mood : J.bears.by_mood)[L][mood]) || [];
  const base = [...specific, ...specific, ...(cat ? J.cats.generic[L] : metal ? J.bears.metal_generic[L] : J.bears.generic[L])];
  if (!isDay && !metal && !cat) base.push(...J.bears.night[L]);
  base.push(...customFor, ...customFor);
  return base;
}
function pickJoke(mood, isDay, custom, onlyCustom, style, recent) {
  const pool = jokeCandidates(mood, isDay, custom, onlyCustom, style);
  const unique = [...new Set(pool)];
  if (unique.length <= 1) return unique[0] || JOKES.bears.generic[LANG][0];
  const avoidCount = Math.min(recent.length, Math.floor(unique.length / 2) + 1, unique.length - 1);
  const avoid = new Set(recent.slice(recent.length - avoidCount));
  let f = pool.filter(j => !avoid.has(j));
  if (!f.length) f = pool.filter(j => j !== recent[recent.length - 1]);
  return f[Math.floor(Math.random() * f.length)];
}

// ---------- dettagli ----------
function uvLevel(uv) { const r = Math.round(uv); return r <= 2 ? 0 : r <= 5 ? 1 : r <= 7 ? 2 : r <= 10 ? 3 : 4; }
const uvLabel = uv => T(['Basso', 'Moderato', 'Alto', 'Molto alto', 'Estremo'][uvLevel(uv)]);
function aqiLevel(a) { return a <= 20 ? 0 : a <= 40 ? 1 : a <= 60 ? 2 : a <= 80 ? 3 : a <= 100 ? 4 : 5; }
const aqiLabel = a => T(['Buona', 'Discreta', 'Moderata', 'Scarsa', 'Molto scarsa', 'Pessima'][aqiLevel(a)]);
const visibilityText = m => `${Math.max(50, Math.round(m / 50) * 50)} m`;

// fase lunare calcolata sul telefono (stesse formule di SunCalc usate nell'app)
function moonAt(date) {
  const RAD = Math.PI / 180, OB = RAD * 23.4397, d = (date.getTime() - 946728000000) / 86400000;
  const ra = (l, b) => Math.atan2(Math.sin(l) * Math.cos(OB) - Math.tan(b) * Math.sin(OB), Math.cos(l));
  const dec = (l, b) => Math.asin(Math.sin(b) * Math.cos(OB) + Math.cos(b) * Math.sin(OB) * Math.sin(l));
  const m = RAD * (357.5291 + 0.98560028 * d);
  const c = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  const sl = m + c + RAD * 102.9372 + Math.PI, sDec = dec(sl, 0), sRa = ra(sl, 0);
  const ml = RAD * (218.316 + 13.176396 * d), mm = RAD * (134.963 + 13.064993 * d), mf = RAD * (93.272 + 13.229350 * d);
  const l = ml + RAD * 6.289 * Math.sin(mm), b = RAD * 5.128 * Math.sin(mf), dist = 385001 - 20905 * Math.cos(mm);
  const mDec = dec(l, b), mRa = ra(l, b), sDist = 149598000;
  const phi = Math.acos(Math.max(-1, Math.min(1, Math.sin(sDec) * Math.sin(mDec) + Math.cos(sDec) * Math.cos(mDec) * Math.cos(sRa - mRa))));
  const inc = Math.atan2(sDist * Math.sin(phi), dist - sDist * Math.cos(phi));
  const angle = Math.atan2(Math.cos(sDec) * Math.sin(sRa - mRa), Math.sin(sDec) * Math.cos(mDec) - Math.cos(sDec) * Math.sin(mDec) * Math.cos(sRa - mRa));
  const illumination = (1 + Math.cos(inc)) / 2;
  let phase = 0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / Math.PI; phase = ((phase % 1) + 1) % 1;
  const p = phase, idx = p < 0.03 || p >= 0.97 ? 0 : p < 0.22 ? 1 : p < 0.28 ? 2 : p < 0.47 ? 3 : p < 0.53 ? 4 : p < 0.72 ? 5 : p < 0.78 ? 6 : 7;
  const names = ['Luna nuova', 'Luna crescente', 'Primo quarto', 'Gibbosa crescente', 'Luna piena', 'Gibbosa calante', 'Ultimo quarto', 'Luna calante'];
  return { percent: Math.round(illumination * 100), emoji: ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'][idx], name: T(names[idx]) };
}

// rischio ghiaccio (IceRisk), livelli 0 basso / 1 medio / 2 alto
function iceLevel(h, wet) {
  const code = h.code;
  if (code != null && [56, 57, 66, 67].includes(code)) return 2;
  const clearCalm = (h.cloud ?? 100) < 30 && (h.wind ?? 99) < 10;
  const surface = h.soil ?? (h.air != null ? (clearCalm ? h.air - 2 : h.air) : null);
  if (surface == null) return 0;
  if (code != null && [71, 73, 75, 77, 85, 86].includes(code) && surface <= 1) return 2;
  if (surface <= 0 && wet) return 2;
  if (surface <= -2) return 2;
  if (surface <= 0.5) return 1;
  const humid = h.dew != null && h.air != null && h.air - h.dew <= 3;
  if (surface <= 3 && clearCalm && humid) return 1;
  return 0;
}
function iceEvaluate(hours, now) {
  if (!hours.length) return null;
  const s = [...hours].sort((a, b) => a.time - b.time);
  const start = new Date(now); start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 24 * 3600e3);
  const lv = [];
  s.forEach((h, i) => {
    if (h.time < start || h.time >= end) return;
    const wet = s.slice(Math.max(0, i - 5), i + 1).reduce((a, x) => a + (x.mm || 0), 0) >= 0.2;
    lv.push([h, iceLevel(h, wet)]);
  });
  if (!lv.length) return null;
  const max = Math.max(...lv.map(x => x[1]));
  if (max === 0) return { level: 0, from: null, to: null };
  const first = lv.findIndex(x => x[1] === max), last = lv.map(x => x[1]).lastIndexOf(max);
  return { level: max, from: lv[first][0].time, to: new Date(lv[last][0].time.getTime() + 3600e3) };
}
function icePeriod(r, now) {
  if (!r.from) return T('prossime 24 ore');
  const from = r.from, to = r.to || new Date(from.getTime() + 3600e3);
  const range = `${pad2(from.getHours())}–${pad2(to.getHours())}`;
  const tomorrow = dayKey(from) > dayKey(now);
  const night = (!tomorrow && from.getHours() >= 18) || (tomorrow && from.getHours() < 6);
  const intoMorning = dayKey(to) > dayKey(now) && to.getHours() > 7;
  if (night && intoMorning) return T('stanotte e domattina $range', range);
  if (night) return T('stanotte $range', range);
  if (!tomorrow && now.getHours() < 6 && from.getHours() < 12) return T('stamattina $range', range);
  if (!tomorrow) return T('oggi $range', range);
  if (from.getHours() < 12) return T('domattina $range', range);
  return T('domani $range', range);
}

// ---------- allerte MeteoAlarm ----------
const ALERT_TYPES = {
  WIND: ['🌬️', 'Vento'], SNOW_ICE: ['❄️', 'Neve e ghiaccio'], THUNDERSTORM: ['⛈️', 'Temporali'], FOG: ['🌫️', 'Nebbia'], HIGH_TEMP: ['🌡️', 'Caldo'],
  LOW_TEMP: ['🥶', 'Freddo'], COASTAL: ['🌊', 'Mareggiate'], FOREST_FIRE: ['🔥', 'Incendi boschivi'], AVALANCHE: ['🏔️', 'Valanghe'], RAIN: ['🌧️', 'Pioggia'],
  FLOOD: ['🌊', 'Alluvioni'], RAIN_FLOOD: ['🌧️', 'Pioggia e alluvioni'], OTHER: ['⚠️', 'Allerta meteo'],
};
function alertTypeFrom(ev) {
  const e = ev.toLowerCase(), has = s => e.includes(s);
  if (has('rain') && has('flood')) return 'RAIN_FLOOD';
  if (has('thunder')) return 'THUNDERSTORM';
  if (has('snow') || has('ice') || has('slipper')) return 'SNOW_ICE';
  if (has('fog')) return 'FOG';
  if ((has('high') && has('temp')) || has('heat')) return 'HIGH_TEMP';
  if ((has('low') && has('temp')) || has('frost') || has('cold')) return 'LOW_TEMP';
  if (has('coastal')) return 'COASTAL'; if (has('fire')) return 'FOREST_FIRE'; if (has('avalanche')) return 'AVALANCHE';
  if (has('flood')) return 'FLOOD'; if (has('rain')) return 'RAIN'; if (has('wind')) return 'WIND';
  return 'OTHER';
}
function alertLevel(event, severity, title) {
  const e = event.toLowerCase(), t = (title || '').toLowerCase();
  for (const s of [t, e]) {
    if (s.startsWith('red')) return 3; if (s.startsWith('orange') || s.startsWith('amber')) return 2;
    if (s.startsWith('yellow')) return 1; if (s.startsWith('green')) return 0;
  }
  const v = (severity || '').toLowerCase();
  return v === 'extreme' ? 3 : v === 'severe' ? 2 : v === 'moderate' ? 1 : 0;
}
function parseFeed(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const out = [];
  for (const e of doc.getElementsByTagNameNS('http://www.w3.org/2005/Atom', 'entry')) {
    const cap = n => { const x = e.getElementsByTagNameNS('urn:oasis:names:tc:emergency:cap:1.2', n)[0]; const v = x && x.textContent.trim(); return v || null; };
    const id = cap('identifier') || e.getElementsByTagNameNS('http://www.w3.org/2005/Atom', 'id')[0]?.textContent?.trim();
    const area = cap('areaDesc'), event = cap('event');
    if (!id || !area || !event) continue;
    const polys = [...e.getElementsByTagNameNS('urn:oasis:names:tc:emergency:cap:1.2', 'polygon')].map(p => parsePolygon(p.textContent)).filter(Boolean);
    out.push({ id, area, event, severity: cap('severity') || '', messageType: cap('message_type') || cap('msgType') || '', status: cap('status') || '',
      onset: cap('onset') || cap('effective'), expires: cap('expires'), title: e.getElementsByTagNameNS('http://www.w3.org/2005/Atom', 'title')[0]?.textContent?.trim() || '', polys });
  }
  return out;
}
function parsePolygon(text) {
  const pts = (text || '').trim().split(/\s+/).map(p => p.split(',').map(Number)).filter(p => p.length >= 2 && !isNaN(p[0]) && !isNaN(p[1]));
  return pts.length >= 3 ? pts : null;
}
// punto nel poligono ([lat, lon])
function inPoly(poly, lat, lon) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function finishAlerts(entries, now, country) {
  const out = [], seen = new Set();
  for (const e of entries) {
    if (e.status && e.status.toLowerCase() !== 'actual') continue;
    if (e.messageType.toLowerCase() === 'cancel') continue;
    const lvl = alertLevel(e.event, e.severity, e.title);
    const exp = e.expires ? new Date(e.expires) : null;
    if (!exp || isNaN(exp) || lvl === 0 || exp <= now) continue;
    const onset = e.onset ? new Date(e.onset) : null;
    const a = { id: e.id, level: lvl, type: alertTypeFrom(e.event), area: e.area, onset: onset && !isNaN(onset) ? onset : null, expires: exp, country };
    const k = a.type + '|' + a.level + '|' + (a.onset ? a.onset.getTime() : '');
    if (seen.has(k)) continue; seen.add(k); out.push(a);
  }
  return out.sort((a, b) => b.level - a.level || ((a.onset?.getTime() ?? -Infinity) - (b.onset?.getTime() ?? -Infinity)));
}
const norm = s => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}]/gu, '');
const REGIONS = {
  PIEMONTE: ['piemonte'], VALLE_AOSTA: ['valle', 'aosta'], LOMBARDIA: ['lombardia'], TRENTINO: ['trentino', 'bolzano', 'altoadige', 'trento'], VENETO: ['veneto'],
  FRIULI: ['friuli'], LIGURIA: ['liguria'], EMILIA_ROMAGNA: ['emilia', 'romagna'], TOSCANA: ['toscana'], UMBRIA: ['umbria'], MARCHE: ['marche'], LAZIO: ['lazio'],
  ABRUZZO: ['abruzzo'], MOLISE: ['molise'], CAMPANIA: ['campania'], PUGLIA: ['puglia'], BASILICATA: ['basilicata'], CALABRIA: ['calabria'], SICILIA: ['sicilia'], SARDEGNA: ['sardegna'],
};
// capoluoghi di provincia → regione (come nell'app)
const CAPITALS = 'PIEMONTE:45.07,7.69;45.32,8.42;45.45,8.62;44.39,7.55;44.90,8.21;44.91,8.61;45.57,8.05;45.92,8.55|VALLE_AOSTA:45.74,7.32|LOMBARDIA:45.46,9.19;45.70,9.67;45.54,10.22;45.81,9.09;45.13,10.02;45.85,9.39;45.31,9.50;45.16,10.79;45.19,9.16;46.17,9.87;45.82,8.83;45.58,9.27|TRENTINO:46.07,11.12;46.50,11.35|VENETO:45.44,12.33;45.44,10.99;45.55,11.55;45.41,11.88;45.67,12.24;45.07,11.79;46.14,12.22|FRIULI:45.65,13.78;46.06,13.24;45.94,13.62;45.96,12.66|LIGURIA:44.41,8.93;43.89,8.03;44.31,8.48;44.10,9.82|EMILIA_ROMAGNA:44.49,11.34;44.84,11.62;44.22,12.04;44.65,10.93;44.80,10.33;45.05,9.69;44.42,12.20;44.70,10.63;44.06,12.57|TOSCANA:43.77,11.26;43.46,11.88;42.76,11.11;43.55,10.31;43.84,10.50;44.04,10.14;43.72,10.40;43.93,10.91;43.88,11.10;43.32,11.33|UMBRIA:43.11,12.39;42.56,12.65|MARCHE:43.62,13.52;42.85,13.58;43.16,13.72;43.30,13.45;43.91,12.91|LAZIO:41.90,12.50;41.64,13.35;41.47,12.90;42.40,12.86;42.42,12.11|ABRUZZO:42.35,13.40;42.35,14.17;42.46,14.21;42.66,13.70|MOLISE:41.56,14.66;41.59,14.23|CAMPANIA:40.85,14.27;40.91,14.79;41.13,14.78;41.07,14.33;40.68,14.77|PUGLIA:41.12,16.87;41.23,16.29;40.63,17.94;41.46,15.55;40.35,18.17;40.47,17.24|BASILICATA:40.64,15.80;40.67,16.60|CALABRIA:38.91,16.59;39.30,16.25;39.08,17.13;38.11,15.65;38.68,16.10|SICILIA:38.12,13.36;37.31,13.58;37.49,14.06;37.50,15.09;37.57,14.28;38.19,15.55;36.93,14.73;37.08,15.29;38.02,12.51|SARDEGNA:39.22,9.12;40.73,8.56;40.32,9.33;39.90,8.59;40.92,9.50;39.93,9.66;39.17,8.52;39.56,8.90'
  .split('|').flatMap(r => { const [name, pts] = r.split(':'); return pts.split(';').map(p => { const [la, lo] = p.split(',').map(Number); return [la, lo, name]; }); });
const ITALY_NAMES = ['italia', 'italy', 'italien', 'italie', 'italië', 'itália'].map(norm);
const SWISS_NAMES = ['svizzera', 'switzerland', 'schweiz', 'suisse', 'svizra', 'suiza', 'suíça', 'suica', 'zwitserland'].map(norm);
function regionFor(place) {
  const c = place.country ? norm(place.country) : '';
  if (c && !ITALY_NAMES.includes(c)) return null;
  const k = Math.cos(place.lat * Math.PI / 180);
  let best = null, bd = Infinity;
  for (const [la, lo, r] of CAPITALS) { const d = (la - place.lat) ** 2 + ((lo - place.lon) * k) ** 2; if (d < bd) { bd = d; best = r; } }
  return Math.sqrt(bd) <= 1 ? best : null;
}
function alertCountry(place) {
  const c = place.country ? norm(place.country) : '';
  if (c && SWISS_NAMES.includes(c)) return 'CH';
  return regionFor(place) ? 'IT' : null;
}
function alertsFor(xml, place, country, now) {
  const entries = parseFeed(xml);
  if (country === 'IT') {
    const r = regionFor(place); if (!r) return null;
    return finishAlerts(entries.filter(e => REGIONS[r].some(k => norm(e.area).includes(k))), now, 'IT');
  }
  return finishAlerts(entries.filter(e => e.polys.some(p => inPoly(p, place.lat, place.lon))), now, 'CH');
}
const alertLevelLabel = l => T(l === 3 ? 'Allerta rossa' : l === 2 ? 'Allerta arancione' : 'Allerta gialla');
function alertPeriod(a, now) {
  const zone = a.country === 'CH' ? 'Europe/Zurich' : 'Europe/Rome';
  const f = d => { const p = new Intl.DateTimeFormat(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zone }).formatToParts(d);
    const g = t => p.find(x => x.type === t)?.value || ''; return `${g('weekday').replace('.', '')} ${g('hour')}:${g('minute')}`; };
  const end = f(a.expires), start = a.onset && a.onset > now ? f(a.onset) : null;
  return start ? T('da $start a $end', start, end) : T('fino a $end', end);
}
function groupAlerts(alerts, now) {
  const m = new Map();
  for (const a of alerts.filter(x => x.expires > now)) {
    const k = [a.level, a.area, a.onset?.getTime() ?? '', a.expires.getTime(), a.country].join('|');
    if (!m.has(k)) m.set(k, { first: a, types: [] });
    const g = m.get(k); if (!g.types.includes(a.type)) g.types.push(a.type);
  }
  return [...m.values()].sort((a, b) => b.first.level - a.first.level || ((a.first.onset?.getTime() ?? -Infinity) - (b.first.onset?.getTime() ?? -Infinity)) || a.first.area.localeCompare(b.first.area));
}

// ---------- valanghe SLF ----------
const AV_LEVELS = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
function geoContains(g, lat, lon) {
  if (!g) return false;
  const ring = r => r.map(p => [p[1], p[0]]);
  const poly = rings => rings?.length && inPoly(ring(rings[0]), lat, lon) && !rings.slice(1).some(h => inPoly(ring(h), lat, lon));
  if (g.type === 'Polygon') return poly(g.coordinates);
  if (g.type === 'MultiPolygon') return g.coordinates.some(poly);
  return false;
}
function avalancheFor(geo, lat, lon) {
  for (const f of geo.features || []) {
    if (!geoContains(f.geometry, lat, lon)) continue;
    const p = f.properties || {}; let level = 0, sub = null;
    for (const r of p.dangerRatings || []) { const l = AV_LEVELS[(r.mainValue || '').toLowerCase()] || 0; if (l > level) { level = l; sub = r.customData?.CH?.subdivision || null; } }
    if (!level) return null;
    const problems = (p.avalancheProblems || []).map(a => ({ type: a.problemType, level: AV_LEVELS[(a.dangerRatingValue || '').toLowerCase()] || 0, lower: a.elevation?.lowerBound || null, upper: a.elevation?.upperBound || null }));
    return { level, sub, region: p.regions?.[0]?.name || '', start: p.validTime?.startTime || null, end: p.validTime?.endTime || null, problems };
  }
  return null;
}
const avLevelText = a => a.level + ({ plus: '+', minus: '-', neutral: '=' }[a.sub] || '');
const avLevelName = l => T(['debole', 'moderato', 'marcato', 'forte', 'molto forte'][Math.min(5, Math.max(1, l)) - 1]);
function avProblemName(t) {
  const P = { new_snow: 'neve fresca', wind_slab: 'neve ventata', persistent_weak_layers: 'strati deboli persistenti', wet_snow: 'neve bagnata', gliding_snow: 'slittamento di neve', favourable_situation: 'situazione favorevole' };
  return T(P[t] || 'nessun problema evidente');
}
function avElevation(lower, upper) {
  const v = s => s.toLowerCase() === 'treeline' ? T('il limite del bosco') : s + ' m';
  if (lower && upper) return T('tra ${v(lower)} e ${v(upper)}', v(lower), v(upper));
  if (lower) return T('sopra ${v(lower)}', v(lower));
  if (upper) return T('sotto ${v(upper)}', v(upper));
  return T('a tutte le quote');
}
function avElevationMain(a) {
  const ps = a.problems.filter(p => p.level === a.level); const p = (ps.length ? ps : a.problems)[0];
  return p ? avElevation(p.lower, p.upper) : '';
}

// ---------- mare ----------
function seaState(h) {
  const S = [[0, 'Calmo'], [0.1, 'Quasi calmo'], [0.5, 'Poco mosso'], [1.25, 'Mosso'], [2.5, 'Molto mosso'], [4, 'Agitato'], [6, 'Molto agitato'], [9, 'Grosso'], [14, 'Molto grosso']];
  for (let i = 0; i < S.length; i++) if (h <= S[i][0]) return { level: i, label: T(S[i][1]) };
  return { level: 9, label: T('Tempestoso') };
}
const periodLabel = s => T(s < 6 ? 'onda corta' : s < 9 ? 'onda media' : 'onda lunga');
function waveBars(hourly, now) {
  const start = new Date(now); start.setMinutes(0, 0, 0); start.setHours(Math.floor(start.getHours() / 3) * 3);
  const end = new Date(start.getTime() + 72 * 3600e3), g = new Map();
  for (const p of hourly) { if (p.time < start || p.time >= end) continue; const k = new Date(p.time); k.setHours(Math.floor(k.getHours() / 3) * 3); const key = k.getTime(); g.set(key, Math.max(g.get(key) ?? 0, p.h)); }
  return [...g.entries()].sort((a, b) => a[0] - b[0]).map(([t, h]) => ({ start: new Date(t), h }));
}
function compass(deg) {
  const d = ((deg % 360) + 360) % 360, i = Math.floor((d + 11.25) / 22.5) % 16;
  if (LANG === 'nl') return ['N', 'NNO', 'NO', 'ONO', 'O', 'OZO', 'ZO', 'ZZO', 'Z', 'ZZW', 'ZW', 'WZW', 'W', 'WNW', 'NW', 'NNW'][i];
  const c = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'][i];
  return LANG === 'en' || LANG === 'de' ? c.replace(/O/g, 'W') : c;
}

// ---------- scheda giorno ----------
const severity = c => ({ clear: 0, clouds: 1, fog: 2, rain: 3, snow: 4, storm: 5 }[kind(c)] * 1000 + c);
function daySlots(hourly, dateKey, todayKey, now) {
  const dayIndex = Math.round((parseLocal(dateKey) - parseLocal(todayKey)) / 864e5);
  const soh = new Date(now); soh.setMinutes(0, 0, 0);
  const hours = hourly.filter(h => dayKey(h.time) === dateKey && (dateKey !== todayKey || h.time >= soh)).sort((a, b) => a.time - b.time);
  if (dayIndex < 3) return hours.map(h => ({ ...h, start: h.time, hours: 1 }));
  const g = new Map(); for (const h of hours) { const k = Math.floor(h.time.getHours() / 3); if (!g.has(k)) g.set(k, []); g.get(k).push(h); }
  return [...g.keys()].sort((a, b) => a - b).map(k => {
    const pts = g.get(k), mid = pts[Math.floor(pts.length / 2)];
    const mms = pts.map(p => p.mm).filter(v => v != null), win = pts.filter(p => p.wind != null).sort((a, b) => b.wind - a.wind)[0];
    const st = new Date(pts[0].time); st.setHours(Math.floor(st.getHours() / 3) * 3);
    return { start: st, hours: 3, temp: mid.temp, code: pts.reduce((a, p) => severity(p.code) > severity(a.code) ? p : a).code, isDay: mid.isDay,
      prob: pts.map(p => p.prob).filter(v => v != null).reduce((a, b) => Math.max(a, b), -1), mm: mms.length ? mms.reduce((a, b) => a + b, 0) : null,
      wind: win?.wind ?? null, dir: win?.dir ?? null };
  }).map(s => ({ ...s, prob: s.prob < 0 ? null : s.prob }));
}
function reliability(i) { return i < 3 ? ['Alta', 85, 95, '#4CC38A', 0.9] : i < 7 ? ['Media', 65, 80, '#F2B84B', 0.65] : ['Bassa', 40, 60, '#F0767A', 0.4]; }

// ---------- millimetri ----------
function formatMm(mm) { const v = mm > 0 && mm < 0.1 ? 0.1 : mm; return v < 10 ? fmt1(v) + ' mm' : Math.round(v) + ' mm'; }
function rainColor(mm, hourly) {
  const [m, h, x] = hourly ? [1, 4, 10] : [5, 15, 30];
  return mm < m ? '#5BB8F0' : mm < h ? '#3D7BF5' : mm < x ? '#8B5CF6' : '#D946EF';
}

// ---------- radar ----------
const dbzOf = raw => raw <= 0 ? null : raw / 2 - 32;
function representativeDbz(raw) { const v = raw.map(dbzOf).filter(x => x != null).sort((a, b) => a - b); if (!v.length || v.length * 2 < raw.length) return null; return v[Math.floor(v.length / 2)]; }
function radarCode(code, dbz, t) {
  if (dbz == null) return code; const k = kind(code); if (k === 'rain' || k === 'snow' || k === 'storm') return code;
  if (dbz < 15) return code; if (t <= 0.5) return dbz < 25 ? 71 : 73;
  return dbz < 20 ? 51 : dbz < 30 ? 61 : dbz < 40 ? 63 : 65;
}
