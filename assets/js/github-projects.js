/*
 * "More from GitHub": a small, automatically chosen selection of public repositories (see MAINTENANCE.md).
 * Loaded with `defer` on the home page; settings live in site-config.js → github.
 *
 *   1. When the section comes near the screen, the browser asks GitHub's public API for the owner's repositories
 *      (one request, no token, no cookies; the browser's normal HTTP cache and GitHub's ETag avoid repeat downloads).
 *   2. Eligible: owned by the account, public, not archived/disabled/empty, not a fork, not one of the featured
 *      case studies, not the portfolio itself, and without the opt-out topic (default "portfolio-hide").
 *   3. Ranked: repositories with a description and a detected language first; then most recent push; then stars; then name.
 *   4. Rotation: the most recently pushed repository is always shown; the other places rotate weekly through the
 *      rest of the candidate pool. Everyone sees the same selection during the same week (weeks start Monday, UTC).
 * If GitHub cannot be reached (offline, rate limit, error), no cards are shown: a short note and the link to the GitHub
 * profile remain. (A saved copy is deliberately not used: it could still show a repository hidden since it was saved.)
 * Remote text is only ever inserted as plain text, never as HTML.
 */
(function (global) {
  'use strict';

  var DEFAULTS = { user: 'T1N3LL', show: 4, poolSize: 8, hideTopic: 'portfolio-hide', featuredRepos: [], includeForks: false, enabled: true };
  var WEEK_MS = 7 * 24 * 3600 * 1000;
  var MONDAY_EPOCH = Date.UTC(1970, 0, 5); // the first Monday after 1 Jan 1970
  var NAME_RE = /^[A-Za-z0-9._-]{1,100}$/;

  function settings(config) {
    var g = (config && config.github) || {};
    var s = {};
    Object.keys(DEFAULTS).forEach(function (k) { s[k] = g[k] === undefined ? DEFAULTS[k] : g[k]; });
    s.show = Math.max(1, Math.min(6, parseInt(s.show, 10) || DEFAULTS.show));
    s.poolSize = Math.max(s.show, parseInt(s.poolSize, 10) || DEFAULTS.poolSize);
    return s;
  }

  /** Plain, single-line text: control characters removed, whitespace collapsed, length capped. */
  function cleanText(value, max) {
    if (typeof value !== 'string') return '';
    var s = value.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim();
    if (s.length > max) s = s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
    return s;
  }
  function hasDescription(repo) {
    var d = cleanText(repo.description, 400);
    return d.length >= 10 && d.toLowerCase() !== String(repo.name).toLowerCase();
  }

  /** Is this repository allowed in the showcase? Returns null if yes, otherwise the reason. */
  function exclusionReason(repo, s) {
    if (!repo || typeof repo !== 'object') return 'not a repository';
    if (!NAME_RE.test(repo.name || '')) return 'unexpected name';
    var user = String(s.user).toLowerCase(), name = repo.name.toLowerCase();
    if (!repo.owner || String(repo.owner.login).toLowerCase() !== user) return 'not owned by ' + s.user;
    if (repo.private === true || (repo.visibility && repo.visibility !== 'public')) return 'not public';
    if (repo.archived) return 'archived';
    if (repo.disabled) return 'disabled';
    if (repo.fork && !s.includeForks) return 'fork';
    if (repo.size === 0) return 'empty';
    if (name === user + '.github.io') return 'the portfolio itself';
    if ((s.featuredRepos || []).some(function (f) { return String(f).toLowerCase() === name; })) return 'already a featured case study';
    if ((repo.topics || []).map(function (t) { return String(t).toLowerCase(); }).indexOf(String(s.hideTopic).toLowerCase()) !== -1) return 'hidden with the topic "' + s.hideTopic + '"';
    return null;
  }

  function day(iso) { var t = Date.parse(iso); return isNaN(t) ? 0 : Math.floor(t / 86400000); }
  /** Best first: described + language, then most recent push (by day), then stars, then name. */
  function compare(a, b) {
    var ta = hasDescription(a) && a.language ? 0 : 1, tb = hasDescription(b) && b.language ? 0 : 1;
    return ta - tb || day(b.pushed_at) - day(a.pushed_at) || (b.stargazers_count || 0) - (a.stargazers_count || 0) ||
      (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0);
  }
  function rank(repos, s) {
    return (Array.isArray(repos) ? repos : []).filter(function (r) { return exclusionReason(r, s) === null; }).slice().sort(compare);
  }

  /** Weeks since Monday 5 January 1970 (UTC): the same number for everyone from Monday 00:00 to Sunday 23:59 UTC. */
  function weekNumber(date) { return Math.floor(((date instanceof Date ? date.getTime() : Date.now()) - MONDAY_EPOCH) / WEEK_MS); }

  /**
   * This week's selection from ranked repositories: the newest stays first; the remaining places rotate through the
   * rest of the pool, a few positions further each week. Shown in ranking order.
   */
  function pickForWeek(ranked, s, date) {
    var pool = ranked.slice(0, s.poolSize);
    if (pool.length <= s.show) return pool;
    var rest = pool.slice(1), k = s.show - 1, start = (weekNumber(date) * k) % rest.length, chosen = [pool[0]];
    for (var i = 0; i < k; i++) chosen.push(rest[(start + i) % rest.length]);
    return chosen.sort(function (a, b) { return pool.indexOf(a) - pool.indexOf(b); });
  }

  /** What a card shows: only plain text and a link built from the validated owner and name. */
  function card(repo, s) {
    return {
      name: repo.name,
      description: cleanText(repo.description, 180),
      language: cleanText(repo.language, 30),
      url: 'https://github.com/' + encodeURIComponent(s.user) + '/' + encodeURIComponent(repo.name)
    };
  }
  function select(repos, s, date) { return pickForWeek(rank(repos, s), s, date).map(function (r) { return card(r, s); }); }

  var api = { DEFAULTS: DEFAULTS, settings: settings, cleanText: cleanText, exclusionReason: exclusionReason, rank: rank,
    weekNumber: weekNumber, pickForWeek: pickForWeek, card: card, select: select };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  // ── Browser ───────────────────────────────────────────────────────────
  var doc = global.document;
  var section = doc.querySelector('[data-github-projects]');
  if (!section) return;
  var s = settings(global.SITE_CONFIG);
  var grid = section.querySelector('.repo-grid');
  var note = section.querySelector('[data-github-note]');
  var I18n = global.PortfolioI18n || null;
  function t(key, english, vars) { return I18n ? I18n.t(key, english, vars) : english.replace(/\{(\w+)\}/g, function (m, k) { return vars && k in vars ? vars[k] : m; }); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  var state = { status: 'waiting', source: null, reason: null, cards: [] };
  global.PortfolioGitHub = state;

  function render() {
    if (!grid) return;
    var items = state.cards.map(function (c) {
      var li = el('li', 'repo-card');
      if (c.language) {
        var lang = el('p', 'repo-language');
        lang.appendChild(el('span', 'visually-hidden', t('ui.github-language', 'Main language:') + ' '));
        lang.appendChild(doc.createTextNode(c.language));
        lang.setAttribute('translate', 'no');
        li.appendChild(lang);
      }
      var h = el('h4', 'repo-name', c.name);
      h.setAttribute('translate', 'no');
      li.appendChild(h);
      var d = el('p', 'repo-description', c.description || t('ui.github-no-description', 'No description on GitHub yet.'));
      if (c.description) d.setAttribute('lang', 'en');
      li.appendChild(d);
      var a = el('a', 'repo-link');
      a.href = c.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.appendChild(doc.createTextNode(t('ui.github-view', 'View repository') + ' '));
      a.appendChild(el('span', 'arrow', '↗')).setAttribute('aria-hidden', 'true');
      a.appendChild(el('span', 'visually-hidden', ' ' + t('ui.github-view-detail', '{name} (opens in a new tab)', { name: c.name })));
      li.appendChild(a);
      return li;
    });
    grid.replaceChildren.apply(grid, items);
    grid.hidden = !items.length;
    if (note) {
      note.hidden = state.status !== 'unavailable';
      note.textContent = note.hidden ? '' : t('ui.github-unavailable', 'The current list could not be loaded from GitHub just now. All my projects are on my GitHub profile.');
    }
    doc.dispatchEvent(new CustomEvent('portfolio:contentchange', { detail: { source: 'github' } }));
  }

  function getJson(url, options, timeoutMs) {
    var ctrl = global.AbortController ? new AbortController() : null;
    var timer = ctrl ? global.setTimeout(function () { ctrl.abort(); }, timeoutMs) : null;
    if (ctrl) options.signal = ctrl.signal;
    return global.fetch(url, options).then(function (res) {
      if (timer) global.clearTimeout(timer);
      if (!res.ok) {
        var limited = (res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0';
        throw new Error(limited ? 'rate-limited' : 'http-' + res.status);
      }
      return res.json();
    }, function (e) { if (timer) global.clearTimeout(timer); throw new Error(e && e.name === 'AbortError' ? 'timeout' : 'network'); });
  }

  function unavailable(reason) {
    state.status = 'unavailable';
    state.reason = reason;
    state.cards = [];
    render();
  }

  function load() {
    state.status = 'loading';
    var url = 'https://api.github.com/users/' + encodeURIComponent(s.user) + '/repos?type=owner&sort=pushed&per_page=100';
    getJson(url, { headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', referrerPolicy: 'no-referrer' }, 6000)
      .then(function (repos) {
        if (!Array.isArray(repos)) throw new Error('unexpected-response');
        state.source = 'github';
        state.cards = select(repos, s, new Date());
        state.status = 'ok';
        render();
      })
      .catch(function (e) { unavailable(e.message); });
  }

  if (!s.enabled || !/^https?:$/.test(global.location.protocol) || !global.fetch) {
    if (grid) grid.hidden = true;
    state.status = 'off';
    return;
  }
  // Ask GitHub only when the section is about to be seen (visitors who never scroll there send no request).
  if ('IntersectionObserver' in global) {
    var seen = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      seen.disconnect();
      load();
    }, { rootMargin: '600px 0px' });
    seen.observe(section);
  } else {
    load();
  }
  doc.addEventListener('portfolio:languagechange', function () { if (state.status === 'ok' || state.status === 'unavailable') render(); });
})(this);
