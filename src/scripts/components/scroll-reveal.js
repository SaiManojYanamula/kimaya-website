/* ── SCROLL REVEAL ────────────────────────────────────────── */
export function initScrollReveal() {
  var elements = document.querySelectorAll(
    '.service-card, .treatment-card, .blog-card, .why-point, .stat-card, .step, .welcome-lead, .welcome-feature, .welcome-visual'
  );
  if (!elements.length) return;

  // Initial hidden state
  elements.forEach(function (el) {
    el.style.opacity = '0';
    el.style.transform = 'translateY(24px)';
    el.style.transition = 'opacity .5s ease, transform .5s ease';
  });

  var revealObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry, i) {
      if (!entry.isIntersecting) return;
      setTimeout(function () {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
      }, 60 * (i % 6));
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.1 });

  elements.forEach(function (el) { revealObserver.observe(el); });
}
