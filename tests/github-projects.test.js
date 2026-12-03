'use strict';
// "More from GitHub" (assets/js/github-projects.js): eligibility, ranking, weekly rotation, safe card data.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../assets/js/github-projects.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const window = {};
new Function('window', read('assets/js/site-config.js'))(window);
const S = G.settings(window.SITE_CONFIG);

let n = 0;
/** A public, eligible repository unless overridden. */
const repo = (extra = {}) => Object.assign({
  name: 'repo-' + (++n), owner: { login: 'T1N3LL' }, private: false, visibility: 'public', archived: false, disabled: false, fork: false,
  size: 40, description: 'A small project with a real description', language: 'Java', topics: [], stargazers_count: 0,
  pushed_at: '2026-01-01T10:00:00Z'
}, extra);
const MON = new Date('2026-11-30T00:00:00Z'); // a Monday
const names = (list) => list.map((r) => r.name);

// ── Eligibility ──
test('only owned, public, active, non-fork repositories are eligible; featured case studies, the portfolio and opted-out ones are not', () => {
  const reason = (extra) => G.exclusionReason(repo(extra), S);
  assert.equal(reason({}), null);
  assert.equal(reason({ fork: true }), 'fork');
  assert.equal(reason({ archived: true }), 'archived');
  assert.equal(reason({ disabled: true }), 'disabled');
  assert.equal(reason({ private: true }), 'not public');
  assert.equal(reason({ visibility: 'internal' }), 'not public');
  assert.equal(reason({ owner: { login: 'someone-else' } }), 'not owned by T1N3LL');
  assert.equal(reason({ size: 0 }), 'empty');
  assert.equal(reason({ name: 'T1N3LL.github.io' }), 'the portfolio itself');
  assert.equal(reason({ name: 'tic-tac-toe' }), 'already a featured case study', 'featured names match regardless of case');
  assert.equal(reason({ topics: ['java', 'Portfolio-Hide'] }), 'hidden with the topic "portfolio-hide"');
  assert.equal(reason({ name: '../evil' }), 'unexpected name');
  assert.equal(G.exclusionReason(null, S), 'not a repository');
  assert.equal(G.exclusionReason(repo({ fork: true }), Object.assign({}, S, { includeForks: true })), null, 'forks can be allowed in site-config.js');
});

test('every repository linked from a case study is listed in featuredRepos, so it is never repeated below', () => {
  const linked = new Set();
  for (const d of fs.readdirSync(path.join(ROOT, 'projects'))) {
    for (const m of read(`projects/${d}/index.html`).matchAll(/https:\/\/github\.com\/T1N3LL\/([A-Za-z0-9._-]+)/g)) linked.add(m[1].toLowerCase());
  }
  const featured = S.featuredRepos.map((r) => r.toLowerCase());
  for (const r of linked) assert.ok(featured.includes(r) || r === 't1n3ll.github.io', `${r} is a case study but not in github.featuredRepos`);
});

// ── Ranking ──
test('ranking: described repositories with a language first, then most recent push, then stars, then name — never size', () => {
  const list = [
    repo({ name: 'old-starred', pushed_at: '2025-01-01T00:00:00Z', stargazers_count: 50 }),
    repo({ name: 'newest', pushed_at: '2026-06-01T00:00:00Z' }),
    repo({ name: 'no-description', description: null, pushed_at: '2026-12-01T00:00:00Z' }),
    repo({ name: 'no-language', language: null, pushed_at: '2026-12-01T00:00:00Z' }),
    repo({ name: 'same-day-b', pushed_at: '2026-03-01T08:00:00Z', stargazers_count: 1 }),
    repo({ name: 'same-day-a', pushed_at: '2026-03-01T20:00:00Z', stargazers_count: 1 }),
    repo({ name: 'same-day-starred', pushed_at: '2026-03-01T01:00:00Z', stargazers_count: 3 }),
    repo({ name: 'huge', pushed_at: '2024-01-01T00:00:00Z', size: 999999 })
  ];
  assert.deepEqual(names(G.rank(list, S)), ['newest', 'same-day-starred', 'same-day-a', 'same-day-b', 'old-starred', 'huge', 'no-description', 'no-language']);
});

test('a description equal to the name or only a few characters does not count as meaningful', () => {
  const ranked = G.rank([repo({ name: 'echo', description: 'echo', pushed_at: '2026-12-01T00:00:00Z' }), repo({ name: 'short', description: 'todo', pushed_at: '2026-11-01T00:00:00Z' }), repo({ name: 'good', pushed_at: '2025-01-01T00:00:00Z' })], S);
  assert.deepEqual(names(ranked), ['good', 'echo', 'short']);
});

// ── Weekly rotation ──
const pool = Array.from({ length: 10 }, (_, i) => repo({ name: 'p' + i, pushed_at: new Date(Date.UTC(2026, 5, 30 - i)).toISOString() }));

test('rotation is stable for the whole week (Monday 00:00 to Sunday 23:59 UTC) and identical for every visitor', () => {
  const ranked = G.rank(pool, S);
  const monday = names(G.pickForWeek(ranked, S, MON));
  const sunday = names(G.pickForWeek(ranked, S, new Date('2026-12-06T23:59:59Z')));
  assert.deepEqual(monday, sunday);
  assert.deepEqual(names(G.pickForWeek(G.rank(pool.slice().reverse(), S), S, MON)), monday, 'input order does not matter');
  assert.equal(G.weekNumber(MON), G.weekNumber(new Date('2026-12-06T23:59:59Z')));
  assert.equal(G.weekNumber(new Date('2026-12-07T00:00:00Z')), G.weekNumber(MON) + 1);
});

