// Result tables retain the model order of paper Table 2.
const navLinks = [...document.querySelectorAll('nav a[href^="#"]')];
const sections = [...document.querySelectorAll('#demos, #introduction, #overview, #results, #analysis, #resources')];
// Keep the current chapter visible in navigation throughout long sections.
let chapterFrame = 0;
function updateCurrentChapter() {
  chapterFrame = 0;
  const header = document.querySelector('.site-header');
  const marker = (document.querySelector('.site-header')?.offsetHeight || 80) + 100;
  let current = sections[0];
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= marker) current = section;
    else break;
  }
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) current = sections.at(-1);
  navLinks.forEach(link => {
    const active = !!current && link.getAttribute('href') === `#${current.id}`;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
function scheduleChapterUpdate() {
  if (!chapterFrame) chapterFrame = requestAnimationFrame(updateCurrentChapter);
}
if (navLinks.length) {
  addEventListener('scroll', scheduleChapterUpdate, { passive: true });
  addEventListener('resize', scheduleChapterUpdate);
  addEventListener('load', scheduleChapterUpdate);
  updateCurrentChapter();
}

// Each panel is a reading unit. Long panels keep native scrolling between their edges.
const readingPages = [
  document.querySelector('.paper-intro-header'),
  ...sections.flatMap(section => {
    const panels = section.querySelectorAll(
      ':scope > :is(.paper-intro-panel, [data-reading-page], .content-panel), :scope > .section-shell > .content-panel'
    );
    return panels.length ? [...panels] : [section];
  })
].filter(Boolean);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function wheelStaysInControl(event) {
  for (const element of event.composedPath()) {
    if (element === document.body) break;
    if (!(element instanceof HTMLElement)) continue;
    if (element.matches('dialog, input, select, textarea, [contenteditable]')) return true;
    const scrollable = /^(auto|scroll)$/.test(getComputedStyle(element).overflowY);
    const room = event.deltaY > 0
      ? element.scrollHeight - element.clientHeight - element.scrollTop
      : element.scrollTop;
    if (scrollable && room > 2) return true;
  }
  return false;
}

// Distinguish fresh notches from a trackpad's decaying momentum.
let turn = null;
let lastWheel = 0, lastSign = 0, lastSize = 0, impulse = 0, consumed = false;

function cancelTurn() {
  if (turn) cancelAnimationFrame(turn.frame);
  turn = null;
}
function resetReading() {
  cancelTurn();
  lastSign = impulse = 0;
  consumed = false;
}
for (const type of ['pointerdown','touchstart','keydown','resize','hashchange','pagehide']) {
  addEventListener(type, resetReading, {passive:true});
}
reducedMotion.addEventListener('change', resetReading);

// Give each section a start and a reading edge. Keep native scrolling between them.
function readingRanges() {
  const limit = document.documentElement.scrollHeight - innerHeight;
  const offset = (document.querySelector('.site-header')?.offsetHeight || 0) + 12;
  return readingPages.map((el,i) => {
    const box = el.getBoundingClientRect();
    const start = i ? Math.min(limit,Math.round(scrollY + box.top - offset)) : 0;
    const bottom = scrollY + box.bottom - parseFloat(getComputedStyle(el).paddingBottom);
    const end = Math.min(limit,Math.round(bottom - innerHeight + 24));
    return { start, end:end > start + 18 ? end : start };
  });
}
function destinationAt(y,sign,size) {
  const ranges = readingRanges();
  const within = ranges.find(r => y >= r.start-2 && y <= r.end+2);
  if (within) {
    const edge = sign > 0 ? within.end : within.start;
    const left = sign * (edge-y);
    if (left > 2) return size >= left ? edge : null;
  }
  if (sign > 0) return ranges.find(r => r.start > y+2)?.start;
  return ranges.findLast(r => r.end < y-2)?.end;
}

function glideTo(target) {
  cancelTurn();
  const from = scrollY;
  const delta = target-from;
  if (Math.abs(delta) < 3 || reducedMotion.matches) {
    scrollTo({top:target,behavior:'instant'});
    return;
  }
  const duration = Math.max(105,Math.min(570,540*Math.sqrt(Math.abs(delta)/innerHeight)));
  const start = performance.now();
  const state = turn = {target,sign:Math.sign(delta),frame:0,queued:0};
  let last = from;
  function step(time) {
    if (turn !== state) return;
    if (Math.abs(scrollY-last)>2) return resetReading();
    const t = Math.max(0,Math.min(1,(time-start)/duration));
    // Quick pickup and a soft landing, without a second opacity animation.
    const progress = t*(.55+t*(1.90-1.45*t));
    last = Math.round(from + delta*progress);
    scrollTo({top:last,behavior:'instant'});
    if (t < 1) state.frame = requestAnimationFrame(step);
    else {
      turn = null;
      if (state.queued) {
        const next = destinationAt(target,state.sign,state.queued);
        if (next != null) glideTo(next);
        else scrollBy({top:state.sign*state.queued,behavior:'smooth'});
      }
    }
  }
  state.frame = requestAnimationFrame(step);
}

addEventListener('wheel', event => {
  if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.altKey || Math.abs(event.deltaX)>=Math.abs(event.deltaY) ||
      document.fullscreenElement || document.body.classList.contains('lightbox-open') ||
      wheelStaysInControl(event)) return;

  const now = performance.now(), gap = now-lastWheel;
  const sign = Math.sign(event.deltaY);
  const size = Math.abs(event.deltaY)*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
  const reverse = sign !== lastSign;
  const notch = gap>=40 && size>=12 && size>=lastSize;
  const push = size>=5 && size>lastSize*1.45 && (!turn || gap>45);
  if (reverse || gap>140 || push || (notch && (!turn || gap>95))) {
    consumed = false;
    impulse = 0;
  }
  lastWheel = now;
  lastSign = sign;
  lastSize = size;
  if (consumed) { event.preventDefault(); return; }

  if (turn && turn.sign !== sign) cancelTurn();
  const target = turn ? turn.target : destinationAt(scrollY,sign,size);
  if (target == null) return;
  event.preventDefault();
  impulse += size;
  if (impulse < 4) return;
  consumed = true;
  if (turn) turn.queued = size;
  else glideTo(target);
}, {passive:false});

const lightbox = document.querySelector('#figure-lightbox');
let lightboxImage = document.querySelector('#lightbox-image');
const lightboxClose = document.querySelector('.lightbox-close');
const figureButtons = [...document.querySelectorAll('.figure-open')];
const chartPreview = lightboxImage?.dataset.chart;
let zoomId = 0;
let warmTimer;
const originals = new WeakMap();
function originalFor(button) {
  if (originals.has(button)) return originals.get(button);
  const img = new Image();
  img.fetchPriority = 'high';
  img.src = button.dataset.image;
  const ready = img.decode().then(() => img, () => {
    originals.delete(button);
    return null;
  });
  originals.set(button, ready);
  return ready;
}

let lastFocus = null;
const backgroundRegions = [...document.querySelectorAll('body > header, body > main, body > footer, body > .skip-link')];

function closeLightbox() {
  if (!lightbox || !lightboxImage) return;
  lightbox.hidden = true;
  lightbox.setAttribute('aria-hidden', 'true');
  zoomId++;
  document.body.classList.remove('lightbox-open');
  backgroundRegions.forEach((region) => { region.inert = false; });
  if (lastFocus) lastFocus.focus();
}

figureButtons.forEach((button) => {
  button.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || navigator.connection?.saveData ||
        button.dataset.image.includes('pipeline-motion')) return;
    clearTimeout(warmTimer);
    warmTimer = setTimeout(() => originalFor(button), 180);
  });
  button.addEventListener('pointerleave', () => clearTimeout(warmTimer));
  button.addEventListener('click', () => {
    if (!lightbox || !lightboxImage) return;
    clearTimeout(warmTimer);
    lastFocus = button;
    const id = ++zoomId;
    const source = button.querySelector('img') || (button.matches('.benchmark-original-link') ? document.querySelector('.figure1-stage img') : null);
    const preview = new Image();
    preview.id = 'lightbox-image';
    preview.alt = source?.alt || 'Failure distributions';
    preview.src = source?.currentSrc || source?.src || chartPreview;
    const content = lightboxImage.parentElement;
    content.style.width = (Number(source?.getAttribute('width')) || 1780) + 'px';
    lightboxImage.replaceWith(preview);
    lightboxImage = preview;
    content.scrollTop = content.scrollLeft = 0;
    const full = new URL(button.dataset.image, document.baseURI).href;
    if (preview.src !== full) {
      const upgrade = img => {
        if (!img || zoomId !== id || lightbox.hidden || lightboxImage.src === full) return;
        img.id = 'lightbox-image';
        img.alt = preview.alt;
        lightboxImage.replaceWith(img);
        lightboxImage = img;
      };
      if (source?.dataset.detail && source.src !== full && source.src.startsWith('data:')) {
        source.addEventListener('load', () => {
          if (id === zoomId && source.currentSrc.startsWith('http')) upgrade(source.cloneNode());
        }, {once:true});
      }
      originalFor(button).then(upgrade);
    }
    lightbox.hidden = false;
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.classList.add('lightbox-open');
    backgroundRegions.forEach((region) => { region.inert = true; });
    lightboxClose?.focus();
  });
});

