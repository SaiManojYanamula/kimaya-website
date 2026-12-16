/* ============================================================
   Nova IVF Fertility — main.js
   Entry point: wires up all interactive behaviour on page load.
   ============================================================ */

import { initGlobalImageFallback } from './components/image-fallback.js';
import { initMobileMenu, initMobileSubMenus } from './components/mobile-nav.js';
import { initSmoothScroll } from './components/smooth-scroll.js';
import { initHeaderScroll } from './components/header-scroll.js';
import { initCounters } from './components/counters.js';
import { initScrollReveal } from './components/scroll-reveal.js';
import { initBannerCarousel } from './components/banner-carousel.js';
import { initApptModal } from './components/appointment-modal.js';
import { initFaqAccordion } from './components/faq-accordion.js';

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
  initFaqAccordion();
});
