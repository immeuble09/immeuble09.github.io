/* Residents' page: the link carries the apartment's secret key after #, which never reaches the web server.
   It reads one Firestore document, views/<key>, published from the syndic's phone app (residentView, v2). */
'use strict';
const PROJECT = 'imm09-350e1';
const API_KEY = 'AIzaSyDqwepRQ0QbB5zL2X1WVTGaR-U854JRA68';

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'];
const NF = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const fmt = n => NF.format(Math.round(n * 100) / 100);
const dh = n => fmt(n) + ' درهم';
const pct = n => n == null ? '—' : '\u2066' + fmt(n) + '%\u2069'; // isolated, so the sign stays after the number in Arabic text
const $ = id => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';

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
function s(tag, attrs, ...kids) {
  const e = document.createElementNS(SVG, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  e.append(...kids);
  return e;
}
const txt = (x, y, cls, text, anchor) => s('text', { x, y, class: cls, 'text-anchor': anchor || 'middle' }, document.createTextNode(text));
const row = (cells, head) => h('tr', {}, cells.map(c => h(head ? 'th' : 'td', typeof c === 'number' ? { class: 'num', text: fmt(c) } : {}, typeof c === 'number' ? null : c)));
const table = (id, headers, rows) => $(id).replaceChildren(h('thead', {}, row(headers, true)), h('tbody', {}, rows));
const meter = ratio => { const i = h('i'); i.style.width = Math.max(0, Math.min(100, ratio * 100)) + '%'; return h('span', { class: 'meter' }, i); };
const tile = (label, value, note, cls, extra) => h('div', { class: 'tile ' + (cls || '') },
  h('span', { class: 'label', text: label }), h('strong', { text: value }), extra, note ? h('span', { class: 'note', text: note }) : null);
const months = n => n === 1 ? 'شهر' : n === 2 ? 'شهرين' : n + (n <= 10 ? ' شهور' : ' شهر');

function fail(text) {
  $('sub').textContent = '';
  $('error').textContent = text;
  $('error').hidden = false;
}

/* charts: bars grow from the baseline with a rounded top; RTL, so the first month or year sits on the right */
const bar = (x, y, w, hgt) => {
  const r = Math.min(3, w / 2, hgt);
  return 'M' + x + ',' + (y + hgt) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + hgt) + 'Z';
};
/* round tick step (1, 2, 2.5 or 5 × 10^k) so the axis reads 0, 2500, 5000… */
function ticks(max) {
  const raw = Math.max(max, 1) / 3, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  return { step, top: Math.ceil(Math.max(max, 1) / step) * step };
}
function frame(W, H, top, bottom, max, label) {
  const el = s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'viz', role: 'group', 'aria-label': label }), t = ticks(max);
  for (let v = 0; v <= t.top + 1e-9; v += t.step) {
    const y = bottom - (bottom - top) * v / t.top;
    el.append(s('line', { x1: 0, x2: W - 48, y1: y, y2: y, class: v ? 'grid' : 'base' }), txt(W, y + 4, 'ax', fmt(v), 'end'));
  }
  return { el, y: v => bottom - (bottom - top) * Math.max(0, v) / t.top };
}
/* one hit area per column, wider than its bars: hover, focus or tap writes its values in the line under the chart */
function column(el, x, w, top, bottom, tip, text) {
  const g = s('g', { class: 'col', tabindex: 0, 'aria-label': text });
  g.append(s('rect', { x, y: top, width: w, height: bottom - top, class: 'hit' }));
  const show = () => { el.querySelectorAll('.col.on').forEach(c => c.classList.remove('on')); g.classList.add('on'); $(tip).textContent = text; };
  g.addEventListener('mouseenter', show);
  g.addEventListener('focus', show);
  g.addEventListener('click', show);
  el.append(g);
  return g;
}

