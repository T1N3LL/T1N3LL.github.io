'use strict';
// Languages: resolution rules, configuration, and completeness of every translation file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const i18n = require('../assets/js/i18n.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tool = () => import('../scripts/i18n.mjs');

test('offers exactly five languages, English first, each named in itself (no flags)', () => {
  assert.deepEqual(i18n.LANGS, ['en', 'de', 'sn', 'fr', 'es']);
  assert.deepEqual(i18n.NAMES, { en: 'English', de: 'Deutsch', sn: 'ChiShona', fr: 'Français', es: 'Español' });
  for (const f of ['assets/js/i18n.js', 'assets/js/site.js']) assert.doesNotMatch(read(f), /[\u{1F1E6}-\u{1F1FF}]/u, `${f}: no flag emoji`);
});

test('a ?lang= link wins, then this tab, then the saved choice, then the configured default', () => {
  const r = i18n.resolveLanguage;
  assert.deepEqual(r({ query: 'de', session: 'fr', stored: 'es', fallback: 'en' }), { lang: 'de', source: 'link' });
  assert.deepEqual(r({ query: null, session: 'fr', stored: 'es', fallback: 'en' }), { lang: 'fr', source: 'link' });
  assert.deepEqual(r({ query: null, session: null, stored: 'sn', fallback: 'en' }), { lang: 'sn', source: 'saved' });
  assert.deepEqual(r({ query: null, session: null, stored: null, fallback: 'en' }), { lang: 'en', source: 'default' });
});

test('unknown or malicious language values are ignored at every level', () => {
  for (const bad of ['xx', 'DE', '<script>', 'en-GB', '', null, undefined, '__proto__']) {
    assert.equal(i18n.resolveLanguage({ query: bad, session: bad, stored: bad, fallback: bad }).lang, 'en');
  }
});

test('placeholders are filled and unknown ones are left visible', () => {
  assert.equal(i18n.format('Language: {name}', { name: 'Deutsch' }), 'Language: Deutsch');
  assert.equal(i18n.format('Link copied: {url}', {}), 'Link copied: {url}');
});

test('published default language in site-config.js is valid (English)', () => {
  const window = {};
  new Function('window', read('assets/js/site-config.js'))(window);
  assert.ok(i18n.isLang(window.SITE_CONFIG.defaultLanguage));
  assert.equal(window.SITE_CONFIG.defaultLanguage, 'en');
});

test('every translation is complete: no missing or unused keys, same markup and placeholders as English', async () => {
  const { check } = await tool();
  const { problems, report } = check();
  assert.deepEqual(problems, []);
  assert.deepEqual(Object.keys(report).sort(), ['de', 'es', 'fr', 'sn']);
  for (const r of Object.values(report)) assert.ok(r.total > 300, 'translations cover the whole site, not just the navigation');
});

test('no translatable English text on any page is left without a key', async () => {
  const { extract } = await tool();
  const unmarked = Object.entries(extract().src).filter(([k]) => k.startsWith('('));
  assert.deepEqual(unmarked, []);
});

test('every page loads i18n.js between theme.js and site.js and has a language control', async () => {
  const { PAGES } = await tool();
  for (const f of PAGES) {
    const h = read(f);
    const [theme, lang, site] = ['theme.js', 'i18n.js', 'site.js'].map((s) => h.indexOf(s));
    assert.ok(theme > 0 && theme < lang && lang < site, `${f}: script order`);
    assert.match(h, /id="open-language"[^>]*aria-haspopup="dialog"/, `${f}: language button`);
  }
});

test('legal texts stay German and authoritative; other languages only add an explanatory note', () => {
  for (const f of ['impressum/index.html', 'datenschutz/index.html']) {
    const h = read(f);
    assert.match(h, /<article lang="de">/, `${f}: legal text marked as German`);
    const article = h.slice(h.indexOf('<article lang="de">'), h.indexOf('</article>'));
    assert.doesNotMatch(article, /data-i18n="/, `${f}: the legal text itself is never swapped`);
    assert.match(h, /class="legal-lang-note"[^>]*data-i18n="this-page-is-in-german-the-german"/);
  }
  const window = { PortfolioI18n: { register: (l, s) => { window[l] = s; } } };
  for (const l of ['de', 'fr', 'es', 'sn']) new Function('window', read(`assets/i18n/${l}.js`))(window);
  assert.equal(window.de['this-page-is-in-german-the-german'], '', 'no note needed in German');
  for (const l of ['fr', 'es', 'sn']) assert.ok(window[l]['this-page-is-in-german-the-german'].length > 40, `${l}: note explains the German text is binding`);
});

test('names, technologies and official module titles are never translated', () => {
  const home = read('index.html');
  assert.match(home, /<ul class="project-tags"[^>]*translate="no"/);
  assert.equal((home.match(/<p lang="en" translate="no">/g) || []).length, 6, 'official module lists keep their English titles');
  assert.match(home, /<dd lang="en" translate="no">Foundations of Programming Technologies 1\.0/);
  for (const f of ['projects/tic-tac-toe/index.html', 'projects/vulnerability-dashboard/index.html', 'projects/library-system/index.html']) {
    assert.match(read(f), /<h1 translate="no">/, `${f}: project name kept`);
  }
});
