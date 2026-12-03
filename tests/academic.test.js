'use strict';
// Academic data (assets/data/courses.json + assets/js/academic.js + scripts/grades.mjs): the verified record, privacy of
// grades, validation, top-five ranking, credits without double counting, baseline updates and display text.
// PRIVACY: this file is public. It must never contain the real grades that are not published; ranking tests use made-up
// grades for the hidden ones (marked SYNTHETIC).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const A = require('../assets/js/academic.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const DATA = JSON.parse(read('assets/data/courses.json'));
const clone = () => JSON.parse(JSON.stringify(DATA));
const names = (list) => list.map((c) => c.name);
/** A new result after the November 2026 baseline (no "baseline" field); its number would stay private. */
const course = (extra) => Object.assign({ code: '7122099', name: 'Software Testing', type: 'compulsory', category: 'software-engineering-architecture', semester: 'Winter26/27', status: 'passed', grade: 'graded', ects: 5 }, extra);
const VERIFIED_TOP = ['Foundations of Programming Technologies', 'Mathematics II', 'Agile Development Methodologies', 'Data Structures and Algorithms', 'Software Architecture and Design Patterns'];
const TOP_LINE = 'Foundations of Programming Technologies 1.0 · Mathematics II 1.0 · Agile Development Methodologies 1.3 · Data Structures and Algorithms 1.3 · Software Architecture and Design Patterns 1.3';
/** SYNTHETIC private grades: the published five as they are, every hidden grade replaced by a made-up 2.7. */
const synthetic = (extra = {}) => Object.assign(Object.fromEntries(DATA.courses.filter((c) => typeof c.grade === 'number' || c.grade === 'graded').map((c) => [c.code, typeof c.grade === 'number' ? c.grade : 2.7])), extra);
const published = (courses) => courses.filter((c) => typeof c.grade === 'number');

function loadStrings(lang) {
  let out = null;
  new Function('window', read(`assets/i18n/${lang}.js`))({ PortfolioI18n: { register: (l, s) => { out = s; } } });
  return out;
}
const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

// ── The verified record (Transcript of Records, 23 November 2026) ──
test('baseline: exactly 26 unique entries, 21 compulsory + 5 additional, 22 graded + 4 pass-only, 123 ECTS (107 + 16)', () => {
  const v = A.validate(DATA);
  assert.deepEqual(v.errors, []);
  const base = v.courses.filter((c) => c.baseline === true);
  assert.equal(base.length, 26);
  assert.equal(new Set(base.map((c) => c.code)).size, 26, 'unique module codes');
  const compulsory = base.filter((c) => c.type === 'compulsory'), additional = base.filter((c) => c.type === 'additional');
  assert.equal(compulsory.length, 21);
  assert.equal(additional.length, 5);
  assert.equal(base.filter((c) => typeof c.grade === 'number' || c.grade === 'graded').length, 22);
  assert.equal(base.filter((c) => c.grade === 'pass').length, 4);
  const ects = (list) => list.reduce((n, c) => n + c.ects, 0);
  assert.equal(ects(compulsory), 107);
  assert.equal(ects(additional), 16);
  assert.equal(ects(base), 123);
  assert.ok(base.every((c) => c.status === 'passed'));
  assert.deepEqual([DATA.official.entries, DATA.official.compulsory, DATA.official.graded, DATA.official.passOnly, DATA.official.ects, DATA.official.average, DATA.official.date], [26, 21, 22, 4, 123, 2.0, '2026-11-23']);
});

