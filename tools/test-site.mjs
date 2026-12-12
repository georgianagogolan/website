#!/usr/bin/env node
// Browser tests on the built site (run after tools/build.mjs). Serves _site/ under BASE_PATH,
// drives headless Chrome over the DevTools protocol, and exits 1 if anything fails.
//   node tools/test-site.mjs
//   BASE_PATH=/website node tools/test-site.mjs      (CHROME_PATH=... to pick a browser)
// Form posts to Formspree are intercepted and answered locally; nothing is sent.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KNOWN_MISSING } from './test-links.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '_site');
const BASE = ('/' + (process.env.BASE_PATH || '').replace(/^\/+|\/+$/g, '') + '/').replace('//', '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms, what) => Promise.race([p, sleep(ms).then(() => { throw new Error('timeout: ' + what); })]);
const isKnownMissing = (url) => KNOWN_MISSING.some((re) => re.test(url));

if (!fs.existsSync(ROOT)) {
  console.error('No _site/ folder. Run: node tools/build.mjs');
  process.exit(1);
}

/* ── Static server (mirrors GitHub Pages: dir -> index.html, trailing-slash redirect, 404.html) ── */
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.mp4': 'video/mp4',
};
const server = http.createServer((req, res) => {
  const notFound = () => {
    res.writeHead(404, { 'Content-Type': TYPES['.html'] });
    res.end(fs.readFileSync(path.join(ROOT, '404.html')));
  };
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return notFound(); }
  if (!pathname.startsWith(BASE)) return notFound();
  let file = path.join(ROOT, pathname.slice(BASE.length));
  if (!file.startsWith(ROOT)) return notFound();
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!pathname.endsWith('/')) { res.writeHead(301, { Location: pathname + '/' }); return res.end(); }
    file = path.join(file, 'index.html');
  }
  if (!fs.existsSync(file)) return notFound();
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const SITE = ORIGIN + BASE;

/* ── Headless Chrome ── */
const CHROME = process.env.CHROME_PATH || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error('Chrome not found. Set CHROME_PATH.');
  process.exit(1);
}
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gg-test-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
  '--no-default-browser-check', '--disable-gpu', '--no-proxy-server',
  ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank',
], { stdio: 'ignore' });
const chromeExited = new Promise((r) => chrome.once('exit', r));
async function shutdown(code) {
  try { chrome.kill('SIGKILL'); } catch { /* already gone */ }
  server.close();
  // Chrome keeps writing to its profile until it has fully exited.
  await Promise.race([chromeExited, sleep(5000)]);
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp dir, OS cleans up */ }
  process.exit(code);
}
setTimeout(() => { console.error('Global timeout reached.'); shutdown(1); }, 8 * 60 * 1000).unref();

let wsUrl;
for (let i = 0; i < 100 && !wsUrl; i++) {
  try {
    const port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
  } catch { /* Chrome still starting */ }
  if (!wsUrl) await sleep(200);
}
if (!wsUrl) { console.error('Could not connect to Chrome.'); shutdown(1); }

const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let msgId = 0;
const pending = new Map();
const listeners = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(m.error.message)) : res(m.result);
  } else if (m.method) listeners.forEach((fn) => fn(m));
});
const send = (method, params = {}) => withTimeout(new Promise((res, rej) => {
  const i = ++msgId;
  pending.set(i, { res, rej });
  ws.send(JSON.stringify({ id: i, method, params }));
}), 20000, method);
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}

