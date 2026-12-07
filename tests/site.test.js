'use strict';
// Static checks over every HTML page: links resolve, external links are safe, recruiter links are correct,
// theme wiring is present, and no placeholder content ships.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const LINKEDIN = 'https://www.linkedin.com/in/rinell-masango-b408a632a/';
const GITHUB = 'https://github.com/T1N3LL';

function htmlFiles(dir = ROOT) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (['.git', 'node_modules', 'tests', 'scripts', 'qa-screenshots', 'private'].includes(e.name)) return [];
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return htmlFiles(full);
    return e.name.endsWith('.html') ? [full] : [];
  });
}
const CONFIG = (() => { const w = {}; new Function('window', fs.readFileSync(path.join(ROOT, 'assets', 'js', 'site-config.js'), 'utf8'))(w); return w.SITE_CONFIG; })();
const { THEME_COLOR } = require('../assets/js/theme.js');
const pages = htmlFiles().map((file) => ({ file, rel: path.relative(ROOT, file), html: fs.readFileSync(file, 'utf8') }));
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((m) => m[0]);
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i')); return m ? m[1] : null; };

test('found the expected pages', () => {
  const rels = pages.map((p) => p.rel.replace(/\\/g, '/')).sort();
  for (const expected of ['index.html', '404.html', 'projects/vulnerability-dashboard/index.html', 'projects/tic-tac-toe/index.html', 'projects/library-system/index.html', 'projects/portfolio/index.html']) {
    assert.ok(rels.includes(expected), `missing ${expected}`);
  }
});

