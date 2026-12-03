// Translation tooling for the static site (no dependencies).
//
//   node scripts/i18n.mjs mark       add data-i18n / data-i18n-attr keys to new translatable text (safe to re-run)
//   node scripts/i18n.mjs extract    print every English source string by key (what translators work from)
//   node scripts/i18n.mjs check      report missing / extra keys and markup differences per language (exit 1 on problems)
//
// How it works: English stays in the HTML. Each translatable element carries data-i18n="key"; translated
// attributes (alt, aria-label, placeholder, meta content, …) carry data-i18n-attr="alt=key aria-label=key2".
// assets/i18n/<lang>.js holds key → translated HTML. Identical English text shares one key across all pages.
// Elements with translate="no" (names, technology lists) and <pre> code blocks are never translated.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LANGS = ['en', 'de', 'sn', 'fr', 'es'];
export const PAGES = ['index.html', '404.html', 'impressum/index.html', 'datenschutz/index.html',
  ...readdirSync(join(ROOT, 'projects')).sort().map((d) => `projects/${d}/index.html`)];
export const JS_FILES = ['assets/js/site.js', 'assets/js/analytics.js', 'assets/js/i18n.js', 'assets/js/academic.js', 'assets/js/github-projects.js'];

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style']);
const UNIT_TAGS = new Set(['title', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'dt', 'dd', 'figcaption', 'caption', 'th', 'td',
  'label', 'legend', 'button', 'a', 'span', 'strong', 'small', 'em', 'div', 'b', 'i', 'option', 'summary']);
const INLINE = new Set(['strong', 'em', 'b', 'i', 'br', 'code', 'abbr', 'mark', 'sup', 'sub', 'small', 'span', 'a', 'kbd']);
const ATTRS = ['alt', 'aria-label', 'title', 'placeholder', 'data-label'];
const META_CONTENT = /^(description|og:title|og:description)$/;
const hasLetters = (s) => /\p{L}/u.test(s);