const log = { errors: [], bad: [] };
const requestUrls = new Map();
let formPosts = [];
let failForms = false;
listeners.push((m) => {
  const p = m.params;
  switch (m.method) {
    case 'Runtime.exceptionThrown':
      log.errors.push(p.exceptionDetails.exception?.description?.split('\n')[0] || p.exceptionDetails.text);
      break;
    case 'Runtime.consoleAPICalled':
      if (p.type === 'error') log.errors.push('console.error: ' + p.args.map((a) => a.value ?? a.description).join(' '));
      break;
    case 'Network.requestWillBeSent':
      requestUrls.set(p.requestId, p.request.url);
      break;
    case 'Network.responseReceived': {
      const u = p.response.url;
      if (p.response.status >= 400 && u.startsWith(ORIGIN) && !isKnownMissing(u)) log.bad.push(`${p.response.status} ${u.slice(ORIGIN.length)}`);
      break;
    }
    case 'Network.loadingFailed': {
      const u = requestUrls.get(p.requestId) || '';
      if (!p.canceled && u.startsWith(ORIGIN) && !isKnownMissing(u)) log.bad.push(`${p.errorText} ${u.slice(ORIGIN.length)}`);
      break;
    }
    case 'Fetch.requestPaused':
      formPosts.push({ url: p.request.url, method: p.request.method });
      send('Fetch.fulfillRequest', {
        requestId: p.requestId,
        responseCode: failForms ? 500 : 200,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }],
        body: Buffer.from(failForms ? '{"error":"test"}' : '{"ok":true}').toString('base64'),
      }).catch(() => {});
      break;
  }
});
await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
// Headless tabs are not focused, so focus/focusin events would never fire.
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
await send('Fetch.enable', { patterns: [{ urlPattern: '*formspree.io*' }] });

/* ── Helpers ── */
const viewport = (w, h, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
// u is site-relative, e.g. '/ro/' -> SITE + 'ro/'
async function go(u) {
  log.errors = [];
  log.bad = [];
  const loaded = new Promise((r) => {
    const fn = (m) => { if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(fn), 1); r(); } };
    listeners.push(fn);
  });
  await send('Page.navigate', { url: SITE + u.replace(/^\//, '') });
  await withTimeout(loaded, 15000, 'load ' + u).catch((e) => log.errors.push(e.message));
  await sleep(400);
}
async function key(k) {
  const code = { Escape: 27, Tab: 9 }[k] || 0;
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: code });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code });
  await sleep(120);
}
const mouse = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
// The site uses CSS smooth scrolling, so jump instantly before clicking at the element's coordinates.
async function click(sel) {
  const box = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null;
    e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; })()`);
  if (!box || !box.w) throw new Error('not clickable: ' + sel);
  await sleep(80);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await sleep(250);
}
const scrollTop = async () => { await evaluate(`window.scrollTo({ top: 0, behavior: 'instant' })`); await sleep(250); };
// Polls a page expression until it is truthy (CI runners are slower than a laptop); returns the last value.
async function waitFor(expr, ms = 5000) {
  const end = Date.now() + ms;
  let v;
  do {
    v = await evaluate(expr);
    if (v) return v;
    await sleep(100);
  } while (Date.now() < end);
  return v;
}
const sitePath = (href) => new URL(href).pathname.slice(BASE.length - 1);

const results = [];
const check = (area, ok, msg, detail) => results.push([ok, area, ok || detail === undefined ? msg : `${msg} -> ${JSON.stringify(detail)}`]);
// One failing section must not stop the others.
async function section(name, fn) {
  try { await fn(); } catch (e) { check(name, false, `crashed: ${e.message}`); }
}

/* ── 1. Every page loads cleanly ── */
await section('pages', async () => {
  const pages = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'index.html') {
        const d = path.relative(ROOT, dir).split(path.sep).join('/');
        pages.push(d ? `/${d}/` : '/');
      }
    }
  })(ROOT);
  pages.sort();
  await viewport(1440, 900);
  let bad = 0;
  for (const u of pages) {
    await go(u);
    // Wait for async work: menu.json fetch (mega menu) and scroll-reveal of the first screen.
    await waitFor(`(location.pathname.includes('privacy') || !!document.querySelector('.nav-mega'))
      && [...document.querySelectorAll('.rv')].every((e) => { const r = e.getBoundingClientRect(); return !(r.top < innerHeight && r.bottom > 0 && r.width > 0) || e.classList.contains('is-visible'); })`, 4000);
    const info = await evaluate(`(async () => {
      const inView = [...document.querySelectorAll('.rv')].filter((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && r.width > 0; });
      return {
        h1: !!document.querySelector('h1'),
        hiddenRv: inView.filter((e) => getComputedStyle(e).opacity === '0' && !e.classList.contains('is-visible')).length,
        search: !!document.querySelector('.nav-search'),
        mega: !!document.querySelector('.nav-mega'),
        burger: !!document.querySelector('#nav-hamburger'),
        year: [...document.querySelectorAll('.footer-copy')].every((e) => e.textContent.includes(String(new Date().getFullYear()))),
        brokenImgs: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.loading !== 'lazy' && i.getBoundingClientRect().width > 0).map((i) => i.currentSrc || i.src),
      };
    })()`);
    const issues = [];
    if (log.errors.length) issues.push('JS errors: ' + [...new Set(log.errors)].join(' | '));
    if (log.bad.length) issues.push('failed requests: ' + [...new Set(log.bad)].join(', '));
    if (!info.h1) issues.push('no <h1>');
    if (info.hiddenRv) issues.push(`${info.hiddenRv} visible-area .rv elements still hidden`);
    if (!info.search) issues.push('no search button');
    if (!info.mega && !u.includes('privacy')) issues.push('no Selection mega menu');
    if (!info.burger) issues.push('no burger button');
    if (!info.year) issues.push('footer year not current');
    const imgs = info.brokenImgs.filter((s) => !isKnownMissing(s));
    if (imgs.length) issues.push('broken images: ' + imgs.join(', '));
    if (issues.length) { bad++; check('pages', false, `${u} ${issues.join('; ')}`); }
  }
  check('pages', bad === 0, `${pages.length} pages load without errors`);
});

await section('404', async () => {
  const res = await fetch(SITE + 'does-not-exist/');
  await go('/does-not-exist/');
  const links = await evaluate(`[...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(location.origin))`);
  const st = await evaluate(`Promise.all(${JSON.stringify(links)}.map((u) => fetch(u).then((r) => r.status)))`);
  const bad = log.bad.filter((b) => !b.endsWith('/does-not-exist/'));
  check('404', res.status === 404 && !log.errors.length && !bad.length && st.every((s) => s === 200),
    '404 page renders and its links work under the base path', { status: res.status, errors: log.errors, bad, st });
});

/* ── 2. Home page (desktop) ── */
await section('mega', async () => {
  await viewport(1440, 900);
  await go('/');
  await waitFor(`!!document.querySelector('[aria-controls=nav-mega]')`);
  const trig = await evaluate(`(() => { const a = document.querySelector('[aria-controls=nav-mega]'); if (!a) return null; const r = a.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  check('mega', !!trig, 'Selection mega menu is built from menu.json');
  if (!trig) return;
  // Hover only opens it when the runner reports (hover: hover), which headless Linux does not; keyboard focus always does.
  await evaluate(`document.querySelector('[aria-controls=nav-mega]').focus()`);
  await waitFor(`!document.getElementById('nav-mega').hidden`);
  const m = await evaluate(`({ open: !document.getElementById('nav-mega').hidden, cols: document.querySelectorAll('.nav-mega-col').length,
    links: [...document.querySelectorAll('.nav-mega a')].map((a) => a.href) })`);
  check('mega', m.open && m.cols > 0, 'keyboard focus opens the mega menu', { open: m.open, cols: m.cols });
  const st = await evaluate(`Promise.all(${JSON.stringify([...new Set(m.links)])}.map((u) => fetch(u).then((r) => [r.status, u])))`);
  const broken = st.filter((s) => s[0] !== 200);
  check('mega', !broken.length, `mega menu links (${st.length}) all resolve`, broken);
  await key('Escape');
  check('mega', await evaluate(`document.getElementById('nav-mega').hidden`), 'Escape closes the mega menu');
  await mouse(700, 700);
});

