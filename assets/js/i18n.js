/*
 * Languages. Loaded synchronously in <head> right after theme.js.
 *
 * English lives in the HTML itself (works without JavaScript). Elements marked data-i18n="key" and attributes listed in
 * data-i18n-attr="alt=key …" are swapped in place from assets/i18n/<lang>.js, which is fetched only when that language is
 * needed. Switching language never reloads the page. See scripts/i18n.mjs for how keys are added and checked.
 *
 * Precedence on page load (same rules as the design):
 *   1. ?lang=… in the URL                     (a shared link always wins)
 *   2. language opened via a link earlier in this tab (sessionStorage, so it survives navigating between pages)
 *   3. the visitor's own saved choice         (localStorage, this browser only)
 *   4. SITE_CONFIG.defaultLanguage            (English unless configured otherwise)
 */
(function (global) {
  'use strict';

  var LANGS = ['en', 'de', 'sn', 'fr', 'es'];
  // Each language is named in itself, never with a flag.
  var NAMES = { en: 'English', de: 'Deutsch', sn: 'ChiShona', fr: 'Français', es: 'Español' };
  var STORAGE_KEY = 'rinell-portfolio-lang';
  var SESSION_KEY = 'rinell-portfolio-lang-link';

  function isLang(value) { return LANGS.indexOf(value) !== -1; }

  function resolveLanguage(input) {
    if (isLang(input.query)) return { lang: input.query, source: 'link' };
    if (isLang(input.session)) return { lang: input.session, source: 'link' };
    if (isLang(input.stored)) return { lang: input.stored, source: 'saved' };
    return { lang: isLang(input.fallback) ? input.fallback : 'en', source: 'default' };
  }

  /** Replace {name} placeholders. */
  function format(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, function (m, k) { return vars && k in vars ? vars[k] : m; });
  }

  var api = {
    LANGS: LANGS, NAMES: NAMES, STORAGE_KEY: STORAGE_KEY, SESSION_KEY: SESSION_KEY,
    isLang: isLang, resolveLanguage: resolveLanguage, format: format
  };

  // Node (unit tests): export the pure logic only.
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  var doc = global.document;
  var root = doc.documentElement;
  var config = global.SITE_CONFIG || {};
  var strings = {};      // lang → { key: html }
  var waiting = {};      // lang → [callbacks]
  var has = Object.prototype.hasOwnProperty;

  function read(store, key) { try { return global[store].getItem(key); } catch (e) { return null; } }
  function write(store, key, value) {
    try { if (value === null) global[store].removeItem(key); else global[store].setItem(key, value); } catch (e) { /* private mode etc. */ }
  }
  function queryLang() { try { return new URLSearchParams(global.location.search).get('lang'); } catch (e) { return null; } }
  function defaultLanguage() { return isLang(config.defaultLanguage) ? config.defaultLanguage : 'en'; }

  /** Called by assets/i18n/<lang>.js. */
  api.register = function (lang, dict) {
    strings[lang] = dict;
    (waiting[lang] || []).forEach(function (cb) { cb.ok(); });
    waiting[lang] = [];
  };

  /** Make sure a language's strings are available, then call ok (or fail). English needs no file. */
  function load(lang, ok, fail) {
    if (lang === 'en' || strings[lang]) { ok(); return; }
    var first = !waiting[lang] || !waiting[lang].length;
    (waiting[lang] = waiting[lang] || []).push({ ok: ok });
    if (!first) return;
    var s = doc.createElement('script');
    s.src = (root.getAttribute('data-root') || '') + 'assets/i18n/' + lang + '.js';
    s.onerror = function () { waiting[lang] = []; if (fail) fail(); };
    doc.head.appendChild(s);
  }

  /** Swap every marked element and attribute inside scope to lang (English comes from the original HTML). */
  function apply(lang, scope) {
    var dict = lang === 'en' ? null : strings[lang];
    scope = scope || doc;
    var nodes = scope.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!has.call(el, 'i18nSource')) el.i18nSource = el.innerHTML;
      var key = el.getAttribute('data-i18n');
      var found = !!dict && has.call(dict, key);
      var next = found ? dict[key] : el.i18nSource;
      if (el.innerHTML !== next) el.innerHTML = next;
      // An untranslated passage stays English: tell assistive technology so it is pronounced correctly.
      if (dict && !found) { el.setAttribute('lang', 'en'); el.i18nMarked = true; }
      else if (el.i18nMarked) { el.removeAttribute('lang'); el.i18nMarked = false; }
    }
    var attrs = scope.querySelectorAll('[data-i18n-attr]');
    for (var j = 0; j < attrs.length; j++) {
      var a = attrs[j];
      if (!has.call(a, 'i18nAttrSource')) a.i18nAttrSource = {};
      var specs = a.getAttribute('data-i18n-attr').split(/\s+/);
      for (var k = 0; k < specs.length; k++) {
        var pair = specs[k].split('=');
        if (pair.length !== 2) continue;
        if (!has.call(a.i18nAttrSource, pair[0])) a.i18nAttrSource[pair[0]] = a.getAttribute(pair[0]);
        var value = dict && has.call(dict, pair[1]) ? dict[pair[1]] : a.i18nAttrSource[pair[0]];
        if (value !== null && a.getAttribute(pair[0]) !== value) a.setAttribute(pair[0], value);
      }
    }
    if (scope === doc) root.setAttribute('lang', lang);
  }

  function announce(lang) {
    var ev;
    try { ev = new CustomEvent('portfolio:languagechange', { detail: { lang: lang } }); } catch (e) { ev = doc.createEvent('CustomEvent'); ev.initCustomEvent('portfolio:languagechange', false, false, { lang: lang }); }
    doc.dispatchEvent(ev);
  }

  function whenReady(fn) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', fn); else fn(); }

  /** Interface text used by scripts: t(key, englishText, vars) — vars fill {placeholders}. */
  api.t = function (key, english, vars) {
    var dict = api.current === 'en' ? null : strings[api.current];
    return format(dict && has.call(dict, key) ? dict[key] : english, vars);
  };
  /** Does the current language have its own text for key? (English always uses the page's own text.) */
  api.has = function (key) {
    var dict = api.current === 'en' ? null : strings[api.current];
    return !!dict && has.call(dict, key);
  };
  api.name = function (lang) { return NAMES[lang] || lang; };
  api.apply = function (scope) { apply(api.current, scope); };
  api.defaultLanguage = defaultLanguage;

  /** Switch the page to lang without reloading. done(ok) is called afterwards. */
  function show(lang, done) {
    load(lang, function () {
      api.current = lang;
      whenReady(function () {
        apply(lang, doc);
        root.classList.remove('i18n-pending');
        announce(lang);
        if (done) done(true);
      });
    }, function () {
      root.classList.remove('i18n-pending');
      if (done) done(false);
    });
  }

  /** A visitor picked a language: remember it in this browser and keep any ?lang= in the URL in sync. */
  api.choose = function (lang, done) {
    if (!isLang(lang)) return;
    write('localStorage', STORAGE_KEY, lang);
    write('sessionStorage', SESSION_KEY, null);
    try {
      var url = new URL(global.location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', lang);
        global.history.replaceState(global.history.state, '', url);
      }
    } catch (e) { /* ignore */ }
    api.source = 'saved';
    show(lang, done);
  };

  global.PortfolioI18n = api;

  // ── Page load ──
  var query = queryLang();
  var resolved = resolveLanguage({
    query: query,
    session: read('sessionStorage', SESSION_KEY),
    stored: read('localStorage', STORAGE_KEY),
    fallback: defaultLanguage()
  });
  if (isLang(query)) write('sessionStorage', SESSION_KEY, query);
  api.current = 'en';        // what the HTML currently shows
  api.source = resolved.source;
  api.requested = resolved.lang;

  if (resolved.lang !== 'en') {
    // Hide the English text briefly while the chosen language loads (never longer than 2.5 s).
    root.classList.add('i18n-pending');
    global.setTimeout(function () { root.classList.remove('i18n-pending'); }, 2500);
    show(resolved.lang);
  }
})(this);
