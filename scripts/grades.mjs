// Keep grades private and publish only the five strongest results (see MAINTENANCE.md, "Entering a grade").
//
//   npm run grades -- set 7122047 1.3   record a grade (privately), then update the published top five
//   npm run grades                      update the published top five from the grades already recorded
//
// All grades live in private/grades.json, which git ignores. assets/data/courses.json only ever receives the numbers of
// the five highlighted results; every other graded entry is written as "graded". Afterwards, commit courses.json.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const A = require('../assets/js/academic.js');
const ROOT = new URL('..', import.meta.url);
// The tests point these at temporary copies; normally they are the real files.
const COURSES = process.env.GRADES_COURSES_FILE || new URL('assets/data/courses.json', ROOT);
const PRIVATE = process.env.GRADES_PRIVATE_FILE || new URL('private/grades.json', ROOT);
/** Same layout as the hand-written file: one category / course per line, so a change shows as a one-line diff. */
export function formatCourses(d) {
  // German grades keep one decimal (1.0, not 1).
  const value = (k, v) => ((k === 'grade' || k === 'average') && typeof v === 'number' ? v.toFixed(1) : JSON.stringify(v));
  const line = (o) => '{ ' + Object.entries(o).map(([k, v]) => JSON.stringify(k) + ': ' + value(k, v)).join(', ') + ' }';
  const parts = Object.entries(d).map(([k, v]) => {
    if (Array.isArray(v) && v.every((x) => x && typeof x === 'object')) return `  "${k}": [\n${v.map((o) => '    ' + line(o)).join(',\n')}\n  ]`;
    if (v && typeof v === 'object' && !Array.isArray(v)) return `  "${k}": {\n${Object.entries(v).map(([kk, vv]) => `    ${JSON.stringify(kk)}: ${value(kk, vv)}`).join(',\n')}\n  }`;
    return `  "${k}": ` + JSON.stringify(v, null, 2).replace(/\n/g, '\n  ');
  });
  return '{\n' + parts.join(',\n') + '\n}\n';
}
const stop = (msg) => { console.error('✖ ' + msg); process.exit(1); };

// Never write private grades anywhere git would pick them up.
try {
  execSync('git check-ignore -q private/grades.json', { cwd: ROOT, stdio: 'ignore' });
} catch { stop('private/grades.json is not ignored by git. Check that .gitignore contains "private/" before recording grades.'); }

const data = JSON.parse(readFileSync(COURSES, 'utf8'));
const [cmd, code, value] = process.argv.slice(2);
// Without the private file the full grade history is unknown: refuse, rather than rank from the five public numbers.
// (A new file can only be started on purpose, by recording grades with "set"; nothing is published until it is complete.)
if (!existsSync(PRIVATE) && cmd !== 'set') stop('private/grades.json was not found, so your full grade history is unknown and the top five cannot be worked out. Restore it from your private backup, or re-enter every grade from your transcript with: npm run grades -- set <code> <grade>');
const grades = existsSync(PRIVATE) ? JSON.parse(readFileSync(PRIVATE, 'utf8')) : { _note: 'PRIVATE: all numerical grades, by module code. Git-ignored; never commit or upload. Used by npm run grades.' };
const byCode = Object.fromEntries(data.courses.map((c) => [c.code, c]));

if (cmd === 'set') {
  if (!byCode[code]) stop(`No course with code "${code}" in courses.json. Add the course first (on GitHub or in the file) with "grade": "graded", then run this again.`);
  const g = Number(String(value).replace(',', '.'));
  if (!A.PASS_GRADES.includes(g)) stop(`"${value}" is not a passing German grade. Use one of ${A.PASS_GRADES.map(A.gradeText).join(', ')}. (Pass-only modules: set "grade": "pass" in courses.json instead.)`);
  if (byCode[code].status !== 'passed') stop(`Course ${code} has status "${byCode[code].status}". Set it to "passed" in courses.json first.`);
  if (byCode[code].grade === 'pass') stop(`Course ${code} is marked "pass" (no grade). Change it to "graded" in courses.json first if it has a grade.`);
  if (byCode[code].grade === undefined || byCode[code].grade === null) byCode[code].grade = 'graded';
  grades[code] = g;
  console.log(`Recorded privately: ${byCode[code].name} ${A.gradeText(g)}`);
} else if (cmd) {
  stop('Usage: npm run grades -- set <module code> <grade>   or   npm run grades');
}

// A number already published in courses.json but not yet recorded privately is kept (and recorded).
for (const c of data.courses) if (typeof c.grade === 'number' && grades[c.code] === undefined) grades[c.code] = c.grade;
for (const k of Object.keys(grades)) if (k !== '_note' && !byCode[k]) console.log(`i private/grades.json has a grade for ${k}, which is not in courses.json (ignored).`);

const result = A.publishTop(data.courses, grades);
// Every graded course must have its number recorded; otherwise a missing grade might have belonged in the top five.
if (result.unknown.length) {
  if (!process.env.GRADES_PRIVATE_FILE) mkdirSync(new URL('private/', ROOT), { recursive: true });
  writeFileSync(PRIVATE, JSON.stringify(grades, null, 2) + '\n'); // keep what was just recorded
  const missing = result.unknown.map((c) => `${c} (${byCode[c].name})`).join('\n  ');
  stop(`Not published: no private grade is recorded for ${result.unknown.length} graded course(s):\n  ${missing}\nRecord each with: npm run grades -- set <code> <grade>. courses.json was not changed.`);
}
const next = { ...data, courses: result.courses };
const check = A.validate(next);
if (check.errors.length) stop('courses.json would not be valid:\n  ' + check.errors.join('\n  '));

if (!process.env.GRADES_PRIVATE_FILE) mkdirSync(new URL('private/', ROOT), { recursive: true });
writeFileSync(PRIVATE, JSON.stringify(grades, null, 2) + '\n');
const before = JSON.stringify(data);
writeFileSync(COURSES, formatCourses(next));
console.log(`\nPublished top five (only these numbers are in courses.json):`);
result.top.forEach((c, i) => console.log(`  ${i + 1}. ${c.name} ${A.gradeText(c.grade)}${c.baseline === true ? '' : '  (new)'}`));
console.log(JSON.stringify(next) === before ? '\ncourses.json unchanged.' : '\ncourses.json updated. Review it, then commit and open a pull request (see MAINTENANCE.md).');
