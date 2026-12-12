#!/usr/bin/env node
// Builds The Selection pages from selection-data/*.json. Run from the site root: node tools/build-selection.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { webpSize } from './webp-size.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'selection-data');
const MANIFEST = path.join(DATA, '.generated.json');
const LANGS = ['en', 'ro'];
const YEAR = new Date().getFullYear();

const errors = [];
const warnings = [];
const demoLinks = [];

const cfg = readJson('section.json');
const products = readJson('products.json');
validate();
if (errors.length) {
  console.error('\nThe Selection was NOT built. Please fix:\n' + errors.map((e) => '  ✗ ' + e).join('\n') + '\n');
  process.exit(1);
}
products.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.slug.localeCompare(b.slug));

const catById = Object.fromEntries(cfg.categories.map((c) => [c.id, c]));
const colById = Object.fromEntries(cfg.collections.map((c) => [c.id, c]));
const NAV = available(products);
const ASSET_V = hashFiles(['css/fonts.css', 'css/selection.css', 'js/selection.js']);
const CARD_SIZES = '(min-width: 900px) 33vw, 50vw';

/* ── helpers ─────────────────────────────────────────── */

function readJson(name) {
  const file = path.join(DATA, name);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(`\nCould not read selection-data/${name}: ${e.message}\n(Check for a missing comma or quote near the position above.)\n`);
    process.exit(1);
  }
}

