#!/usr/bin/env node
/* ==========================================================
   build.js - يولّد مباريات اليوم كـ HTML ثابت داخل index.html
   حتى يقرأها جوجل مباشرة بدون انتظار JavaScript.

   الاستخدام:   node build.js
   تغيير المنطقة الزمنية للنسخة الثابتة:
                SITE_TZ=Africa/Casablanca node build.js
   (لا يحتاج أي مكتبات، فقط Node.js 14 أو أحدث)
   ========================================================== */
const fs = require('fs');

const SITE_TZ = process.env.SITE_TZ || 'Africa/Cairo'; // توقيت النسخة الثابتة فقط. الزائر يرى توقيته عبر JS
const LOCALE = 'ar-u-nu-latn';
const MATCH_DURATION_MIN = 115;

const data = JSON.parse(fs.readFileSync('data/matches.json', 'utf8'));
const now = new Date();

/* ---------- أدوات ---------- */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dayKey = d => new Intl.DateTimeFormat('en-CA', { timeZone: SITE_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const fmtTime = d => d.toLocaleTimeString(LOCALE, { timeZone: SITE_TZ, hour: '2-digit', minute: '2-digit', hour12: false });

const todayKey = dayKey(now);
const noon = new Date(todayKey + 'T12:00:00Z');
const dayAt = off => new Date(noon.getTime() + off * 864e5);
const fmtLongDate = d => d.toLocaleDateString(LOCALE, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

function status(m) {
  const start = new Date(m.kickoff);
  if (m.score) return 'finished';
  if (now < start) return 'upcoming';
  return now < new Date(start.getTime() + MATCH_DURATION_MIN * 60000) ? 'live' : 'finished';
}

/* ---------- مباريات اليوم ---------- */
const today = data.matches
  .filter(m => dayKey(new Date(m.kickoff)) === todayKey)
  .sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff));

/* ---------- HTML (نفس بنية main.js تماماً) ---------- */
function card(m) {
  const st = status(m);
  const label = { upcoming: fmtTime(new Date(m.kickoff)), live: 'مباشر', finished: 'انتهت' }[st];
  const team = t => `<div class="team"><div class="team-logo">${esc(t.logo)}</div><span class="team-name">${esc(t.name)}</span></div>`;
  const center = m.score
    ? `<div class="score-badge"><span>${m.score[0]}</span><span>-</span><span>${m.score[1]}</span></div>`
    : '<div class="vs-badge">ضد</div>';
  const watch = m.watchUrl
    ? `<a class="watch-btn" href="${esc(m.watchUrl)}" target="_blank" rel="noopener noreferrer">${st === 'finished' ? 'الملخص' : 'شاهد البث'}</a>`
    : '';
  return `<div class="match-card"><div class="match-status-bar"><span class="match-status ${st}">${label}</span>${st === 'live' ? '<span class="match-time">جارية الآن</span>' : ''}</div>` +
    `<div class="match-body">${team(m.home)}<div class="match-center">${center}${watch}</div>${team(m.away)}</div>` +
    `<div class="match-footer"><span>${esc(m.channel || '')}</span></div></div>`;
}

const matchesHtml = today.length
  ? `<div class="league-matches">${today.map(card).join('')}</div>`
  : '<div class="empty-state">لا توجد مباريات مسجلة في هذا اليوم. جرّبي تبويباً آخر.</div>';

const tabsHtml = [['yesterday', 'أمس', -1], ['today', 'اليوم', 0], ['tomorrow', 'غداً', 1]]
  .map(([k, label, off]) => `<button type="button" class="date-tab${k === 'today' ? ' active' : ''}" data-day="${k}"><span class="tab-label">${label}</span><span class="tab-date">${fmtLongDate(dayAt(off))}</span></button>`)
  .join('\n');

const heroText = `${fmtLongDate(noon)} - ${today.length ? today.length + ' مباراة' : 'لا توجد مباريات مسجلة'}`;

// JSON داخل <script>: نمنع إغلاق الوسم بالخطأ
const safeJson = obj => JSON.stringify(obj).replace(/</g, '\\u003c');

const eventsLd = today.length
  ? '<script type="application/ld+json">' + safeJson(today.map(m => ({
      '@context': 'https://schema.org',
      '@type': 'SportsEvent',
      name: `${m.home.name} ضد ${m.away.name}`,
      sport: 'Soccer',
      startDate: m.kickoff,
      inLanguage: 'ar',
      homeTeam: { '@type': 'SportsTeam', name: m.home.name },
      awayTeam: { '@type': 'SportsTeam', name: m.away.name },
    }))) + '</script>'
  : '';

const dataScript = `<script id="matches-data" type="application/json">${safeJson(data)}</script>`;

/* ---------- كتابة index.html ---------- */
let html = fs.readFileSync('index.html', 'utf8');
const put = (name, content) => {
  const re = new RegExp(`(<!-- BUILD:${name} -->)[\\s\\S]*?(<!-- /BUILD:${name} -->)`);
  if (!re.test(html)) throw new Error(`العلامة BUILD:${name} غير موجودة في index.html`);
  html = html.replace(re, (_, a, b) => `${a}${content}${b}`);
};
put('hero', esc(heroText));
put('tabs', '\n' + tabsHtml + '\n');
put('matches', '\n' + matchesHtml + '\n');
put('data', dataScript);
put('events', eventsLd);
fs.writeFileSync('index.html', html);

/* ---------- تحديث lastmod في sitemap للصفحة الرئيسية ---------- */
if (fs.existsSync('sitemap.xml')) {
  const sm = fs.readFileSync('sitemap.xml', 'utf8').replace(
    /(<loc>https?:\/\/[^\/<]+\/<\/loc>\s*<lastmod>)[^<]*/,
    `$1${todayKey}`
  );
  fs.writeFileSync('sitemap.xml', sm);
}

console.log(`تم: ${today.length} مباراة لتاريخ ${todayKey} (${SITE_TZ}) داخل index.html`);