/** Minimal HTML parser for the site's own hand-written markup. Keeps source offsets so attributes can be inserted. */
export function parse(html) {
  const root = { tag: '#root', children: [], attrs: {} };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|[^<]+|</g;
  let m;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[0].startsWith('<!')) continue;
    if (m[1]) { // close tag
      const tag = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack[i].innerEnd = m.index; stack[i].end = m.index + m[0].length; stack.length = i; break; }
      continue;
    }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      const attrs = {};
      for (const a of (m[3] || '').matchAll(/([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
      const node = { tag, attrs, start: m.index, tagEnd: m.index + m[0].length, children: [], parent: top };
      top.children.push(node);
      if (VOID.has(tag)) { node.innerStart = node.innerEnd = node.end = node.tagEnd; continue; }
      node.innerStart = node.tagEnd;
      if (RAW.has(tag)) {
        const close = html.toLowerCase().indexOf(`</${tag}`, node.tagEnd);
        node.innerEnd = close; node.end = html.indexOf('>', close) + 1; re.lastIndex = node.end;
        continue;
      }
      stack.push(node);
      continue;
    }
    top.children.push({ text: m[0], start: m.index });
  }
  return root;
}

const textOf = (n) => n.text !== undefined ? n.text : (n.children || []).map(textOf).join('');
// Skipped: scripts, icons, code blocks, translate="no", and passages deliberately in another language (e.g. the German legal text).
const skipped = (n) => n.tag && (RAW.has(n.tag) || n.tag === 'svg' || n.tag === 'pre' || n.attrs.translate === 'no' || 'data-i18n-skip' in n.attrs ||
  (n.attrs.lang && !/^en/i.test(n.attrs.lang) && n.tag !== 'html'));
/** Inline content that can be swapped as one unit without destroying elements scripts depend on. */
function inlineOnly(n) {
  return n.children.every((c) => c.text !== undefined || (INLINE.has(c.tag) && !('data-for' in c.attrs) && !('data-cv' in c.attrs) && !('data-link' in c.attrs) &&
    !('id' in c.attrs) && !(c.tag === 'a' && !('href' in c.attrs)) && c.attrs.translate !== 'no' && inlineOnly(c)));
}
export const norm = (s) => s.replace(/\s+/g, ' ').trim();
const slug = (s) => norm(s.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;|&#\d+;/g, ' ')).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').filter(Boolean).slice(0, 7).join('-') || 'text';

/** Units in one page: [{ node, src, attr? }] — elements to translate and attribute values to translate. */
export function units(html) {
  const out = [];
  const walk = (n, inUnit) => {
    if (n.text !== undefined) return;
    if (n.tag !== '#root' && skipped(n)) return;
    const isMeta = n.tag === 'meta' && META_CONTENT.test(n.attrs.name || n.attrs.property || '');
    if (isMeta && hasLetters(n.attrs.content || '')) out.push({ node: n, attr: 'content', src: n.attrs.content });
    for (const a of ATTRS) if (n.attrs && a in n.attrs && hasLetters(n.attrs[a]) && n.tag !== 'meta') out.push({ node: n, attr: a, src: n.attrs[a] });
    // A wrapper around a single element (e.g. <li><a href>About</a></li>) defers to that element, so the same link text
    // shares one key on every page regardless of its relative href.
    const only = n.children && n.children.filter((c) => c.text === undefined || c.text.trim());
    // Likewise a container with no text of its own whose children are all elements (e.g. a row of buttons) defers to them.
    const wrapper = only && only.length >= 1 && only.every((c) => c.tag && (UNIT_TAGS.has(c.tag) || c.tag === 'br' || skipped(c))) &&
      only.some((c) => c.tag && UNIT_TAGS.has(c.tag) && !skipped(c)) && !('data-i18n' in (n.attrs || {}));
    if (!inUnit && !wrapper && n.tag !== '#root' && (UNIT_TAGS.has(n.tag) || 'data-i18n' in n.attrs) && inlineOnly(n) && hasLetters(textOf(n))) {
      out.push({ node: n, src: html.slice(n.innerStart, n.innerEnd) });
      inUnit = true;
    }
    for (const c of n.children) walk(c, inUnit);
  };
  walk(parse(html), false);
  return out;
}

/** Add keys where missing. Existing keys are kept, so translations never silently move. */
export function mark() {
  const keyOf = new Map(); // normalised English → key
  const used = new Set();
  const pages = PAGES.map((f) => ({ f, html: readFileSync(join(ROOT, f), 'utf8') }));
  // Reuse keys that already exist.
  for (const p of pages) for (const u of units(p.html)) {
    const k = u.attr ? attrKey(u.node, u.attr) : u.node.attrs['data-i18n'];
    if (k) { keyOf.set(norm(u.src), k); used.add(k); }
  }
  let added = 0;
  for (const p of pages) {
    const edits = []; // [offset, text]
    for (const u of units(p.html)) {
      const existing = u.attr ? attrKey(u.node, u.attr) : u.node.attrs['data-i18n'];
      if (existing) continue;
      let k = keyOf.get(norm(u.src));
      if (!k) { k = slug(u.src); let i = 2; while (used.has(k)) k = `${slug(u.src)}-${i++}`; used.add(k); keyOf.set(norm(u.src), k); }
      edits.push({ node: u.node, attr: u.attr, key: k });
      added++;
    }
    // Group per element, then insert from the end so offsets stay valid.
    const byNode = new Map();
    for (const e of edits) { if (!byNode.has(e.node)) byNode.set(e.node, []); byNode.get(e.node).push(e); }
    const inserts = [...byNode.entries()].map(([node, list]) => {
      const parts = [];
      const el = list.find((e) => !e.attr);
      if (el) parts.push(`data-i18n="${el.key}"`);
      const attrs = list.filter((e) => e.attr).map((e) => `${e.attr}=${e.key}`);
      if (attrs.length) {
        const prev = node.attrs['data-i18n-attr'];
        if (prev !== undefined) return { node, replaceAttr: `${prev} ${attrs.join(' ')}`, parts };
        parts.push(`data-i18n-attr="${attrs.join(' ')}"`);
      }
      return { node, parts };
    }).sort((a, b) => b.node.start - a.node.start);
    let html = p.html;
    for (const ins of inserts) {
      let tag = html.slice(ins.node.start, ins.node.tagEnd);
      if (ins.replaceAttr) tag = tag.replace(/data-i18n-attr="[^"]*"/, `data-i18n-attr="${ins.replaceAttr}"`);
      if (ins.parts.length) tag = tag.replace(/\s*(\/?)>$/, ` ${ins.parts.join(' ')}$1>`);
      html = html.slice(0, ins.node.start) + tag + html.slice(ins.node.tagEnd);
    }
    if (html !== p.html) writeFileSync(join(ROOT, p.f), html);
  }
  return added;
}
function attrKey(node, attr) {
  const spec = node.attrs['data-i18n-attr'];
  if (!spec) return null;
  const hit = spec.split(/\s+/).map((s) => s.split('=')).find(([a]) => a === attr);
  return hit ? hit[1] : null;
}

/** key → English source (HTML for elements, plain text for attributes), plus where each key is used. */
export function extract() {
  const src = {}, where = {};
  for (const f of PAGES) {
    const html = readFileSync(join(ROOT, f), 'utf8');
    for (const u of units(html)) {
      const k = u.attr ? attrKey(u.node, u.attr) : u.node.attrs['data-i18n'];
      if (!k) { src[`(unmarked) ${f}`] = u.src; continue; }
      const s = norm(u.src);
      if (src[k] !== undefined && src[k] !== s) src[`(conflict) ${k}`] = s;
      src[k] = s;
      (where[k] ||= new Set()).add(f);
    }
  }
  // JS interface strings: t('key', 'English')
  for (const f of JS_FILES) {
    if (!existsSync(join(ROOT, f))) continue;
    const js = readFileSync(join(ROOT, f), 'utf8');
    for (const m of js.matchAll(/\bt\(\s*'([a-z0-9.-]+)'\s*,\s*'((?:\\.|[^'\\])*)'/g)) { src[m[1]] = m[2].replace(/\\'/g, "'"); (where[m[1]] ||= new Set()).add(f); }
  }
  return { src, where };
}