function hashFiles(files) {
  const h = crypto.createHash('md5');
  files.forEach((f) => h.update(fs.readFileSync(path.join(ROOT, f))));
  return h.digest('hex').slice(0, 8);
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const t = (obj, lang) => (obj && typeof obj === 'object' ? obj[lang] ?? obj.en ?? '' : obj ?? '');
const fmt = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const ui = (lang) => cfg.ui[lang];
const abs = (p) => cfg.siteUrl.replace(/\/$/, '') + p;
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');

function base(lang) {
  return lang === 'en' ? `/${cfg.slug.en}/` : `/ro/${cfg.slug.ro}/`;
}
const productPath = (p, lang) => base(lang) + p.slug + '/';
const collectionPath = (c, lang) => base(lang) + cfg.collectionsSlug[lang] + '/' + c.slug[lang] + '/';
const categoryPath = (c, lang) => base(lang) + catSlug(c, lang) + '/';
const subPath = (c, s, lang) => categoryPath(c, lang) + catSlug(s, lang) + '/';

function slugify(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
// Category URLs come from the translated name unless section.json sets "slug": { "en", "ro" }.
function catSlug(c, lang) {
  return c.slug?.[lang] || slugify(c.name?.[lang] || '');
}
function otherLang(lang) {
  return lang === 'en' ? 'ro' : 'en';
}

function countText(n, lang) {
  const many = lang === 'ro' && n !== 0 && (n % 100 === 0 || n % 100 >= 20);
  const key = n === 1 ? 'countOne' : many ? 'countMany' : 'countOther';
  return fmt(ui(lang)[key], { n });
}

function priceText(p, lang) {
  return p.price?.type === 'from' ? fmt(ui(lang).priceFrom, { price: p.price.amount }) : ui(lang).priceOnRequest;
}

function utmUrl(p) {
  const u = new URL(p.url);
  u.searchParams.set('utm_source', cfg.utm.source);
  u.searchParams.set('utm_medium', cfg.utm.medium);
  u.searchParams.set('utm_campaign', p.slug);
  return u.toString();
}

/* Categories, subcategories and collections that have at least one piece in `list` (empty ones are not linked). */
function available(list) {
  const cats = new Set(list.map((p) => p.category));
  const subs = new Set(list.map((p) => `${p.category}/${p.subcategory}`));
  const cols = new Set(list.flatMap((p) => p.collections));
  return {
    categories: cfg.categories
      .filter((c) => cats.has(c.id))
      .map((c) => ({ ...c, subcategories: c.subcategories.filter((s) => subs.has(`${c.id}/${s.id}`)) })),
    collections: cfg.collections.filter((c) => cols.has(c.id)),
  };
}

const imgCache = new Map();
function imageInfo(src) {
  if (imgCache.has(src)) return imgCache.get(src);
  const file = path.join(ROOT, src);
  const size = src.endsWith('.webp') ? webpSize(file) : null;
  const stem = src.replace(/\.webp$/, '');
  const candidates = [];
  [480, 960].forEach((w) => {
    if (src.endsWith('.webp') && fs.existsSync(path.join(ROOT, `${stem}-${w}w.webp`))) candidates.push([`/${stem}-${w}w.webp`, w]);
  });
  if (size && !candidates.some(([, w]) => w >= size.w)) candidates.push([`/${src}`, size.w]);
  const info = {
    w: size?.w,
    h: size?.h,
    srcset: candidates.length > 1 ? candidates.map(([u, w]) => `${u} ${w}w`).join(', ') : '',
    small: candidates[0]?.[0] || `/${src}`,
  };
  imgCache.set(src, info);
  return info;
}

function media(photo, lang, { sizes = '100vw', eager = false, cls = '', decorative = false } = {}) {
  if (!photo || !photo.src) {
    if (decorative) return '';
    const label = (photo && t(photo.alt, lang)) || ui(lang).photo;
    return `<div class="sel-ph ${cls}" role="img" aria-label="${esc(label)}"><span>${esc(ui(lang).photo)}</span></div>`;
  }
  const info = imageInfo(photo.src);
  const classes = ['sel-img', cls, photo.temporary ? 'is-temp' : ''].filter(Boolean).join(' ');
  const attrs = [
    `class="${classes}"`,
    `src="/${esc(photo.src)}"`,
    info.srcset ? `srcset="${esc(info.srcset)}" sizes="${esc(sizes)}"` : '',
    info.w ? `width="${info.w}" height="${info.h}"` : '',
    `alt="${decorative ? '' : esc(t(photo.alt, lang))}"`,
    decorative ? 'aria-hidden="true"' : '',
    eager ? 'fetchpriority="high"' : 'loading="lazy"',
    'decoding="async"',
    photo.focus || photo.zoom
      ? `style="${[
        photo.focus ? `object-position:${esc(photo.focus)}` : '',
        photo.zoom ? `transform:scale(${Number(photo.zoom)});transform-origin:${esc(photo.focus || '50% 50%')}` : '',
      ].filter(Boolean).join(';')}"`
      : '',
  ].filter(Boolean);
  return `<img ${attrs.join(' ')}>`;
}

/* ── validation (friendly messages for hand-edited JSON) ── */

function validate() {
  const req = (cond, msg) => { if (!cond) errors.push(msg); };
  const both = (obj) => obj && typeof obj === 'object' && obj.en && obj.ro;
  const cats = new Map((cfg.categories || []).map((c) => [c.id, new Set(c.subcategories.map((s) => s.id))]));
  const cols = new Set((cfg.collections || []).map((c) => c.id));
  const seen = new Set();
  const FOCUS = /^\d{1,3}% \d{1,3}%$/;

  ['name', 'slug', 'collectionsSlug'].forEach((k) => req(both(cfg[k]), `section.json: "${k}" needs both "en" and "ro".`));
  LANGS.forEach((l) => req(/^[a-z0-9-]+$/.test(cfg.slug?.[l] || ''), `section.json: slug.${l} may only contain a-z, 0-9 and "-".`));

  const checkPhoto = (ph, where) => {
    if (!ph?.src) return;
    req(fs.existsSync(path.join(ROOT, ph.src)), `${where}: image file not found: ${ph.src}`);
    req(both(ph.alt), `${where}: image ${ph.src} needs alt text in "en" and "ro".`);
    if (ph.focus) req(FOCUS.test(ph.focus), `${where}: "focus" must look like "50% 60%".`);
    if (ph.zoom != null) req(Number(ph.zoom) >= 1 && Number(ph.zoom) <= 3, `${where}: "zoom" must be a number between 1 and 3.`);
  };
  const productSlugs = new Set(products.map((p) => p.slug));
  LANGS.forEach((l) => {
    const used = new Set([cfg.collectionsSlug?.[l]]);
    (cfg.categories || []).forEach((c) => {
      const s = catSlug(c, l);
      req(s && !used.has(s) && !productSlugs.has(s), `section.json category ${c.id}: its ${l} URL "${s}" is empty or already used. Add "slug": { "en": "...", "ro": "..." }.`);
      used.add(s);
      const subs = new Set();
      (c.subcategories || []).forEach((sub) => {
        const ss = catSlug(sub, l);
        req(ss && !subs.has(ss), `section.json subcategory ${c.id}/${sub.id}: its ${l} URL "${ss}" is empty or already used. Add "slug": { "en": "...", "ro": "..." }.`);
        subs.add(ss);
      });
    });
  });

  checkPhoto(cfg.heroImage, 'section.json heroImage');
  (cfg.categories || []).forEach((c) => checkPhoto(c.image, `section.json category ${c.id}`));
  (cfg.collections || []).forEach((c) => checkPhoto(c.image, `section.json collection ${c.id}`));

  products.forEach((p, i) => {
    const where = `products.json item #${i + 1}${p.slug ? ` (${p.slug})` : ''}`;
    req(/^[a-z0-9-]+$/.test(p.slug || ''), `${where}: "slug" is required and may only contain a-z, 0-9 and "-".`);
    req(!seen.has(p.slug), `${where}: slug "${p.slug}" is used twice.`);
    seen.add(p.slug);
    ['name', 'city', 'country', 'why', 'description', 'dimensions', 'materials'].forEach((k) =>
      req(both(p[k]), `${where}: "${k}" needs both "en" and "ro" text.`));
    req(p.brand, `${where}: "brand" is required.`);
    req(cats.has(p.category), `${where}: unknown category "${p.category}". Use one of: ${[...cats.keys()].join(', ')}.`);
    if (cats.has(p.category)) {
      req(cats.get(p.category).has(p.subcategory), `${where}: subcategory "${p.subcategory}" is not in "${p.category}". Use one of: ${[...cats.get(p.category)].join(', ')}.`);
    }
    req(Array.isArray(p.collections), `${where}: "collections" must be a list, e.g. ["month"] or [].`);
    (p.collections || []).forEach((c) => req(cols.has(c), `${where}: unknown collection "${c}". Use: ${[...cols].join(', ')}.`));
    req(p.price && (p.price.type === 'request' || (p.price.type === 'from' && p.price.amount)),
      `${where}: "price" must be { "type": "from", "amount": "€1,200" } or { "type": "request" }.`);
    let okUrl = false;
    try { okUrl = ['http:', 'https:'].includes(new URL(p.url).protocol); } catch { /* reported below */ }
    req(okUrl, `${where}: "url" must be a full link starting with https://`);
    req(p.showroom && p.showroom.name && both(p.showroom.address), `${where}: "showroom" needs a name and an address in "en" and "ro".`);
    req(Array.isArray(p.photos) && p.photos.length >= 1 && p.photos.length <= 4, `${where}: add between 1 and 4 photos (2 to 4 recommended).`);
    if (Array.isArray(p.photos) && p.photos.length < 2) warnings.push(`${where}: only one photo; 2 to 4 recommended.`);
    if (okUrl && /(^|\.)example\.com$/.test(new URL(p.url).hostname)) demoLinks.push(p.slug);
    (p.photos || []).forEach((ph) => checkPhoto(ph, where));
  });
}

/* ── shared layout ───────────────────────────────────── */

function head({ lang, title, description, paths, image, ogType = 'website', ld }) {
  const img = image?.src ? image : cfg.heroImage;
  const info = imageInfo(img.src);
  const other = otherLang(lang);
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0F0F0E">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="${cfg.noindex ? 'noindex, nofollow' : 'index, follow'}">
  <link rel="canonical" href="${abs(paths[lang])}">
  <link rel="alternate" hreflang="en" href="${abs(paths.en)}">
  <link rel="alternate" hreflang="ro" href="${abs(paths.ro)}">
  <link rel="alternate" hreflang="x-default" href="${abs(paths.en)}">
  <meta property="og:site_name" content="Georgiana Gogolan">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="${ogType}">
  <meta property="og:url" content="${abs(paths[lang])}">
  <meta property="og:image" content="${abs('/' + img.src)}">
  ${info.w ? `<meta property="og:image:width" content="${info.w}">\n  <meta property="og:image:height" content="${info.h}">` : ''}
  <meta property="og:image:alt" content="${esc(t(img.alt, lang))}">
  <meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'ro_RO'}">
  <meta property="og:locale:alternate" content="${other === 'en' ? 'en_US' : 'ro_RO'}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${abs('/' + img.src)}">
  <link rel="stylesheet" href="/css/fonts.css?v=${ASSET_V}">
  <link rel="stylesheet" href="/css/selection.css?v=${ASSET_V}">
  <link rel="icon" type="image/svg+xml" href="/assets/logo/favicon.svg">
  <link rel="icon" sizes="any" href="/favicon.ico">
  <link rel="apple-touch-icon" sizes="192x192" href="/assets/logo/favicon-192.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <script src="/js/selection.js?v=${ASSET_V}" defer></script>
  <script type="application/ld+json">${jsonLd(ld)}</script>
  ${cfg.analyticsHead || ''}
</head>`;
}

function header(lang, paths) {
  const u = ui(lang);
  const L = cfg.links[lang];
  const other = otherLang(lang);
  const langLinks = LANGS.map((l) =>
    l === lang
      ? `<a href="${paths[l]}" aria-current="page" lang="${l}">${l.toUpperCase()}</a>`
      : `<a href="${paths[l]}" hreflang="${l}" lang="${l}">${l.toUpperCase()}</a>`).join('<span aria-hidden="true">/</span>');

  return `
<a class="sel-skip" href="#main">${esc(u.skip)}</a>
<header class="sel-header" id="sel-header">
  <div class="sel-header__bar">
    <div class="sel-header__left">
      <button class="sel-burger" type="button" aria-expanded="false" aria-controls="sel-drawer" aria-label="${esc(u.menu)}"><span></span><span></span></button>
      <nav class="sel-nav" aria-label="${esc(u.primaryNav)}">
        <ul>
          <li><a href="${L.about}">${esc(u.about)}</a></li>
          <li><a href="${L.work}">${esc(u.work)}</a></li>
          <li><a href="${L.collab}">${esc(u.collab)}</a></li>
          <li><button class="sel-nav__trigger" type="button" aria-expanded="false" aria-controls="sel-mega">${esc(t(cfg.name, lang))}</button></li>
        </ul>
      </nav>
    </div>
    <a class="sel-wordmark" href="${L.home}"><img src="/assets/logo/logo-gg-monogram.webp" alt="Georgiana Gogolan" width="245" height="467"></a>
    <div class="sel-header__right">
      <a class="sel-dolcevita" href="${L.journal}"><img src="/assets/logo/logo-dolce-vita.webp" alt="Designing La Dolce Vita" width="718" height="310"></a>
      <div class="sel-lang" role="group" aria-label="${esc(u.language)}">${langLinks}</div>
      <a class="sel-contact" href="${L.contact}">${esc(u.contact)}</a>
    </div>
  </div>
  ${mega(lang)}
</header>
${drawer(lang, paths, other)}`;
}

function mega(lang) {
  const u = ui(lang);
  const cols = NAV.categories.map((c) => {
    const href = categoryPath(c, lang);
    return `
      <div class="sel-mega__col">
        <a class="sel-mega__media" href="${href}" tabindex="-1" aria-hidden="true">${media({ ...c.image }, lang, { sizes: '20vw', decorative: true })}</a>
        <a class="sel-mega__title" href="${href}">${esc(t(c.name, lang))}</a>
        <ul>${c.subcategories.map((s) => `<li><a href="${subPath(c, s, lang)}">${esc(t(s.name, lang))}</a></li>`).join('')}</ul>
      </div>`;
  }).join('');
  return `
  <div class="sel-mega" id="sel-mega" hidden>
    <div class="sel-mega__inner">${cols}
      <div class="sel-mega__col">
        <a class="sel-mega__media" href="${base(lang)}" tabindex="-1" aria-hidden="true">${media({ ...collectionsImage() }, lang, { sizes: '20vw', decorative: true })}</a>
        <p class="sel-mega__title">${esc(u.collections)}</p>
        <ul>${NAV.collections.map((c) => `<li><a href="${collectionPath(c, lang)}">${esc(t(c.name, lang))}</a></li>`).join('')}</ul>
      </div>
    </div>
  </div>`;
}

function collectionsImage() {
  return cfg.collectionsImage || cfg.collections[0]?.image;
}

function drawer(lang, paths) {
  const u = ui(lang);
  const L = cfg.links[lang];
  const cats = NAV.categories.map((c) => `
        <details class="sel-drawer__sub">
          <summary>${esc(t(c.name, lang))}</summary>
          <ul>
            <li><a href="${categoryPath(c, lang)}">${esc(u.viewCategory)}</a></li>
            ${c.subcategories.map((s) => `<li><a href="${subPath(c, s, lang)}">${esc(t(s.name, lang))}</a></li>`).join('')}
          </ul>
        </details>`).join('');
  return `
<div class="sel-drawer" id="sel-drawer" role="dialog" aria-modal="true" aria-label="${esc(u.menu)}" hidden>
  <div class="sel-drawer__top">
    <span class="sel-wordmark sel-wordmark--sm"><img src="/assets/logo/logo-gg-monogram.webp" alt="" width="245" height="467"></span>
    <button class="sel-drawer__close" type="button" aria-label="${esc(u.close)}"><span aria-hidden="true">×</span></button>
  </div>
  <nav class="sel-drawer__nav" aria-label="${esc(u.primaryNav)}">
    <a class="sel-drawer__link" href="${L.about}">${esc(u.about)}</a>
    <a class="sel-drawer__link" href="${L.work}">${esc(u.work)}</a>
    <a class="sel-drawer__link" href="${L.collab}">${esc(u.collab)}</a>
    <details class="sel-drawer__group" open>
      <summary>${esc(t(cfg.name, lang))}</summary>
      <div class="sel-drawer__panel">
        <a class="sel-drawer__all" href="${base(lang)}">${esc(u.allPieces)}</a>
        ${cats}
        <p class="sel-label sel-drawer__label">${esc(u.collections)}</p>
        <ul class="sel-drawer__cols">${NAV.collections.map((c) => `<li><a href="${collectionPath(c, lang)}">${esc(t(c.name, lang))}</a></li>`).join('')}</ul>
      </div>
    </details>
    <a class="sel-drawer__link" href="${L.contact}">${esc(u.contact)}</a>
    <a class="sel-drawer__link sel-drawer__dolcevita" href="${L.journal}"><img src="/assets/logo/logo-dolce-vita.webp" alt="${esc(u.journalFull)}" width="718" height="310" loading="lazy"></a>
  </nav>
  <div class="sel-drawer__foot">
    <div class="sel-lang" role="group" aria-label="${esc(u.language)}">${LANGS.map((l) => l === lang
      ? `<a href="${paths[l]}" aria-current="page" lang="${l}">${l.toUpperCase()}</a>`
      : `<a href="${paths[l]}" hreflang="${l}" lang="${l}">${l.toUpperCase()}</a>`).join('<span aria-hidden="true">/</span>')}</div>
    <ul class="sel-drawer__social">${cfg.social.map((s) => `<li><a href="${s.url}" target="_blank" rel="me noopener">${esc(s.name)}</a></li>`).join('')}</ul>
  </div>
</div>`;
}

function footer(lang, paths) {
  const u = ui(lang);
  const L = cfg.links[lang];
  return `
<footer class="sel-footer">
  <p class="sel-footer__note"><span class="sel-dot" aria-hidden="true"></span>${esc(u.partnershipNote)}</p>
  <div class="sel-footer__cols">
    <div>
      <p class="sel-label">${esc(t(cfg.name, lang))}</p>
      <ul>
        <li><a href="${base(lang)}">${esc(u.allPieces)}</a></li>
        ${NAV.categories.map((c) => `<li><a href="${categoryPath(c, lang)}">${esc(t(c.name, lang))}</a></li>`).join('')}
      </ul>
    </div>
    <div>
      <p class="sel-label">${esc(u.collections)}</p>
      <ul>${NAV.collections.map((c) => `<li><a href="${collectionPath(c, lang)}">${esc(t(c.name, lang))}</a></li>`).join('')}</ul>
    </div>
    <div>
      <p class="sel-label">Georgiana</p>
      <ul>
        <li><a href="${L.about}">${esc(u.about)}</a></li>
        <li><a href="${L.work}">${esc(u.work)}</a></li>
        <li><a href="${L.collab}">${esc(u.collab)}</a></li>
        <li><a href="${L.journal}">${esc(u.journalFull)}</a></li>
        <li><a href="${L.contact}">${esc(u.contact)}</a></li>
      </ul>
    </div>
    <div>
      <p class="sel-label">${esc(u.follow)}</p>
      <ul>${cfg.social.map((s) => `<li><a href="${s.url}" target="_blank" rel="me noopener">${esc(s.name)}</a></li>`).join('')}</ul>
    </div>
  </div>
  <div class="sel-footer__base">
    <span>&copy; ${YEAR} Georgiana Gogolan. ${esc(u.rights)}</span>
    <a href="${L.privacy}">${esc(u.privacy)}</a>
    <span class="sel-lang">${LANGS.map((l) => l === lang
      ? `<a href="${paths[l]}" aria-current="page" lang="${l}">${l.toUpperCase()}</a>`
      : `<a href="${paths[l]}" hreflang="${l}" lang="${l}">${l.toUpperCase()}</a>`).join('<span aria-hidden="true">/</span>')}</span>
  </div>
</footer>`;
}

function page(opts, main) {
  return `${head(opts)}
<body class="${opts.bodyClass || 'sel'}">
${header(opts.lang, opts.paths)}
<main id="main" tabindex="-1">
${main}
</main>
${footer(opts.lang, opts.paths)}
</body>
</html>
`;
}

/* ── components ──────────────────────────────────────── */

function card(p, lang, { eager = false } = {}) {
  const [a, b] = p.photos;
  return `
      <li class="sel-card" data-cat="${esc(p.category)}" data-sub="${esc(p.subcategory)}" data-col="${esc(p.collections.join(' '))}">
        <a class="sel-card__link" href="${productPath(p, lang)}">
          <div class="sel-card__media">
            ${media(a, lang, { sizes: CARD_SIZES, eager })}
            ${b ? media(b, lang, { sizes: CARD_SIZES, cls: 'sel-card__alt', decorative: true }) : ''}
          </div>
          <h3 class="sel-card__name">${esc(t(p.name, lang))}</h3>
          <p class="sel-card__meta">${esc(p.brand)} · ${esc(t(p.city, lang))}</p>
          <p class="sel-card__price">${esc(priceText(p, lang))}</p>
        </a>
      </li>`;
}

function filterSheet(lang, { showCategories, showCollections, list }) {
  const u = ui(lang);
  const av = available(list);
  showCategories = showCategories && av.categories.length > 0;
  showCollections = showCollections && av.collections.length > 0;
  if (!showCategories && !showCollections) return '';
  const opt = (group, value, label, parent) =>
    `<button class="sel-opt" type="button" data-group="${group}" data-value="${esc(value)}"${parent ? ` data-parent="${esc(parent)}" hidden` : ''} aria-pressed="${value === '' ? 'true' : 'false'}">${esc(label)}</button>`;
  return `
  <div class="sel-scrim" hidden></div>
  <div class="sel-filters" id="sel-filters" role="dialog" aria-modal="true" aria-labelledby="sel-filters-title" hidden>
    <div class="sel-filters__head">
      <h2 class="sel-label" id="sel-filters-title">${esc(u.filters)}</h2>
      <button class="sel-filters__close" type="button" aria-label="${esc(u.close)}"><span aria-hidden="true">×</span></button>
    </div>
    <div class="sel-filters__body">${showCategories ? `
      <fieldset class="sel-fgroup" data-group="cat">
        <legend class="sel-label">${esc(u.category)}</legend>
        <div class="sel-opts">
          ${opt('cat', '', u.all)}
          ${av.categories.map((c) => opt('cat', c.id, t(c.name, lang))).join('\n          ')}
        </div>
      </fieldset>
      <fieldset class="sel-fgroup" data-group="sub" hidden>
        <legend class="sel-label">${esc(u.type)}</legend>
        <div class="sel-opts">
          ${opt('sub', '', u.all)}
          ${av.categories.flatMap((c) => c.subcategories.map((s) => opt('sub', s.id, t(s.name, lang), c.id))).join('\n          ')}
        </div>
      </fieldset>` : ''}
      ${showCollections ? `
      <fieldset class="sel-fgroup" data-group="col">
        <legend class="sel-label">${esc(u.collection)}</legend>
        <div class="sel-opts">
          ${opt('col', '', u.all)}
          ${av.collections.map((c) => opt('col', c.id, t(c.name, lang))).join('\n          ')}
        </div>
      </fieldset>` : ''}
    </div>
    <div class="sel-filters__foot">
      <button class="sel-btn sel-btn--ghost sel-filters__clear" type="button">${esc(u.clearAll)}</button>
      <button class="sel-btn sel-btn--lime sel-filters__show" type="button"></button>
    </div>
  </div>`;
}

function shop(lang, list, { showCategories = true, showCollections = true, heading }) {
  const u = ui(lang);
  const colBtn = (scope, n, pressed) =>
    `<button class="sel-colbtn" type="button" data-scope="${scope}" data-cols="${n}" aria-pressed="${pressed}">${n}</button>`;
  const sheet = filterSheet(lang, { showCategories, showCollections, list });
  return `
<section class="sel-shop" id="sel-shop" aria-labelledby="sel-shop-title">
  <h2 class="sel-sr" id="sel-shop-title">${esc(heading)}</h2>
  <div class="sel-toolbar">${sheet ? `
    <button class="sel-toolbar__filter" type="button" aria-expanded="false" aria-controls="sel-filters">
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M2 5h10M15 5h3M2 15h3M8 15h10" /><circle cx="13.5" cy="5" r="1.6" /><circle cx="6.5" cy="15" r="1.6" /></svg>
      <span>${esc(u.filter)}</span><span class="sel-badge" hidden></span>
    </button>` : ''}
    <div class="sel-chips" aria-label="${esc(u.activeFilters)}" role="group"></div>
    <p class="sel-count" data-sel-count aria-live="polite">${esc(countText(list.length, lang))}</p>
    <div class="sel-colswitch" role="group" aria-label="${esc(u.piecesPerRow)}">
      <span class="sel-label" aria-hidden="true">${esc(u.view)}</span>
      <span class="sel-colswitch__m">${colBtn('m', 1, false)}${colBtn('m', 2, true)}</span>
      <span class="sel-colswitch__d">${colBtn('d', 2, false)}${colBtn('d', 3, true)}${colBtn('d', 4, false)}</span>
    </div>
  </div>
  ${sheet}
  <ul class="sel-grid" style="--cols-m:2;--cols-d:3">${list.map((p, i) => card(p, lang, { eager: i < 2 })).join('')}
  </ul>
  <p class="sel-empty" hidden>${esc(u.noResults)}</p>
  <script type="application/json" id="sel-i18n">${jsonLd({
    countOne: u.countOne, countOther: u.countOther, countMany: u.countMany,
    showTemplate: u.showTemplate, removeFilter: u.removeFilter,
  })}</script>
</section>`;
}

function crumbs(lang, items) {
  const u = ui(lang);
  return `
<nav class="sel-crumbs" aria-label="${esc(u.breadcrumb)}">
  <ol>${items.map(([label, href], i) => `<li>${href && i < items.length - 1 ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`}</li>`).join('')}</ol>
</nav>`;
}

/* ── pages ───────────────────────────────────────────── */

function landingPage(lang) {
  const u = ui(lang);
  const name = t(cfg.name, lang);
  const paths = { en: base('en'), ro: base('ro') };
  const tiles = NAV.collections.map((c) => `
    <li>
      <a class="sel-tile" href="${collectionPath(c, lang)}">
        <div class="sel-tile__media">${media(c.image, lang, { sizes: '(min-width: 900px) 33vw, 100vw' })}</div>
        <h2 class="sel-tile__title">${esc(t(c.name, lang))}</h2>
        <p class="sel-tile__line">${esc(t(c.line, lang))}</p>
      </a>
    </li>`).join('');

  const main = `
<section class="sel-hero">
  <div class="sel-hero__media">${media(cfg.heroImage, lang, { eager: true })}</div>
  <div class="sel-hero__text">
    <p class="sel-label">${esc(u.selectedBy)}</p>
    <h1 class="sel-display">${esc(name)}<span class="sel-lime-dot" aria-hidden="true">.</span></h1>
  </div>
</section>
<div class="sel-intro"><p>${esc(t(cfg.intro, lang))}</p></div>
<ul class="sel-tiles" aria-label="${esc(u.collections)}">${tiles}
</ul>
${shop(lang, products, { heading: u.allPieces })}`;

  return page({
    lang, paths, bodyClass: 'sel sel--hero',
    title: `${name} · Georgiana Gogolan`,
    description: t(cfg.meta.description, lang),
    image: cfg.heroImage,
    ld: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name, url: abs(paths[lang]), inLanguage: lang,
      description: t(cfg.meta.description, lang),
      isPartOf: { '@type': 'WebSite', url: abs('/') },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: products.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(productPath(p, lang)), name: t(p.name, lang) })),
      },
    },
  }, main);
}

