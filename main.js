/* ============================================================
   Nova IVF Fertility — main.js
   All interactive behaviour: nav, counters, form, scroll
   ============================================================ */

'use strict';

/* ── DOM Ready ─────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', function () {
  initGlobalImageFallback();
  initMobileMenu();
  initSmoothScroll();
  initCounters();
  initScrollReveal();
  initHeaderScroll();
  initMobileSubMenus();
  initBannerCarousel();
  initApptModal();
});

/* ── GLOBAL IMAGE FALLBACK ─────────────────────────────────── */
// Any image that fails to load (broken local path) gets a
// relevant Picsum photo so the layout never looks broken.
var PICSUM_SEEDS = [
  'medical01','fertility02','doctor03','hospital04','wellness05',
  'clinic06','baby07','science08','lab09','health10'
];
var seedIdx = 0;

function initGlobalImageFallback() {
  function applyFallback(img) {
    if (img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = '1';
    var w = img.naturalWidth  || img.width  || 600;
    var h = img.naturalHeight || img.height || 400;
    // Use the element's existing onerror seed if available, else cycle through seeds
    var seed = PICSUM_SEEDS[seedIdx % PICSUM_SEEDS.length];
    seedIdx++;
    img.src = 'https://picsum.photos/seed/' + seed + '/' + w + '/' + h;
    img.onerror = null; // prevent loop
  }

  // Attach to all current images
  document.querySelectorAll('img').forEach(function(img) {
    if (img.complete && img.naturalWidth === 0) {
      applyFallback(img);
    } else {
      img.addEventListener('error', function() { applyFallback(this); });
    }
  });

  // Catch any images added later (e.g. by JS)
  var observer = new MutationObserver(function(mutations) {
    mutations.forEach(function(m) {
      m.addedNodes.forEach(function(node) {
        if (node.tagName === 'IMG') {
          node.addEventListener('error', function() { applyFallback(this); });
        }
        if (node.querySelectorAll) {
          node.querySelectorAll('img').forEach(function(img) {
            img.addEventListener('error', function() { applyFallback(this); });
          });
        }
      });
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

/* ── MOBILE MENU ───────────────────────────────────────────── */
function initMobileMenu() {
  var hamburger  = document.getElementById('hamburger');
  var mobileMenu = document.getElementById('mobileMenu');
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

  // Close on backdrop click
  mobileMenu.addEventListener('click', function (e) {
    if (e.target === mobileMenu) closeMenu();
  });

  // ESC key
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeMenu();
  });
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

/* ── SMOOTH SCROLL ────────────────────────────────────────── */
function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
    anchor.addEventListener('click', function (e) {
      var target = document.querySelector(this.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

/* ── HEADER SHADOW ON SCROLL ──────────────────────────────── */
function initHeaderScroll() {
  var header = document.getElementById('header');
  if (!header) return;
  window.addEventListener('scroll', function () {
    if (window.scrollY > 60) {
      header.style.boxShadow = '0 4px 24px rgba(0,0,0,.14)';
    } else {
      header.style.boxShadow = '0 2px 16px rgba(0,0,0,.08)';
    }
  });
}

/* ── COUNTER ANIMATION ────────────────────────────────────── */
function initCounters() {
  var counters = document.querySelectorAll('.number[data-target]');
  if (!counters.length) return;

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      var el     = entry.target;
      var target = parseInt(el.getAttribute('data-target'), 10);
      var start  = 0;
      var duration = 1600;
      var step = Math.ceil(target / (duration / 16));

      var timer = setInterval(function () {
        start += step;
        if (start >= target) {
          el.textContent = target;
          clearInterval(timer);
        } else {
          el.textContent = start;
        }
      }, 16);

      observer.unobserve(el);
    });
  }, { threshold: 0.4 });

  counters.forEach(function (c) { observer.observe(c); });
}

/* ── SCROLL REVEAL ────────────────────────────────────────── */
function initScrollReveal() {
  var elements = document.querySelectorAll(
    '.service-card, .treatment-card, .blog-card, .why-point, .stat-card, .step, .welcome-lead, .welcome-feature, .welcome-visual'
  );
  if (!elements.length) return;

  // Initial hidden state
  elements.forEach(function (el) {
    el.style.opacity    = '0';
    el.style.transform  = 'translateY(24px)';
    el.style.transition = 'opacity .5s ease, transform .5s ease';
  });

  var revealObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry, i) {
      if (!entry.isIntersecting) return;
      setTimeout(function () {
        entry.target.style.opacity   = '1';
        entry.target.style.transform = 'translateY(0)';
      }, 60 * (i % 6));
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.1 });

  elements.forEach(function (el) { revealObserver.observe(el); });
}

/* ── FORM SUBMIT ──────────────────────────────────────────── */
function handleFormSubmit(e) {
  e.preventDefault();

  var name    = document.getElementById('name');
  var phone   = document.getElementById('phone');
  var btn     = e.target.querySelector('button[type="submit"]');
  var origTxt = btn.textContent;

  // Simple validation
  if (!name.value.trim() || !phone.value.trim()) {
    showFieldError(name.value.trim() ? phone : name, 'This field is required');
    return;
  }
  if (!/^\+?[\d\s\-]{7,15}$/.test(phone.value.trim())) {
    showFieldError(phone, 'Please enter a valid phone number');
    return;
  }

  // Submit feedback
  btn.textContent = 'Submitting…';
  btn.disabled = true;

  setTimeout(function () {
    btn.textContent = '✅ Request Sent!';
    btn.style.background = '#28a745';
    e.target.reset();
    setTimeout(function () {
      btn.textContent = origTxt;
      btn.disabled = false;
      btn.style.background = '';
    }, 3000);
  }, 1200);
}

function showFieldError(field, msg) {
  field.style.borderColor = '#dc3545';
  field.focus();
  var existing = field.nextElementSibling;
  if (existing && existing.classList.contains('field-error')) return;
  var err = document.createElement('span');
  err.className = 'field-error';
  err.style.cssText = 'color:#dc3545;font-size:.78rem;display:block;margin-top:4px;';
  err.textContent = msg;
  field.parentNode.appendChild(err);
  setTimeout(function () {
    field.style.borderColor = '';
    if (err.parentNode) err.parentNode.removeChild(err);
  }, 3000);
}

/* ── PROMOTIONAL BANNER CAROUSEL ───────────────────────────── */
function initBannerCarousel() {
  var carousel = document.querySelector('.banner-carousel');
  if (!carousel) return;

  var slides = carousel.querySelectorAll('.banner-slide');
  var indicators = carousel.querySelectorAll('.indicator');
  var prevBtn = carousel.querySelector('.carousel-control.prev');
  var nextBtn = carousel.querySelector('.carousel-control.next');

  var currentIndex = 0;
  var slideInterval;

  function showSlide(index) {
    if (index >= slides.length) index = 0;
    if (index < 0) index = slides.length - 1;

    slides.forEach(function (slide, i) {
      if (i === index) {
        slide.classList.add('active');
      } else {
        slide.classList.remove('active');
      }
    });

    indicators.forEach(function (indicator, i) {
      if (i === index) {
        indicator.classList.add('active');
      } else {
        indicator.classList.remove('active');
      }
    });

    currentIndex = index;
  }

  function nextSlide() {
    showSlide(currentIndex + 1);
  }

  function prevSlide() {
    showSlide(currentIndex - 1);
  }

  function startAutoplay() {
    stopAutoplay();
    slideInterval = setInterval(nextSlide, 5000);
  }

  function stopAutoplay() {
    if (slideInterval) {
      clearInterval(slideInterval);
    }
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', function () {
      nextSlide();
      startAutoplay();
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', function () {
      prevSlide();
      startAutoplay();
    });
  }

  indicators.forEach(function (indicator, index) {
    indicator.addEventListener('click', function () {
      showSlide(index);
      startAutoplay();
    });
  });

  // Start autoplay
  startAutoplay();
}