lightboxClose?.addEventListener('click', closeLightbox);
document.querySelector('[data-lightbox-close]')?.addEventListener('click', closeLightbox);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && lightbox && !lightbox.hidden) closeLightbox();
  if (event.key === 'Tab' && lightbox && !lightbox.hidden) {
    event.preventDefault();
    lightboxClose?.focus();
  }
});

const menuToggle = document.querySelector('.menu-toggle');
const primaryNav = document.querySelector('#primary-nav');
function closeMenu() {
  menuToggle?.setAttribute('aria-expanded', 'false');
  primaryNav?.classList.remove('is-open');
}
menuToggle?.addEventListener('click', () => {
  const open = menuToggle.getAttribute('aria-expanded') !== 'true';
  menuToggle.setAttribute('aria-expanded', String(open));
  primaryNav?.classList.toggle('is-open', open);
});
navLinks.forEach((link) => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuToggle?.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuToggle.focus();
  }
});

const copyCitation = document.querySelector('.copy-citation');
copyCitation?.addEventListener('click', async () => {
  const code = document.querySelector('#bibtex');
  const status = document.querySelector('.copy-status');
  if (!code || !status) return;
  try {
    await navigator.clipboard.writeText(code.textContent);
    status.textContent = 'BibTeX copied to clipboard.';
    copyCitation.textContent = 'Copied';
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(code);
    selection?.removeAllRanges();
    selection?.addRange(range);
    status.textContent = 'Citation selected. Press Ctrl+C or Command+C to copy.';
  }
});

