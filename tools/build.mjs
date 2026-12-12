#!/usr/bin/env node
// Builds the deployable site into _site/ — the same steps GitHub Actions runs.
//   node tools/build.mjs                      (site served from the domain root)
//   BASE_PATH=/website node tools/build.mjs   (site served from a sub-path, e.g. GitHub Pages project sites)
// Preview: python3 -m http.server 8080 -d _site
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { webpSize } from './webp-size.mjs';
import { fillLayout } from './layout.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_site');
const BASE = ('/' + (process.env.BASE_PATH || '').replace(/^\/+|\/+$/g, '') + '/').replace('//', '/');

// Internal files never reach _site/, and only _site/ is ever published (tools/site_audit.py checks this again).
// Hidden files stay out too, except .well-known. .htaccess is handled separately by tools/release.py.
const SKIP_TOP = new Set(['_site', 'tools', 'docs', 'node_modules']);
const isInternal = (name) => SKIP_TOP.has(name) || /\.md$/i.test(name) || (name.startsWith('.') && name !== '.well-known');
const SKIP_FILES = new Set([
  'selection-data/section.json',
  'selection-data/products.json',
  'selection-data/.generated.json',
]);

/* 1. The Selection pages, menu.json, sitemap and llms.txt blocks (branches without the shop skip this) */
const hasShop = fs.existsSync(path.join(ROOT, 'selection-data/section.json'));
if (hasShop) {
  execFileSync(process.execPath, [path.join(ROOT, 'tools/build-selection.mjs')], { stdio: 'inherit' });
}

/* 2. Copy the site (sources and build tooling stay out) */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
for (const name of fs.readdirSync(ROOT)) {
  if (isInternal(name)) continue;
  fs.cpSync(path.join(ROOT, name), path.join(OUT, name), {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(ROOT, src).split(path.sep).join('/');
      return path.basename(src) !== '.DS_Store' && !SKIP_FILES.has(rel);
    },
  });
}

/* 3. Post-process HTML: shared header and footer (tools/layout.mjs), cache-busting hashes, responsive images, 404 base path */
const hashCache = new Map();
function fileHash(file) {
  if (!hashCache.has(file)) {
    hashCache.set(file, crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex').slice(0, 8));
  }
  return hashCache.get(file);
}

const isLocal = (url) => url && !/^([a-z]+:|\/\/|#)/i.test(url);
function resolveLocal(pageDir, url) {
  const clean = decodeURI(url.split(/[?#]/)[0]);
  return clean.startsWith('/') ? path.join(OUT, clean) : path.resolve(pageDir, clean);
}

// Image width on screen, guessed from the wrapper the <img> sits in.
function sizesFor(context) {
  const classes = [...context.matchAll(/class="([^"]*)"/g)];
  const cls = classes.length ? classes[classes.length - 1][1] : '';
  if (/series-hero-img|hero-bg|mdw-post-banner/.test(cls)) return '100vw';
  if (/jcard-img/.test(cls)) return '(max-width: 600px) 100vw, (max-width: 1100px) 50vw, 33vw';
  if (/reel-card-img/.test(cls)) return '(max-width: 900px) 220px, 400px';
  if (/yt-card-img/.test(cls)) return '(max-width: 900px) 100vw, 640px';
  return '(max-width: 800px) 100vw, 760px';
}

let hashed = 0;
let responsive = 0;
const layoutErrors = [];
function processHtml(file) {
  const dir = path.dirname(file);
  let html = fs.readFileSync(file, 'utf8');

  const name = path.relative(OUT, file).split(path.sep).join('/');
  if (name !== '404.html') {
    const page = fillLayout(html, '/' + name.replace(/index\.html$/, ''), hasShop);
    html = page.html;
    page.problems.forEach((p) => layoutErrors.push(`${name} ${p}`));
  }

  html = html.replace(/\b(href|src)="([^"]+?\.(?:css|js))(?:\?v=[^"]*)?"/g, (match, attr, url) => {
    if (!isLocal(url)) return match;
    const target = resolveLocal(dir, url);
    if (!fs.existsSync(target)) return match;
    hashed++;
    return `${attr}="${url}?v=${fileHash(target)}"`;
  });

  html = html.replace(/<img\b[^>]*>/g, (tag, offset) => {
    if (/\ssrcset=/.test(tag)) return tag;
    const src = (tag.match(/\ssrc="([^"]+)"/) || [])[1];
    if (!isLocal(src) || !/\.webp$/.test(src)) return tag;
    const file = resolveLocal(dir, src);
    if (!fs.existsSync(file)) return tag;
    const size = webpSize(file);
    if (!size) return tag;
    const variants = [480, 960]
      .map((w) => [src.replace(/\.webp$/, `-${w}w.webp`), w])
      .filter(([url]) => fs.existsSync(resolveLocal(dir, url)));
    if (!variants.length) return tag;
    const srcset = [...variants, [src, size.w]].map(([url, w]) => `${url} ${w}w`).join(', ');
    const sizes = sizesFor(html.slice(Math.max(0, offset - 300), offset));
    responsive++;
    return tag.replace(/<img\b/, `<img srcset="${srcset}" sizes="${sizes}"`);
  });

  if (path.relative(OUT, file) === '404.html') {
    html = html.replace('<base href="/">', `<base href="${BASE}">`);
  }

  fs.writeFileSync(file, html);
}

function* htmlFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(full);
    else if (entry.name.endsWith('.html')) yield full;
  }
}

let pages = 0;
for (const file of htmlFiles(OUT)) {
  processHtml(file);
  pages++;
}

if (layoutErrors.length) {
  console.error('\nThe site was NOT built correctly. Please fix:\n' + layoutErrors.map((e) => '  ✗ ' + e).join('\n') + '\n');
  process.exit(1);
}

console.log(`Site built in _site/: ${pages} pages, ${hashed} asset links versioned, ${responsive} images made responsive (base path ${BASE}).`);
console.log('Preview: python3 -m http.server 8080 -d _site');
