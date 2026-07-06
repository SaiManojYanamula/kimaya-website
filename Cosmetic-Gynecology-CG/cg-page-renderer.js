/**
 * cg-page-renderer.js
 * Reusable renderer for all Cosmetic Gynecology detail pages.
 * Usage: import { renderCGPage } from '../cg-page-renderer.js';
 *        renderCGPage(config);
 */

const APPOINTMENT_URL = '#';

function stripEmojis(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/[\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD00-\uDFFF]/g, '')
    .replace(/[❤️😄✨🩺🔥⚡🧬🩸💪🧠🎨😴😔⚠️👉]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeConfig(obj, keyName) {
  if (keyName === 'icon') {
    return obj;
  }
  if (typeof obj === 'string') {
    return stripEmojis(obj);
  } else if (Array.isArray(obj)) {
    return obj.map(item => sanitizeConfig(item, keyName));
  } else if (obj !== null && typeof obj === 'object') {
    const newObj = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        newObj[key] = sanitizeConfig(obj[key], key);
      }
    }
    return newObj;
  }
  return obj;
}

export function renderCGPage(config) {
  const sanitizedConfig = sanitizeConfig(config);
  const introEl = document.getElementById('cg-intro');
  const sectionsEl = document.getElementById('cg-sections');

  if (introEl) introEl.innerHTML = buildIntro(sanitizedConfig);

  if (sectionsEl) {
    let html = (sanitizedConfig.sections || []).map(buildSection).join('');
    html += buildMythsKimaya(sanitizedConfig.myths || [], sanitizedConfig.whyKimaya || [], sanitizedConfig.kimayaTagline || '');
    html += buildCTA(sanitizedConfig.cta || {});
    sectionsEl.innerHTML = html;
  }
}

/* ─────────────────────────────────────────
   INTRO (right column)
───────────────────────────────────────── */
function buildIntro(c) {
  const points = (c.intro.points || [])
    .map(p => `<li><i class="fa-solid fa-hand-point-right" style="color:var(--primary)"></i><span>${p}</span></li>`)
    .join('');

  const beliefItems = (c.intro.belief || [])
    .map(b => `<p style="margin-bottom:6px;font-size:.95rem">${b}</p>`)
    .join('');

  const tagline = c.intro.tagline
    ? `<p class="surgery-desc" style="font-style:italic">${c.intro.tagline}</p>`
    : '';

  return `
    <h1 class="surgery-title">${c.title.main} <span>${c.title.span}</span></h1>
    <p class="surgery-desc" style="font-weight:600;color:var(--primary);font-size:1.1rem;margin-bottom:24px">${c.subtitle}</p>
    <h3 class="advantages-title" style="font-size:1.2rem">Introduction</h3>
    <p class="surgery-desc">${c.intro.description}</p>
    <ul class="advantages-list" style="margin-bottom:20px">${points}</ul>
    <div style="background:var(--primary-lt);padding:20px;border-radius:12px;margin-bottom:24px;border-left:4px solid var(--primary)">
      <p style="font-weight:700;color:var(--primary-dk);margin-bottom:10px">${c.intro.beliefHeading || 'But very important:'}</p>
      ${beliefItems}
    </div>
    ${tagline}
  `;
}

/* ─────────────────────────────────────────
   SECTION DISPATCHER
───────────────────────────────────────── */
function buildSection(s) {
  switch (s.type) {
    case 'two-cards':     return buildTwoCards(s);
    case 'full-card':     return buildFullCard(s);
    case 'feature-tiles': return buildFeatureTiles(s);
    case 'step-tiles':    return buildStepTiles(s);
    default: return '';
  }
}