await section('search', async () => {
  for (const u of ['/', '/ro/']) {
    await go(u);
    await click('.nav-search');
    check('search', await waitFor(`document.querySelector('.search-overlay').classList.contains('is-open') && document.activeElement.classList.contains('search-input')`), `${u} search opens and focuses the input`);
    await send('Input.insertText', { text: 'baxter' });
    await sleep(150);
    check('search', await evaluate(`document.querySelectorAll('.search-results a').length`) > 0, `${u} search "baxter" finds results`);
    const urls = await evaluate(`(() => { const i = document.querySelector('.search-input'); const out = new Set();
      for (const q of 'aeioum2') { i.value = q; i.dispatchEvent(new Event('input')); document.querySelectorAll('.search-results a').forEach((a) => out.add(a.href)); }
      i.value = 'zzzz'; i.dispatchEvent(new Event('input')); return [...out]; })()`);
    check('search', await evaluate(`!!document.querySelector('.search-empty')`), `${u} search shows "no results"`);
    const st = await evaluate(`Promise.all(${JSON.stringify(urls)}.map((x) => fetch(x).then((r) => [r.status, x])))`);
    const broken = st.filter((s) => s[0] !== 200);
    check('search', !broken.length, `${u} search index URLs (${urls.length}) all resolve`, broken);
    await key('Escape');
    check('search', await evaluate(`!document.querySelector('.search-overlay').classList.contains('is-open') && document.activeElement.classList.contains('nav-search') && !document.body.classList.contains('menu-open')`), `${u} Escape closes search and returns focus`);
  }
});

