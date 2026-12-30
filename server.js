process.env.TZ = process.env.TZ || 'Africa/Cairo';
require('dotenv').config();
const { orderPdf } = require('./pdfgen');
const express = require('express'), helmet = require('helmet'), rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken'), crypto = require('crypto');
const path = require('path'), os = require('os'), fs = require('fs'), ExcelJS = require('exceljs');
const db = require('./db');

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 24) { console.error('JWT_SECRET مطلوب (24 حرفاً على الأقل)'); process.exit(1); }
const prod = process.env.NODE_ENV === 'production';
const GUEST = db.prepare("SELECT id FROM users WHERE email='guest@system.local'").get().id;

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: { directives: {
  ...helmet.contentSecurityPolicy.getDefaultDirectives(),
  'img-src': ["'self'", 'data:', 'blob:', 'https:'], 'upgrade-insecure-requests': prod ? [] : null } } }));
app.use(express.json({ limit: '700kb' }));
// wait for the write-ahead log to reach Postgres before confirming any change to the client
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') return next();
  const json = res.json.bind(res);
  res.json = body => { db.flush().then(() => json(body)); return res; };
  next();
});

const wrap = f => (req, res, next) => Promise.resolve(f(req, res, next)).catch(next);
const fail = (res, code, error) => res.status(code).json({ error });
const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '7d' });
const verify = req => jwt.verify((req.headers.authorization || '').slice(7), SECRET);
const auth = (req, res, next) => { try { req.user = verify(req); next(); } catch { fail(res, 401, 'يلزم تسجيل الدخول'); } };
const optAuth = (req, res, next) => { try { req.user = verify(req); } catch { req.user = null; } next(); };
const admin = (req, res, next) => { const u = db.prepare("SELECT role,active FROM users WHERE id=?").get(req.user.id); return u && u.active !== 0 && u.role === 'admin' ? next() : fail(res, 403, 'غير مسموح'); };
const PERMS = ['orders', 'orders_delete', 'products', 'colors', 'reports', 'audit', 'settings'];
const permsOf = u => u.role === 'admin' ? PERMS.slice() : String(u.perms || '').split(',').filter(x => PERMS.includes(x));
// صلاحيات الموظفين تُقرأ من قاعدة البيانات في كل طلب (التعطيل وسحب الصلاحية فوري)
const can = perm => (req, res, next) => {
  const u = db.prepare('SELECT id,name,role,perms,active FROM users WHERE id=?').get(req.user.id);
  if (!u || u.active === 0 || !['admin', 'staff'].includes(u.role)) return fail(res, 403, 'غير مسموح');
  if (perm && !permsOf(u).includes(perm)) return fail(res, 403, 'ليس لديك صلاحية لهذا الإجراء');
  req.user = { ...req.user, role: u.role, name: u.name, perms: permsOf(u) }; next();
};
const str = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const phoneOf = v => str(v, 30).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\s\-()]/g, '');
const okUrl = v => typeof v === 'string' && v.length <= 400 && /^(https:\/\/|\/img\/)[^\s"'<>]*$/.test(v) ? v : '';
const okData = v => typeof v === 'string' && v.length <= 400000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
const money = v => Math.round(Number(v) * 100);
const settings = () => Object.fromEntries(db.prepare('SELECT key,value FROM settings').all().map(r => [r.key, r.value]));
// Country of the visitor, from Cloudflare (CF-IPCountry). No header (local dev, another proxy) counts as Egypt.
// A test override is only honoured together with the secret key stored in the settings table.
// Country -> currency for the one retail price we show outside Egypt. Unknown currency falls back to USD.
const CUR_BY_COUNTRY = { US: 'USD', GB: 'GBP', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', PT: 'EUR', IE: 'EUR', FI: 'EUR', GR: 'EUR', LU: 'EUR', SK: 'EUR', SI: 'EUR', EE: 'EUR', LV: 'EUR', LT: 'EUR', HR: 'EUR', CY: 'EUR', MT: 'EUR', AE: 'AED', SA: 'SAR', KW: 'KWD', QA: 'QAR', BH: 'BHD', OM: 'OMR', JO: 'JOD', LB: 'LBP', MA: 'MAD', DZ: 'DZD', TN: 'TND', LY: 'LYD', SD: 'SDG', TR: 'TRY', IN: 'INR', PK: 'PKR', BD: 'BDT', LK: 'LKR', CN: 'CNY', JP: 'JPY', KR: 'KRW', RU: 'RUB', BR: 'BRL', CA: 'CAD', AU: 'AUD', NZ: 'NZD', ZA: 'ZAR', NG: 'NGN', KE: 'KES', GH: 'GHS', SE: 'SEK', NO: 'NOK', DK: 'DKK', CH: 'CHF', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'BGN', RS: 'RSD', UA: 'UAH', KZ: 'KZT', MY: 'MYR', ID: 'IDR', PH: 'PHP', TH: 'THB', VN: 'VND', SG: 'SGD', HK: 'HKD', IL: 'ILS', IQ: 'IQD', YE: 'YER', SY: 'SYP', PS: 'ILS' };
const SYM = { USD: '$', EUR: '€', GBP: '£', AED: 'AED ', SAR: 'SAR ', KWD: 'KWD ', QAR: 'QAR ', BHD: 'BHD ', OMR: 'OMR ', JOD: 'JOD ', EGP: 'EGP ', TRY: 'TRY ', INR: '₹', JPY: '¥', CNY: 'CNY ', CAD: 'CA$', AUD: 'A$', NZD: 'NZ$', CHF: 'CHF ', SEK: 'SEK ', NOK: 'NOK ', DKK: 'DKK ', RUB: 'RUB ', BRL: 'R$', ZAR: 'ZAR ', NGN: 'NGN ', KES: 'KES ' };
const curSym = c => SYM[c] || (c + ' ');
// Arabic for Egypt and the Arab countries; English everywhere else. A manual choice is kept in a cookie.
const AR_COUNTRIES = new Set(['EG', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'LB', 'IQ', 'MA', 'DZ', 'TN', 'LY', 'SD', 'YE', 'PS', 'SY', 'MR', 'KM', 'DJ', 'SO']);
function langFor(req) {
  const pv = pvCountry(req);
  if (pv) return AR_COUNTRIES.has(pv) ? 'ar' : 'en';
  const ck = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('bg_lang='));
  const manual = ck ? ck.slice(8).trim() : '';
  if (manual === 'ar' || manual === 'en') return manual;
  // Arabic-first for search engines and Arabic browsers, wherever they connect from;
  // a known non-Arab visitor still gets English, and the language switch overrides either way.
  if (CRAWLER_UA.test(String(req.headers['user-agent'] || ''))) return 'ar';
  if (/^ar\b/i.test(String(req.headers['accept-language'] || ''))) return 'ar';
  return AR_COUNTRIES.has(visitorGeo(req).country) ? 'ar' : 'en';
}
const withLang = (html, lang) => lang === 'en' ? html.replace('<html lang="ar" dir="rtl">', '<html lang="en" dir="ltr">') : html;
const geoOf = (country, test, pv) => ({ country, test, pv: !!pv, eg: country === 'EG', cur: country === 'EG' ? 'EGP' : (CUR_BY_COUNTRY[country] || 'USD') });
// Exchange rates from a free keyless source, refreshed once an hour in the background and kept in memory.
// Visitors never trigger a request per visit: a stale cache starts one refresh and keeps serving the last rates.
let fxCache = { at: 0, rates: null, srcDate: null }, fxBusy = null;
const FX_TTL = 60 * 60 * 1000;
async function refreshFx() {
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/EGP', { signal: AbortSignal.timeout(8000) });
    const j = await r.json();
    if (j && j.result === 'success' && j.rates) {
      const d = j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10) : null;
      fxCache = { at: Date.now(), rates: j.rates, srcDate: d };
      console.log('fx: rates loaded, source date', d, 'USD =', j.rates.USD);
      return;
    }
    console.error('fx: bad response', j && j.result);
  } catch (e) { console.error('fx:', e.message); }
  if (fxCache.rates) console.error('fx: keeping the last rates from', new Date(fxCache.at).toISOString());
}
async function fxRates() {
  const stale = !fxCache.rates || Date.now() - fxCache.at > FX_TTL;
  if (stale && !fxBusy) {
    fxBusy = refreshFx().finally(() => { fxBusy = null; });
    if (!fxCache.rates) await fxBusy;
  }
  return fxCache.rates;
}
// Rounded for display: 2 decimals under 10, 1 decimal under 100, whole numbers above.
function localPrice(egpCents, rates, cur) {
  const rate = rates && rates[cur];
  if (!rate || egpCents == null) return null;
  const v = (egpCents / 100) * rate;
  const dec = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return { amount: +v.toFixed(dec), dec };
}
// Search engines and link-preview crawlers get the default (Egyptian) version, so the indexed page and the
// WhatsApp/Facebook preview always match the shop's primary market instead of the crawler's own location.
const CRAWLER_UA = /Googlebot|bingbot|YandexBot|DuckDuckBot|Baiduspider|Applebot|facebookexternalhit|WhatsApp|Twitterbot|Slackbot|LinkedInBot|TelegramBot|Discordbot|AhrefsBot|SemrushBot/i;
// معاينة كبلد: كوكي موقّع من السيرفر، بيتحط من الداشبورد للأدمن بس. بيأثر على متصفح الأدمن نفسه
// وعلى عرض الموقع له (عملة + لغة + أسعار) من غير ما يلمس أي زائر تاني، ومش بيمر في أي لينك.
const pvSig = c => crypto.createHmac('sha256', SECRET).update('pv|' + c).digest('hex').slice(0, 24);
function pvCountry(req) {
  const ck = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('bg_pv='));
  if (!ck) return '';
  let v = ''; try { v = decodeURIComponent(ck.slice(6)); } catch (e) { return ''; }
  const i = v.indexOf('.'); if (i < 1) return '';
  const c = v.slice(0, i), sig = v.slice(i + 1);
  if (!/^[A-Z]{2}$/.test(c)) return '';
  const a = Buffer.from(pvSig(c)), b = Buffer.from(sig);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? c : '';
}
function visitorGeo(req) {
  // Test override: request headers only (never a URL parameter, so it cannot leak through links, history or
  // referrers) and only together with the secret stored in the settings table. It changes display only.
  const want = String(req.headers['x-bright-geo'] || '').trim().toUpperCase();
  const key = String(req.headers['x-bright-geo-key'] || '').trim();
  const secret = String(settings().geo_test_key || '');
  if (want && secret && key && key === secret) { console.log('geo: test override used for', want, 'from', req.ip); return geoOf(want, true); }
  const pv = pvCountry(req);
  if (pv) return geoOf(pv, false, true);
  if (CRAWLER_UA.test(String(req.headers['user-agent'] || ''))) return geoOf('EG', false);
  const ck = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('bg_geo='));
  const cookieCountry = ck ? ck.slice(7).trim().toUpperCase() : '';
  if (/^[A-Z]{2}$/.test(cookieCountry)) return geoOf(cookieCountry, true);
  let c = String(req.headers['cf-ipcountry'] || '').trim().toUpperCase();
  // XX = Cloudflare could not locate the IP, T1 = Tor; anything malformed is treated the same way.
  // The shop only ships inside Egypt, so an unknown country shows the Egyptian shop (EGP + the three tiers)
  // instead of dropping a real Egyptian visitor into the foreign, retail-only view.
  if (!/^[A-Z]{2}$/.test(c) || c === 'XX' || c === 'T1') c = 'EG';
  return geoOf(c, false);
}
const isEgVisitor = req => visitorGeo(req).eg;
const tier = (p, q, s) => p.p_retail; // سعر قطاعي واحد لكل الكميات (قرار مصطفى 2026-12-23)
const egpAr = c => (c / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م';
const egp = c => (c / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' EGP';
// كل تواريخ الصفوف بتتكتب صريحةً وقت الإنشاء، مش سايبة للـDEFAULT، لأن قاعدة البيانات بتتبني من جديد من سجل
// العمليات (wal) عند كل تشغيل: أي عمود سايبه للـDEFAULT بيتولّد من جديد بوقت التشغيل بدل الوقت الأصلي.
const nowS = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
// created_at is stored in UTC; customers read Cairo time (Egypt), whatever the server's TZ is
const cairoAt = ts => {
  if (!ts) return ts;
  const raw = String(ts), iso = /[Zz+]/.test(raw) ? raw : raw.replace(' ', 'T') + 'Z';
  const d = new Date(iso); if (isNaN(d.getTime())) return raw;
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(d);
  const g = k => (p.find(x => x.type === k) || {}).value;
  return `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}:${g('second')}`;
};
const audit = (who, action, p, detail) => db.prepare('INSERT INTO audit_log(who,action,product_id,product,detail,at) VALUES(?,?,?,?,?,?)').run(who, action, p ? p.id : null, p ? p.name : '', detail, nowS());

// ---------- Telegram ----------
const tgCfg = () => { const s = settings(); return { tok: s.telegram_token || process.env.TELEGRAM_BOT_TOKEN, chat: s.telegram_chat || process.env.TELEGRAM_CHAT_ID }; };
const tgApi = (tok, m) => `${process.env.TELEGRAM_API_BASE || 'https://api.telegram.org'}/bot${tok}/${m}`;
let tgLastErr = '';
async function tgCall(m, body, timeout = 8000) {
  const { tok } = tgCfg(); if (!tok) return null;
  try {
    const r = await fetch(tgApi(tok, m), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) });
    if (r.ok) return await r.json();
    let why = 'HTTP ' + r.status;
    try { const j = await r.json(); why += ' ' + (j.description || ''); } catch (e) { }
    tgLastErr = why; console.error('telegram', m, 'failed:', why);
    return null;
  } catch (e) { tgLastErr = e.message; console.error('telegram', m, e.message); return null; }
}
async function notify(text, reply_markup) {
  const { tok, chat } = tgCfg(); if (!tok || !chat) { tgLastErr = 'التوكن أو معرّف المحادثة غير مضبوط في الإعدادات'; console.error('telegram: no token or chat configured'); return false; }
  const b = { chat_id: chat, text }; if (reply_markup) b.reply_markup = reply_markup;
  let ok = !!(await tgCall('sendMessage', b, 6000));
  if (!ok) { await new Promise(r => setTimeout(r, 1500)); ok = !!(await tgCall('sendMessage', b, 6000)); }
  if (!ok) console.error('telegram: order notification could not be delivered');
  return ok;
}
async function notifyPdf(buf, filename, caption) {
  const { tok, chat } = tgCfg(); if (!tok || !chat) return false;
  try {
    const f = new FormData(); f.append('chat_id', String(chat)); if (caption) f.append('caption', caption);
    f.append('document', new Blob([buf], { type: 'application/pdf' }), filename);
    const r = await fetch(tgApi(tok, 'sendDocument'), { method: 'POST', body: f, signal: AbortSignal.timeout(20000) });
    if (!r.ok) { let why = 'HTTP ' + r.status; try { const j = await r.json(); why += ' ' + (j.description || ''); } catch (e) { } console.error('telegram sendDocument failed:', why); }
    return r.ok;
  } catch (e) { console.error('telegram pdf', e.message); return false; }
}
const payKb = (id, st) => ({ inline_keyboard: st === 'paid'
  ? [[{ text: '✅ تم تأكيد الدفع (اضغط للتراجع)', callback_data: `pay:${id}:pending` }]]
  : [[{ text: '✅ تم استلام الدفع', callback_data: `pay:${id}:paid` }, { text: '❌ لم يتم الدفع', callback_data: `pay:${id}:pending` }]] });
