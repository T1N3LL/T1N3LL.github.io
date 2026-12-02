'use strict';
// Analytics decision logic, privacy guarantees (no third-party requests, no secrets) and legal-page wiring.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFile, execSync } = require('node:child_process');
const analytics = require('../assets/js/analytics.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const config = () => { const window = {}; new Function('window', read('assets/js/site-config.js'))(window); return window.SITE_CONFIG; };
const PAGES = ['index.html', '404.html', 'impressum/index.html', 'datenschutz/index.html',
  ...fs.readdirSync(path.join(ROOT, 'projects')).map((d) => `projects/${d}/index.html`)];

// ── Decision logic ──
const ready = { analytics: { enabled: true, goatcounterCode: 'rinell', requireConsent: true }, legalPagesComplete: true };
const browser = { http: true, optOut: false, consent: null };

test('analytics stay off unless every condition is met', () => {
  const cases = [
    [{ ...ready, analytics: { ...ready.analytics, enabled: false } }, browser, 'disabled'],
    [{ ...ready, analytics: { ...ready.analytics, goatcounterCode: '' } }, browser, 'goatcounterCode'],
    [{ ...ready, analytics: { ...ready.analytics, goatcounterCode: 'Bad Code!' } }, browser, 'goatcounterCode'],
    [{ ...ready, legalPagesComplete: false }, browser, 'legal pages'],
    [ready, { ...browser, http: false }, 'http'],
    [ready, { ...browser, optOut: true }, 'Do Not Track'],
    [ready, { ...browser, consent: 'denied' }, 'declined']
  ];
  for (const [cfg, env, why] of cases) {
    const d = analytics.decide(cfg, env);
    assert.equal(d.state, 'off', JSON.stringify({ cfg, env }));
    assert.match(d.reason, new RegExp(why, 'i'));
  }
});

test('with everything configured, visitors are asked first; consent turns counting on', () => {
  assert.equal(analytics.decide(ready, browser).state, 'ask');
  assert.equal(analytics.decide(ready, { ...browser, consent: 'granted' }).state, 'on');
  assert.equal(analytics.decide({ ...ready, analytics: { ...ready.analytics, requireConsent: false } }, browser).state, 'on');
  assert.equal(analytics.decide({ ...ready, analytics: { ...ready.analytics, requireConsent: false } }, { ...browser, optOut: true }).state, 'off', 'opt-out signals always win');
});

test('page paths are counted without ?theme= or index.html', () => {
  assert.equal(analytics.cleanPath('/'), '/');
  assert.equal(analytics.cleanPath('/index.html'), '/');
  assert.equal(analytics.cleanPath('/projects/tic-tac-toe/'), '/projects/tic-tac-toe/');
  assert.equal(analytics.cleanPath('/projects/tic-tac-toe/index.html'), '/projects/tic-tac-toe/');
});

test('only CV downloads and professional links are tracked as events', () => {
  const e = analytics.eventName;
  assert.equal(e('assets/cv/Rinell-Masango-CV.pdf', true), 'cv-download');
  assert.equal(e('../../assets/cv/Rinell-Masango-CV.pdf', false), 'cv-download');
  assert.equal(e('https://www.linkedin.com/in/rinell-masango-b408a632a/'), 'outbound-linkedin');
  assert.equal(e('https://github.com/T1N3LL'), 'outbound-github');
  assert.equal(e('https://github.com/T1N3LL/Tic-tac-toe'), 'source-tic-tac-toe');
  assert.equal(e('https://www.xing.com/profile/Someone'), 'outbound-xing');
  assert.equal(e('mailto:rinellmasango@gmail.com?subject=x'), 'contact-email');
  assert.equal(e('#work'), null);
  assert.equal(e('projects/tic-tac-toe/'), null);
  assert.equal(e('https://docs.github.com/en/site-policy'), null);
  for (const n of ['cv-download', 'outbound-linkedin', 'source-tic-tac-toe']) assert.notEqual(n[0], '/', 'GoatCounter event names must not start with /');
});

// ── Configuration ──
test('published configuration: analytics off, legal pages not marked complete while drafts remain', () => {
  const cfg = config();
  assert.equal(typeof cfg.analytics, 'object');
  const open = ['impressum/index.html', 'datenschutz/index.html'].some((f) => /data-legal-todo/.test(read(f)));
  if (open) assert.equal(cfg.legalPagesComplete, false, 'legalPagesComplete must stay false while legal pages contain open markers');
  if (cfg.analytics.enabled) {
    assert.match(cfg.analytics.goatcounterCode, /^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/);
    assert.equal(cfg.legalPagesComplete, true);
  }
  assert.ok(!('apiKey' in cfg.analytics) && !/api[_-]?key|token/i.test(JSON.stringify(cfg)), 'site-config.js must never contain an API key');
});

// ── No third parties, no secrets ──
test('every page loads its scripts, styles, fonts and images from this site only', () => {
  for (const f of PAGES) {
    const h = read(f);
    for (const m of h.matchAll(/<(?:script|link|img|source|iframe)\b[^>]*\s(?:src|href)="([^"]+)"/gi)) {
      if (/rel="canonical"/.test(m[0]) || /<a\b/.test(m[0])) continue;
      assert.doesNotMatch(m[1], /^(https?:)?\/\//, `${f} loads a third-party resource: ${m[1]}`);
    }
    assert.doesNotMatch(h, /fonts\.googleapis|fonts\.gstatic|gc\.zgo\.at|goatcounter\.com\/count/, `${f}: third-party service referenced in HTML`);
  }
  const css = fs.readdirSync(path.join(ROOT, 'assets/css'));
  for (const c of css) {
    for (const m of read(`assets/css/${c}`).matchAll(/url\(([^)]+)\)/g)) {
      const u = m[1].replace(/["']/g, '');
      if (u.startsWith('data:')) continue;
      assert.doesNotMatch(u, /^(https?:)?\/\//, `assets/css/${c} loads ${u}`);
      assert.ok(fs.existsSync(path.join(ROOT, 'assets/css', u)), `assets/css/${c}: missing ${u}`);
    }
  }
});

test('no API keys or .env files can be committed', () => {
  const ignore = read('.gitignore');
  for (const p of ['.env', '.env.*', '*.local']) assert.ok(ignore.split(/\r?\n/).includes(p), `.gitignore must contain ${p}`);
  const tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  assert.deepEqual(tracked.filter((f) => /(^|\/)\.env/.test(f)), []);
  const token = /GOATCOUNTER_API_KEY\s*=\s*['"]?[A-Za-z0-9_-]{12,}|Bearer\s+[A-Za-z0-9._-]{20,}/;
  for (const f of tracked.filter((x) => /\.(html|js|mjs|json|css|md)$/.test(x) && fs.existsSync(path.join(ROOT, x)))) {
    assert.doesNotMatch(read(f), token, `${f} looks like it contains an API key`);
  }
});

// ── Legal pages ──
test('every page links to Impressum and Datenschutz, and both pages exist in German and are not indexed', () => {
  for (const f of PAGES) {
    const h = read(f);
    assert.match(h, /<a href="[^"]*impressum\/"[^>]*>Impressum<\/a>/, `${f}: footer link to Impressum`);
    assert.match(h, /<a href="[^"]*datenschutz\/"[^>]*>Datenschutz<\/a>/, `${f}: footer link to Datenschutz`);
    assert.ok(h.indexOf('analytics.js') > h.indexOf('site.js'), `${f}: analytics.js after site.js`);
  }
  for (const f of ['impressum/index.html', 'datenschutz/index.html']) {
    const h = read(f);
    // The legal text itself is German and authoritative; the page chrome follows the visitor's language.
    assert.match(h, /<article lang="de">/);
    assert.match(h, /<html lang="en"/);
    assert.match(h, /<meta name="robots" content="noindex">/);
  }
  assert.match(read('datenschutz/index.html'), /data-analytics-settings/, 'privacy page lets visitors change their statistics choice');
});

test('legal drafts never invent an address', () => {
  for (const f of ['impressum/index.html', 'datenschutz/index.html']) {
    const address = read(f).match(/<address>[\s\S]*?<\/address>/g) || [];
    for (const a of address) assert.doesNotMatch(a.replace(/<mark[\s\S]*?<\/mark>/g, ''), /\d{5}|straße|str\.|weg \d/i, `${f}: an address must come from the owner`);
  }
});

// ── 7-day report against a mock GoatCounter API ──
test('npm run stats asks GoatCounter for the last 7 days with the key from the environment, and never prints the key', async () => {
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push({ url: req.url, auth: req.headers.authorization });
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/api/v0/stats/total')) return res.end(JSON.stringify({ total: 42, total_events: 7 }));
    if (req.url.startsWith('/api/v0/stats/hits')) return res.end(JSON.stringify({ hits: [
      { path: '/', count: 30, event: false }, { path: '/projects/tic-tac-toe/', count: 12, event: false }, { path: 'cv-download', count: 5, event: true }
    ], more: false }));
    res.statusCode = 404; res.end('{}');
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const KEY = 'test-key-not-real-0123456789';
  const out = await new Promise((ok) => execFile(process.execPath, ['scripts/analytics-report.mjs'], {
    cwd: ROOT, env: { ...process.env, GOATCOUNTER_API_KEY: KEY, GOATCOUNTER_CODE: 'demo', GOATCOUNTER_API_BASE: `http://127.0.0.1:${server.address().port}/api/v0` }
  }, (err, stdout, stderr) => ok({ err, stdout, stderr })));
  server.close();
  assert.equal(out.err, null, out.stderr);
  assert.match(out.stdout, /last 7 days/);
  assert.match(out.stdout, /Total pageviews: 42/);
  assert.match(out.stdout, /\/projects\/tic-tac-toe\/\s+12/);
  assert.match(out.stdout, /cv-download\s+5/);
  assert.doesNotMatch(out.stdout + out.stderr, new RegExp(KEY));
  assert.ok(seen.every((r) => r.auth === `Bearer ${KEY}`));
  const q = new URL(seen.find((r) => r.url.startsWith('/api/v0/stats/hits')).url, 'http://x').searchParams;
  const start = new Date(q.get('start')), end = new Date(q.get('end'));
  assert.equal((end - start) / 3600e3, 7 * 24, 'range is exactly 7 days');
  assert.equal(end.getUTCMinutes() + end.getUTCSeconds(), 0, 'rounded to the hour as the API asks');
});

test('npm run stats refuses to run without a key and explains where to put it', async () => {
  const env = { ...process.env, GOATCOUNTER_CODE: 'demo' };
  delete env.GOATCOUNTER_API_KEY;
  const out = await new Promise((ok) => execFile(process.execPath, ['scripts/analytics-report.mjs'], { cwd: ROOT, env }, (err, stdout, stderr) => ok({ code: err && err.code, stderr })));
  if (fs.existsSync(path.join(ROOT, '.env.local'))) return; // owner has a real local key; skip
  assert.equal(out.code, 2);
  assert.match(out.stderr, /GOATCOUNTER_API_KEY/);
});

// ── Academic content and private documents ──
test('academic figures are dated and never claim a finished degree', () => {
  const home = read('index.html');
  assert.match(home, /data-academic-asof="\d{4}-\d{2}"/, 'academic record carries an as-of date');
  assert.match(home, /as of [A-Z][a-z]+ \d{4}/, 'visible "as of" wording next to changeable figures');
  assert.match(home, /in progress/, 'degree is described as in progress');
  assert.doesNotMatch(home, /\b(graduated|graduate of|B\.?Sc\.? completed|degree completed)\b/i);
});

test('no student identifiers, birth dates or official transcripts are published', () => {
  for (const f of PAGES) assert.doesNotMatch(read(f), /Matrikel|matriculation number|student (id|number)|date of birth|Geburtsdatum/i, f);
  const tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split('\n');
  const docs = tracked.filter((f) => /transcript|abschluss|zeugnis|resume_\d{4}|^private\//i.test(f));
  assert.deepEqual(docs, [], 'private documents must not be tracked by git');
});

test('statistics can only be switched on once the privacy page describes them', () => {
  if (config().analytics.enabled) assert.match(read('datenschutz/index.html'), /GoatCounter/, 'describe GoatCounter on the privacy page before enabling it');
  else assert.match(read('datenschutz/index.html'), /keine Besucherstatistik/, 'privacy page says that no statistics are collected');
});