function monthsChart(b) {
  const W = 640, H = 230, top = 12, bottom = 196, plot = W - 56, step = plot / 12, bw = Math.min(16, step / 2 - 3);
  const c = frame(W, H, top, bottom, Math.max(1, ...b.months.filter(Boolean).flatMap(m => [m.inc, m.exp])), 'المداخيل والمصاريف كل شهر');
  b.months.forEach((m, i) => {
    const x = plot - (i + 1) * step, cx = x + step / 2;
    c.el.append(txt(cx, H - 12, 'ax', MONTHS[i].slice(0, 3)));
    if (!m) return;
    const g = column(c.el, x, step, top, bottom, 'monthsTip', MONTHS[i] + ' ' + b.year + ': دخل ' + dh(m.inc) + ' · خرج ' + dh(m.exp) + ' · الباقي ' + dh(m.inc - m.exp));
    if (m.inc > 0) g.append(s('path', { d: bar(cx + 1, c.y(m.inc), bw, bottom - c.y(m.inc)), class: 'inc' }));
    if (m.exp > 0) g.append(s('path', { d: bar(cx - 1 - bw, c.y(m.exp), bw, bottom - c.y(m.exp)), class: 'exp' }));
  });
  $('monthsChart').replaceChildren(c.el);
  $('monthsTip').textContent = 'كليكيو على شي شهر باش تشوفو الأرقام ديالو.';
}

function yearsChart(b) {
  const list = b.years, W = 640, H = 230, top = 24, bottom = 196, plot = W - 56, step = plot / list.length, bw = Math.min(34, step - 10);
  const c = frame(W, H, top, bottom, Math.max(1, ...list.map(r => r.closing)), 'الصندوق في آخر كل سنة');
  list.forEach((r, i) => {
    const x = plot - (i + 1) * step, cx = x + step / 2, last = i === list.length - 1;
    const g = column(c.el, x, step, top, bottom, 'yearsTip',
      r.y + (last ? ' (لحد اليوم)' : '') + ': الصندوق ' + dh(r.closing) + ' · دخل ' + dh(r.inc) + ' · خرج ' + dh(r.exp) + (r.rate != null ? ' · التحصيل ' + pct(r.rate) : ''));
    g.append(s('path', { d: bar(cx - bw / 2, c.y(r.closing), bw, bottom - c.y(r.closing)), class: last ? 'now' : 'cash' }));
    c.el.append(txt(cx, H - 12, 'ax', String(r.y)));
    if (last || r.closing < 0) c.el.append(txt(cx, c.y(r.closing) - 7, r.closing < 0 ? 'val neg' : 'val', fmt(r.closing)));
  });
  $('yearsChart').replaceChildren(c.el);
  $('yearsTip').textContent = 'كليكيو على شي سنة باش تشوفو التفاصيل ديالها.';
}

function cats(b) {
  const total = b.byCat.reduce((t, c) => t + c.amount, 0);
  $('catTitle').textContent = 'فين مشاو المصاريف في ' + b.year;
  if (!total) return $('cats').replaceChildren(h('p', { class: 'muted', text: 'ما كاين حتى مصروف هاد العام.' }));
  $('cats').replaceChildren(h('p', { class: 'muted', text: 'المجموع: ' + dh(total) }), ...b.byCat.map(c => {
    const fill = h('i');
    fill.style.width = (c.amount / b.byCat[0].amount * 100) + '%';
    return h('div', { class: 'hbar' },
      h('span', { class: 'name', text: c.label }),
      h('span', { class: 'track' }, fill),
      h('span', { class: 'amt', text: dh(c.amount) + ' · ' + pct(Math.round(c.amount / total * 100)) }));
  }));
}

