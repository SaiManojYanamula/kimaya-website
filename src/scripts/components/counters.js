/* ── COUNTER ANIMATION ────────────────────────────────────── */
export function initCounters() {
  var counters = document.querySelectorAll('.number[data-target]');
  if (!counters.length) return;

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      var el = entry.target;
      var target = parseInt(el.getAttribute('data-target'), 10);
      var start = 0;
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
