// Real-browser smoke test (no npm dependencies). Drives a local Chrome/Edge over the DevTools protocol.
//   npm run test:browser                  → run checks
//   SCREENSHOTS=some/dir npm run test:browser   → also save desktop + 320px screenshots of every theme
// Set BROWSER=/path/to/chrome if Chrome/Edge is not found automatically.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sleep } from './lib/browser.mjs';

const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const HEADLINES = {
  thoughtful: "Hi, I'm Rinell.I make softwarefeel human.",
  modern: 'Thoughtfulsoftware.Clear engineering.',
  creative: 'Curiosity,code & a littleimagination.',
  classic: 'Buildingsoftwarethat matters.'
};
const SHOTS = process.env.SCREENSHOTS || '';

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? '✔' : '✖'} ${name}${!ok && detail ? `\n    ${detail}` : ''}`);
}

async function main() {
  let b;
  try { b = await launch(); } catch (e) { if (e.code === 'NO_BROWSER') { console.log(e.message + ' Skipping browser tests.'); process.exit(2); } throw e; }
  const { base, send, evaluate, viewport, go, theme, click, clearStorage, listeners } = b;
  try {
    const errors = [];
    listeners.push((m) => {
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon|fonts\.g|Rinell-Masango-CV\.pdf/.test(m.params.entry.url || '')) errors.push(`${m.params.entry.text} ${m.params.entry.url || ''}`);
    });

    await viewport(1280, 900);
    await go('/');
    await clearStorage();

    // ── Published default ──
    await go('/');
    check('no ?theme and no saved choice → published default (modern)', (await theme()) === 'modern');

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
    check('Appearance dialog opens as a modal', await evaluate("document.getElementById('studio-dialog').open && document.querySelectorAll('#studio-dialog input[name=portfolio-theme]').length === 4 && document.querySelectorAll('#studio-dialog input[name=portfolio-language]').length === 5"));
    check('the current design is pre-selected in the dialog', await evaluate("document.querySelector('#studio-dialog input[value=modern]').checked"));
    await click('#studio-dialog input[value=thoughtful]');
    check('choosing Thoughtful applies it immediately', (await theme()) === 'thoughtful');
    check('the choice is saved in this browser only (localStorage)', (await evaluate("localStorage.getItem('rinell-portfolio-theme')")) === 'thoughtful');
    check('URL stays clean when it had no ?theme', (await evaluate('location.search')) === '');
    await go('/');
    check('saved choice survives a reload (not replaced by the Modern default)', (await theme()) === 'thoughtful');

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
    check('“Use published default” restores the default design', (await theme()) === 'modern');
    check('…removes the saved choice and the ?theme parameter', (await evaluate("localStorage.getItem('rinell-portfolio-theme') === null && sessionStorage.getItem('rinell-portfolio-theme-link') === null && location.search === ''")));
    await evaluate("document.getElementById('studio-dialog').close(); true");

    // ── Recruiter links, XING and CV ──
    // The CV request is answered here, so both cases are tested whether or not assets/cv/ currently holds a PDF.
    let cvDeployed = false;
    await send('Fetch.enable', { patterns: [{ urlPattern: '*Rinell-Masango-CV.pdf*' }] });
    listeners.push((m) => {
      if (m.method !== 'Fetch.requestPaused') return;
      if (cvDeployed) send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/pdf' }], body: Buffer.from('%PDF-1.4').toString('base64') });
      else send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 404, responseHeaders: [{ name: 'Content-Type', value: 'text/html' }], body: Buffer.from('Not found').toString('base64') });
    });
    await go('/'); await sleep(400);
    check('XING slots stay hidden while xingUrl is empty', await evaluate("[...document.querySelectorAll('[data-link=xing]')].every(e => e.hidden)"));
    check('CV buttons stay hidden when no PDF is deployed', await evaluate("[...document.querySelectorAll('[data-cv]')].every(e => e.hidden)"));
    check('LinkedIn and GitHub links point at the confirmed profiles', await evaluate(`(() => {
      const a = [...document.querySelectorAll('a[href]')].map(a => a.href);
      return a.includes('https://www.linkedin.com/in/rinell-masango-b408a632a/') && a.includes('https://github.com/T1N3LL');
    })()`));

    cvDeployed = true;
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

    // ── Phase 2A: distinct compositions, menu icon, real case-study media ──
    for (const [t, sel] of [['thoughtful', '.hero-art'], ['modern', '.hero-spec'], ['creative', '.hero-stickers'], ['classic', '.hero-glow']]) {
      await go('/?theme=' + t);
      const vis = await evaluate(`['.hero-art', '.hero-spec', '.hero-stickers', '.hero-glow'].filter(s => { const e = document.querySelector(s); return e && getComputedStyle(e).display !== 'none'; })`);
      check(`${t}: hero uses its own composition (${sel})`, vis.length === 1 && vis[0] === sel, JSON.stringify(vis));
    }
    await viewport(375, 740, true); await go('/');
    const icon = async () => evaluate("[...document.querySelectorAll('.menu-toggle path')].map(p => getComputedStyle(p).display).join(',')");
    const closed = await icon(); await click('.menu-toggle'); const opened = await icon();
    check('mobile menu button switches between hamburger and close icon', closed === 'inline,none' && opened === 'none,inline', closed + ' / ' + opened);
    await viewport(1280, 900);
    for (const slug of ['vulnerability-dashboard', 'tic-tac-toe']) {
      await go('/projects/' + slug + '/');
      const imgs = await evaluate(`Promise.all([...document.querySelectorAll('main img')].map(i => { i.loading = 'eager'; return i.decode().then(() => ({ ok: i.naturalWidth > 0, alt: (i.getAttribute('alt') || '').length, w: i.getAttribute('width') }), () => ({ ok: false })); }))`);
      check(`/projects/${slug}/: ${imgs.length} real screenshots load, with alt text and reserved size`, imgs.length >= 3 && imgs.every(i => i.ok && i.alt > 20 && i.w), JSON.stringify(imgs));
    }

    check('no JavaScript errors on any page', errors.length === 0, errors.join('\n    '));
  } finally {
    await b.close();
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} browser checks passed${SHOTS ? ` · screenshots in ${SHOTS}` : ''}`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