await section('home', async () => {
  await go('/');
  if (await evaluate(`document.querySelectorAll('.creator-tab-btn').length`) > 1) {
    await click('.creator-tab-btn:not(.is-active)');
    check('home', await evaluate(`(() => { const b = document.querySelector('.creator-tab-btn.is-active'); return b.getAttribute('aria-selected') === 'true' && document.getElementById(b.getAttribute('aria-controls')).classList.contains('is-active'); })()`), 'social tabs switch panels');
  }
  await scrollTop();
  await click('.nav-center a[href$="#work"]');
  await waitFor(`(() => { const t = document.getElementById('work').getBoundingClientRect().top; return t > -50 && t < 200; })()`, 6000);
  const top = await evaluate(`document.getElementById('work').getBoundingClientRect().top`);
  check('home', top > -50 && top < 200, 'nav "Projects" link scrolls to #work', { top });
});

await section('contact', async () => {
  await go('/');
  await click('#contact-form [type=submit]');
  const v = await evaluate(`({ invalid: [...document.querySelectorAll('#contact-form [aria-invalid=true]')].map((e) => e.name), focus: document.activeElement.name })`);
  check('contact', v.invalid.length === 3 && v.focus === 'name', 'empty submit flags all required fields', v);
  const fill = (email) => evaluate(`(() => { const f = document.getElementById('contact-form');
    f.querySelector('[name=name]').value = 'Test'; f.querySelector('[name=email]').value = ${JSON.stringify(email)};
    f.querySelector('[name=message]').value = 'Hello'; f.querySelectorAll('[type=checkbox][required]').forEach((c) => { c.checked = true; }); })()`);
  await fill('not-an-email');
  await click('#contact-form [type=submit]');
  check('contact', await evaluate(`document.querySelector('#contact-form [name=email]').getAttribute('aria-invalid') === 'true'`), 'invalid email is rejected');
  await fill('test@example.com');
  formPosts = [];
  await click('#contact-form [type=submit]');
  await waitFor(`document.querySelector('#contact-form .form-success')?.classList.contains('is-visible')`);
  const ok = await evaluate(`({ success: document.querySelector('#contact-form .form-success')?.classList.contains('is-visible'), reset: document.querySelector('#contact-form [name=name]').value === '' })`);
  check('contact', formPosts.length === 1 && formPosts[0].method === 'POST' && ok.success && ok.reset, 'valid form posts to Formspree and shows success', { formPosts, ok });
  failForms = true;
  await fill('test@example.com');
  await click('#contact-form [type=submit]');
  const shown = await waitFor(`/@/.test(document.querySelector('#contact-form .form-status')?.textContent || '') && !document.querySelector('#contact-form [type=submit]').disabled`);
  failForms = false;
  check('contact', shown && await evaluate(`/@/.test(document.querySelector('#contact-form .form-status')?.textContent || '') && !document.querySelector('#contact-form [type=submit]').disabled`), 'server error shows the fallback email');
});

await section('lang', async () => {
  await go('/');
  await click('[data-lang=ro]');
  const p = await waitFor(`location.pathname.startsWith(${JSON.stringify(BASE + 'ro/')}) && document.readyState === 'complete' && location.pathname`, 8000)
    || await evaluate('location.pathname');
  check('lang', p.startsWith(BASE + 'ro/'), 'EN -> RO language switch', p);
});

