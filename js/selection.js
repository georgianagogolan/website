/* The Selection: filters, grid density, gallery counter, outbound click tracking.
   The header, phone menu, search and footer come from shared.js, as on every other page. */
(function () {
  'use strict';

  var d = document;
  var FOCUSABLE = 'a[href], button:not([disabled]), summary, input, select, textarea, [tabindex]:not([tabindex="-1"])';
  var i18n = {};

  function fmt(s, v) {
    return String(s || '').replace(/\{(\w+)\}/g, function (_, k) { return v[k] != null ? v[k] : ''; });
  }

  function countText(n) {
    var ro = d.documentElement.lang === 'ro';
    var key = n === 1 ? 'countOne' : (ro && n !== 0 && (n % 100 === 0 || n % 100 >= 20)) ? 'countMany' : 'countOther';
    return fmt(i18n[key], { n: n });
  }

  function visibleFocusables(root) {
    return Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), function (el) {
      return el.offsetParent !== null || el === d.activeElement;
    });
  }

  function trapTab(root, e) {
    if (e.key !== 'Tab') return;
    var f = visibleFocusables(root);
    if (!f.length) return;
    var first = f[0];
    var last = f[f.length - 1];
    if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function lockScroll(on) { d.body.classList.toggle('sel-locked', on); }

  /* Opens a modal panel (filter sheet) with Esc, focus trap and focus return. */
  function modal(panel, opener, closers, scrim) {
    function onKey(e) {
      if (e.key === 'Escape') { close(); return; }
      trapTab(panel, e);
    }
    function open() {
      panel.hidden = false;
      if (scrim) scrim.hidden = false;
      opener.setAttribute('aria-expanded', 'true');
      lockScroll(true);
      panel.addEventListener('keydown', onKey);
      var f = visibleFocusables(panel);
      if (f.length) f[0].focus();
    }
    function close(noFocus) {
      if (panel.hidden) return;
      panel.hidden = true;
      if (scrim) scrim.hidden = true;
      opener.setAttribute('aria-expanded', 'false');
      lockScroll(false);
      panel.removeEventListener('keydown', onKey);
      if (!noFocus) opener.focus();
    }
    opener.addEventListener('click', function () { panel.hidden ? open() : close(); });
    closers.forEach(function (c) { if (c) c.addEventListener('click', function () { close(); }); });
    return { open: open, close: close };
  }

  function sizeGridImages(grid) {
    var media = grid.querySelector('.sel-card:not([hidden]) .sel-card__media');
    if (!media) return;
    var width = Math.ceil(media.getBoundingClientRect().width);
    if (width <= 0) return;
    var sizes = width + 'px';
    grid.querySelectorAll('.sel-card__media img[srcset]').forEach(function (img) {
      if (img.sizes !== sizes) img.sizes = sizes;
    });
  }

  function initShop() {
    var shop = d.getElementById('sel-shop');
    if (!shop) return;
    try { i18n = JSON.parse(d.getElementById('sel-i18n').textContent); } catch (e) { i18n = {}; }

    var grid = shop.querySelector('.sel-grid');
    var cards = Array.prototype.slice.call(grid.querySelectorAll('.sel-card'));
    var opts = Array.prototype.slice.call(shop.querySelectorAll('.sel-opt'));
    var subGroup = shop.querySelector('.sel-fgroup[data-group="sub"]');
    var countEl = shop.querySelector('[data-sel-count]');
    var showBtn = shop.querySelector('.sel-filters__show');
    var chips = shop.querySelector('.sel-chips');
    var badge = shop.querySelector('.sel-badge');
    var empty = shop.querySelector('.sel-empty');
    var toggle = shop.querySelector('.sel-toolbar__filter');
    var sheet = d.getElementById('sel-filters');
    var state = { cat: '', sub: '', col: '' };
    var KEYS = ['cat', 'sub', 'col'];

    function optFor(group, value) {
      for (var i = 0; i < opts.length; i++) {
        if (opts[i].dataset.group === group && opts[i].dataset.value === value) return opts[i];
      }
      return null;
    }

    var params = new URLSearchParams(location.search);
    KEYS.forEach(function (k) {
      var v = params.get(k);
      if (v && optFor(k, v)) state[k] = v;
    });
    if (state.sub) {
      var parent = optFor('sub', state.sub).dataset.parent;
      if (parent) state.cat = parent;
    }

    function syncUrl() {
      var p = new URLSearchParams(location.search);
      KEYS.forEach(function (k) { state[k] ? p.set(k, state[k]) : p.delete(k); });
      var qs = p.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    }

    function render(updateUrl) {
      var n = 0;
      cards.forEach(function (c) {
        var ok = (!state.cat || c.dataset.cat === state.cat) &&
          (!state.sub || c.dataset.sub === state.sub) &&
          (!state.col || (' ' + c.dataset.col + ' ').indexOf(' ' + state.col + ' ') > -1);
        c.hidden = !ok;
        if (ok) n++;
      });

      opts.forEach(function (b) {
        var g = b.dataset.group;
        b.setAttribute('aria-pressed', String(state[g] === b.dataset.value));
        if (b.dataset.parent) b.hidden = b.dataset.parent !== state.cat;
      });
      if (subGroup) subGroup.hidden = !state.cat;

      var txt = countText(n);
      if (countEl) countEl.textContent = txt;
      if (showBtn) showBtn.textContent = fmt(i18n.showTemplate, { count: txt });
      if (empty) empty.hidden = n > 0;

      var active = KEYS.filter(function (k) { return state[k]; });
      if (badge) { badge.hidden = !active.length; badge.textContent = String(active.length); }
      if (chips) {
        chips.textContent = '';
        active.forEach(function (k) {
          var o = optFor(k, state[k]);
          var name = o ? o.textContent.trim() : state[k];
          var chip = d.createElement('button');
          chip.type = 'button';
          chip.className = 'sel-chip';
          chip.setAttribute('aria-label', fmt(i18n.removeFilter, { name: name }));
          var label = d.createElement('span');
          label.textContent = name;
          var x = d.createElement('span');
          x.setAttribute('aria-hidden', 'true');
          x.textContent = '×';
          chip.appendChild(label);
          chip.appendChild(x);
          chip.addEventListener('click', function () { set(k, ''); toggle.focus(); });
          chips.appendChild(chip);
        });
      }
      if (updateUrl) syncUrl();
      sizeGridImages(grid);
    }

    function set(group, value) {
      state[group] = value;
      if (group === 'cat') state.sub = '';
      render(true);
    }

    opts.forEach(function (b) {
      b.addEventListener('click', function () { set(b.dataset.group, b.dataset.value); });
    });

    var scrim = shop.querySelector('.sel-scrim');
    if (sheet && toggle) {
      modal(sheet, toggle, [sheet.querySelector('.sel-filters__close'), showBtn, scrim], scrim);
      shop.querySelector('.sel-filters__clear').addEventListener('click', function () {
        KEYS.forEach(function (k) { state[k] = ''; });
        render(true);
      });
    }

    var colBtns = Array.prototype.slice.call(shop.querySelectorAll('.sel-colbtn'));
    colBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var scope = b.dataset.scope;
        grid.style.setProperty('--cols-' + scope, b.dataset.cols);
        sizeGridImages(grid);
        colBtns.forEach(function (o) {
          if (o.dataset.scope === scope) o.setAttribute('aria-pressed', String(o === b));
        });
      });
    });

    render(false);
  }

  function initGridImages() {
    var grids = d.querySelectorAll('.sel-grid');
    if (!grids.length) return;
    var observer = window.ResizeObserver ? new ResizeObserver(function (entries) {
      entries.forEach(function (entry) { sizeGridImages(entry.target); });
    }) : null;
    grids.forEach(function (grid) {
      sizeGridImages(grid);
      if (observer) observer.observe(grid);
    });
    if (!observer) {
      window.addEventListener('resize', function () {
        grids.forEach(sizeGridImages);
      }, { passive: true });
    }
  }

  function initGallery() {
    var g = d.querySelector('.sel-gallery');
    var out = d.querySelector('.sel-gallery__count');
    if (!g || !out) return;
    var total = g.children.length;
    g.addEventListener('scroll', function () {
      var i = Math.round(g.scrollLeft / Math.max(g.clientWidth, 1));
      out.textContent = Math.min(i + 1, total) + ' / ' + total;
    }, { passive: true });
  }

  /* Sends "View at brand" clicks to whichever analytics tool is installed (Plausible, Umami, GA4/GTM). */
  function track(e) {
    var a = e.target.closest && e.target.closest('a[data-track="view-at"]');
    if (!a) return;
    var props = {
      product: a.dataset.product,
      brand: a.dataset.brand,
      slug: a.dataset.slug,
      lang: d.documentElement.lang
    };
    try {
      if (typeof window.plausible === 'function') window.plausible('View at brand', { props: props });
      if (window.umami && typeof window.umami.track === 'function') window.umami.track('view-at-brand', props);
      if (typeof window.gtag === 'function') window.gtag('event', 'view_at_brand', props);
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({ event: 'view_at_brand' }, props));
      d.dispatchEvent(new CustomEvent('selection:view-at', { detail: props }));
    } catch (err) { /* tracking must never block the link */ }
  }

  function init() {
    GG.run([GG.initNav, GG.initLangSwitch, GG.initFooterYear]);
    initShop();
    initGridImages();
    initGallery();
    d.addEventListener('click', track);
    d.addEventListener('auxclick', track);
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init);
  else init();
})();
