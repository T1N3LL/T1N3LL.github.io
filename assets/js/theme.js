/*
 * Theme core. Loaded synchronously in <head> AFTER the stylesheets so the
 * right design is applied before the first paint (no flash of the wrong theme).
 *
 * Precedence on page load:
 *   1. ?theme=… in the URL            (a shared link always wins)
 *   2. theme opened via a link earlier in this tab (sessionStorage, so it survives
 *      navigating to a case study and back)
 *   3. the visitor's own saved choice  (localStorage, this browser only)
 *   4. SITE_CONFIG.defaultTheme        (the published default)
 */
(function (global) {
  'use strict';

  var THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
  var FAMILY = { thoughtful: 'editorial', modern: 'editorial', creative: 'editorial', classic: 'classic' };
  var THEME_COLOR = { thoughtful: '#F7F4ED', modern: '#F3F6FB', creative: '#FFF4E4', classic: '#07090F' };
  var STORAGE_KEY = 'rinell-portfolio-theme';
  var SESSION_KEY = 'rinell-portfolio-theme-link';

  function isTheme(value) { return THEMES.indexOf(value) !== -1; }

  function resolveTheme(input) {
    if (isTheme(input.query)) return { theme: input.query, source: 'link' };
    if (isTheme(input.session)) return { theme: input.session, source: 'link' };
    if (isTheme(input.stored)) return { theme: input.stored, source: 'saved' };
    return { theme: isTheme(input.fallback) ? input.fallback : THEMES[0], source: 'default' };
  }

  var api = {
    THEMES: THEMES, FAMILY: FAMILY, THEME_COLOR: THEME_COLOR,
    STORAGE_KEY: STORAGE_KEY, SESSION_KEY: SESSION_KEY,
    isTheme: isTheme, resolveTheme: resolveTheme
  };

  // Node (unit tests): export the pure logic only.
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  var doc = global.document;
  var root = doc.documentElement;

  function read(store, key) { try { return global[store].getItem(key); } catch (e) { return null; } }
  function write(store, key, value) {
    try { if (value === null) global[store].removeItem(key); else global[store].setItem(key, value); } catch (e) { /* private mode etc. */ }
  }
  function queryTheme() {
    try { return new URLSearchParams(global.location.search).get('theme'); } catch (e) { return null; }
  }
  function defaultTheme() {
    var config = global.SITE_CONFIG || {};
    return isTheme(config.defaultTheme) ? config.defaultTheme : 'thoughtful';
  }

  /* Switch on exactly one family stylesheet and mark the document. */
  function apply(theme) {
    root.setAttribute('data-theme', theme);
    root.classList.add('js');
    var family = FAMILY[theme];
    var sheets = doc.querySelectorAll('link[data-theme-family]');
    for (var i = 0; i < sheets.length; i++) {
      sheets[i].media = sheets[i].getAttribute('data-theme-family') === family ? 'all' : 'not all';
    }
    var meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLOR[theme]);
  }

  var query = queryTheme();
  var resolved = resolveTheme({
    query: query,
    session: read('sessionStorage', SESSION_KEY),
    stored: read('localStorage', STORAGE_KEY),
    fallback: defaultTheme()
  });
  if (isTheme(query)) write('sessionStorage', SESSION_KEY, query);
  apply(resolved.theme);

  api.current = resolved.theme;
  api.source = resolved.source;
  api.defaultTheme = defaultTheme;
  api.apply = apply;

  /* A visitor actively picked a design: remember it in this browser and keep any ?theme= in the URL in sync. */
  api.choose = function (theme) {
    if (!isTheme(theme)) return;
    write('localStorage', STORAGE_KEY, theme);
    write('sessionStorage', SESSION_KEY, null);
    try {
      var url = new URL(global.location.href);
      if (url.searchParams.has('theme')) {
        url.searchParams.set('theme', theme);
        global.history.replaceState(global.history.state, '', url);
      }
    } catch (e) { /* ignore */ }
    api.current = theme; api.source = 'saved';
    apply(theme);
  };

  /* Forget every personal override and show the published default. */
  api.reset = function () {
    write('localStorage', STORAGE_KEY, null);
    write('sessionStorage', SESSION_KEY, null);
    try {
      var url = new URL(global.location.href);
      if (url.searchParams.has('theme')) {
        url.searchParams.delete('theme');
        global.history.replaceState(global.history.state, '', url);
      }
    } catch (e) { /* ignore */ }
    api.current = defaultTheme(); api.source = 'default';
    apply(api.current);
  };

  global.PortfolioTheme = api;
})(this);
