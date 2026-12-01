/*
 * Privacy-friendly visitor statistics with GoatCounter (https://www.goatcounter.com).
 * OFF by default. Nothing is loaded and no request leaves the visitor's browser unless every condition
 * in decide() is met — see site-config.js. Loaded with `defer` on every page.
 *
 * What is counted when active:
 *   - one page view per page, with the clean path (e.g. /projects/tic-tac-toe/) — never the ?theme= query
 *   - events for: CV download, LinkedIn / GitHub / XING profile links, project source links, email contact
 */
(function (global) {
  'use strict';

  var CONSENT_KEY = 'rinell-portfolio-analytics-consent';
  // GoatCounter site codes are short lowercase identifiers (letters, digits, hyphens).
  var CODE_RE = /^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/;
  var SCRIPT_SRC = 'https://gc.zgo.at/count.js';

  /** Pure decision: should statistics run for this page view? */
  function decide(config, env) {
    var a = (config && config.analytics) || {};
    if (a.enabled !== true) return { state: 'off', reason: 'disabled in site-config.js' };
    if (!CODE_RE.test(a.goatcounterCode || '')) return { state: 'off', reason: 'no valid goatcounterCode in site-config.js' };
    if (config.legalPagesComplete !== true) return { state: 'off', reason: 'legal pages are not complete (legalPagesComplete is false)' };
    if (!env.http) return { state: 'off', reason: 'page is not served over http(s)' };
    if (env.optOut) return { state: 'off', reason: 'browser sends Do Not Track / Global Privacy Control' };
    if (a.requireConsent !== false) {
      if (env.consent === 'granted') return { state: 'on', reason: 'visitor agreed' };
      if (env.consent === 'denied') return { state: 'off', reason: 'visitor declined' };
      return { state: 'ask', reason: 'waiting for the visitor to choose' };
    }
    return { state: 'on', reason: 'consent prompt switched off in site-config.js' };
  }

  /** Clean path for the page view: no query string, no "index.html". */
  function cleanPath(pathname) {
    var p = String(pathname || '/').replace(/index\.html$/, '');
    return p.charAt(0) === '/' ? p : '/' + p;
  }

  /** Event name for a clicked link, or null if the link is not tracked. GoatCounter event names must not start with "/". */
  function eventName(href, isCv) {
    if (isCv) return 'cv-download';
    if (!href) return null;
    if (/^mailto:/i.test(href)) return 'contact-email';
    var m;
    try { m = new URL(href, 'https://example.invalid/'); } catch (e) { return null; }
    var host = m.hostname.replace(/^www\./, '');
    if (/\.pdf$/i.test(m.pathname) && host === 'example.invalid') return 'cv-download';
    if (host === 'linkedin.com') return 'outbound-linkedin';
    if (host === 'xing.com') return 'outbound-xing';
    if (host === 'github.com') {
      var parts = m.pathname.split('/').filter(Boolean);
      if (parts[0] && parts[0].toLowerCase() === 't1n3ll') return parts[1] ? 'source-' + parts[1].toLowerCase() : 'outbound-github';
    }
    return null;
  }

  var api = { CONSENT_KEY: CONSENT_KEY, SCRIPT_SRC: SCRIPT_SRC, decide: decide, cleanPath: cleanPath, eventName: eventName };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  // ── Browser ───────────────────────────────────────────────────────────
  var doc = global.document;
  var config = global.SITE_CONFIG || {};
  var root = doc.documentElement.getAttribute('data-root') || '';
  // Interface text follows the visitor's language (assets/js/i18n.js). Inside the authoritative German privacy text the
  // settings box stays German, so it reads consistently with the surrounding legal wording.
  function t(key, english, vars) { var I = global.PortfolioI18n; return I && I.t ? I.t(key, english, vars) : english; }
  var DE = {
    region: 'Besucherstatistik', title: 'Anonyme Besucherstatistik?',
    text: 'Mit Ihrer Erlaubnis zähle ich Seitenaufrufe mit GoatCounter – ohne Cookies und ohne persönliches Profil.',
    details: 'Details', allow: 'Erlauben', deny: 'Nein, danke',
    statusOn: 'Sie haben der Besucherstatistik zugestimmt.', statusOff: 'Die Besucherstatistik ist für Sie ausgeschaltet.',
    statusAsk: 'Sie haben noch keine Wahl getroffen.', inactive: 'Die Besucherstatistik ist auf dieser Website derzeit nicht aktiv.',
    saved: 'Ihre Wahl wurde gespeichert.'
  };
  function strings(context) {
    var holder = context && context.closest ? context.closest('[lang]') : null;
    var lang = (holder ? holder.getAttribute('lang') : doc.documentElement.lang) || '';
    if (lang.slice(0, 2) === 'de') return DE;
    return {
      region: t('analytics.region', 'Visitor statistics'), title: t('analytics.title', 'Anonymous visit statistics?'),
      text: t('analytics.text', 'With your permission I count page visits with GoatCounter — no cookies and no personal profile.'),
      details: t('analytics.details', 'Details'), allow: t('analytics.allow', 'Allow'), deny: t('analytics.deny', 'No thanks'),
      statusOn: t('analytics.status-on', 'You allowed visitor statistics.'), statusOff: t('analytics.status-off', 'Visitor statistics are off for you.'),
      statusAsk: t('analytics.status-ask', 'You have not made a choice yet.'), inactive: t('analytics.inactive', 'Visitor statistics are currently not active on this site.'),
      saved: t('analytics.saved', 'Your choice has been saved.')
    };
  }

  function readConsent() { try { return global.localStorage.getItem(CONSENT_KEY); } catch (e) { return null; } }
  function writeConsent(v) { try { global.localStorage.setItem(CONSENT_KEY, v); } catch (e) { /* ignore */ } }
  function env() {
    var nav = global.navigator || {};
    return {
      http: /^https?:$/.test(global.location.protocol),
      optOut: nav.globalPrivacyControl === true || nav.doNotTrack === '1' || global.doNotTrack === '1',
      consent: readConsent()
    };
  }

  var loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    // Clean path (no ?theme=), and no automatic click binding — events are sent explicitly below.
    global.goatcounter = { path: cleanPath(global.location.pathname), no_events: true };
    var s = doc.createElement('script');
    s.async = true;
    s.src = SCRIPT_SRC;
    s.setAttribute('data-goatcounter', 'https://' + config.analytics.goatcounterCode + '.goatcounter.com/count');
    doc.head.appendChild(s);
  }

  function count(name, title) {
    var gc = global.goatcounter;
    if (!loaded || !name || !gc || typeof gc.count !== 'function') return;
    gc.count({ path: name, title: (title || name).trim().slice(0, 80), event: true });
  }

  doc.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    count(eventName(a.getAttribute('href'), !!a.closest('[data-cv]')), a.textContent.replace(/\s+/g, ' '));
  }, true);
  var composer = doc.getElementById('mail-composer');
  if (composer) composer.addEventListener('submit', function () { count('contact-email', 'Contact form (email app)'); });

  var banner = null;
  function hideBanner() { if (banner) { banner.remove(); banner = null; } }
  function choose(value) {
    writeConsent(value);
    hideBanner();
    current = decide(config, env());
    if (current.state === 'on') load();
    renderSettings(true);
  }
  function fillBanner() {
    var T = strings(doc.documentElement);
    banner.setAttribute('aria-label', T.region);
    banner.innerHTML = '<p><strong>' + T.title + '</strong> ' + T.text + ' <a href="' + root + 'datenschutz/">' + T.details + '</a></p>' +
      '<div class="consent-actions"><button type="button" class="btn btn-outline" data-consent="granted">' + T.allow + '</button>' +
      '<button type="button" class="btn btn-outline" data-consent="denied">' + T.deny + '</button></div>';
  }
  function showBanner() {
    banner = doc.createElement('section');
    banner.className = 'consent-banner';
    fillBanner();
    banner.addEventListener('click', function (e) {
      var b = e.target.closest('[data-consent]');
      if (b) choose(b.getAttribute('data-consent'));
    });
    doc.body.appendChild(banner);
  }

  /** On the privacy page: let visitors see and change their choice at any time. */
  function renderSettings(saved) {
    var box = doc.querySelector('[data-analytics-settings]');
    if (!box) return;
    var T = strings(box);
    var message = saved ? T.saved : '';
    var configured = decide(config, { http: true, optOut: false, consent: 'granted' }).state === 'on';
    if (!configured) { box.innerHTML = '<p>' + T.inactive + '</p>'; return; }
    var c = readConsent();
    box.innerHTML = '<p class="consent-status" role="status">' + (message ? message + ' ' : '') +
      (c === 'granted' ? T.statusOn : c === 'denied' ? T.statusOff : T.statusAsk) + '</p>' +
      '<div class="consent-actions"><button type="button" class="btn btn-outline" data-consent="granted">' + T.allow + '</button>' +
      '<button type="button" class="btn btn-outline" data-consent="denied">' + T.deny + '</button></div>';
    box.querySelectorAll('[data-consent]').forEach(function (b) {
      b.addEventListener('click', function () { choose(b.getAttribute('data-consent')); });
    });
  }

  var current = decide(config, env());
  if (current.state === 'on') load();
  else if (current.state === 'ask' && !doc.querySelector('[data-analytics-settings]')) showBanner();
  renderSettings();
  // Re-render interface text when the visitor switches language.
  doc.addEventListener('portfolio:languagechange', function () { if (banner) fillBanner(); renderSettings(); });

  global.PortfolioAnalytics = {
    get state() { return current.state; },
    get reason() { return current.reason; },
    get loaded() { return loaded; }
  };
})(this);