test('baseline: the verified records are kept (spot checks of codes, names, semesters, grade kind and credits)', () => {
  const byCode = Object.fromEntries(DATA.courses.map((c) => [c.code, c]));
  const row = (code) => { const c = byCode[code]; return [c.name, c.semester, c.grade, c.ects]; };
  assert.deepEqual(row('7122001'), ['Mathematics I', 'Winter24/25', 'graded', 5]);
  assert.deepEqual(row('7122005'), ['Foundations of Programming Technologies', 'Winter24/25', 1.0, 6]);
  assert.deepEqual(row('7122011'), ['Project Management', 'Winter24/25', 'graded', 5]);
  assert.deepEqual(row('7122025'), ['Collaboration, Quality and Test', 'Winter25/26', 'graded', 5], 'separate from Project Management');
  assert.deepEqual(row('7122031'), ['Agile Development Methodologies', 'Summer26', 1.3, 6]);
  assert.deepEqual(row('7122111'), ['German as foreign language A2.1', 'Winter24/25', 'pass', 4]);
  assert.deepEqual(row('7122115'), ['Introduction to the German labour market', 'Summer26', 'pass', 1]);
  assert.deepEqual(row('7122121'), ['German as foreign language B1', 'Summer26', 'graded', 4]);
  assert.deepEqual(row('9851113'), ['Professional Readiness in Practice', 'Summer26', 'pass', 3]);
  assert.equal(byCode['7122111'].accredited, true);
  assert.equal(byCode['7122113'].accredited, true);
});

// ── Privacy ──
test('privacy: the public file holds exactly five number grades — the highlighted results — and no other grade', () => {
  const nums = published(DATA.courses);
  assert.equal(nums.length, 5);
  assert.deepEqual(names(A.topResults(A.validate(DATA).courses)), VERIFIED_TOP);
  assert.equal(DATA.courses.filter((c) => c.grade === 'graded').length, 17);
  const text = read('assets/data/courses.json');
  assert.equal((text.match(/"grade": \d/g) || []).length, 5, 'no other number grade anywhere in the file');
});

test('privacy: a sixth number grade is rejected, so a weaker grade cannot be published by mistake', () => {
  const d = clone();
  d.courses.push(course({ grade: 3.7 }));
  assert.match(A.validate(d).errors.join('\n'), /Privacy: courses\.json contains 6 number grades, but only the 5 highlighted results may be published/);
});

