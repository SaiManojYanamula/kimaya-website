/* ── PROMOTIONAL BANNER CAROUSEL ───────────────────────────── */
export function initBannerCarousel() {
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
