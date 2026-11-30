// Private 7-day visitor report from the GoatCounter API — runs on YOUR computer only, never on the website.
//   npm run stats                 → last 7 days
//   npm run stats -- --days 30    → another period
//
// Needs a GoatCounter API key with permission to read statistics. Provide it ONLY via:
//   - the environment variable GOATCOUNTER_API_KEY, or
//   - a file named .env.local in the repository root containing:  GOATCOUNTER_API_KEY=<your key>
// .env.local is git-ignored. Never commit the key or paste it into site-config.js.
import { existsSync, readFileSync } from 'node:fs';

function fromEnvFile(name) {
  if (!existsSync('.env.local')) return '';
  const line = readFileSync('.env.local', 'utf8').split(/\r?\n/).find((l) => l.startsWith(name + '='));
  return line ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, '') : '';
}
function siteCode() {
  if (process.env.GOATCOUNTER_CODE) return process.env.GOATCOUNTER_CODE;
  const window = {};
  new Function('window', readFileSync('assets/js/site-config.js', 'utf8'))(window);
  return (window.SITE_CONFIG.analytics || {}).goatcounterCode || '';
}

const days = Number((process.argv.find((a, i) => process.argv[i - 1] === '--days')) || 7);
const key = process.env.GOATCOUNTER_API_KEY || fromEnvFile('GOATCOUNTER_API_KEY');
const code = siteCode();
if (!code) { console.error('No GoatCounter site code: set analytics.goatcounterCode in assets/js/site-config.js (or GOATCOUNTER_CODE).'); process.exit(2); }
if (!key) { console.error('No API key: set GOATCOUNTER_API_KEY in your environment or in .env.local (see README → Visitor statistics).'); process.exit(2); }

const base = (process.env.GOATCOUNTER_API_BASE || `https://${code}.goatcounter.com/api/v0`).replace(/\/$/, '');
const end = new Date(); end.setUTCMinutes(0, 0, 0); // the API asks for times rounded to the hour
const start = new Date(end.getTime() - days * 24 * 3600 * 1000);
const range = `start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`;

async function get(path) {
  const res = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } });
  if (res.status === 401 || res.status === 403) throw new Error(`GoatCounter refused the API key (HTTP ${res.status}). Check that the key exists and may read statistics.`);
  if (!res.ok) throw new Error(`GoatCounter API error: HTTP ${res.status} for ${path.split('?')[0]}`);
  return res.json();
}

try {
  const [total, hits] = await Promise.all([get(`/stats/total?${range}`), get(`/stats/hits?${range}&limit=100`)]);
  const rows = Array.isArray(hits) ? hits : (hits.hits || []);
  const pages = rows.filter((r) => !r.event), events = rows.filter((r) => r.event);
  const fmt = (d) => d.toISOString().slice(0, 16).replace('T', ' ');
  console.log(`GoatCounter — ${code} — last ${days} days (${fmt(start)} → ${fmt(end)} UTC)\n`);
  if (typeof total.total === 'number') console.log(`Total pageviews: ${total.total}`);
  if (typeof total.total_events === 'number') console.log(`Total events:    ${total.total_events}`);
  const table = (title, list) => {
    console.log(`\n${title}`);
    if (!list.length) { console.log('  (none)'); return; }
    const w = Math.min(60, Math.max(...list.map((r) => String(r.path).length)));
    list.sort((a, b) => (b.count || 0) - (a.count || 0)).forEach((r) => console.log(`  ${String(r.path).padEnd(w)}  ${String(r.count ?? '?').padStart(6)}`));
  };
  table('Visitors per page', pages);
  table('Clicks (CV download, profiles, source code, email)', events);
  if (hits.more) console.log('\n(More pages exist than shown — open the GoatCounter dashboard for the full list.)');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
