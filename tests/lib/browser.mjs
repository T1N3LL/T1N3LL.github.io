// Minimal headless Chrome/Edge driver over the DevTools protocol (no npm dependencies).
// Shared by tests/browser-smoke.mjs and scripts/screenshots.mjs.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../scripts/serve.mjs';
import { decodePng, looksTiled, rowDiff } from './png.mjs';

const CANDIDATES = [
  process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * options.github: how requests to GitHub's API are handled (the real API is never called by tests).
 *   'block'   (default) the request fails → "More from GitHub" shows its note and profile link
 *   'fixture' answered with tests/fixtures/github-repos.json → four real-looking cards, for layout/contrast checks
 *             (uses the Fetch domain: not for scripts that call Fetch.enable themselves)
 */
export async function launch({ github = 'block' } = {}) {
  const browserPath = CANDIDATES.find((p) => existsSync(p));
  if (!browserPath) throw Object.assign(new Error('No Chrome/Edge found — set BROWSER=/path/to/browser.'), { code: 'NO_BROWSER' });

  const server = await startServer(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const profile = mkdtempSync(join(tmpdir(), 'portfolio-browser-'));
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(browserPath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

  let targets;
  for (let i = 0; i < 50 && !targets; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(200); }
  }
  if (!targets) throw new Error('Browser did not start');
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });

  let nextId = 1;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { ok, fail } = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? fail(new Error(msg.error.message)) : ok(msg.result);
    } else if (msg.method) listeners.forEach((fn) => fn(msg));
  };
  const send = (method, params = {}) => new Promise((ok, fail) => {
    const id = nextId++; pending.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  // Tests never call the real GitHub API (repeatable results, no rate limit). tests/data-browser.mjs lifts the block
  // and answers each scenario itself.
  await send('Network.enable');
  if (github === 'fixture') {
    const fixture = Buffer.from(JSON.stringify(JSON.parse(readFileSync(new URL('../fixtures/github-repos.json', import.meta.url), 'utf8')).repositories)).toString('base64');
    await send('Fetch.enable', { patterns: [{ urlPattern: '*api.github.com*' }] });
    listeners.push((m) => {
      if (m.method !== 'Fetch.requestPaused') return;
      send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, body: fixture,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }] });
    });
  } else {
    await send('Network.setBlockedURLs', { urls: ['*api.github.com*'] });
  }

  const b = {
    base, send, evaluate, listeners,
    on(fn) { listeners.push(fn); },
    viewport: (width, height, mobile = false) => { b.view = { width, height, mobile }; return send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }); },
    async go(path) {
      const loaded = new Promise((ok) => listeners.push(function l(m) {
        if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(l), 1); ok(); }
      }));
      await send('Page.navigate', { url: base + path });
      await loaded;
      await evaluate('document.fonts ? document.fonts.ready.then(() => true) : true');
      await sleep(150);
    },
    theme: () => evaluate('document.documentElement.dataset.theme'),
    click: (sel) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('missing ${sel}'); el.click(); return true; })()`),
    clearStorage: () => evaluate('localStorage.clear(); sessionStorage.clear(); true'),
    /** Freeze entrance animations and show scroll-reveal content so captures are deterministic. */
    settle: () => evaluate(`(async () => {
      await Promise.all([...document.images].map(i => { i.loading = 'eager'; return i.decode().catch(() => {}); }));
      document.querySelectorAll('.reveal').forEach(e => e.classList.add('visible'));
      // Content drawn from data files: wait for the courses, and bring "More from GitHub" into view so it loads too.
      const wait = async (done) => { for (let i = 0; i < 60 && !done(); i++) await new Promise(r => setTimeout(r, 100)); };
      if (window.PortfolioAcademic) await wait(() => window.PortfolioAcademic.status !== 'loading');
      const gh = document.querySelector('[data-github-projects]');
      if (gh && window.PortfolioGitHub) {
        gh.scrollIntoView({ block: 'center', behavior: 'instant' });
        await wait(() => !/^(waiting|loading)$/.test(window.PortfolioGitHub.status));
        window.scrollTo({ top: 0, behavior: 'instant' });
        await new Promise(r => setTimeout(r, 120));
      }
      const s = document.createElement('style'); s.dataset.settle = '';
      s.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
      document.head.appendChild(s); return true; })()`),
    async screenshot({ fullPage = false, width, height } = {}) {
      if (!fullPage) {
        const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
        return Buffer.from(shot.data, 'base64');
      }
      // Full page: headless Chrome's captureBeyondViewport occasionally returns a tiled image (the first screen repeated).
      // Verify every capture against a normal viewport capture further down the page, and retry if they disagree.
      const h = await evaluate('Math.ceil(document.documentElement.scrollHeight)');
      const vh = (b.view && b.view.height) || 900;
      for (let attempt = 1; attempt <= 3; attempt++) {
        if (b.view) await send('Emulation.setDeviceMetricsOverride', { width: b.view.width, height: b.view.height, deviceScaleFactor: 1, mobile: b.view.mobile });
        await evaluate('window.scrollTo(0, 0); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
        const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: h, scale: 1 } });
        const buf = Buffer.from(shot.data, 'base64');
        const full = decodePng(buf);
        let ok = full.height === h && !looksTiled(full);
        if (ok && h > vh * 1.5) {
          const y = Math.floor((h - vh) / 2);
          const at = await evaluate(`window.scrollTo(0, ${y}); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(Math.round(scrollY)))))`);
          const ref = decodePng(Buffer.from((await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: at, width, height: vh, scale: 1 } })).data, 'base64'));
          await evaluate('window.scrollTo(0, 0); true');
          // Compare a band in the middle of the screen (clear of sticky headers and fixed bottom elements).
          const top = Math.floor(vh * 0.3), rows = Math.floor(vh * 0.3);
          ok = rowDiff(full, at + top, ref, top, rows) < 4;
        }
        if (ok) return buf;
        await sleep(300);
      }
      throw new Error('full-page screenshot kept coming back tiled or inconsistent after 3 attempts');
    },
    async close() {
      try { ws.close(); } catch {}
      proc.kill(); server.close();
      await sleep(300);
      try { rmSync(profile, { recursive: true, force: true }); } catch {}
    }
  };
  return b;
}
