/**
 * shared.js — Common behaviour shared across all pages
 * Navigation scroll/hide, hamburger menu, language switch, scroll reveal, footer year
 */
const GG = (function () {
  'use strict';

  /* ── Strings created by scripts (page copy lives in the HTML) ── */
  var STRINGS = {
    en: {
      required: 'Please fill in this field.',
      email: 'Please enter a valid email address.',
      sending: 'Sending…',
      contactSuccess: 'Thank you. Your message has been sent and I will be in touch shortly.',
      newsletterSuccess: 'Thank you — you’re subscribed!',
      consent: 'Please tick this box to continue.',
      serverError: 'Something went wrong and your message was not sent. Please try again, or email me at ',
      newsletterError: 'Something went wrong. Please try again in a moment.'
    },
    ro: {
      required: 'Te rugăm să completezi acest câmp.',
      email: 'Te rugăm să introduci o adresă de email validă.',
      sending: 'Se trimite…',
      contactSuccess: 'Mulțumesc. Mesajul tău a fost trimis și îți voi răspunde în curând.',
      newsletterSuccess: 'Mulțumim — te-ai abonat cu succes!',
      consent: 'Te rugăm să bifezi această casetă pentru a continua.',
      serverError: 'Ceva nu a funcționat și mesajul nu a fost trimis. Te rog să încerci din nou sau să îmi scrii la ',
      newsletterError: 'Ceva nu a funcționat. Te rugăm să încerci din nou peste câteva momente.'
    }
  };
  function t(key) { return STRINGS[pageLang()][key]; }

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function isEmail(v) { return EMAIL_RE.test(v); }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function scrollBehavior() { return prefersReducedMotion() ? 'auto' : 'smooth'; }

  // Runs each init step on its own so one failure cannot leave the page half-initialised.
  function run(steps) {
    steps.forEach(function (fn) {
      try { fn(); } catch (err) { console.error(err); }
    });
  }

  /* ── Focus trap for modal overlays ── */
  var FOCUSABLE = 'a[href], button:not([disabled]), summary, input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  function trapFocus(e, elements) {
    if (e.key !== 'Tab' || !elements.length) return;
    var first = elements[0];
    var last = elements[elements.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
  function visible(list) {
    return Array.prototype.filter.call(list, function (el) { return el.offsetParent !== null; });
  }

  /* ── Navigation scroll/hide ── */
  function initNav() {
    const nav = document.getElementById('nav');
    const hb  = document.getElementById('nav-hamburger');
    const mm  = document.getElementById('mobile-menu');
    if (!nav) return;

    // KW-style layout — move the hamburger to the left (first grid column)
    if (hb && hb.parentElement !== nav) {
      nav.insertBefore(hb, nav.firstChild);
    }

    enhanceNavCenter(nav);

    let lastScroll = 0;
    window.addEventListener('scroll', function () {
      nav.classList.toggle('scrolled', window.scrollY > 60);
      if (window.scrollY > 400) {
        const menuOpen = mm && mm.classList.contains('is-open');
        nav.classList.toggle('nav-hidden', window.scrollY > lastScroll && !menuOpen &&
          !nav.contains(document.activeElement) && !nav.classList.contains('mega-open'));
      } else {
        nav.classList.remove('nav-hidden');
      }
      lastScroll = window.scrollY;
    }, { passive: true });
    nav.addEventListener('focusin', function () { nav.classList.remove('nav-hidden'); });

    // Hamburger / mobile menu
    if (hb && mm) {
      const dialog = document.createElement('div');
      dialog.className = 'mobile-menu-dialog';
      nav.parentNode.insertBefore(dialog, nav);
      dialog.appendChild(nav);
      dialog.appendChild(mm);
      const desktop = window.matchMedia('(min-width: 1201px)');
      let background = [];

      function isolateBackground() {
        const roots = Array.from(document.body.children).filter(function (el) { return el !== dialog; })
          .concat(Array.from(nav.children).filter(function (el) { return el !== hb; }));
        background = roots.map(function (el) {
          const focusables = (el.matches(FOCUSABLE) ? [el] : []).concat(Array.from(el.querySelectorAll(FOCUSABLE)));
          const state = {
            el: el, inert: el.hasAttribute('inert'), hidden: el.getAttribute('aria-hidden'),
            pointerEvents: el.style.pointerEvents,
            focusables: focusables.map(function (item) { return [item, item.getAttribute('tabindex')]; })
          };
          el.setAttribute('inert', '');
          el.setAttribute('aria-hidden', 'true');
          el.style.pointerEvents = 'none';
          focusables.forEach(function (item) { item.setAttribute('tabindex', '-1'); });
          return state;
        });
      }

      function restoreBackground() {
        background.forEach(function (state) {
          if (!state.inert) state.el.removeAttribute('inert');
          if (state.hidden === null) state.el.removeAttribute('aria-hidden');
          else state.el.setAttribute('aria-hidden', state.hidden);
          state.el.style.pointerEvents = state.pointerEvents;
          state.focusables.forEach(function (item) {
            if (item[1] === null) item[0].removeAttribute('tabindex');
            else item[0].setAttribute('tabindex', item[1]);
          });
        });
        background = [];
      }

      // The hamburger turns into the close (×) button, so it stays in the focus loop.
      function getFocusable() {
        return [hb].concat(visible(mm.querySelectorAll(FOCUSABLE)));
      }

      function onMenuKey(e) { trapFocus(e, getFocusable()); }

      function openMenu() {
        if (desktop.matches) return;
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-label', nav.getAttribute('aria-label'));
        isolateBackground();
        nav.classList.remove('nav-hidden');
        hb.classList.add('is-open');
        mm.classList.add('is-open');
        hb.setAttribute('aria-expanded', 'true');
        document.body.classList.add('menu-open'); // lock background scroll
        document.addEventListener('keydown', onMenuKey);
        // Move focus to the first menu link for keyboard users
        var f = getFocusable();
        if (f.length > 1) f[1].focus();
      }
      function closeMenu(returnTarget) {
        if (!mm.classList.contains('is-open')) return;
        hb.classList.remove('is-open');
        mm.classList.remove('is-open');
        hb.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('menu-open');
        document.removeEventListener('keydown', onMenuKey);
        restoreBackground();
        dialog.removeAttribute('role');
        dialog.removeAttribute('aria-modal');
        dialog.removeAttribute('aria-label');
        (returnTarget || hb).focus({ preventScroll: true });
      }

      hb.addEventListener('click', function () {
        hb.classList.contains('is-open') ? closeMenu() : openMenu();
      });

      // Close when a nav link is clicked
      mm.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', function () { closeMenu(); });
      });

      function onDesktopChange(e) {
        if (e.matches) closeMenu(nav.querySelector('.nav-logo'));
      }
      if (desktop.addEventListener) desktop.addEventListener('change', onDesktopChange);
      else desktop.addListener(onDesktopChange);

      // ESC key closes the menu
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && mm.classList.contains('is-open')) {
          closeMenu();
        }
      });
    }

    initSearch(nav);
  }

  /* ── The Selection: keep name/URL in sync with selection-data/section.json ── */
  var SELECTION = {
    en: { url: '/selection/', name: 'The Selection' },
    ro: { url: '/ro/selectie/', name: 'Selecția' }
  };
  var MENU_DATA_URL = '/selection-data/menu.json';

  // Site root derived from this script's URL (js/shared.js), so '/x' links also work under a sub-path.
  var SITE_ROOT = (function () {
    var s = document.currentScript;
    return s && s.src ? new URL('../', s.src).pathname : '/';
  })();
  function siteUrl(p) {
    return p && p.charAt(0) === '/' && p.charAt(1) !== '/' ? SITE_ROOT + p.slice(1) : p;
  }

  function pageLang() {
    return (document.body && document.body.getAttribute('data-lang-current')) === 'ro' ? 'ro' : 'en';
  }

  /* ── Desktop mega menu for The Selection (columns written by tools/build-selection.mjs) ── */
  function enhanceNavCenter(nav) {
    var lang = pageLang();
    var trigger = null;
    nav.querySelectorAll('.nav-center > li > a').forEach(function (a) {
      if (!trigger && a.pathname === siteUrl(SELECTION[lang].url) && !a.search && !a.hash) trigger = a;
    });
    if (!trigger || !window.fetch || trigger.parentElement.querySelector('.nav-mega')) return;

    fetch(siteUrl(MENU_DATA_URL))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) { if (data && data[lang]) buildMegaMenu(nav, trigger, data[lang]); })
      .catch(function () { /* the plain link still works */ });
  }

  function buildMegaMenu(nav, trigger, data) {
    var li = trigger.parentElement;
    var desktop = window.matchMedia('(min-width: 1201px)');
    var hover = window.matchMedia('(hover: hover)');
    var timer = null;
    // Set while focus is returned to the trigger after Escape, so focusin does not reopen the panel.
    var suppressFocusOpen = false;

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text) n.textContent = text;
      return n;
    }

    var panel = el('div', 'nav-mega');
    panel.id = 'nav-mega';
    panel.hidden = true;
    var inner = el('div', 'nav-mega-inner');
    data.columns.forEach(function (col) {
      var c = el('div', 'nav-mega-col');
      if (col.image) {
        var m = el('a', 'nav-mega-media');
        m.href = siteUrl(col.url);
        m.tabIndex = -1;
        m.setAttribute('aria-hidden', 'true');
        var img = el('img');
        img.src = siteUrl(col.image.src);
        if (col.image.srcset) {
          img.srcset = col.image.srcset.split(',').map(function (part) { return siteUrl(part.trim()); }).join(', ');
          img.sizes = '20vw';
        }
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        if (col.image.focus) img.style.objectPosition = col.image.focus;
        m.appendChild(img);
        c.appendChild(m);
      }
      var title = el('a', 'nav-mega-title', col.title);
      title.href = siteUrl(col.url);
      c.appendChild(title);
      var ul = el('ul');
      col.links.forEach(function (l) {
        var item = el('li');
        var a = el('a', '', l.label);
        a.href = siteUrl(l.url);
        item.appendChild(a);
        ul.appendChild(item);
      });
      c.appendChild(ul);
      inner.appendChild(c);
    });
    panel.appendChild(inner);
    // Inside the trigger's <li> so Tab moves from the trigger straight into the panel.
    li.appendChild(panel);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', 'nav-mega');

    function open() {
      clearTimeout(timer);
      if (!desktop.matches || !panel.hidden) return;
      panel.hidden = false;
      nav.classList.add('mega-open');
      trigger.setAttribute('aria-expanded', 'true');
    }
    function close(returnFocus) {
      clearTimeout(timer);
      if (panel.hidden) return;
      panel.hidden = true;
      nav.classList.remove('mega-open');
      trigger.setAttribute('aria-expanded', 'false');
      if (returnFocus) { suppressFocusOpen = true; trigger.focus(); suppressFocusOpen = false; }
    }

    li.addEventListener('mouseenter', function () {
      if (!hover.matches) return;
      clearTimeout(timer);
      timer = setTimeout(open, 120);
    });
    li.addEventListener('mouseleave', function () {
      if (!hover.matches) return;
      clearTimeout(timer);
      timer = setTimeout(close, 220);
    });
    li.addEventListener('focusin', function () { if (!suppressFocusOpen) open(); });
    li.addEventListener('focusout', function (e) {
      if (!li.contains(e.relatedTarget)) close();
    });
    trigger.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown') return;
      e.preventDefault();
      open();
      var first = panel.querySelector('.nav-mega-title');
      if (first) first.focus();
    });
    // Touch screens at desktop width: first tap opens the menu, second tap follows the link.
    trigger.addEventListener('click', function (e) {
      if (!hover.matches && panel.hidden && desktop.matches) { e.preventDefault(); open(); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) close(li.contains(document.activeElement));
    });
    document.addEventListener('click', function (e) {
      if (!panel.hidden && !li.contains(e.target)) close();
    });
    desktop.addEventListener('change', function () { close(); });
  }

  /* ── Search index (root-relative URLs, resolved via siteUrl) ── */
  function buildSearchIndex(lang) {
    var ro = lang === 'ro';
    var base = ro ? '/ro' : '';
    var journal = base + '/designingladolcevita/';
    function art(slug) { return journal + slug + '/'; }
    var P = ro ? 'Pagină' : 'Page';
    var J = ro ? 'Jurnal' : 'Journal';
    return [
      { t: ro ? 'Despre' : 'About', u: base + '/#about', k: P },
      { t: ro ? 'Proiecte selectate' : 'Selected Work', u: base + '/#work', k: P },
      { t: 'Designing La Dolce Vita', u: journal, k: J },
      { t: SELECTION[lang].name, u: SELECTION[lang].url, k: SELECTION[lang].name },
      { t: ro ? 'Colaborări' : 'Collaborations', u: base + '/#proof', k: P },
      { t: 'Contact', u: base + '/#contact', k: P },
      { t: ro ? 'Politică de confidențialitate' : 'Privacy Policy', u: base + '/privacy-policy/', k: P },
      { t: ro ? 'Case pe structură metalică — Case MEXI' : 'Steel frame houses — Case MEXI', u: art('case-pe-structura-metalica'), k: J },
      { t: 'Abau Metal Decor', u: art('abau-metal-decor'), k: J },
      { t: 'BIFE-SIM 2026', u: art('bife-sim-2026'), k: J },
      { t: 'Mihai Gurei — Milano Design Week', u: art('mihai-gurei-interview'), k: J },
      { t: 'Talenti — Salone del Mobile', u: art('talenti-salone-2026'), k: J },
      { t: 'Baxter Journey', u: art('baxter-journey'), k: J },
      { t: 'Baxter Made in Italy', u: art('baxter-made-in-italy'), k: J },
      { t: 'Milano Agenda', u: art('milano-agenda'), k: J },
      { t: ro ? 'Cum e la Milano Design Week' : 'What Milano Design Week feels like', u: art('what-milano-feels-like'), k: J },
      { t: 'Mariner — The Architecture of Water', u: art('mariner-brand-spotlight'), k: J }
    ];
  }

  /* ── Search overlay (injected once per page) ── */
  function initSearch(nav) {
    var right = nav.querySelector('.nav-right');
    if (!right) {
      right = document.createElement('div');
      right.className = 'nav-right';
      nav.appendChild(right);
    }
    if (nav.querySelector('.nav-search')) return;

    var lang = pageLang();
    var label = lang === 'ro' ? 'Caută' : 'Search';
    var index = buildSearchIndex(lang);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav-search';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21" stroke-linecap="round"/></svg>';
    right.appendChild(btn);

    var overlay = document.createElement('div');
    overlay.className = 'search-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', label);
    overlay.innerHTML =
      '<button type="button" class="search-overlay-close" aria-label="' + (lang === 'ro' ? 'Închide căutarea' : 'Close search') + '">' +
        '<svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true"><line x1="1" y1="1" x2="15" y2="15" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><line x1="15" y1="1" x2="1" y2="15" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>' +
      '</button>' +
      '<div class="search-box"><input type="search" class="search-input" placeholder="' + (lang === 'ro' ? 'Caută…' : 'Search…') + '" aria-label="' + label + '" autocomplete="off"></div>' +
      '<ul class="search-results" aria-live="polite"></ul>';
    document.body.appendChild(overlay);

    var input = overlay.querySelector('.search-input');
    var results = overlay.querySelector('.search-results');
    var closeBtn = overlay.querySelector('.search-overlay-close');

    function render(q) {
      var query = q.trim().toLowerCase();
      results.innerHTML = '';
      if (!query) return;
      var matches = index.filter(function (it) { return it.t.toLowerCase().indexOf(query) !== -1; });
      if (!matches.length) {
        var empty = document.createElement('li');
        empty.innerHTML = '<span class="search-empty">' + (lang === 'ro' ? 'Niciun rezultat.' : 'No results.') + '</span>';
        results.appendChild(empty);
        return;
      }
      matches.slice(0, 8).forEach(function (it) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.href = siteUrl(it.u);
        a.innerHTML = '<span class="search-result-title"></span><span class="search-result-kind"></span>';
        a.querySelector('.search-result-title').textContent = it.t;
        a.querySelector('.search-result-kind').textContent = it.k;
        li.appendChild(a);
        results.appendChild(li);
      });
    }

    function onOverlayKey(e) { trapFocus(e, visible(overlay.querySelectorAll(FOCUSABLE))); }

    function open() {
      overlay.classList.add('is-open');
      document.body.classList.add('menu-open');
      overlay.addEventListener('keydown', onOverlayKey);
      setTimeout(function () { input.focus(); }, 50);
    }
    function close() {
      overlay.classList.remove('is-open');
      document.body.classList.remove('menu-open');
      overlay.removeEventListener('keydown', onOverlayKey);
      input.value = '';
      results.innerHTML = '';
      btn.focus();
    }

    btn.addEventListener('click', open);
    closeBtn.addEventListener('click', close);
    input.addEventListener('input', function () { render(input.value); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && overlay.classList.contains('is-open')) close();
    });
  }

  /* ── Language switch (redirect-based) ── */
  function initLangSwitch() {
    document.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-lang]');
      if (!btn) return;

      const nextLang = btn.getAttribute('data-lang');
      const currentLang = document.body && document.body.getAttribute('data-lang-current');
      if (!nextLang || nextLang === currentLang) return;

      const target = document.body && document.body.getAttribute(
        nextLang === 'ro' ? 'data-lang-ro' : 'data-lang-en'
      );
      if (target) {
        // Preserve the current section hash so the user stays at the same section
        const hash = window.location.hash;
        window.location.href = target + hash;
      }
    });
  }

  /* ── Scroll reveal ── */
  function initReveal(opts) {
    const threshold = (opts && opts.threshold) || 0.08;
    const els = document.querySelectorAll('.rv');
    if (!els.length) return;

    if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
      els.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }

    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: threshold, rootMargin: '0px 0px -40px 0px' });

    try {
      els.forEach(function (el) { observer.observe(el); });
      document.documentElement.classList.add('reveal-ready');
    } catch (err) {
      observer.disconnect();
      els.forEach(function (el) { el.classList.add('is-visible'); });
      throw err;
    }
  }

  /* ── Footer copyright year ── */
  function initFooterYear() {
    const year = new Date().getFullYear();
    document.querySelectorAll('.footer-copy').forEach(function (el) {
      el.textContent = el.textContent.replace(/\d{4}/, year);
    });
  }

  /* ── Public API ── */
  return {
    initNav: initNav,
    initLangSwitch: initLangSwitch,
    initReveal: initReveal,
    initFooterYear: initFooterYear,
    lang: pageLang,
    t: t,
    isEmail: isEmail,
    prefersReducedMotion: prefersReducedMotion,
    scrollBehavior: scrollBehavior,
    run: run
  };
})();

