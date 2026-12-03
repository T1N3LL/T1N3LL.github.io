// WCAG text-contrast audit in a real browser, for every theme on the home page and a case study.
//   node scripts/contrast-audit.mjs            → prints failures, exits 1 if any
// Approximation: the background is the nearest ancestor's solid background-color (gradients and images
// fall back to their background-color), and semi-transparent layers are blended over white/black page.
import { launch } from '../tests/lib/browser.mjs';

const THEMES = ['thoughtful', 'modern', 'creative', 'classic'];
const PAGES = ['/', '/projects/tic-tac-toe/', '/projects/vulnerability-dashboard/', '/impressum/', '/datenschutz/'];

const AUDIT = `(() => {
  const parse = c => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
  const blend = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const bgOf = el => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    if (!layers.length || layers[layers.length - 1].a < 1) base = parse(getComputedStyle(document.body).backgroundColor) || base;
    return layers.reverse().reduce((acc, l) => blend(l, acc), base);
  };
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const node = walker.currentNode; const el = node.parentElement;
    if (!node.textContent.trim() || !el || seen.has(el)) continue; seen.add(el);
    if (el.closest('[aria-hidden="true"], dialog:not([open]), .visually-hidden, .hero-art, .project-art, script, style')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const s = getComputedStyle(el); if (s.visibility === 'hidden' || +s.opacity === 0) continue;
    const fg = parse(s.color); const bg = bgOf(el);
    const cr = ratio(blend(fg, bg), bg);
    const size = parseFloat(s.fontSize), bold = +s.fontWeight >= 700;
    const need = (size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5;
    if (cr + 0.01 < need) out.push({ text: node.textContent.trim().slice(0, 40), cls: (el.className || el.tagName).toString().slice(0, 40), ratio: +cr.toFixed(2), need, color: s.color });
  }
  return out;
})()`;

const b = await launch({ github: 'fixture' });
let failures = 0;
try {
  for (const t of THEMES) {
    for (const p of PAGES) {
      await b.viewport(1440, 900);
      await b.go(`${p}?theme=${t}`); await b.settle();
      const res = await b.evaluate(AUDIT);
      failures += res.length;
      console.log(`${res.length ? '✖' : '✔'} ${t.padEnd(10)} ${p}${res.length ? '' : '  all text passes WCAG AA'}`);
      res.slice(0, 12).forEach((r) => console.log(`    ${r.ratio}:1 (needs ${r.need}) "${r.text}" .${r.cls} ${r.color}`));
    }
    // Language interface: the open dialog with the language pills, and the note on a legal page in another language.
    for (const [p, label, open] of [['/?lang=fr', 'Appearance & language dialog (fr)', true], ['/impressum/?lang=es', 'Impressum with language note (es)', false]]) {
      await b.viewport(1440, 900);
      await b.go(`${p}&theme=${t}`); await b.settle();
      if (open) { await b.click('#open-language'); await new Promise((r) => setTimeout(r, 200)); }
      const res = await b.evaluate(AUDIT);
      failures += res.length;
      console.log(`${res.length ? '✖' : '✔'} ${t.padEnd(10)} ${label}${res.length ? '' : '  all text passes WCAG AA'}`);
      res.slice(0, 12).forEach((r) => console.log(`    ${r.ratio}:1 (needs ${r.need}) "${r.text}" .${r.cls} ${r.color}`));
    }
  }
} finally { await b.close(); }
console.log(failures ? `\n${failures} contrast issue(s)` : '\nNo contrast issues found.');
process.exit(failures ? 1 : 0);