test('privacy: no personal details or transcript in the data file; the private grade file is git-ignored', () => {
  const text = read('assets/data/courses.json');
  assert.doesNotMatch(text, /matrikel|registration|student.?id|birth|geburt|address|anschrift/i);
  assert.doesNotMatch(text, /\.pdf/i);
  for (const m of text.matchAll(/\b\d{6,}\b/g)) assert.match(m[0], /^(7122\d{3}|9851\d{3})$/, `only module codes may be long numbers: ${m[0]}`);
  assert.ok(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split(/\r?\n/).some((l) => /^\/?private\/?$/.test(l.trim())), '.gitignore covers private/');
  const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' });
  assert.doesNotMatch(tracked, /grades\.json|private\//);
});

// ── Ranking (SYNTHETIC hidden grades) ──
test('top five: best grades first; equal grades by official baseline, then credits, then module code', () => {
  // SYNTHETIC: an extra baseline language course at 1.3 with only 4 credits (not a real result).
  const extra = course({ code: '7100004', name: 'Synthetic language course', type: 'additional', category: 'languages', ects: 4, baseline: true });
  const full = A.publishTop(DATA.courses.concat(extra), synthetic({ '7100004': 1.3 }));
  assert.deepEqual(names(full.top), VERIFIED_TOP, 'an equal 1.3 with fewer credits ranks after the 1.3 results with more credits');
  const allRanked = A.rankGrades(DATA.courses.concat(extra).map((c, i) => Object.assign({}, c, { index: i, grade: c.code === '7100004' ? 1.3 : c.grade === 'graded' ? 2.7 : c.grade })));
  assert.equal(allRanked.length, 23, 'every graded entry takes part, including graded language courses');
  assert.equal(allRanked[5].code, '7100004');
  assert.ok(allRanked.every((c, i) => i === 0 || allRanked[i - 1].grade <= c.grade));
});

test('pass-only entries never enter the grade ranking', () => {
  const ranked = A.publishTop(DATA.courses, synthetic()).top.map((c) => c.code);
  for (const code of ['7122111', '7122113', '7122115', '9851113']) assert.ok(!ranked.includes(code), code);
});

test('a new grade better than a highlighted one enters the top five; the weakest becomes "graded" again', () => {
  const d = clone();
  d.courses.push(course());
  const r = A.publishTop(d.courses, synthetic({ '7122099': 1.0 }));
  assert.deepEqual(names(r.top), ['Foundations of Programming Technologies', 'Mathematics II', 'Software Testing', 'Agile Development Methodologies', 'Data Structures and Algorithms']);
  const sad = r.courses.find((c) => c.code === '7122043');
  assert.equal(sad.grade, 'graded', 'the displaced number is removed from the public file');
  assert.equal(published(r.courses).length, 5);
  assert.deepEqual(A.validate(Object.assign(clone(), { courses: r.courses })).errors, []);
});

test('a new grade equal to or weaker than the highlighted ones never displaces them and is never published', () => {
  for (const g of [1.3, 2.0]) {
    const d = clone();
    d.courses.push(course({ ects: 10 }));
    const r = A.publishTop(d.courses, synthetic({ '7122099': g }));
    assert.deepEqual(names(r.top), VERIFIED_TOP, String(g));
    assert.equal(r.courses.find((c) => c.code === '7122099').grade, 'graded');
  }
});

test('a graded entry without a recorded number is listed but not ranked until its grade is recorded', () => {
  const d = clone();
  d.courses.push(course());
  const r = A.publishTop(d.courses, synthetic());
  assert.ok(r.unknown.includes('7122099'));
  assert.ok(!r.top.some((c) => c.code === '7122099'));
});

test('helper (npm run grades): records the grade privately and publishes only the new top five', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grades-'));
  const coursesFile = path.join(dir, 'courses.json'), privateFile = path.join(dir, 'grades.json');
  const d = clone(); d.courses.push(course());
  fs.writeFileSync(coursesFile, JSON.stringify(d));
  fs.writeFileSync(privateFile, JSON.stringify(synthetic()));
  const env = Object.assign({}, process.env, { GRADES_COURSES_FILE: coursesFile, GRADES_PRIVATE_FILE: privateFile });
  const run = (...args) => execFileSync(process.execPath, [path.join(ROOT, 'scripts/grades.mjs'), ...args], { cwd: ROOT, env, encoding: 'utf8' });
  try {
    run('set', '7122099', '1,0'); // a German comma is accepted
    const out = JSON.parse(fs.readFileSync(coursesFile, 'utf8'));
    assert.equal(out.courses.find((c) => c.code === '7122099').grade, 1.0);
    assert.equal(out.courses.find((c) => c.code === '7122043').grade, 'graded');
    assert.equal(published(out.courses).length, 5);
    assert.equal(JSON.parse(fs.readFileSync(privateFile, 'utf8'))['7122099'], 1.0, 'kept in the private file');
    assert.match(fs.readFileSync(coursesFile, 'utf8'), /\n {4}\{ "code": "7122099", .*"grade": 1\.0, /, 'one course per line, grades with one decimal');
    assert.match(run(), /courses\.json unchanged/, 'running again changes nothing');
    run('set', '7122099', '2.7'); // a worse grade later (e.g. corrected): it leaves the public file again
    assert.equal(JSON.parse(fs.readFileSync(coursesFile, 'utf8')).courses.find((c) => c.code === '7122099').grade, 'graded');
    const fails = (args, re) => assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, 'scripts/grades.mjs'), ...args], { cwd: ROOT, env, encoding: 'utf8', stdio: 'pipe' }), (e) => re.test(String(e.stderr)));
    fails(['set', '7122099', '1.5'], /"1\.5" is not a passing German grade/);
    fails(['set', '9999999', '1.0'], /No course with code "9999999" in courses\.json\. Add the course first/);
    fails(['set', '7122111', '1.0'], /is marked "pass"/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ── Credits: never counted twice ──
test('editing an existing result (a better grade after a retake) changes the highlights, not the credits', () => {
  const r = A.publishTop(DATA.courses, synthetic({ '7122052': 1.0 }));
  const d = Object.assign(clone(), { courses: r.courses });
  const v = A.validate(d);
  assert.deepEqual(v.errors, []);
  assert.deepEqual([A.summarize(v).ects, A.summarize(v).addedEcts], [123, 0]);
  assert.ok(names(r.top).includes('Business Administration'));
});

test('adding an existing module a second time is rejected, so its credits cannot be counted twice', () => {
  const d = clone();
  d.courses.push(course({ code: '7122043', name: 'Software Architecture and Design Patterns (retake)' }));
  const v = A.validate(d);
  assert.match(v.errors.join('\n'), /course #27 \("Software Architecture and Design Patterns \(retake\)"\) → code: "7122043" is already course #19\. To change a result, edit that entry instead of adding it again/);
  assert.equal(A.summarize(v).ects, 123);
});

test('a genuinely new module counts once, as credits "added since" the official total; the average stays official', () => {
  const d = clone();
  d.courses.push(course({ ects: 5 }), course({ code: '7122098', name: 'Compilers', ects: 7.5 }), course({ code: '7122097', name: 'Failed', status: 'failed', grade: 5.0, ects: 5 }));
  const s = A.summarize(A.validate(d));
  assert.deepEqual([s.officialEcts, s.addedEcts, s.ects, s.newerResults, s.newerGrades, s.average], [123, 12.5, 135.5, 2, 2, 2.0]);
});

test('a new official transcript replaces the baseline: update "official", mark its entries baseline — nothing counted twice', () => {
  const d = clone();
  d.courses.push(course({ ects: 5 }));
  assert.equal(A.summarize(A.validate(d)).ects, 128, 'before: 123 official + 5 added since');
  Object.assign(d.official, { date: '2027-03-15', average: 1.9, ects: 128, entries: 27, compulsory: 22, graded: 23 });
  d.courses[d.courses.length - 1].baseline = true;
  const v = A.validate(d);
  assert.deepEqual(v.errors, []);
  const s = A.summarize(v);
  assert.deepEqual([s.officialEcts, s.addedEcts, s.ects, s.newerResults, s.average, s.date], [128, 0, 128, 0, 1.9, '2027-03-15']);
});

test('a baseline that does not reconcile with the official figures is reported precisely', () => {
  const missing = clone(); delete missing.courses[0].baseline;
  assert.match(A.validate(missing).errors.join('\n'), /Baseline: the entries marked "baseline": true contain 25 entries, but official → entries is 26/);
  const credits = clone(); credits.courses[0].ects = 6;
  assert.match(A.validate(credits).errors.join('\n'), /contain 124 ECTS, but official → ects is 123/);
  const officialOnly = clone(); officialOnly.official.ects = 128;
  assert.match(A.validate(officialOnly).errors.join('\n'), /contain 123 ECTS, but official → ects is 128/);
  const type = clone(); type.courses[0].type = 'additional';
  assert.match(A.validate(type).errors.join('\n'), /contain 20 compulsory modules, but official → compulsory is 21/);
  const pass = clone(); pass.courses[0].grade = 'pass';
  assert.match(A.validate(pass).errors.join('\n'), /contain 21 graded entries, but official → graded is 22/);
});

// ── Missing and invalid data ──
test('invalid grades are rejected with a message naming the course and field', () => {
  const cases = [
    [{ grade: 1.5 }, /course #27 \("Software Testing"\) → grade: 1\.5 is not valid\. Use "graded"/],
    [{ grade: '1,3' }, /→ grade: write the grade as a number without quotes, with a dot: 1\.3/],
    [{ grade: 5.0 }, /→ grade: 5 means failed — set status to "failed"/],
    [{ grade: null }, /→ grade: null is not valid/],
    [{ status: 'failed', grade: 2.0 }, /→ grade: a failed course has grade 5\.0/],
    [{ status: 'in-progress', grade: 'graded' }, /→ grade: a course still in progress has no grade yet/]
  ];
  for (const [extra, message] of cases) {
    const d = clone();
    d.courses.push(course(extra));
    const v = A.validate(d);
    assert.equal(v.errors.length, 1, JSON.stringify(extra) + ' → ' + v.errors.join(' | '));
    assert.match(v.errors[0], message);
    assert.equal(v.courses.length, 26, 'an invalid entry is left out; the others still show');
  }
});

test('missing or misspelled fields are rejected with the field name', () => {
  const expect = (extra, re) => { const d = clone(); d.courses.push(course(extra)); assert.match(A.validate(d).errors.join('\n'), re); };
  expect({ code: undefined }, /→ code: the module code from the transcript is required/);
  expect({ code: 7122099 }, /→ code: the module code from the transcript is required, as text in quotes/);
  expect({ name: '' }, /course #27 → name: the official course name is required/);
  expect({ name: 'mathematics ii', code: '7122098' }, /→ name: the same name is already course #2/);
  expect({ type: 'elective' }, /→ type: "elective" must be "compulsory" or "additional"/);
  expect({ category: 'web' }, /→ category: "web" is not one of: programming-data-structures, .*career/);
  expect({ grad: 1.3 }, /→ grad: unknown field \(check the spelling\)/);
  expect({ ects: null }, /→ ects: null must be the credits from the transcript/);
  expect({ semester: 'WiSe 2026/27' }, /→ semester: "WiSe 2026\/27" must be written as on the transcript, e.g. "Winter26\/27"/);
  expect({ semester: 'Winter26/28' }, /→ semester/);
  expect({ status: 'done' }, /→ status: "done" must be "passed", "failed" or "in-progress"/);
  expect({ baseline: false }, /→ baseline: use true for entries of the official transcript, or leave it out/);
});

test('a broken official block or category list stops rendering (the dated HTML snapshot stays)', () => {
  const d = clone(); d.official.average = 2.05;
  assert.equal(A.validate(d).fatal, true);
  assert.match(A.validate(d).errors[0], /official → average: 2\.05 must be a number from 1\.0 to 4\.0 with one decimal/);
  const e = clone(); delete e.official.passOnly;
  assert.match(A.validate(e).errors[0], /official → passOnly: undefined must be a whole number/);
  assert.equal(A.validate(null).fatal, true);
  const c = clone(); c.categories.push({ id: 'data-theory', name: 'Again' });
  assert.match(A.validate(c).errors[0], /categories #9 → id: "data-theory" is used twice/);
});

// ── Display ──
test('homepage stays concise: the six established topic cards, with all 21 compulsory modules; extras only under "View all courses"', () => {
  const v = A.validate(DATA);
  const groups = A.learningGroups(v);
  assert.deepEqual(groups.map((g) => g.category.id), ['programming-data-structures', 'software-engineering-architecture', 'web-design-multimedia', 'systems-hardware', 'data-theory', 'tools-business']);
  assert.equal(groups.reduce((n, g) => n + g.courses.length, 0), 21);
  assert.equal(groups[0].courses.map(A.courseLabel).join(', '), 'Foundations of Programming Technologies (Java), Object-oriented Concepts, Data Structures and Algorithms');
  assert.deepEqual(A.allCourses(v).map((g) => [g.type, g.courses.length]), [['compulsory', 21], ['additional', 5]]);
});

test('the dated HTML snapshot (no JavaScript) matches what the data file produces', () => {
  const html = read('index.html');
  const v = A.validate(DATA);
  for (const g of A.learningGroups(v)) assert.ok(html.includes(`<p lang="en" translate="no">${g.courses.map(A.courseLabel).join(', ')}</p>`), g.category.id);
  assert.equal(A.topResults(v.courses).map((c) => `${c.name} ${A.gradeText(c.grade)}`).join(' · '), TOP_LINE);
  assert.ok(html.includes(`<dd lang="en" translate="no">${TOP_LINE}</dd>`));
});

test('semesters keep the transcript notation and read naturally in every language', () => {
  assert.deepEqual(A.parseSemester('Winter24/25'), { season: 'winter', years: '24/25' });
  assert.deepEqual(A.parseSemester('Summer26'), { season: 'summer', years: '26' });
  assert.equal(A.parseSemester('Winter24/26'), null);
  assert.equal(fill(loadStrings('de')['ui.semester-winter'], { years: '24/25' }), 'Wintersemester 24/25');
});

test('dates in every language read exactly like the existing translations ("Figures as of November 2026.")', () => {
  for (const lang of ['de', 'sn', 'fr', 'es']) {
    const S = loadStrings(lang);
    const date = A.monthYear('2026-11-23', lang, false);
    assert.equal(fill(S['ui.academic-asof'], { date }), S['figures-as-of-november-2026'], lang);
    assert.equal(fill(S['ui.academic-ects'], { ects: 123 }), S['123-ects-earned'], lang);
  }
  assert.equal(A.monthYear('2026-11-23', 'en', false), 'November 2026');
  assert.equal(A.monthYear('2026-11-23', 'sn', false), 'November 2026', 'ChiShona keeps English month names, as its translation does');
  for (const lang of ['de', 'sn', 'fr']) assert.equal(fill(loadStrings(lang)['ui.academic-ects-stat'], { date: A.monthYear('2026-11-23', lang, true) }), loadStrings(lang)['ects-earned-nov-2026'], lang);
});

test('adding a course needs no HTML change: index.html only holds hooks and the dated no-JavaScript snapshot', () => {
  const html = read('index.html');
  for (const hook of ['learning', 'ects', 'average', 'average-note', 'top', 'asof', 'ects-stat', 'ects-stat-label', 'all']) {
    assert.match(html, new RegExp(`data-academic="${hook}"`), hook);
  }
  assert.match(html, /<details class="all-courses" data-academic="all" hidden>/, '"View all courses" is closed by default');
  assert.match(html, /<script src="assets\/js\/academic\.js" defer><\/script>/);
});

test('npm run check:data reports a JSON typo with its line and column', async () => {
  const { parseJson, checkCourses } = await import('../scripts/check-data.mjs');
  const broken = '{\n  "official": { "date": "2026-11-23" }\n  "courses": []\n}';
  assert.match(parseJson(broken, 'courses.json').error, /^courses\.json is not valid JSON at line 3, column 3: .*missing or extra comma/);
  assert.deepEqual(checkCourses(read('assets/data/courses.json')).errors, []);
});

test('helper refuses to publish from a missing or incomplete private grade history (courses.json untouched)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grades-'));
  const coursesFile = path.join(dir, 'courses.json'), privateFile = path.join(dir, 'grades.json');
  const original = JSON.stringify(DATA);
  fs.writeFileSync(coursesFile, original);
  const env = Object.assign({}, process.env, { GRADES_COURSES_FILE: coursesFile, GRADES_PRIVATE_FILE: privateFile });
  const run = (...args) => execFileSync(process.execPath, [path.join(ROOT, 'scripts/grades.mjs'), ...args], { cwd: ROOT, env, encoding: 'utf8', stdio: 'pipe' });
  const refuses = (args, re) => assert.throws(() => run(...args), (e) => re.test(String(e.stderr)));
  try {
    // 1. No private file at all.
    refuses([], /private\/grades\.json was not found, so your full grade history is unknown/);
    assert.equal(fs.readFileSync(coursesFile, 'utf8'), original);
    // 2. Starting again from scratch with one grade: it is recorded, but nothing is published while others are missing.
    refuses(['set', '7122099', '1.0'], /No course with code "7122099"/);
    refuses(['set', '7122121', '1.7'], /Not published: no private grade is recorded for 16 graded course\(s\):[\s\S]*7122001 \(Mathematics I\)[\s\S]*courses\.json was not changed/);
    assert.equal(fs.readFileSync(coursesFile, 'utf8'), original);
    assert.equal(JSON.parse(fs.readFileSync(privateFile, 'utf8'))['7122121'], 1.7, 'the grade entered is kept privately');
    // 3. A private file missing one hidden grade.
    const partial = synthetic(); delete partial['7122001'];
    fs.writeFileSync(privateFile, JSON.stringify(partial));
    refuses([], /Not published: no private grade is recorded for 1 graded course\(s\):\s+7122001 \(Mathematics I\)/);
    assert.equal(fs.readFileSync(coursesFile, 'utf8'), original);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
