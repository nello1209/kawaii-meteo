// Lingue dell'app: stesse 7 dell'app Android. I testi arrivano da tr.js (estratti dal codice Android).
const LANGS = ['it', 'en', 'de', 'fr', 'es', 'pt', 'nl'];
const LANG_NAMES = { it: ['🇮🇹', 'Italiano'], en: ['🇬🇧', 'English'], de: ['🇩🇪', 'Deutsch'], fr: ['🇫🇷', 'Français'], es: ['🇪🇸', 'Español'], pt: ['🇵🇹', 'Português'], nl: ['🇳🇱', 'Nederlands'] };
const LOCALES = { it: 'it-IT', en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', pt: 'pt-PT', nl: 'nl-NL' };
let LANG = 'it';

// Lingua del telefono se l'app la conosce, altrimenti inglese (come L10n.systemLang)
function systemLang() {
  const l = (navigator.language || 'it').slice(0, 2).toLowerCase();
  if (l === 'it') return 'it';
  if (l === 'de') return 'de';
  if (l === 'fr') return 'fr';
  if (l === 'es' || l === 'ca' || l === 'gl') return 'es';
  if (l === 'pt') return 'pt';
  if (l === 'nl') return 'nl';
  return 'en';
}
function setLang(choice) { LANG = choice === 'auto' || !LANGS.includes(choice) ? systemLang() : choice; document.documentElement.lang = LANG; }
const locale = () => LOCALES[LANG];

// tr(it,en,de,fr,es,pt,nl) come nell'app
function tr(...v) { return v[LANGS.indexOf(LANG)] ?? v[0]; }

// T('testo italiano', ...valori): cerca la traduzione; i segnaposto $x / ${...} si sostituiscono nell'ordine in cui compaiono nel testo italiano
const PH = /\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*/g;
function T(key, ...vals) {
  const row = TR[key];
  let s = row ? row[LANGS.indexOf(LANG)] : key;
  if (!vals.length) return s;
  const names = key.match(PH) || [];
  const map = {};
  names.forEach((n, i) => { if (!(n in map)) map[n] = vals[i]; });
  return s.replace(PH, m => (m in map ? map[m] : m));
}

// numeri e date nella lingua scelta
const fmt1 = v => new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
function deg1(v) { let r = Math.round(v * 10) / 10; if (Object.is(r, -0) || r === 0) r = 0; return fmt1(r) + '°'; }
const deg = v => { let r = Math.round(v); if (Object.is(r, -0)) r = 0; return r + '°'; };
const pad2 = n => String(n).padStart(2, '0');
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
// le date di Open-Meteo sono "ora del posto" senza fuso: si leggono come ore locali
const parseLocal = s => { const [d, t = '00:00'] = s.split('T'); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number); return new Date(y, m - 1, dd, h, mi || 0); };
const isoLocal = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const dayKey = d => isoLocal(d).slice(0, 10);
const weekdayShort = d => cap1(new Intl.DateTimeFormat(locale(), { weekday: 'short' }).format(d).replace('.', ''));
const weekdayLong = d => new Intl.DateTimeFormat(locale(), { weekday: 'long' }).format(d);
const hhmm = d => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
