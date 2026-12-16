(() => {
  'use strict';
  const focus = document.querySelector('.accuracy-focus');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (focus && 'IntersectionObserver' in window && !reduceMotion.matches) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      focus.classList.add('is-entering');
      observer.disconnect();
    }, { threshold: .35 });
    observer.observe(focus);
  }

  const chart = document.querySelector('#failure-distributions');
  if (!chart) return;
  const bars = chart.querySelectorAll('.failure-segment');
  const legend = chart.querySelector('.failure-legend');
  const color = el => el.style.getPropertyValue('--failure-color').trim().toLowerCase();
  function highlight(item) {
    const key = item && color(item.querySelector('.failure-swatch'));
    chart.classList.toggle('has-category-focus', !!key);
    for (const bar of bars) {
      bar.classList.toggle('is-focus-category', color(bar) === key);
    }
  }
  for (const item of legend.children) {
    item.tabIndex = 0;
    item.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') highlight(item);
    });
    item.addEventListener('pointerleave', () => highlight(legend.querySelector(':focus-visible')));
    item.addEventListener('focus', () => highlight(item));
    item.addEventListener('blur', () => highlight(null));
    item.addEventListener('keydown', event => {
      if (event.key === 'Escape') item.blur();
    });
  }
})();
