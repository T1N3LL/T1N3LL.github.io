// Check the data files the site is built from — run after editing them:
//   npm run check:data
// Also runs automatically on GitHub for every push (.github/workflows/check.yml): a red ✗ next to your commit
// means this script found a problem; open the check to read the exact message.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const academic = require('../assets/js/academic.js');
const ROOT = new URL('..', import.meta.url);
let failed = false;
const fail = (msg) => { failed = true; console.log('✖ ' + msg); };

/** JSON.parse with the line and column of a syntax error (a missing comma, quote or bracket). */
export function parseJson(text, file) {
  try { return { data: JSON.parse(text) }; } catch (e) {
    const m = /position (\d+)/.exec(e.message);
    const pos = m ? Number(m[1]) : null;
    let where = '';
    if (pos !== null) {
      const before = text.slice(0, pos).split('\n');
      where = ` at line ${before.length}, column ${before[before.length - 1].length + 1}`;
    }
    return { error: `${file} is not valid JSON${where}: ${e.message.replace(/ in JSON at position \d+.*$|\s*\(line \d+ column \d+\)/g, '')}. Often a missing or extra comma, or a missing quote.` };
  }
}

export function checkCourses(text) {
  const parsed = parseJson(text, 'assets/data/courses.json');
  if (parsed.error) return { errors: [parsed.error], warnings: [] };
  return academic.validate(parsed.data);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // ── Courses ──
  const courses = checkCourses(readFileSync(new URL('assets/data/courses.json', ROOT), 'utf8'));
  if (courses.errors.length) courses.errors.forEach((e) => fail('courses.json: ' + e));
  else {
    const s = academic.summarize(courses);
    const o = courses.official;
    console.log(`✔ courses.json: ${courses.courses.length} entries valid`);
    console.log(`  Baseline (official transcript of ${o.date}): ${o.entries} entries, ${o.compulsory} compulsory, ${o.graded} graded, ${o.passOnly} pass-only, ${o.ects} ECTS: reconciled`);
    console.log(`  Strongest results: ${academic.topResults(courses.courses).map((c) => `${c.name} ${academic.gradeText(c.grade)}`).join(' · ') || '(none yet)'}`);
    console.log(`  Credits shown: ${s.ects} ECTS (${s.officialEcts} official${s.addedEcts ? ` + ${s.addedEcts} from ${s.newerResults} result(s) added since` : ''}); official average ${academic.gradeText(s.average)} as of ${s.date}`);
  }
  courses.warnings.forEach((w) => console.log('i ' + w));

  // ── GitHub showcase settings ──
  const window = {};
  new Function('window', readFileSync(new URL('assets/js/site-config.js', ROOT), 'utf8'))(window);
  const g = window.SITE_CONFIG.github || {};
  if (!/^[A-Za-z0-9-]{1,39}$/.test(g.user || '')) fail('site-config.js → github.user must be your GitHub user name.');
  if (!Array.isArray(g.featuredRepos)) fail('site-config.js → github.featuredRepos must be a list, e.g. [\'vulnerability-dashboard\'].');
  if (typeof g.hideTopic !== 'string' || !/^[a-z0-9][a-z0-9-]{0,49}$/.test(g.hideTopic)) fail('site-config.js → github.hideTopic must be a GitHub topic (lowercase letters, digits, hyphens).');
  if (!failed) console.log(`✔ site-config.js → github: ${g.user}, ${g.featuredRepos.length} case-study repositories excluded, opt-out topic "${g.hideTopic}"`);
  process.exit(failed ? 1 : 0);
}
