// Enlarged text and reflow (WCAG 2.2 SC 1.4.4 Resize Text, SC 1.4.10 Reflow) in a real browser.
//   node tests/reflow-browser.mjs        (part of `npm run test:browser`)
//
// 200 % text is simulated with Chrome's own default-font-size setting (16 → 32 px), i.e. what a reader changes for
// larger text. Reflow at 320 CSS px is the same as 400 % browser zoom of a 1280 px window.
// Also checks the heading-fit logic in site.js: responds to language, viewport and text-size changes, never makes
// headings unreasonably small, never truncates, and causes no noticeable layout shift.
import { launch, sleep } from './lib/browser.mjs';

const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const LANGS = ['en', 'de', 'sn', 'fr', 'es'];
const results = [];
// Known, accepted exception: at 200 % text a few very long words in large display headings are wider than a phone line
// even at the minimum heading size; they wrap inside the word (no sideways scrolling, nothing hidden).
const exceptions = [];
const check =(name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✔' : '✖'} ${name}${!ok && detail ? `\n    ${detail}` : ''}`); };

// Page overflow, content sticking out of the screen (not merely cropped decoration), and heading words wider than their line.
const INSPECT = String.raw`(() => {
  const vw = document.documentElement.clientWidth;
  const cropped = (e) => { for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) {
    if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(a).overflowX) && a.getBoundingClientRect().right <= vw + 1) return true; } return false; };
  const label = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '') + ' "' + (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24) + '"';
  const outside = [...document.body.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.right > vw + 1 && !cropped(e); });
  const words = [], atMinimum = [], r = document.createRange(), sizes = [];
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize), SHY = String.fromCharCode(173);
  const WORD = new RegExp('[^\\s\\-' + SHY + ']+[\\-' + SHY + ']?', 'g'); // a word may break after '-' or a soft hyphen
  for (const el of document.querySelectorAll('main h1, main h2, main h3, main .stat-num, main .about-lead')) {
    if (!el.offsetParent || el.closest('[aria-hidden="true"]')) continue;
    const s = getComputedStyle(el), pad = parseFloat(s.paddingLeft) + parseFloat(s.paddingRight);
    let room = el.clientWidth - pad;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const as = getComputedStyle(a); if (!a.clientWidth || as.display === 'contents' || as.display === 'inline') continue;
      room = Math.min(room, a.clientWidth - parseFloat(as.paddingLeft) - parseFloat(as.paddingRight) - pad);
    }
    // Same minimum as site.js: half the designed size, but not below three quarters of the base text size.
    const keep = el.style.fontSize; el.style.fontSize = ''; const designed = parseFloat(getComputedStyle(el).fontSize); el.style.fontSize = keep;
    const floor = Math.min(designed, Math.max(designed * 0.5, root * 0.75)), atFloor = parseFloat(s.fontSize) <= floor + 0.75;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const t = w.currentNode, re = new RegExp(WORD.source, 'g'); let m;
      while ((m = re.exec(t.data))) { r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length);
        const width = [...r.getClientRects()].reduce((n, x) => n + x.width, 0); if (width > room + 1) (atFloor ? atMinimum : words).push(m[0]); } }
    if (el.scrollWidth > el.clientWidth + 1 && s.overflowX !== 'visible') words.push('[truncated] ' + label(el));
    sizes.push({ fitted: !!el.style.fontSize, px: parseFloat(s.fontSize) });
  }
  return { overflow: document.documentElement.scrollWidth - vw, outside: [...new Set(outside.filter((e) => !outside.some((o) => o !== e && e.contains(o))).map(label))].slice(0, 4), words: [...new Set(words)].slice(0, 6), atMinimum: [...new Set(atMinimum)], minFitted: Math.min(...sizes.filter((x) => x.fitted).map((x) => x.px), 999) };
})()`;

let b;
try { b = await launch({ github: 'fixture' }); } catch (e) { if (e.code === 'NO_BROWSER') { console.log(e.message + ' Skipping.'); process.exit(2); } throw e; }
const ready = async (lang) => {
  for (let i = 0; i < 40; i++) {
    if (await b.evaluate(`document.documentElement.lang === '${lang}' && !document.documentElement.classList.contains('i18n-pending') && document.fonts.status === 'loaded'`)) break;
    await sleep(100);
  }
  await sleep(250);
};
const textSize = (px) => b.send('Page.setFontSizes', { fontSizes: { standard: px, fixed: Math.round(px * 13 / 16) } });

try {
  await b.go('/'); await b.clearStorage();

  // ── 1. 200 % text at 320 and 390 px: every design × language, home page and a case study ──
  await textSize(32);
  for (const [w, h] of [[320, 640], [390, 844]]) {
    await b.viewport(w, h, true);
    for (const t of THEMES) {
      const fails = [];
      let smallest = 999;
      for (const lang of LANGS) for (const p of ['/', '/projects/vulnerability-dashboard/']) {
        await b.go(`${p}?theme=${t}&lang=${lang}`); await b.settle(); await ready(lang);
        const r = await b.evaluate(INSPECT);
        smallest = Math.min(smallest, r.minFitted);
        if (r.overflow > 0) fails.push(`${lang} ${p}: page scrolls sideways by ${r.overflow}px`);
        if (r.outside.length) fails.push(`${lang} ${p}: outside the screen — ${r.outside.join(', ')}`);
        if (r.words.length) fails.push(`${lang} ${p}: heading word wider than its line — ${r.words.join(', ')}`);
        if (r.atMinimum.length) exceptions.push(`${w}px ${t} ${lang} ${p}: ${r.atMinimum.join(', ')}`);
      }
      check(`200% text · ${w}px · ${t}: all 5 languages reflow (no sideways scrolling, nothing off-screen, whole heading words)`, fails.length === 0, fails.slice(0, 6).join('\n    '));
      check(`200% text · ${w}px · ${t}: fitted headings stay large (smallest ${smallest === 999 ? 'none fitted' : smallest.toFixed(1) + 'px'}, at least 24px at 200%)`, smallest >= 24, String(smallest));
    }
  }

  // ── 2. Heading fit follows changes ──
  await textSize(16);
  await b.viewport(320, 640, true);
  await b.clearStorage();
  await b.go('/?theme=modern&lang=en'); await b.settle(); await ready('en');
  for (const lang of ['de', 'sn', 'fr']) {
    await b.evaluate(`new Promise((ok) => window.PortfolioI18n.choose('${lang}', () => setTimeout(() => ok(true), 200)))`);
    const r = await b.evaluate(INSPECT);
    check(`language switch to ${lang} without reload: headings refit (whole words, no overflow)`, r.words.length === 0 && r.overflow <= 0, JSON.stringify(r));
  }
  await b.clearStorage();

  await b.viewport(1440, 900);
  await b.go('/projects/vulnerability-dashboard/?theme=classic&lang=en'); await b.settle(); await ready('en');
  const wide = await b.evaluate("({ inline: document.querySelector('main h1').style.fontSize, px: parseFloat(getComputedStyle(document.querySelector('main h1')).fontSize) })");
  await b.viewport(320, 640, true); await sleep(400);
  const narrow = await b.evaluate(INSPECT);
  const h1Narrow = await b.evaluate("document.querySelector('main h1').style.fontSize");
  await b.viewport(1440, 900); await sleep(400);
  const back = await b.evaluate("({ inline: document.querySelector('main h1').style.fontSize, px: parseFloat(getComputedStyle(document.querySelector('main h1')).fontSize) })");
  check('viewport change: heading shrinks on a phone ("Vulnerability" fits) and returns to its designed size on desktop',
    wide.inline === '' && h1Narrow !== '' && narrow.words.length === 0 && back.inline === '' && back.px === wide.px, JSON.stringify({ wide, h1Narrow, narrow, back }));

  await b.viewport(390, 844, true);
  await b.go('/?theme=classic&lang=fr'); await b.settle(); await ready('fr');
  await textSize(32); await sleep(700);
  const enlarged = await b.evaluate(INSPECT);
  check('text size raised to 200% while the page is open: headings refit and the page still reflows', enlarged.words.length === 0 && enlarged.overflow <= 0 && enlarged.outside.length === 0, JSON.stringify(enlarged));
  await textSize(16); await sleep(500);
  const restored = await b.evaluate(INSPECT);
  check('…and back to 100%: still whole words, no overflow', restored.words.length === 0 && restored.overflow <= 0, JSON.stringify(restored));

  // ── 3. Normal text size: fitting never shrinks below half the design size, never below 11px, no noticeable layout shift ──
  for (const [t, lang, p, w] of [['classic', 'fr', '/', 390], ['creative', 'en', '/projects/vulnerability-dashboard/', 320], ['thoughtful', 'de', '/', 320], ['modern', 'sn', '/', 320]]) {
    await b.viewport(w, w === 320 ? 640 : 844, true);
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });" })
      .then(async ({ identifier }) => {
        await b.go(`${p}?theme=${t}&lang=${lang}`); await ready(lang); await sleep(500);
        const r = await b.evaluate(String.raw`(() => { const out = []; for (const el of document.querySelectorAll('main h1, main h2, main h3, main .stat-num, main .about-lead')) {
          if (!el.style.fontSize || !el.offsetParent) continue; const fitted = parseFloat(getComputedStyle(el).fontSize); const keep = el.style.fontSize; el.style.fontSize = '';
          const designed = parseFloat(getComputedStyle(el).fontSize); el.style.fontSize = keep; out.push({ fitted, designed }); }
          return { cls: +window.__cls.toFixed(3), fitted: out }; })()`);
        const ok = r.fitted.every((x) => x.fitted >= x.designed * 0.5 - 0.5 && x.fitted >= 11) && r.cls < 0.1;
        check(`${t} · ${lang} · ${w}px ${p}: fitted headings ≥ 50% of design and ≥ 11px; layout shift ${r.cls} (< 0.1)`, ok, JSON.stringify(r));
        await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
      });
  }
} finally {
  await b.close();
}
if (exceptions.length) {
  console.log(`\ni ${exceptions.length} page(s) where a heading is at its minimum size and a long word wraps inside itself (accepted, see README):`);
  exceptions.forEach((e) => console.log('    ' + e));
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} reflow checks passed`);
process.exit(failed ? 1 : 0);