/* ── 3. Mobile menu ── */
await section('mobile', async () => {
  await viewport(390, 844, true);
  for (const u of ['/', '/designingladolcevita/baxter-journey/', '/ro/privacy-policy/']) {
    await go(u);
    await click('#nav-hamburger');
    const o = await evaluate(`({ open: document.getElementById('mobile-menu').classList.contains('is-open'),
      dialog: document.querySelector('.mobile-menu-dialog')?.getAttribute('role'), focusIn: document.getElementById('mobile-menu').contains(document.activeElement),
      inert: document.querySelector('main')?.hasAttribute('inert'), locked: document.body.classList.contains('menu-open') })`);
    check('mobile', o.open && o.dialog === 'dialog' && o.focusIn && o.inert && o.locked, `${u} burger opens the menu as a modal`, o);
    for (let i = 0; i < 15; i++) await key('Tab');
    check('mobile', await evaluate(`document.querySelector('.mobile-menu-dialog').contains(document.activeElement)`), `${u} Tab stays inside the menu`);
    await key('Escape');
    const c = await evaluate(`({ open: document.getElementById('mobile-menu').classList.contains('is-open'), inert: document.querySelector('main')?.hasAttribute('inert'), focus: document.activeElement.id })`);
    check('mobile', !c.open && !c.inert && c.focus === 'nav-hamburger', `${u} Escape closes the menu and restores the page`, c);
  }
  await go('/');
  await click('#nav-hamburger');
  await click('#mobile-menu a[href$="#contact"]');
  check('mobile', await waitFor(`!document.getElementById('mobile-menu').classList.contains('is-open') && Math.abs(document.getElementById('contact').getBoundingClientRect().top) < 300`), 'menu link closes the menu and scrolls to the section');
  if (await evaluate(`document.querySelectorAll('.reels-dot').length`) > 1) {
    // Fresh load: the smooth scroll from the previous step would move the page under the click.
    await go('/');
    await click('.reels-dot:last-child');
    check('mobile', await waitFor(`document.querySelector('.reels-dot:last-child').classList.contains('is-active')`), 'reels dots scroll the carousel');
  }
});

/* ── 4. Journal newsletter ── */
await section('newsletter', async () => {
  await viewport(1440, 900);
  for (const u of ['/designingladolcevita/', '/ro/designingladolcevita/mihai-gurei-interview/']) {
    await go(u);
    await click('.newsletter-form button[type=submit]');
    const v = await evaluate(`({ email: document.querySelector('.newsletter-form [name=email]').getAttribute('aria-invalid'), consent: document.querySelector('.newsletter-form .consent-error')?.classList.contains('is-visible') })`);
    check('newsletter', v.email === 'true' && v.consent, `${u} empty submit shows email + consent errors`, v);
    await evaluate(`(() => { const f = document.querySelector('.newsletter-form'); f.querySelector('[name=email]').value = 'a@example.com'; f.querySelector('[name=gdpr_consent]').checked = true; })()`);
    formPosts = [];
    await click('.newsletter-form button[type=submit]');
    const success = await waitFor(`document.querySelector('.newsletter-form .form-success').classList.contains('is-visible')`);
    check('newsletter', formPosts.length === 1 && success && await evaluate(`document.querySelector('.newsletter-form .form-success').classList.contains('is-visible')`), `${u} valid submit posts and shows success`, formPosts);
  }
});

