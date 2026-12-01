// Screenshot package for visual review: every theme at 1440 / 390 / 320 px.
//   npm run screenshots                 → writes qa-screenshots/ (git-ignored) with an index.html contact sheet
//   npm run screenshots -- out/dir      → custom output folder
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch, sleep } from '../tests/lib/browser.mjs';

const OUT = resolve(process.argv[2] || 'qa-screenshots');
const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const WIDTHS = [
  { w: 1440, h: 900, mobile: false, label: 'Desktop 1440px' },
  { w: 390, h: 844, mobile: true, label: 'Mobile 390px' },
  { w: 320, h: 640, mobile: true, label: 'Small mobile 320px' }
];
const PAGES = [
  ['/projects/vulnerability-dashboard/', 'case-vulnerability-dashboard', 'Case study — vulnerability-dashboard'],
  ['/projects/tic-tac-toe/', 'case-tic-tac-toe', 'Case study — tic-tac-toe'],
  ['/impressum/', 'legal-impressum', 'Impressum (draft)'],
  ['/datenschutz/', 'legal-datenschutz', 'Datenschutzerklärung (draft)']
];
// For one preview capture only: pretend statistics are fully configured so the consent prompt is visible.
const PREVIEW_CONFIG = readFileSync('assets/js/site-config.js', 'utf8') +
  "\n;window.SITE_CONFIG.legalPagesComplete = true; window.SITE_CONFIG.analytics = { enabled: true, goatcounterCode: 'preview', requireConsent: true };";

rmSync(OUT, { recursive: true, force: true });
const b = await launch();
const shots = [];
const save = (theme, name, buf, meta) => {
  mkdirSync(join(OUT, theme), { recursive: true });
  const file = `${theme}/${name}.png`;
  writeFileSync(join(OUT, file), buf);
  shots.push({ theme, file, ...meta });
  process.stdout.write('.');
};

try {
  for (const t of THEMES) {
    for (const { w, h, mobile, label } of WIDTHS) {
      await b.viewport(w, h, mobile);
      await b.clearStorage().catch(() => {});

      await b.go(`/?theme=${t}`); await b.settle(); await sleep(250);
      save(t, `${w}-home-first-screen`, await b.screenshot({ width: w, height: h }), { w, label, view: 'Home — first screen' });
      save(t, `${w}-home-full`, await b.screenshot({ fullPage: true, width: w }), { w, label, view: 'Home — full page' });

      await b.click('#open-studio'); await sleep(200);
      save(t, `${w}-appearance-dialog`, await b.screenshot({ width: w, height: h }), { w, label, view: 'Appearance dialog' });
      await b.evaluate("document.getElementById('studio-dialog').close(); true");

      if (mobile) {
        await b.evaluate('scrollTo(0,0); true');
        await b.click('.menu-toggle'); await sleep(150);
        save(t, `${w}-mobile-menu`, await b.screenshot({ width: w, height: h }), { w, label, view: 'Mobile menu open' });
      }

      for (const [path, name, view] of PAGES) {
        await b.go(`${path}?theme=${t}`); await b.settle(); await sleep(250);
        save(t, `${w}-${name}`, await b.screenshot({ fullPage: true, width: w }), { w, label, view });
      }

      // Consent prompt preview (statistics are NOT active on the real site; the config is simulated for this capture).
      await b.send('Fetch.enable', { patterns: [{ urlPattern: '*/assets/js/site-config.js' }] });
      const onPause = (m) => { if (m.method === 'Fetch.requestPaused') b.send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: Buffer.from(PREVIEW_CONFIG).toString('base64') }); };
      b.on(onPause);
      await b.clearStorage().catch(() => {});
      await b.go(`/?theme=${t}`); await b.settle(); await sleep(250);
      save(t, `${w}-consent-prompt-preview`, await b.screenshot({ width: w, height: h }), { w, label, view: 'Consent prompt (preview — statistics not active)' });
      b.listeners.splice(b.listeners.indexOf(onPause), 1);
      await b.send('Fetch.disable');
      await b.clearStorage().catch(() => {});
    }
  }

  // ── Languages: every language in every design (phone), plus desktop, dialog, case study and legal page per language ──
  const LANGS = ['en', 'de', 'sn', 'fr', 'es'];
  const LANG_NAMES = { en: 'English', de: 'Deutsch', sn: 'ChiShona', fr: 'Français', es: 'Español' };
  for (const [i, lang] of LANGS.entries()) {
    const save2 = (name, buf, meta) => save(`lang-${lang}`, name, buf, { lang, ...meta });
    for (const t of THEMES) {
      await b.viewport(390, 844, true); await b.clearStorage().catch(() => {});
      await b.go(`/?theme=${t}&lang=${lang}`); await b.settle(); await sleep(300);
      save2(`390-${t}-home-first-screen`, await b.screenshot({ width: 390, height: 844 }), { w: 390, view: `${t} · home, first screen (phone)` });
    }
    const t = THEMES[i % THEMES.length], t2 = THEMES[(i + 1) % THEMES.length];
    await b.viewport(1440, 900); await b.clearStorage().catch(() => {});
    await b.go(`/?theme=${t}&lang=${lang}`); await b.settle(); await sleep(300);
    save2(`1440-${t}-home-full`, await b.screenshot({ fullPage: true, width: 1440 }), { w: 1440, view: `${t} · home, full page (desktop)` });
    await b.viewport(320, 640, true);
    await b.go(`/?theme=${t2}&lang=${lang}`); await b.settle(); await sleep(300);
    await b.click('#open-language'); await sleep(250);
    save2(`320-${t2}-language-dialog`, await b.screenshot({ width: 320, height: 640 }), { w: 320, view: `${t2} · appearance & language dialog (320px)` });
    await b.evaluate("document.getElementById('studio-dialog').close(); true");
    await b.evaluate('scrollTo(0,0); true'); await b.click('.menu-toggle'); await sleep(150);
    save2(`320-${t2}-mobile-menu`, await b.screenshot({ width: 320, height: 640 }), { w: 320, view: `${t2} · mobile menu (320px)` });
    await b.viewport(390, 844, true);
    await b.go(`/projects/vulnerability-dashboard/?theme=${t2}&lang=${lang}`); await b.settle(); await sleep(300);
    save2(`390-${t2}-case-vulnerability-dashboard`, await b.screenshot({ fullPage: true, width: 390 }), { w: 390, view: `${t2} · case study (phone)` });
    await b.viewport(1440, 900);
    await b.go(`/impressum/?theme=${t}&lang=${lang}`); await b.settle(); await sleep(300);
    save2(`1440-${t}-legal-impressum`, await b.screenshot({ width: 1440, height: 900 }), { w: 1440, view: `${t} · Impressum (German legal text)` });
  }
  await b.clearStorage().catch(() => {});
} finally {
  await b.close();
}

