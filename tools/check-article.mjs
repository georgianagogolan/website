#!/usr/bin/env node
// Checks one journal article: original text unchanged, both languages match, photos present, registered everywhere.
//   node tools/check-article.mjs <slug> [approved.txt] [--original=en]
// FAIL must be fixed. NOTE needs a look by a person. Works on the source files; no build needed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webpSize } from './webp-size.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const [slug, textFile] = args.filter((a) => !a.startsWith('--'));
const original = args.includes('--original=en') ? 'en' : 'ro';
if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
  console.error('Usage: node tools/check-article.mjs <slug> [approved.txt] [--original=en]');
  process.exit(2);
}

let fails = 0;
let notes = 0;
const fail = (msg) => { fails++; console.log(`FAIL  ${msg}`); };
const note = (msg) => { notes++; console.log(`NOTE  ${msg}`); };
const short = (s) => (s.length > 110 ? s.slice(0, 107) + '...' : s);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', mdash: '—', ndash: '–', hellip: '…', rarr: '→', larr: '←', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’' };
const decode = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+);/gi, (m, n) => NAMED[n] ?? m);
const tidy = (s) => s.replace(/[\s ]+/g, ' ').trim();
const plain = (html) => tidy(decode(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')));
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m && decode(m[1]); };

const file = { en: `designingladolcevita/${slug}/index.html`, ro: `ro/designingladolcevita/${slug}/index.html` };
for (const l of ['en', 'ro']) if (!fs.existsSync(path.join(ROOT, file[l]))) fail(`Page is missing: ${file[l]}`);
if (fails) process.exit(1);

function parse(lang) {
  const html = read(file[lang]);
  const start = html.search(/<h1\b/);
  const end = html.search(/<section[^>]*related-articles/);
  const article = html.slice(start, end > start ? end : undefined)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<a\b[^>]*article-breadcrumb[\s\S]*?<\/a>/g, '');
  const blocks = [];
  for (const m of article.matchAll(/<(h1|h2|h3|h4|p|li|figcaption)\b[^>]*>([\s\S]*?)<\/\1>|<img\b[^>]*>/g)) {
    if (m[1]) blocks.push({ type: m[1], text: plain(m[2]), lines: m[2].split(/<br\s*\/?>/i).map(plain).filter(Boolean) });
    else blocks.push({ type: 'img', text: path.posix.basename(attr(m[0], 'src') || ''), tag: m[0] });
  }
  const ld = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { ld.push(JSON.parse(m[1])); } catch (e) { fail(`${lang.toUpperCase()}: structured data is not valid JSON (${e.message})`); }
  }
  const meta = (key) => { for (const t of html.match(/<meta\b[^>]*>/g) || []) if (attr(t, 'name') === key || attr(t, 'property') === key) return attr(t, 'content') || ''; return ''; };
  return { lang, html, article, blocks, ld, meta, text: blocks.filter((b) => b.type !== 'img').map((b) => b.text).join('\n') };
}
const page = { en: parse('en'), ro: parse('ro') };

