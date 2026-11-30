/*
 * Page behaviour shared by every page. Loaded with `defer`.
 * Requires site-config.js and theme.js (both loaded synchronously in <head>).
 */
(function () {
  'use strict';

  var Theme = window.PortfolioTheme;
  var config = window.SITE_CONFIG || {};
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
      var subject = String(data.get('subject') || '').trim() || 'Hello Rinell — Portfolio enquiry';
      var lines = [String(data.get('message') || '').trim(), ''];
      var name = String(data.get('name') || '').trim();
      var email = String(data.get('email') || '').trim();
      if (name) lines.push('— ' + name);
      if (email) lines.push('Reply to: ' + email);
      var to = composer.getAttribute('data-to');
      location.href = 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join('\n'));
      var note = document.getElementById('composer-status');
      if (note) note.textContent = 'Your email app should open with the message ready to send. If nothing happens, write to ' + to + '.';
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

  /* ── Appearance dialog (built here so every page shares one definition) ── */
  var trigger = document.getElementById('open-studio');
  if (!trigger || typeof HTMLDialogElement !== 'function') { if (trigger) trigger.hidden = true; return; }

  var OPTIONS = [
    { key: 'thoughtful', note: 'Warm · editorial' },
    { key: 'modern', note: 'Clear · technical' },
    { key: 'creative', note: 'Bold · expressive' },
    { key: 'classic', note: 'The original · dark' }
  ];
  var dialog = document.createElement('dialog');
  dialog.className = 'studio-dialog';
  dialog.id = 'studio-dialog';
  dialog.setAttribute('aria-labelledby', 'studio-heading');
  dialog.setAttribute('aria-describedby', 'studio-intro');
  dialog.innerHTML =
    '<div class="modal-header"><div><p class="modal-kicker">Appearance</p><h2 class="modal-title" id="studio-heading">Choose a design</h2></div>' +
    '<button class="icon-button" type="button" data-close aria-label="Close appearance settings"><span aria-hidden="true">×</span></button></div>' +
    '<p class="studio-intro" id="studio-intro">Same content, four complete visual directions. Classic is the original version of this portfolio.</p>' +
    '<fieldset class="studio-options"><legend class="visually-hidden">Portfolio design</legend>' +
    OPTIONS.map(function (o) {
      return '<label class="theme-option" data-choice="' + o.key + '">' +
        '<input type="radio" name="portfolio-theme" value="' + o.key + '">' +
        '<span class="theme-mini" aria-hidden="true"><b></b><i></i><i></i></span>' +
        '<span class="check" aria-hidden="true">✓</span>' +
        '<span class="theme-caption"><strong>' + LABELS[o.key] + '</strong><small>' + o.note + '</small></span></label>';
    }).join('') +
    '</fieldset>' +
    '<p class="studio-help">Your choice is saved only in this browser and does not change the site for anyone else. ' +
    'A copied link opens the portfolio in the selected design.</p>' +
    '<div class="studio-footer">' +
    '<div class="studio-actions"><button class="btn" type="button" data-copy>Copy link to this design</button>' +
    '<button class="btn btn-outline" type="button" data-reset>Use published default</button></div>' +
    '<p class="studio-status" role="status" aria-live="polite"></p></div>';
  document.body.appendChild(dialog);

  var radios = dialog.querySelectorAll('input[name="portfolio-theme"]');
  var status = dialog.querySelector('.studio-status');

  function sync() {
    radios.forEach(function (r) { r.checked = r.value === Theme.current; });
    applySectionOrder(Theme.current);
  }
  function describeSource() {
    if (Theme.source === 'default') return LABELS[Theme.current] + ' is the published default.';
    if (Theme.source === 'link') return LABELS[Theme.current] + ' was opened from a shared link.';
    return LABELS[Theme.current] + ' is saved as your choice in this browser.';
  }

  trigger.addEventListener('click', function () {
    sync();
    status.textContent = describeSource();
    dialog.showModal();
  });
  dialog.querySelector('[data-close]').addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });

  radios.forEach(function (radio) {
    radio.addEventListener('change', function () {
      if (!radio.checked) return;
      Theme.choose(radio.value);
      sync();
      status.textContent = LABELS[radio.value] + ' design selected and saved in this browser.';
    });
  });

  dialog.querySelector('[data-reset]').addEventListener('click', function () {
    Theme.reset();
    sync();
    status.textContent = 'Showing the published default (' + LABELS[Theme.current] + '). Your saved choice was removed.';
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
    var text = url.toString();
    var done = function () { status.textContent = 'Link copied: ' + text; };
    var fallback = function () {
      var box = document.createElement('textarea');
      box.value = text; box.setAttribute('readonly', ''); box.style.position = 'fixed'; box.style.opacity = '0';
      dialog.appendChild(box); box.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      box.remove();
      if (ok) done(); else status.textContent = 'Copy this link: ' + text;
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  });
})();
