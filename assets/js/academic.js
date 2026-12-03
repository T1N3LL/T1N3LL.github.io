/*
 * Academic results from ONE data file: assets/data/courses.json (see MAINTENANCE.md, "Adding a grade").
 * Loaded with `defer` on the home page. The same validation runs in Node (npm run check:data, the unit tests and the
 * GitHub check), so a mistake in the file is reported with the exact course and field.
 *
 * Model
 *   - Every entry has a module `code` (its stable identity: one entry per code; edit an entry instead of adding it twice).
 *   - `official` holds the figures of the latest official transcript. Entries marked "baseline": true are exactly the
 *     entries of that transcript; their count, types, grades and credits must reconcile with `official`.
 *   - Entries without "baseline" are results added since; only their credits are added to the official total.
 *   - The official average is never recalculated.
 *   - Privacy: only the five highlighted grades are published as numbers. Every other graded entry says "graded"; its
 *     number stays in the git-ignored private/grades.json and is only used by `npm run grades` (scripts/grades.mjs),
 *     which ranks all grades locally and writes the new top five into courses.json.
 *
 * What it fills in (elements marked data-academic="…" in index.html): the six topic cards (Learning), "Strongest results"
 * (five best grades), credits, the average note, the date lines, Classic's ECTS card and "View all courses".
 * If the file cannot be loaded or is broken, the HTML keeps its dated snapshot (also what visitors without JavaScript see).
 */
