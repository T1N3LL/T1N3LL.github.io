// Layout regression test in a real browser — measures actual element boxes, so it is not fooled by
// `overflow-x: hidden` (Classic hides horizontal overflow on <body>, which once masked clipped case studies).
//   node tests/layout-regression.mjs        (part of `npm run test:browser`)
//
// For every page × theme × width it checks that visible content:
//   1. lies inside the viewport (no element sticks out left/right),
//   2. is not cut off by an ancestor that hides overflow,
//   3. uses readable text (≥ 11px), and the page itself does not scroll sideways.
// It also checks the Appearance dialog on small screens and the Creative stickers on desktop.
import { launch, sleep } from './lib/browser.mjs';

const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const PAGES = ['/', '/projects/vulnerability-dashboard/', '/projects/tic-tac-toe/', '/projects/library-system/', '/projects/portfolio/', '/impressum/', '/datenschutz/', '/this-page-does-not-exist/'];
const SIZES = [[320, 640], [390, 844], [1440, 900]];
const MIN_FONT_PX = 11;

const MEASURE = `(() => {
  const vw = document.documentElement.clientWidth;
  const label = (e) => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : '') + ' "' + (e.textContent || e.getAttribute('alt') || '').trim().slice(0, 30) + '"';
  // Skip decorative and screen-reader-only content (the 1px clipped-box pattern, however it is applied).
  const srOnly = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const r = a.getBoundingClientRect(); if (r.width <= 1 && r.height <= 1 && /(hidden|clip)/.test(getComputedStyle(a).overflow)) return true; } return false; };
  const skip = (e) => e.closest('[aria-hidden="true"], dialog:not([open]), .visually-hidden, .skip-link') || srOnly(e);
  const scrollsX = (e) => /(auto|scroll)/.test(getComputedStyle(e).overflowX);
  const clipsX = (e) => /(hidden|clip)/.test(getComputedStyle(e).overflowX);
  const decorativeCrop = (e) => e.closest('.project-art, .hero-art');
  const ownText = (e) => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  const out = { pageOverflow: document.documentElement.scrollWidth - vw, outside: [], clipped: [], tiny: [] };
  const els = document.body.querySelectorAll('h1,h2,h3,h4,p,li,dt,dd,a,button,label,input,textarea,td,th,figcaption,img,pre,table,code,span,strong,em,small');
  for (const e of els) {
    if (skip(e)) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const s = getComputedStyle(e);
    if (s.visibility === 'hidden') continue;
    // Content inside an intentional horizontal scroller (e.g. a code block) only needs the scroller to fit.
    const scroller = e.parentElement && [...function* () { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) yield a; }()].find(scrollsX);
    if (scroller) { const sr = scroller.getBoundingClientRect(); if (sr.left >= -1 && sr.right <= vw + 1) continue; }
    if (r.right > vw + 1 || r.left < -1) out.outside.push(label(e) + ' [' + Math.round(r.left) + '→' + Math.round(r.right) + ' of ' + vw + ']');
    if (!decorativeCrop(e)) {
      for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        if (!clipsX(a) || scrollsX(a)) continue;
        const ar = a.getBoundingClientRect();
        if (r.right > ar.right + 1 || r.left < ar.left - 1) { out.clipped.push(label(e) + ' cut by ' + label(a).split(' ')[0]); break; }
      }
    }
    if (ownText(e) && parseFloat(s.fontSize) < ${MIN_FONT_PX}) out.tiny.push(label(e) + ' ' + s.fontSize);
  }
  for (const k of ['outside', 'clipped', 'tiny']) out[k] = [...new Set(out[k])];
  return out;
})()`;

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✔' : '✖'} ${name}${!ok && detail ? `\n    ${detail}` : ''}`); };

