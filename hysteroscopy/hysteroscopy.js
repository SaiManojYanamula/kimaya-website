/* ============================================================
   Nova IVF Fertility — Hysteroscopy Pages JS
   Shared across all hysteroscopy treatment sub-pages
   ============================================================ */

'use strict';

document.addEventListener('DOMContentLoaded', function () {
  initMobileMenu();
  initMobileSubMenus();
  initHeaderScroll();
  initFaqAccordion();
  initScrollReveal();
  initFormSubmit();
  initGlobalImageFallback();
});

/* ── GLOBAL IMAGE FALLBACK ─────────────────────────────────── */
var PICSUM_SEEDS = [
  'medical01','fertility02','doctor03','hospital04','wellness05',
  'clinic06','baby07','science08','lab09','health10'
];
var _seedIdx = 0;
function initGlobalImageFallback() {
  function applyFallback(img) {
    if (img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = '1';
    var w = img.naturalWidth  || img.width  || 600;
    var h = img.naturalHeight || img.height || 400;
    var seed = PICSUM_SEEDS[_seedIdx % PICSUM_SEEDS.length];
    _seedIdx++;
    img.src = 'https://picsum.photos/seed/' + seed + '/' + w + '/' + h;
    img.onerror = null;
  }
  document.querySelectorAll('img').forEach(function (img) {
    if (img.complete && img.naturalWidth === 0) {
      applyFallback(img);
    } else {
      img.addEventListener('error', function () { applyFallback(this); });
    }
  });
  var observer = new MutationObserver(function (mutations) {
    mutations.forEach(function (m) {
      m.addedNodes.forEach(function (node) {
        if (node.tagName === 'IMG') node.addEventListener('error', function () { applyFallback(this); });
        if (node.querySelectorAll) node.querySelectorAll('img').forEach(function (img) { img.addEventListener('error', function () { applyFallback(this); }); });
      });
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

/* ── MOBILE MENU ───────────────────────────────────────────── */
function initMobileMenu() {
  var hamburger   = document.getElementById('hamburger');
  var mobileMenu  = document.getElementById('mobileMenu');
  var mobileClose = document.getElementById('mobileClose');
  if (!hamburger || !mobileMenu) return;

  hamburger.addEventListener('click', function () {
    mobileMenu.classList.add('open');
    document.body.style.overflow = 'hidden';
  });

  function closeMenu() {
    mobileMenu.classList.remove('open');
    document.body.style.overflow = '';
  }

  if (mobileClose) mobileClose.addEventListener('click', closeMenu);
  mobileMenu.addEventListener('click', function (e) { if (e.target === mobileMenu) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
}

/* ── MOBILE SUB-MENUS ─────────────────────────────────────── */
function initMobileSubMenus() {
  document.querySelectorAll('.mobile-toggle').forEach(function (toggle) {
    toggle.addEventListener('click', function (e) {
      e.preventDefault();
      var sub = this.closest('.mobile-nav-item').querySelector('.mobile-sub');
      if (sub) sub.classList.toggle('open');
    });
  });
}

/* ── HEADER SHADOW ON SCROLL ──────────────────────────────── */
function initHeaderScroll() {
  var header = document.getElementById('header');
  if (!header) return;
  window.addEventListener('scroll', function () {
    header.style.boxShadow = window.scrollY > 60
      ? '0 4px 24px rgba(0,0,0,.14)'
      : '0 2px 16px rgba(0,0,0,.08)';
  });
}

/* ── FAQ ACCORDION ────────────────────────────────────────── */
function initFaqAccordion() {
  document.querySelectorAll('.faq-question').forEach(function (q) {
    q.addEventListener('click', function () {
      var item     = this.closest('.faq-item');
      var isOpen   = item.classList.contains('open');
      // Close all
      document.querySelectorAll('.faq-item').forEach(function (i) { i.classList.remove('open'); });
      // Toggle clicked
      if (!isOpen) item.classList.add('open');
    });
  });
}

/* ── SCROLL REVEAL ────────────────────────────────────────── */
function initScrollReveal() {
  var selector = '.symptom-card, .related-card, .timeline-step, .info-box, .check-item';
  var elements = document.querySelectorAll(selector);
  if (!elements.length) return;

  elements.forEach(function (el) {
    el.style.opacity   = '0';
    el.style.transform = 'translateY(20px)';
    el.style.transition = 'opacity .5s ease, transform .5s ease';
  });

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry, i) {
      if (!entry.isIntersecting) return;
      setTimeout(function () {
        entry.target.style.opacity   = '1';
        entry.target.style.transform = 'translateY(0)';
      }, 60 * (i % 6));
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.1 });

  elements.forEach(function (el) { observer.observe(el); });
}

/* ── FORM SUBMIT ──────────────────────────────────────────── */
function initFormSubmit() {
  var form = document.getElementById('treatmentForm');
  if (!form) return;

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var nameField  = form.querySelector('[name="full_name"]');
    var phoneField = form.querySelector('[name="phone"]');
    var btn        = form.querySelector('button[type="submit"]');
    var origTxt    = btn.textContent;

    if (!nameField.value.trim()) { highlightError(nameField); return; }
    if (!phoneField.value.trim() || !/^\+?[\d\s\-]{7,15}$/.test(phoneField.value.trim())) {
      highlightError(phoneField);
      return;
    }

    btn.textContent = 'Submitting…';
    btn.disabled = true;

    setTimeout(function () {
      btn.textContent = '✅ Request Sent!';
      btn.style.background = '#28a745';
      form.reset();
      setTimeout(function () {
        btn.textContent = origTxt;
        btn.disabled = false;
        btn.style.background = '';
      }, 3000);
    }, 1200);
  });
}

function highlightError(field) {
  field.style.borderColor = '#dc3545';
  field.focus();
  setTimeout(function () { field.style.borderColor = ''; }, 3000);
}