/* ── APPOINTMENT BOOKING MODAL ──────────────────────────────── */
function initApptModal() {
  var modal = document.getElementById('apptModal');
  var closeBtn = document.getElementById('apptModalClose');
  var triggers = document.querySelectorAll('.btn-appt-trigger');
  
  if (!modal) return;

  // Open Modal
  triggers.forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      modal.classList.add('open');
      document.body.style.overflow = 'hidden';
    });
  });

  // Close Modal
  function closeModal() {
    modal.classList.remove('open');
    document.body.style.overflow = '';
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', closeModal);
  }

  modal.addEventListener('click', function (e) {
    if (e.target === modal) {
      closeModal();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('open')) {
      closeModal();
    }
  });

  // Set minimum selectable date to today
  var dateInput = document.getElementById('apptDate');
  if (dateInput) {
    var today = new Date();
    var yyyy = today.getFullYear();
    var mm = today.getMonth() + 1;
    var dd = today.getDate();
    if (mm < 10) mm = '0' + mm;
    if (dd < 10) dd = '0' + dd;
    var minDate = yyyy + '-' + mm + '-' + dd;
    dateInput.setAttribute('min', minDate);
  }

  // Form Submit
  var form = document.getElementById('apptForm');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var nameInput = document.getElementById('apptName');
      var phoneInput = document.getElementById('apptPhone');
      var dateInput = document.getElementById('apptDate');
      var submitBtn = document.getElementById('apptSubmitBtn');
      var doctorSelect = document.getElementById('apptDoctor');
      var doctorName = doctorSelect ? doctorSelect.value : 'Dr. Samhitha Alukur';

      if (!nameInput.value.trim() || !phoneInput.value.trim() || !dateInput.value.trim()) {
        alert('Please fill out all required fields.');
        return;
      }

      var phoneVal = phoneInput.value.trim();
      if (!/^\+?[\d\s\-]{7,15}$/.test(phoneVal)) {
        alert('Please enter a valid phone number.');
        return;
      }

      var origTxt = submitBtn.innerHTML;
      submitBtn.innerHTML = '<span>Processing request...</span> <i class="fa-solid fa-spinner fa-spin button-icon"></i>';
      submitBtn.disabled = true;

      // ── Submit to Google Apps Script (GET via hidden iframe — no CORS issues) ──
      var APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbw54LyJrPltl3R_qMeoFcsYxJfwx4nkdHvbbVW5IPN8vjnb-SPC4kaO3_QAKd-j2uHB/exec';

      // Build query string with all form fields
      var params = new URLSearchParams();
      params.append('doctor_name', doctorName);
      params.append('name', nameInput.value.trim());
      params.append('phone', phoneVal);
      params.append('date', dateInput.value.trim());
      params.append('website', 'kimayahospitals.com');

      // Use hidden iframe GET request — bypasses all CORS and redirect issues
      var iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = APPS_SCRIPT_URL + '?' + params.toString();
      document.body.appendChild(iframe);

      // Show success after GAS processes (fire-and-forget)
      setTimeout(function () {
        submitBtn.innerHTML = '<span>✅ Request Confirmed!</span>';
        submitBtn.style.background = '#28a745';
        submitBtn.style.borderColor = '#28a745';

        var successMessage = 'Appointment requested successfully!\n\nDoctor: ' + doctorName + '\nPatient: ' + nameInput.value.trim() + '\nPhone: ' + phoneVal + '\nDate: ' + dateInput.value.trim();

        setTimeout(function () {
          alert(successMessage);
          form.reset();
          submitBtn.innerHTML = origTxt;
          submitBtn.disabled = false;
          submitBtn.style.background = '';
          submitBtn.style.borderColor = '';
          closeModal();

          // Cleanup
          if (iframe.parentNode) document.body.removeChild(iframe);
        }, 800);
      }, 2000);
    });
  }
}

