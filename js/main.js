/**
 * Georgiana Gogolan — Main Script (home pages)
 * i18n engine, announcement bar, contact form, newsletter, smooth scroll
 * Depends on: shared.js (GG global), i18n.js (TRANSLATIONS global)
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'gg-lang';
  const SUPPORTED = ['en', 'ro'];

  /* ── Language detection ── */
  function detectLang() {
    // Per-page body attribute takes priority (works locally and in production)
    const pageLang = document.body && document.body.getAttribute('data-lang-current');
    if (pageLang && SUPPORTED.indexOf(pageLang) !== -1) return pageLang;
    // URL-based fallback: check for /ro/ segment anywhere in the path
    if (/\/ro(\/|$)/.test(window.location.pathname)) return 'ro';
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && SUPPORTED.indexOf(stored) !== -1) return stored;
    return 'en';
  }

  /* ── Apply all translations ── */
  function applyTranslations(lang) {
    const d = TRANSLATIONS[lang] || TRANSLATIONS.en;
    document.documentElement.lang = lang;
    if (d.pageTitle) document.title = d.pageTitle;

    const md = document.querySelector('meta[name="description"]');
    if (md && d.metaDescription) md.setAttribute('content', d.metaDescription);

    // Text content
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const k = el.getAttribute('data-i18n');
      if (d[k] != null) el.textContent = d[k];
    });
    // HTML content (for strings with markup)
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      const k = el.getAttribute('data-i18n-html');
      if (d[k] != null) el.innerHTML = d[k];
    });
    // Placeholders
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      const k = el.getAttribute('data-i18n-placeholder');
      if (d[k] != null) el.setAttribute('placeholder', d[k]);
    });
    // Aria-labels
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      const k = el.getAttribute('data-i18n-aria');
      if (d[k] != null) el.setAttribute('aria-label', d[k]);
    });
    // Alt text
    document.querySelectorAll('[data-i18n-alt]').forEach(function (el) {
      const k = el.getAttribute('data-i18n-alt');
      if (d[k] != null) el.setAttribute('alt', d[k]);
    });
    // Language toggle buttons
    document.querySelectorAll('[data-lang]').forEach(function (btn) {
      const active = btn.getAttribute('data-lang') === lang;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    localStorage.setItem(STORAGE_KEY, lang);

    // Re-stamp footer year after translations (prevents i18n overwriting dynamic year)
    GG.initFooterYear();
  }

  /* ── i18n init ── */
  function initI18n() {
    const lang = detectLang();
    applyTranslations(lang);
  }


  /* ── Active nav link highlight on scroll (home-page only) ── */
  function initNavHighlight() {
    const sections = document.querySelectorAll('section[id]');
    if (!sections.length) return;
    const navLinks = document.querySelectorAll('.nav-center a, .footer-nav a');
    let ticking = false;

    function update() {
      ticking = false;
      const scrollPos = window.scrollY + 120;
      sections.forEach(function (sec) {
        if (sec.offsetTop <= scrollPos && (sec.offsetTop + sec.offsetHeight) > scrollPos) {
          const id = sec.getAttribute('id');
          navLinks.forEach(function (a) {
            a.classList.toggle('is-current', a.getAttribute('href') === '#' + id);
          });
        }
      });
    }

    // Throttle to one update per animation frame
    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }, { passive: true });
  }

  /* ── Contact form — Formspree ── */
  function initForm() {
    const form = document.getElementById('contact-form');
    if (!form) return;

    function clearError(input) {
      input.removeAttribute('aria-invalid');
      const errEl = document.getElementById(input.getAttribute('aria-describedby'));
      if (errEl) errEl.textContent = '';
      input.classList.remove('is-invalid');
    }

    function setError(input, msg) {
      input.setAttribute('aria-invalid', 'true');
      const errEl = document.getElementById(input.getAttribute('aria-describedby'));
      if (errEl) errEl.textContent = msg;
      input.classList.add('is-invalid');
    }

    function validate() {
      const lang = localStorage.getItem(STORAGE_KEY) || 'en';
      const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
      const nm = form.querySelector('[name="name"]');
      const em = form.querySelector('[name="email"]');
      const ms = form.querySelector('[name="message"]');
      let ok = true;

      clearError(nm); clearError(em); clearError(ms);

      if (!nm.value.trim()) { setError(nm, dict.formErrorRequired || 'Required'); ok = false; }
      if (!em.value.trim() || !em.validity.valid) {
        setError(em, dict.formErrorEmail || 'Valid email required'); ok = false;
      }
      if (!ms.value.trim()) { setError(ms, dict.formErrorRequired || 'Required'); ok = false; }

      return ok;
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validate()) return;

      const lang = localStorage.getItem(STORAGE_KEY) || 'en';
      const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
      const btn = form.querySelector('[type="submit"]');
      const suc = form.querySelector('.form-success');

      // Loading state
      btn.disabled = true;
      btn.textContent = dict.formSubmitting || 'Sending…';

      fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { 'Accept': 'application/json' }
      })
      .then(function (res) {
        if (res.ok) {
          form.reset();
          if (suc) {
            suc.textContent = dict.formSuccess || 'Thank you — message sent!';
            suc.classList.add('is-visible');
            setTimeout(function () { suc.classList.remove('is-visible'); }, 8000);
          }
          btn.textContent = dict.formSubmit || 'Send enquiry';
          btn.disabled = false;
        } else {
          return res.json().then(function (data) {
            throw new Error(data && data.error ? data.error : 'Server error');
          });
        }
      })
      .catch(function (err) {
        btn.textContent = dict.formSubmit || 'Send enquiry';
        btn.disabled = false;
        // Show error in the message field's error span as a fallback
        const msErr = document.getElementById('f-message-error');
        if (msErr) msErr.textContent = 'Something went wrong — please try again or email directly.';
        console.error('Formspree error:', err);
      });
    });
  }


  /* ── Social media tabs ── */
  function initCreatorTabs() {
    const tabBtns = document.querySelectorAll('.creator-tab-btn');
    const tabPanels = document.querySelectorAll('.creator-tab-panel');
    if (!tabBtns.length) return;

    tabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const targetId = btn.getAttribute('aria-controls');

        tabBtns.forEach(function (b) {
          b.classList.remove('is-active');
          b.setAttribute('aria-selected', 'false');
        });
        tabPanels.forEach(function (p) {
          p.classList.remove('is-active');
        });

        btn.classList.add('is-active');
        btn.setAttribute('aria-selected', 'true');
        const panel = document.getElementById(targetId);
        if (panel) panel.classList.add('is-active');
      });
    });
  }

  /* ── Reels carousel dots + fade hint ── */
  function initReelsCarousel() {
    var reelsContainer = document.querySelector('.creator-reels');
    var dots = document.querySelectorAll('.reels-dot');
    var fadeHint = document.querySelector('.reels-fade-hint');
    if (!reelsContainer || !dots.length) return;

    var cards = reelsContainer.querySelectorAll('.reel-card');
    if (!cards.length) return;

    function getActiveIndex() {
      var scrollLeft = reelsContainer.scrollLeft;
      var containerWidth = reelsContainer.offsetWidth;
      var best = 0;
      var bestDist = Infinity;
      cards.forEach(function (card, i) {
        // Distance from card center to viewport center
        var cardCenter = card.offsetLeft + card.offsetWidth / 2 - scrollLeft;
        var dist = Math.abs(cardCenter - containerWidth / 2);
        if (dist < bestDist) { bestDist = dist; best = i; }
      });
      return best;
    }

    function updateDots() {
      var active = getActiveIndex();
      dots.forEach(function (d, i) {
        d.classList.toggle('is-active', i === active);
      });
      // Hide fade hint when scrolled to end
      if (fadeHint) {
        var atEnd = reelsContainer.scrollLeft + reelsContainer.offsetWidth >= reelsContainer.scrollWidth - 10;
        fadeHint.classList.toggle('is-hidden', atEnd);
      }
    }

    // Scroll to card on dot click
    dots.forEach(function (dot, i) {
      dot.addEventListener('click', function () {
        if (cards[i]) {
          var targetScroll = cards[i].offsetLeft - (reelsContainer.offsetWidth / 2 - cards[i].offsetWidth / 2);
          reelsContainer.scrollTo({ left: targetScroll, behavior: 'smooth' });
        }
      });
    });

    var scrollTimer;
    reelsContainer.addEventListener('scroll', function () {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(updateDots, 60);
    }, { passive: true });

    updateDots();
  }

  /* ── Smooth scroll for anchor links ── */
  function initSmoothScroll() {
    // Remove a leftover hash from the URL without scrolling or adding history.
    // Keeps home-page URLs clean (e.g. after arriving from the Journal page,
    // where nav links point to "../#section").
    function clearHash() {
      if (window.location.hash && window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }

    document.addEventListener('click', function (e) {
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;
      const id = link.getAttribute('href');
      if (id === '#' || id === '#top') {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        clearHash();
        return;
      }
      const tgt = document.querySelector(id);
      if (tgt) {
        e.preventDefault();
        const navEl = document.getElementById('nav');
        const nh = navEl ? navEl.offsetHeight : 0;
        window.scrollTo({
          top: tgt.getBoundingClientRect().top + window.scrollY - nh - 20,
          behavior: 'smooth'
        });
        clearHash();
      }
    });
  }

  /* ── Pointer-follow ambient glow (fine pointers only) ── */
  function initPointerGlow() {
    const glow = document.getElementById('bg-glow');
    if (!glow) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(pointer: fine)').matches;
    if (reduce || !fine) { glow.style.opacity = '0'; return; }

    let tx = window.innerWidth / 2, ty = window.innerHeight * 0.4;
    let cx = tx, cy = ty;
    window.addEventListener('pointermove', function (e) {
      tx = e.clientX; ty = e.clientY;
    }, { passive: true });

    (function loop() {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      glow.style.transform = 'translate(' + cx + 'px,' + cy + 'px) translate(-50%,-50%)';
      window.requestAnimationFrame(loop);
    })();
  }

  /* ── Count-up animation for proof numbers ── */
  function initStatCounters() {
    const nums = document.querySelectorAll('.proof-number');
    if (!nums.length || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const raw = (el.dataset.value || el.textContent).trim();
        const m = raw.match(/^(\D*)([\d.]+)(.*)$/);
        if (!m) { io.unobserve(el); return; }
        const prefix = m[1], end = parseFloat(m[2]), suffix = m[3];
        const decimals = (m[2].split('.')[1] || '').length;
        let start = null;
        function step(ts) {
          if (!start) start = ts;
          const p = Math.min((ts - start) / 1200, 1);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = prefix + (end * eased).toFixed(decimals) + suffix;
          if (p < 1) window.requestAnimationFrame(step);
          else el.textContent = prefix + end.toFixed(decimals) + suffix;
        }
        window.requestAnimationFrame(step);
        io.unobserve(el);
      });
    }, { threshold: 0.6 });

    nums.forEach(function (n) {
      n.dataset.value = n.textContent.trim();
      io.observe(n);
    });
  }


  /* ── Announcement popup (nZEB Expo Cluj-Napoca 2026) ── */
  function initPromoPopup() {
    const popup = document.getElementById('promo-popup');
    if (!popup) return;

    // Bump this key whenever a new campaign should re-show to past visitors
    const DISMISS_KEY = 'gg-promo-nzebexpo-2026-10';
    // Stop showing once the event has passed (after October 25, 2026, RO time)
    const HIDE_AFTER = Date.UTC(2026, 9, 25, 21, 0, 0); // ~end of Oct 25 in Romania (EET)

    if (Date.now() > HIDE_AFTER) return;
    try { if (localStorage.getItem(DISMISS_KEY) === '1') return; } catch (e) {}

    let lastFocus = null;

    function open() {
      lastFocus = document.activeElement;
      popup.classList.add('is-open');
      popup.setAttribute('aria-hidden', 'false');
      document.body.classList.add('promo-open');
      const btn = popup.querySelector('.promo-popup-close');
      if (btn) btn.focus();
    }
    function close() {
      popup.classList.remove('is-open');
      popup.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('promo-open');
      try { localStorage.setItem(DISMISS_KEY, '1'); } catch (e) {}
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    }

    // Dismiss via ×, "Maybe later", thumbnail or CTA links
    popup.querySelectorAll('[data-promo-close]').forEach(function (el) {
      el.addEventListener('click', close);
    });
    // Dismiss by clicking the backdrop (outside the card)
    popup.addEventListener('click', function (e) { if (e.target === popup) close(); });
    // Dismiss with Escape
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && popup.classList.contains('is-open')) close();
    });

    // Gentle delayed entrance
    window.setTimeout(open, 1100);
  }


  /* ── Init everything ── */
  function init() {
    initI18n();
    GG.initNav();          // shared: scroll/hide + hamburger
    initNavHighlight();    // home-only: active link on scroll
    initForm();
    initCreatorTabs();
    initReelsCarousel();
    GG.initReveal();       // shared: IntersectionObserver reveal
    initSmoothScroll();
    initPointerGlow();     // ambient accent glow
    initStatCounters();    // proof numbers count-up
    initPromoPopup();      // announcement popup (show-once, dismissible)
    // Note: lang switch is handled by i18n (applyTranslations sets up buttons),
    // but redirect behaviour comes from shared.js
    GG.initLangSwitch();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
