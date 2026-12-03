/*
 * Page behaviour shared by every page. Loaded with `defer`.
 * Requires site-config.js and theme.js (both loaded synchronously in <head>).
 */
(function () {
  'use strict';

  var Theme = window.PortfolioTheme;
  var I18n = window.PortfolioI18n || null;
  var config = window.SITE_CONFIG || {};
  /** Interface text in the visitor's language (falls back to English). */
  function t(key, english, vars) { return I18n ? I18n.t(key, english, vars) : english.replace(/\{(\w+)\}/g, function (m, k) { return vars && k in vars ? vars[k] : m; }); }
  var root = document.documentElement;
  var siteRoot = root.getAttribute('data-root') || '';
  var LABELS = { thoughtful: 'Thoughtful', modern: 'Modern', creative: 'Creative', classic: 'Classic' };

  /* ── Opening the site straight from disk: make folder links point at index.html ── */
  if (location.protocol === 'file:') {
    document.querySelectorAll('a[href]').forEach(function (a) {
      var href = a.getAttribute('href');
      if (/^[a-z]+:/i.test(href) || href.charAt(0) === '#' || href.charAt(0) === '/') return;
      a.setAttribute('href', href.replace(/(^|\/)(#|$)/, '$1index.html$2'));
    });
  }

  /* ── Section order: Classic keeps the original About → Skills → Courses → Projects → Contact flow.
        CSS `order` prevents a visual jump; moving the DOM keeps keyboard/screen-reader order matching. ── */
  var main = document.querySelector('main[data-reorder]');
  var originalOrder = main ? Array.prototype.slice.call(main.children) : [];
  function applySectionOrder(theme) {
    if (!main) return;
    var ordered = originalOrder.slice();
    if (theme === 'classic') {
      var classicOrder = ['hero', 'about', 'skills', 'learning', 'work', 'contact'];
      ordered.sort(function (a, b) {
        var ia = classicOrder.indexOf(a.id), ib = classicOrder.indexOf(b.id);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
    }
    ordered.forEach(function (node) { main.appendChild(node); });
  }
  applySectionOrder(Theme.current);

  /* ── Headings never split a word: if a heading's longest word is wider than the line at the design's size (big display
        type on narrow phones, long German/French words, larger browser text), scale that heading down just enough —
        never below half its designed size or three quarters of the page's base text size (both follow the reader's text size).
        Headings that already fit are left exactly as designed. ── */
  var wordRange = document.createRange();
  /** Rendered width of the widest unbreakable piece of text in el (a word may still break after "-" or a soft hyphen). */
  function widestWord(el) {
    var widest = 0, walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      var node = walker.currentNode, re = /[^\s\-\u00ad]+[\-\u00ad]?/g, m;
      while ((m = re.exec(node.data))) {
        wordRange.setStart(node, m.index); wordRange.setEnd(node, m.index + m[0].length);
        var rects = wordRange.getClientRects(), w = 0;
        for (var i = 0; i < rects.length; i++) w += rects[i].width; // a split word still adds up to its full width
        if (w > widest) widest = w;
      }
    }
    return widest;
  }
  /** Width a heading's lines can actually use: its own content box, but never wider than any ancestor's content box
      (an ancestor stretched by this very heading's long word must not count as room). */
  function lineWidth(el) {
    var es = getComputedStyle(el), pad = parseFloat(es.paddingLeft) + parseFloat(es.paddingRight);
    var room = el.clientWidth - pad;
    for (var a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      var as = getComputedStyle(a);
      if (!a.clientWidth || as.display === 'contents' || as.display === 'inline') continue;
      room = Math.min(room, a.clientWidth - parseFloat(as.paddingLeft) - parseFloat(as.paddingRight) - pad);
    }
    return Math.min(room, document.documentElement.clientWidth - pad);
  }
  function fitHeadings() {
    // Headings, plus display-size text that behaves like them (Classic's stat numbers, the About lead line).
    document.querySelectorAll('main h1, main h2, main h3, main .stat-num, main .about-lead').forEach(function (el) {
      if (el.style.fontSize) el.style.fontSize = '';
      if (!el.offsetParent) return;
      // Content not currently shown (e.g. inside a closed "View all courses") cannot be measured; it is fitted when opened.
      if (el.checkVisibility && !el.checkVisibility()) return;
      var base = parseFloat(getComputedStyle(el).fontSize);
      var floor = Math.min(base, Math.max(base * 0.5, parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.75));
      for (var i = 0; i < 3; i++) {
        var room = lineWidth(el), widest = widestWord(el);
        if (room <= 0 || widest <= room + 0.5) break;
        var size = Math.max(floor, parseFloat(getComputedStyle(el).fontSize) * (room / widest) * 0.98);
        // Relative to the surrounding text (em), so the heading still follows the reader's browser text size.
        el.style.fontSize = (size / parseFloat(getComputedStyle(el.parentElement).fontSize)).toFixed(4) + 'em';
        if (size <= floor) break;
      }
    });
  }
  var fitTimer;
  function refit() { clearTimeout(fitTimer); fitTimer = setTimeout(fitHeadings, 60); }
  fitHeadings();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHeadings);
  // Glyphs needed only by translated text (accents etc.) can arrive after fonts.ready: measure again when they do.
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', refit);
  window.addEventListener('resize', refit);
  // A reader changing the browser text size while the page is open fires no event: watch an invisible 10rem-wide marker (rem follows that setting).
  if ('ResizeObserver' in window) {
    var emProbe = document.createElement('span');
    emProbe.setAttribute('aria-hidden', 'true');
    emProbe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:10rem;height:0;overflow:hidden;top:0;left:0';
    document.body.appendChild(emProbe);
    new ResizeObserver(refit).observe(emProbe);
  }
  document.addEventListener('portfolio:languagechange', fitHeadings);
  // Content drawn from data files (courses, GitHub repositories) arrives after the first measurement.
  document.addEventListener('portfolio:contentchange', refit);

  /* ── Header: mobile menu + compact-on-scroll (used by Classic) ── */
  var header = document.querySelector('.site-header');
  var menuButton = document.querySelector('.menu-toggle');
  function setMenu(open) {
    if (!header || !menuButton) return;
    header.classList.toggle('menu-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
  }
  if (menuButton) {
    menuButton.addEventListener('click', function () { setMenu(menuButton.getAttribute('aria-expanded') !== 'true'); });
    header.querySelectorAll('.nav-links a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && header.classList.contains('menu-open')) { setMenu(false); menuButton.focus(); }
    });
  }
  if (header) {
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 60); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ── XING (configured in site-config.js; hidden while empty) ── */
  var xing = typeof config.xingUrl === 'string' ? config.xingUrl.trim() : '';
  if (/^https:\/\/(www\.)?xing\.com\//i.test(xing)) {
    document.querySelectorAll('[data-link="xing"]').forEach(function (el) {
      var a = el.tagName === 'A' ? el : el.querySelector('a');
      if (a) a.href = xing;
      el.hidden = false;
    });
  }

  /* ── CV: only reveal the buttons once the PDF really exists on the server ── */
  var cvPath = typeof config.cvPath === 'string' ? config.cvPath.trim() : '';
  var cvElements = document.querySelectorAll('[data-cv]');
  if (cvPath && cvElements.length && /^https?:$/.test(location.protocol) && window.fetch) {
    var cvUrl = siteRoot + cvPath;
    fetch(cvUrl, { method: 'HEAD', cache: 'no-cache' }).then(function (res) {
      var type = res.headers.get('content-type') || '';
      if (!res.ok || type.indexOf('pdf') === -1) return;
      cvElements.forEach(function (el) {
        var a = el.tagName === 'A' ? el : el.querySelector('a');
        if (a) {
          a.href = cvUrl;
          a.setAttribute('download', config.cvFileName || 'CV.pdf');
          a.setAttribute('type', 'application/pdf');
        }
        el.hidden = false;
      });
    }).catch(function () { /* stay hidden */ });
  }

  /* ── Classic contact form: composes an email in the visitor's own mail app. Nothing is sent by this site. ── */
  var composer = document.getElementById('mail-composer');
  if (composer) {
    composer.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!composer.reportValidity()) return;
      var data = new FormData(composer);
      var subject = String(data.get('subject') || '').trim() || t('ui.mail-subject', 'Hello Rinell — Portfolio enquiry');
      var lines = [String(data.get('message') || '').trim(), ''];
      var name = String(data.get('name') || '').trim();
      var email = String(data.get('email') || '').trim();
      if (name) lines.push('— ' + name);
      if (email) lines.push(t('ui.mail-reply-to', 'Reply to: {email}', { email: email }));
      var to = composer.getAttribute('data-to');
      location.href = 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join('\n'));
      var note = document.getElementById('composer-status');
      if (note) note.textContent = t('ui.mail-opened', 'Your email app should open with the message ready to send. If nothing happens, write to {to}.', { to: to });
    });
  }

  /* ── Classic scroll reveal ── */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry, i) {
        if (!entry.isIntersecting) return;
        setTimeout(function () { entry.target.classList.add('visible'); }, i * 80);
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.1 });
    reveals.forEach(function (el) { observer.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('visible'); });
  }

  /* ── Appearance & language dialog (built here so every page shares one definition) ── */
  var trigger = document.getElementById('open-studio');
  var langTrigger = document.getElementById('open-language');
  if (!trigger || typeof HTMLDialogElement !== 'function') {
    if (trigger) trigger.hidden = true;
    if (langTrigger) langTrigger.hidden = true;
    return;
  }

  var THEME_KEYS = ['thoughtful', 'modern', 'creative', 'classic'];
  var LANGS = I18n ? I18n.LANGS : ['en'];
  // All interface text of the dialog, re-read whenever the language changes.
  function ui() {
    return {
      kicker: t('ui.appearance', 'Appearance'),
      title: t('ui.choose-design', 'Choose a design'),
      close: t('ui.close-settings', 'Close appearance and language settings'),
      intro: t('ui.design-intro', 'Same content, four complete visual directions. Classic is the original version of this portfolio.'),
      designLegend: t('ui.design-legend', 'Portfolio design'),
      notes: {
        thoughtful: t('ui.note-thoughtful', 'Warm · editorial'),
        modern: t('ui.note-modern', 'Clear · technical'),
        creative: t('ui.note-creative', 'Bold · expressive'),
        classic: t('ui.note-classic', 'The original · dark')
      },
      langLegend: t('ui.language', 'Language'),
      help: t('ui.design-help', 'Your choices are saved only in this browser and do not change the site for anyone else. A copied link opens the portfolio in the selected design and language.'),
      copy: t('ui.copy-link', 'Copy link to this design'),
      reset: t('ui.use-default', 'Use published default')
    };
  }

  var dialog = document.createElement('dialog');
  dialog.className = 'studio-dialog';
  dialog.id = 'studio-dialog';
  dialog.setAttribute('aria-labelledby', 'studio-heading');
  dialog.setAttribute('aria-describedby', 'studio-intro');
  dialog.innerHTML =
    '<div class="modal-header"><div><p class="modal-kicker" data-ui="kicker"></p><h2 class="modal-title" id="studio-heading" data-ui="title"></h2></div>' +
    '<button class="icon-button" type="button" data-close><span aria-hidden="true">×</span></button></div>' +
    '<p class="studio-intro" id="studio-intro" data-ui="intro"></p>' +
    '<fieldset class="studio-options"><legend class="visually-hidden" data-ui="designLegend"></legend>' +
    THEME_KEYS.map(function (key) {
      return '<label class="theme-option" data-choice="' + key + '">' +
        '<input type="radio" name="portfolio-theme" value="' + key + '">' +
        '<span class="theme-mini" aria-hidden="true"><b></b><i></i><i></i></span>' +
        '<span class="check" aria-hidden="true">✓</span>' +
        '<span class="theme-caption"><strong translate="no">' + LABELS[key] + '</strong><small data-note="' + key + '"></small></span></label>';
    }).join('') +
    '</fieldset>' +
    (I18n ? '<fieldset class="lang-options"><legend class="studio-section-title" id="lang-legend" data-ui="langLegend"></legend><div class="lang-choices">' +
      LANGS.map(function (l) {
        return '<label class="lang-option"><input type="radio" name="portfolio-language" value="' + l + '">' +
          '<span lang="' + l + '" translate="no">' + I18n.name(l) + '</span></label>';
      }).join('') + '</div></fieldset>' : '') +
    '<p class="studio-help" data-ui="help"></p>' +
    '<div class="studio-footer">' +
    '<div class="studio-actions"><button class="btn" type="button" data-copy data-ui="copy"></button>' +
    '<button class="btn btn-outline" type="button" data-reset data-ui="reset"></button></div>' +
    '<p class="studio-status" role="status" aria-live="polite"></p></div>';
  document.body.appendChild(dialog);

  // Keep keyboard focus clear of the pinned footer: reserve exactly its height (it grows with longer languages).
  var footer = dialog.querySelector('.studio-footer');
  function reserveFooter() { dialog.style.scrollPaddingBottom = (footer.offsetHeight + 16) + 'px'; }
  if ('ResizeObserver' in window) new ResizeObserver(reserveFooter).observe(footer);

  var radios = dialog.querySelectorAll('input[name="portfolio-theme"]');
  var langRadios = dialog.querySelectorAll('input[name="portfolio-language"]');
  var status = dialog.querySelector('.studio-status');

  /** Fill every interface string of the dialog and the header button in the current language. */
  function renderText() {
    var S = ui();
    dialog.querySelectorAll('[data-ui]').forEach(function (el) { el.textContent = S[el.getAttribute('data-ui')]; });
    dialog.querySelectorAll('[data-note]').forEach(function (el) { el.textContent = S.notes[el.getAttribute('data-note')]; });
    dialog.querySelector('[data-close]').setAttribute('aria-label', S.close);
    if (langTrigger && I18n) {
      var code = langTrigger.querySelector('.lang-code');
      if (code) code.textContent = I18n.current.toUpperCase();
      langTrigger.setAttribute('aria-label', t('ui.language-button', 'Language: {name}', { name: I18n.name(I18n.current) }));
    }
  }
  function sync() {
    radios.forEach(function (r) { r.checked = r.value === Theme.current; });
    langRadios.forEach(function (r) { r.checked = I18n && r.value === I18n.current; });
    applySectionOrder(Theme.current);
    fitHeadings(); // each design has its own type scale
  }
  function describeSource() {
    var name = LABELS[Theme.current];
    if (Theme.source === 'default') return t('ui.source-default', '{name} is the published default.', { name: name });
    if (Theme.source === 'link') return t('ui.source-link', '{name} was opened from a shared link.', { name: name });
    return t('ui.source-saved', '{name} is saved as your choice in this browser.', { name: name });
  }
  renderText();

  function open(focusLanguage) {
    sync();
    status.textContent = describeSource();
    dialog.showModal();
    reserveFooter();
    if (focusLanguage) {
      var checked = dialog.querySelector('input[name="portfolio-language"]:checked');
      if (checked) { checked.focus(); checked.scrollIntoView({ block: 'nearest' }); }
    }
  }
  trigger.addEventListener('click', function () { open(false); });
  if (langTrigger) {
    if (I18n) langTrigger.addEventListener('click', function () { open(true); });
    else langTrigger.hidden = true;
  }
  dialog.querySelector('[data-close]').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });

  radios.forEach(function (radio) {
    radio.addEventListener('change', function () {
      if (!radio.checked) return;
      Theme.choose(radio.value);
      sync();
      status.textContent = t('ui.design-selected', '{name} design selected and saved in this browser.', { name: LABELS[radio.value] });
    });
  });
  langRadios.forEach(function (radio) {
    radio.addEventListener('change', function () {
      if (!radio.checked || !I18n) return;
      I18n.choose(radio.value, function (ok) {
        sync();
        status.textContent = ok
          ? t('ui.language-selected', 'Language changed to {name}.', { name: I18n.name(radio.value) })
          : t('ui.language-failed', 'This language could not be loaded. Please try again.');
      });
    });
  });
  // Text changes (including the first translation on page load) must reach the dialog and the header button.
  document.addEventListener('portfolio:languagechange', function () { renderText(); });

  dialog.querySelector('[data-reset]').addEventListener('click', function () {
    Theme.reset();
    sync();
    status.textContent = t('ui.reset-done', 'Showing the published default ({name}). Your saved choice was removed.', { name: LABELS[Theme.current] });
  });

  dialog.querySelector('[data-copy]').addEventListener('click', function () {
    var url;
    if (location.protocol === 'file:') {
      url = new URL(document.body.getAttribute('data-page-path') || '', config.siteUrl || 'https://t1n3ll.github.io/');
    } else {
      url = new URL(location.href);
      url.hash = '';
    }
    url.searchParams.set('theme', Theme.current);
    if (I18n && I18n.current !== I18n.defaultLanguage()) url.searchParams.set('lang', I18n.current);
    else url.searchParams.delete('lang');
    var text = url.toString();
    var done = function () { status.textContent = t('ui.link-copied', 'Link copied: {url}', { url: text }); };
    var fallback = function () {
      var box = document.createElement('textarea');
      box.value = text; box.setAttribute('readonly', ''); box.style.position = 'fixed'; box.style.opacity = '0';
      dialog.appendChild(box); box.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      box.remove();
      if (ok) done(); else status.textContent = t('ui.copy-manually', 'Copy this link: {url}', { url: text });
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  });
})();