/* every year of the apartment, newest first; a month after this one is never owed */
const MARK = { p: '✓', m: '×', c: '×', n: '·' };
const LABEL = { p: 'خالص', m: 'باقي ما خالصش', c: 'ما خالصش، ولكن ما داخلش في المبلغ اللي باقي عليكم', n: 'ما مستحقش' };
function history(o, b) {
  const due = (c, yy, m) => c === 'p' || c === 'c' || (c === 'm' && !(yy === b.year && m > b.month));
  const cell = (c, yy, m, net) => {
    if (c === null) return h('td', { class: 'x' });
    const k = c === 'p' || c === 'c' ? c : due(c, yy, m) ? 'm' : 'n';
    return h('td', { class: k, title: MONTHS[m - 1] + ' ' + yy + (net ? ' · الأنترنت' : '') + ': ' + LABEL[k] }, MARK[k]);
  };
  const count = (list, yy) => {
    const p = list.filter(c => c === 'p').length, d = list.filter((c, i) => c !== null && due(c, yy, i + 1)).length;
    return h('td', { class: 'cnt' + (p < d ? ' late' : ''), text: d ? p + '/' + d : '—' });
  };
  const hasNet = o.years.some(r => r.net && r.net.some(c => c));
  const rows = [];
  for (const r of [...o.years].reverse()) {
    rows.push(h('tr', { class: 'yr' }, h('th', { scope: 'row', text: String(r.y) }), hasNet ? h('td', { class: 'kind', text: 'سانديك' }) : null,
      r.fee.map((c, i) => cell(c, r.y, i + 1)), count(r.fee, r.y)));
    if (hasNet && r.net && r.net.some(c => c)) rows.push(h('tr', { class: 'net' }, h('th', {}), h('td', { class: 'kind', text: 'أنترنت' }),
      r.net.map((c, i) => cell(c, r.y, i + 1, true)), count(r.net, r.y)));
  }
  table('history', ['السنة', ...(hasNet ? [''] : []), ...MONTHS.map(m => m.slice(0, 3)), 'خالص'], rows);
}