// استقبال ضغطات أزرار البوت (تأكيد الدفع) بالـ long polling
let tgOff = 0, tgTokSeen = null;
async function tgPoll() {
  for (;;) {
    const { tok, chat } = tgCfg();
    if (!tok || !chat) { await new Promise(r => setTimeout(r, 30000)); continue; }
    try {
      if (tgTokSeen !== tok) { await tgCall('deleteWebhook', {}); tgTokSeen = tok; tgOff = 0; }
      const r = await fetch(tgApi(tok, 'getUpdates'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ offset: tgOff, timeout: 25, allowed_updates: ['callback_query'] }), signal: AbortSignal.timeout(35000) });
      const j = r.ok ? await r.json() : null;
      if (!j) { await new Promise(r2 => setTimeout(r2, 8000)); continue; }
      for (const u of j.result || []) { tgOff = u.update_id + 1; try { await tgHandle(u, String(chat)); } catch (e) { console.error('tg handle', e.message); } }
    } catch (e) { await new Promise(r => setTimeout(r, 8000)); }
  }
}
async function tgHandle(u, chat) {
  const cq = u.callback_query; if (!cq || !cq.message) return;
  const m = /^pay:(\d+):(paid|pending)$/.exec(cq.data || '');
  if (String(cq.message.chat.id) !== chat || !m) return tgCall('answerCallbackQuery', { callback_query_id: cq.id });
  const id = Number(m[1]), st = m[2], o = db.prepare('SELECT id,status,payment_status FROM orders WHERE id=?').get(id);
  if (!o) return tgCall('answerCallbackQuery', { callback_query_id: cq.id, text: 'الطلب غير موجود', show_alert: true });
  if (o.status === 'cancelled') return tgCall('answerCallbackQuery', { callback_query_id: cq.id, text: 'هذا الطلب ملغي', show_alert: true });
  db.prepare('UPDATE orders SET payment_status=? WHERE id=?').run(st, id);
  try { audit('تليجرام', 'payment', { id: null, name: 'طلب #' + id }, st === 'paid' ? 'تم تأكيد الدفع' : 'غير مدفوع'); } catch (e) { }
  await tgCall('editMessageReplyMarkup', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: payKb(id, st) });
  await tgCall('answerCallbackQuery', { callback_query_id: cq.id, text: st === 'paid' ? `تم تأكيد دفع الطلب #${id} ✅` : `الطلب #${id}: غير مدفوع` });
}

// ---------- Auth ----------
// Rate limits must key on the real visitor. Cloudflare overwrites CF-Connecting-IP on every proxied
// request, while X-Forwarded-For is attacker-controlled (a spoofed header used to reset the bucket).
const clientIp = req => {
  const cf = String(req.headers['cf-connecting-ip'] || '').trim();
  if (/^[0-9a-fA-F:.]{7,45}$/.test(cf)) return cf;
  const xf = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean);
  return (xf.length ? xf[xf.length - 1] : req.ip) || 'unknown';
};
const rl = opt => rateLimit({ ...opt, keyGenerator: clientIp, standardHeaders: true, legacyHeaders: false });
const authLimiter = rl({ windowMs: 15 * 60 * 1000, limit: 30 });
app.post('/api/auth/register', authLimiter, wrap((req, res) => {
  const name = str(req.body.name, 80), email = str(req.body.email, 120).toLowerCase(), pw = req.body.password;
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || typeof pw !== 'string' || pw.length < 8 || pw.length > 100)
    return fail(res, 400, 'بيانات غير صحيحة (كلمة المرور 8 أحرف على الأقل)');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return fail(res, 409, 'البريد مسجّل مسبقاً');
  const id = db.prepare('INSERT INTO users(name,email,password,created_at) VALUES(?,?,?,?)').run(name, email, bcrypt.hashSync(pw, 10), nowS()).lastInsertRowid;
  const u = { id: Number(id), role: 'customer', name };
  res.json({ token: sign(u), user: u });
}));
app.post('/api/auth/login', authLimiter, wrap((req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE email=? AND role!='guest'").get(str(req.body.email, 120).toLowerCase());
  if (u && u.active === 0) return fail(res, 403, 'هذا الحساب معطّل');
  if (!u || typeof req.body.password !== 'string' || !bcrypt.compareSync(req.body.password, u.password))
    return fail(res, 401, 'البريد أو كلمة المرور غير صحيحة');
  res.json({ token: sign(u), user: { id: u.id, role: u.role, name: u.name, perms: permsOf(u) } });
}));
// تغيير كلمة السر للحساب الحالي: بيطلب كلمة السر الحالية، وبيشتغل لأي حساب مسجّل (أدمن أو موظف أو عميل).
app.post('/api/auth/change-password', auth, authLimiter, wrap((req, res) => {
  const cur = req.body.currentPassword, next = req.body.newPassword;
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!u || u.active === 0) return fail(res, 404, 'الحساب غير موجود');
  if (typeof cur !== 'string' || !cur || !bcrypt.compareSync(cur, u.password))
    return fail(res, 400, 'كلمة المرور الحالية غير صحيحة');
  if (typeof next !== 'string' || next.length < 8 || next.length > 100)
    return fail(res, 400, 'كلمة المرور الجديدة 8 أحرف على الأقل');
  if (next === cur) return fail(res, 400, 'كلمة المرور الجديدة لازم تكون مختلفة عن الحالية');
  db.prepare('UPDATE users SET password=? WHERE id=?').run(bcrypt.hashSync(next, 10), u.id);
  audit(u.name, 'status', { id: null, name: 'حساب ' + u.name }, 'تغيير كلمة المرور');
  res.json({ ok: true });
}));
app.get('/api/me', auth, (req, res) => { const u = db.prepare('SELECT id,name,role,perms,active FROM users WHERE id=?').get(req.user.id); if (!u || u.active === 0) return fail(res, 401, 'يلزم تسجيل الدخول'); res.json({ user: { id: u.id, role: u.role, name: u.name, perms: permsOf(u) } }); });

