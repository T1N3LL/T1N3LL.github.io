'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const theme = require('../assets/js/theme.js');

test('offers exactly the four themes, including classic', () => {
  assert.deepEqual(theme.THEMES, ['thoughtful', 'modern', 'creative', 'classic']);
  for (const t of theme.THEMES) {
    assert.ok(theme.FAMILY[t], `family for ${t}`);
    assert.match(theme.THEME_COLOR[t], /^#[0-9A-F]{6}$/i);
  }
  assert.equal(theme.FAMILY.classic, 'classic');
});

test('a ?theme= link beats everything else', () => {
  const r = theme.resolveTheme({ query: 'classic', session: 'modern', stored: 'creative', fallback: 'thoughtful' });
  assert.deepEqual(r, { theme: 'classic', source: 'link' });
});

test('a theme opened from a link earlier in the tab survives navigation (sessionStorage)', () => {
  const r = theme.resolveTheme({ query: null, session: 'modern', stored: 'creative', fallback: 'thoughtful' });
  assert.deepEqual(r, { theme: 'modern', source: 'link' });
});

test('the visitor’s saved choice beats the published default', () => {
  const r = theme.resolveTheme({ query: null, session: null, stored: 'creative', fallback: 'thoughtful' });
  assert.deepEqual(r, { theme: 'creative', source: 'saved' });
});

test('falls back to the published default', () => {
  assert.deepEqual(theme.resolveTheme({ fallback: 'classic' }), { theme: 'classic', source: 'default' });
});

test('ignores unknown or malicious values at every level', () => {
  const r = theme.resolveTheme({ query: '<script>', session: 'dark', stored: 'CLASSIC', fallback: 'modern' });
  assert.deepEqual(r, { theme: 'modern', source: 'default' });
  assert.equal(theme.resolveTheme({ fallback: 'nope' }).theme, 'thoughtful');
});

test('published default in site-config.js is a valid theme', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'site-config.js'), 'utf8');
  const sandbox = { window: {} };
  new Function('window', src)(sandbox.window);
  const cfg = sandbox.window.SITE_CONFIG;
  assert.ok(theme.isTheme(cfg.defaultTheme), `defaultTheme "${cfg.defaultTheme}" must be one of ${theme.THEMES.join(', ')}`);
  assert.equal(cfg.defaultTheme, 'modern', 'Modern is the published default design');
  assert.ok(cfg.xingUrl === '' || /^https:\/\/(www\.)?xing\.com\//.test(cfg.xingUrl), 'xingUrl must be empty or a https://www.xing.com/ URL');
  assert.equal(typeof cfg.cvPath, 'string');
});