/* ─────────────────────────────────────────
   TWO-CARDS
───────────────────────────────────────── */
function buildTwoCards(s) {
  const cols = (s.cards || []).map((c, i) => {
    let html = `<h3 class="advantages-title" style="color:var(--primary);font-size:1.3rem">${c.title}</h3>`;
    if (c.body)   html += `<p class="surgery-desc">${c.body}</p>`;
    if (c.body2)  html += `<p class="surgery-desc">${c.body2}</p>`;
    if (c.list)   html += ul(c.list, 'fa-solid fa-angle-right', 'var(--accent)');
    if (c.checks) html += ul(c.checks, 'fa-solid fa-check-circle', '#2ecc71');
    if (c.stars)  html += ul(c.stars, 'fa-solid fa-star', '#f39c12');
    if (c.plus)   html += ul(c.plus, 'fa-solid fa-plus', 'var(--primary)');
    if (c.quote)  html += `<p class="surgery-desc" style="font-style:italic;margin-top:16px">${c.quote}</p>`;
    if (c.note)   html += note(c.note, 'var(--grey-bg)', 'var(--accent)');
    if (c.warning) html += note(c.warning, '#fff4e5', '#f39c12', '#a0670b');
    if (c.extra)  html += `<p class="surgery-desc" style="font-weight:600;margin-top:12px">${c.extra}</p>`;

    const borderColor = i % 2 === 0 ? 'var(--primary)' : 'var(--accent)';
    const border = s.topBorder !== false ? `;border-top:4px solid ${borderColor}` : '';
    return `<div style="background:#fff;padding:40px;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.04)${border}">${html}</div>`;
  });

  return wrap2col(cols.join(''));
}

/* ─────────────────────────────────────────
   FULL-CARD (with optional two-row grid)
───────────────────────────────────────── */
function buildFullCard(s) {
  const renderCols = (colArr) => colArr.map(col => {
    let h = `<div><h4 style="font-family:'Poppins',sans-serif;font-size:1.1rem;margin-bottom:12px">${col.heading}</h4>`;
    if (col.body)    h += `<p class="surgery-desc">${col.body}</p>`;
    if (col.body2)   h += `<p class="surgery-desc">${col.body2}</p>`;
    if (col.list)    h += ul(col.list, 'fa-solid fa-circle-dot', 'var(--accent)');
    if (col.checks)  h += ul(col.checks, 'fa-solid fa-check-circle', '#2ecc71');
    if (col.bullets) h += ul(col.bullets, 'fa-solid fa-angle-right', 'var(--accent)');
    if (col.quote)   h += `<p class="surgery-desc" style="font-style:italic;font-size:.9rem;margin-top:8px">${col.quote}</p>`;
    if (col.note)    h += note(col.note, 'var(--grey-bg)', 'var(--accent)');
    if (col.warning) h += note(col.warning, '#fff4e5', '#f39c12', '#a0670b');
    if (col.extra)   h += `<p class="surgery-desc;font-size:.9rem">${col.extra}</p>`;
    h += '</div>';
    return h;
  }).join('');

  const grid1 = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:24px">${renderCols(s.cols || [])}</div>`;

  let grid2 = '';
  if (s.cols2 && s.cols2.length) {
    grid2 = `<hr style="border:0;border-top:1px solid var(--border);margin:32px 0">
             <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:24px">${renderCols(s.cols2)}</div>`;
  }

  return `
    <div style="background:#fff;padding:40px;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.04);margin-bottom:32px">
      <h3 class="advantages-title" style="color:var(--primary);font-size:1.5rem;text-align:center;margin-bottom:32px">${s.title}</h3>
      ${grid1}${grid2}
    </div>
  `;
}

/* ─────────────────────────────────────────
   FEATURE-TILES (colored mini cards)
───────────────────────────────────────── */
function buildFeatureTiles(s) {
  const tiles = (s.tiles || []).map((t, i) => {
    const color = i % 2 === 0 ? 'var(--primary)' : 'var(--accent)';
    return `
      <div style="background:var(--grey-bg);padding:24px;border-radius:12px;border-top:4px solid ${color}">
        <h4 style="font-family:'Poppins',sans-serif;font-size:1rem;margin-bottom:10px;color:var(--primary)">${t.icon} ${t.heading}</h4>
        <p style="font-size:.9rem;color:var(--text);margin:0">${t.body}</p>
      </div>
    `;
  }).join('');

  return `
    <div style="background:#fff;padding:40px;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.04);margin-bottom:32px">
      <h3 class="advantages-title" style="color:var(--primary);font-size:1.5rem;text-align:center;margin-bottom:32px">${s.title}</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:24px">${tiles}</div>
    </div>
  `;
}

