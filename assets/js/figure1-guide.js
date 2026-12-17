(() => {
  'use strict';
  const figure = document.querySelector('[data-figure1-guide]');
  if (!figure) return;
  const stage = figure.querySelector('.figure1-stage');
  const mount = figure.querySelector('.figure1-vector');
  const replay = figure.querySelector('[data-f1-replay]');
  const status = figure.querySelector('[data-f1-status]');
  const desktop = matchMedia('(min-width: 821px)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 1500;
  let svg, rows, raf = 0, elapsed = 0, lastTime = 0, currentStep = -1;
  let playing = false, hasPlayed = false, visible = false, loading = false;

  // The lightbox already loads data-image on click. Only mobile and fallback need PNG inline.
  const original = stage.querySelector('button[data-image]');
  const image = original.querySelector('img');
  const url = original.dataset.image;
  stage.dataset.pending = '';
  let near = false, failed = false;
  let detail;
  function loadDetail() {
    if (!detail) {
      const full = new Image();
      full.src = url;
      detail = full.decode().then(() => {
        image.src = url;
        figure.querySelectorAll('[data-deferred-frame]').forEach(frame => frame.setAttribute('href', url));
      }).catch(() => { detail = null; });
    }
  }
  function prepare() {
    if (!near) return;
    if (desktop.matches) {
      if (failed) loadDetail();
      else load();
    } else {
      loadDetail();
    }
  }
  if ('IntersectionObserver' in window) {
    const warm = new IntersectionObserver(([entry]) => {
      near = entry.isIntersecting;
      prepare();
    }, {rootMargin:'850px 0px'});
    warm.observe(figure);
  } else {
    near = true;
    prepare();
  }
  window.addEventListener('beforeprint', () => {
    if (svg) complete();
    else loadDetail();
  });

  function cancelFrame() { cancelAnimationFrame(raf); raf = 0; lastTime = 0; }
  function focusLevel(level, phase = 3, cumulative = false) {
    if (!svg) return;
    const all = level === 'all';
    if (all) svg.removeAttribute('data-focus'); else svg.dataset.focus = level;
    rows.forEach(row => {
      const current = row.dataset.level === level;
      row.classList.toggle('is-current', current);
      row.classList.toggle('is-revealed', cumulative && Number(row.dataset.level) < Number(level));
      row.querySelectorAll('[data-part]').forEach(part => {
        const order = {frame: 0, input: 0, given: 0, reason: 1, outcome: 2}[part.dataset.part];
        part.classList.toggle('is-pending', !all && current && order > phase);
      });
    });
  }
  function complete() {
    playing = false; cancelFrame(); currentStep = -1; elapsed = 0;
    focusLevel('all'); figure.dataset.playback = 'complete';
    status.textContent = 'All three evidence levels are visible. Average accuracies refer to the full benchmark across 28 models.';
  }
  function tick(time) {
    if (!playing) return;
    if (lastTime) elapsed += time - lastTime;
    lastTime = time;
    if (elapsed >= duration * 3) { complete(); return; }
    const step = Math.floor(elapsed / duration);
    const local = elapsed % duration;
    const phase = local < 350 ? 0 : local < 800 ? 1 : 2;
    if (currentStep !== step) {
      currentStep = step;
      status.textContent = ['Level 1: velocities computed from the parameters given on paper.', 'Level 2: velocities measured from simulated frames.', 'Level 3: velocities measured from real-world frames.'][step];
    }
    focusLevel(String(step + 1), phase, true);
    raf = requestAnimationFrame(tick);
  }
  function play() {
    if (!svg || !desktop.matches) return;
    hasPlayed = true;
    if (reducedMotion.matches) { complete(); return; }
    cancelFrame();
    elapsed = 0; currentStep = -1;
    playing = true;
    focusLevel(String(Math.floor(elapsed / duration) + 1), 0, true);
    figure.dataset.playback = 'playing'; raf = requestAnimationFrame(tick);
  }
  replay.addEventListener('click', () => play());
  figure.querySelectorAll('.figure-open').forEach(button => button.addEventListener('click', complete));
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) complete(); });
  desktop.addEventListener('change', () => { if (!desktop.matches) complete(); prepare(); });
  reducedMotion.addEventListener('change', () => {
    replay.hidden = !svg || reducedMotion.matches;
    if (reducedMotion.matches) complete();
  });
  async function load() {
    if (failed || loading || svg || !desktop.matches) return;
    loading = true;
    try {
      const response = await fetch('assets/figures/figure1-guided.svg?v=20261212-fast2');
      if (!response.ok) throw new Error('Figure 1 SVG unavailable');
      const parsed = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
      const native = parsed.documentElement;
      if (native.localName !== 'svg' || parsed.querySelector('parsererror')) throw new Error('Invalid Figure 1 SVG');
      svg = document.importNode(native, true);
      mount.replaceChildren(svg);
      rows = [...svg.querySelectorAll('.f1-row')];
      if (rows.length !== 3) throw new Error('Incomplete Figure 1 layers');
      stage.classList.add('is-ready');
      delete stage.dataset.pending;
      replay.hidden = !svg || reducedMotion.matches;
      complete();
      if (visible && !hasPlayed && !reducedMotion.matches) play();
    } catch (error) {
      // Keep the original source image and its existing lightbox if enhancement fails.
      svg = undefined; mount.replaceChildren(); replay.hidden = true;
      stage.classList.remove('is-ready');
      failed = true;
      loadDetail();
      console.warn('Figure 1 guide: using the original figure.', error);
    } finally { loading = false; }
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      const entry = entries[0];
      visible = entry.isIntersecting && entry.intersectionRatio >= .9;
      if (entry.isIntersecting) load();
      if (!visible && playing) complete();
      else if (visible && svg && !hasPlayed && desktop.matches && !reducedMotion.matches) play();
    }, {threshold: [0, .9]}).observe(stage);
  } else { load(); }
})();
