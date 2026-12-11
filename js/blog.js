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

    if (cInput && cErr) {
      cInput.addEventListener('change', function () {
        if (cInput.checked) { cErr.classList.remove('is-visible'); }
      });
    }

    nlForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var valid = true;

      if (emailErr) { emailErr.textContent = ''; }
      if (emailInput) { emailInput.classList.remove('is-invalid'); }
      if (cErr) { cErr.classList.remove('is-visible'); }

      var email = emailInput ? emailInput.value.trim() : '';
      if (!email || email.indexOf('@') === -1) {
        valid = false;
        if (emailInput) { emailInput.classList.add('is-invalid'); }
        if (emailErr) { emailErr.textContent = 'Please enter a valid email address.'; }
      }
      if (!cInput || !cInput.checked) {
        valid = false;
        if (cErr) { cErr.classList.add('is-visible'); }
      }
      if (!valid) { return; }

      var btn = nlForm.querySelector('button[type="submit"]');
      var suc = nlForm.querySelector('.form-success');
      if (btn) { btn.disabled = true; btn.textContent = 'Sending\u2026'; }

      fetch(nlForm.action, {
        method: 'POST',
        body: new FormData(nlForm),
        headers: { Accept: 'application/json' }
      })
        .then(function (res) {
          if (res.ok) {
            nlForm.reset();
            if (suc) {
              suc.textContent = 'Thank you \u2014 you\u2019re subscribed!';
              suc.classList.add('is-visible');
              setTimeout(function () { suc.classList.remove('is-visible'); }, 6000);
            }
          } else {
            throw new Error();
          }
          if (btn) { btn.textContent = 'Subscribe'; btn.disabled = false; }
        })
        .catch(function () {
          if (emailErr) { emailErr.textContent = 'Something went wrong \u2014 please try again.'; }
          if (btn) { btn.textContent = 'Subscribe'; btn.disabled = false; }
        });
    });
  }

  /* ── Init ── */
  function init() {
    GG.initNav();
    GG.initLangSwitch();
    GG.initReveal({ threshold: 0.06 });
    GG.initFooterYear();
    initBlogNewsletter();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
