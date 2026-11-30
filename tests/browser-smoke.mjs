// Real-browser smoke test (no npm dependencies). Drives a local Chrome/Edge over the DevTools protocol.
//   npm run test:browser                  → run checks
//   SCREENSHOTS=some/dir npm run test:browser   → also save desktop + 320px screenshots of every theme
// Set BROWSER=/path/to/chrome if Chrome/Edge is not found automatically.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../scripts/serve.mjs';

const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const HEADLINES = {
  thoughtful: "Hi, I'm Rinell.I make softwarefeel human.",
  modern: 'Thoughtfulsoftware.Clear engineering.',
  creative: 'Curiosity,code & a littleimagination.',
  classic: 'Buildingsoftwarethat matters.'
};
const SHOTS = process.env.SCREENSHOTS || '';
const CANDIDATES = [
  process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? '✔' : '✖'} ${name}${!ok && detail ? `\n    ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const browserPath = CANDIDATES.find((p) => existsSync(p));
  if (!browserPath) { console.log('No Chrome/Edge found — set BROWSER=/path/to/browser. Skipping browser tests.'); process.exit(2); }

  const server = await startServer(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const profile = mkdtempSync(join(tmpdir(), 'portfolio-smoke-'));
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(browserPath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

  let ws;
  try {
    let targets;
    for (let i = 0; i < 50 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(200); } }
    const page = targets.find((t) => t.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });

    let nextId = 1; const pending = new Map(); const listeners = [];
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id && pending.has(msg.id)) { const { ok, fail } = pending.get(msg.id); pending.delete(msg.id); msg.error ? fail(new Error(msg.error.message)) : ok(msg.result); }
      else if (msg.method) listeners.forEach((fn) => fn(msg));
    };
    const send = (method, params = {}) => new Promise((ok, fail) => { const id = nextId++; pending.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const errors = [];
    listeners.push((m) => {
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon|fonts\.g|Rinell-Masango-CV\.pdf/.test(m.params.entry.url || '')) errors.push(`${m.params.entry.text} ${m.params.entry.url || ''}`);
    });
    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
    const viewport = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    const go = async (path) => {
      const loaded = new Promise((ok) => listeners.push(function l(m) { if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(l), 1); ok(); } }));
      await send('Page.navigate', { url: base + path });
      await loaded; await sleep(150);
    };
    const theme = () => evaluate('document.documentElement.dataset.theme');
    const click = (sel) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('missing ${sel}'); el.click(); return true; })()`);
    const clearStorage = () => evaluate('localStorage.clear(); sessionStorage.clear(); true');

    await viewport(1280, 900);
    await go('/');
    await clearStorage();

    // ── Published default ──
    await go('/');
    check('no ?theme and no saved choice → published default (thoughtful)', (await theme()) === 'thoughtful');

    // ── Each theme renders distinctly ──
    const fingerprints = {};
    for (const t of THEMES) {
      await clearStorage();
      await go(`/?theme=${t}`);
      const info = await evaluate(`(() => {
        const h = [...document.querySelectorAll('.hero-headline')].find(e => e.offsetParent !== null);
        const fam = { e: document.querySelector('link[data-theme-family=editorial]').media, c: document.querySelector('link[data-theme-family=classic]').media };
        return { theme: document.documentElement.dataset.theme, headline: h ? h.textContent.trim() : null,
          visibleHeadlines: [...document.querySelectorAll('.hero-headline')].filter(e => e.offsetParent !== null).length,
          font: getComputedStyle(document.querySelector('h1')).fontFamily, bg: getComputedStyle(document.body).backgroundColor,
          heroBg: getComputedStyle(document.getElementById('hero')).backgroundColor, fam,
          order: [...document.querySelector('main').children].filter(e => e.offsetParent !== null || e.id === 'hero').map(e => e.id || e.className.split(' ')[0]).join(','),
          logo: getComputedStyle(document.querySelector('.rtm-letters')).fill };
      })()`);
      fingerprints[t] = `${info.font}|${info.bg}|${info.heroBg}`;
      check(`?theme=${t} applies ${t}`, info.theme === t);
      check(`${t}: exactly one hero headline is visible and it is the right one`, info.visibleHeadlines === 1 && info.headline === HEADLINES[t], JSON.stringify(info.headline));
      check(`${t}: only the ${t === 'classic' ? 'classic' : 'editorial'} stylesheet is active`, t === 'classic' ? info.fam.c === 'all' && info.fam.e === 'not all' : info.fam.e === 'all' && info.fam.c === 'not all');
      if (t === 'classic') {
        check('classic: original section order About → Skills → Courses → Projects → Contact', info.order === 'hero,about,skills,learning,work,contact', info.order);
        check('classic: original near-black background and Syne headline', info.bg === 'rgb(7, 9, 15)' && /Syne/.test(info.font), `${info.bg} ${info.font}`);
        check('classic: RTM letters use the light-blue reversed variant on dark', info.logo === 'rgb(140, 189, 245)', info.logo);
      } else {
        check(`${t}: projects come first, skills section hidden`, info.order.startsWith('hero,detail-strip,work'), info.order);
        check(`${t}: RTM letters are deep navy`, info.logo === 'rgb(18, 52, 91)', info.logo);
      }
      const overflow = {};
      for (const w of [320, 375, 768]) {
        await viewport(w, 760, true); await sleep(100);
        // Page scroll width alone is not enough: Classic sets overflow-x:hidden on <body>, which would hide clipped text.
        overflow[w] = await evaluate(`(() => {
          const vw = document.documentElement.clientWidth;
          const bad = [...document.querySelectorAll('h1, h2, h3, p, a, li, button, input, textarea, label, .hero-headline')]
            .filter(e => e.offsetParent !== null && !e.closest('[aria-hidden="true"], dialog'))
            .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > vw + 1 || r.left < -1); })
            .map(e => e.tagName + '.' + (e.className || '').toString().split(' ')[0] + ':' + Math.round(e.getBoundingClientRect().right));
          return { scroll: document.documentElement.scrollWidth - vw, clipped: bad.slice(0, 5) };
        })()`);
      }
      check(`${t}: no horizontal scrolling or clipped text at 320 / 375 / 768 px`, Object.values(overflow).every((v) => v.scroll <= 0 && v.clipped.length === 0), JSON.stringify(overflow));
      await viewport(1280, 900);
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        for (const [label, w, h, mobile] of [['desktop', 1280, 900, false], ['mobile', 320, 720, true]]) {
          await viewport(w, h, mobile); await sleep(900);
          await evaluate("document.querySelectorAll('.reveal').forEach(e => e.classList.add('visible')); document.querySelectorAll('*').forEach(e => { if (getComputedStyle(e).animationName !== 'none') e.style.animation = 'none'; }); true");
          await sleep(700);
          const height = await evaluate('document.documentElement.scrollHeight');
          const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height, scale: label === 'desktop' ? 0.5 : 1 } });
          writeFileSync(join(SHOTS, `${t}-${label}.png`), Buffer.from(shot.data, 'base64'));
          const top = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
          writeFileSync(join(SHOTS, `${t}-${label}-top.png`), Buffer.from(top.data, 'base64'));
        }
        await viewport(1280, 900);
      }
    }
    check('the four themes look different (font / background / hero)', new Set(Object.values(fingerprints)).size === 4, JSON.stringify(fingerprints));

    // ── Link-opened theme survives navigation to a case study and back ──
    await clearStorage();
    await go('/?theme=classic');
    await go('/projects/tic-tac-toe/');
    check('theme from a ?theme= link persists on a case-study page in the same tab', (await theme()) === 'classic');
    await evaluate("document.querySelector('.back-link').click(); true"); await sleep(600);
    check('…and after following the back link to the home page', (await theme()) === 'classic' && (await evaluate('location.pathname')) === '/');
    check('a link-opened theme is not saved as the visitor’s permanent choice', (await evaluate("localStorage.getItem('rinell-portfolio-theme')")) === null);

    // ── Appearance dialog: choose, persist, keep URL consistent, reset ──
    await clearStorage();
    await go('/');
    await click('#open-studio');
    check('Appearance dialog opens as a modal', await evaluate("document.getElementById('studio-dialog').open && document.querySelectorAll('#studio-dialog input[type=radio]').length === 4"));
    check('the current design is pre-selected in the dialog', await evaluate("document.querySelector('#studio-dialog input[value=thoughtful]').checked"));
    await click('#studio-dialog input[value=modern]');
    check('choosing Modern applies it immediately', (await theme()) === 'modern');
    check('the choice is saved in this browser only (localStorage)', (await evaluate("localStorage.getItem('rinell-portfolio-theme')")) === 'modern');
    check('URL stays clean when it had no ?theme', (await evaluate('location.search')) === '');
    await go('/');
    check('saved choice survives a reload', (await theme()) === 'modern');

    await go('/?theme=creative');
    check('a ?theme= link beats the saved choice', (await theme()) === 'creative');
    await click('#open-studio'); await click('#studio-dialog input[value=classic]');
    check('choosing a design while on a ?theme= link updates the URL to match', (await evaluate('location.search')) === '?theme=classic');
    await go('/?theme=classic');
    check('…so a refresh keeps the chosen design', (await theme()) === 'classic');

    await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: base }).catch(() => {});
    await click('#open-studio'); await click('#studio-dialog [data-copy]'); await sleep(300);
    const status = await evaluate("document.querySelector('.studio-status').textContent");
    check('“Copy link to this design” produces a full URL with the theme', /Link copied: http:\/\/127\.0\.0\.1:\d+\/\?theme=classic/.test(status) || /Copy this link: http/.test(status), status);

    await click('#studio-dialog [data-reset]');
    check('“Use published default” restores the default design', (await theme()) === 'thoughtful');
    check('…removes the saved choice and the ?theme parameter', (await evaluate("localStorage.getItem('rinell-portfolio-theme') === null && sessionStorage.getItem('rinell-portfolio-theme-link') === null && location.search === ''")));
    await evaluate("document.getElementById('studio-dialog').close(); true");

    // ── Recruiter links, XING and CV ──
    await go('/');
    check('XING slots stay hidden while xingUrl is empty', await evaluate("[...document.querySelectorAll('[data-link=xing]')].every(e => e.hidden)"));
    check('CV buttons stay hidden when no PDF is deployed', await evaluate("[...document.querySelectorAll('[data-cv]')].every(e => e.hidden)"));
    check('LinkedIn and GitHub links point at the confirmed profiles', await evaluate(`(() => {
      const a = [...document.querySelectorAll('a[href]')].map(a => a.href);
      return a.includes('https://www.linkedin.com/in/rinell-masango-b408a632a/') && a.includes('https://github.com/T1N3LL');
    })()`));

    await send('Fetch.enable', { patterns: [{ urlPattern: '*Rinell-Masango-CV.pdf*' }] });
    listeners.push((m) => {
      if (m.method === 'Fetch.requestPaused') send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/pdf' }], body: Buffer.from('%PDF-1.4').toString('base64') });
    });
    await go('/'); await sleep(400);
    const cv = await evaluate("(() => { const a = document.querySelector('.hero-actions a[data-cv]'); return { hidden: a.hidden, href: a.getAttribute('href'), download: a.getAttribute('download') }; })()");
    check('CV buttons appear and download once the PDF exists', !cv.hidden && cv.href === 'assets/cv/Rinell-Masango-CV.pdf' && cv.download === 'Rinell-Masango-CV.pdf', JSON.stringify(cv));
    await send('Fetch.disable');

    // ── Mobile menu + keyboard ──
    await viewport(375, 740, true);
    await go('/');
    check('mobile: nav links collapsed behind the Menu button', await evaluate("getComputedStyle(document.querySelector('.nav-links')).display === 'none' && getComputedStyle(document.querySelector('.menu-toggle')).display !== 'none'"));
    check('mobile: Appearance control is visible', await evaluate("document.getElementById('open-studio').getBoundingClientRect().width > 0"));
    await click('.menu-toggle');
    check('mobile: Menu opens the links and sets aria-expanded', await evaluate("getComputedStyle(document.querySelector('.nav-links')).display !== 'none' && document.querySelector('.menu-toggle').getAttribute('aria-expanded') === 'true'"));
    await evaluate("document.querySelector('.nav-links a[href=\"#about\"]').click(); true");
    check('mobile: choosing a link closes the menu', await evaluate("document.querySelector('.menu-toggle').getAttribute('aria-expanded') === 'false'"));
    const touch = await evaluate("[...document.querySelectorAll('.nav-actions button, .hero-actions a:not([hidden]), .hero-social a')].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().height)).filter(h => h < 32)");
    check('mobile: header/hero controls have comfortable touch targets', touch.length === 0, JSON.stringify(touch));
    await viewport(1280, 900);

    await go('/');
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    check('keyboard: first Tab reaches the “Skip to content” link', (await evaluate('document.activeElement.className')) === 'skip-link');

    // ── Reduced motion: Classic content is never left invisible ──
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await go('/?theme=classic');
    check('reduced motion: Classic reveal content is visible without scrolling', await evaluate("[...document.querySelectorAll('.reveal')].every(e => getComputedStyle(e).opacity === '1')"));
    await send('Emulation.setEmulatedMedia', { features: [] });

    // ── Case studies + 404 ──
    for (const slug of ['vulnerability-dashboard', 'tic-tac-toe', 'library-system', 'portfolio']) {
      await go(`/projects/${slug}/`);
      check(`case study /projects/${slug}/ loads with a title and a back link`, await evaluate("!!document.querySelector('main h1') && document.querySelector('.back-link').getAttribute('href') === '../../#work'"));
    }
    const notFound = await fetch(`${base}/no/such/page`);
    check('unknown URLs return the custom 404 page', notFound.status === 404 && /This page doesn't exist/.test(await notFound.text()));

    check('no JavaScript errors on any page', errors.length === 0, errors.join('\n    '));
  } finally {
    try { ws && ws.close(); } catch {}
    proc.kill();
    server.close();
    await sleep(300);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} browser checks passed${SHOTS ? ` · screenshots in ${SHOTS}` : ''}`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