// ---------- Public catalog ----------
function catalog(where) {
  const ps = db.prepare(`SELECT * FROM products WHERE ${where} ORDER BY sort,id`).all(), im = {}, cm = {};
  db.prepare('SELECT id,product_id FROM product_images ORDER BY sort,id').all().forEach(i => (im[i.product_id] = im[i.product_id] || []).push('/api/img/' + i.id));
  db.prepare('SELECT product_id,color_id FROM product_colors').all().forEach(c => (cm[c.product_id] = cm[c.product_id] || []).push(c.color_id));
  return ps.map(p => ({ ...p, images: im[p.id] || (p.image_url ? [p.image_url] : []), color_ids: cm[p.id] || [] }));
}
const assistantReply = require('./assistant')(db, settings);
const chatLimiter = rl({ windowMs: 10 * 60 * 1000, limit: 40 });
app.post('/api/assistant', chatLimiter, wrap(async (req, res) => {
  const m = Array.isArray(req.body.messages) ? req.body.messages.slice(-10).filter(x => x && (x.role === 'user' || x.role === 'assistant') && typeof x.content === 'string').map(x => ({ role: x.role, content: x.content.slice(0, 500) })) : [];
  if (!m.length || m[m.length - 1].role !== 'user' || !m[m.length - 1].content.trim()) return fail(res, 400, 'اكتب سؤالك');
  res.json(await assistantReply(m));
}));
// The store is reached through the Vercel proxy, so the public base URL has to come from
// the forwarded host/proto; the Host header the app sees is the Render origin.
function siteBase(req) {
  const pick = h => String(h || '').split(',')[0].trim().toLowerCase();
  let host = pick(req.headers['x-forwarded-host']) || pick(req.headers.host) || 'bright-store.onrender.com';
  if (!/^[a-z0-9.-]+(:\d+)?$/.test(host)) host = 'bright-store.onrender.com';
  let proto = pick(req.headers['x-forwarded-proto']) || String(req.protocol || '').toLowerCase();
  if (proto !== 'http' && proto !== 'https') proto = 'https';
  return proto + '://' + host;
}
app.get('/robots.txt', (req, res) => {
  const base = siteBase(req);
  res.type('text/plain').send(['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /admin', '',
    '# AI search crawlers are welcome on the public catalog',
    'User-agent: GPTBot', 'User-agent: OAI-SearchBot', 'User-agent: ChatGPT-User',
    'User-agent: ClaudeBot', 'User-agent: PerplexityBot', 'User-agent: Google-Extended',
    'Allow: /', 'Disallow: /api/', 'Disallow: /admin',
    '', 'Sitemap: ' + base + '/sitemap.xml', ''].join('\n'));
});
app.get('/llms.txt', (req, res) => {
  const base = siteBase(req);
  const ps = db.prepare('SELECT id,name,name_en,p_retail,unit FROM products WHERE active=1 AND hidden=0 ORDER BY sort,id').all();
  const lines = ['# برايت للخيوط · Bright Yarns', '',
    '> Egyptian factory for cotton and polyester yarn (pearl cotton, crochet, embroidery floss, macrame, sewing thread), 3rd Industrial Zone, 6th of October, Giza, Egypt. Retail store, prices in EGP per piece; shipping inside Egypt calculated by governorate before order confirmation.',
    '', '## Products', ''];
  ps.forEach(p => lines.push('- [' + p.name + (p.name_en ? ' / ' + p.name_en : '') + '](' + base + productPath(p) + '): ' + (p.p_retail / 100).toFixed(2) + ' EGP / ' + (p.unit || 'unit')));
  lines.push('', '## Links', '', '- [Export catalog with colour codes](' + CATALOG_URL + ')', '- [Sitemap](' + base + '/sitemap.xml)', '');
  res.type('text/plain; charset=utf-8').set('Cache-Control', 'public, max-age=3600').send(lines.join('\n'));
});
app.get('/sitemap.xml', (req, res) => {
  const base = siteBase(req);
  res.type('application/xml').set('Cache-Control', 'public, max-age=300').send(sitemapXml(base));
});
app.get('/api/geo', wrap(async (req, res) => {
  const g = visitorGeo(req);
  res.set('Cache-Control', 'private, no-store').set('Vary', 'CF-IPCountry');
  const cur = g.cur, rates = g.eg ? null : await fxRates();
  const body = { eg: g.eg, cur, sym: curSym(cur), rate: rates ? rates[cur] || null : null, rateDate: fxCache.srcDate };
  if (g.pv) body.pv = g.country;
  res.json(g.test ? Object.assign({ country: g.country }, body) : body);
}));
app.get(['/healthz', '/api/health'], (req, res) => { res.set('X-Uptime', String(Math.round(process.uptime()))); res.type('text').send('ok'); });
app.get('/api/config', (req, res) => {
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600');
  const s = settings();
  res.json({ shop: s.shop_name, halfMin: +s.half_min, wholeMin: +s.whole_min, whatsapp: s.whatsapp_number,
    zones: db.prepare('SELECT name FROM zones WHERE active=1 ORDER BY sort').all(),
    wallet: { number: s.wallet_number, name: s.wallet_name }, instapay: { number: s.instapay_number, handle: s.instapay_handle, qr: s.instapay_qr, link: /^https:\/\/ipn\.eg\//.test(s.instapay_link || '') ? s.instapay_link : '' } });
});

// ---------- "أبلغني عند التوفر": طلبات انتظار اللون ----------
const alertLimiter = rl({ windowMs: 60 * 60 * 1000, limit: 12 });
app.post('/api/color-alerts', alertLimiter, wrap((req, res) => {
  const b = req.body || {}, name = str(b.name, 60), phone = str(b.phone, 25).replace(/[\s\-()]/g, ''), cid = Number(b.color), pid = Number(b.product) || null;
  if (name.length < 2) return fail(res, 400, 'اكتب اسمك');
  if (!/^\+?\d{8,15}$/.test(phone)) return fail(res, 400, 'رقم الموبايل غير صحيح');
  const c = db.prepare('SELECT id,code,stock FROM colors WHERE id=? AND active=1').get(cid);
  if (!c) return fail(res, 404, 'اللون غير موجود');
  if (c.stock === null || c.stock > 0) return res.json({ ok: true, available: true });
  if (!db.prepare('SELECT 1 FROM color_alerts WHERE color_id=? AND phone=? AND notified=0').get(cid, phone))
    db.prepare('INSERT INTO color_alerts(color_id,product_id,name,phone,created_at) VALUES(?,?,?,?,?)').run(cid, pid, name, phone, nowS());
  res.json({ ok: true });
}));
async function sweepAlerts() {
  const rows = db.prepare("SELECT a.id,a.name,a.phone,a.color_id,c.code,p.name pname FROM color_alerts a JOIN colors c ON c.id=a.color_id LEFT JOIN products p ON p.id=a.product_id WHERE a.notified=0 AND c.active=1 AND (c.stock IS NULL OR c.stock>0) ORDER BY a.id").all();
  const by = {}; rows.forEach(r => (by[r.color_id] = by[r.color_id] || []).push(r));
  for (const g of Object.values(by)) {
    const t = `🔔 رجع للمخزون: لون ${g[0].code}${g[0].pname ? ' (' + g[0].pname + ')' : ''}\nعملاء منتظرين (${g.length}):\n` + g.map(r => `• ${r.name} - ${r.phone}`).join('\n');
    if (await notify(t)) g.forEach(r => db.prepare('UPDATE color_alerts SET notified=1 WHERE id=?').run(r.id));
  }
}
setInterval(() => sweepAlerts().catch(e => console.error('sweep', e.message)), 120000).unref();
app.get('/api/admin/color-alerts', auth, can('colors'), (req, res) => res.json(db.prepare("SELECT a.id,a.color_id,a.name,a.phone,a.notified,a.created_at,c.code,c.line,c.stock,p.name product FROM color_alerts a JOIN colors c ON c.id=a.color_id LEFT JOIN products p ON p.id=a.product_id ORDER BY a.notified, a.id DESC LIMIT 200").all()));
app.delete('/api/admin/color-alerts/:id', auth, can('colors'), (req, res) => { db.prepare('DELETE FROM color_alerts WHERE id=?').run(Number(req.params.id)); res.json({ ok: true }); });
app.patch('/api/admin/colors/:id/stock', auth, can('colors'), wrap((req, res) => {
  const id = Number(req.params.id), c = db.prepare('SELECT id,code,stock FROM colors WHERE id=?').get(id), v = req.body.stock;
  if (!c) return fail(res, 404, 'غير موجود');
  const n = v === '' || v == null ? null : Number(v);
  if (n !== null && (!Number.isInteger(n) || n < 0)) return fail(res, 400, 'رصيد غير صحيح');
  db.prepare('UPDATE colors SET stock=? WHERE id=?').run(n, id);
  audit(req.user.name, 'stock', { id: 0, name: 'لون ' + c.code }, `${c.stock == null ? '∞' : c.stock} → ${n == null ? '∞' : n} (رصيد لون)`);
  sweepAlerts().catch(() => {}); res.json({ ok: true });
}));
// ---------- صور شغل العملاء (تظهر بعد موافقة العميل ومراجعة الفريق) ----------
const projLimiter = rl({ windowMs: 60 * 60 * 1000, limit: 8 });
const PROJ_MAX = 500 * 1024;
const firstName = n => String(n || '').trim().split(/\s+/)[0] || 'عميل';
const projPub = r => ({ id: r.id, product_id: r.product_id, color_id: r.color_id, name: firstName(r.name), caption: r.caption, created_at: r.created_at });
app.get('/api/projects', (req, res) => {
  const pid = Number(req.query.product) || 0;
  const rows = pid
    ? db.prepare("SELECT id,product_id,color_id,name,caption,created_at FROM project_photos WHERE status='approved' AND product_id=? ORDER BY id DESC LIMIT 12").all(pid)
    : db.prepare("SELECT id,product_id,color_id,name,caption,created_at FROM project_photos WHERE status='approved' ORDER BY id DESC LIMIT 12").all();
  res.json(rows.map(projPub));
});
app.get('/api/project-img/:id', (req, res) => {
  const p = db.prepare("SELECT mime,data FROM project_photos WHERE id=? AND status='approved'").get(Number(req.params.id));
  if (!p) return res.sendStatus(404);
  res.set({ 'Content-Type': p.mime, 'Cache-Control': 'public, max-age=604800' }).send(p.data);
});
app.post('/api/projects', projLimiter, wrap((req, res) => {
  const b = req.body || {}, name = str(b.name, 60), phone = phoneOf(b.phone), caption = str(b.caption, 200);
  if (name.length < 2) return fail(res, 400, 'اكتب اسمك');
  if (!/^\+?\d{10,15}$/.test(phone)) return fail(res, 400, 'رقم الموبايل غير صحيح');
  if (b.consent !== true) return fail(res, 400, 'لازم توافق على نشر الصورة');
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || ''));
  if (!m) return fail(res, 400, 'ارفع صورة JPG أو PNG');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > PROJ_MAX) return fail(res, 413, 'الصورة كبيرة، اختار صورة أصغر');
  const pid = Number(b.product) || null, cid = Number(b.color) || null;
  const id = Number(db.prepare("INSERT INTO project_photos(product_id,color_id,name,phone,caption,mime,data,consent,status,created_at) VALUES(?,?,?,?,?,?,?,1,'pending',?)").run(pid, cid, name, phone, caption, m[1], buf, nowS()).lastInsertRowid);
  notify('🖼 صورة شغل جديدة بانتظار المراجعة\nالاسم: ' + name + '\nالهاتف: ' + phone + (caption ? '\nالتعليق: ' + caption : '') + '\nراجعها من لوحة التحكم').catch(() => {});
  res.json({ ok: true, id });
}));
app.post('/api/admin/projects', auth, can('products'), wrap((req, res) => {
  const b = req.body || {}, name = str(b.name, 60) || req.user.name || 'برايت', caption = str(b.caption, 200);
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || ''));
  if (!m) return fail(res, 400, 'ارفع صورة JPG أو PNG');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > PROJ_MAX) return fail(res, 413, 'الصورة كبيرة، اختار صورة أصغر');
  const pid = Number(b.product) || null, cid = Number(b.color) || null;
  const id = Number(db.prepare("INSERT INTO project_photos(product_id,color_id,name,phone,caption,mime,data,consent,status,reviewed_by,reviewed_at,created_at) VALUES(?,?,?,?,?,?,?,1,'approved',?,datetime('now'),?)").run(pid, cid, name, '', caption, m[1], buf, req.user.name, nowS()).lastInsertRowid);
  audit(req.user.name, 'project', { id, name: 'صورة #' + id }, 'إضافة صورة عملاء من لوحة التحكم');
  res.json({ ok: true, id });
}));
app.get('/api/admin/projects', auth, can('products'), (req, res) => {
  const st = ['pending', 'approved', 'rejected'].indexOf(req.query.status) > -1 ? req.query.status : 'pending';
  res.json(db.prepare('SELECT id,product_id,color_id,name,phone,caption,status,created_at,reviewed_by,reviewed_at FROM project_photos WHERE status=? ORDER BY id DESC LIMIT 100').all(st));
});
app.get('/api/admin/project-img/:id', auth, can('products'), (req, res) => {
  const p = db.prepare('SELECT mime,data FROM project_photos WHERE id=?').get(Number(req.params.id));
  if (!p) return res.sendStatus(404);
  res.set({ 'Content-Type': p.mime, 'Cache-Control': 'private, max-age=60' }).send(p.data);
});
app.patch('/api/admin/projects/:id', auth, can('products'), wrap((req, res) => {
  const id = Number(req.params.id), st = req.body.status;
  if (['pending', 'approved', 'rejected'].indexOf(st) < 0) return fail(res, 400, 'حالة غير صحيحة');
  if (!db.prepare('SELECT id FROM project_photos WHERE id=?').get(id)) return fail(res, 404, 'غير موجود');
  db.prepare("UPDATE project_photos SET status=?, reviewed_by=?, reviewed_at=datetime('now') WHERE id=?").run(st, req.user.name, id);
  audit(req.user.name, 'project', { id, name: 'صورة #' + id }, st === 'approved' ? 'الموافقة على نشر صورة عميل' : st === 'rejected' ? 'رفض صورة عميل' : 'إرجاع صورة للمراجعة');
  res.json({ ok: true });
}));
app.delete('/api/admin/projects/:id', auth, can('products'), wrap((req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM project_photos WHERE id=?').run(id);
  audit(req.user.name, 'project', { id, name: 'صورة #' + id }, 'حذف صورة عميل');
  res.json({ ok: true });
}));
// كل المنتجات والألوان معروضة كمتاحة للاختيار؛ التوفر الفعلي يتأكد من الفريق بعد الطلب
const publicCache = res => res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600');
app.get('/api/products', wrap(async (req, res) => {
  const eg = isEgVisitor(req);
  // Per-visitor payload: the browser must never reuse another country's copy (that is what left prices
  // empty in the cart after the visitor's country changed), so it is never cached.
  res.set('Cache-Control', 'private, no-store').set('Vary', 'CF-IPCountry');
  const list = catalog('active=1 AND hidden=0').map(({ stock, ...p }) => ({ ...p, oos: false }));
  if (!eg) {
    const g = visitorGeo(req), rates = await fxRates(), cur = g.cur, sym = curSym(cur);
    list.forEach(p => {
      const loc = localPrice(p.p_retail, rates, cur);
      p.p_retail_local = loc ? loc.amount : null; p.cur = cur; p.sym = sym;
      // The retail price in EGP is public; the half-wholesale and wholesale tiers are not sent abroad.
      p.p_retail_egp = p.p_retail;
      delete p.p_retail; delete p.p_half; delete p.p_whole;
    });
  }
  res.json(list);
}));
app.get('/api/colors', (req, res) => {
  publicCache(res);
  const rows = db.prepare('SELECT id,code,line,name,hex,stock,(thumb IS NOT NULL) AS has_img FROM colors WHERE active=1').all()
    .sort((a, b) => a.line.localeCompare(b.line) || a.code.localeCompare(b.code, 'en', { numeric: true }));
  res.json(rows.map(({ has_img, stock, ...c }) => (c = { ...c, oos: false }, has_img) ? { ...c, t: '/api/color-img/' + c.id + '?t=1', img: '/api/color-img/' + c.id } : c));
});
app.get('/api/color-img/:id', (req, res) => {
  const c = db.prepare('SELECT image,thumb FROM colors WHERE id=?').get(Number(req.params.id));
  const data = c && (req.query.t ? c.thumb || c.image : c.image);
  if (!data) return res.sendStatus(404);
  res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=604800' }).send(data);
});
app.get('/api/img/:id', (req, res) => {
  const i = db.prepare('SELECT mime,data FROM product_images WHERE id=?').get(Number(req.params.id));
  if (!i) return res.sendStatus(404);
  res.set({ 'Content-Type': i.mime, 'Cache-Control': 'public, max-age=604800' }).send(i.data);
});

