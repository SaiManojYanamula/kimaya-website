/* ── MOBILE MENU ───────────────────────────────────────────── */
export function initMobileMenu() {
  var hamburger = document.getElementById('hamburger');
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
export function initMobileSubMenus() {
  document.querySelectorAll('.mobile-toggle').forEach(function (toggle) {
    toggle.addEventListener('click', function (e) {
      e.preventDefault();
      var sub = this.closest('.mobile-nav-item').querySelector('.mobile-sub');
      if (sub) sub.classList.toggle('open');
    });
  });
}
