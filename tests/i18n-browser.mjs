// Languages in a real browser: switching without reload, persistence with the design, deep links, accessibility.
//   node tests/i18n-browser.mjs        (part of `npm run test:browser`)
import { readFileSync } from 'node:fs';
import { launch, sleep } from './lib/browser.mjs';

const LANGS = ['en', 'de', 'sn', 'fr', 'es'];
const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const dict = {};
for (const l of LANGS.slice(1)) new Function('window', readFileSync(`assets/i18n/${l}.js`, 'utf8'))({ PortfolioI18n: { register: (k, s) => { dict[k] = s; } } });
const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const expect = (lang, key, en) => (lang === 'en' ? en : plain(dict[lang][key]));

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✔' : '✖'} ${name}${!ok && detail ? `\n    ${detail}` : ''}`); };

let b;
try { b = await launch(); } catch (e) { if (e.code === 'NO_BROWSER') { console.log(e.message + ' Skipping.'); process.exit(2); } throw e; }
const { evaluate, send } = b;
let requests = [];
b.on((m) => { if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url); });
await send('Network.enable');
const go = async (path) => { requests = []; await b.go(path); await sleep(250); };
const key = async (k, code, vk) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await sleep(120); };
const state = () => evaluate(`({
  lang: document.documentElement.lang, theme: document.documentElement.dataset.theme,
  title: document.title, h2: (document.querySelector('#work h2 [data-for]:not([hidden])') || {}).textContent,
  pending: document.documentElement.classList.contains('i18n-pending'),
  fallback: [...document.querySelectorAll('[data-i18n][lang="en"]')].length,
  code: (document.querySelector('#open-language .lang-code') || {}).textContent,
  label: (document.getElementById('open-language') || { getAttribute() {} }).getAttribute('aria-label')
})`);