// ---------- Admin: products ----------
const SPEC = ['spec_weight', 'spec_count', 'spec_length', 'spec_material', 'spec_size', 'spec_usage'];
function pBody(b) {
  const half = b.p_half === '' || b.p_half == null ? b.p_retail : b.p_half, whole = b.p_whole === '' || b.p_whole == null ? half : b.p_whole;
  const p = { name: str(b.name, 120), name_en: str(b.name_en, 120), category: str(b.category, 40), unit: str(b.unit, 20) || 'وحدة', description: str(b.description, 1200),
    image_url: okUrl(b.image_url), p_retail: money(b.p_retail), p_half: money(half), p_whole: money(whole),
    stock: b.stock === '' || b.stock == null ? null : Number(b.stock), has_colors: b.has_colors ? 1 : 0, sort: parseInt(b.sort, 10) || 0 };
  SPEC.forEach(k => { p[k] = str(b[k], 200); });
  const okStock = p.stock === null || (Number.isInteger(p.stock) && p.stock >= 0);
  return p.name && p.category && p.p_retail > 0 && p.p_half > 0 && p.p_whole > 0 && okStock ? p : null;
}
const Q = 'name,name_en,category,unit,description,image_url,p_retail,p_half,p_whole,stock,has_colors,sort,' + SPEC.join(',');
const diff = (o, n) => [['p_retail', 'قطاعي'], ['p_half', 'نصف جملة'], ['p_whole', 'جملة']].filter(([k]) => o[k] !== n[k]).map(([k, l]) => `${l} ${o[k] / 100}→${n[k] / 100}`);
app.get('/api/admin/products', auth, can('products'), (req, res) => res.json(catalog('active=1')));
app.post('/api/admin/products', auth, can('products'), wrap((req, res) => {
  const p = pBody(req.body); if (!p) return fail(res, 400, 'بيانات المنتج غير صحيحة');
  const id = Number(db.prepare(`INSERT INTO products(${Q}) VALUES(${Q.split(',').map(k => '@' + k)})`).run(p).lastInsertRowid);
  audit(req.user.name, 'create', { id, name: p.name }, `إضافة منتج — قطاعي ${p.p_retail / 100}، مخزون ${p.stock == null ? '∞' : p.stock}`);
  res.json({ id });
}));
app.put('/api/admin/products/:id', auth, can('products'), wrap((req, res) => {
  const p = pBody(req.body), id = Number(req.params.id), o = db.prepare('SELECT * FROM products WHERE id=?').get(id);
  if (!p || !o) return fail(res, 400, 'بيانات المنتج غير صحيحة');
  db.prepare(`UPDATE products SET ${Q.split(',').map(k => k + '=@' + k)},updated_at=@upd WHERE id=@id`).run({ ...p, id, upd: nowS() });
  const d = diff(o, p); if (d.length) audit(req.user.name, 'price', o, d.join(' | '));
  if (o.stock !== p.stock) audit(req.user.name, 'stock', o, `${o.stock == null ? '∞' : o.stock} → ${p.stock == null ? '∞' : p.stock} (تعديل يدوي)`);
  res.json({ ok: true });
}));
app.put('/api/admin/products/:id/colors', auth, can('products'), wrap((req, res) => {
  const id = Number(req.params.id), ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(Number).filter(Number.isInteger);
  db.transaction(() => {
    db.prepare('DELETE FROM product_colors WHERE product_id=?').run(id);
    const ins = db.prepare('INSERT OR IGNORE INTO product_colors(product_id,color_id) SELECT ?,id FROM colors WHERE id=? AND active=1');
    ids.forEach(c => ins.run(id, c));
  })();
  res.json({ ok: true });
}));
app.patch('/api/admin/products/:id/prices', auth, can('products'), wrap((req, res) => {
  const [a, b, c] = ['p_retail', 'p_half', 'p_whole'].map(k => money(req.body[k])), id = Number(req.params.id), o = db.prepare('SELECT * FROM products WHERE id=?').get(id);
  if (!o || !(a > 0 && b > 0 && c > 0)) return fail(res, 400, 'أسعار غير صحيحة');
  db.prepare('UPDATE products SET p_retail=?,p_half=?,p_whole=?,updated_at=? WHERE id=?').run(a, b, c, nowS(), id);
  const d = diff(o, { p_retail: a, p_half: b, p_whole: c }); if (d.length) audit(req.user.name, 'price', o, d.join(' | '));
  res.json({ ok: true });
}));
app.patch('/api/admin/products/:id/stock', auth, can('products'), wrap((req, res) => {
  const id = Number(req.params.id), o = db.prepare('SELECT * FROM products WHERE id=?').get(id), v = req.body.stock;
  const n = v === '' || v == null ? null : Number(v);
  if (!o || !(n === null || (Number.isInteger(n) && n >= 0))) return fail(res, 400, 'مخزون غير صحيح');
  db.prepare('UPDATE products SET stock=? WHERE id=?').run(n, id);
  audit(req.user.name, 'stock', o, `${o.stock == null ? '∞' : o.stock} → ${n == null ? '∞' : n} (تعديل يدوي)`);
  res.json({ ok: true });
}));
app.patch('/api/admin/products/:id/hidden', auth, can('products'), (req, res) => {
  const id = Number(req.params.id), o = db.prepare('SELECT * FROM products WHERE id=?').get(id), h = req.body.hidden ? 1 : 0;
  if (!o) return fail(res, 404, 'غير موجود');
  db.prepare('UPDATE products SET hidden=? WHERE id=?').run(h, id); audit(req.user.name, 'status', o, h ? 'إيقاف مؤقت' : 'إعادة تفعيل');
  res.json({ ok: true });
});
app.post('/api/admin/prices/bump', auth, can('products'), wrap((req, res) => {
  const pct = Number(req.body.percent);
  if (!(pct >= -50 && pct <= 100) || pct === 0) return fail(res, 400, 'النسبة من -50 إلى 100');
  const f = 1 + pct / 100, r = c => `MAX(100,CAST(ROUND(${c}*${f}/100.0)*100 AS INTEGER))`, before = db.prepare('SELECT * FROM products WHERE active=1').all();
  db.transaction(() => {
    db.prepare(`UPDATE products SET p_retail=${r('p_retail')},p_half=${r('p_half')},p_whole=${r('p_whole')} WHERE active=1`).run();
    before.forEach(o => { const n = db.prepare('SELECT p_retail,p_half,p_whole FROM products WHERE id=?').get(o.id); const d = diff(o, n); if (d.length) audit(req.user.name, 'price', o, `تعديل جماعي ${pct}% : ` + d.join(' | ')); });
  })();
  res.json({ ok: true });
}));
app.delete('/api/admin/products/:id', auth, can('products'), (req, res) => {
  const o = db.prepare('SELECT * FROM products WHERE id=?').get(Number(req.params.id));
  if (o) { db.prepare('UPDATE products SET active=0 WHERE id=?').run(o.id); audit(req.user.name, 'delete', o, 'حذف المنتج'); }
  res.json({ ok: true });
});
app.post('/api/admin/products/:id/images', auth, can('products'), wrap((req, res) => {
  const id = Number(req.params.id), m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(okData(req.body.data));
  if (!m || !db.prepare('SELECT 1 FROM products WHERE id=?').get(id)) return fail(res, 400, 'صورة غير صالحة (jpeg/png/webp حتى 400KB)');
  if (db.prepare('SELECT COUNT(*) n FROM product_images WHERE product_id=?').get(id).n >= 8) return fail(res, 400, 'الحد الأقصى 8 صور');
  const sort = db.prepare('SELECT COALESCE(MAX(sort),0)+1 n FROM product_images WHERE product_id=?').get(id).n;
  res.json({ id: Number(db.prepare('INSERT INTO product_images(product_id,mime,data,sort) VALUES(?,?,?,?)').run(id, m[1], Buffer.from(m[2], 'base64'), sort).lastInsertRowid) });
}));
app.post('/api/admin/images/:id/cover', auth, can('products'), (req, res) => {
  const i = db.prepare('SELECT product_id FROM product_images WHERE id=?').get(Number(req.params.id)); if (!i) return fail(res, 404, 'غير موجود');
  db.prepare('UPDATE product_images SET sort=(SELECT MIN(sort)-1 FROM product_images WHERE product_id=?) WHERE id=?').run(i.product_id, Number(req.params.id)); res.json({ ok: true });
});
app.delete('/api/admin/images/:id', auth, can('products'), (req, res) => { db.prepare('DELETE FROM product_images WHERE id=?').run(Number(req.params.id)); res.json({ ok: true }); });