function collectionPage(c, lang) {
  const u = ui(lang);
  const name = t(c.name, lang);
  const section = t(cfg.name, lang);
  const list = products.filter((p) => p.collections.includes(c.id));
  const paths = { en: collectionPath(c, 'en'), ro: collectionPath(c, 'ro') };
  const others = NAV.collections.filter((o) => o.id !== c.id);

  const main = `
${crumbs(lang, [[section, base(lang)], [u.collections, null], [name, null]])}
<section class="sel-hero sel-hero--short">
  <div class="sel-hero__media">${media(c.image, lang, { eager: true })}</div>
  <div class="sel-hero__text">
    <p class="sel-label">${esc(section)}</p>
    <h1 class="sel-display">${esc(name)}<span class="sel-lime-dot" aria-hidden="true">.</span></h1>
  </div>
</section>
<div class="sel-intro"><p>${esc(t(c.line, lang))}</p></div>
${shop(lang, list, { showCollections: false, heading: name })}
<nav class="sel-morecols" aria-label="${esc(u.collections)}">
  ${others.map((o) => `<a href="${collectionPath(o, lang)}">${esc(t(o.name, lang))} <span aria-hidden="true">→</span></a>`).join('\n  ')}
  <a href="${base(lang)}">${esc(u.viewAll)} <span aria-hidden="true">→</span></a>
</nav>`;

  return page({
    lang, paths,
    title: `${name} · ${section} · Georgiana Gogolan`,
    description: `${t(c.line, lang)} ${t(cfg.meta.description, lang)}`.slice(0, 300),
    image: c.image,
    ld: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${name} · ${section}`, url: abs(paths[lang]), inLanguage: lang,
      description: t(c.line, lang),
      isPartOf: { '@type': 'CollectionPage', url: abs(base(lang)) },
    },
  }, main);
}

/* KW-style listing: compact title + type pills, products straight away (no hero, no collection tiles). */
function categoryPage(c, lang, sub) {
  const u = ui(lang);
  const section = t(cfg.name, lang);
  const catName = t(c.name, lang);
  const name = sub ? t(sub.name, lang) : catName;
  const list = products.filter((p) => p.category === c.id && (!sub || p.subcategory === sub.id));
  const pathFor = (l) => (sub ? subPath(c, sub, l) : categoryPath(c, l));
  const paths = { en: pathFor('en'), ro: pathFor('ro') };
  const trail = [[section, base(lang)], [catName, categoryPath(c, lang)]];
  if (sub) trail.push([name, null]);
  const current = (on) => (on ? ' aria-current="page"' : '');
  const subnav = c.subcategories.length > 1 ? `
  <nav class="sel-subnav" aria-label="${esc(u.type)}">
    <ul>
      <li><a href="${categoryPath(c, lang)}"${current(!sub)}>${esc(u.all)}</a></li>
      ${c.subcategories.map((s) => `<li><a href="${subPath(c, s, lang)}"${current(sub && s.id === sub.id)}>${esc(t(s.name, lang))}</a></li>`).join('\n      ')}
    </ul>
  </nav>` : '';

  const main = `
${crumbs(lang, trail)}
<header class="sel-head">
  <h1 class="sel-display sel-head__title">${esc(name)}<span class="sel-lime-dot" aria-hidden="true">.</span></h1>${subnav}
</header>
${shop(lang, list, { showCategories: false, heading: name })}`;

  return page({
    lang, paths,
    title: `${name} · ${section} · Georgiana Gogolan`,
    description: `${name}. ${t(cfg.meta.description, lang)}`,
    image: c.image,
    ld: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${name} · ${section}`, url: abs(paths[lang]), inLanguage: lang,
      isPartOf: { '@type': 'CollectionPage', url: abs(base(lang)) },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(productPath(p, lang)), name: t(p.name, lang) })),
      },
    },
  }, main);
}

