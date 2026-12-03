// Content drawn from data files, in a real browser:
//   - academic results from assets/data/courses.json (topic cards, top five, credits, dates, "View all courses")
//   - "More from GitHub" from the GitHub API (answered here with prepared responses; the real API is never called)
//   node tests/data-browser.mjs        (part of `npm run test:browser`)
import { readFileSync } from 'node:fs';
import { launch, sleep } from './lib/browser.mjs';

const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const LANGS = ['en', 'de', 'sn', 'fr', 'es'];
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✔' : '✖'} ${name}${!ok && detail ? `\n    ${detail}` : ''}`); };
const repos = JSON.parse(readFileSync(new URL('./fixtures/github-repos.json', import.meta.url), 'utf8')).repositories;
const COURSES = readFileSync(new URL('../assets/data/courses.json', import.meta.url), 'utf8');
const TOP_EN = 'Foundations of Programming Technologies 1.0 · Mathematics II 1.0 · Agile Development Methodologies 1.3 · Data Structures and Algorithms 1.3 · Software Architecture and Design Patterns 1.3';

let b;
try { b = await launch(); } catch (e) { if (e.code === 'NO_BROWSER') { console.log(e.message + ' Skipping.'); process.exit(2); } throw e; }

// ── Prepared answers for the GitHub API and courses.json ──
const today = new Date().toISOString();
const fresh = { ...repos.find((r) => r.name === 'Cloning'), name: 'brand-new-project', description: 'Created this week', language: 'Go', pushed_at: today, size: 12 };
const sets = {
  ok: repos.concat(fresh),
  hidden: repos.concat({ ...fresh, topics: ['portfolio-hide'] }),
  unsafe: [{ ...fresh, name: 'unsafe-text', description: '<img src=x onerror="window.__xss=1"><b>bold?</b>', language: '<i>Rust</i>' }],
  missing: [{ ...fresh, name: 'no-words-yet', description: null, language: null }],
  empty: []
};
const state = { github: 'ok', courses: null, apiCalls: 0 };
const cors = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Expose-Headers', value: 'X-RateLimit-Remaining' }, { name: 'Content-Type', value: 'application/json' }];
const body = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64');
await b.send('Network.setBlockedURLs', { urls: [] });
await b.send('Fetch.enable', { patterns: [{ urlPattern: '*api.github.com*' }, { urlPattern: '*assets/data/courses.json*' }] });
b.on((m) => {
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = m.params;
  if (request.url.includes('api.github.com')) {
    state.apiCalls++;
    if (state.github === 'network') return b.send('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' });
    if (state.github === 'ratelimit') return b.send('Fetch.fulfillRequest', { requestId, responseCode: 403, responseHeaders: cors.concat({ name: 'X-RateLimit-Remaining', value: '0' }), body: body({ message: 'API rate limit exceeded' }) });
    return b.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: cors.concat({ name: 'X-RateLimit-Remaining', value: '59' }), body: body(sets[state.github]) });
  }
  if (state.courses !== null) return b.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: body(state.courses) });
  return b.send('Fetch.continueRequest', { requestId });
});

