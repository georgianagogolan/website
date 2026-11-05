/**
 * blog.js — behaviour specific to Designing La Dolce Vita journal pages
 * Shared nav, scroll-reveal, lang switch & footer year come from shared.js (GG global).
 * This file handles: newsletter form (blog variant)
 */
(function () {
  'use strict';

  /* ── Newsletter form (blog variant — works for journal index and article pages) ── */
  function initBlogNewsletter() {
    var nlForm = document.querySelector('.newsletter-form');
    if (!nlForm) return;

    var emailInput = nlForm.querySelector('[name="email"]');
    var emailErr   = nlForm.querySelector('.form-error');
    var cInput     = nlForm.querySelector('[name="gdpr_consent"]');
    var cErr       = nlForm.querySelector('.consent-error');
    var btn        = nlForm.querySelector('button[type="submit"]');
    var btnLabel   = btn ? btn.textContent : '';
    var suc        = nlForm.querySelector('.form-success');

    if (!emailInput || !cInput || !window.fetch || !window.FormData) return;

    if (cInput && cErr) {
      cInput.addEventListener('change', function () {
        if (cInput.checked) { cErr.classList.remove('is-visible'); }
      });
    }

    function done() {
      if (btn) { btn.textContent = btnLabel; btn.disabled = false; }
    }

    nlForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var invalid = null;

      if (emailErr) { emailErr.textContent = ''; }
      if (emailInput) { emailInput.classList.remove('is-invalid'); emailInput.removeAttribute('aria-invalid'); }
      if (cErr) { cErr.classList.remove('is-visible'); }

      var email = emailInput ? emailInput.value.trim() : '';
      if (!GG.isEmail(email)) {
        invalid = emailInput;
        if (emailInput) { emailInput.classList.add('is-invalid'); emailInput.setAttribute('aria-invalid', 'true'); }
        if (emailErr) { emailErr.textContent = GG.t('email'); }
      }
      if (!cInput || !cInput.checked) {
        invalid = invalid || cInput;
        if (cErr) {
          // Re-set the text so screen readers announce the alert.
          cErr.textContent = GG.t('consent');
          cErr.classList.add('is-visible');
        }
      }
      if (invalid) { if (invalid.focus) invalid.focus(); return; }

      if (btn) { btn.disabled = true; btn.textContent = GG.t('sending'); }

      var controller = window.AbortController ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;

      fetch(nlForm.action, {
        method: 'POST',
        body: new FormData(nlForm),
        headers: { Accept: 'application/json' },
        signal: controller ? controller.signal : undefined
      })
        .then(function (res) {
          if (!res.ok) { throw new Error('Formspree responded ' + res.status); }
          nlForm.reset();
          if (suc) {
            suc.textContent = GG.t('newsletterSuccess');
            suc.classList.add('is-visible');
            setTimeout(function () { suc.classList.remove('is-visible'); }, 6000);
          }
        })
        .catch(function (err) {
          if (emailErr) { emailErr.textContent = GG.t('newsletterError'); }
          console.error('Newsletter form error:', err);
        })
        .then(function () {
          clearTimeout(timer);
          done();
        });
    });
    nlForm.noValidate = true;
  }

  /* ── Init ── */
  function init() {
    GG.run([
      GG.initNav,
      GG.initLangSwitch,
      function () { GG.initReveal({ threshold: 0.06 }); },
      GG.initFooterYear,
      initBlogNewsletter
    ]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
