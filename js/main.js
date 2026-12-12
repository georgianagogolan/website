/**
 * Georgiana Gogolan — Main Script (home pages)
 * Contact form, social tabs, reels carousel, smooth scroll, ambient glow, stat counters.
 * Page copy is static HTML (EN and RO are separate pages). Depends on: shared.js (GG global)
 */
(function () {
  'use strict';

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

    const TIMEOUT_MS = 15000;
    const btn = form.querySelector('[type="submit"]');
    const btnLabel = btn.textContent;
    const suc = form.querySelector('.form-success');
    const status = form.querySelector('.form-status');
    const fields = ['name', 'email', 'message'].map(function (n) { return form.querySelector('[name="' + n + '"]'); });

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

    // Returns the first invalid field, or null when the form is valid.
    function validate() {
      let firstInvalid = null;
      fields.forEach(function (input) {
        clearError(input);
        const value = input.value.trim();
        let msg = '';
        if (input.name === 'email') {
          if (!GG.isEmail(value)) msg = GG.t('email');
        } else if (!value) {
          msg = GG.t('required');
        }
        if (msg) {
          setError(input, msg);
          if (!firstInvalid) firstInvalid = input;
        }
      });
      return firstInvalid;
    }

    function showServerError() {
      if (!status) return;
      const emailLink = form.closest('.contact-grid').querySelector('a[href^="mailto:"]');
      status.textContent = GG.t('serverError');
      if (emailLink) {
        const a = document.createElement('a');
        a.href = emailLink.getAttribute('href');
        a.textContent = emailLink.textContent.trim();
        status.appendChild(a);
        status.appendChild(document.createTextNode('.'));
      }
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (status) status.textContent = '';
      const invalid = validate();
      if (invalid) { invalid.focus(); return; }

      btn.disabled = true;
      btn.textContent = GG.t('sending');

      const controller = window.AbortController ? new AbortController() : null;
      const timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : null;

      fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { 'Accept': 'application/json' },
        signal: controller ? controller.signal : undefined
      })
      .then(function (res) {
        if (!res.ok) throw new Error('Formspree responded ' + res.status);
        form.reset();
        if (suc) {
          suc.textContent = GG.t('contactSuccess');
          suc.classList.add('is-visible');
          setTimeout(function () { suc.classList.remove('is-visible'); }, 8000);
        }
      })
      .catch(function (err) {
        showServerError();
        console.error('Contact form error:', err);
      })
      .then(function () {
        clearTimeout(timer);
        btn.textContent = btnLabel;
        btn.disabled = false;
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
          reelsContainer.scrollTo({ left: targetScroll, behavior: GG.scrollBehavior() });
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
        if (id === '#top') focusTarget(document.getElementById('top'));
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: GG.scrollBehavior() });
        clearHash();
        return;
      }
      const tgt = document.querySelector(id);
      if (tgt) {
        focusTarget(tgt);
        if (link.classList.contains('skip-link')) return;
        e.preventDefault();
        const top = tgt.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: top - navOffset(top), behavior: GG.scrollBehavior() });
        clearHash();
      }
    });

    function focusTarget(target) {
      if (!target) return;
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }

    // shared.js hides the header while scrolling down past 400px and shows it when scrolling up,
    // so only leave room for it when the header will still be visible on arrival.
    function navOffset(targetY) {
      const navEl = document.getElementById('nav');
      if (!navEl || (targetY > window.scrollY && targetY > 400)) return 0;
      return navEl.offsetHeight;
    }
  }

  /* ── Pointer-follow ambient glow (fine pointers only) ── */
  function initPointerGlow() {
    const glow = document.getElementById('bg-glow');
    if (!glow) return;
    const fine = window.matchMedia('(pointer: fine)').matches;
    if (GG.prefersReducedMotion() || !fine) { glow.style.opacity = '0'; return; }

    let tx = window.innerWidth / 2, ty = window.innerHeight * 0.4;
    let cx = tx, cy = ty;
    let running = false;

    // Animates only while the glow is catching up with the pointer.
    function step() {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      glow.style.transform = 'translate(' + cx + 'px,' + cy + 'px) translate(-50%,-50%)';
      if (Math.abs(tx - cx) > 0.5 || Math.abs(ty - cy) > 0.5) {
        window.requestAnimationFrame(step);
      } else {
        running = false;
      }
    }

    window.addEventListener('pointermove', function (e) {
      tx = e.clientX; ty = e.clientY;
      if (!running) {
        running = true;
        window.requestAnimationFrame(step);
      }
    }, { passive: true });

    glow.style.transform = 'translate(' + cx + 'px,' + cy + 'px) translate(-50%,-50%)';
  }

  /* ── Count-up animation for proof numbers ── */
  function initStatCounters() {
    const nums = document.querySelectorAll('.proof-number');
    if (!nums.length || !('IntersectionObserver' in window)) return;
    if (GG.prefersReducedMotion()) return;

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


  /* ── Project photos: open large, with previous/next (without JavaScript the link opens the photo itself) ── */
  function initProjectViewer() {
    const tiles = Array.from(document.querySelectorAll('a.pm-item'));
    if (!tiles.length || !window.HTMLDialogElement) return;
    const ro = document.documentElement.lang === 'ro';
    const icon = function (d) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
    };
    const dlg = document.createElement('dialog');
    dlg.className = 'pm-viewer';
    dlg.setAttribute('aria-label', ro ? 'Fotografie proiect' : 'Project photo');
    dlg.innerHTML =
      '<button type="button" class="pm-viewer-close" aria-label="' + (ro ? 'Închide' : 'Close') + '">' + icon('M5 5l14 14M19 5L5 19') + '</button>' +
      '<img alt="">' +
      '<div class="pm-viewer-bar">' +
        '<button type="button" class="pm-viewer-prev" aria-label="' + (ro ? 'Proiectul anterior' : 'Previous project') + '">' + icon('M15 5l-7 7 7 7') + '</button>' +
        '<div class="pm-viewer-text" aria-live="polite"><p class="pm-viewer-title"></p><p class="pm-viewer-meta"></p></div>' +
        '<button type="button" class="pm-viewer-next" aria-label="' + (ro ? 'Proiectul următor' : 'Next project') + '">' + icon('M9 5l7 7-7 7') + '</button>' +
      '</div>';
    document.body.appendChild(dlg);
    const img = dlg.querySelector('img');
    let current = 0;

    function show(i) {
      current = (i + tiles.length) % tiles.length;
      const tile = tiles[current];
      img.src = tile.href;
      img.alt = tile.querySelector('img').alt;
      dlg.querySelector('.pm-viewer-title').textContent = tile.querySelector('h3').textContent;
      dlg.querySelector('.pm-viewer-meta').textContent = tile.querySelector('.pm-overlay span').textContent;
    }

    tiles.forEach(function (tile, i) {
      tile.addEventListener('click', function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        show(i);
        dlg.showModal();
        document.documentElement.style.overflow = 'hidden';
      });
    });
    dlg.querySelector('.pm-viewer-prev').addEventListener('click', function () { show(current - 1); });
    dlg.querySelector('.pm-viewer-next').addEventListener('click', function () { show(current + 1); });
    dlg.querySelector('.pm-viewer-close').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === img || e.target === dlg) dlg.close(); });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
    });
    // The browser returns focus to the photo that was opened.
    dlg.addEventListener('close', function () { document.documentElement.style.overflow = ''; });
  }

  /* ── Init everything ── */
  function init() {
    GG.run([
      GG.initNav,          // shared: scroll/hide + hamburger
      GG.initReveal,       // shared: IntersectionObserver reveal
      GG.initFooterYear,
      GG.initLangSwitch,   // shared: redirect to the other language page
      initNavHighlight,    // home-only: active link on scroll
      initForm,
      initCreatorTabs,
      initReelsCarousel,
      initSmoothScroll,
      initPointerGlow,     // ambient accent glow
      initProjectViewer,   // project photos, opened large
      initStatCounters     // proof numbers count-up
    ]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
