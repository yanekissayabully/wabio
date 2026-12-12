import type { Manifest } from '@/lib/mini-apps'

// Витрина «Магазина приложений». Готовые (html) ставятся в один клик и работают без AI;
// остальные — заготовки описания: пользователь правит текст под себя, и AI собирает приложение.
export type AppTemplate = { key: string; icon: string; name: string; description: string; prompt: string; ready?: { html: string; manifest: Manifest } }

const BOOKING_HTML = String.raw`<!doctype html>
<html lang="ru">
<head>
<title>Онлайн-запись</title>
<style>
:root{--a:#0f766e;--a2:#ccfbf1;--bg:#f6f7f9;--card:#fff;--tx:#111827;--mut:#6b7280;--bd:#e5e7eb;--red:#dc2626}
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:var(--bg);color:var(--tx);font-size:15px}
.wrap{max-width:720px;margin:0 auto;padding:16px 16px 40px}
h1{font-size:22px;margin:4px 0 2px}h2{font-size:16px;margin:0 0 10px}
.mut{color:var(--mut);font-size:13px;margin:2px 0}
.card{background:var(--card);border:1px solid var(--bd);border-radius:18px;padding:16px;margin-top:12px}
.btn{border:0;border-radius:12px;padding:11px 16px;font-weight:600;font-size:15px;cursor:pointer;background:var(--a);color:#fff;font-family:inherit}
.btn:disabled{opacity:.5;cursor:default}.btn.sec{background:#fff;color:var(--tx);border:1px solid var(--bd)}.btn.sm{padding:6px 10px;font-size:13px;border-radius:10px}.btn.red{background:#fff;color:var(--red);border:1px solid var(--bd)}.btn.wide{width:100%;margin-top:12px}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px}
.chip{flex:0 0 auto;border:1px solid var(--bd);background:#fff;border-radius:12px;padding:8px 12px;cursor:pointer;text-align:center;font-size:14px;font-family:inherit;color:var(--tx)}
.chip small{display:block;color:var(--mut);font-size:11px}
.chip.on{background:var(--a);border-color:var(--a);color:#fff}.chip.on small{color:#d1fae5}
.chip:disabled{opacity:.35;cursor:not-allowed;text-decoration:line-through}
.opt{display:flex;justify-content:space-between;align-items:center;gap:12px;border:1px solid var(--bd);border-radius:14px;padding:12px 14px;margin-top:8px;cursor:pointer;background:#fff}
.opt.on{border-color:var(--a);box-shadow:0 0 0 2px var(--a2)}
input{width:100%;border:1px solid var(--bd);border-radius:12px;padding:10px 12px;font-size:15px;background:#fff;font-family:inherit}
label{display:block;font-size:13px;color:var(--mut);margin:10px 0 4px}
.tabs{display:flex;gap:6px;margin-top:12px;flex-wrap:wrap}.tab{border:0;background:transparent;padding:8px 14px;border-radius:999px;font-weight:600;cursor:pointer;color:var(--mut);font-family:inherit;font-size:14px}.tab.on{background:var(--tx);color:#fff}
.item{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--bd)}.item:first-child{border-top:0}
.time{font-weight:700;font-size:16px;min-width:52px}
.grow{flex:1;min-width:0}
.badge{display:inline-block;font-size:12px;padding:2px 8px;border-radius:999px;background:var(--a2);color:var(--a);font-weight:600}
.badge.done{background:#e5e7eb;color:#374151}.badge.cancelled{background:#fee2e2;color:var(--red)}
.err{color:var(--red);font-size:14px;margin-top:8px}
.ok{text-align:center;padding:28px 8px}.ok .big{font-size:44px}
.g3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}.g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(70px,1fr));gap:8px}
.empty{padding:16px 0;text-align:center;color:var(--mut)}
.stat{display:flex;gap:8px;margin-top:12px}.stat div{flex:1;background:#fff;border:1px solid var(--bd);border-radius:14px;padding:10px;text-align:center;font-size:12px;color:var(--mut)}.stat b{display:block;font-size:20px;color:var(--tx)}
.line{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--bd)}.line:first-child{border-top:0}
</style>
</head>
<body>
<div class="wrap" id="app"><p class="mut">Загрузка…</p></div>
<script>
var W = window.wabio, $app = document.getElementById('app');
var DEF = { title: 'Онлайн-запись', address: '', workFrom: '10:00', workTo: '20:00', slotMinutes: 60, days: [1, 2, 3, 4, 5, 6], daysAhead: 14 };
var MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
var WD = ['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
var S = { draft: null, settings: null, settingsId: null, services: [], masters: [], tab: 'list', day: null, dayList: [], msg: '', form: null, saving: false };

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowKz() { return new Date(Date.now() + 5 * 3600000); }
function today() { return nowKz().toISOString().slice(0, 10); }
function nowMin() { var n = nowKz(); return n.getUTCHours() * 60 + n.getUTCMinutes(); }
function addDays(d, n) { var x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function wd(d) { return new Date(d + 'T00:00:00Z').getUTCDay(); }
function dayLabel(d) { var x = new Date(d + 'T00:00:00Z'); return x.getUTCDate() + ' ' + MONTHS[x.getUTCMonth()]; }
function money(n) { return Number(n || 0).toLocaleString('ru-RU') + ' ₸'; }
function toMin(t) { var p = String(t || '0:0').split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
function toTime(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function cfg() {
  var s = S.settings || {}, o = {};
  for (var k in DEF) o[k] = s[k] != null && s[k] !== '' ? s[k] : DEF[k];
  o.slotMinutes = Math.max(10, +o.slotMinutes || 60);
  o.daysAhead = Math.min(60, Math.max(1, +o.daysAhead || 14));
  if (!Array.isArray(o.days)) o.days = DEF.days;
  return o;
}
function workDays() { var c = cfg(), out = [], d = today(); for (var i = 0; i < c.daysAhead; i++) { var x = addDays(d, i); if (c.days.indexOf(wd(x)) >= 0) out.push(x); } return out; }
function slotStarts() { var c = cfg(), a = toMin(c.workFrom), b = toMin(c.workTo), out = []; for (var m = a; m + c.slotMinutes <= b; m += c.slotMinutes) out.push(m); return out; }
function svcById(id) { return S.services.filter(function (s) { return s.id === id; })[0]; }
function masterName(id) { var m = S.masters.filter(function (x) { return x.id === id; })[0]; return m ? m.name : ''; }
function svcMinutes(s) { return Math.max(5, +(s && s.minutes) || cfg().slotMinutes); }

function busySet(bookings, masterId) {
  var set = {};
  bookings.forEach(function (b) {
    if (b.status === 'cancelled' || (b.masterId || '') !== masterId) return;
    var start = toMin(b.time), dur = Math.max(5, +b.duration || cfg().slotMinutes);
    for (var m = start; m < start + dur; m += 5) set[m] = 1;
  });
  return set;
}
function isFree(bookings, masterId, start, dur) { var busy = busySet(bookings, masterId); for (var m = start; m < start + dur; m += 5) if (busy[m]) return false; return true; }
function pickMaster(bookings, start, dur, want) {
  var list = S.masters.length ? S.masters.map(function (m) { return m.id; }) : [''];
  if (want && want !== 'any') list = [want];
  for (var i = 0; i < list.length; i++) if (isFree(bookings, list[i], start, dur)) return list[i];
  return null;
}

async function loadAll() {
  var r = await Promise.all([W.db.list('settings', { limit: 1 }), W.db.list('services', { order: 'asc', limit: 200 }), W.db.list('masters', { order: 'asc', limit: 100 })]);
  S.settings = r[0][0] ? r[0][0].data : null;
  S.settingsId = r[0][0] ? r[0][0].id : null;
  S.services = r[1].map(function (x) { return Object.assign({ id: x.id }, x.data); });
  S.masters = r[2].map(function (x) { return Object.assign({ id: x.id }, x.data); });
}
async function bookingsOn(date) { var r = await W.db.list('bookings', { where: { date: date }, limit: 500, order: 'asc' }); return r.map(function (x) { return Object.assign({ id: x.id }, x.data); }); }
function newForm() { return { serviceId: null, masterId: 'any', date: null, time: null, dayBookings: [], err: '', busy: false, done: null }; }

/* ---------- форма записи (клиент на публичной странице и менеджер внутри) ---------- */
function formHtml() {
  var c = cfg(), f = S.form, h = '';
  if (f.done) {
    return '<div class="card ok"><div class="big">✅</div><h2>' + (W.mode === 'public' ? 'Вы записаны!' : 'Запись создана') + '</h2><p class="mut">' + esc(f.done) + '</p>' +
      (W.mode === 'public' ? '<p class="mut">Мы напишем вам для подтверждения.</p>' : '') + '<button class="btn sec wide" data-act="again">Новая запись</button></div>';
  }
  h += '<div class="card"><h2>1. Услуга</h2>' + S.services.map(function (s) {
    return '<div class="opt' + (f.serviceId === s.id ? ' on' : '') + '" data-act="svc" data-v="' + s.id + '"><div><b>' + esc(s.name) + '</b><div class="mut">' + svcMinutes(s) + ' мин</div></div><b>' + (s.price ? money(s.price) : '') + '</b></div>';
  }).join('') + '</div>';
  if (!f.serviceId) return h;
  if (S.masters.length) {
    h += '<div class="card"><h2>2. Мастер</h2><div class="chips"><button class="chip' + (f.masterId === 'any' ? ' on' : '') + '" data-act="master" data-v="any">Любой</button>' +
      S.masters.map(function (m) { return '<button class="chip' + (f.masterId === m.id ? ' on' : '') + '" data-act="master" data-v="' + m.id + '">' + esc(m.name) + '</button>'; }).join('') + '</div></div>';
  }
  var days = workDays();
  h += '<div class="card"><h2>' + (S.masters.length ? '3' : '2') + '. День и время</h2>';
  if (!days.length) h += '<p class="mut">Нет рабочих дней для записи.</p>';
  h += '<div class="chips">' + days.map(function (d) { return '<button class="chip' + (f.date === d ? ' on' : '') + '" data-act="day" data-v="' + d + '">' + WD[wd(d)] + '<small>' + dayLabel(d) + '</small></button>'; }).join('') + '</div>';
  if (f.date) {
    var dur = svcMinutes(svcById(f.serviceId)), isToday = f.date === today(), now = nowMin(), end = toMin(c.workTo);
    var slots = slotStarts().filter(function (m) { return m + dur <= end; });
    var html = slots.map(function (m) {
      var free = !(isToday && m < now + 30) && pickMaster(f.dayBookings, m, dur, f.masterId) !== null;
      var t = toTime(m);
      return '<button class="chip' + (f.time === t ? ' on' : '') + '" data-act="slot" data-v="' + t + '"' + (free ? '' : ' disabled') + '>' + t + '</button>';
    }).join('');
    h += '<div class="slots" style="margin-top:12px">' + (html || '<p class="mut">Нет времени</p>') + '</div>';
  }
  h += '</div>';
  if (f.time) {
    h += '<div class="card"><h2>' + (S.masters.length ? '4' : '3') + '. ' + (W.mode === 'public' ? 'Ваши контакты' : 'Клиент') + '</h2>' +
      '<label>Имя</label><input id="f-name" autocomplete="name" placeholder="Как к вам обращаться">' +
      '<label>Телефон (WhatsApp)</label><input id="f-phone" type="tel" autocomplete="tel" placeholder="+7 700 000 00 00">' +
      (f.err ? '<p class="err">' + esc(f.err) + '</p>' : '') +
      '<button class="btn wide" data-act="book"' + (f.busy ? ' disabled' : '') + '>' + (f.busy ? 'Записываем…' : 'Записаться на ' + dayLabel(f.date) + ', ' + f.time) + '</button></div>';
  } else if (f.err) h += '<p class="err">' + esc(f.err) + '</p>';
  return h;
}

async function book() {
  var f = S.form, c = cfg();
  var name = (document.getElementById('f-name') || {}).value || '', phone = (document.getElementById('f-phone') || {}).value || '';
  name = name.trim(); phone = phone.trim();
  if (phone.replace(/\D/g, '').length < 10) { f.err = 'Укажите телефон полностью'; render(); return; }
  f.busy = true; f.err = ''; render();
  try {
    var svc = svcById(f.serviceId), dur = svcMinutes(svc), start = toMin(f.time);
    var fresh = await bookingsOn(f.date);
    var m = pickMaster(fresh, start, dur, f.masterId);
    if (m === null) { f.dayBookings = fresh; f.time = null; f.err = 'Это время только что заняли — выберите другое'; f.busy = false; render(); return; }
    var mName = masterName(m);
    var note = dayLabel(f.date) + ', ' + f.time + ' — ' + svc.name + (mName ? ', мастер ' + mName : '') + (svc.price ? ', ' + money(svc.price) : '');
    var lead = await W.crm.lead({ phone: phone, name: name, title: 'Запись: ' + svc.name, note: note });
    await W.db.add('bookings', { date: f.date, time: f.time, duration: dur, masterId: m, masterName: mName, serviceId: svc.id, serviceName: svc.name, price: +svc.price || 0, clientName: name, phone: phone, status: 'new', contactId: (lead && lead.contactId) || '', source: W.mode });
    f.done = note;
  } catch (e) { f.err = e.message || 'Не получилось, попробуйте ещё раз'; }
  f.busy = false; render();
}

/* ---------- внутренний режим: записи и настройки ---------- */
function listHtml() {
  var days = [today()].concat(workDays().filter(function (d) { return d !== today(); }));
  var h = '<div class="chips" style="margin-top:12px">' + days.map(function (d) { return '<button class="chip' + (S.day === d ? ' on' : '') + '" data-act="lday" data-v="' + d + '">' + (d === today() ? 'Сегодня' : WD[wd(d)]) + '<small>' + dayLabel(d) + '</small></button>'; }).join('') + '</div>';
  var active = S.dayList.filter(function (b) { return b.status !== 'cancelled'; });
  var sum = active.reduce(function (a, b) { return a + (+b.price || 0); }, 0);
  h += '<div class="stat"><div><b>' + active.length + '</b>записей</div><div><b>' + money(sum) + '</b>сумма</div><div><b>' + S.dayList.filter(function (b) { return b.status === 'done'; }).length + '</b>пришли</div></div>';
  h += '<div class="card">';
  if (!S.dayList.length) h += '<p class="empty">На ' + dayLabel(S.day) + ' записей нет</p>';
  h += S.dayList.map(function (b) {
    var st = b.status === 'done' ? '<span class="badge done">пришёл</span>' : b.status === 'cancelled' ? '<span class="badge cancelled">отменена</span>' : '<span class="badge">новая</span>';
    return '<div class="item"><div class="time">' + esc(b.time) + '</div><div class="grow"><b>' + esc(b.clientName || 'Без имени') + '</b> ' + st +
      '<div class="mut">' + esc(b.serviceName) + (b.masterName ? ' · ' + esc(b.masterName) : '') + (b.price ? ' · ' + money(b.price) : '') + '</div><div class="mut">' + esc(b.phone) + '</div>' +
      '<div class="row" style="margin-top:6px">' +
      (b.contactId ? '<button class="btn sec sm" data-act="chat" data-v="' + esc(b.contactId) + '">Чат</button>' : '') +
      (b.status === 'new' ? '<button class="btn sec sm" data-act="status" data-v="' + b.id + '" data-s="done">Пришёл</button><button class="btn red sm" data-act="status" data-v="' + b.id + '" data-s="cancelled">Отменить</button>' : '') +
      (b.status !== 'new' ? '<button class="btn sec sm" data-act="status" data-v="' + b.id + '" data-s="new">Вернуть</button>' : '') +
      '</div></div></div>';
  }).join('');
  return h + '</div>';
}

function settingsHtml() {
  var c = Object.assign({}, cfg(), S.draft || {});
  var h = '<div class="card"><h2>Основное</h2>' +
    '<label>Название (видят клиенты)</label><input id="s-title" value="' + esc(c.title) + '">' +
    '<label>Адрес</label><input id="s-address" value="' + esc(c.address) + '" placeholder="г. Алматы, ул. Абая 1">' +
    '<div class="g3"><div><label>С</label><input id="s-from" type="time" value="' + esc(c.workFrom) + '"></div><div><label>До</label><input id="s-to" type="time" value="' + esc(c.workTo) + '"></div><div><label>Шаг, мин</label><input id="s-slot" type="number" min="10" step="5" value="' + c.slotMinutes + '"></div></div>' +
    '<label>Рабочие дни</label><div class="chips">' + [1, 2, 3, 4, 5, 6, 0].map(function (d) { return '<button class="chip' + (c.days.indexOf(d) >= 0 ? ' on' : '') + '" data-act="wday" data-v="' + d + '">' + WD[d] + '</button>'; }).join('') + '</div>' +
    '<label>На сколько дней вперёд можно записаться</label><input id="s-ahead" type="number" min="1" max="60" value="' + c.daysAhead + '">' +
    '<button class="btn wide" data-act="save-settings"' + (S.saving ? ' disabled' : '') + '>Сохранить</button>' + (S.msg ? '<p class="mut" style="text-align:center">' + esc(S.msg) + '</p>' : '') + '</div>';
  h += '<div class="card"><h2>Услуги</h2>' + (S.services.length ? '' : '<p class="mut">Добавьте хотя бы одну услугу — без неё клиенты не смогут записаться.</p>') +
    S.services.map(function (s) { return '<div class="line"><div><b>' + esc(s.name) + '</b><div class="mut">' + svcMinutes(s) + ' мин' + (s.price ? ' · ' + money(s.price) : '') + '</div></div><button class="btn red sm" data-act="del-svc" data-v="' + s.id + '">Удалить</button></div>'; }).join('') +
    '<div class="g3" style="margin-top:8px"><input id="n-svc" placeholder="Стрижка"><input id="n-price" type="number" min="0" placeholder="Цена ₸"><input id="n-min" type="number" min="5" step="5" placeholder="Мин"></div>' +
    '<button class="btn sec wide" data-act="add-svc">Добавить услугу</button></div>';
  h += '<div class="card"><h2>Мастера</h2><p class="mut">Необязательно. Если мастеров нет — запись идёт в общее расписание.</p>' +
    S.masters.map(function (m) { return '<div class="line"><b>' + esc(m.name) + '</b><button class="btn red sm" data-act="del-master" data-v="' + m.id + '">Удалить</button></div>'; }).join('') +
    '<div class="row" style="margin-top:8px"><input id="n-master" placeholder="Имя мастера" style="flex:1"><button class="btn sec" data-act="add-master">Добавить</button></div></div>';
  return h;
}

function render() {
  if (document.getElementById('s-title')) S.draft = Object.assign({}, S.draft || {}, collect()); /* несохранённые настройки переживают перерисовку */
  var c = cfg(), h = '';
  if (W.mode === 'public') {
    h = '<h1>' + esc(c.title) + '</h1>' + (c.address ? '<p class="mut">📍 ' + esc(c.address) + '</p>' : '');
    h += S.services.length ? formHtml() : '<div class="card"><p class="mut">Онлайн-запись скоро откроется.</p></div>';
  } else {
    h = '<h1>' + esc(c.title) + '</h1><p class="mut">' + (S.isPublic ? 'Записи клиентов. Страница для клиентов включена — ссылка над приложением.' : 'Записи клиентов. Чтобы клиенты записывались сами, включите «Страницу для клиентов» над приложением.') + '</p>' +
      '<div class="tabs">' + [['list', 'Записи'], ['new', 'Новая запись'], ['settings', 'Настройки']].map(function (t) { return '<button class="tab' + (S.tab === t[0] ? ' on' : '') + '" data-act="tab" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (S.tab === 'list') h += S.services.length ? listHtml() : '<div class="card"><h2>Начните с настроек</h2><p class="mut">Добавьте услуги, цены и часы работы во вкладке «Настройки» — после этого клиенты смогут записываться.</p><button class="btn wide" data-act="tab" data-v="settings">Открыть настройки</button></div>';
    if (S.tab === 'new') h += S.services.length ? formHtml() : '<div class="card"><p class="mut">Сначала добавьте услуги в «Настройки».</p></div>';
    if (S.tab === 'settings') h += settingsHtml();
  }
  $app.innerHTML = h;
}

async function openDay(d) { S.day = d; S.dayList = []; if (S.tab === 'list') render(); try { S.dayList = (await bookingsOn(d)).sort(function (a, b) { return toMin(a.time) - toMin(b.time); }); } catch (e) { S.msg = e.message; } if (S.tab === 'list') render(); }
function val(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }

$app.addEventListener('click', async function (e) {
  var el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  var act = el.getAttribute('data-act'), v = el.getAttribute('data-v'), f = S.form;
  try {
    if (act === 'svc') { f.serviceId = v; f.time = null; f.err = ''; render(); }
    else if (act === 'master') { f.masterId = v; f.time = null; render(); }
    else if (act === 'day') { f.date = v; f.time = null; f.err = ''; f.dayBookings = []; render(); f.dayBookings = await bookingsOn(v); render(); }
    else if (act === 'slot') { f.time = v; f.err = ''; render(); var n = document.getElementById('f-name'); if (n) n.focus(); }
    else if (act === 'book') { await book(); }
    else if (act === 'again') { S.form = newForm(); render(); }
    else if (act === 'tab') { S.tab = v; S.msg = ''; if (v === 'new') S.form = newForm(); if (v === 'list') openDay(S.day || today()); else render(); }
    else if (act === 'lday') { openDay(v); }
    else if (act === 'chat') { W.openChat(v); }
    else if (act === 'status') { el.disabled = true; await W.db.update(v, { status: el.getAttribute('data-s') }); openDay(S.day); }
    else if (act === 'wday') { var c = Object.assign({}, cfg(), S.draft || {}), d = +v, days = c.days.slice(); var i = days.indexOf(d); if (i >= 0) days.splice(i, 1); else days.push(d); S.draft = Object.assign({}, S.draft || {}, collect(), { days: days }); render(); }
    else if (act === 'save-settings') {
      S.saving = true; render();
      var data = Object.assign({}, cfg(), S.draft || {}, collect());
      if (S.settingsId) await W.db.update(S.settingsId, data); else S.settingsId = (await W.db.add('settings', data)).id;
      S.settings = data; S.saving = false; S.msg = 'Сохранено'; render(); S.draft = null;
    }
    else if (act === 'add-svc') {
      var name = val('n-svc'); if (!name) return;
      await W.db.add('services', { name: name, price: Math.max(0, Math.round(+val('n-price') || 0)), minutes: Math.max(5, Math.round(+val('n-min') || cfg().slotMinutes)) });
      await loadAll(); render();
    }
    else if (act === 'del-svc') { if (!window.confirm('Удалить услугу?')) return; await W.db.remove(v); await loadAll(); render(); }
    else if (act === 'add-master') { var mn = val('n-master'); if (!mn) return; await W.db.add('masters', { name: mn }); await loadAll(); render(); }
    else if (act === 'del-master') { if (!window.confirm('Удалить мастера?')) return; await W.db.remove(v); await loadAll(); render(); }
  } catch (err) { S.saving = false; if (f) f.err = err.message; S.msg = err.message; render(); }
});
function collect() {
  if (!document.getElementById('s-title')) return {};
  return { title: val('s-title') || DEF.title, address: val('s-address'), workFrom: val('s-from') || DEF.workFrom, workTo: val('s-to') || DEF.workTo, slotMinutes: Math.max(10, Math.round(+val('s-slot') || 60)), daysAhead: Math.min(60, Math.max(1, Math.round(+val('s-ahead') || 14))) };
}

(async function () {
  try { var ctx = await W.context(); S.isPublic = !!(ctx && ctx.app && ctx.app.isPublic); } catch (e) { S.isPublic = false; }
  try { await loadAll(); } catch (e) { $app.innerHTML = '<div class="card"><p class="err">' + esc(e.message) + '</p></div>'; return; }
  S.form = newForm();
  if (W.mode === 'public') render(); else openDay(today());
})();
</script>
</body>
</html>`