try {
  await b.go('/'); await b.clearStorage();

  // ── 1. English default: nothing extra loads ──
  await b.viewport(1440, 900);
  await go('/');
  let s = await state();
  check('default language is English (html lang, title, no translation file requested)', s.lang === 'en' && /Software Design Student/.test(s.title) && !requests.some((u) => /assets\/i18n\//.test(u)), JSON.stringify(s));

  // ── 2. Every language × theme by shareable link: page, title, labels, nothing left untranslated ──
  for (const lang of LANGS) {
    for (const t of THEMES) {
      await b.clearStorage();
      await go(`/?theme=${t}&lang=${lang}`);
      s = await state();
      const want = expect(lang, 'rinell-masango-software-design-student', 'Rinell Masango — Software Design Student');
      check(`${lang} · ${t}: ?theme=&lang= link shows the design and the language (html lang, title, button)`,
        s.lang === lang && s.theme === t && s.title === want && !s.pending && s.fallback === 0 && s.code === lang.toUpperCase() && s.label.includes(['English', 'Deutsch', 'ChiShona', 'Français', 'Español'][LANGS.indexOf(lang)]), JSON.stringify(s));
    }
  }

  // ── 3. Switching in the dialog: no reload, focus stays, saved, keyboard arrows work ──
  await b.clearStorage();
  await go('/?theme=modern');
  await evaluate('window.__noReload = true; true');
  await evaluate("document.getElementById('open-language').focus(); document.getElementById('open-language').click(); true"); await sleep(200);
  let f = await evaluate("({ open: document.getElementById('studio-dialog').open, focus: document.activeElement.name + ':' + document.activeElement.value, checked: document.activeElement.checked })");
  check('language button opens the dialog with focus on the selected language (English)', f.open && f.focus === 'portfolio-language:en' && f.checked, JSON.stringify(f));
  await key('ArrowRight', 'ArrowRight', 39); await sleep(400);
  f = await evaluate(`({ lang: document.documentElement.lang, focus: document.activeElement.name + ':' + document.activeElement.value, kept: window.__noReload === true,
    saved: localStorage.getItem('rinell-portfolio-lang'), status: document.querySelector('.studio-status').textContent, legend: document.getElementById('lang-legend').textContent,
    theme: document.documentElement.dataset.theme })`);
  check('arrow key switches to Deutsch without reloading; focus stays on the radio; choice saved; status announced in German',
    f.lang === 'de' && f.focus === 'portfolio-language:de' && f.kept && f.saved === 'de' && /Sprache geändert: Deutsch/.test(f.status) && f.legend === 'Sprache' && f.theme === 'modern', JSON.stringify(f));
  await evaluate("document.querySelector('input[name=portfolio-language][value=sn]').click(); true"); await sleep(400);
  f = await evaluate("({ lang: document.documentElement.lang, kept: window.__noReload === true, status: document.querySelector('.studio-status').textContent, langAttr: document.querySelector('.lang-option input[value=sn] + span').getAttribute('lang') })");
  check('clicking ChiShona switches the whole page (no reload) and the option is marked lang="sn" for screen readers', f.lang === 'sn' && f.kept && /ChiShona/.test(f.status) && f.langAttr === 'sn', JSON.stringify(f));
  await key('Escape', 'Escape', 27);
  f = await evaluate("({ open: document.getElementById('studio-dialog').open, focus: document.activeElement.id })");
  check('Escape closes the dialog and focus returns to the language button', !f.open && f.focus === 'open-language', JSON.stringify(f));

  // ── 4. Language and design persist together across pages ──
  await b.clearStorage();
  await go('/?theme=classic&lang=fr');
  await evaluate("document.querySelector('.project-link[href*=\"tic-tac-toe\"]').click(); true"); await sleep(900);
  s = await state();
  const lede = await evaluate("document.querySelector('.case-lede').textContent.trim()");
  check('a ?theme=classic&lang=fr link survives navigation to a case study (French + Classic)', s.lang === 'fr' && s.theme === 'classic' && lede === expect('fr', 'a-real-time-two-player-tic-tac-2', ''), JSON.stringify({ s, lede }));
  await evaluate("document.querySelector('.back-link').click(); true"); await sleep(900);
  s = await state();
  check('…and back on the home page', s.lang === 'fr' && s.theme === 'classic', JSON.stringify(s));

  // ── 5. Deep link straight to every case study in every language ──
  for (const lang of LANGS) {
    const fails = [];
    for (const p of ['vulnerability-dashboard', 'tic-tac-toe', 'library-system', 'portfolio']) {
      await go(`/projects/${p}/?lang=${lang}`);
      const r = await evaluate("({ lang: document.documentElement.lang, fallback: document.querySelectorAll('[data-i18n][lang=\"en\"]').length, back: document.querySelector('.back-link').textContent.trim(), alt: (document.querySelector('.case-figure img') || { alt: '' }).alt })");
      if (r.lang !== lang || r.fallback) fails.push(`${p}: ${JSON.stringify(r)}`);
      if (lang !== 'en' && r.back === '← All projects') fails.push(`${p}: back link not translated`);
    }
    check(`${lang}: deep links to all four case studies open fully translated`, fails.length === 0, fails.join('\n    '));
  }

  // ── 6. Legal pages: German text stays authoritative and marked; note only where needed ──
  for (const lang of LANGS) {
    await go(`/impressum/?lang=${lang}`);
    const r = await evaluate("({ html: document.documentElement.lang, article: document.querySelector('article').lang, h1: document.querySelector('h1').textContent, note: getComputedStyle(document.querySelector('.legal-lang-note')).display, todo: document.querySelectorAll('[data-legal-todo]').length, footer: [...document.querySelectorAll('.footer-links a[lang=\"de\"]')].map(a => a.textContent).join('|') })");
    const noteOk = lang === 'de' ? r.note === 'none' : r.note !== 'none';
    check(`${lang}: Impressum keeps the German legal text (article lang="de", address placeholder intact), note ${lang === 'de' ? 'hidden' : 'shown'}, footer legal links marked German`,
      r.html === lang && r.article === 'de' && r.h1 === 'Impressum' && noteOk && r.todo === 2 && r.footer === 'Impressum|Datenschutz', JSON.stringify(r));
  }
  await go('/datenschutz/?lang=es');
  const ds = await evaluate("({ box: document.querySelector('[data-analytics-settings]').textContent.trim(), h2: document.querySelector('article h2').textContent })");
  check('privacy page in Spanish: the German legal text and its statistics notice stay German', /nicht aktiv/.test(ds.box) && /Verantwortlicher/.test(ds.h2), JSON.stringify(ds));

  // ── 7. CV download label and target in every language ──
  for (const lang of LANGS) {
    await go(`/?lang=${lang}`); await sleep(300);
    const cv = await evaluate("(() => { const a = document.querySelector('.hero-actions a[data-cv]'); return { hidden: a.hidden, href: a.getAttribute('href'), download: a.getAttribute('download'), text: a.textContent.replace(/\\s+/g, ' ').trim() }; })()");
    const want = expect(lang, 'download-cv', 'Download CV ↓');
    check(`${lang}: CV button reads "${want}" and downloads the same approved PDF`, !cv.hidden && cv.href === 'assets/cv/Rinell-Masango-CV.pdf' && cv.download === 'Rinell-Masango-CV.pdf' && cv.text === want, JSON.stringify(cv));
  }

  // ── 8. Copy link carries design and language; 404 page translated ──
  await b.clearStorage();
  await go('/?theme=creative&lang=es');
  await evaluate("document.getElementById('open-studio').click(); document.querySelector('[data-copy]').click(); true"); await sleep(400);
  const copied = await evaluate("document.querySelector('.studio-status').textContent");
  check('"Copy link" produces a link with both ?theme=creative and lang=es (status in Spanish)', /Enlace copiado|Copie este enlace/.test(copied) && /theme=creative/.test(copied) && /lang=es/.test(copied), copied);
  await evaluate("document.getElementById('studio-dialog').close(); true");
  await go('/no-such-page/?lang=de');
  const nf = await evaluate("({ lang: document.documentElement.lang, h1: document.querySelector('h1').textContent })");
  check('404 page follows the language (German)', nf.lang === 'de' && nf.h1 === 'Diese Seite gibt es nicht.', JSON.stringify(nf));

  // ── 9. Accented characters and ChiShona render with the site's own fonts ──
  await go('/?theme=thoughtful&lang=fr');
  const acc = await evaluate("document.body.innerText.includes('Développement agile') || document.body.innerText.includes('À propos')");
  await go('/?theme=thoughtful&lang=sn');
  const sn = await evaluate("({ text: document.querySelector('#about h2').textContent, font: document.fonts.check('16px \"DM Sans\"') })");
  check('accented French text and ChiShona text render (no missing glyph fallback in the site fonts)', acc && sn.text.replace(/\s+/g, '') === plain(dict.sn['a-developer-who-cares-about-craft']).replace(/\s+/g, '') && sn.font, JSON.stringify({ acc, sn }));

  // ── 10. Mobile menu and language button at 320 px in every language ──
  await b.viewport(320, 640, true);
  for (const lang of LANGS) {
    await go(`/?theme=classic&lang=${lang}`);
    await evaluate("document.querySelector('.menu-toggle').click(); true"); await sleep(150);
    const r = await evaluate(`(() => {
      const vw = document.documentElement.clientWidth;
      const btns = ['open-language', 'open-studio'].map(id => document.getElementById(id).getBoundingClientRect()).concat([document.querySelector('.menu-toggle').getBoundingClientRect()]);
      const links = [...document.querySelectorAll('.nav-links a')].filter(a => a.offsetParent).map(a => a.getBoundingClientRect());
      return { fit: btns.every(r => r.right <= vw && r.left >= 0 && r.height >= 44), links: links.length, linksFit: links.every(r => r.right <= vw + 1), overflow: document.documentElement.scrollWidth - vw };
    })()`);
    check(`${lang} · 320px: header buttons fit (≥44px targets), mobile menu opens and its links fit`, r.fit && r.links >= 5 && r.linksFit && r.overflow <= 0, JSON.stringify(r));
  }

  // ── 11. 200% text zoom (browser text-size setting) keeps the header and dialog usable ──
  await b.viewport(390, 844, true);
  await go('/?theme=thoughtful&lang=de');
  await evaluate("document.documentElement.style.fontSize = '200%'; true"); await sleep(150);
  await evaluate("document.getElementById('open-language').click(); true"); await sleep(200);
  const z = await evaluate(`(() => {
    const d = document.getElementById('studio-dialog'), r = d.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    const lang = d.querySelector('input[name=portfolio-language]:checked');
    return { inView: r.left >= 0 && r.right <= vw && r.top >= 0, scrolls: d.scrollHeight >= d.clientHeight, focused: document.activeElement === lang, overflow: document.documentElement.scrollWidth - vw };
  })()`);
  check('200% text size: dialog stays on screen, scrolls instead of overflowing, focus on the selected language', z.inView && z.focused && z.overflow <= 0, JSON.stringify(z));
} finally {
  await b.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} language checks passed`);
process.exit(failed ? 1 : 0);
