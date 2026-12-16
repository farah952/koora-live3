/* ==========================================================
   كورة لايف - جدول المباريات
   لا تعدّلي البيانات هنا: عدّلي data/matches.json ثم شغّلي: node build.js
   كل شيء آخر (التواريخ، التوقيت، الحالة، العدّاد، الشريط) يُحسب تلقائياً.
   ========================================================== */

// البيانات تأتي من data/matches.json (يضمّنها build.js داخل الصفحة)
// kickoff بصيغة UTC (تنتهي بـ Z). مثال: 18:00 بتوقيت القاهرة شتاءً = 16:00Z
const DATA = JSON.parse(document.getElementById('matches-data').textContent);
const MATCHES = DATA.matches;

const MATCH_DURATION_MIN = 115; // بعد هذه المدة تُعتبر المباراة منتهية إن لم تُدخل نتيجة

/* ---------- أدوات ---------- */
const LOCALE = 'ar-u-nu-latn'; // عربي بأرقام لاتينية
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text; // textContent = آمن من حقن HTML
  return e;
}

function dayKey(date) { // YYYY-MM-DD بالتوقيت المحلي للزائر
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function dayDate(offset) {
  const d = new Date();
  d.setHours(12, 0, 0, 0); // منتصف النهار لتفادي مشاكل تغيير التوقيت الصيفي
  d.setDate(d.getDate() + offset);
  return d;
}

const DAY_OFFSET = { yesterday: -1, today: 0, tomorrow: 1 };
const fmtLongDate = d => d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const fmtTime = d => d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false });

function getStatus(m, now = new Date()) {
  const start = new Date(m.kickoff);
  const end = new Date(start.getTime() + MATCH_DURATION_MIN * 60000);
  if (m.score) return 'finished';
  if (now < start) return 'upcoming';
  if (now < end) return 'live';
  return 'finished';
}

function countdown(m, now = new Date()) {
  const diff = Math.round((new Date(m.kickoff) - now) / 60000);
  if (diff <= 0) return '';
  const h = Math.floor(diff / 60), min = diff % 60;
  if (h === 0) return `بعد ${min} د`;
  return min ? `بعد ${h} س ${min} د` : `بعد ${h} س`;
}

/* ---------- الحالة ---------- */
let currentDay = 'today';

/* ---------- الرسم ---------- */
function buildMatchCard(m, now) {
  const status = getStatus(m, now);
  const start = new Date(m.kickoff);

  const card = el('div', 'match-card');

  // شريط الحالة
  const bar = el('div', 'match-status-bar');
  const statusText = { upcoming: fmtTime(start), live: 'مباشر', finished: 'انتهت' }[status];
  bar.append(el('span', `match-status ${status}`, statusText));
  if (status === 'live') bar.append(el('span', 'match-time', 'جارية الآن'));
  card.append(bar);

  // الجسم
  const body = el('div', 'match-body');
  const team = t => {
    const wrap = el('div', 'team');
    wrap.append(el('div', 'team-logo', t.logo), el('span', 'team-name', t.name));
    return wrap;
  };
  const center = el('div', 'match-center');
  if (m.score) {
    const sb = el('div', 'score-badge');
    sb.append(el('span', '', m.score[0]), el('span', '', '-'), el('span', '', m.score[1]));
    center.append(sb);
  } else {
    center.append(el('div', 'vs-badge', 'ضد'));
  }
  if (m.watchUrl) {
    const a = el('a', 'watch-btn', status === 'finished' ? 'الملخص' : 'شاهد البث');
    a.href = m.watchUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
    center.append(a);
  }
  body.append(team(m.home), center, team(m.away));
  card.append(body);

  // الفوتر
  const foot = el('div', 'match-footer');
  const extra = status === 'upcoming' ? countdown(m, now) : '';
  foot.append(el('span', '', [m.channel, extra].filter(Boolean).join(' - ')));
  card.append(foot);
  return card;
}

function render() {
  const now = new Date();
  const key = dayKey(dayDate(DAY_OFFSET[currentDay]));
  const dayMatches = MATCHES
    .filter(m => dayKey(new Date(m.kickoff)) === key)
    .sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff));

  // العنوان الفرعي والتبويبات
  const heroDate = $('#heroDate');
  if (heroDate) {
    heroDate.textContent = `${fmtLongDate(dayDate(DAY_OFFSET[currentDay]))} - ${dayMatches.length ? dayMatches.length + ' مباراة' : 'لا توجد مباريات مسجلة'}`;
  }
  $$('.date-tab').forEach(tab => {
    $('.tab-date', tab).textContent = fmtLongDate(dayDate(DAY_OFFSET[tab.dataset.day]));
    tab.classList.toggle('active', tab.dataset.day === currentDay);
    tab.setAttribute('aria-pressed', tab.dataset.day === currentDay);
  });

  // القائمة (بدون تقسيم حسب الدوري)
  const container = $('#matchesContainer');
  container.replaceChildren();
  if (!dayMatches.length) {
    container.append(el('div', 'empty-state', 'لا توجد مباريات مسجلة في هذا اليوم. جرّبي تبويباً آخر.'));
  } else {
    const wrap = el('div', 'league-matches');
    dayMatches.forEach(m => wrap.append(buildMatchCard(m, now)));
    container.append(wrap);
  }

  renderTicker(now);
  renderLiveIndicator(now);
}

function renderTicker(now) {
  const bar = $('#tickerBar'), track = $('#tickerTrack');
  const key = dayKey(new Date());
  const items = MATCHES
    .filter(m => dayKey(new Date(m.kickoff)) === key && getStatus(m, now) !== 'finished')
    .sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff));
  track.replaceChildren();
  if (!items.length) { bar.hidden = true; return; }
  bar.hidden = false;
  items.forEach(m => track.append(el('span', 'ticker-item', `${m.home.name} × ${m.away.name} - ${fmtTime(new Date(m.kickoff))}`)));
}

function renderLiveIndicator(now) {
  const n = MATCHES.filter(m => getStatus(m, now) === 'live').length;
  const box = $('#liveIndicator');
  box.classList.toggle('on', n > 0);
  $('span:last-child', box).textContent = n > 0 ? `${n} مباراة جارية الآن` : 'لا مباريات جارية الآن';
}

/* ---------- الأحداث ---------- */
document.addEventListener('DOMContentLoaded', () => {
  $$('.date-tab').forEach(tab => tab.addEventListener('click', () => {
    currentDay = tab.dataset.day; render();
  }));

  // روابط القائمة (اليوم / الأمس) تغيّر التبويب
  $$('[data-nav-day]').forEach(link => link.addEventListener('click', e => {
    e.preventDefault();
    currentDay = link.dataset.navDay; render();
    $('#matches').scrollIntoView({ behavior: 'smooth' });
  }));

  render();
  setInterval(render, 30000); // تحديث الحالة والعدّاد كل 30 ثانية
});
