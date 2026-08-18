/* ── HEADER SHADOW ON SCROLL ──────────────────────────────── */
export function initHeaderScroll() {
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