/* 1. The original, word for word */
if (textFile) {
  const p = page[original];
  const posting = p.ld.find((d) => d['@type'] === 'BlogPosting') || {};
  const unmark = (s) => tidy(s.replace(/^\s*(#{1,6}|>|[-*•])\s+/, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|__/g, ''));
  const source = fs.readFileSync(textFile, 'utf8').replace(/^﻿/, '').split(/\r?\n/).map(unmark).filter(Boolean);
  const pageLines = p.blocks.filter((b) => b.type !== 'img').flatMap((b) => [b.text, ...b.lines]);
  // Points to the first difference when a similar paragraph is on the page.
  const where = (line, lines) => {
    const same = (x) => { let n = 0; while (n < line.length && line[n] === x[n]) n++; return n; };
    const best = lines.reduce((m, x) => (same(x) > same(m) ? x : m), '');
    const n = same(best);
    return n < 12 ? '' : `\n      original: ...${line.slice(Math.max(0, n - 20), n + 30)}...\n      page:     ...${best.slice(Math.max(0, n - 20), n + 30)}...`;
  };
  const used = new Set();
  let pos = -1;
  source.forEach((line, i) => {
    if (i === 0 && (line === posting.headline || line === pageLines[0])) return;
    let at = pageLines.indexOf(line, pos + 1);
    if (at < 0) {
      at = pageLines.indexOf(line);
      fail(at < 0 ? `Original text missing or changed (paragraph ${i + 1}): "${short(line)}"${where(line, pageLines)}` : `Original text in a different order (paragraph ${i + 1}): "${short(line)}"`);
    }
    if (at >= 0) { pos = at; used.add(line); }
  });
  const joined = '\n' + source.join('\n') + '\n';
  for (const b of p.blocks) {
    if (b.type === 'img' || b.type === 'h1' || used.has(b.text) || b.lines.every((l) => joined.includes(`\n${l}\n`))) continue;
    note(`On the page but not in the original: "${short(b.text)}"`);
  }
} else note('Original text not compared: no text file given');

/* 2. Both languages have the same structure */
const shape = (p) => p.blocks.map((b) => (b.type === 'img' ? `photo ${b.text}` : b.type));
const a = shape(page.ro);
const b = shape(page.en);
const diff = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).find((i) => a[i] !== b[i]);
if (diff !== undefined) {
  const at = (p) => (p.blocks[diff] ? `${shape(p)[diff]} "${short(p.blocks[diff].text)}"` : 'nothing');
  fail(`Languages differ from element ${diff + 1}. RO: ${at(page.ro)} / EN: ${at(page.en)}`);
} else {
  const digits = (s) => (s.match(/\d[\d.,]*/g) || []).map((n) => n.replace(/[.,]/g, '')).sort().join(' ');
  page.ro.blocks.forEach((r, i) => {
    const e = page.en.blocks[i];
    if (r.type !== 'img' && digits(r.text) !== digits(e.text)) note(`Numbers differ: RO "${digits(r.text)}" / EN "${digits(e.text)}" in "${short(e.text)}"`);
  });
}
const external = (p) => [...p.article.matchAll(/<a\b[^>]*\shref="(https?:[^"]+)"/g)].map((m) => decode(m[1])).sort().join('\n');
if (external(page.ro) !== external(page.en)) fail('External links in the article differ between the languages');
const dashes = (p) => (p.text.match(/—/g) || []).length;
const other = original === 'ro' ? 'en' : 'ro';
if (dashes(page[other]) > dashes(page[original])) note(`The translation has more long dashes (${dashes(page[other])}) than the original (${dashes(page[original])})`);
if (/[şţŞŢ]/.test(page.ro.html)) fail('Romanian page uses ş/ţ with cedilla; it must be ș/ț with comma');

/* 3. Page details */
const url = { en: `https://georgianagogolan.com/${path.posix.dirname(file.en)}/`, ro: `https://georgianagogolan.com/${path.posix.dirname(file.ro)}/` };
const dates = new Set();
for (const l of ['en', 'ro']) {
  const p = page[l];
  const L = l.toUpperCase();
  const posting = p.ld.find((d) => d['@type'] === 'BlogPosting');
  const description = p.meta('description');
  if (!description) fail(`${L}: no description`);
  else if (description.length > 160) note(`${L}: description has ${description.length} characters (up to 160 is best)`);
  for (const k of ['og:title', 'og:description', 'twitter:title', 'twitter:description']) if (!p.meta(k)) fail(`${L}: no ${k}`);
  if (!p.html.includes(`rel="canonical" href="${url[l]}"`)) fail(`${L}: canonical address is wrong`);
  for (const h of ['en', 'ro']) if (!new RegExp(`hreflang="${h}"\\s+href="${url[h]}"`).test(p.html)) fail(`${L}: hreflang for ${h} is wrong`);
  if (p.meta('og:url') !== url[l]) fail(`${L}: og:url is wrong`);
  const share = p.meta('og:image').replace('https://georgianagogolan.com/', '');
  if (!share.startsWith('http') && !fs.existsSync(path.join(ROOT, share))) fail(`${L}: share image does not exist: ${share}`);
  if (!posting) fail(`${L}: BlogPosting data is missing`);
  else {
    if (posting.inLanguage !== l) fail(`${L}: BlogPosting language is "${posting.inLanguage}"`);
    if (posting.mainEntityOfPage?.['@id'] !== url[l]) fail(`${L}: BlogPosting address is wrong`);
    dates.add(posting.datePublished?.slice(0, 10));
  }
  dates.add(p.meta('article:published_time').slice(0, 10));
  dates.add((p.article.match(/<time\b[^>]*datetime="([^"]+)"/) || [])[1]);
  for (const q of p.ld.find((d) => d['@type'] === 'FAQPage')?.mainEntity || []) {
    if (!p.text.includes(tidy(q.name)) || !p.text.includes(tidy(q.acceptedAnswer.text))) note(`${L}: question in the structured data does not match the page: "${short(q.name)}"`);
  }
  const src = (p.html.match(/name="source"\s+value="([^"]*)"/) || [])[1];
  const wanted = l === 'ro' ? `${slug}-ro` : slug;
  if (src !== undefined && src !== wanted) fail(`${L}: newsletter field "source" is "${src}", expected "${wanted}"`);

  for (const tag of p.html.match(/<img\b[^>]*>/g) || []) {
    const s = attr(tag, 'src') || '';
    if (/^(https?:|data:)/.test(s)) continue;
    const f = path.join(ROOT, path.dirname(file[l]), s);
    if (!fs.existsSync(f)) { fail(`${L}: photo does not exist: ${s}`); continue; }
    if (!f.includes(`${path.sep}${slug}${path.sep}`)) continue;
    if (!attr(tag, 'alt')) fail(`${L}: photo without description: ${s}`);
    const size = f.endsWith('.webp') && webpSize(f);
    if (!size) continue;
    if (Number(attr(tag, 'width')) !== size.w || Number(attr(tag, 'height')) !== size.h) fail(`${L}: size of ${path.basename(s)} should be ${size.w}x${size.h}`);
    if (size.w > 576 && !fs.existsSync(f.replace(/\.webp$/, '-480w.webp'))) fail(`Small version missing for ${path.basename(s)}: run tools/image-variants.mjs`);
  }
}
dates.delete(undefined);
dates.delete('');
if (dates.size !== 1) fail(`Different publication dates on the pages: ${[...dates].join(', ')}`);

/* 4. Registered everywhere */
for (const [l, f] of [['en', 'designingladolcevita/index.html'], ['ro', 'ro/designingladolcevita/index.html']]) {
  const j = read(f);
  if (!new RegExp(`href="(\\./)?${slug}/"`).test(j)) fail(`Not on the journal page: ${f}`);
  const data = [...j.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('');
  if (!data.includes(`/designingladolcevita/${slug}/"`)) fail(`Not in the structured data of ${f}`);
  if ((j.match(/jcard--featured/g) || []).length !== 1) note(`${f} should have exactly one featured card`);
  const dir = path.join(ROOT, path.dirname(f));
  const linked = fs.readdirSync(dir).some((d) => d !== slug && fs.existsSync(path.join(dir, d, 'index.html')) && fs.readFileSync(path.join(dir, d, 'index.html'), 'utf8').includes(`href="../${slug}/"`));
  if (!linked) note(`No other ${l.toUpperCase()} article links to this one`);
}
const sitemap = read('sitemap.xml');
for (const l of ['en', 'ro']) if (!sitemap.includes(`<loc>${url[l]}</loc>`)) fail(`Not in sitemap.xml: ${url[l]}`);
if (!read('llms.txt').includes(url.en)) fail('Not in llms.txt');
const search = read('js/shared.js');
if (!search.includes(`art('${slug}')`) && !search.includes(`/designingladolcevita/${slug}/`)) fail('Not in the website search (js/shared.js)');

console.log(`\n${slug}: ${fails} to fix, ${notes} to look at`);
process.exit(fails ? 1 : 0);