(function (global) {
  'use strict';

  /** The German scale: 1.0–4.0 pass, 5.0 fail. */
  var PASS_GRADES = [1.0, 1.3, 1.7, 2.0, 2.3, 2.7, 3.0, 3.3, 3.7, 4.0];
  var FAIL_GRADE = 5.0;
  var STATUSES = ['passed', 'failed', 'in-progress'];
  var TYPES = ['compulsory', 'additional'];
  var FIELDS = ['code', 'name', 'focus', 'type', 'category', 'semester', 'status', 'grade', 'ects', 'baseline', 'accredited'];
  var OFFICIAL_COUNTS = ['ects', 'entries', 'compulsory', 'graded', 'passOnly'];
  var TOP = 5;

  function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isText(v) { return typeof v === 'string' && v.trim() !== ''; }
  function gradeText(g) { return Number(g).toFixed(1); }
  function listGrades() { return PASS_GRADES.map(gradeText).join(', '); }
  /** Published number grade (one of the five highlights). */
  function isGraded(c) { return typeof c.grade === 'number' && PASS_GRADES.indexOf(c.grade) !== -1; }
  /** Graded entry, whether its number is published or kept private ("graded"). */
  function hasGrade(c) { return isGraded(c) || c.grade === 'graded'; }
  function validDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(s + 'T00:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }
  /** Transcript notation: "Winter24/25" or "Summer25". */
  function parseSemester(s) {
    var m = /^(?:Winter(\d{2})\/(\d{2})|Summer(\d{2}))$/.exec(typeof s === 'string' ? s : '');
    if (!m) return null;
    if (m[1] && (Number(m[1]) + 1) % 100 !== Number(m[2])) return null;
    return m[1] ? { season: 'winter', years: m[1] + '/' + m[2] } : { season: 'summer', years: m[3] };
  }
  function sum(list) { return Math.round(list.reduce(function (n, c) { return n + (typeof c.ects === 'number' ? c.ects : 0); }, 0) * 10) / 10; }

  /**
   * Check the whole file. Returns { fatal, errors, warnings, official, categories, courses }, where courses holds only
   * the entries without errors (each with its position `index`, counted from 0). Messages name the course and field.
   */
  function validate(data) {
    var errors = [], warnings = [];
    var out = { fatal: false, errors: errors, warnings: warnings, official: null, categories: [], courses: [] };
    function fatal(msg) { errors.push(msg); out.fatal = true; return out; }
    if (!isObject(data)) return fatal('The file must contain one JSON object { … } with "official", "categories" and "courses".');

    var o = data.official;
    if (!isObject(o)) return fatal('"official" is missing. It holds the figures from your latest official transcript.');
    if (!validDate(o.date)) errors.push('official → date: ' + JSON.stringify(o.date) + ' must be a real date written YYYY-MM-DD, e.g. "2026-11-23".');
    if (typeof o.average !== 'number' || o.average < 1 || o.average > 4 || Math.round(o.average * 10) !== o.average * 10) errors.push('official → average: ' + JSON.stringify(o.average) + ' must be a number from 1.0 to 4.0 with one decimal, e.g. 2.0.');
    OFFICIAL_COUNTS.forEach(function (k) {
      if (!Number.isInteger(o[k]) || o[k] < 0) errors.push('official → ' + k + ': ' + JSON.stringify(o[k]) + ' must be a whole number from your transcript.');
    });
    if (errors.length) { out.fatal = true; return out; }
    out.official = o;

    if (!Array.isArray(data.categories) || !data.categories.length) return fatal('"categories" must be a list [ … ] with at least one category.');
    var ids = {};
    data.categories.forEach(function (c, i) {
      var where = 'categories #' + (i + 1);
      if (!isObject(c) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.id || '')) { errors.push(where + ' → id: use lowercase letters, digits and hyphens, e.g. "web-design".'); return; }
      if (ids[c.id]) { errors.push(where + ' → id: "' + c.id + '" is used twice.'); return; }
      if (!isText(c.name)) { errors.push(where + ' ("' + c.id + '") → name: give the English name shown on the site.'); return; }
      if (c.showInLearning !== undefined && typeof c.showInLearning !== 'boolean') { errors.push(where + ' ("' + c.id + '") → showInLearning: use true or false.'); return; }
      ids[c.id] = true;
      out.categories.push(c);
    });
    if (out.categories.length !== data.categories.length) { out.fatal = true; return out; }

    if (!Array.isArray(data.courses)) return fatal('"courses" must be a list [ … ].');
    var seenCodes = {}, seenNames = {};
    data.courses.forEach(function (c, i) {
      var label = 'course #' + (i + 1) + (isObject(c) && isText(c.name) ? ' ("' + c.name.trim() + '")' : '');
      var problems = [];
      function bad(field, msg) { problems.push(label + ' → ' + field + ': ' + msg); }
      if (!isObject(c)) { errors.push(label + ': each course must be an object { … }.'); return; }
      Object.keys(c).forEach(function (k) {
        if (k.charAt(0) !== '_' && FIELDS.indexOf(k) === -1) bad(k, 'unknown field (check the spelling). Allowed: ' + FIELDS.join(', ') + '.');
      });
      if (!(typeof c.code === 'string' && /^[0-9]{4,10}$/.test(c.code))) bad('code', 'the module code from the transcript is required, as text in quotes, e.g. "7122005".');
      if (!isText(c.name)) bad('name', 'the official course name is required.');
      if (c.focus !== undefined && c.focus !== null && !isText(c.focus)) bad('focus', 'use text such as "Java", or leave it out.');
      if (TYPES.indexOf(c.type) === -1) bad('type', JSON.stringify(c.type) + ' must be "compulsory" or "additional".');
      if (!ids[c.category]) bad('category', JSON.stringify(c.category) + ' is not one of: ' + Object.keys(ids).join(', ') + '.');
      if (!parseSemester(c.semester)) bad('semester', JSON.stringify(c.semester) + ' must be written as on the transcript, e.g. "Winter26/27" or "Summer27".');
      if (STATUSES.indexOf(c.status) === -1) bad('status', JSON.stringify(c.status) + ' must be "passed", "failed" or "in-progress".');
      var g = c.grade;
      if (typeof g === 'string' && /^\d[.,]\d$/.test(g)) bad('grade', 'write the grade as a number without quotes, with a dot: ' + g.replace(',', '.') + '.');
      else if (c.status === 'passed' && !(g === 'pass' || g === 'graded' || PASS_GRADES.indexOf(g) !== -1)) {
        bad('grade', JSON.stringify(g) + (g === FAIL_GRADE ? ' means failed — set status to "failed", or correct the grade.' : ' is not valid. Use "graded" (number kept private, see npm run grades), "pass" for a module passed without a grade, or one of ' + listGrades() + ' for a highlighted result.'));
      } else if (c.status === 'failed' && !(g === null || g === undefined || g === FAIL_GRADE)) {
        bad('grade', 'a failed course has grade 5.0 (or null). ' + JSON.stringify(g) + ' is a pass — set status to "passed"?');
      } else if (c.status === 'in-progress' && !(g === null || g === undefined)) {
        bad('grade', 'a course still in progress has no grade yet — use null, or set status to "passed".');
      }
      if (c.status === 'passed' ? !(typeof c.ects === 'number' && c.ects > 0 && c.ects <= 60 && c.ects * 2 === Math.round(c.ects * 2))
        : !(c.ects === undefined || c.ects === null || (typeof c.ects === 'number' && c.ects > 0 && c.ects <= 60))) {
        bad('ects', JSON.stringify(c.ects) + ' must be the credits from the transcript, e.g. 5 (required for passed courses).');
      }
      if (c.baseline !== undefined && c.baseline !== true) bad('baseline', 'use true for entries of the official transcript, or leave it out for new results.');
      if (c.baseline === true && c.status !== 'passed') bad('baseline', 'only passed entries can be part of the official transcript figures.');
      if (c.accredited !== undefined && typeof c.accredited !== 'boolean') bad('accredited', 'use true or false, or leave it out.');
      if (typeof c.code === 'string') {
        if (seenCodes[c.code] !== undefined) bad('code', '"' + c.code + '" is already course #' + (seenCodes[c.code] + 1) + '. To change a result, edit that entry instead of adding it again.');
        else seenCodes[c.code] = i;
      }
      if (isText(c.name)) {
        var key = c.name.trim().toLowerCase();
        if (seenNames[key] !== undefined) bad('name', 'the same name is already course #' + (seenNames[key] + 1) + '. Keep one entry per course.');
        else seenNames[key] = i;
      }
      if (problems.length) { errors.push.apply(errors, problems); return; }
      out.courses.push(Object.assign({ index: i }, c));
    });

    // Privacy: never more numbers than highlights, so a weaker grade cannot slip into the public file or its history.
    var published = out.courses.filter(isGraded);
    if (published.length > TOP) errors.push('Privacy: courses.json contains ' + published.length + ' number grades, but only the ' + TOP + ' highlighted results may be published. Use "graded" for the others, or run npm run grades, which picks the five and keeps the rest private.');

    // The baseline must reconcile exactly with the official transcript figures (no missing, extra or double-counted entries).
    var base = out.courses.filter(function (c) { return c.baseline === true; });
    var found = {
      entries: base.length,
      compulsory: base.filter(function (c) { return c.type === 'compulsory'; }).length,
      graded: base.filter(hasGrade).length,
      passOnly: base.filter(function (c) { return c.grade === 'pass'; }).length,
      ects: sum(base)
    };
    if (errors.length) return out; // course errors first; the totals below would only repeat them
    var words = { entries: 'entries', compulsory: 'compulsory modules', graded: 'graded entries', passOnly: 'pass-only entries', ects: 'ECTS' };
    OFFICIAL_COUNTS.slice().sort(function (a, b) { return (a === 'ects') - (b === 'ects'); }).forEach(function (k) {
      if (found[k] !== o[k]) errors.push('Baseline: the entries marked "baseline": true contain ' + found[k] + ' ' + words[k] + ', but official → ' + k + ' is ' + o[k] + '. Every entry of the official transcript needs "baseline": true, and nothing else.');
    });
    return out;
  }

  /**
   * Passed courses with a number grade, best first (1.0 = best). Equal grades: entries of the official transcript before
   * newer ones (so a new equal grade never pushes out a highlighted one), then more credits, then module code.
   */
  function rankGrades(courses) {
    return courses
      .filter(function (c) { return c.status === 'passed' && isGraded(c); })
      .slice()
      .sort(function (a, b) {
        return a.grade - b.grade || (b.baseline === true) - (a.baseline === true) || (b.ects || 0) - (a.ects || 0) ||
          (a.code < b.code ? -1 : a.code > b.code ? 1 : a.index - b.index);
      });
  }
  function topResults(courses, n) { return rankGrades(courses).slice(0, n === undefined ? TOP : n); }

  /** Figures for the academic record. The average is always the official one. */
  function summarize(v) {
    var added = v.courses.filter(function (c) { return c.status === 'passed' && c.baseline !== true; });
    var addedEcts = sum(added);
    return {
      date: v.official.date,
      average: v.official.average,
      officialEcts: v.official.ects,
      addedEcts: addedEcts,
      ects: Math.round((v.official.ects + addedEcts) * 10) / 10,
      newerResults: added.length,
      newerGrades: added.filter(hasGrade).length,
      passed: v.courses.filter(function (c) { return c.status === 'passed'; }).length
    };
  }

  /** Topic cards: categories in file order (hidden ones skipped), each with its passed courses in file order. */
  function learningGroups(v) {
    return v.categories
      .filter(function (cat) { return cat.showInLearning !== false; })
      .map(function (cat) { return { category: cat, courses: v.courses.filter(function (c) { return c.category === cat.id && c.status === 'passed'; }) }; })
      .filter(function (g) { return g.courses.length; });
  }
  /** "View all courses": every passed entry, compulsory modules first, then additional ones, each in file order. */
  function allCourses(v) {
    return TYPES.map(function (type) { return { type: type, courses: v.courses.filter(function (c) { return c.status === 'passed' && c.type === type; }) }; })
      .filter(function (g) { return g.courses.length; });
  }
  /**
   * Local helper (npm run grades): rank ALL grades — the published ones plus those in private/grades.json — and return
   * courses.json's courses with numbers only for the new top five; every other graded entry becomes "graded".
   * privateGrades: { code: grade }. Codes without a known number stay "graded" and are not ranked.
   */
  function publishTop(courses, privateGrades) {
    var full = courses.map(function (c, i) {
      var known = privateGrades && Object.prototype.hasOwnProperty.call(privateGrades, c.code) ? privateGrades[c.code] : c.grade;
      return Object.assign({}, c, { index: i, grade: hasGrade(c) ? known : c.grade });
    });
    var top = rankGrades(full).slice(0, TOP);
    var chosen = {};
    top.forEach(function (c) { chosen[c.code] = c.grade; });
    var updated = courses.map(function (c) {
      if (!hasGrade(c)) return c;
      var next = Object.assign({}, c);
      next.grade = Object.prototype.hasOwnProperty.call(chosen, c.code) ? chosen[c.code] : 'graded';
      return next;
    });
    return { courses: updated, top: top, unknown: full.filter(function (c) { return c.grade === 'graded'; }).map(function (c) { return c.code; }) };
  }
  function courseLabel(c) { return c.name.trim() + (isText(c.focus) ? ' (' + c.focus.trim() + ')' : ''); }

  /** "November 2026" / "Nov 2026" in the page language. ChiShona keeps English month names, as in its translation. */
  function monthYear(date, lang, short) {
    var d = new Date(date + 'T12:00:00Z');
    var locale = !lang || lang === 'sn' ? 'en' : lang;
    try { return new Intl.DateTimeFormat(locale, { month: short ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' }).format(d); }
    catch (e) { return date.slice(0, 7); }
  }

  var api = {
    PASS_GRADES: PASS_GRADES, FAIL_GRADE: FAIL_GRADE, TOP: TOP, validate: validate, rankGrades: rankGrades, topResults: topResults,
    summarize: summarize, publishTop: publishTop, learningGroups: learningGroups, allCourses: allCourses, courseLabel: courseLabel, gradeText: gradeText,
    monthYear: monthYear, parseSemester: parseSemester
  };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  // ── Browser ───────────────────────────────────────────────────────────
  var doc = global.document;
  var learning = doc.querySelector('[data-academic="learning"]');
  if (!learning) return;
  var siteRoot = doc.documentElement.getAttribute('data-root') || '';
  var I18n = global.PortfolioI18n || null;
  function lang() { return I18n ? I18n.current : 'en'; }
  function t(key, english, vars) { return I18n ? I18n.t(key, english, vars) : english.replace(/\{(\w+)\}/g, function (m, k) { return vars && k in vars ? vars[k] : m; }); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (ch) { return '&#' + ch.charCodeAt(0) + ';'; }); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function managed(name) {
    var e = doc.querySelector('[data-academic="' + name + '"]');
    if (e) e.removeAttribute('data-i18n'); // from now on this script, not the static translation, fills it
    return e;
  }
  function english(e) { e.setAttribute('lang', 'en'); e.setAttribute('translate', 'no'); return e; }
  function semesterText(s) {
    var p = parseSemester(s);
    return p.season === 'winter' ? t('ui.semester-winter', 'Winter {years}', { years: p.years }) : t('ui.semester-summer', 'Summer {year}', { year: p.years });
  }

  var state = { status: 'loading', errors: [], warnings: [] };
  global.PortfolioAcademic = state;
  var result = null;

  function render() {
    if (!result) return;
    var v = result, s = summarize(v), L = lang();
    var long = monthYear(s.date, L, false), short = monthYear(s.date, L, true);

    // The six topic cards (same markup as the static HTML, so every design styles them unchanged).
    var cards = learningGroups(v).map(function (group, i) {
      var li = el('li', 'learning-card');
      var num = el('span', 'learning-number', String(i + 1).padStart(2, '0'));
      var slash = el('span', null, ' /'); slash.setAttribute('data-for', 'thoughtful modern creative'); num.appendChild(slash);
      var info = el('div', 'course-info');
      var h3 = el('h3');
      // Category names are translated when the language file has the category id as a key; otherwise English, marked as such.
      if (I18n && I18n.has && L !== 'en' && I18n.has(group.category.id)) h3.innerHTML = I18n.t(group.category.id, '');
      else { h3.textContent = group.category.name; if (L !== 'en') h3.setAttribute('lang', 'en'); }
      info.appendChild(h3);
      info.appendChild(english(el('p', null, group.courses.map(courseLabel).join(', '))));
      var badge = el('span', 'course-badge badge-done', t('completed', 'completed'));
      badge.setAttribute('data-for', 'classic');
      li.appendChild(num); li.appendChild(info); li.appendChild(badge);
      return li;
    });
    learning.replaceChildren.apply(learning, cards);

    var ects = managed('ects');
    if (ects) {
      ects.innerHTML = t('ui.academic-ects', '<strong>{ects}</strong> ECTS earned', { ects: esc(s.ects) }) +
        (s.addedEcts ? ' <span class="academic-note">' + t('ui.academic-ects-note', '{official} confirmed in {date}, {added} added since', { official: esc(s.officialEcts), date: esc(long), added: esc(s.addedEcts) }) + '</span>' : '');
    }
    var avg = managed('average');
    if (avg) avg.textContent = gradeText(s.average);
    var avgNote = doc.querySelector('[data-academic="average-note"]');
    if (avgNote) {
      avgNote.hidden = !s.newerGrades;
      avgNote.textContent = s.newerGrades ? t('ui.academic-average-note', 'Official average from {date}; newer results are not included.', { date: long }) : '';
    }
    var topFact = doc.querySelector('[data-academic="top"]');
    var top = topFact && topFact.querySelector('dd');
    if (top) {
      var parts = [];
      topResults(v.courses).forEach(function (c, i) {
        if (i) parts.push(doc.createTextNode(' · '));
        parts.push(doc.createTextNode(c.name.trim() + ' ' + gradeText(c.grade)));
        if (c.baseline !== true) {
          var mark = el('span', 'academic-new', t('ui.academic-new', 'new'));
          mark.setAttribute('lang', L);
          parts.push(doc.createTextNode(' ')); parts.push(mark);
        }
      });
      top.replaceChildren.apply(top, parts);
      topFact.hidden = !parts.length; // fewer than five is fine; none at all hides the line
    }
    var asof = managed('asof');
    if (asof) {
      asof.textContent = s.newerResults
        ? t('ui.academic-asof-newer', 'Official figures as of {date}; results marked “new” were added since.', { date: long })
        : t('ui.academic-asof', 'Figures as of {date}.', { date: long });
    }
    var stat = managed('ects-stat');
    if (stat) stat.textContent = String(s.ects);
    var statLabel = managed('ects-stat-label');
    if (statLabel) statLabel.textContent = t('ui.academic-ects-stat', 'ECTS Earned · {date}', { date: short });

    // "View all courses": a closed disclosure, so the homepage stays short. Modules, semesters and credits (no grades).
    var all = doc.querySelector('[data-academic="all"]');
    if (all) {
      var summary = all.querySelector('summary');
      summary.textContent = t('ui.academic-all-courses', 'View all {count} courses', { count: s.passed });
      var body = all.querySelector('.all-courses-body');
      var groups = allCourses(v).map(function (g) {
        var wrap = el('div', 'all-courses-group');
        wrap.appendChild(el('h3', 'all-courses-title', (g.type === 'compulsory' ? t('ui.academic-compulsory', 'Compulsory modules') : t('ui.academic-additional', 'Additional courses')) + ' (' + g.courses.length + ')'));
        var ul = el('ul', 'all-courses-list');
        g.courses.forEach(function (c) {
          var li = el('li');
          li.appendChild(english(el('span', 'all-courses-name', c.name.trim())));
          li.appendChild(el('span', 'all-courses-meta', semesterText(c.semester) + ' · ' + t('ui.academic-course-ects', '{ects} ECTS', { ects: c.ects })));
          ul.appendChild(li);
        });
        wrap.appendChild(ul);
        return wrap;
      });
      body.replaceChildren.apply(body, groups);
      all.hidden = false;
    }

    var record = doc.querySelector('[data-academic-asof]');
    if (record) record.setAttribute('data-academic-asof', s.date.slice(0, 7));
    doc.dispatchEvent(new CustomEvent('portfolio:contentchange', { detail: { source: 'academic' } }));
  }

  var allPanel = doc.querySelector('[data-academic="all"]');
  if (allPanel) allPanel.addEventListener('toggle', function () { doc.dispatchEvent(new CustomEvent('portfolio:contentchange', { detail: { source: 'academic' } })); });

  if (!/^https?:$/.test(global.location.protocol) || !global.fetch) { state.status = 'static'; return; }
  global.fetch(siteRoot + 'assets/data/courses.json', { cache: 'no-cache' })
    .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
    .then(function (text) {
      var data;
      try { data = JSON.parse(text); } catch (e) { throw new Error('assets/data/courses.json is not valid JSON (' + e.message + '). Run "npm run check:data" or look at the GitHub check for the line.'); }
      var v = validate(data);
      state.errors = v.errors; state.warnings = v.warnings;
      if (v.errors.length && global.console) global.console.error('courses.json:\n  ' + v.errors.join('\n  '));
      if (v.fatal) { state.status = 'invalid'; return; }
      result = v;
      state.status = v.errors.length ? 'partial' : 'ok';
      render();
    })
    .catch(function (e) {
      state.status = 'failed';
      state.errors = [String(e && e.message || e)];
      if (global.console) global.console.error(state.errors[0]);
    });
  doc.addEventListener('portfolio:languagechange', render);
})(this);