for (const page of pages) {
  test(`${page.rel}: every local link and asset exists`, () => {
    const refs = [...tags(page.html, 'a').map((t) => attr(t, 'href')), ...tags(page.html, 'link').map((t) => attr(t, 'href')), ...tags(page.html, 'script').map((t) => attr(t, 'src')), ...tags(page.html, 'img').map((t) => attr(t, 'src'))]
      .filter((r) => r && !/^(https?:|mailto:|#)/.test(r));
    for (const ref of refs) {
      const clean = ref.split('#')[0].split('?')[0];
      let target = clean.startsWith('/') ? path.join(ROOT, clean) : path.resolve(path.dirname(page.file), clean);
      if (clean === '' || clean.endsWith('/')) target = path.join(target, 'index.html');
      assert.ok(fs.existsSync(target), `${page.rel} → "${ref}" does not exist`);
    }
  });

  test(`${page.rel}: in-page anchors point at real ids`, () => {
    const ids = new Set([...page.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const t of tags(page.html, 'a')) {
      const href = attr(t, 'href');
      if (href && href.startsWith('#') && href.length > 1) assert.ok(ids.has(href.slice(1)), `${page.rel}: ${href} has no target`);
    }
  });

  test(`${page.rel}: no dead links, unsafe new tabs or placeholders`, () => {
    for (const t of tags(page.html, 'a')) {
      const href = attr(t, 'href');
      assert.notEqual(href, '#', `${page.rel}: dead href="#"`);
      if (/target="_blank"/.test(t)) assert.match(attr(t, 'rel') || '', /noopener/, `${page.rel}: target=_blank without rel=noopener: ${t}`);
    }
    // Anchors without href must be hidden slots that JS fills from config (XING / CV).
    for (const m of page.html.matchAll(/<(a|li)\b([^>]*)>/gi)) {
      const t = m[0];
      if (/data-link="xing"|data-cv/.test(t)) assert.match(t, /\shidden[\s>]/, `${page.rel}: config-driven link must start hidden: ${t}`);
    }
    // Marked legal details (class/attribute "legal-todo") are intentional drafts governed by `npm run check:release`.
    const content = page.html.replace(/\b(data-)?legal-todo\b/g, '');
    assert.doesNotMatch(content, /placeholder project|YOUR_GITHUB|lorem ipsum|owner'?s note|TODO/i, `${page.rel}: placeholder text found`);
    assert.doesNotMatch(page.html, /xing\.com\//i, `${page.rel}: XING URL must come from site-config.js, never hard-coded`);
  });

  test(`${page.rel}: recruiter links are the confirmed ones`, () => {
    for (const t of tags(page.html, 'a')) {
      const href = attr(t, 'href') || '';
      if (href.includes('linkedin.com')) assert.equal(href, LINKEDIN);
      if (/^https:\/\/github\.com\//.test(href)) assert.ok(href === GITHUB || href.startsWith(GITHUB + '/'), `unexpected GitHub URL ${href}`);
      if (href.startsWith('mailto:')) assert.match(href, /^mailto:rinellmasango@gmail\.com/);
    }
  });

  test(`${page.rel}: theme system is wired up and content variants are valid`, () => {
    const h = page.html;
    assert.match(h, /<html[^>]*\sdata-theme="(thoughtful|modern|creative|classic)"/);
    assert.equal(attr(tags(h, 'html')[0], 'data-theme'), CONFIG.defaultTheme, 'no-JS data-theme must match the published default in site-config.js');
    assert.equal(attr(tags(h, 'meta').find((t) => attr(t, 'name') === 'theme-color'), 'content'), THEME_COLOR[CONFIG.defaultTheme], 'initial theme-color must match the published default');
    const order = ['site-config.js', 'theme.js', 'site.js'].map((s) => h.indexOf(s));
    assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], 'config → theme → site script order');
    assert.ok(h.indexOf('data-theme-family="classic"') < h.indexOf('theme.js'), 'theme.js must come after the theme stylesheets');
    assert.match(h, /data-theme-family="editorial"/);
    assert.match(h, /data-theme-family="classic" media="not all"/);
    for (const m of h.matchAll(/data-for="([^"]+)"/g)) {
      for (const t of m[1].split(/\s+/)) assert.ok(THEMES.includes(t), `unknown theme "${t}" in data-for`);
    }
    assert.match(h, /class="brand"[^>]*aria-label="Rinell Masango — Home"/, 'RTM logo link needs an accessible name');
    assert.match(h, /id="open-studio"/, 'Appearance control present');
    assert.match(h, /<title[^>]*>[^<]*Rinell Masango[^<]*<\/title>/);
    assert.ok(h.indexOf('theme.js') < h.indexOf('i18n.js') && h.indexOf('i18n.js') < h.indexOf('site.js'), 'theme → i18n → site script order');
    assert.match(h, /id="open-language"/, 'language control present');
    assert.match(h, /rel="icon"/);
  });
}

test('owner-written case-study sections never ship with template placeholders', () => {
  for (const p of pages.filter((x) => x.rel.includes('projects'))) {
    const visible = p.html.replace(/<!--[\s\S]*?-->/g, '');
    for (const m of visible.matchAll(/<section class="case-section case-owner"[\s\S]*?<\/section>/g)) {
      assert.doesNotMatch(m[0], /\[[^\]]*\]|…|lorem/i, `${p.rel}: owner section still contains template text`);
    }
  }
});

test('featured project cards show real screenshots; secondary cards keep illustrations', () => {
  const home = pages.find((p) => p.rel === 'index.html').html;
  const cards = home.split('<article class="project-card ').slice(1);
  for (const c of cards.filter((x) => x.startsWith('is-featured'))) {
    assert.match(c, /<img class="project-shot" src="projects\/[a-z-]+\/media\/[a-z-]+\.webp" width="\d+" height="\d+" alt="Screenshot of [^"]{20,}"/);
    assert.match(c, /class="shot-label"[^>]*>Real screenshot/);
  }
  for (const c of cards.filter((x) => x.startsWith('is-secondary'))) assert.doesNotMatch(c, /project-shot/);
});

test('home page project cards open portfolio case studies, not GitHub', () => {
  const home = pages.find((p) => p.rel === 'index.html').html;
  const cardLinks = tags(home, 'a').filter((t) => /class="project-link"/.test(t)).map((t) => attr(t, 'href'));
  assert.equal(cardLinks.length, 4);
  for (const href of cardLinks) assert.match(href, /^projects\/[a-z-]+\/$/);
});

test('every theme has a visible headline on the home page', () => {
  const home = pages.find((p) => p.rel === 'index.html').html;
  for (const t of THEMES) assert.match(home, new RegExp(`class="hero-headline" data-for="${t}"`));
});

test('the old non-functional contact form is gone', () => {
  const home = pages.find((p) => p.rel === 'index.html').html;
  assert.doesNotMatch(home, /Send message/);
  assert.match(home, /id="mail-composer"[^>]*action="mailto:/);
});
