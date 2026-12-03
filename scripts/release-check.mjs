// Release readiness gate. Lists what still blocks publishing and what needs a human decision.
//   npm run check:release      → exit code 1 while any BLOCKER remains
// Automated tests (npm test, npm run test:browser) check that the site works; this checks that it is ready.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const items = [];
const add = (level, text) => items.push({ level, text });
const read = (f) => readFileSync(f, 'utf8');
const window = {};
new Function('window', read('assets/js/site-config.js'))(window);
const cfg = window.SITE_CONFIG;

// ── Legal pages ──
for (const page of ['impressum/index.html', 'datenschutz/index.html']) {
  if (!existsSync(page)) { add('BLOCKER', `${page} is missing`); continue; }
  const n = (read(page).match(/data-legal-todo/g) || []).length;
  if (n) add('BLOCKER', `${page}: ${n} marked detail(s) still to supply or confirm (yellow "ANGABE ERFORDERLICH" / "BITTE PRÜFEN")`);
  else add('OK', `${page}: no open markers`);
}
if (!cfg.legalPagesComplete) add('BLOCKER', 'site-config.js: legalPagesComplete is false — set it to true once both legal pages are final');
else add('OK', 'legalPagesComplete is true');

// ── Analytics ──
const a = cfg.analytics || {};
if (a.enabled && !cfg.legalPagesComplete) add('BLOCKER', 'analytics.enabled is true but the legal pages are not complete (the site will not count until they are)');
if (a.enabled && !/^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/.test(a.goatcounterCode || '')) add('BLOCKER', 'analytics.enabled is true but goatcounterCode is missing or invalid');
if (a.enabled && existsSync('datenschutz/index.html') && !/GoatCounter/.test(read('datenschutz/index.html'))) add('BLOCKER', 'analytics.enabled is true but the privacy page does not describe GoatCounter yet (text in README "Visitor statistics")');
if (!a.enabled) add('INFO', 'Visitor statistics are switched off (analytics.enabled: false) — fine to launch without them');
else add('OK', `Visitor statistics enabled for ${a.goatcounterCode}.goatcounter.com (consent prompt: ${a.requireConsent === false ? 'OFF' : 'on'})`);
if (a.enabled && a.requireConsent === false) add('DECIDE', 'Consent prompt is switched off — only do this after confirming it is not legally required for your setup');

// ── Professional details ──
if (!existsSync(cfg.cvPath || 'assets/cv/Rinell-Masango-CV.pdf')) add('DECIDE', `No CV at ${cfg.cvPath} — the site launches without a CV button (it appears automatically once the PDF is added)`);
else add('OK', `CV present at ${cfg.cvPath} — check it contains no private details you do not want public`);
if (!cfg.xingUrl) add('DECIDE', 'xingUrl is empty — no XING link is shown (add it in site-config.js if you want one)');
else add('OK', 'XING link configured');

// ── Content that needs the owner's confirmation ──
const home = read('index.html');
if (/15\+<\/span><span class="stat-label">Core Courses Completed/.test(home)) add('DECIDE', 'Classic About: "15+ Core Courses Completed" — confirm the number (original wording from the first version of the site)');
// Academic data: one file, validated like on GitHub (npm run check:data).
{
  const { checkCourses } = await import('./check-data.mjs');
  const v = checkCourses(read('assets/data/courses.json'));
  if (v.errors.length) add('BLOCKER', `assets/data/courses.json has ${v.errors.length} problem(s) — run npm run check:data. First: ${v.errors[0]}`);
  else add('OK', `assets/data/courses.json valid (${v.courses.length} courses)`);
  const date = v.official && v.official.date && v.official.date.match(/^(\d{4})-(\d{2})/);
  if (date) {
    const months = (new Date().getFullYear() - +date[1]) * 12 + (new Date().getMonth() + 1 - +date[2]);
    add(months > 6 ? 'DECIDE' : 'INFO', `Official academic figures (average, ECTS) in courses.json are dated ${date[1]}-${date[2]}${months > 6 ? ' — more than 6 months old, refresh "official" from your latest transcript' : ' — refresh "official" after each new transcript'}`);
  }
}
const badges = (home.match(/badge-done" data-for="classic">completed/g) || []).length;
// Owner confirmed (transcript of 23 Nov 2026): all 21 compulsory modules passed. Re-check if a course group gains a module not yet taken.
if (badges) add('INFO', `Classic Courses: ${badges} "completed" badges — confirmed by the owner's transcript (Nov 2026); keep in step if course groups change`);
for (const d of readdirSync('projects')) {
  const visible = read(`projects/${d}/index.html`).replace(/<!--[\s\S]*?-->/g, '');
  if (!/case-owner/.test(visible)) add('INFO', `projects/${d}: "My role" / "What I learned" not published yet (optional; needs your verified wording)`);
}
for (const d of ['vulnerability-dashboard', 'tic-tac-toe']) {
  if (existsSync(`projects/${d}/media`)) add('DECIDE', `projects/${d}/media: real screenshots — confirm you are happy to publish them (team project)`);
}

// ── Languages ──
{
  const { check: checkTranslations } = await import('./i18n.mjs');
  const { problems, report } = checkTranslations();
  if (problems.length) add('BLOCKER', `Translations incomplete or inconsistent (${problems.length} problem(s)) — run npm run i18n:check`);
  else add('OK', `All ${Object.keys(report).length + 1} languages complete (${Object.values(report)[0].total} strings each)`);
  add('DECIDE', 'Translations (de, fr, es, sn) have not been reviewed by native speakers — ChiShona especially should be checked before publishing');
}

// ── Secrets ──
let tracked = [];
try { tracked = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter(Boolean); } catch { add('DECIDE', 'Could not run git to check tracked files'); }
const leaks = tracked.filter((f) => /(^|\/)\.env(\..*)?$/.test(f) || /\.(key|pem)$/.test(f));
if (leaks.length) add('BLOCKER', `Secret-looking files are tracked by git: ${leaks.join(', ')}`);
const tokenRe = /GOATCOUNTER_API_KEY\s*=\s*['"]?[A-Za-z0-9_-]{12,}|Authorization:\s*Bearer\s+[A-Za-z0-9._-]{20,}/;
const hits = tracked.filter((f) => /\.(html|js|mjs|json|md|css|txt|yml|yaml)$/.test(f) && existsSync(f) && tokenRe.test(read(f)));
if (hits.length) add('BLOCKER', `Possible API key in tracked files: ${hits.join(', ')}`);
else add('OK', 'No API keys or .env files tracked by git');

// ── Report ──
const order = { BLOCKER: 0, DECIDE: 1, INFO: 2, OK: 3 };
items.sort((x, y) => order[x.level] - order[y.level]);
const icon = { BLOCKER: '✖ BLOCKER', DECIDE: '? DECIDE ', INFO: 'i INFO   ', OK: '✔ OK     ' };
items.forEach((i) => console.log(`${icon[i.level]}  ${i.text}`));
const blockers = items.filter((i) => i.level === 'BLOCKER').length;
console.log(`\n${blockers ? `${blockers} blocker(s) — not ready to publish.` : 'No blockers. Review the DECIDE items, then publish when you are ready.'}`);
process.exit(blockers ? 1 : 0);
