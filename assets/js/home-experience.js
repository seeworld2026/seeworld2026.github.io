/* SeeWorld: actual paired evidence, event anchors and reported paper values. */
(() => {
  'use strict';
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const mobileStory = matchMedia('(max-width: 900px)');
  const allVideos = $$('video');
  const playQuietly = video => video.play().catch(() => false);
  function pauseOtherGroups(group) {
    if (group !== 'ambient') stopAmbient();
    allVideos.forEach(video => {
      if (video.dataset.group !== group) video.pause();
    });
  }
  function addTabKeys(tablist) {
    const tabs = $$('[role="tab"]', tablist);
    tablist.addEventListener('keydown', event => {
      if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const index = tabs.indexOf(document.activeElement);
      if (index < 0) return;
      event.preventDefault();
      let next = index;
      if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else next = (index + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].click();
      tabs[next].focus();
    });
  }
  function activateTab(tabs, selected) {
    tabs.forEach(tab => {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      tab.classList.toggle('is-active', active);
    });
  }

  const heroFilms = $$('.hero-stage .hero-film');
  function bringHeroFilmToFront(selected) {
    heroFilms.forEach(film => {
      film.classList.toggle('is-front', film === selected);
    });
  }
  heroFilms.forEach(film => {
    film.addEventListener('click', () => activateHeroFilm(film));
    film.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) activateHeroFilm(film);
    });
  });

  // Fit the opening to the viewport without changing the sticky navigation.
  const heroOpening = $('.hero-focused');
  const heroHeader = $('.site-header');
  function fitHeroOpening() {
    heroOpening.style.setProperty('--hero-header-height', `${heroHeader.getBoundingClientRect().height}px`);
  }
  if(heroOpening && heroHeader) fitHeroOpening();
  if (heroOpening && heroHeader && 'ResizeObserver' in window) new ResizeObserver(fitHeroOpening).observe(heroHeader);
  else if(heroOpening && heroHeader) addEventListener('resize', fitHeroOpening);

  // Native continuous loops: automatic playback never seeks or pauses at events.
  const ambientVideos = $$('[data-ambient]');
  ambientVideos.forEach(video => { video.dataset.group = 'ambient'; video.loop = true; video.playbackRate = 1; });
  let ambientVisible = false, ambientPausedByUser = false, ambientVersion = 0;
  function updateAmbientControl() {
    heroFilms.forEach(film => {
      const name = $('figcaption', film).textContent;
      if (film.classList.contains('is-front')) {
        film.setAttribute('aria-label', `${name}, front video`);
      } else {
        film.setAttribute('aria-label', `Bring ${name} to front`);
      }
    });
  }
  function stopAmbient() {
    ambientVersion++;
    ambientVideos.forEach(video => video.pause());
    updateAmbientControl();
  }
  async function startAmbient() {
    if (document.hidden || !ambientVisible) return;
    const version = ++ambientVersion;
    pauseOtherGroups('ambient');
    const results = await Promise.allSettled(ambientVideos.map(video => video.play()));
    if (version !== ambientVersion) return;
    if (document.hidden || !ambientVisible || results.some(result => result.status === 'rejected')) {
      stopAmbient();
      return;
    }
    updateAmbientControl();
  }
  function activateHeroFilm(film) {
    // Layer selection must never alter either video's playback or current time.
    bringHeroFilmToFront(film);
    updateAmbientControl();
  }
  ambientVideos.forEach(video => {
    for (const event of ['play', 'pause']) video.addEventListener(event, updateAmbientControl);
  });
  if (heroOpening && 'IntersectionObserver' in window) new IntersectionObserver(entries => {
    ambientVisible = entries[0].isIntersecting;
    if (!ambientVisible) stopAmbient();
    else if (!ambientPausedByUser && !motion.matches) startAmbient();
  }, {threshold: 0.1}).observe($('.hero'));
  motion.addEventListener('change', () => {
    if (motion.matches) stopAmbient();
    else if (!ambientPausedByUser && ambientVisible) startAmbient();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopAmbient(); allVideos.forEach(video => video.pause()); }
    else if (ambientVisible && !ambientPausedByUser && !motion.matches) startAmbient();
  });

  // Gentle section entry and a reading-progress line support the page's narrative.
  if('IntersectionObserver' in window&&!motion.matches){
    const entryObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if(entry.isIntersecting){entry.target.classList.add('is-visible');entryObserver.unobserve(entry.target);}
    }),{threshold:0.08,rootMargin:'0px 0px -20px 0px'});
    $$('.section-heading').forEach(node=>{node.classList.add('reveal-ready');entryObserver.observe(node);});
  }
  let scrollFrame=0;
  function showReadingProgress(){
    scrollFrame=0;const length=document.documentElement.scrollHeight-innerHeight;
    $('.site-header').style.setProperty('--page-progress',String(length>0?scrollY/length:0));
  }
  if (heroHeader) {
    addEventListener('scroll',()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(showReadingProgress);},{passive:true});
    addEventListener('resize',showReadingProgress);showReadingProgress();
  }

  const storyTabs = $$('[data-story]');
  const storyPanels = $$('.story-panel');
  const storySteps = $$('.story-step');
  const storyVideos = $$('.story-panel video');
  storyVideos.forEach(video => { video.dataset.group = 'story'; });
  let storyLevel = '1';
  let manualStoryUntil = 0;
  function selectStory(level, manual = false) {
    if (manual) manualStoryUntil = Date.now() + 1200;
    activateTab(storyTabs, storyTabs.find(tab => tab.dataset.story === level));
    storyPanels.forEach((panel, i) => { panel.hidden = String(i + 1) !== level; });
    storySteps.forEach(step => step.classList.toggle('is-active', step.dataset.step === level));
    if (storyLevel === level) return;
    storyLevel = level;
    storyVideos.forEach(video => video.pause());
    const video = $(`#story-panel-${level} video`);
    if (video && !motion.matches && (manual || !mobileStory.matches)) {
      pauseOtherGroups('story');
      playQuietly(video);
    }
  }
  storyTabs.forEach(tab => tab.addEventListener('click', () => selectStory(tab.dataset.story, true)));
  if ('IntersectionObserver' in window && $('.story-viewer')) {
    new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting) storyVideos.forEach(video => video.pause());
    }, { threshold: 0 }).observe($('.story-viewer'));
  }
  storyVideos.forEach(video => video.addEventListener('play', () => pauseOtherGroups('story')));

  if ($('#experiments')) {
  // The three curated examples come from the complete 551-triplet source package.
  const scenes = window.SEEWORLD_SCENES || [];
  const picker = $('#experiment-picker');
  const sim = $('#experiment-sim');
  const real = $('#experiment-real');
  const pairVideos = [sim, real];
  pairVideos.forEach(video => { video.dataset.group = 'experiment'; });
  const playPair = $('#play-pair');
  const speed = $('#playback-speed');
  const questionTabs = $$('[data-question-level]');
  const panel = $('#experiment-panel');
  const errorMessage = $('#experiment-error');
  let sceneIndex = 0;
  let questionLevel = 1;
  let sceneVersion = 0;
  let operationVersion = 0;
  let busyOperation = 0;
  const drawings = {
    'complex-spring': '<path d="M4 12 17 27H40M25 27l2-4 2 8 2-8 2 8 2-8 2 4h3V16"/><circle cx="10" cy="12" r="3"/><circle cx="22" cy="24" r="3"/>',
    pendulum: '<path d="M22 5v6m-7-6h14M22 11 8 30m14-19v24M4 41h36"/><circle cx="8" cy="30" r="4"/><circle cx="27" cy="35" r="4"/><path d="m31 35 2-4 3 8 3-8 2 4"/>',
    projectile: '<path d="M5 40h36M8 30c5-25 21-22 29 10" stroke-dasharray="3 4"/><circle cx="13" cy="16" r="4"/><path d="M10 12 7 8"/>',
    incline: '<path d="m4 16 23 19h14M4 20v20h36M40 30v9"/><circle cx="12" cy="16" r="4"/><path d="m26 25 8 5" stroke-dasharray="3 3"/>',
    collision: '<path d="M3 36h38"/><circle cx="9" cy="29" r="5"/><circle cx="22" cy="29" r="5"/><circle cx="35" cy="29" r="5"/><path d="M28 14h12M31 18h9"/>'
  };
  function setBusy(value, operation) {
    if (value) busyOperation = operation;
    if (!value && busyOperation !== operation) return;
    panel.setAttribute('aria-busy', String(value));
    $$('.event-buttons button').forEach(button => { button.disabled = value; });
    playPair.disabled = value;
    $('#replay-pair').disabled = value;
  }
  function updateClocks() {
    $('#sim-time').textContent = `${sim.currentTime.toFixed(3)} s`;
    $('#real-time').textContent = `${real.currentTime.toFixed(3)} s`;
  }
  function updatePairControl() {
    const playing = pairVideos.some(video => !video.paused && !video.ended);
    $('span', playPair).textContent = playing ? 'Pause both' : 'Play both';
    playPair.setAttribute('aria-pressed', String(playing));
    $('path', playPair).setAttribute('d', playing ? 'M5 4h4v12H5Zm7 0h4v12h-4Z' : 'm6 4 10 6-10 6Z');
  }
  function metadata(video, version) {
    if (video.readyState >= 1) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('Video metadata timed out.')), 12000);
      const loaded = () => finish();
      const failed = () => finish(new Error('Video could not be loaded.'));
      function finish(error) {
        clearTimeout(timer);
        video.removeEventListener('loadedmetadata', loaded);
        video.removeEventListener('error', failed);
        if (version !== sceneVersion) reject(new Error('Scene changed.'));
        else if (error) reject(error);
        else resolve();
      }
      video.addEventListener('loadedmetadata', loaded);
      video.addEventListener('error', failed);
      video.preload = 'metadata';
      video.load();
    });
  }
  async function seekVideo(video, time, version) {
    await metadata(video, version);
    if (version !== sceneVersion) throw new Error('Scene changed.');
    const target = Math.max(0, Math.min(time, video.duration - 1 / 60));
    if (Math.abs(video.currentTime - target) < 0.0001 && video.readyState >= 2) return;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('Video seek timed out.')), 10000);
      const complete = () => finish();
      const failed = () => finish(new Error('Video could not be decoded.'));
      function finish(error) {
        clearTimeout(timer);
        video.removeEventListener('seeked', complete);
        video.removeEventListener('error', failed);
        if (version !== sceneVersion) reject(new Error('Scene changed.'));
        else if (error) reject(error);
        else resolve();
      }
      video.addEventListener('seeked', complete);
      video.addEventListener('error', failed);
      video.currentTime = target;
    });
  }
  function showQuestion(level) {
    questionLevel = level;
    const scene = scenes[sceneIndex];
    const qa = scene.levels.find(item => Number(item.level) === level);
    activateTab(questionTabs, questionTabs.find(tab => Number(tab.dataset.questionLevel) === level));
    $('#question-panel').setAttribute('aria-labelledby', `question-tab-${level}`);
    $('#experiment-question').textContent = qa.question;
    $('#experiment-problem').textContent = qa.problem;
    $('#experiment-answer').textContent = `${qa.gt}${qa.unit ? ` ${qa.unit}` : ' (dimensionless)'}`;
  }
  function showSource(scene) {
    const container = $('#experiment-source');
    container.replaceChildren();
    const description = document.createElement('p');
    description.textContent = `Example ${scene.pairId} from the complete 551-triplet benchmark package.`;
    container.append(description);
    const sources = document.createElement('p');
    sources.textContent = `Question IDs: ${scene.levels.map(level => level.question_id).join(' / ')}. Event times use zero-based source frames at 60 fps; each recording has its own clock.`;
    container.append(sources);
    scene.events.forEach(event => {
      const p = document.createElement('p');
      p.textContent = `${event.label}: L2 frame ${event.sim_frame} (${event.sim_time.toFixed(3)} s); L3 frame ${event.real_frame} (${event.real_time.toFixed(3)} s).`;
      container.append(p);
    });
    const note = document.createElement('p');
    note.textContent = scene.key === 'projectile' ? 'The real and simulated balls travel in different image directions. The aligned question concerns scalar landing speed.' : 'The scene preserves object roles, physical events and the queried quantity. Its numerical values and observations differ across levels.';
    container.append(note);
    for (const [key, label] of [['simulation', 'Download simulation'], ['real-world', 'Download real recording']]) {
      const a = document.createElement('a');
      a.href = scene.media[key].video;
      a.download = '';
      a.textContent = label;
      container.append(a);
    }
    const a = document.createElement('a');
    a.href = 'assets/media/demo-provenance.json';
    a.textContent = 'Source and event manifest';
    a.target = '_blank';
    container.append(a);
  }
  function clearEventSelection() {
    $$('.event-buttons button').forEach(button => button.setAttribute('aria-pressed', 'false'));
  }
  async function selectEvent(event, button) {
    const version = sceneVersion;
    const operation = ++operationVersion;
    pairVideos.forEach(video => video.pause());
    errorMessage.hidden = true;
    clearEventSelection();
    button?.setAttribute('aria-pressed', 'true');
    setBusy(true, operation);
    try {
      await Promise.all([seekVideo(sim, event.sim_time, version), seekVideo(real, event.real_time, version)]);
      if (version !== sceneVersion || operation !== operationVersion) return;
      $('#event-description').textContent = event.key === 'start'
        ? 'Beginning of each recording. The two clocks are independent.'
        : `${event.label}: simulation ${event.sim_time.toFixed(3)} s (frame ${event.sim_frame}); real recording ${event.real_time.toFixed(3)} s (frame ${event.real_frame}). Matched by physical phase.`;
    } catch (error) {
      if (version === sceneVersion) { errorMessage.hidden = false; clearEventSelection(); }
    } finally {
      if (version === sceneVersion) { setBusy(false, operation); updateClocks(); updatePairControl(); }
    }
  }
  function selectExperiment(index) {
    sceneIndex = index;
    sceneVersion += 1;
    operationVersion += 1;
    pairVideos.forEach(video => video.pause());
    const scene = scenes[index];
    const tabs = $$('[role="tab"]', picker);
    activateTab(tabs, tabs[index]);
    panel.setAttribute('aria-labelledby', tabs[index].id);
    panel.setAttribute('aria-busy', 'false');
    playPair.disabled = false;
    $('#replay-pair').disabled = false;
    errorMessage.hidden = true;
    $('#experiment-family').textContent = scene.family;
    $('#experiment-name').textContent = scene.name;
    $('#experiment-pair').textContent = scene.pairId;
    const media = [scene.media.simulation, scene.media['real-world']];
    pairVideos.forEach((video, i) => {
      video.preload = 'none';
      video.poster = media[i].poster;
      video.src = media[i].video;
      video.load();
      video.playbackRate = Number(speed.value);
      $('.video-loading', video.parentElement).hidden = true;
    });
    const eventButtons = $('#event-buttons');
    eventButtons.replaceChildren();
    const start = { key: 'start', label: 'Start', sim_time: 0, real_time: 0 };
    [start, ...scene.events].forEach(event => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = event.label;
      button.dataset.event = event.key;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => selectEvent(event, button));
      eventButtons.append(button);
    });
    $('#event-description').textContent = 'Select a physical event to inspect the corresponding moments. Each video keeps its own clock.';
    showQuestion(questionLevel);
    showSource(scene);
    updateClocks();
    updatePairControl();
    $('.question-details').open = false;
  }
  async function startPair() {
    pauseOtherGroups('experiment');
    const version = sceneVersion;
    const results = await Promise.allSettled(pairVideos.map(video => video.play()));
    if (version !== sceneVersion) return;
    if (results.some(result => result.status === 'rejected')) {
      pairVideos.forEach(video => video.pause());
      errorMessage.hidden = false;
    }
    updatePairControl();
  }
  if (scenes.length) {
    scenes.forEach((scene, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = `experiment-tab-${index}`;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', 'experiment-panel');
      button.setAttribute('aria-selected', String(index === 0));
      button.tabIndex = index === 0 ? 0 : -1;
      button.innerHTML = `<svg viewBox="0 0 44 44" aria-hidden="true">${drawings[scene.key]}</svg><span>${scene.name}<small>${scene.subtitle}</small></span>`;
      button.addEventListener('click', () => selectExperiment(index));
      picker.append(button);
    });
    questionTabs.forEach(tab => tab.addEventListener('click', () => showQuestion(Number(tab.dataset.questionLevel))));
    selectExperiment(0);
  } else {
    errorMessage.hidden = false;
    errorMessage.textContent = 'The example manifest is unavailable. The paper and original figures remain accessible below.';
  }
  pairVideos.forEach(video => {
    video.addEventListener('timeupdate', updateClocks);
    video.addEventListener('loadedmetadata', () => { video.playbackRate = Number(speed.value); });
    for (const event of ['play', 'pause', 'ended']) video.addEventListener(event, updatePairControl);
    video.addEventListener('play', () => { pauseOtherGroups('experiment'); clearEventSelection(); });
    video.addEventListener('waiting', () => { $('.video-loading', video.parentElement).hidden = false; });
    for (const event of ['playing', 'canplay', 'seeked', 'error']) video.addEventListener(event, () => { $('.video-loading', video.parentElement).hidden = true; });
    video.addEventListener('error', () => { if (video.currentSrc) errorMessage.hidden = false; });
  });
  playPair.addEventListener('click', async () => {
    const version = sceneVersion;
    if (pairVideos.some(video => !video.paused && !video.ended)) { pairVideos.forEach(video => video.pause()); return; }
    if (pairVideos.some(video => video.ended)) {
      await selectEvent({ key: 'start', sim_time: 0, real_time: 0 }, $('[data-event="start"]'));
    }
    if (version === sceneVersion && errorMessage.hidden) startPair();
  });
  $('#replay-pair').addEventListener('click', async () => {
    const version = sceneVersion;
    await selectEvent({ key: 'start', sim_time: 0, real_time: 0 }, $('[data-event="start"]'));
    if (version === sceneVersion && errorMessage.hidden) startPair();
  });
  speed.addEventListener('change', () => pairVideos.forEach(video => { video.playbackRate = Number(speed.value); }));
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      if (!entries[0].isIntersecting) pairVideos.forEach(video => video.pause());
    }, { threshold: 0 }).observe($('.paired-videos'));
  }

  }

  $$('[role="tablist"]').forEach(addTabKeys);
})();