let b;
try { b = await launch({ github: 'fixture' }); } catch (e) { if (e.code === 'NO_BROWSER') { console.log(e.message + ' Skipping.'); process.exit(2); } throw e; }
try {
  // ── 1. Content bounds on every page, theme and width ──
  for (const [w, h] of SIZES) {
    await b.viewport(w, h, w < 800);
    for (const t of THEMES) {
      const failures = [];
      for (const p of PAGES) {
        await b.go(`${p}?theme=${t}`); await b.settle();
        const m = await b.evaluate(MEASURE);
        if (m.pageOverflow > 0) failures.push(`${p}: page scrolls sideways by ${m.pageOverflow}px`);
        m.outside.slice(0, 4).forEach((x) => failures.push(`${p}: outside viewport — ${x}`));
        m.clipped.slice(0, 4).forEach((x) => failures.push(`${p}: clipped — ${x}`));
        m.tiny.slice(0, 4).forEach((x) => failures.push(`${p}: text under ${MIN_FONT_PX}px — ${x}`));
      }
      check(`${w}px · ${t}: all ${PAGES.length} pages fit, nothing clipped, text readable`, failures.length === 0, failures.slice(0, 8).join('\n    '));
    }
  }

  // ── 1b. The same bounds in every other language (longer German/French words, ChiShona, accented text) ──
  for (const lang of ['de', 'sn', 'fr', 'es']) {
    for (const [w, h, pages] of [[320, 640, PAGES], [390, 844, PAGES], [1440, 900, ['/', '/projects/vulnerability-dashboard/']]]) {
      await b.viewport(w, h, w < 800);
      for (const t of THEMES) {
        const failures = [];
        for (const p of pages) {
          await b.go(`${p}?theme=${t}&lang=${lang}`); await b.settle();
          const m = await b.evaluate(MEASURE);
          const shown = await b.evaluate('document.documentElement.lang');
          if (shown !== lang) failures.push(`${p}: page language is ${shown}`);
          if (m.pageOverflow > 0) failures.push(`${p}: page scrolls sideways by ${m.pageOverflow}px`);
          m.outside.slice(0, 4).forEach((x) => failures.push(`${p}: outside viewport — ${x}`));
          m.clipped.slice(0, 4).forEach((x) => failures.push(`${p}: clipped — ${x}`));
          m.tiny.slice(0, 4).forEach((x) => failures.push(`${p}: text under ${MIN_FONT_PX}px — ${x}`));
        }
        check(`${lang} · ${w}px · ${t}: ${pages.length} pages fit, nothing clipped, text readable`, failures.length === 0, failures.slice(0, 8).join('\n    '));
      }
    }
  }

  // ── 2. Appearance dialog on small screens: fits, actions visible, every control reachable by keyboard ──
  for (const [w, h, lang] of [[320, 640, 'en'], [390, 844, 'en'], [320, 640, 'fr'], [320, 640, 'de']]) {
    await b.viewport(w, h, true);
    for (const t of THEMES) {
      const tag = lang === 'en' ? '' : ` · ${lang}`;
      await b.go(`/?theme=${t}&lang=${lang}`); await sleep(lang === 'en' ? 0 : 200);
      await b.evaluate("document.getElementById('open-studio').focus(); true");
      await b.click('#open-studio'); await sleep(150);
      const box = await b.evaluate(`(() => {
        const d = document.getElementById('studio-dialog'), r = d.getBoundingClientRect();
        const reset = d.querySelector('[data-reset]').getBoundingClientRect(), copy = d.querySelector('[data-copy]').getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, scrolls: d.scrollHeight > d.clientHeight,
          actionsVisible: reset.bottom <= r.bottom + 1 && reset.top >= r.top && copy.top >= r.top };
      })()`);
      check(`${w}px${tag} · ${t}: dialog fits the screen and both actions are visible without scrolling`,
        box.top >= 0 && box.bottom <= h && box.left >= 0 && box.right <= w && box.actionsVisible, JSON.stringify(box));

      // Tab through the dialog: every control gets focus once, is visible when focused, and focus stays inside.
      // showModal() puts focus on the first control (the close button); record that, then Tab onwards.
      const first = await b.evaluate("document.activeElement.matches('#studio-dialog [data-close]') ? 'close' : document.activeElement.tagName");
      const visited = [first];
      let trapped = true, hidden = [];
      for (let i = 0; i < 7; i++) {
        await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
        await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
        await sleep(60);
        const f = await b.evaluate(`(() => {
          const d = document.getElementById('studio-dialog'), a = document.activeElement;
          // Leaving to the browser's own UI after the last control is allowed for modal dialogs (focus reports <body>);
          // landing on any page element outside the dialog is not.
          if (!d.contains(a)) return { inside: a === document.body || a === document.documentElement, outside: true };
          // A scrollable dialog is itself a Tab stop in Chromium (keyboard scrolling) — expected, nothing to hide.
          if (a === d) return { inside: true, key: 'dialog-scroll', visible: true };
          const r = a.getBoundingClientRect(), dr = d.getBoundingClientRect(), foot = d.querySelector('.studio-footer').getBoundingClientRect();
          const inFooter = !!a.closest('.studio-footer');
          const visible = r.top >= dr.top - 1 && r.bottom <= dr.bottom + 1 && (inFooter || r.bottom <= foot.top + 1);
          return { inside: true, key: a.matches('[data-copy]') ? 'copy' : a.matches('[data-reset]') ? 'reset' : a.matches('[data-close]') ? 'close' : a.name === 'portfolio-theme' ? 'options' : a.name === 'portfolio-language' ? 'languages' : a.tagName, visible };
        })()`);
        if (!f.inside) { trapped = false; break; }
        if (f.outside) continue;
        visited.push(f.key);
        if (!f.visible) hidden.push(f.key);
      }
      const all = ['close', 'options', 'languages', 'copy', 'reset'].every((k) => visited.includes(k));
      check(`${w}px${tag} · ${t}: keyboard reaches close, design and language options, copy and reset; focus stays in the dialog and is never hidden`, trapped && all && hidden.length === 0, `visited ${visited.join(',')} hidden ${hidden.join(',')}`);
      await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await sleep(120);
      const after = await b.evaluate("({ open: document.getElementById('studio-dialog').open, focus: document.activeElement.id })");
      check(`${w}px${tag} · ${t}: Escape closes the dialog and returns focus to the Appearance button`, !after.open && after.focus === 'open-studio', JSON.stringify(after));
    }
  }

  // ── 3. Creative stickers never cover the headline or intro ──
  for (const [w, h, lang] of [[1440, 900, 'en'], [1180, 800, 'en'], [1024, 768, 'en'], [800, 900, 'en'], [1440, 900, 'de'], [1440, 900, 'fr'], [1440, 900, 'es'], [1440, 900, 'sn'], [1280, 800, 'de'], [1180, 800, 'fr']]) {
    await b.viewport(w, h);
    await b.go(`/?theme=creative&lang=${lang}`); await b.settle();
    const hits = await b.evaluate(`(() => {
      const rects = [...document.querySelectorAll('#hero h1 .hero-headline, #hero .hero-intro, #hero .hero-kicker, #hero .hero-actions a, #hero .hero-social a')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
      return [...document.querySelectorAll('.sticker')].filter(s => s.offsetParent).filter(s => { const r = s.getBoundingClientRect(); return rects.some(t => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top); }).map(s => s.textContent);
    })()`);
    check(`${w}px · creative · ${lang}: stickers do not overlap the headline, intro or buttons`, hits.length === 0, hits.join(', '));
  }

  // ── 4. Featured cards show the real screenshots ──
  await b.viewport(1440, 900);
  for (const t of ['thoughtful', 'modern', 'creative']) {
    await b.go(`/?theme=${t}`); await b.settle();
    const shots = await b.evaluate("[...document.querySelectorAll('.project-card.is-featured img.project-shot')].filter(i => i.offsetParent).map(i => i.naturalWidth > 0)");
    check(`${t}: both featured cards show a loaded real screenshot`, shots.length === 2 && shots.every(Boolean), JSON.stringify(shots));
  }
} finally {
  await b.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} layout checks passed`);
process.exit(failed ? 1 : 0);