test('rotation: the newest repository is always shown; the other places change weekly and cycle through the whole pool', () => {
  const ranked = G.rank(pool, S);
  const seen = new Set();
  let previous = null, changed = 0;
  for (let w = 0; w < 7; w++) {
    const pick = names(G.pickForWeek(ranked, S, new Date(MON.getTime() + w * 7 * 864e5)));
    assert.equal(pick.length, S.show);
    assert.equal(pick[0], 'p0', 'most recently pushed stays first');
    assert.equal(new Set(pick).size, pick.length, 'no repository twice');
    pick.forEach((p) => seen.add(p));
    if (previous && previous.join() !== pick.join()) changed++;
    previous = pick;
  }
  assert.ok(changed >= 5, 'the selection changes from week to week');
  assert.deepEqual([...seen].sort(), names(ranked.slice(0, S.poolSize)).sort(), 'every repository in the pool gets its turn');
  for (const r of ranked.slice(S.poolSize)) assert.ok(!seen.has(r.name), 'outside the pool: not shown');
});

test('a newly created repository enters the candidate pool and is shown first, without any change to the portfolio', () => {
  const fresh = repo({ name: 'brand-new', pushed_at: '2026-12-01T09:00:00Z' });
  const pick = G.select(pool.concat(fresh), S, MON);
  assert.equal(pick[0].name, 'brand-new');
});

test('fewer eligible repositories than places, or none at all, is fine', () => {
  assert.deepEqual(G.select(pool.slice(0, 2), S, MON).map((c) => c.name), ['p0', 'p1']);
  assert.deepEqual(G.select([], S, MON), []);
  assert.deepEqual(G.select(null, S, MON), []);
  assert.deepEqual(G.select({ message: 'API rate limit exceeded' }, S, MON), []);
  assert.deepEqual(G.select([repo({ fork: true }), repo({ archived: true })], S, MON), []);
});

// ── Safe card data ──
test('cards hold plain text only: HTML stays text, control and direction-override characters are removed, length is capped', () => {
  const c = G.card(repo({ name: 'x', description: '<img src=x onerror=alert(1)>‮txt.exe\u0000 more   space', language: '<b>Java</b>' }), S);
  assert.equal(c.description, '<img src=x onerror=alert(1)> txt.exe more space', 'kept as literal text; the page inserts it with textContent');
  assert.equal(c.language, '<b>Java</b>');
  const long = G.card(repo({ description: 'word '.repeat(100) }), S).description;
  assert.ok(long.length <= 180 && long.endsWith('…'));
  assert.equal(G.card(repo({ description: null, language: null }), S).description, '');
  assert.equal(G.card(repo({ description: null, language: null }), S).language, '');
});

test('links are built from the validated owner and name, never taken from the API response', () => {
  const c = G.card(repo({ name: 'CLI-password-generator', html_url: 'javascript:alert(1)' }), S);
  assert.equal(c.url, 'https://github.com/T1N3LL/CLI-password-generator');
});

test('the browser code never inserts remote text as HTML', () => {
  const browserPart = read('assets/js/github-projects.js').split('// ── Browser')[1];
  assert.doesNotMatch(browserPart, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
});

// ── Settings and saved snapshot ──
test('settings: sensible defaults and limits', () => {
  assert.deepEqual([S.user, S.show, S.poolSize, S.hideTopic], ['T1N3LL', 4, 8, 'portfolio-hide']);
  const odd = G.settings({ github: { show: 50, poolSize: 1 } });
  assert.equal(odd.show, 6);
  assert.equal(odd.poolSize, 6, 'the pool is never smaller than the number shown');
  assert.equal(G.settings({}).user, 'T1N3LL');
});

test('the real repository list (test fixture): case studies, fork and portfolio excluded; a full weekly selection', () => {
  const repos = JSON.parse(read('tests/fixtures/github-repos.json')).repositories;
  const pick = G.select(repos, S, MON).map((c) => c.name);
  assert.equal(pick.length, S.show);
  for (const r of ['vulnerability-dashboard', 'Tic-tac-toe', 'LIbrarySystem-inheritance-polymorphism', 'T1N3LL.github.io', 'juice-shop']) assert.ok(!pick.includes(r), r);
});

test('opting out with the topic takes effect on the next live list (no saved copy can keep showing it)', () => {
  const repos = JSON.parse(read('tests/fixtures/github-repos.json')).repositories;
  const first = G.select(repos, S, MON)[0].name;
  const hidden = repos.map((r) => (r.name === first ? Object.assign({}, r, { topics: ['portfolio-hide'] }) : r));
  assert.ok(!G.select(hidden, S, MON).some((c) => c.name === first));
  assert.ok(!fs.existsSync(path.join(ROOT, 'assets/data/github-fallback.json')), 'the site ships no saved repository list');
  assert.doesNotMatch(read('assets/js/github-projects.js'), /github-fallback/);
});