export const APP_TEMPLATES: AppTemplate[] = [
  {
    key: 'booking',
    icon: '💈',
    name: 'Онлайн-запись',
    description: 'Клиенты сами выбирают услугу, мастера и время по ссылке. Запись падает в CRM как сделка, менеджеру — уведомление.',
    prompt: 'Онлайн-запись для барбершопа: клиенты по ссылке выбирают услугу, мастера, день и свободное время, оставляют имя и телефон. Внутри — записи по дням, отметка «пришёл/отменил», настройки услуг, цен, мастеров и часов работы.',
    ready: {
      html: BOOKING_HTML,
      manifest: {
        publicRead: {
          settings: ['title', 'address', 'workFrom', 'workTo', 'slotMinutes', 'days', 'daysAhead'],
          services: ['name', 'price', 'minutes'],
          masters: ['name'],
          bookings: ['date', 'time', 'duration', 'masterId', 'status'],
        },
        publicWrite: ['bookings'],
        leads: true,
      },
    },
  },
  {
    key: 'catalog',
    icon: '🛍️',
    name: 'Каталог с заказом',
    description: 'Витрина товаров по ссылке: корзина и заказ, который сразу становится сделкой.',
    prompt: 'Каталог товаров с заказом. Товары берутся из общего каталога компании (wabio.catalog.list, «Настройки → Каталог»), своего списка товаров в приложении нет. Внутри вижу заказы со статусами «новый / собран / выдан» и подсказку, где добавить товары. По публичной ссылке клиент листает каталог по категориям, кладёт товары в корзину, оставляет имя, телефон и способ получения (самовывоз или доставка с адресом) — заказ уходит заявкой в CRM с позициями (items) и суммой.',
  },
  {
    key: 'calculator',
    icon: '🧮',
    name: 'Калькулятор стоимости',
    description: 'Клиент сам считает цену (мебель, ремонт, печать) и оставляет заявку с расчётом.',
    prompt: 'Калькулятор стоимости для клиентов. Внутри настраиваю параметры и цены (например: материал, размер в м², дополнительные опции с ценой). По публичной ссылке клиент выбирает параметры, сразу видит итоговую цену и оставляет заявку с телефоном — в CRM приходит сделка с расчётом. Внутри список всех расчётов.',
  },
  {
    key: 'stock',
    icon: '📦',
    name: 'Учёт склада',
    description: 'Товары, остатки, приход и расход, список того, что пора дозаказать.',
    prompt: 'Учёт склада для сотрудников: список товаров (название, артикул, единица, минимальный остаток), операции прихода и расхода с комментарием, текущие остатки, поиск, отдельный список «пора дозаказать», история операций по товару. Публичной страницы не нужно.',
  },
  {
    key: 'loyalty',
    icon: '🎁',
    name: 'Бонусы клиентов',
    description: 'Начисляйте и списывайте бонусы по номеру телефона, клиент видит свой баланс по ссылке.',
    prompt: 'Бонусная программа: внутри ищу клиента по телефону, начисляю процент от покупки бонусами и списываю бонусы, вижу историю и топ клиентов. Настройки: процент начисления. По публичной ссылке клиент вводит свой телефон и видит только свой баланс (без чужих данных).',
  },
  {
    key: 'survey',
    icon: '📝',
    name: 'Отзывы и опрос',
    description: 'Короткая анкета после покупки: оценка, отзыв, что улучшить. Сводка внутри.',
    prompt: 'Опрос клиентов после покупки: по публичной ссылке оценка от 1 до 10, что понравилось, что улучшить, имя и телефон по желанию. Внутри: средняя оценка, NPS, все ответы с фильтром по оценке, низкие оценки выделены.',
  },
  {
    key: 'shifts',
    icon: '🗓️',
    name: 'Смены сотрудников',
    description: 'График смен на неделю, кто когда работает, часы и выплаты.',
    prompt: 'График смен сотрудников: список сотрудников со ставкой за час, расписание смен на неделю (сотрудник, день, время с и до), подсчёт часов и выплаты за неделю и месяц. Только для внутреннего использования.',
  },
  {
    key: 'cash',
    icon: '💸',
    name: 'Касса и расходы',
    description: 'Доходы и расходы по категориям, итоги за день и месяц.',
    prompt: 'Простая касса: записываю доходы и расходы (сумма, категория, способ оплаты: наличные/Kaspi/карта, комментарий), итоги за сегодня, неделю и месяц, разбивка по категориям, остаток в кассе. Только для внутреннего использования.',
  },
]
