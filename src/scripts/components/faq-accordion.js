/* ── FAQ ACCORDION ───────────────────────────────────────────── */
// Accessible accordion for [data-faq] lists (homepage FAQ section).
// - Each question is a real <button> with aria-expanded/aria-controls; the
//   answer is a labelled region that is `hidden` while closed, so its links
//   are not reachable by Tab and screen readers skip it.
// - One answer open at a time; smooth height animation (instant when the
//   visitor prefers reduced motion).
// - Without JavaScript every answer simply stays visible.
var DURATION_MS = 300;

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function setOpen(item, open, animate) {
  var button = item.querySelector('.faq-question button');
  var panel = item.querySelector('.faq-answer');
  if (!button || !panel) return;
  button.setAttribute('aria-expanded', open ? 'true' : 'false');
  item.classList.toggle('is-open', open);

  clearTimeout(panel._faqTimer);
  if (!animate || prefersReducedMotion()) {
    panel.hidden = !open;
    panel.style.height = '';
    return;
  }

  if (open) {
    panel.hidden = false;
    panel.style.height = '0px';
    void panel.offsetHeight; // start the transition from 0
    panel.style.height = panel.scrollHeight + 'px';
    panel._faqTimer = setTimeout(function () { panel.style.height = ''; }, DURATION_MS);
  } else {
    panel.style.height = panel.scrollHeight + 'px';
    void panel.offsetHeight;
    panel.style.height = '0px';
    panel._faqTimer = setTimeout(function () {
      panel.hidden = true;
      panel.style.height = '';
    }, DURATION_MS);
  }
}

export function initFaqAccordion() {
  document.querySelectorAll('[data-faq]').forEach(function (list) {
    var items = Array.prototype.slice.call(list.querySelectorAll('.faq-item'));
    items.forEach(function (item) {
      setOpen(item, false, false); // start collapsed
      var button = item.querySelector('.faq-question button');
      if (!button) return;
      button.addEventListener('click', function () {
        var willOpen = button.getAttribute('aria-expanded') !== 'true';
        items.forEach(function (other) {
          if (other !== item && other.classList.contains('is-open')) setOpen(other, false, true);
        });
        setOpen(item, willOpen, true);
      });
    });
    list.classList.add('faq-ready');
  });
}
