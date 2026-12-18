/* Residents' page: the link carries the apartment's secret key after #k=, which never reaches the web server.
   It reads one Firestore document, views/<key>, published from the syndic's phone app. */
'use strict';
const PROJECT = 'imm09-350e1';
const API_KEY = 'AIzaSyDqwepRQ0QbB5zL2X1WVTGaR-U854JRA68';

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'];
const NF = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const fmt = n => NF.format(Math.round(n * 100) / 100);
const $ = id => document.getElementById(id);

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'text') e.textContent = attrs[k];
    else e.setAttribute(k, attrs[k]);
  }
  e.append(...kids.flat().filter(x => x != null));
  return e;
}
const money = n => h('span', { class: n < 0 ? 'neg' : '', text: (n < 0 ? '-' : '') + fmt(Math.abs(n)) + ' درهم' });
const row = (cells, head) => h('tr', {}, cells.map(c => h(head ? 'th' : 'td', typeof c === 'number' ? { class: 'num', text: fmt(c) } : {}, typeof c === 'number' ? null : c)));
const table = (id, headers, rows) => $(id).replaceChildren(h('thead', {}, row(headers, true)), h('tbody', {}, rows));
const fig = (list, label, value, cls) => list.push(h('dt', { class: cls || '', text: label }), h('dd', { class: cls || '' }, value));

function fail(text) {
  $('sub').textContent = '';
  $('error').textContent = text;
  $('error').hidden = false;
}

function render(v) {
  const b = v.building, o = v.own, at = new Date(v.at);
  $('sub').textContent = 'الشقة ' + v.apt;
  document.title = 'العمارة 09 · الشقة ' + v.apt;

  const st = $('status');
  st.textContent = o.status;
  st.className = 'status ' + (o.status.startsWith('متأخر') ? (o.fee > 100 ? 's-crit' : 's-warn') : o.status.startsWith('مسبق') ? 's-adv' : 's-ok');

  const owed = [];
  fig(owed, 'السانديك', o.fee ? money(-o.fee) : h('span', { text: 'خالص' }));
  if (o.fee && o.feeMonths) owed.push(h('dd', { class: 'note', text: o.feeMonths }));
  if (o.net !== null) {
    fig(owed, 'الأنترنت', o.net ? money(-o.net) : h('span', { text: 'خالص' }));
    if (o.net && o.netMonths) owed.push(h('dd', { class: 'note', text: o.netMonths }));
  }
  if (o.door) fig(owed, 'الباقي من مساهمة الباب', money(-o.door));
  const total = o.fee + (o.net || 0) + o.door;
  if (total) fig(owed, 'المجموع', money(-total), 'total');
  $('owed').replaceChildren(...owed);

  const nowM = at.getFullYear() === b.year ? at.getMonth() + 1 : 12;
  const mark = (paid, m) => paid === null ? '' : paid ? h('span', { class: 'paid', text: '✓', title: 'خالص' }) : m <= nowM ? h('span', { class: 'miss', text: '✗', title: 'ما خالصش' }) : '·';
  const gridRows = [h('tr', {}, h('th', { text: 'السانديك' }), o.grid.map((g, i) => h('td', {}, mark(g.fee, i + 1))))];
  if (o.net !== null) gridRows.push(h('tr', {}, h('th', { text: 'الأنترنت' }), o.grid.map((g, i) => h('td', {}, mark(g.net, i + 1)))));
  table('grid', [String(b.year), ...MONTHS.map(m => m.slice(0, 3))], gridRows);

  const cash = [];
  fig(cash, 'الصندوق حاليا', money(b.cash));
  fig(cash, 'مجموع المتأخرات ديال الشقق', money(-b.arrears));
  $('cash').replaceChildren(...cash);
  table('months', ['الشهر', 'المداخيل', 'المصاريف', 'الباقي'],
    b.months.map((m, i) => m && row([MONTHS[i] + ' ' + b.year, m.inc, m.exp, m.inc - m.exp])).filter(Boolean));

  table('expenses', ['الشهر', 'المصروف', 'المبلغ'],
    b.expenses.length ? b.expenses.map(e => row([MONTHS[e.m - 1], e.label || e.cat, e.amount])) : [h('tr', {}, h('td', { colspan: 3, class: 'muted', text: 'ما كاين حتى مصروف هاد العام.' }))]);
  table('years', ['السنة', 'المداخيل', 'المصاريف', 'الصندوق آخر السنة'], b.years.map(y => row([String(y.y), y.inc, y.exp, y.closing])));

  $('updated').textContent = 'آخر تحديث: ' + at.toLocaleDateString('fr-FR') + ' ' + at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  $('content').hidden = false;
}

async function load() {
  const key = new URLSearchParams(location.hash.slice(1)).get('k') || '';
  if (!/^[A-Za-z0-9_-]{22}$/.test(key)) return fail('هذا الرابط ناقص. حلو الرابط اللي وصلكم من السانديك في واتساب.');
  try {
    const r = await fetch('https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/views/' + key + '?key=' + API_KEY,
      { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.status === 404 || r.status === 403) return fail('هذا الرابط ما بقاش خدام. طلبو من السانديك رابط جديد.');
    if (!r.ok) throw new Error(r.status);
    render(JSON.parse((await r.json()).fields.data.stringValue));
  } catch (e) {
    fail('ما قدرناش نجيبو المعلومات. شوفو الأنترنت وعاودو.');
  }
}
if (PROJECT) load(); else fail('الموقع مازال ما تربطش.');
addEventListener('hashchange', () => location.reload()); // another apartment's link pasted into an open page