const ready = async (lang) => {
  for (let i = 0; i < 40; i++) {
    if (await b.evaluate(`document.documentElement.lang === '${lang}' && !document.documentElement.classList.contains('i18n-pending')`)) break;
    await sleep(100);
  }
  await b.settle(); // waits for courses.json and loads "More from GitHub"
};
const open = async (query, lang = 'en') => { await b.go('/?' + query); await ready(lang); };
const openAll = () => b.evaluate("(() => { const d = document.querySelector('[data-academic=\"all\"]'); d.open = true; return new Promise((r) => setTimeout(() => r(true), 150)); })()");
const PAGE = String.raw`(() => {
  const vw = document.documentElement.clientWidth, q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)];
  // checkVisibility() also knows that the content of a closed <details> is not shown (getClientRects alone does not).
  const visible = (e) => !!e && (e.checkVisibility ? e.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true }) : e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden');
  const all = q('[data-academic="all"]');
  return {
    overflow: document.documentElement.scrollWidth - vw,
    outside: qa('.repo-card, .learning-card, .academic-record, .all-courses-list li').filter((e) => visible(e) && e.getBoundingClientRect().right > vw + 1).length,
    academic: window.PortfolioAcademic.status, github: window.PortfolioGitHub.status, reason: window.PortfolioGitHub.reason,
    cards: qa('.learning-card').length, firstCategory: q('.learning-card h3').textContent.trim(), firstCategoryLang: q('.learning-card h3').getAttribute('lang'),
    cardCourses: qa('.learning-card p').map((p) => p.textContent).join(' | '),
    badges: qa('.learning-card .course-badge').filter(visible).map((e) => e.textContent.trim()),
    top: q('[data-academic="top"] dd').textContent.replace(/\s+/g, ' ').trim(), topNew: qa('[data-academic="top"] .academic-new').length,
    ects: q('[data-academic="ects"]').textContent.replace(/\s+/g, ' ').trim(), average: q('[data-academic="average"]').textContent,
    averageNote: visible(q('[data-academic="average-note"]')) ? q('[data-academic="average-note"]').textContent : '',
    asof: q('[data-academic="asof"]').textContent.trim(), stat: q('[data-academic="ects-stat"]').textContent, statLabel: q('[data-academic="ects-stat-label"]').textContent,
    allShown: visible(all), allOpen: all.open, allSummary: all.querySelector('summary').textContent, allItems: qa('.all-courses-list li').length,
    allGroups: qa('.all-courses-title').map((h) => h.textContent), allMeta: (q('.all-courses-meta') || { textContent: '' }).textContent, allItemsVisible: qa('.all-courses-list li').filter(visible).length,
    repos: qa('.repo-card').map((c) => ({ name: c.querySelector('.repo-name').textContent, link: c.querySelector('a.repo-link').getAttribute('href'), target: c.querySelector('a.repo-link').target, rel: c.querySelector('a.repo-link').rel, linkText: c.querySelector('a.repo-link').textContent.replace(/\s+/g, ' ').trim(), description: c.querySelector('.repo-description').textContent, language: (c.querySelector('.repo-language') || { textContent: '' }).textContent })),
    gridVisible: visible(q('.repo-grid')), note: visible(q('[data-github-note]')) ? q('[data-github-note]').textContent : '', browse: visible(q('.github-more-link')),
    repoTitleVisible: qa('.repo-name').every(visible), injected: !!document.querySelector('.repo-grid img, .repo-grid b, .repo-grid i') || window.__xss === 1,
    analytics: window.PortfolioAnalytics && window.PortfolioAnalytics.state, goatcounter: [...document.scripts].some((s) => /goatcounter|zgo\.at/.test(s.src))
  };
})()`;
const page = () => b.evaluate(PAGE);

