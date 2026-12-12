// The header, phone menu and footer of every page. Change them here, once, for both languages.
// Pages carry only two markers, <!-- site:header --> and <!-- site:footer -->; tools/build.mjs fills them in.
// Shop pages get the same parts through tools/build-selection.mjs.
import path from 'node:path';

const TEXT = {
  en: {
    root: '/', shop: '/selection/',
    about: 'About', work: 'Projects', collab: 'Collaborations', selection: 'The Selection', contact: 'Contact',
    connect: 'Let&#39;s connect', privacy: 'Privacy Policy', rights: 'All rights reserved.',
    skip: 'Skip to content', home: 'home', nav: 'Primary navigation', toggle: 'Toggle navigation',
    footerNav: 'Footer navigation', language: 'Language switcher',
  },
  ro: {
    root: '/ro/', shop: '/ro/selectie/',
    about: 'Despre', work: 'Proiecte', collab: 'Colaborări', selection: 'Selecția', contact: 'Contact',
    connect: 'Hai să vorbim', privacy: 'Politică de confidențialitate', rights: 'Toate drepturile rezervate.',
    skip: 'Sari la conținut', home: 'pagina principală', nav: 'Navigație principală', toggle: 'Deschide navigația',
    footerNav: 'Navigare footer', language: 'Selector de limbă',
  },
};

// Order of the menu, same as the order of the sections on the home page.
const MENU = [['work', '#work'], ['about', '#about'], ['collab', '#proof'], ['selection', 'shop']];

