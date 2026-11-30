// Minimal headless Chrome/Edge driver over the DevTools protocol (no npm dependencies).
// Shared by tests/browser-smoke.mjs and scripts/screenshots.mjs.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../scripts/serve.mjs';

const CANDIDATES = [
  process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch() {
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

  const b = {
    base, send, evaluate, listeners,
    on(fn) { listeners.push(fn); },
    viewport: (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }),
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
      const s = document.createElement('style'); s.dataset.settle = '';
      s.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
      document.head.appendChild(s); return true; })()`),
    async screenshot({ fullPage = false, width, height } = {}) {
      const h = fullPage ? await evaluate('Math.ceil(document.documentElement.scrollHeight)') : height;
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: fullPage, clip: { x: 0, y: 0, width, height: h, scale: 1 } });
      return Buffer.from(shot.data, 'base64');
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
