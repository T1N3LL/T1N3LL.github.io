// Browser tests for professional links, CV download, visitor statistics and legal pages.
//   node tests/integrations-browser.mjs        (part of `npm run test:browser`)
// Requests are intercepted so we can simulate states the repository does not contain yet (a CV PDF,
// a XING URL, a fully configured GoatCounter account) without touching any real service.
// The GoatCounter script is replaced by a local stand-in that records what would be counted.
import { readFileSync } from 'node:fs';
import { launch, sleep } from './lib/browser.mjs';

const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const CONFIG_SRC = readFileSync('assets/js/site-config.js', 'utf8');
const CV = '/assets/cv/Rinell-Masango-CV.pdf';
const TEST_XING = 'https://www.xing.com/profile/Test_Fixture'; // test-only value, never shipped
const GC_STUB = `(function () {
  var cfg = window.goatcounter || {}, tag = document.querySelector('script[data-goatcounter]');
  window.__gc = { path: cfg.path, endpoint: tag && tag.getAttribute('data-goatcounter'), events: [] };
  cfg.count = function (v) { window.__gc.events.push(v); };
  window.goatcounter = cfg;
})();`;

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✔' : '✖'} ${name}${!ok && detail ? `\n    ${detail}` : ''}`); };

let b;
try { b = await launch(); } catch (e) { if (e.code === 'NO_BROWSER') { console.log(e.message + ' Skipping.'); process.exit(2); } throw e; }
const { send, evaluate, viewport, base } = b;

// ── Request log + programmable interception ──
let requests = [];
b.on((m) => { if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url); });
await send('Network.enable');
// CV requests are always answered here ('missing' → 404 page, 'present' → PDF fixture), so results do not depend on
// whether assets/cv/ currently holds a real PDF.
const state = { config: null, cvMode: 'missing', gcRequests: 0 };
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
b.on((m) => {
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = m.params;
  const fulfill = (type, body, code = 200) => send('Fetch.fulfillRequest', { requestId, responseCode: code, responseHeaders: [{ name: 'Content-Type', value: type }], body: Buffer.from(body).toString('base64') });
  if (state.config && request.url.endsWith('/assets/js/site-config.js')) {
    return fulfill('text/javascript', CONFIG_SRC + `\n;(function (o) { var c = window.SITE_CONFIG; for (var k in o) { c[k] = (o[k] && typeof o[k] === 'object') ? Object.assign({}, c[k], o[k]) : o[k]; } })(${JSON.stringify(state.config)});`);
  }
  if (request.url.split('?')[0].endsWith(CV)) return state.cvMode === 'present' ? fulfill('application/pdf', '%PDF-1.4\n% test fixture\n') : fulfill('text/html', '<!doctype html><title>404</title>', 404);
  if (request.url.startsWith('https://gc.zgo.at/count.js')) { state.gcRequests++; return fulfill('text/javascript', GC_STUB); }
  return send('Fetch.continueRequest', { requestId });
});

const go = async (path) => { requests = []; await b.go(path); await sleep(250); };
const external = () => requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:'));
const clickAndLoad = async (selector) => {
  const loaded = new Promise((ok) => b.listeners.push(function l(m) { if (m.method === 'Page.loadEventFired') { b.listeners.splice(b.listeners.indexOf(l), 1); ok(); } }));
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).click(); true`);
  await loaded; await sleep(250);
};
const openMenu = () => evaluate("(() => { const t = document.querySelector('.menu-toggle'); if (t && t.getAttribute('aria-expanded') !== 'true') t.click(); return true; })()");
const visibleLinks = (sel) => evaluate(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.offsetParent !== null && !e.closest('[hidden]')).map(e => ({ text: e.textContent.trim().replace(/\\s+/g, ' '), href: e.href, download: e.getAttribute('download'), target: e.getAttribute('target'), rel: e.getAttribute('rel') }))`);