function related(p) {
  const score = (o) => o.collections.filter((c) => p.collections.includes(c)).length * 2 + (o.category === p.category ? 1 : 0) + (o.subcategory === p.subcategory ? 1 : 0);
  return products
    .filter((o) => o.slug !== p.slug)
    .map((o) => [o, score(o)])
    .sort((a, b) => b[1] - a[1] || (a[0].order ?? 999) - (b[0].order ?? 999))
    .slice(0, 4)
    .map(([o]) => o);
}

function productPage(p, lang) {
  const u = ui(lang);
  const name = t(p.name, lang);
  const section = t(cfg.name, lang);
  const cat = catById[p.category];
  const sub = cat.subcategories.find((s) => s.id === p.subcategory);
  const paths = { en: productPath(p, 'en'), ro: productPath(p, 'ro') };
  const viewAt = fmt(u.viewAt, { brand: p.brand });
  const place = `${t(p.city, lang)}, ${t(p.country, lang)}`;
  const firstPhoto = p.photos.find((ph) => ph.src);

  const gallery = p.photos.map((ph, i) => `
        <li>${media(ph, lang, { sizes: '(min-width: 1000px) 58vw, 100vw', eager: i === 0 })}</li>`).join('');

  const main = `
${crumbs(lang, [[section, base(lang)], [t(cat.name, lang), categoryPath(cat, lang)], [t(sub.name, lang), subPath(cat, sub, lang)], [name, null]])}
<article class="sel-product">
  <div class="sel-product__gallery">
    <ul class="sel-gallery" aria-label="${esc(u.photos)}" tabindex="0">${gallery}
    </ul>
    ${p.photos.length > 1 ? `<p class="sel-gallery__count" aria-hidden="true">1 / ${p.photos.length}</p>` : ''}
  </div>
  <div class="sel-product__info">
    <div class="sel-product__sticky">
      <p class="sel-label sel-product__eyebrow">${esc(t(cat.name, lang))} · ${esc(t(sub.name, lang))}</p>
      <h1 class="sel-product__name">${esc(name)}</h1>
      <p class="sel-product__maker">${esc(p.brand)} <span aria-hidden="true">—</span> ${esc(place)}</p>
      <p class="sel-product__price">${esc(priceText(p, lang))}</p>

      <figure class="sel-why">
        <figcaption class="sel-label">${esc(u.whyChose)}</figcaption>
        <blockquote><p>${esc(t(p.why, lang))}</p></blockquote>
        <p class="sel-why__sig">— ${esc(u.signature)}</p>
      </figure>

      <a class="sel-btn sel-btn--lime sel-btn--block" href="${esc(utmUrl(p))}" target="_blank" rel="noopener"
         data-track="view-at" data-product="${esc(t(p.name, 'en'))}" data-brand="${esc(p.brand)}" data-slug="${esc(p.slug)}">
        ${esc(viewAt)} <span aria-hidden="true">↗</span><span class="sel-sr"> ${esc(u.opensNewTab)}</span>
      </a>

      ${p.collections.length ? `<ul class="sel-product__cols">${p.collections.map((id) => `<li><a href="${collectionPath(colById[id], lang)}">${esc(t(colById[id].name, lang))}</a></li>`).join('')}</ul>` : ''}

      <div class="sel-acc">
        <details open>
          <summary>${esc(u.description)}</summary>
          <div class="sel-acc__body"><p>${esc(t(p.description, lang))}</p></div>
        </details>
        <details>
          <summary>${esc(u.dimsMaterials)}</summary>
          <div class="sel-acc__body">
            <dl>
              <dt>${esc(u.dimensions)}</dt><dd>${esc(t(p.dimensions, lang))}</dd>
              <dt>${esc(u.materials)}</dt><dd>${esc(t(p.materials, lang))}</dd>
            </dl>
          </div>
        </details>
        <details>
          <summary>${esc(u.whereToSee)}</summary>
          <div class="sel-acc__body">
            <address>
              <strong>${esc(p.showroom.name)}</strong><br>
              ${esc(t(p.showroom.address, lang))}
            </address>
            ${p.showroom.hours ? `<p class="sel-acc__hours"><span class="sel-label">${esc(u.hours)}</span> ${esc(t(p.showroom.hours, lang))}</p>` : ''}
          </div>
        </details>
      </div>
    </div>
  </div>
</article>
<section class="sel-related" aria-labelledby="sel-related-title">
  <h2 class="sel-label sel-related__title" id="sel-related-title">${esc(u.sameSelection)}</h2>
  <ul class="sel-grid" style="--cols-m:2;--cols-d:4">${related(p).map((o) => card(o, lang)).join('')}
  </ul>
</section>`;

  return page({
    lang, paths,
    title: `${name}, ${p.brand} · ${section} · Georgiana Gogolan`,
    description: t(p.why, lang),
    image: firstPhoto,
    ogType: 'product',
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Product',
          name, url: abs(paths[lang]),
          description: t(p.description, lang),
          brand: { '@type': 'Brand', name: p.brand },
          category: `${t(cat.name, lang)} > ${t(sub.name, lang)}`,
          image: p.photos.filter((ph) => ph.src).map((ph) => abs('/' + ph.src)),
          material: t(p.materials, lang),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: section, item: abs(base(lang)) },
            { '@type': 'ListItem', position: 2, name: t(cat.name, lang), item: abs(categoryPath(cat, lang)) },
            { '@type': 'ListItem', position: 3, name },
          ],
        },
      ],
    },
  }, main);
}

