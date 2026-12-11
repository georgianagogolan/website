#!/usr/bin/env node
// Static checks on the built site (run after tools/build.mjs): every local href/src/srcset target
// and #anchor exists, no root-relative links, sitemap matches the pages, JSON files parse.
//   node tools/test-links.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Files that are referenced but not supplied yet: reported as warnings instead of failing the build.
export const KNOWN_MISSING = [
  /designingladolcevita\/abau-metal-decor\/abau-\d\.webp$/,
];

// Faults already present in the old live design (no shop folder). Reported as warnings there, errors everywhere else.
const OLD_DESIGN_FAULTS = new Set(['/manifest.webmanifest', '../../#services']);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '_site');

function main() {
  if (!fs.existsSync(ROOT)) {
    console.error('No _site/ folder. Run: node tools/build.mjs');
    process.exit(1);
  }
  const errors = [];
  const warnings = new Set();
  const oldDesign = !fs.existsSync(path.join(ROOT, 'selection'));
  const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');

  const htmlFiles = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) htmlFiles.push(p);
    }
  })(ROOT);

  const idCache = new Map();
  function ids(file) {
    if (!idCache.has(file)) {
      const html = fs.readFileSync(file, 'utf8');
      idCache.set(file, new Set([...html.matchAll(/\s(?:id|name)="([^"]+)"/g)].map((m) => m[1])));
    }
    return idCache.get(file);
  }

  let refs = 0;
  for (const page of htmlFiles) {
    const html = fs.readFileSync(page, 'utf8');
    const hasBase = /<base\s+href=/.test(html);
    const body = html.replace(/<base\s[^>]*>/g, '');
    const urls = [];
    for (const m of body.matchAll(/\s(?:href|src|poster)="([^"]*)"/g)) urls.push(m[1]);
    for (const m of body.matchAll(/\ssrcset="([^"]*)"/g)) {
      for (const part of m[1].split(',')) urls.push(part.trim().split(/\s+/)[0]);
    }

    for (const url of urls) {
      if (!url || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) continue;
      refs++;
      if (oldDesign && OLD_DESIGN_FAULTS.has(url)) {
        warnings.add(`old design: link "${url}" does not resolve everywhere`);
        continue;
      }
      if (url.startsWith('/')) {
        errors.push(`${rel(page)}: root-relative link "${url}" breaks when the site is served from a sub-path`);
        continue;
      }
      const [pathPart, hash] = url.split('#');
      let target = page;
      if (pathPart) {
        const clean = decodeURIComponent(pathPart.split('?')[0]);
        target = path.resolve(hasBase ? ROOT : path.dirname(page), clean);
        if (!target.startsWith(ROOT)) {
          errors.push(`${rel(page)}: "${url}" points outside the site`);
          continue;
        }
        if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
      }
      if (!fs.existsSync(target)) {
        if (KNOWN_MISSING.some((re) => re.test(rel(target)))) warnings.add(`known missing: ${rel(target)}`);
        else errors.push(`${rel(page)}: missing "${url}"`);
        continue;
      }
      if (hash && target.endsWith('.html') && !ids(target).has(decodeURIComponent(hash))) {
        errors.push(`${rel(page)}: anchor "${url}" has no matching id`);
      }
    }
  }

  // Sitemap <-> pages
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  if ((sitemap.match(/<url>/g) || []).length !== (sitemap.match(/<\/url>/g) || []).length) {
    errors.push('sitemap.xml: unbalanced <url> tags');
  }
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const pages = htmlFiles.filter((f) => path.basename(f) === 'index.html')
    .map((f) => rel(path.dirname(f)))
    .map((d) => (d ? `/${d}/` : '/'));
  for (const loc of locs) if (!pages.includes(loc)) errors.push(`sitemap.xml: ${loc} has no page`);
  for (const p of pages) if (!locs.includes(p)) errors.push(`sitemap.xml: page ${p} is not listed`);

  for (const f of ['manifest.webmanifest', 'selection-data/menu.json']) {
    if (f.startsWith('selection-data/') && oldDesign) continue; // no shop on this branch
    try { JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); }
    catch (e) { errors.push(`${f}: ${e.message}`); }
  }

  console.log(`Checked ${htmlFiles.length} HTML files, ${refs} local references, ${locs.length} sitemap URLs.`);
  for (const w of warnings) console.log(`  warning: ${w}`);
  if (errors.length) {
    console.error(`\n${errors.length} problem(s):`);
    for (const e of errors) console.error(`  ✗ ${e}`);
    process.exit(1);
  }
  console.log('All links OK.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