try {
  await b.go('/'); await b.clearStorage();

  // ── 1. Every design × language at 390px: the verified record renders, translated, concise, within the screen ──
  await b.viewport(390, 844, true);
  for (const t of THEMES) {
    const fails = [];
    for (const lang of LANGS) {
      await open(`theme=${t}&lang=${lang}`, lang);
      const r = await page();
      if (r.academic !== 'ok') fails.push(`${lang}: courses.json status ${r.academic}`);
      if (r.cards !== 6) fails.push(`${lang}: ${r.cards} topic cards (expected 6)`);
      if (!/Project Management, Foundations of Software Engineering \(Godot\), Collaboration, Quality and Test/.test(r.cardCourses) || !/IT Security/.test(r.cardCourses)) fails.push(`${lang}: topic cards do not list the official module names`);
      if (r.top !== TOP_EN) fails.push(`${lang}: strongest results "${r.top}"`);
      if (!/123/.test(r.ects) || r.average !== '2.0' || r.stat !== '123') fails.push(`${lang}: credits/average "${r.ects}" / "${r.average}"`);
      if (!r.allShown || r.allOpen || !/26/.test(r.allSummary) || r.allItemsVisible !== 0) fails.push(`${lang}: "View all courses" should be visible, closed, with 26 (${JSON.stringify([r.allShown, r.allOpen, r.allSummary, r.allItemsVisible])})`);
      if (lang !== 'en' && (r.firstCategory === 'Programming & Data Structures' || r.firstCategoryLang === 'en')) fails.push(`${lang}: category name not translated`);
      if (t === 'classic' ? r.badges.length !== 6 : r.badges.length !== 0) fails.push(`${lang}: ${r.badges.length} visible "completed" badges`);
      if (r.github !== 'ok' || r.repos.length !== 4 || !r.repoTitleVisible) fails.push(`${lang}: GitHub section ${r.github}, ${r.repos.length} cards`);
      await openAll();
      const o = await page();
      if (o.allItemsVisible !== 26 || o.allGroups.length !== 2 || !/\(21\)$/.test(o.allGroups[0]) || !/\(5\)$/.test(o.allGroups[1])) fails.push(`${lang}: opened list shows ${o.allItemsVisible} items, groups ${o.allGroups.join(' / ')}`);
      if (o.overflow > 0 || o.outside) fails.push(`${lang}: page wider than the screen (${o.overflow}px, ${o.outside} elements)`);
    }
    check(`${t} · all 5 languages · 390px: 6 topic cards, top five, 123 ECTS, closed "View all 26 courses" (21 + 5 when opened), 4 repositories — within the screen`, !fails.length, fails.slice(0, 5).join('\n    '));
  }
  await b.clearStorage();

  // ── 2. Enlarged text (200%) on a 320px phone: the new content reflows, with the course list open ──
  await b.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
  await b.viewport(320, 640, true);
  for (const t of THEMES) {
    const fails = [];
    for (const lang of ['en', 'de', 'fr']) {
      await open(`theme=${t}&lang=${lang}`, lang);
      await openAll();
      const r = await page();
      if (r.overflow > 0 || r.outside || r.repos.length !== 4 || r.allItemsVisible !== 26) fails.push(`${lang}: overflow ${r.overflow}px, ${r.outside} outside, ${r.repos.length} repositories, ${r.allItemsVisible} courses`);
    }
    check(`${t} · 200% text · 320px: topic cards, academic record, all 26 courses (opened) and repository cards reflow`, !fails.length, fails.join('\n    '));
  }
  await b.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } });
  await b.viewport(1280, 900);
  await b.clearStorage();

  // ── 3. Academic data updates without touching HTML ──
  {
    const fresh1 = { code: '7122099', name: 'Software Testing', type: 'compulsory', category: 'software-engineering-architecture', semester: 'Winter26/27', status: 'passed', grade: 1.0, ects: 5 };
    // What npm run grades writes after recording a new 1.0: the new number in, the weakest highlight back to "graded".
    const data = JSON.parse(COURSES);
    data.courses.push(fresh1);
    data.courses.find((c) => c.code === '7122043').grade = 'graded';
    state.courses = JSON.stringify(data);
    await open('theme=classic');
    const r = await page();
    check('new 1.0 module: enters the top five (marked "new"), the weakest 1.3 leaves, its topic card lists it, "View all" counts 27',
      /Software Testing 1\.0 new/.test(r.top) && !/Software Architecture and Design Patterns/.test(r.top) && r.topNew === 1 && /Software Testing/.test(r.cardCourses) && /27/.test(r.allSummary), JSON.stringify({ top: r.top, all: r.allSummary }));
    check('…credits become 128 (123 official + 5 new, labelled); average stays the official 2.0 of November 2026 with a note',
      /^128 ECTS earned 123 confirmed in November 2026, 5 added since$/.test(r.ects) && r.stat === '128' && r.average === '2.0' &&
      /Official average from November 2026/.test(r.averageNote) && /results marked “new” were added since/.test(r.asof), JSON.stringify({ ects: r.ects, stat: r.stat, averageNote: r.averageNote, asof: r.asof }));

    const edited = JSON.parse(COURSES);
    edited.courses.find((c) => c.code === '7122052').grade = 1.0; // a better grade for an existing module (as npm run grades writes it)
    edited.courses.find((c) => c.code === '7122043').grade = 'graded';
    state.courses = JSON.stringify(edited);
    await open('theme=thoughtful');
    const e = await page();
    check('editing an existing grade: it enters the top five, credits stay 123 (not counted twice), no "new" label', /Business Administration 1\.0/.test(e.top) && /^123 ECTS earned$/.test(e.ects) && e.topNew === 0, JSON.stringify({ top: e.top, ects: e.ects }));

    const dup = JSON.parse(COURSES);
    dup.courses.push({ ...fresh1, code: '7122043', name: 'Software Architecture (again)' });
    state.courses = JSON.stringify(dup);
    await open('theme=thoughtful');
    const d = await page();
    const dupErrors = await b.evaluate('window.PortfolioAcademic.errors.join(" | ")');
    check('the same module code added twice: reported, left out, credits stay 123', d.academic === 'partial' && /code: "7122043" is already course #19/.test(dupErrors) && /^123 ECTS earned$/.test(d.ects), dupErrors);

    const bad = JSON.parse(COURSES);
    bad.courses.push({ ...fresh1, grade: 1.5 });

    const sixth = JSON.parse(COURSES);
    sixth.courses.push({ ...fresh1, grade: 3.7 });
    state.courses = JSON.stringify(sixth);
    await open('theme=thoughtful');
    const s6 = await page();
    const s6Errors = await b.evaluate('window.PortfolioAcademic.errors.join(" | ")');
    check('privacy: a sixth number grade in courses.json is reported (only the five highlights may be public)', /Privacy: courses.json contains 6 number grades/.test(s6Errors) && !/3.7/.test(s6.top), s6Errors);

    state.courses = JSON.stringify(bad);
    await open('theme=thoughtful');
    const b2 = await page();
    const errors = await b.evaluate('window.PortfolioAcademic.errors.join(" | ")');
    check('invalid grade (1.5): reported with course number and field, left out; everything else still shows', b2.academic === 'partial' && /course #27 \("Software Testing"\) → grade: 1\.5/.test(errors) && b2.top === TOP_EN && b2.cards === 6, errors);

    state.courses = '{ "official": { "date": "2026-11-23" } "courses": [] }';
    await open('theme=thoughtful');
    const broken = await page();
    check('broken JSON: the dated snapshot written in the HTML stays; "View all courses" stays hidden', broken.academic === 'failed' && broken.top === TOP_EN && /123/.test(broken.ects) && broken.cards === 6 && !broken.allShown, JSON.stringify({ status: broken.academic, top: broken.top }));
    state.courses = null;

    await open('theme=modern&lang=de', 'de');
    const de = await page();
    await openAll();
    const deAll = await page();
    check('German: category names, credits, date line and semesters use the translations', de.firstCategory === 'Programmierung & Datenstrukturen' && de.ects === '123 ECTS erworben' && de.asof === 'Stand der Angaben: November 2026.' &&
      deAll.allSummary === 'Alle 26 Kurse ansehen' && deAll.allMeta === 'Wintersemester 24/25 · 5 ECTS' && deAll.allGroups[0] === 'Pflichtmodule (21)', JSON.stringify({ c: de.firstCategory, e: de.ects, a: de.asof, s: deAll.allSummary, m: deAll.allMeta, g: deAll.allGroups }));
    await b.evaluate("new Promise((ok) => window.PortfolioI18n.choose('fr', () => setTimeout(() => ok(true), 200)))");
    const fr = await page();
    check('switching language without reload re-renders courses and repository cards (French)', fr.asof === 'Chiffres de novembre 2026.' && fr.allSummary === 'Voir les 26 cours' && fr.repos.every((x) => /^Voir le dépôt/.test(x.linkText)), JSON.stringify({ asof: fr.asof, all: fr.allSummary, link: fr.repos[0] && fr.repos[0].linkText }));
    await b.clearStorage();
  }

  // ── 4. "More from GitHub": live list, opt-out, safety, failures ──
  state.github = 'ok'; state.apiCalls = 0;
  await open('theme=thoughtful');
  const live = await page();
  check('live GitHub list: a repository created this week is shown first; 4 cards; real links opening safely in a new tab',
    live.github === 'ok' && live.repos.length === 4 && live.repos[0].name === 'brand-new-project' && !live.note &&
    live.repos.every((x) => x.link === `https://github.com/T1N3LL/${x.name}` && x.target === '_blank' && /noopener/.test(x.rel) && /^View repository/.test(x.linkText)), JSON.stringify(live.repos));
  check('featured case studies, forks and the portfolio itself never appear among them', !live.repos.some((x) => /^(vulnerability-dashboard|tic-tac-toe|librarysystem-inheritance-polymorphism|t1n3ll\.github\.io|juice-shop)$/i.test(x.name)), JSON.stringify(live.repos.map((x) => x.name)));
  await open('theme=thoughtful');
  const again = await page();
  check('same week, second visit: the same selection (no random cards on reload)', JSON.stringify(again.repos.map((x) => x.name)) === JSON.stringify(live.repos.map((x) => x.name)));
  check('GitHub is asked once per page view at most', state.apiCalls <= 2, String(state.apiCalls));

  state.github = 'hidden';
  await open('theme=thoughtful');
  const hidden = await page();
  check('opt-out: the same repository with the topic "portfolio-hide" disappears on the next load', hidden.repos.length === 4 && !hidden.repos.some((x) => x.name === 'brand-new-project'), JSON.stringify(hidden.repos.map((x) => x.name)));

  state.github = 'unsafe';
  await open('theme=modern');
  const unsafe = await page();
  check('unsafe repository text is shown as plain text: no HTML elements created, no script run', !unsafe.injected && unsafe.repos[0].description.startsWith('<img src=x') && unsafe.repos[0].language.endsWith('<i>Rust</i>'), JSON.stringify(unsafe.repos[0]));

  state.github = 'missing';
  await open('theme=creative');
  const missing = await page();
  check('missing description and language: card says so plainly; fewer cards than places is fine', missing.repos.length === 1 && missing.repos[0].description === 'No description on GitHub yet.' && missing.repos[0].language === '', JSON.stringify(missing.repos));

  state.github = 'empty';
  await open('theme=classic');
  const empty = await page();
  check('no eligible repositories: no empty grid, no error note, the link to the GitHub profile remains', empty.github === 'ok' && !empty.gridVisible && !empty.note && empty.browse, JSON.stringify(empty));

  state.github = 'ratelimit';
  await open('theme=thoughtful');
  const limited = await page();
  check('rate limit (HTTP 403, X-RateLimit-Remaining: 0): no cards (nothing stale), a short note and the GitHub profile link', limited.github === 'unavailable' && limited.reason === 'rate-limited' && limited.repos.length === 0 && !limited.gridVisible && /could not be loaded from GitHub/.test(limited.note) && limited.browse, JSON.stringify({ g: limited.github, r: limited.reason, n: limited.note }));

  state.github = 'network';
  await open('theme=classic&lang=es', 'es');
  const offline = await page();
  check('network failure: same, with the note in the visitor\'s language', offline.github === 'unavailable' && offline.reason === 'network' && offline.repos.length === 0 && /No se pudo cargar la lista/.test(offline.note) && offline.browse, JSON.stringify({ g: offline.github, r: offline.reason, n: offline.note }));
  await b.clearStorage();
  state.github = 'ok';

  // ── 5. Existing safeguards still hold ──
  check('analytics stay off with the published configuration (no GoatCounter script)', live.analytics === 'off' && !live.goatcounter && !offline.goatcounter, JSON.stringify({ a: live.analytics }));
} finally {
  await b.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} data checks passed`);
process.exit(failed ? 1 : 0);