/* ── write ───────────────────────────────────────────── */

const outputs = new Map();
LANGS.forEach((lang) => {
  outputs.set(base(lang), landingPage(lang));
  cfg.collections.forEach((c) => outputs.set(collectionPath(c, lang), collectionPage(c, lang)));
  NAV.categories.forEach((c) => {
    outputs.set(categoryPath(c, lang), categoryPage(c, lang));
    c.subcategories.forEach((s) => outputs.set(subPath(c, s, lang), categoryPage(c, lang, s)));
  });
  products.forEach((p) => outputs.set(productPath(p, lang), productPage(p, lang)));
});

const previous = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : [];
const toFile = (urlPath) => path.join(ROOT, urlPath, 'index.html');

// Never overwrite a page this script did not create (e.g. if a slug is renamed to an existing URL).
for (const urlPath of outputs.keys()) {
  if (!previous.includes(urlPath) && fs.existsSync(toFile(urlPath))) {
    console.error(`\nStopped: ${urlPath} already exists and was not created by this script. Choose another slug.\n`);
    process.exit(1);
  }
}

// Remove pages from the previous build that no longer exist (renamed/deleted products or slugs).
previous.filter((p) => !outputs.has(p)).forEach((urlPath) => {
  const file = toFile(urlPath);
  if (fs.existsSync(file)) fs.unlinkSync(file);
  let dir = path.dirname(file);
  while (dir.startsWith(ROOT) && dir !== ROOT && fs.existsSync(dir) && fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
    dir = path.dirname(dir);
  }
});