const langRows = ['en', 'de', 'sn', 'fr', 'es'].map((l) => `<section><h2>Language: ${{ en: 'English', de: 'Deutsch', sn: 'ChiShona', fr: 'Français', es: 'Español' }[l]} (${l})</h2><div class="row">${shots.filter((s) => s.lang === l).map((s) =>
  `<figure><a href="${s.file}"><img src="${s.file}" alt="${l} · ${s.view}" loading="lazy" style="max-width:${Math.min(s.w, 360)}px"></a><figcaption>${s.view}</figcaption></figure>`).join('')}</div></section>`).join('');
const rows = THEMES.map((t) => `<section><h2>${t[0].toUpperCase() + t.slice(1)}</h2>${WIDTHS.map(({ w, label }) =>
  `<h3>${label}</h3><div class="row">${shots.filter((s) => s.theme === t && s.w === w && !s.lang).map((s) =>
    `<figure><a href="${s.file}"><img src="${s.file}" alt="${t} · ${s.view} · ${w}px" loading="lazy" style="max-width:${Math.min(w, 360)}px"></a><figcaption>${s.view}</figcaption></figure>`).join('')}</div>`).join('')}</section>`).join('');
writeFileSync(join(OUT, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Portfolio screenshots</title>
<style>body{font:14px system-ui,sans-serif;margin:24px;background:#eee;color:#222}h2{margin-top:48px;border-bottom:2px solid #333}
.row{display:flex;gap:16px;align-items:flex-start;overflow-x:auto;padding-bottom:12px}figure{margin:0;flex:none}
img{display:block;width:100%;border:1px solid #bbb;background:#fff}figcaption{margin-top:4px;font-size:12px;color:#555}</style>
<h1>Portfolio screenshots — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}</h1>
<p>Captured in headless ${process.env.BROWSER ? 'browser' : 'Chrome/Edge'} from the local feature branch. Click any image for full size. Entrance animations are frozen and scroll-reveal content is shown so full-page captures are complete.</p><p><a href="#languages">Jump to the language screenshots</a></p>${rows}<h1 id="languages">Languages</h1>${langRows}`);
console.log(`\n${shots.length} screenshots → ${join(OUT, 'index.html')}`);