function render(v) {
  const b = v.building, o = v.own, at = new Date(v.at);
  if (!o.years) return fail('المعلومات كتتحدث دابا. عاودو حلو الرابط من بعد شوية.');
  $('sub').textContent = 'الشقة ' + v.apt;
  document.title = 'العمارة 09 · الشقة ' + v.apt;

  /* the apartment */
  const late = o.status.startsWith('متأخر'), total = o.fee + (o.net || 0) + o.door;
  const st = $('status');
  st.textContent = o.status;
  st.className = 'pill ' + (late ? (o.fee > 100 ? 's-crit' : 's-warn') : o.status.startsWith('مسبق') ? 's-adv' : 's-ok');
  $('totalLabel').textContent = total ? 'المبلغ اللي باقي عليكم' : 'الحساب ديالكم';
  $('total').textContent = total ? dh(total) : 'خالص ✓';
  $('total').className = total ? 'neg' : 'ok';
  const owed = [];
  const line = (label, amount, note) => owed.push(h('dt', { text: label }),
    h('dd', {}, h('span', { class: amount ? 'neg' : 'ok', text: amount ? dh(amount) : 'خالص ✓' }), note ? h('small', { text: note }) : null));
  line('السانديك · 50 درهم في الشهر', o.fee, o.fee ? o.feeMonths : '');
  if (o.net !== null) line('الأنترنت · 30 درهم في الشهر', o.net, o.net ? o.netMonths : '');
  if (o.door) line('الباقي من مساهمة الباب', o.door);
  $('owed').replaceChildren(...owed);

  /* this month at a glance; a summary from an earlier month says so */
  const now = new Date(), nowY = now.getFullYear(), nowM = now.getMonth() + 1, stale = nowY * 12 + nowM > b.year * 12 + b.month;
  const here = o.years.find(r => r.y === nowY), c = here ? here.fee[nowM - 1] : null;
  $('thisMonth').replaceChildren(MONTHS[nowM - 1] + ' ' + nowY + ':',
    c === 'p' ? h('b', { class: 'ok', text: '✓ خالص' }) : c === 'n' && !stale ? h('b', { class: 'ok', text: '· ما كيتحسبش' }) : h('b', { class: 'no', text: '× ما زال ما خالصش' }),
    stale && c !== 'p' ? h('small', { text: 'آخر معلومات وصلات من السانديك ديال ' + MONTHS[b.month - 1] + ' ' + b.year + '. إلا خلصتو هاد الشهر غادي يبان ملي يسجلو.' }) : null);

  const cells = o.years.flatMap(r => r.fee.map((c, i) => [c, r.y, i + 1])).filter(([c, yy, m]) => c === 'p' || c === 'c' || (c === 'm' && !(yy === b.year && m > b.month)));
  const paid = cells.filter(x => x[0] === 'p').length;
  const cur = o.years.find(r => r.y === b.year);
  const curDue = cur ? cur.fee.filter((c, i) => c === 'p' || (c === 'm' && i + 1 <= b.month)).length : 0;
  const curPaid = cur ? cur.fee.filter(c => c === 'p').length : 0;
  const curRate = curDue ? Math.min(100, Math.round(curPaid / curDue * 1000) / 10) : null;
  $('ownKpis').replaceChildren(
    tile('الالتزام ديالكم في ' + b.year, pct(curRate), 'معدل العمارة: ' + pct(b.rate), '', curRate != null ? meter(curRate / 100) : null),
    tile('الشهور المخلصة', fmt(paid) + ' من ' + fmt(cells.length), 'من ' + (o.years[0] ? o.years[0].y : b.year) + ' حتى اليوم'),
    tile('اللي خلصتو للعمارة', dh(paid * 50), 'السانديك فقط، كل السنوات'));

  history(o, b);

  /* the building: totals only */
  const reserve = b.avgExp ? b.cash / b.avgExp : null;
  $('kpis').replaceChildren(
    tile('الصندوق حاليا', dh(b.cash), b.cash >= 0 ? 'الفلوس اللي عند العمارة اليوم' : 'الصندوق ناقص', 'lead'),
    tile('خلصو ' + MONTHS[b.month - 1], b.monthPaid + ' من ' + b.apts + ' شقة', pct(Math.round(b.monthPaid / b.apts * 1000) / 10), '', meter(b.monthPaid / b.apts)),
    tile('نسبة التحصيل في ' + b.year, pct(b.rate), 'الشهور المخلصة من الشهور المستحقة', '', b.rate != null ? meter(b.rate / 100) : null),
    tile('مجموع المتأخرات', dh(b.arrears), b.late + ' شقة من ' + b.apts + ' عندها متأخرات'),
    tile('المصاريف في الشهر', dh(b.avgExp), 'المعدل ديال آخر 12 شهر'),
    tile('الصندوق كيكفي', reserve == null ? '—' : reserve >= 1 ? months(Math.floor(reserve)) : 'أقل من شهر', 'ديال المصاريف، بلا حتى مدخول'));

  $('monthsTitle').textContent = 'المداخيل والمصاريف في ' + b.year;
  monthsChart(b);
  table('months', ['الشهر', 'المداخيل', 'المصاريف', 'الباقي'],
    b.months.map((m, i) => m && row([MONTHS[i], m.inc, m.exp, m.inc - m.exp])).filter(Boolean));

  cats(b);
  table('expenses', ['الشهر', 'المصروف', 'المبلغ'],
    b.expenses.length ? b.expenses.map(e => row([MONTHS[e.m - 1], e.label || e.cat, e.amount])) : [h('tr', {}, h('td', { colspan: 3, class: 'muted', text: 'ما كاين حتى مصروف هاد العام.' }))]);

  yearsChart(b);
  table('years', ['السنة', 'المداخيل', 'المصاريف', 'الصندوق آخر السنة', 'التحصيل'],
    [...b.years].reverse().map(r => row([String(r.y), r.inc, r.exp, r.closing, pct(r.rate)])));

  $('updated').textContent = 'آخر تحديث من السانديك: ' + at.toLocaleDateString('fr-FR') + ' ' + at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  $('content').hidden = false;
}

async function load() {
  const key = location.hash.slice(1).replace(/^k=/, ''); // #<key>; #k=<key> was the first form
  if (!/^([A-Za-z0-9_-]{12}|[A-Za-z0-9_-]{22})$/.test(key)) return fail('هذا الرابط ناقص. حلو الرابط اللي وصلكم من السانديك في واتساب.');
  let v;
  try {
    const r = await fetch('https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/views/' + key + '?key=' + API_KEY,
      { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.status === 404 || r.status === 403) return fail('هذا الرابط ما بقاش خدام. طلبو من السانديك رابط جديد.');
    if (!r.ok) throw new Error(r.status);
    v = JSON.parse((await r.json()).fields.data.stringValue);
  } catch (e) {
    return fail('ما قدرناش نجيبو المعلومات. شوفو الأنترنت وعاودو.');
  }
  render(v);
}
if (PROJECT) load(); else fail('الموقع مازال ما تربطش.');
addEventListener('hashchange', () => location.reload()); // another apartment's link pasted into an open page