const SOCIAL = [
  ['Instagram', 'https://www.instagram.com/arh.georgianagogolan/', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none"/></svg>'],
  ['LinkedIn', 'https://ro.linkedin.com/in/georgiana-gogolan-345bb8243', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/></svg>'],
  ['YouTube', 'https://www.youtube.com/@georgianagogolan', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 7.2a3.1 3.1 0 0 0-2.2-2.2C19.3 4.5 12 4.5 12 4.5s-7.3 0-9.3.5A3.1 3.1 0 0 0 .5 7.2 32 32 0 0 0 0 12a32 32 0 0 0 .5 4.8A3.1 3.1 0 0 0 2.7 19c2 .5 9.3.5 9.3.5s7.3 0 9.3-.5a3.1 3.1 0 0 0 2.2-2.2A32 32 0 0 0 24 12a32 32 0 0 0-.5-4.8ZM9.6 15.5v-7l6.1 3.5-6.1 3.5Z"/></svg>'],
  ['TikTok', 'https://www.tiktok.com/@georgianagogolan', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.84 1.55V6.79a4.85 4.85 0 0 1-1.07-.1z"/></svg>'],
];

const LOGO_JOURNAL = '/assets/logo/logo-dolce-vita.webp';

function parts(lang, hasShop) {
  const t = TEXT[lang];
  const journal = `${t.root}designingladolcevita/`;
  const menu = MENU.filter(([key]) => key !== 'selection' || hasShop)
    .map(([key, to]) => ({ key, html: `<a href="${to === 'shop' ? t.shop : t.root + to}">${t[key]}</a>` }));
  const langButtons = ['en', 'ro'].map((l) =>
    `<button class="lang-btn${l === lang ? ' is-active' : ''}" type="button" data-lang="${l}" aria-pressed="${l === lang}">${l.toUpperCase()}</button>`).join('\n        ');
  const langSwitch = `<div class="lang-switch" role="group" aria-label="${t.language}">
        ${langButtons}
      </div>`;
  return { t, journal, menu, langSwitch, contact: `${t.root}#contact` };
}

// url: address of the page, e.g. /ro/designingladolcevita/.
// shopMenu: replaces the plain shop link in the phone menu (used by the shop itself).
export function header({ lang, url, hasShop = true, shopMenu = '' }) {
  const { t, journal, menu, langSwitch, contact } = parts(lang, hasShop);
  const current = url === journal ? ' is-current" aria-current="page' : url.startsWith(journal) ? ' is-current' : '';
  return `<a class="skip-link" href="#main">${t.skip}</a>

  <nav class="nav" id="nav" aria-label="${t.nav}">
    <a href="${url === t.root ? '#top' : t.root}" class="nav-logo" aria-label="Georgiana Gogolan — ${t.home}">
      <img class="nav-monogram" src="/assets/logo/logo-gg-monogram.webp" alt="Georgiana Gogolan" width="245" height="467">
    </a>
    <ul class="nav-center">
      ${menu.map((m) => `<li>${m.html}</li>`).join('\n      ')}
    </ul>
    <div class="nav-right">
      <a href="${journal}" class="nav-dolcevita${current}"><img src="${LOGO_JOURNAL}" alt="Designing La Dolce Vita" width="718" height="310"></a>
      ${langSwitch}
      <a class="btn btn--primary nav-cta" href="${contact}">${t.connect}</a>
      <button class="nav-hamburger" id="nav-hamburger" type="button" aria-expanded="false" aria-controls="mobile-menu" aria-label="${t.toggle}">
        <span></span><span></span><span></span>
      </button>
    </div>
  </nav>

  <div class="mobile-menu" id="mobile-menu">
    ${menu.map((m) => (m.key === 'selection' && shopMenu ? shopMenu : m.html)).join('\n    ')}
    <a href="${contact}">${t.contact}</a>
    <a href="${journal}" class="mobile-menu-dolcevita"><img src="${LOGO_JOURNAL}" alt="Designing La Dolce Vita" width="718" height="310" loading="lazy"></a>
    <a href="${contact}" class="mobile-menu-cta">${t.connect}</a>
    ${langSwitch}
  </div>`;
}

export function footer({ lang, hasShop = true }) {
  const { t, journal, menu, langSwitch, contact } = parts(lang, hasShop);
  return `<footer class="site-footer">
    <div class="container">
      <div class="footer-main">
        <nav class="footer-nav-inline" aria-label="${t.footerNav}">
          ${menu.map((m) => m.html).join('\n          ')}
          <a href="${journal}">Designing La Dolce Vita</a>
          <a href="${contact}">${t.contact}</a>
        </nav>
        <div class="footer-right">
          <div class="footer-social-inline">
            ${SOCIAL.map(([name, href, icon]) => `<a href="${href}" target="_blank" rel="me noopener noreferrer" aria-label="${name}">${icon}</a>`).join('\n            ')}
          </div>
          <span class="footer-divider" aria-hidden="true"></span>
          <a href="${t.root}privacy-policy/" class="footer-privacy">${t.privacy}</a>
          ${langSwitch}
        </div>
      </div>
      <div class="footer-bottom">
        <span class="footer-copy">&copy; ${new Date().getFullYear()} Georgiana Gogolan. ${t.rights}</span>
      </div>
    </div>
  </footer>`;
}

// Root-relative links -> page-relative, so the site works under any base path (e.g. user.github.io/repo/).
function relUrl(from, url) {
  const [, p, rest] = url.match(/^([^?#]*)(.*)$/);
  let r = path.posix.relative(from, p);
  if (r && p.endsWith('/')) r += '/';
  if (!r && rest.startsWith('#')) return rest;
  return (r || './') + rest;
}
export function relativize(html, from) {
  const fix = (url) => (url.startsWith('/') && !url.startsWith('//') ? relUrl(from, url) : url);
  return html
    .replace(/\b(href|src|data-lang-en|data-lang-ro)="([^"]*)"/g, (_, attr, url) => `${attr}="${fix(url)}"`)
    .replace(/\bsrcset="([^"]*)"/g, (_, set) => `srcset="${set.split(',').map((part) => {
      const [url, ...descriptor] = part.trim().split(/\s+/);
      return [fix(url), ...descriptor].join(' ');
    }).join(', ')}"`);
}

// Fills the two markers of one page. Returns the page and what is wrong with it, if anything.
export function fillLayout(html, url, hasShop) {
  const lang = url.startsWith('/ro/') ? 'ro' : 'en';
  const opts = { lang, url, hasShop };
  html = html
    .replace('<!-- site:header -->', () => relativize(header(opts), url))
    .replace('<!-- site:footer -->', () => relativize(footer(opts), url));
  const count = (s) => html.split(s).length - 1;
  const problems = [];
  if (count('id="nav"') !== 1 || count('id="mobile-menu"') !== 1) problems.push('needs exactly one <!-- site:header -->');
  if (count('class="site-footer"') !== 1) problems.push('needs exactly one <!-- site:footer -->');
  if (html.includes('<!-- site:')) problems.push('has a marker that was not filled in');
  return { html, problems };
}
