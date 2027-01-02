/* Smooth scrolling on desktop only (the showpiece recipe): Lenis 1.3.32,
   saved in js/vendor. Phones, touch screens and reduced motion keep the
   browser's own scrolling. */
(function () {
  if (!window.Lenis) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!matchMedia('(pointer: fine) and (min-width: 1024px)').matches) return;
  const lenis = new Lenis({ lerp: 0.1, anchors: { offset: -80 } });
  function raf(t) { lenis.raf(t); requestAnimationFrame(raf); }
  requestAnimationFrame(raf);
})();