try {
  await b.go('/'); // storage is only available once a page from this origin is open
  // ── 1. Defaults: nothing leaves the site, XING and CV hidden, profiles reachable on mobile ──
  for (const t of THEMES) {
    for (const [w, h, mobile] of [[1440, 900, false], [390, 844, true]]) {
      await viewport(w, h, mobile);
      await b.clearStorage();
      await go(`/?theme=${t}`);
      const ext = external();
      check(`${t} ${w}px: no request to any third party (fonts, scripts, analytics)`, ext.length === 0, ext.join(', '));
      const s = await evaluate("({ state: window.PortfolioAnalytics.state, banner: !!document.querySelector('.consent-banner'), xing: [...document.querySelectorAll('[data-link=xing]')].every(e => e.hidden), cv: [...document.querySelectorAll('[data-cv]')].every(e => e.hidden) })");
      check(`${t} ${w}px: statistics off, no consent prompt, XING and CV hidden`, s.state === 'off' && !s.banner && s.xing && s.cv, JSON.stringify(s));
      if (mobile) {
        await openMenu();
        const links = (await visibleLinks('.nav-profiles a')).map((l) => l.text);
        check(`${t} ${w}px: mobile menu shows LinkedIn, GitHub and Email (no XING/CV yet)`,
          ['LinkedIn', 'GitHub', 'Email'].every((n) => links.some((x) => x.startsWith(n))) && !links.some((x) => /XING|CV/.test(x)), JSON.stringify(links));
      }
    }
  }

  // ── 2. CV present: download works in every theme, desktop and mobile, home and case study ──
  state.cvMode = 'present';
  for (const t of THEMES) {
    for (const [w, h, mobile] of [[1440, 900, false], [390, 844, true]]) {
      await viewport(w, h, mobile);
      for (const page of ['/', '/projects/tic-tac-toe/']) {
        await go(`${page}?theme=${t}`);
        if (mobile) await openMenu();
        const cv = await visibleLinks('[data-cv] a, a[data-cv]');
        const ok = cv.length > 0 && cv.every((l) => l.href === base + CV && l.download === 'Rinell-Masango-CV.pdf');
        check(`${t} ${w}px ${page}: CV download visible and points to the PDF`, ok, JSON.stringify(cv));
      }
    }
  }
  await viewport(1440, 900);
  await go('/?theme=classic');
  const head = await evaluate(`fetch(${JSON.stringify(CV)}, { method: 'HEAD' }).then(r => r.headers.get('content-type'))`);
  check('CV link serves a PDF (content-type application/pdf)', /pdf/.test(head || ''), head);
  state.cvMode = 'missing';
  await go('/');
  check('missing CV (server returns the 404 page): buttons stay hidden', await evaluate("[...document.querySelectorAll('[data-cv]')].every(e => e.hidden)"));

  // ── 3. XING from site-config.js ──
  state.config = { xingUrl: TEST_XING };
  for (const t of THEMES) {
    await viewport(390, 844, true);
    await go(`/?theme=${t}`); await openMenu();
    const x = await visibleLinks('[data-link="xing"] a, a[data-link="xing"]');
    check(`${t}: a configured XING URL appears (menu, hero/contact/footer), opens safely in a new tab`,
      x.length >= 2 && x.every((l) => l.href === TEST_XING && l.target === '_blank' && /noopener/.test(l.rel)), JSON.stringify(x));
  }
  for (const bad of ['https://xing.example.com/profile/x', 'javascript:alert(1)', 'http://www.xing.com/profile/x']) {
    state.config = { xingUrl: bad };
    await go('/');
    check(`invalid XING value is ignored (${bad})`, await evaluate("[...document.querySelectorAll('[data-link=xing]')].every(e => e.hidden)"));
  }

  // ── 4. Analytics: guarded by legal pages, consent, opt-out signals ──
  await viewport(1440, 900);
  state.config = { analytics: { enabled: true, goatcounterCode: 'demo' }, legalPagesComplete: false };
  state.gcRequests = 0;
  await b.clearStorage(); await go('/');
  check('enabled but legal pages incomplete → nothing loads, no prompt', state.gcRequests === 0 && !(await evaluate("!!document.querySelector('.consent-banner')")));

  state.config = { analytics: { enabled: true, goatcounterCode: 'demo' }, legalPagesComplete: true };
  for (const [w, h] of [[320, 640], [1440, 900]]) {
    await viewport(w, h, w < 800);
    await b.clearStorage(); state.gcRequests = 0; await go('/?theme=modern');
    const banner = await evaluate(`(() => { const e = document.querySelector('.consent-banner'); if (!e) return null; const r = e.getBoundingClientRect();
      const btns = [...e.querySelectorAll('button')]; return { inView: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top >= 0,
      buttons: btns.map(b => b.textContent), sameStyle: btns.every(b => b.className === btns[0].className), minH: Math.min(...btns.map(b => b.getBoundingClientRect().height)),
      details: e.querySelector('a') && e.querySelector('a').getAttribute('href') }; })()`);
    check(`${w}px: consent prompt appears before anything is counted, fits the screen, equal Allow / No thanks buttons`,
      banner && banner.inView && banner.sameStyle && banner.minH >= 44 && banner.buttons.join('|') === 'Allow|No thanks' && banner.details === 'datenschutz/' && state.gcRequests === 0, JSON.stringify({ banner, gc: state.gcRequests }));
  }
  await viewport(1440, 900);
  await evaluate("document.querySelector('.consent-banner [data-consent=denied]').click(); true");
  await go('/');
  check('"No thanks" is remembered: no prompt, nothing loaded on the next page', state.gcRequests === 0 && !(await evaluate("!!document.querySelector('.consent-banner')")));

  await b.clearStorage(); await go('/?theme=modern');
  await evaluate("document.querySelector('.consent-banner [data-consent=granted]').click(); true");
  await sleep(300);
  const gc = await evaluate('window.__gc');
  check('"Allow" loads GoatCounter once, for this site code, with the clean path (no ?theme=)', state.gcRequests === 1 && gc && gc.endpoint === 'https://demo.goatcounter.com/count' && gc.path === '/', JSON.stringify({ gc, n: state.gcRequests }));
  await evaluate("document.addEventListener('click', e => e.preventDefault()); true"); // keep the test page in place
  await evaluate("document.querySelector('.hero-social a[href*=linkedin]').click(); true");
  check('clicking LinkedIn is counted as the event "outbound-linkedin"', await evaluate("window.__gc.events.some(e => e.path === 'outbound-linkedin' && e.event === true)"));

  state.cvMode = 'present'; state.gcRequests = 0;
  await go('/projects/tic-tac-toe/?theme=classic');
  await sleep(300);
  const p = await evaluate('window.__gc && window.__gc.path');
  check('consent is remembered across pages; case study counted as /projects/tic-tac-toe/', state.gcRequests === 1 && p === '/projects/tic-tac-toe/' && !(await evaluate("!!document.querySelector('.consent-banner')")), String(p));
  await evaluate("document.addEventListener('click', e => e.preventDefault()); true");
  await evaluate("document.querySelector('.case-actions a[href*=github]').click(); true");
  await openMenu().catch(() => {});
  await evaluate("document.querySelector('.nav-profiles [data-cv] a').click(); true");
  const ev = await evaluate('window.__gc.events.map(e => e.path)');
  check('source-code and CV clicks are counted ("source-tic-tac-toe", "cv-download")', ev.includes('source-tic-tac-toe') && ev.includes('cv-download'), JSON.stringify(ev));
  state.cvMode = 'missing';

  await go('/datenschutz/');
  const settings = await evaluate("({ text: document.querySelector('[data-analytics-settings]').textContent, buttons: document.querySelectorAll('[data-analytics-settings] button').length })");
  check('privacy page shows the current choice and lets visitors change it', /zugestimmt/.test(settings.text) && settings.buttons === 2, JSON.stringify(settings));
  await evaluate("document.querySelector('[data-analytics-settings] [data-consent=denied]').click(); true");
  state.gcRequests = 0; await go('/');
  check('withdrawing consent on the privacy page stops counting on the next page', state.gcRequests === 0 && (await evaluate("localStorage.getItem('rinell-portfolio-analytics-consent')")) === 'denied');

  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true });" });
  await b.clearStorage(); state.gcRequests = 0; await go('/');
  check('Global Privacy Control signal: no prompt and nothing loaded', state.gcRequests === 0 && (await evaluate('window.PortfolioAnalytics.state')) === 'off' && !(await evaluate("!!document.querySelector('.consent-banner')")));
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  state.config = null;

  // ── 5. Legal pages: reachable from every kind of page, theme preserved ──
  for (const t of THEMES) {
    await viewport(1440, 900);
    await b.clearStorage(); await go(`/?theme=${t}`);
    await clickAndLoad('.site-footer a[href="impressum/"]');
    // The legal text is German (marked on <article>); the surrounding page follows the visitor's language.
    const imp = await evaluate("({ path: location.pathname, h1: document.querySelector('h1').textContent, theme: document.documentElement.dataset.theme, lang: document.querySelector('article').lang })");
    check(`${t}: footer → Impressum (German legal text, design kept)`, imp.path === '/impressum/' && imp.h1 === 'Impressum' && imp.theme === t && imp.lang === 'de', JSON.stringify(imp));
    await clickAndLoad('.back-link');
    check(`${t}: Impressum → back to the home page`, (await evaluate('location.pathname')) === '/');
  }
  await viewport(390, 844, true);
  await go('/projects/vulnerability-dashboard/');
  await clickAndLoad('.site-footer a[href="../../datenschutz/"]');
  check('case study footer → Datenschutzerklärung (mobile)', (await evaluate("location.pathname + '|' + document.querySelector('h1').textContent.replace(/\\u00ad/g, '')")) === '/datenschutz/|Datenschutzerklärung'); // soft hyphen allows "Datenschutz-/erklärung" on phones
  const notFound = await fetch(`${base}/no/such/page`).then((r) => r.text());
  check('404 page links to Impressum and Datenschutz', /href="\/impressum\/"/.test(notFound) && /href="\/datenschutz\/"/.test(notFound));
} finally {
  await b.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} integration checks passed`);
process.exit(failed ? 1 : 0);
