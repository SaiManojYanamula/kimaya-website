/* ── SMOOTH SCROLL ────────────────────────────────────────── */
export function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
    anchor.addEventListener('click', function (e) {
      // Bare "#" links (popup triggers, placeholders) are not scroll targets,
      // and an invalid selector must not throw. Their own handlers still run.
      var href = this.getAttribute('href');
      if (!href || href.length < 2) return;
      var target = null;
      try { target = document.querySelector(href); } catch (err) { return; }
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}