/* Keep gallery paging separate from document navigation. */
const gallery = document.querySelector('.examples-gallery');
if (gallery) {
  const view = gallery.querySelector('.examples-window');
  const grid = gallery.querySelector('.benchmark-case-grid');
  const figures = [...grid.children];
  const slides = [];
  const dots = document.createElement('div');
  dots.className = 'case-progress';
  dots.setAttribute('role','group');
  dots.setAttribute('aria-label','Choose examples');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let active = 0, timer, visible = false, hovering = false;
  for (let i = 0; i < figures.length; i += 2) {
    const pair = document.createElement('div');
    pair.className = 'case-pair';
    pair.dataset.benchmarkSlide = '';
    pair.append(...figures.slice(i,i+2));
    view.append(pair);
    slides.push(pair);
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute('aria-label', [...pair.querySelectorAll('img')].map(img => img.alt.split(':')[0]).join(' and '));
    dot.addEventListener('click', () => showSlide(i/2));
    dots.append(dot);
  }
  grid.replaceWith(dots);
  const message = document.createElement('div');
  message.className = 'pair-message';
  message.setAttribute('role','status');
  message.textContent = 'Loading examples¡­';
  view.append(message);
  let request = 0, pending = null, started = false, displayed = false;
  const ready = new Map();
  const wrap = index => (index + slides.length) % slides.length;
  function preparePair(index) {
    if (!ready.has(index)) {
      const images = [...slides[index].querySelectorAll('img')];
      const task = Promise.all(images.map(async img => {
        img.loading = 'eager';
        try { await img.decode(); }
        catch {
          img.src = img.closest('button').dataset.image;
          await img.decode();
        }
      })).catch(error => { ready.delete(index); throw error; });
      ready.set(index,task);
    }
    return ready.get(index);
  }
  async function showSlide(index, focus = false) {
    started = true;
    clearTimeout(timer);
    const next = wrap(index), id = ++request;
    pending = next;
    [...dots.children].forEach((dot,i)=>dot.toggleAttribute('data-loading',i===next));
    if (!displayed) message.textContent = 'Loading examples¡­';
    try {
      await preparePair(next);
    } catch {
      if (id !== request) return;
      pending = null;
      dots.children[next].removeAttribute('data-loading');
      if (!displayed) {
        const retry = document.createElement('button');
        retry.textContent = 'Retry loading examples';
        retry.onclick = () => showSlide(next);
        message.replaceChildren(retry);
      }
      return;
    }
    if (id !== request) return;
    pending = null;
    dots.children[next].removeAttribute('data-loading');
    message.hidden = true;
    if (!displayed) active = next;
    displayed = true;
    preparePair(wrap(next+1)).catch(()=>{});
    if (focus) dots.children[next].focus({preventScroll:true});
    const previous = active;
    active = (index + slides.length) % slides.length;
    slides.forEach((slide,i) => {
      slide.inert = i !== active;
      slide.classList.toggle('is-current',i === active);
      if (i === active) dots.children[i].setAttribute('aria-current','step');
      else dots.children[i].removeAttribute('aria-current');
    });
    if (previous !== active && !motion.matches) {
      for (const slide of slides) slide.getAnimations().forEach(animation => animation.cancel());
      const direction = Math.sign(index - previous);
      const options = {duration: 550, easing:'cubic-bezier(.22,.68,.25,1)'};
      const shift = sign => 'translateX(' + sign * direction * 100 + '%)';
      slides[previous].animate([{transform:'none',visibility:'visible'},
        {transform:shift(-1),visibility:'visible'}],options);
      slides[active].animate([{transform:shift(1)},{transform:'none'}],options);
    }
    scheduleSlide();
  }
  function scheduleSlide() {
    clearTimeout(timer);
    if (!displayed || pending !== null || !visible || hovering || document.hidden || motion.matches ||
        gallery.matches(':focus-visible, :has(:focus-visible)') || lightbox?.hidden === false) return;
    timer = setTimeout(() => showSlide(active+1),5000);
  }
  const warmup = new IntersectionObserver(([entry])=>{
    if (!entry.isIntersecting) return;
    warmup.disconnect();
    if (!started) showSlide(0);
  },{rootMargin:'1800px 0px'});
  warmup.observe(view);
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .4;
    scheduleSlide();
  },{threshold:.4}).observe(view);
  gallery.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse') { hovering = true; scheduleSlide(); }
  });
  gallery.addEventListener('pointerleave', () => { hovering = false; scheduleSlide(); });
  gallery.addEventListener('focusin',scheduleSlide);
  gallery.addEventListener('focusout',() => queueMicrotask(scheduleSlide));
  document.addEventListener('visibilitychange',scheduleSlide);
  motion.addEventListener('change',scheduleSlide);
  if (lightbox) new MutationObserver(scheduleSlide).observe(lightbox,{attributeFilter:['hidden']});

  // Handle the whole reading area before the window's section navigation.
  const panel = gallery.closest('.examples-panel');
  const nextPanel = readingPages[readingPages.indexOf(panel) + 1];
  function inExamples(event) {
    if (gallery.contains(event.target)) return true;
    const top = panel.getBoundingClientRect().top;
    const offset = (document.querySelector('.site-header')?.offsetHeight || 0) + 12;
    if (Math.abs(top - offset) > 48 || wheelStaysInControl(event)) return false;
    return event.clientY < (nextPanel?.getBoundingClientRect().top ?? innerHeight);
  }
  let lastInput = -Infinity, lastDirection = 0, previousSize = 0;
  let accumulated = 0, handled = false;
  document.addEventListener('wheel', event => {
    if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey ||
        event.altKey || document.fullscreenElement || lightbox?.hidden === false) return;
    const horizontal = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = horizontal ? (event.deltaX || event.deltaY) : event.deltaY;
    if (!delta || (!horizontal && (turn || !visible)) || !inExamples(event)) return;
    const sign = Math.sign(delta);
    const size = Math.abs(delta)*(event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    const now = performance.now();
    const gap = now - lastInput;
    const fresh = gap > 145 || sign !== lastDirection ||
      (gap > 60 && size >= 12 && size >= previousSize);
    if (fresh) { accumulated = 0; handled = false; }
    lastInput = now;
    lastDirection = sign;
    previousSize = size;
    const next = active + sign;
    if (!handled && !horizontal && (next < 0 || next >= slides.length)) return;
    event.preventDefault();
    if (handled) return;
    accumulated += size;
    if (accumulated < 8) return;
    handled = true;
    resetReading();
    showSlide(next);
  }, {passive:false});

  gallery.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.altKey || event.metaKey) return;
    event.preventDefault();
    scheduleSlide();
    showSlide((pending ?? active) + (event.key === 'ArrowRight' ? 1 : -1), true);
  });
  let start;
  view.addEventListener('dragstart', event => event.preventDefault());
  view.addEventListener('pointerdown', event => {
    start = event.isPrimary && event.button === 0 ? event : null;
  });
  view.addEventListener('pointercancel', () => { start = null; });
  view.addEventListener('pointerup', event => {
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.clientX;
    const dy = event.clientY - start.clientY;
    start = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    scheduleSlide();
    showSlide(active + (dx < 0 ? 1 : -1));
    const suppress = click => { click.preventDefault(); click.stopPropagation(); };
    view.addEventListener('click', suppress, {capture:true, once:true});
    setTimeout(() => view.removeEventListener('click', suppress, true), 300);
  });
}