/* ─────────────────────────────────────────
   STEP-TILES (icon + heading + body, centered)
───────────────────────────────────────── */
function buildStepTiles(s) {
  const steps = (s.steps || []).map(step => `
    <div style="background:var(--grey-bg);padding:24px;border-radius:12px;text-align:center">
      <div style="font-size:2rem;margin-bottom:12px">${step.icon}</div>
      <h4 style="font-family:'Poppins',sans-serif;font-size:.95rem;margin-bottom:8px;color:var(--primary)">${step.heading}</h4>
      <p style="font-size:.85rem;color:var(--text);margin:0">${step.body}</p>
    </div>
  `).join('');

  const label = s.title
    ? `<h3 class="advantages-title" style="color:var(--primary);font-size:1.5rem;text-align:center;margin-bottom:32px">${s.title}</h3>`
    : '';

  return `
    <div style="background:#fff;padding:40px;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.04);margin-bottom:32px">
      ${label}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:24px">${steps}</div>
    </div>
  `;
}

/* ─────────────────────────────────────────
   MYTHS vs FACTS + WHY KIMAYA (always paired)
───────────────────────────────────────── */
function buildMythsKimaya(myths, kimaya, tagline) {
  const mythsHtml = myths.map(m => `
    <p style="font-weight:600;margin-bottom:4px;font-size:.95rem">Myth: ${m.myth}</p>
    <p class="surgery-desc" style="margin-bottom:16px">Fact: ${m.fact}</p>
  `).join('');

  const kimayaList = kimaya.map(k =>
    `<li><i class="fa-solid fa-check" style="color:var(--white)"></i><span style="color:var(--white)">${k}</span></li>`
  ).join('');

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:32px;margin-bottom:40px">
      <div style="background:var(--primary-lt);padding:40px;border-radius:16px">
        <h3 class="advantages-title" style="color:var(--primary);font-size:1.3rem">Myths vs Facts</h3>
        ${mythsHtml}
      </div>
      <div style="background:var(--primary);padding:40px;border-radius:16px;display:flex;flex-direction:column;justify-content:center">
        <h3 class="advantages-title" style="color:var(--white);font-size:1.5rem">Why Choose Kimaya?</h3>
        <ul class="advantages-list" style="margin-bottom:24px">${kimayaList}</ul>
        <p style="font-size:.95rem;line-height:1.6;font-weight:300;color:var(--white)">${tagline}</p>
      </div>
    </div>
  `;
}

/* ─────────────────────────────────────────
   CTA
───────────────────────────────────────── */
function buildCTA(cta) {
  return `
    <div style="text-align:center;max-width:800px;margin:0 auto;padding-bottom:40px">
      <h3 class="advantages-title" style="color:var(--dark);font-size:1.6rem">${cta.heading || 'Book Your Confidential Consultation'}</h3>
      <p class="surgery-desc" style="font-size:1.05rem">${cta.body || ''}</p>
      <a href="${cta.link || APPOINTMENT_URL}" target="_blank" class="btn btn-primary"
         style="margin-top:16px;padding:14px 32px;font-size:1.1rem;border-radius:50px">
        ${cta.label || 'Book an Appointment'} <i class="fas fa-arrow-right" style="margin-left:8px"></i>
      </a>
    </div>
  `;
}

/* ─────────────────────────────────────────
   HELPERS
───────────────────────────────────────── */
function ul(items, icon, color) {
  return `<ul class="advantages-list">${items.map(i =>
    `<li><i class="${icon}" style="color:${color}"></i><span>${i}</span></li>`
  ).join('')}</ul>`;
}

function note(text, bg, borderColor, textColor) {
  const style = `background:${bg};padding:14px 18px;border-radius:8px;border-left:4px solid ${borderColor};margin-top:12px`;
  const pStyle = textColor ? `margin:0;font-size:.9rem;color:${textColor}` : 'margin:0;font-size:.9rem';
  return `<div style="${style}"><p style="${pStyle}">${text}</p></div>`;
}

function wrap2col(inner) {
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:32px;margin-bottom:32px">${inner}</div>`;
}