// Root-relative links -> page-relative, so the site works under any base path (e.g. user.github.io/repo/).
function relUrl(from, url) {
  const [, p, rest] = url.match(/^([^?#]*)(.*)$/);
  let r = path.posix.relative(from, p);
  if (r && p.endsWith('/')) r += '/';
  return (r || './') + rest;
}
function relativize(html, from) {
  const fix = (url) => (url.startsWith('/') && !url.startsWith('//') ? relUrl(from, url) : url);
  return html
    .replace(/\b(href|src)="([^"]*)"/g, (_, attr, url) => `${attr}="${fix(url)}"`)
    .replace(/\bsrcset="([^"]*)"/g, (_, set) => `srcset="${set.split(',').map((part) => {
      const [url, ...descriptor] = part.trim().split(/\s+/);
      return [fix(url), ...descriptor].join(' ');
    }).join(', ')}"`);
}

for (const [urlPath, html] of outputs) {
  fs.mkdirSync(path.dirname(toFile(urlPath)), { recursive: true });
  fs.writeFileSync(toFile(urlPath), relativize(html, urlPath));
}
fs.writeFileSync(MANIFEST, JSON.stringify([...outputs.keys()], null, 2) + '\n');

// Mega-menu data for the rest of the site (read by js/shared.js).
function menuData(lang) {
  const pic = (img) => {
    if (!img?.src) return null;
    const info = imageInfo(img.src);
    return { src: info.small, srcset: info.srcset, alt: t(img.alt, lang), focus: img.focus || '' };
  };
  return {
    name: t(cfg.name, lang),
    url: base(lang),
    columns: [
      ...NAV.categories.map((c) => ({
        title: t(c.name, lang), url: categoryPath(c, lang), image: pic(c.image),
        links: c.subcategories.map((s) => ({ label: t(s.name, lang), url: subPath(c, s, lang) })),
      })),
      {
        title: ui(lang).collections, url: base(lang), image: pic(collectionsImage()),
        links: NAV.collections.map((c) => ({ label: t(c.name, lang), url: collectionPath(c, lang) })),
      },
    ],
  };
}
fs.writeFileSync(path.join(DATA, 'menu.json'), JSON.stringify({ en: menuData('en'), ro: menuData('ro') }, null, 2) + '\n');

/* ── sitemap.xml + llms.txt: rewrite only the block between the selection markers ── */

const MARK_START = '<!-- selection:start (generated by tools/build-selection.mjs) -->';
const MARK_END = '<!-- selection:end -->';

function replaceBlock(file, body) {
  const full = path.join(ROOT, file);
  const src = fs.readFileSync(full, 'utf8');
  const a = src.indexOf(MARK_START);
  const b = src.indexOf(MARK_END);
  if (a === -1 || b === -1 || b < a) {
    warnings.push(`${file}: selection markers not found, so it was not updated.`);
    return;
  }
  const lineStart = src.lastIndexOf('\n', b) + 1;
  fs.writeFileSync(full, src.slice(0, a + MARK_START.length) + '\n' + body + src.slice(lineStart));
}

const today = new Date().toISOString().slice(0, 10);
const pairs = [
  [base('en'), base('ro'), '0.8'],
  ...cfg.collections.map((c) => [collectionPath(c, 'en'), collectionPath(c, 'ro'), '0.6']),
  ...NAV.categories.flatMap((c) => [
    [categoryPath(c, 'en'), categoryPath(c, 'ro'), '0.7'],
    ...c.subcategories.map((s) => [subPath(c, s, 'en'), subPath(c, s, 'ro'), '0.5']),
  ]),
  ...products.map((p) => [productPath(p, 'en'), productPath(p, 'ro'), '0.6']),
];
replaceBlock('sitemap.xml', cfg.noindex ? '' : pairs.flatMap(([en, ro, prio]) => [en, ro].map((loc) => `  <url>
    <loc>${abs(loc)}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${abs(en)}"/>
    <xhtml:link rel="alternate" hreflang="ro" href="${abs(ro)}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(en)}"/>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${prio}</priority>
  </url>
`)).join(''));

replaceBlock('llms.txt', cfg.noindex ? '' : [
  `## ${t(cfg.name, 'en')}`,
  '',
  `${t(cfg.meta.description, 'en')} Nothing is sold on the site; every piece links to the brand or maker.`,
  '',
  `- [${t(cfg.name, 'en')}](${abs(base('en'))}): all pieces, filterable by category and collection.`,
  ...cfg.collections.map((c) => `- [${t(c.name, 'en')}](${abs(collectionPath(c, 'en'))}): ${t(c.line, 'en')}`),
  ...NAV.categories.map((c) => `- [${t(c.name, 'en')}](${abs(categoryPath(c, 'en'))}): ${c.subcategories.map((s) => t(s.name, 'en')).join(', ')}.`),
  ...products.map((p) => `- [${t(p.name, 'en')}, ${p.brand}](${abs(productPath(p, 'en'))}): ${t(p.why, 'en')}`),
  '',
].join('\n'));

warnings.forEach((w) => console.warn('  ! ' + w));
if (demoLinks.length) {
  console.warn(`  ! Demo data: ${demoLinks.length} of ${products.length} pieces still link to example.com. Replace before going live.`);
}
console.log(`The Selection built: ${outputs.size} pages (per language: 1 landing, ${cfg.collections.length} collections, ${NAV.categories.length} categories + ${NAV.categories.reduce((n, c) => n + c.subcategories.length, 0)} types, ${products.length} products).`);
console.log(`  EN: ${base('en')}   RO: ${base('ro')}`);
