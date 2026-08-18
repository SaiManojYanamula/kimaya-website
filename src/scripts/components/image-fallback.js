/* ── GLOBAL IMAGE FALLBACK ─────────────────────────────────── */
// Any image that fails to load (broken local path) gets a
// relevant Picsum photo so the layout never looks broken.
var PICSUM_SEEDS = [
  'medical01', 'fertility02', 'doctor03', 'hospital04', 'wellness05',
  'clinic06', 'baby07', 'science08', 'lab09', 'health10'
];
var seedIdx = 0;

export function initGlobalImageFallback() {
  function applyFallback(img) {
    if (img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = '1';
    var w = img.naturalWidth || img.width || 600;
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