/** Load a language file in Node (it calls PortfolioI18n.register). */
export function loadStrings(lang) {
  const file = join(ROOT, 'assets/i18n', `${lang}.js`);
  if (!existsSync(file)) return null;
  let out = null;
  new Function('window', readFileSync(file, 'utf8'))({ PortfolioI18n: { register: (l, s) => { out = s; } }, PortfolioI18nPending: [] });
  return out;
}

/** Tag signature multiset: translations may reorder words, but must keep the same elements and attributes. */
export function signature(html) {
  return [...html.matchAll(/<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*\/?>/g)]
    .map((m) => m[1].toLowerCase() + [...m[2].matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map((a) => ` ${a[1]}=${a[2] ?? ''}`).sort().join(''))
    .sort().join('|');
}
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

export function check() {
  const { src } = extract();
  const problems = [];
  for (const k of Object.keys(src)) if (k.startsWith('(')) problems.push(`${k}: ${src[k].slice(0, 80)}`);
  const report = {};
  for (const lang of LANGS.filter((l) => l !== 'en')) {
    const t = loadStrings(lang);
    if (!t) { problems.push(`${lang}: assets/i18n/${lang}.js is missing`); continue; }
    const missing = Object.keys(src).filter((k) => !k.startsWith('(') && !(k in t));
    const extra = Object.keys(t).filter((k) => !(k in src));
    const markup = Object.keys(src).filter((k) => k in t && signature(src[k]) !== signature(t[k]));
    const ph = Object.keys(src).filter((k) => k in t && placeholders(src[k]) !== placeholders(t[k]));
    report[lang] = { total: Object.keys(src).length, missing, extra, markup, ph };
    for (const k of missing) problems.push(`${lang}: missing ${k}`);
    for (const k of extra) problems.push(`${lang}: unused ${k}`);
    for (const k of markup) problems.push(`${lang}: markup differs in ${k}`);
    for (const k of ph) problems.push(`${lang}: placeholders differ in ${k}`);
  }
  return { problems, report };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const cmd = process.argv[2];
  if (cmd === 'mark') console.log(`${mark()} key(s) added`);
  else if (cmd === 'extract') console.log(JSON.stringify(extract().src, null, 2));
  else if (cmd === 'check') {
    const { problems, report } = check();
    for (const [l, r] of Object.entries(report)) console.log(`${l}: ${r.total - r.missing.length}/${r.total} strings, ${r.extra.length} unused, ${r.markup.length} markup differences`);
    problems.slice(0, 60).forEach((p) => console.log('  ✖ ' + p));
    if (problems.length > 60) console.log(`  … ${problems.length - 60} more`);
    process.exit(problems.length ? 1 : 0);
  } else { console.log('usage: node scripts/i18n.mjs mark|extract|check'); process.exit(2); }
}