// ---------- Admin: colors / settings / zones / stats / audit / backup ----------
app.post('/api/admin/colors/hex', auth, can('colors'), wrap((req, res) => {
  const rows = Array.isArray(req.body && req.body.items) ? req.body.items : [];
  const up = db.prepare('UPDATE colors SET hex=? WHERE id=?');
  let n = 0;
  db.transaction(() => {
    for (const r of rows.slice(0, 5000)) {
      const id = Number(r && r.id), hex = String((r && r.hex) || '').trim();
      if (!Number.isInteger(id) || !/^#[0-9a-f]{6}$/i.test(hex)) continue;
      n += up.run(hex.toLowerCase(), id).changes;
    }
  })();
  if (n) audit(req.user.name, 'colors', { id: 0, name: 'ألوان الخيوط' }, `تحديث ${n} درجة لون من صور المنتجات`);
  res.json({ updated: n });
}));
app.post('/api/admin/colors/bulk', auth, can('colors'), wrap((req, res) => {
  const up = db.prepare('INSERT INTO colors(code,line,name,hex,active) VALUES(?,\'\',?,?,1) ON CONFLICT(line,code) DO UPDATE SET name=excluded.name,hex=excluded.hex,active=1');
  const link = db.prepare('INSERT OR IGNORE INTO product_colors(product_id,color_id) SELECT p.id,c.id FROM products p, colors c WHERE p.has_colors=1 AND c.code=? AND c.line=\'\'');
  let n = 0;
  db.transaction(() => {
    for (const line of str(req.body.text, 60000).split('\n')) {
      const [code, name, hex] = line.split(/[,\t]/).map(s => s.trim());
      if (code && name && /^#[0-9a-f]{6}$/i.test(hex || '')) { up.run(code.slice(0, 20), name.slice(0, 40), hex); if (req.body.addToAll) link.run(code.slice(0, 20)); n++; }
    }
  })();
  res.json({ imported: n });
}));
app.delete('/api/admin/colors/:id', auth, can('colors'), (req, res) => { db.prepare('UPDATE colors SET active=0 WHERE id=?').run(Number(req.params.id)); res.json({ ok: true }); });
const SKEYS = ['shop_name', 'half_min', 'whole_min', 'wallet_number', 'wallet_name', 'instapay_number', 'instapay_handle', 'instapay_qr', 'instapay_link', 'whatsapp_number', 'telegram_token', 'telegram_chat', 'geo_test_key'];
app.get('/api/admin/settings', auth, can('settings'), (req, res) => res.json({ ...settings(), zones: db.prepare('SELECT name,fee_cents,active FROM zones ORDER BY sort').all() }));
app.put('/api/admin/settings', auth, can('settings'), wrap((req, res) => {
  const b = req.body, h = parseInt(b.half_min, 10), w = parseInt(b.whole_min, 10), wa = phoneOf(b.whatsapp_number).replace(/^\+/, '');
  if (!(h >= 1 && w > h)) return fail(res, 400, 'حدّ الجملة يجب أن يكون أكبر من حدّ نصف الجملة');
  if (wa && !/^\d{10,15}$/.test(wa)) return fail(res, 400, 'رقم واتساب (بالصيغة الدولية 2010xxxxxxxx) غير صحيح');
  const set = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  const val = { half_min: String(h), whole_min: String(w), whatsapp_number: wa, instapay_qr: okData(b.instapay_qr) || okUrl(b.instapay_qr) };
  db.transaction(() => SKEYS.forEach(k => set.run(k, k in val ? val[k] : str(b[k], 300))))();
  res.json({ ok: true });
}));
app.put('/api/admin/zones', auth, can('settings'), wrap((req, res) => {
  const up = db.prepare('UPDATE zones SET fee_cents=?,active=? WHERE name=?');
  db.transaction(() => (Array.isArray(req.body.zones) ? req.body.zones : []).forEach(z => { const f = money(z.fee); if (f >= 0) up.run(f, z.active ? 1 : 0, str(z.name, 40)); }))();
  res.json({ ok: true });
}));
app.post('/api/admin/telegram/test', auth, can('settings'), wrap(async (req, res) => (await notify('✅ اختبار إشعارات متجر برايت')) ? res.json({ ok: true }) : fail(res, 502, 'تعذر الإرسال — تحقق من التوكن ومعرّف المحادثة')));
// معاينة كبلد: للأدمن فقط، بتتحفظ في كوكي على متصفحه وبتتشال بزرار الرجوع
app.get('/api/admin/preview', auth, admin, (req, res) => res.json({ country: pvCountry(req) || '' }));
app.post('/api/admin/preview', auth, admin, wrap((req, res) => {
  const c = str(req.body.country, 2).toUpperCase();
  const sec = req.protocol === 'https' ? '; Secure' : '';
  if (!c || c === 'EG') { res.setHeader('Set-Cookie', 'bg_pv=; Path=/; Max-Age=0; SameSite=Lax' + sec); return res.json({ country: '' }); }
  if (!/^[A-Z]{2}$/.test(c) || !CUR_BY_COUNTRY[c]) return fail(res, 400, 'اختر دولة من القائمة');
  res.setHeader('Set-Cookie', 'bg_pv=' + encodeURIComponent(c + '.' + pvSig(c)) + '; Path=/; HttpOnly; SameSite=Lax' + sec);
  res.json({ country: c });
}));
app.get('/api/admin/stats', auth, can(), (req, res) => {
  const one = sql => db.prepare(sql).get();
  const NC = "status!='cancelled'", THIS_MONTH = "strftime('%Y-%m',created_at,'localtime')=strftime('%Y-%m','now','localtime')";
  const u = db.prepare('SELECT role,perms FROM users WHERE id=?').get(req.user.id);
  const canOrders = !!u && (u.role === 'admin' || String(u.perms || '').split(',').includes('orders'));
  const today = one("SELECT date('now','localtime') d").d;
  const dayNum = Number(today.slice(8, 10));
  const monthStart = today.slice(0, 8) + '01';
  const prevMonth = one("SELECT strftime('%Y-%m', date('now','localtime','start of month','-1 month')) v").v;
  const prevDayNum = Number(one("SELECT CAST(strftime('%d', date('now','localtime','start of month','-1 day')) AS INTEGER) v").v);
  const prevSpan = Math.min(dayNum, prevDayNum);
  const dayRows = db.prepare(`SELECT date(created_at,'localtime') d, COALESCE(SUM(total_cents),0) tot, COUNT(*) n FROM orders WHERE ${NC} AND ${THIS_MONTH} GROUP BY d`).all();
  const byDay = {}; dayRows.forEach(r => { byDay[r.d] = r; });
  const series = [];
  for (let i = 1; i <= dayNum; i++) {
    const d = monthStart.slice(0, 8) + String(i).padStart(2, '0');
    const r = byDay[d] || { tot: 0, n: 0 };
    series.push({ d, tot: r.tot, n: r.n });
  }
  const rows14 = db.prepare(`SELECT date(created_at,'localtime') d, COALESCE(SUM(total_cents),0) tot, COUNT(*) n FROM orders WHERE ${NC} AND date(created_at,'localtime') >= date('now','localtime','-13 days') GROUP BY d`).all();
  const by14 = {}; rows14.forEach(r => { by14[r.d] = r; });
  const series14 = [];
  for (let i = 13; i >= 0; i--) {
    const d = one(`SELECT date('now','localtime','-${i} days') d`).d;
    const r = by14[d] || { tot: 0, n: 0 };
    series14.push({ d, tot: r.tot, n: r.n });
  }
  const sum = a => a.reduce((x, p) => x + p.tot, 0), cnt = a => a.reduce((x, p) => x + p.n, 0);
  const prevWhere = `strftime('%Y-%m',created_at,'localtime')='${prevMonth}' AND CAST(strftime('%d',created_at,'localtime') AS INTEGER)<=${prevSpan} AND ${NC}`;
  res.json({
    today: one(`SELECT COALESCE(SUM(total_cents),0) v FROM orders WHERE ${NC} AND date(created_at,'localtime')=date('now','localtime')`).v,
    month: one(`SELECT COALESCE(SUM(total_cents),0) v FROM orders WHERE ${NC} AND ${THIS_MONTH}`).v,
    collected: one(`SELECT COALESCE(SUM(total_cents),0) v FROM orders WHERE ${NC} AND payment_status='paid' AND ${THIS_MONTH}`).v,
    ordersMonth: one(`SELECT COUNT(*) v FROM orders WHERE ${NC} AND ${THIS_MONTH}`).v,
    ordersToday: one(`SELECT COUNT(*) v FROM orders WHERE ${NC} AND date(created_at,'localtime')=date('now','localtime')`).v,
    newOrders: one("SELECT COUNT(*) v FROM orders WHERE status='new'").v,
    review: one("SELECT COUNT(*) v FROM orders WHERE payment_status='review' AND status!='cancelled'").v,
    pendingPhotos: one("SELECT COUNT(*) v FROM project_photos WHERE status='pending'").v,
    monthLabel: today.slice(0, 7),
    prevMonth,
    prevSpan,
    prevMonthTotal: one(`SELECT COALESCE(SUM(total_cents),0) v FROM orders WHERE ${prevWhere}`).v,
    prevCollected: one(`SELECT COALESCE(SUM(total_cents),0) v FROM orders WHERE payment_status='paid' AND ${prevWhere}`).v,
    series,
    seriesTotal: sum(series),
    seriesOrders: cnt(series),
    series14,
    series14Total: sum(series14),
    series14Orders: cnt(series14),
    recent: canOrders ? db.prepare("SELECT id,name,total_cents,status,payment_status,created_at FROM orders ORDER BY created_at DESC, id DESC LIMIT 5").all() : [],
    canOrders,
    low: db.prepare('SELECT id,name,stock FROM products WHERE active=1 AND stock IS NOT NULL AND stock<=10 ORDER BY stock LIMIT 10').all() });
});
app.get('/api/admin/audit', auth, can('audit'), (req, res) => {
  const s = `%${str(req.query.q, 40)}%`;
  res.json(db.prepare("SELECT id,datetime(at,'localtime') at,who,action,product,detail FROM audit_log WHERE product LIKE ? OR detail LIKE ? ORDER BY at DESC, id DESC LIMIT 300").all(s, s));
});
app.get('/api/admin/backup', auth, can('settings'), wrap(async (req, res) => {
  const f = path.join(os.tmpdir(), 'bk-' + Date.now() + '.db'); await db.backup(f);
  res.download(f, 'bright-store-backup.db', () => fs.unlink(f, () => {}));
}));

// ---------- Orders ----------
const LOW_COLOR = 5; // تنبيه تيليجرام عندما يصل رصيد اللون إلى هذا الحد أو أقل
const itemsOf = id => db.prepare('SELECT name,color,qty,price_cents FROM order_items WHERE order_id=?').all(id);
// نسخة الأدمن: بمعرّف كل سطر عشان تعديل الكميات
const itemsOfA = id => db.prepare('SELECT id,name,color,qty,price_cents FROM order_items WHERE order_id=? ORDER BY id').all(id);
const withItems = o => { const { token, ...r } = o; return { ...r, local_at: cairoAt(o.created_at), items: itemsOf(o.id) }; };
// نسخة مختصرة لتتبّع الطلب برقمه وهاتفه: بدون اسم/عنوان/ملاحظات/مرجع دفع/معرّف حساب
const trackOrder = o => ({ id: o.id, created_at: o.created_at, local_at: cairoAt(o.created_at), status: o.status, total_cents: o.total_cents, shipping_cents: o.shipping_cents, payment_method: o.payment_method, payment_status: o.payment_status, governorate: o.governorate, items: itemsOf(o.id) });
const createOrder = db.transaction((uid, lines, info, method) => {
  const s = settings(), groups = new Map(), lows = [];
  for (const l of lines) {
    const p = db.prepare('SELECT * FROM products WHERE id=? AND active=1 AND hidden=0').get(l.id);
    if (!p) throw new Error('منتج غير متاح حالياً');
    let color = null, cid = null, dec = 0;
    if (p.has_colors) {
      const c = db.prepare('SELECT c.* FROM colors c JOIN product_colors pc ON pc.color_id=c.id WHERE c.id=? AND pc.product_id=? AND c.active=1').get(l.color, p.id);
      if (!c) throw new Error('اللون غير متاح لهذا المنتج: ' + p.name);
      color = c.name ? `${c.code} - ${c.name}` : c.code; cid = c.id;
      // كل الألوان قابلة للاختيار: الرصيد المسجل مرجع للفريق ولا يمنع الطلب.
      // الخصم بالمتاح فعلياً (min) عشان الإرجاع عند الإلغاء يرجّع نفس الكمية بالظبط.
      if (c.stock !== null && (p.unit !== 'كيلو' || c.line === 'linen')) {
        const take = Math.min(l.qty, Math.max(0, c.stock));
        if (take > 0) db.prepare('UPDATE colors SET stock=stock-? WHERE id=?').run(take, c.id);
        dec = take; lows.push({ id: c.id, code: c.code, line: c.line, before: c.stock, after: c.stock - take });
      }
    }
    const g = groups.get(p.id) || { p, q: 0, items: [] };
    g.q += l.qty; g.items.push([color, l.qty, cid, dec]); groups.set(p.id, g);
  }
  let sub = 0; const rows = [], moves = [];
  for (const { p, q, items } of groups.values()) {
    let ptake = 0;
    if (p.stock !== null) {
      ptake = Math.min(q, Math.max(0, p.stock));
      if (ptake > 0) db.prepare('UPDATE products SET stock=stock-? WHERE id=?').run(ptake, p.id);
      moves.push([p, ptake]);
    }
    const u = tier(p, q, s); sub += u * q; items.forEach(([c, n, cid, dec]) => rows.push([p, c, n, u, cid, dec, ptake]));
  }
  const zone = db.prepare('SELECT name FROM zones WHERE name=? AND active=1').get(info.governorate);
  if (!zone) throw new Error('اختر المحافظة');
  const ship = 0, token = crypto.randomBytes(12).toString('hex');
  const oid = Number(db.prepare('INSERT INTO orders(user_id,total_cents,shipping_cents,payment_method,name,phone,governorate,area,address,note,token,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(uid, sub + ship, ship, method, info.name, info.phone, info.governorate, info.area, info.address, info.note, token, nowS()).lastInsertRowid);
  rows.forEach(([p, c, n, u, cid, dec, pd]) => db.prepare('INSERT INTO order_items(order_id,product_id,name,color,qty,price_cents,color_id,color_dec,prod_dec) VALUES(?,?,?,?,?,?,?,?,?)').run(oid, p.id, p.name, c, n, u, cid, dec, pd));
  moves.forEach(([p, q]) => audit('عميل', 'stock', p, `${p.stock} → ${p.stock - q} (طلب #${oid})`));
  return { id: oid, sub, ship, total: sub + ship, token, lows };
});
const orderLimiter = rl({ windowMs: 60 * 60 * 1000, limit: 25 });
app.post('/api/orders', orderLimiter, optAuth, wrap((req, res) => {
  const lines = (Array.isArray(req.body.items) ? req.body.items.slice(0, 200) : []).map(i => ({ id: parseInt(i.id, 10), color: parseInt(i.color, 10) || 0, qty: parseInt(i.qty, 10) }))
    .filter(l => l.id > 0 && l.qty > 0 && l.qty <= 100000);
  const info = { name: str(req.body.name, 80), phone: phoneOf(req.body.phone), governorate: str(req.body.governorate, 40), area: str(req.body.area, 80), address: str(req.body.address, 300), note: str(req.body.note, 300) };
  const method = ['wallet', 'instapay'].includes(req.body.payment) ? req.body.payment : '';
  if (!method) return fail(res, 400, 'اختر طريقة الدفع: فودافون كاش أو إنستا باي');
  if (!lines.length || !info.name || !/^\+?\d{10,15}$/.test(info.phone) || !info.address) return fail(res, 400, 'أكمل بيانات الطلب (الاسم، رقم موبايل صحيح، العنوان)');
  let r; try { r = createOrder(req.user ? req.user.id : GUEST, lines, info, method); } catch (e) { return fail(res, 409, e.message); }
  const orows = db.prepare('SELECT name,color,qty FROM order_items WHERE order_id=? ORDER BY id').all(r.id);
  const lw = (r.lows || []).filter(x => x.after <= LOW_COLOR && x.before > LOW_COLOR || x.after <= 0 && x.before > 0);
  if (lw.length) notify('⚠️ مخزون ألوان منخفض:\n' + lw.map(x => `• ${x.code} (${x.line || '-'}) ${x.after <= 0 ? 'نفد' : 'المتبقي ' + x.after}`).join('\n')).catch(() => {});
  const short = n => n;
  const cell = x => String(x == null || x === '' ? '-' : x).replace(/\|/g, '/');
  const head = `طلب جديد من برايت للخيوط\n\nبيانات العميل:\n- الاسم: ${info.name}\n- الهاتف الأساسي: ${info.phone}\n- العنوان: ${[info.area, info.governorate].filter(Boolean).join('-')}\n${info.address}\n- طريقة الدفع: ${{ wallet: 'فودافون كاش', instapay: 'إنستا باي' }[method]}\n- المبلغ: ${egpAr(r.total)}${info.note ? '\n- ملاحظة: ' + info.note : ''}\n\nتفاصيل الطلب:\n\n| الصنف | الكود | الكمية |\n|-------|--------|---------|`;
  const trs = orows.map(i => `| ${cell(short(i.name))} | ${cell(i.color)} | ${i.qty} |`);
  const foot = `\nالإجمالي: ${orows.reduce((n, i) => n + i.qty, 0)} عنصر`;
  let part = head; const parts = [];
  for (const l of trs) { if ((part + '\n' + l).length > 3800) { parts.push(part); part = '| الصنف | الكود | الكمية |\n|-------|--------|---------|'; } part += '\n' + l; }
  parts.push(part + '\n' + foot);
  const label = i => short(i.name) + (i.color ? ' - ' + i.color : '');
  (async () => {
    let delivered = true;
    for (let k = 0; k < parts.length; k++) {
      const ok = await notify(parts[k], k === parts.length - 1 ? payKb(r.id, 'pending') : undefined);
      if (!ok) delivered = false;
    }
    try {
      audit('النظام', 'notify', { id: null, name: 'طلب #' + r.id }, delivered ? 'إشعار تليجرام: تم الإرسال' : 'إشعار تليجرام: فشل الإرسال');
      if (!delivered) db.prepare('INSERT INTO notify_alerts(order_id,reason,at) VALUES(?,?,?)').run(r.id, tgLastErr || 'سبب غير معروف', nowS());
    } catch (e) { }
    try { const buf = await orderPdf({ title: `${info.name} - طلب #${r.id}`, rows: orows.map(i => ({ label: label(i), qty: i.qty })) }); await notifyPdf(buf, `order-${r.id}.pdf`, `طلب #${r.id} - ${info.name}`); } catch (e) { console.error('pdf', e.message); }
  })();
  res.json({ orderId: r.id, sub: r.sub, shipping: r.ship, total: r.total, payment: method, token: r.token, items: orows });
}));
app.get('/api/orders', auth, (req, res) =>
  res.json(db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC LIMIT 100').all(req.user.id).map(withItems)));
const tokEq = (a, b) => typeof a === 'string' && a.length === b.length && b.length > 0 && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const lookupLimiter = rl({ windowMs: 15 * 60 * 1000, limit: 12 });
const lkFails = new Map(); // رقم الطلب → محاولات فاشلة
const lkTooMany = id => { const e = lkFails.get(id); return !!e && Date.now() - e.t <= 15 * 60 * 1000 && e.n >= 6; };
const lkFail = id => { const e = lkFails.get(id) || { n: 0, t: Date.now() }; if (Date.now() - e.t > 15 * 60 * 1000) { e.n = 0; e.t = Date.now(); } e.n++; lkFails.set(id, e); };
app.post('/api/orders/lookup', lookupLimiter, wrap((req, res) => {
  const out = [];
  for (const x of (Array.isArray(req.body.orders) ? req.body.orders.slice(0, 20) : [])) {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(parseInt(x.id, 10)); if (o && tokEq(x.token, o.token)) out.push(withItems(o));
  }
  const id = parseInt(req.body.id, 10), phone = phoneOf(req.body.phone);
  if (id && phone) {
    if (lkTooMany(id)) return fail(res, 429, 'محاولات كثيرة على الطلب ده، جرّب تاني بعد شوية');
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
    if (o && o.phone === phone) { lkFails.delete(id); if (!out.some(z => z.id === o.id)) out.push(trackOrder(o)); }
    else lkFail(id);
  }
  res.json(out);
}));
app.post('/api/orders/:id/proof', authLimiter, optAuth, wrap((req, res) => {
  const ref = str(req.body.ref, 100); if (ref.length < 3) return fail(res, 400, 'اكتب رقم العملية أو الرقم المحوَّل منه');
  const o = db.prepare("SELECT * FROM orders WHERE id=? AND payment_method IN ('wallet','instapay') AND payment_status!='paid' AND status!='cancelled'").get(Number(req.params.id));
  if (!o || !((req.user && req.user.id === o.user_id) || tokEq(req.body.token, o.token))) return fail(res, 400, 'لا يمكن تحديث هذا الطلب');
  db.prepare("UPDATE orders SET payment_ref=?, payment_status='review' WHERE id=?").run(ref, o.id);
  notify(`💳 تم إرسال بيانات تحويل للطلب #${o.id}\nالعميل: ${o.name} - ${o.phone}\nالمرجع: ${ref}\nالمبلغ: ${egpAr(o.total_cents)}`, payKb(o.id, 'review'));
  res.json({ ok: true });
}));

// ---------- Admin: orders / reports ----------
function orderFilter(q) {
  const w = ['1=1'], a = [], d = /^\d{4}-\d{2}-\d{2}$/;
  if (d.test(q.from || '')) { w.push("date(o.created_at,'localtime')>=?"); a.push(q.from); }
  if (d.test(q.to || '')) { w.push("date(o.created_at,'localtime')<=?"); a.push(q.to); }
  for (const k of ['status', 'payment_status', 'payment_method', 'governorate']) if (q[k]) { w.push(`o.${k}=?`); a.push(str(q[k], 40)); }
  if (q.q) { const s = `%${str(q.q, 40)}%`; w.push('(o.name LIKE ? OR o.phone LIKE ? OR CAST(o.id AS TEXT)=?)'); a.push(s, s, str(q.q, 40)); }
  return { w: w.join(' AND '), a };
}
async function sendXlsx(res, file, title, cols, rows) {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(title, { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
  ws.columns = cols.map(([header, width]) => ({ header, width })); ws.addRows(rows); ws.getRow(1).font = { bold: true };
  res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${file}.xlsx"` });
  await wb.xlsx.write(res); res.end();
}
const ST = { new: 'جديد', processing: 'قيد التجهيز', shipped: 'تم الشحن', delivered: 'تم التسليم', cancelled: 'ملغي' }, PS = { pending: 'غير مدفوع', review: 'بانتظار المراجعة', paid: 'مدفوع' }, PM = { cod: 'عند الاستلام', wallet: 'محفظة', instapay: 'إنستا باي' };
app.get('/api/admin/notify-alerts', auth, can('orders'), (req, res) =>
  res.json(db.prepare("SELECT id,order_id,reason,datetime(at,'localtime') at FROM notify_alerts WHERE seen=0 ORDER BY id DESC LIMIT 20").all()));
app.post('/api/admin/notify-alerts/seen', auth, can('orders'), wrap((req, res) => {
  const id = Number(req.body.id) || 0;
  if (id) db.prepare('UPDATE notify_alerts SET seen=1 WHERE id=?').run(id);
  else db.prepare('UPDATE notify_alerts SET seen=1 WHERE seen=0').run();
  res.json({ ok: true });
}));
app.get('/api/admin/orders', auth, can('orders'), wrap(async (req, res) => {
  const f = orderFilter(req.query), xl = req.query.format === 'xlsx';
  const list = db.prepare(`SELECT o.*,datetime(o.created_at,'localtime') local_at FROM orders o WHERE ${f.w} ORDER BY o.created_at DESC, o.id DESC LIMIT ${xl ? 5000 : 300}`).all(...f.a)
    .map(o => { const { token, ...r } = o; return { ...r, local_at: cairoAt(o.created_at), items: itemsOfA(o.id) }; });
  if (!xl) return res.json(list);
  await sendXlsx(res, 'orders', 'الطلبات', [['رقم', 8], ['التاريخ', 18], ['العميل', 20], ['الهاتف', 15], ['المحافظة', 14], ['المنطقة', 14], ['العنوان', 30], ['الأصناف', 50], ['المنتجات', 12], ['الشحن', 10], ['الإجمالي', 12], ['الدفع', 14], ['حالة الدفع', 16], ['حالة الطلب', 14], ['مرجع الدفع', 18], ['ملاحظات', 24]],
    list.map(o => [o.id, o.local_at, o.name, o.phone, o.governorate, o.area, o.address, o.items.map(i => `${i.name}${i.color ? ' [' + i.color + ']' : ''} ×${i.qty}`).join(' ; '), (o.total_cents - o.shipping_cents) / 100, o.shipping_cents / 100, o.total_cents / 100, PM[o.payment_method], PS[o.payment_status], ST[o.status], o.payment_ref, o.note]));
}));
app.patch('/api/admin/orders/:id', auth, can('orders'), wrap((req, res) => {
  const id = Number(req.params.id), b = req.body || {};
  const cur = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if (!cur) return fail(res, 404, 'الطلب غير موجود');
  const status = b.status, ps = b.payment_status;
  if (status && !ST[status]) return fail(res, 400, 'حالة غير صحيحة');
  if (ps && !PS[ps]) return fail(res, 400, 'حالة دفع غير صحيحة');
  const LIM = { name: 80, phone: 30, governorate: 40, area: 80, address: 300, note: 300, payment_ref: 100 };
  const heavy = Object.keys(LIM).some(k => b[k] !== undefined) || Array.isArray(b.items);
  if (heavy && req.user.role !== 'admin') return fail(res, 403, 'تعديل بيانات الطلب والكميات متاح للمدير فقط');
  const next = {};
  if (b.name !== undefined) { const v = str(b.name, 80); if (!v) return fail(res, 400, 'الاسم مطلوب'); next.name = v; }
  if (b.phone !== undefined) { const v = phoneOf(b.phone); if (!/^\+?\d{10,15}$/.test(v)) return fail(res, 400, 'رقم موبايل غير صحيح'); next.phone = v; }
  if (b.governorate !== undefined) { const v = str(b.governorate, 40); if (!db.prepare('SELECT 1 FROM zones WHERE name=?').get(v)) return fail(res, 400, 'المحافظة غير معروفة'); next.governorate = v; }
  for (const k of ['area', 'address', 'note', 'payment_ref']) if (b[k] !== undefined) next[k] = str(b[k], LIM[k]);
  const s = settings(), LBL = { name: 'الاسم', phone: 'الهاتف', governorate: 'المحافظة', area: 'المنطقة', address: 'العنوان', note: 'الملاحظات', payment_ref: 'مرجع الدفع' };
  const changed = [];
  db.transaction(() => {
    const sets = [], vals = [];
    for (const k of Object.keys(next)) if (next[k] !== cur[k]) { sets.push(k + '=?'); vals.push(next[k]); changed.push(LBL[k]); }
    if (Array.isArray(b.items) && b.items.length) {
      const rows = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(id);
      const byId = new Map(rows.map(r => [r.id, r]));
      for (const it of b.items.slice(0, 200)) {
        const row = byId.get(Number(it.id)); if (!row) continue;
        const q = parseInt(it.qty, 10);
        if (!(q > 0) || q > 100000 || q === row.qty) continue;
        const d = q - row.qty;
        let pdec = row.prod_dec || 0, cdec = row.color_dec || 0;
        const p = db.prepare('SELECT id,name,stock FROM products WHERE id=?').get(row.product_id);
        const col = row.color_id ? db.prepare('SELECT code,stock FROM colors WHERE id=?').get(row.color_id) : null;
        if (d > 0) {
          if (p && p.stock !== null) { const take = Math.min(d, Math.max(0, p.stock)); if (take > 0) { db.prepare('UPDATE products SET stock=stock-? WHERE id=?').run(take, p.id); audit(req.user.name, 'stock', p, `${p.stock} → ${p.stock - take} (تعديل كمية طلب #${id})`); pdec += take; } }
          if (col && col.stock !== null) { const take = Math.min(d, Math.max(0, col.stock)); if (take > 0) { db.prepare('UPDATE colors SET stock=stock-? WHERE id=?').run(take, row.color_id); audit(req.user.name, 'stock', { id: 0, name: 'لون ' + col.code }, `${col.stock} → ${col.stock - take} (تعديل كمية طلب #${id})`); cdec += take; } }
        } else {
          const give = Math.min(-d, pdec);
          if (give > 0 && p && p.stock !== null) { db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(give, p.id); audit(req.user.name, 'stock', p, `${p.stock} → ${p.stock + give} (تعديل كمية طلب #${id})`); pdec -= give; }
          const cgive = Math.min(-d, cdec);
          if (cgive > 0 && col && col.stock !== null) { db.prepare('UPDATE colors SET stock=stock+? WHERE id=?').run(cgive, row.color_id); audit(req.user.name, 'stock', { id: 0, name: 'لون ' + col.code }, `${col.stock} → ${col.stock + cgive} (تعديل كمية طلب #${id})`); cdec -= cgive; }
        }
        db.prepare('UPDATE order_items SET qty=?,prod_dec=?,color_dec=? WHERE id=?').run(q, pdec, cdec, row.id);
        changed.push(`كمية ${row.name}${row.color ? ' [' + row.color + ']' : ''} ${row.qty}→${q}`);
      }
      // الأسعار من جديد حسب شرائح كل منتج، والإجمالي يتغيّر معاها
      const all = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(id);
      const per = new Map(); all.forEach(g => per.set(g.product_id, (per.get(g.product_id) || 0) + g.qty));
      let sub = 0;
      for (const g of all) {
        const p = db.prepare('SELECT * FROM products WHERE id=?').get(g.product_id);
        const u = p ? tier(p, per.get(g.product_id), s) : g.price_cents;
        if (u !== g.price_cents) db.prepare('UPDATE order_items SET price_cents=? WHERE id=?').run(u, g.id);
        sub += u * g.qty;
      }
      const total = sub + cur.shipping_cents;
      if (total !== cur.total_cents) {
        sets.push('total_cents=?'); vals.push(total);
        audit(req.user.name, 'price', { id: null, name: 'طلب #' + id }, `الإجمالي ${egpAr(cur.total_cents)} → ${egpAr(total)} (تعديل كميات)`);
      }
    }
    if (status === 'cancelled' && cur.status !== 'cancelled') {
      db.prepare('SELECT i.product_id,SUM(COALESCE(i.prod_dec,i.qty)) q,p.name,p.stock FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.order_id=? GROUP BY i.product_id').all(id).forEach(i => {
        if (i.stock === null || !i.q) return; db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(i.q, i.product_id);
        audit(req.user.name, 'stock', { id: i.product_id, name: i.name }, `${i.stock} → ${i.stock + i.q} (إلغاء طلب #${id})`);
      });
      db.prepare('UPDATE order_items SET prod_dec=0 WHERE order_id=?').run(id);
      db.prepare('SELECT id,color_id,color_dec FROM order_items WHERE order_id=? AND color_dec>0 AND color_id IS NOT NULL').all(id).forEach(i => {
        const c = db.prepare('SELECT code,stock FROM colors WHERE id=?').get(i.color_id);
        if (c && c.stock !== null) { db.prepare('UPDATE colors SET stock=stock+? WHERE id=?').run(i.color_dec, i.color_id); audit(req.user.name, 'stock', { id: 0, name: 'لون ' + c.code }, `${c.stock} → ${c.stock + i.color_dec} (إلغاء طلب #${id})`); }
        db.prepare('UPDATE order_items SET color_dec=0 WHERE id=?').run(i.id);
      });
    }
    if (status && status !== cur.status) { sets.push('status=?'); vals.push(status); changed.push('الحالة: ' + (ST[cur.status] || cur.status) + ' → ' + ST[status]); }
    if (ps && ps !== cur.payment_status) { sets.push('payment_status=?'); vals.push(ps); changed.push('الدفع: ' + (PS[cur.payment_status] || cur.payment_status) + ' → ' + PS[ps]); }
    if (sets.length) db.prepare('UPDATE orders SET ' + sets.join(',') + ' WHERE id=?').run(...vals, id);
    if (changed.length) audit(req.user.name, 'status', { id: null, name: 'طلب #' + id }, 'تعديل: ' + changed.join(' — '));
  })();
  res.json({ ok: true, total_cents: db.prepare('SELECT total_cents FROM orders WHERE id=?').get(id).total_cents });
}));
// ---------- Admin: حذف الطلبات ----------
const delOrder = id => { db.prepare('DELETE FROM order_items WHERE order_id=?').run(id); db.prepare('DELETE FROM orders WHERE id=?').run(id); };
// حذف أي طلب (مدفوع أو لا) للمدير، مع تأكيد برقم الطلب، وسطر أوديت فيه كل بيانات الطلب قبل الحذف،
// وإرجاع المخزون اللي الطلب كان خصمه.
app.delete('/api/admin/orders/:id', auth, can('orders_delete'), wrap((req, res) => {
  const id = Number(req.params.id);
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if (!o) return fail(res, 404, 'الطلب غير موجود');
  if (req.user.role !== 'admin' && o.status !== 'cancelled') return fail(res, 403, 'حذف طلب غير ملغي متاح للمدير فقط');
  if (Number((req.body || {}).confirm) !== id) return fail(res, 400, 'أكّد الحذف بكتابة رقم الطلب');
  const items = db.prepare('SELECT * FROM order_items WHERE order_id=? ORDER BY id').all(id);
  db.transaction(() => {
    items.forEach(i => {
      if (i.prod_dec > 0) {
        const p = db.prepare('SELECT id,name,stock FROM products WHERE id=?').get(i.product_id);
        if (p && p.stock !== null) { db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(i.prod_dec, p.id); audit(req.user.name, 'stock', p, `${p.stock} → ${p.stock + i.prod_dec} (حذف طلب #${id})`); }
      }
      if (i.color_dec > 0 && i.color_id) {
        const c = db.prepare('SELECT code,stock FROM colors WHERE id=?').get(i.color_id);
        if (c && c.stock !== null) { db.prepare('UPDATE colors SET stock=stock+? WHERE id=?').run(i.color_dec, i.color_id); audit(req.user.name, 'stock', { id: 0, name: 'لون ' + c.code }, `${c.stock} → ${c.stock + i.color_dec} (حذف طلب #${id})`); }
      }
    });
    const dump = [
      'العميل: ' + o.name + ' - ' + o.phone,
      'العنوان: ' + [o.area, o.governorate, o.address].filter(Boolean).join(' / '),
      'الدفع: ' + (PM[o.payment_method] || o.payment_method || '-') + ' / ' + (PS[o.payment_status] || o.payment_status || '-') + (o.payment_ref ? ' / مرجع: ' + o.payment_ref : ''),
      'الحالة: ' + (ST[o.status] || o.status),
      'الإجمالي: ' + egpAr(o.total_cents) + ' (شحن ' + egpAr(o.shipping_cents || 0) + ')',
      'التاريخ: ' + cairoAt(o.created_at),
      o.note ? 'ملاحظة: ' + o.note : '',
      'الأصناف: ' + items.map(i => `${i.name}${i.color ? ' [' + i.color + ']' : ''} ×${i.qty} @ ${egpAr(i.price_cents)}`).join(' ; ')
    ].filter(Boolean).join(' | ');
    audit(req.user.name, 'delete', { id: null, name: 'طلب #' + id }, 'حذف طلب — ' + dump);
    delOrder(id);
  })();
  res.json({ ok: true });
}));
app.post('/api/admin/orders/purge-cancelled', auth, can('orders_delete'), wrap((req, res) => {
  const ids = db.prepare("SELECT id FROM orders WHERE status='cancelled'").all().map(x => x.id);
  db.transaction(() => { ids.forEach(delOrder); if (ids.length) audit(req.user.name, 'delete', { id: null, name: 'الطلبات الملغاة' }, `حذف ${ids.length} طلب ملغي`); })();
  res.json({ deleted: ids.length });
}));
// ---------- Admin: حسابات الموظفين وصلاحياتهم (للمدير فقط) ----------
const staffRow = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active !== 0, perms: permsOf(u), created_at: u.created_at });
const permList = v => [...new Set((Array.isArray(v) ? v : []).filter(x => PERMS.includes(x)))];
app.get('/api/admin/users', auth, admin, (req, res) => res.json(db.prepare("SELECT * FROM users WHERE role IN ('admin','staff') ORDER BY role='admin' DESC, id").all().map(staffRow)));
app.post('/api/admin/users', auth, admin, wrap((req, res) => {
  const name = str(req.body.name, 80), email = str(req.body.email, 120).toLowerCase(), pw = req.body.password;
  if (!name || !/^[a-z0-9._@\-]{3,60}$/.test(email) || typeof pw !== 'string' || pw.length < 8 || pw.length > 100) return fail(res, 400, 'أكمل الاسم واسم مستخدم (حروف إنجليزية وأرقام، 3 على الأقل) وكلمة مرور 8 أحرف على الأقل');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return fail(res, 409, 'اسم المستخدم مستخدم مسبقاً');
  const id = Number(db.prepare("INSERT INTO users(name,email,password,role,perms,active,created_at) VALUES(?,?,?,'staff',?,1,?)").run(name, email, bcrypt.hashSync(pw, 10), permList(req.body.perms).join(','), nowS()).lastInsertRowid);
  audit(req.user.name, 'create', { id: null, name: 'حساب ' + name }, 'إنشاء حساب موظف: ' + permList(req.body.perms).join(', '));
  res.json({ id });
}));
app.patch('/api/admin/users/:id', auth, admin, wrap((req, res) => {
  const id = Number(req.params.id), u = db.prepare("SELECT * FROM users WHERE id=? AND role='staff'").get(id);
  if (!u) return fail(res, 404, 'حساب الموظف غير موجود');
  const b = req.body;
  if (b.name !== undefined) { const n = str(b.name, 80); if (!n) return fail(res, 400, 'الاسم مطلوب'); db.prepare('UPDATE users SET name=? WHERE id=?').run(n, id); }
  if (b.perms !== undefined) db.prepare('UPDATE users SET perms=? WHERE id=?').run(permList(b.perms).join(','), id);
  if (b.active !== undefined) db.prepare('UPDATE users SET active=? WHERE id=?').run(b.active ? 1 : 0, id);
  if (b.password) { if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 100) return fail(res, 400, 'كلمة المرور 8 أحرف على الأقل'); db.prepare('UPDATE users SET password=? WHERE id=?').run(bcrypt.hashSync(b.password, 10), id); }
  audit(req.user.name, 'status', { id: null, name: 'حساب ' + u.name }, 'تعديل حساب موظف');
  res.json({ ok: true });
}));
app.delete('/api/admin/users/:id', auth, admin, wrap((req, res) => {
  const id = Number(req.params.id), u = db.prepare("SELECT * FROM users WHERE id=? AND role='staff'").get(id);
  if (!u) return fail(res, 404, 'حساب الموظف غير موجود');
  if (db.prepare('SELECT 1 FROM orders WHERE user_id=?').get(id)) return fail(res, 409, 'لهذا الحساب طلبات. عطّله بدلاً من الحذف');
  db.prepare('DELETE FROM users WHERE id=?').run(id); audit(req.user.name, 'delete', { id: null, name: 'حساب ' + u.name }, 'حذف حساب موظف');
  res.json({ ok: true });
}));
app.get('/api/admin/reports', auth, can('reports'), wrap(async (req, res) => {
  const f = orderFilter({ from: req.query.from, to: req.query.to }), by = req.query.by, base = `${f.w} AND o.status!='cancelled'`;
  const Q = {
    product: [`SELECT i.name k1,'' k2,SUM(i.qty) c1,COUNT(DISTINCT o.id) c2,SUM(i.qty*i.price_cents) tot FROM order_items i JOIN orders o ON o.id=i.order_id WHERE ${base} GROUP BY i.product_id ORDER BY tot DESC`, ['المنتج', ''], ['الكمية', 'عدد الطلبات']],
    customer: [`SELECT o.name k1,o.phone k2,COUNT(*) c1,0 c2,SUM(o.total_cents) tot FROM orders o WHERE ${base} GROUP BY o.phone ORDER BY tot DESC`, ['العميل', 'الهاتف'], ['عدد الطلبات', '']],
    day: [`SELECT date(o.created_at,'localtime') k1,'' k2,COUNT(*) c1,SUM(o.shipping_cents) c2,SUM(o.total_cents) tot FROM orders o WHERE ${base} GROUP BY k1 ORDER BY k1 DESC`, ['اليوم', ''], ['عدد الطلبات', 'الشحن']],
    governorate: [`SELECT o.governorate k1,'' k2,COUNT(*) c1,0 c2,SUM(o.total_cents) tot FROM orders o WHERE ${base} GROUP BY o.governorate ORDER BY tot DESC`, ['المحافظة', ''], ['عدد الطلبات', '']] }[by];
  if (!Q) return fail(res, 400, 'نوع تقرير غير صحيح');
  const rows = db.prepare(Q[0]).all(...f.a);
  if (req.query.format !== 'xlsx') return res.json({ heads: Q, rows });
  await sendXlsx(res, 'report-' + by, 'تقرير', [[Q[1][0], 28], [Q[1][1] || '-', 16], [Q[2][0], 14], [Q[2][1] || '-', 14], ['الإجمالي ج.م', 16]], rows.map(r => [r.k1, r.k2, r.c1, r.c2, r.tot / 100]));
}));

const INDEX = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
// ---------- SEO: robots, sitemap, structured data and real server-rendered text ----------
const absUrl = (base, u) => /^https?:/i.test(u || '') ? u : base + (u || '');
// Arabic -> English for the spec strings, category and unit names that live in the product data.
// The data is Arabic, so the English page has to be translated rather than patched word by word:
// exact phrases first (they read naturally), then number+unit patterns, then single words as a fallback.
const EN_PHRASES = [
  ['قطن مصري طويل التيلة 100%، قابل للتقسيم إلى 6 خيوط', '100% long-staple Egyptian cotton that splits into 6 strands'],
  ['قطن مصري 100% أربعة طبقات، ألوان متدرجة', '100% Egyptian cotton, 4-ply, multi-shade'],
  ['قطن مصري 100% أربعة طبقات، أسمك من بلس', '100% Egyptian cotton, 4-ply, thicker than Plus'],
  ['قطن مصري 100% أربعة طبقات، محرر', '100% Egyptian cotton, 4-ply, gassed'],
  ['قطن مصري 100% ثلاث طبقات، محرر', '100% Egyptian cotton, 3-ply, gassed'],
  ['قطن مصري 100% طبقتين، محرر مرتين', '100% Egyptian cotton, 2-ply, double gassed'],
  ['قطن مصري 100% طبقتين، محرر', '100% Egyptian cotton, 2-ply, gassed'],
  ['بوليستر مغزول 100%', '100% spun polyester'],
  ['أكريليك 100%', '100% acrylic'],
  ['إبر كروشيه 3.5 – 5 مم / تطريز يدوي 4 – 6 مم', 'crochet hook 3.5 – 5 mm / hand embroidery 4 – 6 mm'],
  ['أدق من برايت الأساسية: دانتيل وأعمال دقيقة', 'finer than standard Bright: lace and delicate work'],
  ['كروشيه رفيع، تطريز، دانتيل ومفارش', 'fine crochet, embroidery, lace and doilies'],
  ['التطريز اليدوي بأنواعه', 'all kinds of hand embroidery'],
  ['كروشيه: شنط، ملابس، دمى أميجورومي', 'crochet: bags, garments, amigurumi dolls'],
  ['كروشيه: شنط، ملابس، إكسسوارات', 'crochet: bags, garments, accessories'],
  ['كروشيه دقيق: مفارش، دانتيل، ملابس خفيفة', 'fine crochet: doilies, lace, light garments'],
  ['طواقي، شالات، ملابس شتوية، تافتنج', 'hats, shawls, winter garments, tufting'],
  ['خياطة وحياكة منزلية', 'sewing and household knitting'],
  ['خياطة وحياكة', 'sewing and knitting'],
  ['كوتن بارليه', 'pearl cotton']
];
const EN_RULES = [
  [/أكثر من\s*(\d[\d.,]*)\s*متر\s*للبكرة/g, 'more than $1 m per spool'],
  [/(\d[\d.,]*)\s*جم\s*للبكرة/g, '$1 g per spool'],
  [/(\d[\d.,]*)\s*جم\s*للشلة/g, '$1 g per skein'],
  [/(\d[\d.,]*)\s*متر\s*للبكرة/g, '$1 m per spool'],
  [/(\d[\d.,]*)\s*متر\s*للشلة/g, '$1 m per skein'],
  [/(\d+)\s*بكرات?\s*في العلبة/g, (m0, n) => n + (n === '1' ? ' spool per box' : ' spools per box')],
  [/(\d+)\s*شلات?\s*في العلبة/g, (m0, n) => n + (n === '1' ? ' skein per box' : ' skeins per box')],
  [/(\d+)\s*بكرة في العلبة/g, (m0, n) => n + (n === '1' ? ' spool per box' : ' spools per box')],
  [/(\d+)\s*شلة في العلبة/g, (m0, n) => n + (n === '1' ? ' skein per box' : ' skeins per box')],
  [/بكرة في العلبة/g, 'spools per box'],
  [/شلة في العلبة/g, 'skeins per box'],
  [/في العلبة/g, 'per box'],
  [/(\d[\d.,]*)\s*جم/g, '$1 g'],
  [/(\d[\d.,]*)\s*متر/g, '$1 m'],
  [/(\d[\d.,]*)\s*مم/g, '$1 mm'],
  [/(\d+)\s*لون/g, '$1 colors']
];
const EN_WORDS = [
  ['للبكرة', 'per spool'], ['للشلة', 'per skein'], ['بكرات', 'spools'], ['بكرة', 'spool'],
  ['شلات', 'skeins'], ['شلة', 'skein'], ['علبة', 'box'], ['كون', 'cone'],
  ['إبر', 'needles'], ['أرقام', 'counts'], ['أكثر من', 'more than'], ['خيوط', 'strands'],
  ['جم', 'g'], ['متر', 'm'], ['مم', 'mm'], ['لون', 'colors'], ['كروشيه', 'crochet'],
  ['تطريز', 'embroidery'], ['مالونيه', 'floss'], ['أكريليك', 'acrylic'], ['مكرمية', 'macrame'],
  ['كتان', 'linen'], ['خيوط حياكة', 'sewing thread'], ['قطن', 'cotton'], ['مصري', 'Egyptian']
];
const enText = t => {
  let x = String(t == null ? '' : t).replace(/[\u064B-\u0652\u0640]/g, '');
  for (const [a, b] of EN_PHRASES) x = x.split(a).join(b);
  for (const [re, b] of EN_RULES) x = x.replace(re, b);
  for (const [a, b] of EN_WORDS) x = x.split(a).join(b);
  return x.replace(/\s*·\s*/g, ' · ').replace(/\s{2,}/g, ' ').replace(/\s+([،,.])/g, '$1').trim();
};
const stripTags = t => String(t || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const jsonld = o => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';
const CATALOG_URL = 'https://bright-catalog-dusky.vercel.app';
const slugify = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
const productSlug = p => { const x = slugify(p.name_en || enText(p.name)); return (x ? x + '-' : 'product-') + p.id; };
const productPath = p => '/p/' + productSlug(p);
function orgLd(base, lang) {
  const name = lang === 'en' ? 'Bright Yarns' : 'برايت للخيوط';
  return {
    '@context': 'https://schema.org', '@type': 'Organization',
    name, alternateName: lang === 'en' ? 'برايت للخيوط' : 'Bright Yarns',
    url: base + '/', logo: base + '/img/icon-512.png', image: base + '/img/og.jpg',
    description: lang === 'en'
      ? 'Egyptian factory for cotton and polyester yarn: pearl cotton, crochet, embroidery floss, macrame and sewing thread. Retail.'
      : 'مصنع مصري لخيوط القطن والبوليستر: كوتن بارليه، كروشيه، مالونيه، مكرمية وخيوط حياكة. بيع بالقطعة.',
    address: { '@type': 'PostalAddress', streetAddress: 'المنطقة الصناعية الثالثة', addressLocality: 'السادس من أكتوبر', addressRegion: 'الجيزة', addressCountry: 'EG' },
    contactPoint: { '@type': 'ContactPoint', telephone: '+' + (settings().whatsapp_number || ''), contactType: 'sales', areaServed: 'EG', availableLanguage: ['ar', 'en'] },
    sameAs: ['https://www.instagram.com/bright_for_threads__yarns', 'https://www.facebook.com/M.D.P.Egypt', CATALOG_URL]
  };
}
function productLd(base, p, lang, imgs, descOverride) {
  const o = {
    '@context': 'https://schema.org', '@type': 'Product',
    name: lang === 'en' ? (p.name_en || p.name) : p.name,
    sku: 'BS-' + p.id, mpn: 'BS-' + p.id,
    description: descOverride || stripTags(p.description || (p.name + ' — ' + (p.spec_weight || '') + ' ' + (p.spec_length || ''))).slice(0, 900),
    image: (imgs || []).map(u => absUrl(base, u)),
    category: p.category || undefined,
    brand: { '@type': 'Brand', name: 'Bright Yarns' },
    offers: {
      '@type': 'Offer', url: base + productPath(p),
      priceCurrency: 'EGP', price: (p.p_retail / 100).toFixed(2),
      availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: 'Bright Yarns' }
    }
  };
  if (lang === 'en' && p.name) o.alternateName = p.name;
  return o;
}
const breadcrumbLd = (base, p, lang) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: lang === 'en' ? 'Home' : 'الرئيسية', item: base + '/' },
    { '@type': 'ListItem', position: 2, name: p.category || (lang === 'en' ? 'Products' : 'المنتجات'), item: base + '/#/' },
    { '@type': 'ListItem', position: 3, name: lang === 'en' ? (p.name_en || p.name) : p.name, item: base + productPath(p) }
  ]
});
const esc2 = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function seoHome(base, lang) {
  const ps = catalog('active=1 AND hidden=0');
  const title = lang === 'en' ? 'Bright Yarns — Egyptian cotton yarn, retail' : 'برايت للخيوط · Bright Yarns — خيوط قطن مصري بالقطعة';
  const desc = lang === 'en'
    ? 'Egyptian cotton and polyester yarn from our own factory: pearl cotton, crochet, embroidery floss, macrame and sewing thread. See every colour with a photo and order by the piece.'
    : 'خيوط قطن وبوليستر من مصنعنا: كوتن بارليه، كروشيه، مالونيه، مكرمية وخيوط حياكة. شوف كل لون بصورته واطلب بالقطعة.';
  const list = { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: ps.slice(0, 30).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: base + productPath(p), name: lang === 'en' ? (p.name_en || p.name) : p.name })) };
  return '<link rel="canonical" href="' + esc2(base + '/') + '">'
    + jsonld(orgLd(base, lang)) + jsonld(list);
}
function ssrHome(base, lang, req) {
  const ps = catalog('active=1 AND hidden=0');
  const g = visitorGeo(req), rates = g.eg ? null : fxCache.rates;
  const price = p => {
    if (g.eg) return (p.p_retail / 100).toFixed(2) + ' ' + (lang === 'en' ? 'EGP' : 'ج.م');
    const loc = localPrice(p.p_retail, rates, g.cur);
    return loc ? loc.amount + ' ' + g.cur : '';
  };
  const h1 = lang === 'en' ? 'Bright Yarns — Egyptian cotton yarn' : 'برايت للخيوط · Bright Yarns';
  const intro = lang === 'en'
    ? 'Cotton and polyester yarn from our own factory in 6th of October, Egypt. Every colour has its own photo; order by the piece.'
    : 'خيوط قطن وبوليستر من مصنعنا في السادس من أكتوبر. كل لون بصورته، والطلب بالقطعة.';
  return '<div class="panel" style="margin:12px 0"><h1 style="font-size:22px;margin:0 0 6px">' + esc2(h1) + '</h1>'
    + '<p class="mut" style="margin:0 0 10px">' + esc2(intro) + '</p><ul style="margin:0;padding-inline-start:18px">'
    + ps.map(p => '<li><a href="' + productPath(p) + '">' + esc2(lang === 'en' ? (p.name_en || p.name) : p.name) + '</a> — ' + esc2(price(p)) + '</li>').join('')
    + '</ul><p style="margin:10px 0 0"><a href="' + CATALOG_URL + '">' + (lang === 'en' ? 'Bright export catalog — all products and colour codes' : 'كتالوج برايت للتصدير — كل المنتجات وأكواد الألوان') + '</a></p></div>';
}
function sitemapXml(base) {
  const ps = db.prepare('SELECT id,name,name_en,updated_at FROM products WHERE active=1 AND hidden=0 ORDER BY sort,id').all();
  const lm = ps.map(p => p.updated_at).filter(Boolean).sort().pop() || null;
  const urls = [{ loc: base + '/', pri: '1.0', freq: 'daily', lm }]
    .concat(ps.map(p => ({ loc: base + productPath(p), pri: '0.8', freq: 'weekly', lm: p.updated_at || null })));
  const body = urls.map(u => '<url><loc>' + esc2(u.loc) + '</loc>'
    + (u.lm ? '<lastmod>' + esc2(String(u.lm).slice(0, 10)) + '</lastmod>' : '')
    + '<changefreq>' + u.freq + '</changefreq><priority>' + u.pri + '</priority></url>').join('');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + body + '</urlset>';
}
const sendIndex = (req, res) => {
  const base = siteBase(req);
  const g = visitorGeo(req), lang = langFor(req);
  if (g.test && !g.pv) res.setHeader('Set-Cookie', 'bg_geo=' + g.country + '; Path=/; SameSite=Lax; Max-Age=3600');
  let html = withLang(INDEX.split('__BASE__').join(base).replace('<!--preload-->', preloadTag(homeHero())), lang);
  if (lang === 'en') {
    const t = 'Bright Yarns — Egyptian cotton yarn, retail';
    const enOg = '<meta property="og:type" content="website"><meta property="og:site_name" content="Bright Yarns">'
      + '<meta property="og:title" content="' + esc2(t) + '">'
      + '<meta property="og:url" content="' + esc2(base + '/') + '"><meta property="og:image" content="' + esc2(base + '/img/og-home.jpg') + '">'
      + '<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Bright Yarns"><meta property="og:locale" content="en_US">'
      + '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="' + esc2(base + '/img/og-home.jpg') + '">';
    html = html.replace(/<!--og-->[\s\S]*?<!--\/og-->/, enOg);
    html = html.replace(/<title>[^<]*<\/title>/, '<title>' + esc2(t) + '</title>');
  }
  html = html.replace('<!--seo-->', seoHome(base, lang)).replace('<!--ssr-->', ssrHome(base, lang, req));
  res.set('Cache-Control', 'no-cache').type('html').send(html);
};
app.get(['/', '/index.html'], sendIndex);
const escAttr = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// The biggest image on the page is only discovered after the app boots, so the server starts it downloading.
const preloadTag = u => u ? '<link rel="preload" as="image" href="' + escAttr(u) + '" fetchpriority="high">' : '';
function colourImgFor(p) {
  const ids = db.prepare('SELECT color_id FROM product_colors WHERE product_id=?').all(p.id).map(r => r.color_id);
  if (!ids.length) return '';
  const by = {};
  db.prepare('SELECT id,image FROM colors WHERE id IN (' + ids.join(',') + ')').all().forEach(c => (by[c.id] = c));
  const list = ids.map(id => by[id]).filter(c => c && c.image);
  return list.length ? '/api/color-img/' + list[0].id : '';
}
function firstProductImage(p) {
  const pi = db.prepare('SELECT id FROM product_images WHERE product_id=? ORDER BY sort,id LIMIT 1').get(p.id);
  return pi ? '/api/img/' + pi.id : (p.image_url || '');
}
function productHero(p) {
  return (p.has_colors && colourImgFor(p)) || firstProductImage(p);
}
function homeHero() {
  const p = db.prepare('SELECT * FROM products WHERE active=1 AND hidden=0 ORDER BY sort,id LIMIT 1').get();
  if (!p) return '';
  if (p.has_colors) {
    const ids = db.prepare('SELECT color_id FROM product_colors WHERE product_id=?').all(p.id).map(r => r.color_id);
    const by = {};
    if (ids.length) db.prepare('SELECT id,image FROM colors WHERE id IN (' + ids.join(',') + ')').all().forEach(c => (by[c.id] = c));
    const cs = ids.map(id => by[id]).filter(c => c && c.image);
    if (cs.length >= 2) {
      const st = Math.max(1, Math.floor(cs.length / 12)), out = [];
      for (let i = 0; i < cs.length && out.length < 12; i += st) out.push(cs[i]);
      return '/api/color-img/' + out[Math.floor(out.length / 2)].id;
    }
  }
  return firstProductImage(p);
}
// Real URLs for products so WhatsApp and other crawlers see that product's own photo and name.
app.get(['/p/:id', '/product/:id'], (req, res) => {
  const base = siteBase(req);
  const m = String(req.params.id).match(/(\d+)$/);
  const id = m ? Number(m[1]) : NaN;
  const p = Number.isInteger(id) && id > 0 ? db.prepare('SELECT * FROM products WHERE id=? AND active=1 AND hidden=0').get(id) : null;
  if (!p) return res.status(404).type('html').send('<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>غير موجود · برايت للخيوط</title><p>المنتج غير موجود. <a href="/">الرئيسية</a></p>');
  if (req.path !== productPath(p)) return res.redirect(301, productPath(p));
  let img = '';
  const pi = db.prepare('SELECT id FROM product_images WHERE product_id=? ORDER BY sort,id LIMIT 1').get(p.id);
  if (pi) img = '/api/img/' + pi.id;
  else if (p.image_url) img = p.image_url;
  else {
    const ci = db.prepare('SELECT id FROM colors WHERE image IS NOT NULL AND id IN (SELECT color_id FROM product_colors WHERE product_id=?) ORDER BY id LIMIT 1').get(p.id);
    if (ci) img = '/api/color-img/' + ci.id;
  }
  if (!img) img = '/img/og.jpg';
  // 1200x630 preview versions (public/og/<key>.jpg) so WhatsApp and other apps get a 1.91:1 card
  let ogImg = img;
  const ogKey = s => s.replace(/^\/+/, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (/^\/(api|img)\//.test(img)) {
    const cand = '/og/' + ogKey(img) + '.jpg';
    if (fs.existsSync(path.join(__dirname, 'public', cand))) ogImg = cand;
  }
  const spec = [p.spec_weight, p.spec_length, p.spec_count].filter(Boolean).join(' · ');
  const priceAr = (p.p_retail / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م';
  const desc = p.name + (spec ? ' — ' + spec : '') + ' — ' + priceAr + ' / ' + (p.unit || 'وحدة') + '. اطلب بالقطعة من برايت للخيوط.';
  const og = [
    '<meta name="description" content="' + escAttr(desc) + '">',
    '<meta property="og:type" content="product">',
    '<meta property="og:site_name" content="برايت للخيوط · Bright Yarns">',
    '<meta property="og:title" content="' + escAttr(langFor(req) === 'en' ? (p.name_en || p.name) : p.name) + '">',
    '<meta property="og:description" content="' + escAttr(desc) + '">',
    '<meta property="og:url" content="' + escAttr(base + productPath(p)) + '">',
    '<meta property="og:image" content="' + escAttr(base + ogImg) + '">',
    // Only the pre-rendered /og/*.jpg files are exactly 1200x630; a raw product photo keeps its own size.
    (ogImg === img ? '' : '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/jpeg">'),
    '<meta property="og:image:alt" content="' + escAttr(p.name) + '">',
    '<meta property="og:locale" content="ar_EG">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:image" content="' + escAttr(base + ogImg) + '">'
  ].join('\n');
  let html = INDEX.split('__BASE__').join(base);
  html = html.replace(/<!--og-->[\s\S]*?<!--\/og-->/, og);
  html = html.replace('<!--preload-->', preloadTag(productHero(p)));
  const pLang = langFor(req);
  const imgs = [];
  db.prepare('SELECT id FROM product_images WHERE product_id=? ORDER BY sort,id').all(p.id).forEach(r => imgs.push('/api/img/' + r.id));
  if (p.image_url) imgs.push(p.image_url);
  if (!imgs.length) imgs.push(img);
  const pName = pLang === 'en' ? (p.name_en || p.name) : p.name;
  const spec2 = (pLang === 'en' ? [p.spec_weight, p.spec_length, p.spec_count].map(enText) : [p.spec_weight, p.spec_length, p.spec_count]).filter(Boolean).join(' · ');
  const pDesc = pLang === 'en'
    ? ((p.name_en || p.name) + (spec2 ? ' — ' + spec2 : '') + ' — EGP ' + (p.p_retail / 100).toFixed(2) + '. Egyptian cotton and polyester yarn from Bright Yarns, sold by the piece. Every colour is shown in a photo.')
    : stripTags(p.description || (p.name + (spec2 ? ' — ' + spec2 : ''))).slice(0, 900);
  const pSeo = '<link rel="canonical" href="' + esc2(base + productPath(p)) + '">'
    + (pLang === 'en' ? '<meta name="description" content="' + esc2(pDesc.slice(0, 300)) + '">' : '')
    + jsonld(orgLd(base, pLang)) + jsonld(productLd(base, p, pLang, imgs, pDesc)) + jsonld(breadcrumbLd(base, p, pLang));
  if (pLang === 'en') html = html.replace('<meta name="description" content="' + escAttr(desc) + '">', '');
  html = html.replace('<!--seo-->', pSeo);
  const g3 = visitorGeo(req), rates3 = g3.eg ? null : fxCache.rates;
  if (!g3.eg && !rates3) fxRates();   // start the hourly refresh in the background
  const shownPrice = g3.eg
    ? ((p.p_retail / 100).toFixed(2) + ' ' + (pLang === 'en' ? 'EGP' : 'ج.م'))
    : (function () { const l = localPrice(p.p_retail, rates3, g3.cur); return l ? l.amount + ' ' + g3.cur : ((p.p_retail / 100).toFixed(2) + ' EGP'); })();
  const related = catalog('active=1 AND hidden=0').filter(r => r.id !== p.id)
    .sort((a, b) => (b.category === p.category) - (a.category === p.category)).slice(0, 4);
  const relHtml = related.length
    ? '<h2 style="font-size:16px;margin:14px 0 6px">' + (pLang === 'en' ? 'Related products' : 'منتجات مرتبطة') + '</h2><ul style="margin:0;padding-inline-start:18px">'
      + related.map(r => '<li><a href="' + productPath(r) + '">' + esc2(pLang === 'en' ? (r.name_en || r.name) : r.name) + '</a> — ' + esc2((r.p_retail / 100).toFixed(2) + ' ' + (pLang === 'en' ? 'EGP' : 'ج.م')) + '</li>').join('') + '</ul>'
    : '';
  const ssr = '<div class="panel" style="margin:12px 0">'
    + '<nav aria-label="breadcrumb" style="font-size:13px"><a href="/">' + (pLang === 'en' ? 'Home' : 'الرئيسية') + '</a> / ' + esc2(pLang === 'en' ? enText(p.category || '') : (p.category || '')) + '</nav>'
    + '<h1 style="font-size:22px;margin:8px 0 4px">' + esc2(pName) + '</h1>'
    + '<img src="' + escAttr(img) + '" alt="' + escAttr(pName) + '" loading="eager" style="max-width:320px;width:100%;height:auto;border-radius:12px;margin:0 0 10px">'
    + '<p style="margin:0 0 8px"><b>' + esc2(shownPrice) + '</b> / ' + esc2(pLang === 'en' ? enText(p.unit || '') : (p.unit || '')) + '</p>'
    + (spec2 ? '<p class="mut" style="margin:0 0 8px">' + esc2(spec2) + '</p>' : '')
    + '<p class="mut" style="margin:0 0 8px">' + esc2(pDesc.slice(0, 500)) + '</p>'
    + '<p><a href="' + productPath(p) + '">' + (pLang === 'en' ? 'Open the product page' : 'افتح صفحة المنتج') + '</a></p>' + relHtml + '</div>';
  html = html.replace('<!--ssr-->', ssr);
  const pageLang = langFor(req);
  const ttl = pageLang === 'en' ? ((p.name_en || p.name) + ' · Bright Yarns') : (p.name + ' — برايت للخيوط · Bright Yarns');
  html = html.replace(/<title>[^<]*<\/title>/, '<title>' + escAttr(ttl) + '</title>');
  const g2 = visitorGeo(req);
  if (g2.test && !g2.pv) res.setHeader('Set-Cookie', 'bg_geo=' + g2.country + '; Path=/; SameSite=Lax; Max-Age=3600');
  res.set('Cache-Control', 'no-cache').type('html').send(withLang(html, langFor(req)));
});
app.use(express.static(path.join(__dirname, 'public'), { maxAge: 0, setHeaders: (res, p) => { if (/\.(jpg|png|webp|woff2|ico)$/i.test(p)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); else if (/\.(css|js)$/i.test(p)) res.setHeader('Cache-Control', 'public, max-age=86400'); else res.setHeader('Cache-Control', 'no-cache'); } }));
app.use('/api', (req, res) => fail(res, 404, 'غير موجود'));
app.use((err, req, res, next) => { console.error(err); fail(res, 500, 'خطأ في الخادم'); });
db.ready.then(() => app.listen(process.env.PORT || 3000, () => { console.log('Bright Store on :' + (process.env.PORT || 3000)); if (process.env.TG_POLL !== 'false') tgPoll(); }));
