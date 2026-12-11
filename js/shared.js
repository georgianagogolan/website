/**
 * shared.js — Common behaviour shared across all pages
 * Navigation scroll/hide, hamburger menu, language switch, scroll reveal, footer year
 */
const GG = (function () {
  'use strict';

  /* ── Navigation scroll/hide ── */
  function initNav() {
    const nav = document.getElementById('nav');
    const hb  = document.getElementById('nav-hamburger');
    const mm  = document.getElementById('mobile-menu');
    if (!nav) return;

    let lastScroll = 0;
    window.addEventListener('scroll', function () {
      nav.classList.toggle('scrolled', window.scrollY > 60);
      if (window.scrollY > 400) {
        nav.classList.toggle('nav-hidden', window.scrollY > lastScroll);
      } else {
        nav.classList.remove('nav-hidden');
      }
      lastScroll = window.scrollY;
    }, { passive: true });

    // Hamburger / mobile menu
    if (hb && mm) {
      var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

      function getFocusable() {
        return Array.prototype.slice.call(mm.querySelectorAll(FOCUSABLE))
          .filter(function (el) { return el.offsetParent !== null; });
      }

      // Trap Tab focus within the open menu
      function trapFocus(e) {
        if (e.key !== 'Tab') return;
        var f = getFocusable();
        if (!f.length) return;
        var first = f[0];
        var last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }

      function openMenu() {
        hb.classList.add('is-open');
        mm.classList.add('is-open');
        hb.setAttribute('aria-expanded', 'true');
        document.body.classList.add('menu-open'); // lock background scroll
        mm.addEventListener('keydown', trapFocus);
        // Move focus into the menu for keyboard users
        var f = getFocusable();
        if (f.length) f[0].focus();
      }
      function closeMenu() {
        hb.classList.remove('is-open');
        mm.classList.remove('is-open');
        hb.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('menu-open');
        mm.removeEventListener('keydown', trapFocus);
      }

      hb.addEventListener('click', function () {
        hb.classList.contains('is-open') ? closeMenu() : openMenu();
      });

      // Close when a nav link is clicked
      mm.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', closeMenu);
      });

      // Inject close (×) button if not already present
      if (!mm.querySelector('.mobile-menu-close')) {
        var closeBtn = document.createElement('button');
        closeBtn.className = 'mobile-menu-close';
        closeBtn.type = 'button';
        closeBtn.setAttribute('aria-label', 'Close navigation menu');
        closeBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><line x1="1" y1="1" x2="15" y2="15" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><line x1="15" y1="1" x2="1" y2="15" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
        mm.prepend(closeBtn);
        closeBtn.addEventListener('click', function () {
          closeMenu();
          hb.focus();
        });
      }

      // ESC key closes the menu
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && mm.classList.contains('is-open')) {
          closeMenu();
          hb.focus();
        }
      });
    }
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

    if (!('IntersectionObserver' in window)) {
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

    els.forEach(function (el) { observer.observe(el); });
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
    initFooterYear: initFooterYear
  };
})();