/* ── 5. The Selection ── */
await section('selection', async () => {
  await viewport(1440, 900);
  await go('/selection/');
  const sel = (q) => `document.querySelectorAll('#sel-shop .sel-card:not([hidden])').length${q || ''}`;
  const total = await evaluate(sel());
  await click('.sel-toolbar__filter');
  check('selection', await waitFor(`!document.getElementById('sel-filters').hidden`), 'filter sheet opens');
  await click('.sel-opt[data-group=cat]:not([data-value=""])');
  const f = await evaluate(`({ n: ${sel()}, cat: new URLSearchParams(location.search).get('cat'), badge: document.querySelector('.sel-badge').textContent, chips: document.querySelectorAll('.sel-chip').length })`);
  check('selection', f.n > 0 && f.n < total && f.cat && f.badge === '1' && f.chips === 1, `category filter narrows ${total} -> ${f.n} and updates URL/badge/chip`, f);
  await key('Escape');
  check('selection', await evaluate(`document.getElementById('sel-filters').hidden`), 'Escape closes the filter sheet');
  await click('.sel-chip');
  check('selection', await evaluate(sel()) === total, 'removing the chip shows all products again');
  await go(`/selection/?cat=${encodeURIComponent(f.cat)}`);
  check('selection', await evaluate(sel()) === f.n, '?cat= link pre-filters the grid');
  const before = await evaluate(`(() => { const b = [...document.querySelectorAll('.sel-colbtn[aria-pressed=false]')].find((x) => x.offsetParent); if (!b) return null; b.id = 'test-colbtn'; return getComputedStyle(document.querySelector('#sel-shop .sel-grid')).gridTemplateColumns.split(' ').length; })()`);
  if (before) {
    await click('#test-colbtn');
    const after = await evaluate(`getComputedStyle(document.querySelector('#sel-shop .sel-grid')).gridTemplateColumns.split(' ').length`);
    check('selection', after !== before, `view toggle changes the grid (${before} -> ${after} columns)`);
  }
  await scrollTop();
  check('selection', await waitFor(`!!document.querySelector('[aria-controls=nav-mega]')`), 'shop has the shared header with the Selection menu');
  await evaluate(`document.querySelector('[aria-controls=nav-mega]').focus()`);
  check('selection', await waitFor(`!document.getElementById('nav-mega').hidden`), 'Selection menu opens');
  await key('Escape');
  check('selection', await evaluate(`document.getElementById('nav-mega').hidden`), 'Selection menu closes on Escape');
  await evaluate('document.activeElement.blur(); window.scrollTo({ top: document.querySelector("#sel-shop").offsetTop + 600, behavior: "instant" })');
  await sleep(700);
  const bar = await evaluate(`Math.round(document.querySelector('.sel-toolbar').getBoundingClientRect().top)`);
  check('selection', bar >= 0 && bar < 120, 'filter bar stays visible while scrolling', bar);

  const product = await evaluate(`document.querySelector('#sel-shop .sel-card a[href]').href`);
  await go(sitePath(product));
  check('selection', await evaluate(`!!document.querySelector('.sel-gallery') && !!document.querySelector('a[data-track=view-at]')`), `product page ${sitePath(product)} has gallery + "View at brand"`);
  const tracked = await evaluate(`new Promise((r) => { document.addEventListener('selection:view-at', (e) => r(e.detail), { once: true });
    const a = document.querySelector('a[data-track=view-at]'); a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click(); setTimeout(() => r(null), 500); })`);
  check('selection', !!tracked?.product, '"View at brand" click is tracked', tracked);

  await viewport(390, 844, true);
  await go('/ro/selectie/');
  await click('#nav-hamburger');
  check('selection', await waitFor(`document.getElementById('mobile-menu').classList.contains('is-open')`) && await evaluate(`document.querySelectorAll('.mobile-menu-group a').length`) > 2, 'phone menu opens and lists the shop categories');
  await key('Escape');
  check('selection', await evaluate(`!document.getElementById('mobile-menu').classList.contains('is-open')`), 'phone menu closes on Escape');
  await click('#nav-hamburger');
  await click('#mobile-menu [data-lang=en]');
  check('selection', await waitFor(`location.pathname === ${JSON.stringify(BASE + 'selection/')}`, 8000), 'RO -> EN language switch in the shop');
});

/* ── 6. Fallbacks ── */
await section('fallbacks', async () => {
  await viewport(1440, 900);
  const allVisible = `[...document.querySelectorAll('.rv')].every((e) => getComputedStyle(e).opacity !== '0')`;
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await go('/');
  check('fallbacks', await evaluate(allVisible), 'reduced motion: all content visible');
  await send('Emulation.setEmulatedMedia', { features: [] });
  await send('Emulation.setScriptExecutionDisabled', { value: true });
  for (const u of ['/', '/designingladolcevita/', '/selection/']) {
    await go(u);
    check('fallbacks', await evaluate(allVisible), `${u} content visible with JavaScript off`);
  }
  await send('Emulation.setScriptExecutionDisabled', { value: false });
});

const failed = results.filter((r) => !r[0]);
for (const [ok, area, msg] of results) console.log(`${ok ? '  ✓' : '  ✗'} [${area}] ${msg}`);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed (base path ${BASE})`);
// Shown on the GitHub Actions run summary page.
if (process.env.GITHUB_ACTIONS) {
  for (const [, area, msg] of failed) console.log(`::error title=Site test failed (${area})::${msg.replace(/\r?\n/g, ' ')}`);
}
ws.close();
await shutdown(failed.length ? 1 : 0);
