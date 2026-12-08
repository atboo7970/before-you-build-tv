<script>
  import { onMount } from 'svelte';
  import { CHANNELS, ar } from './lib/channels.js';
  import { createStage } from './lib/stage.js';
  import { createAudio } from './lib/audio.js';
  import Tv from './components/Tv.svelte';
  import Remote from './components/Remote.svelte';

  const stage = createStage();
  const audio = createAudio();

  let power = $state(false);
  let idx = $state(0);
  let vol = $state(60);
  let mode = $state('off');
  let buffering = $state(false);
  let osdShow = $state(true);
  let volBars = $state('');
  let hinted = $state(false);
  let videoEl = $state(null);
  let roomEl = $state(null);
  let debug = $state(false);
  let fps = $state(0);

  let gestured = false;
  let seq = 0;
  let osdTimer = 0;
  let volTimer = 0;
  let swipe = null;

  const ch = $derived(CHANNELS[idx]);
  const osdCh = $derived('القناة ' + ar(idx + 1));

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- the engine follows the app state ---------- */
  $effect(() => {
    stage.setMode(mode);
  });

  $effect(() => {
    const m = mode;
    const v = vol / 100;
    if (!power) return audio.hiss(0);
    if (m === 'playing') audio.hiss(0.004 * v);
    else if (m === 'tuning') audio.hiss(0.03 * v);
    else if (m === 'static' || m === 'nosignal') audio.hiss(0.026 * v);
    else if (m === 'error') audio.hiss(0.006 * v);
    else audio.hiss(0.003 * v);
  });

  /* ---------- helpers ---------- */
  function gesture() {
    if (!gestured) {
      gestured = true;
      audio.init();
      hinted = true;
    }
    stage.pulsePress();
  }

  function flashOsd() {
    osdShow = true;
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => (osdShow = false), 3600);
  }

  function applyVolume() {
    if (!videoEl) return;
    videoEl.volume = Math.max(0, Math.min(1, vol / 100));
    videoEl.muted = !gestured || vol === 0;
  }

  /* ---------- channel change ---------- */
  function tuneTo(i) {
    const target = Math.max(0, Math.min(CHANNELS.length - 1, i));
    const my = ++seq;
    idx = target;
    stage.setKnobTarget(target * 34);
    flashOsd();
    if (!power) return;

    audio.tune();
    mode = 'tuning';
    buffering = false;

    sleep(620).then(() => {
      if (my !== seq) return;
      const c = CHANNELS[idx];
      if (!c.src) {
        mode = 'nosignal';
        return;
      }
      playChannel(c, my);
    });
  }

  function playChannel(c, my) {
    const v = videoEl;
    if (!v) return;
    buffering = true;
    let done = false;

    const finish = (ok) => {
      if (done) return;
      done = true;
      buffering = false;
      if (my !== seq) return;
      mode = ok ? 'playing' : 'error';
    };

    const onPlaying = () => finish(true);
    const onError = () => finish(false);
    v.addEventListener('playing', onPlaying, { once: true });
    v.addEventListener('error', onError, { once: true });

    const want = new URL(c.src, document.baseURI).href;
    if (v.src !== want) {
      v.src = c.src;
      v.load();
    }
    try { v.currentTime = 0; } catch (e) {}
    applyVolume();

    const p = v.play();
    if (p && p.catch) p.catch(() => finish(false));
    setTimeout(() => { if (!done) finish(v.readyState >= 2); }, 9000);
  }

  function step(dir) {
    gesture();
    if (!power) {
      togglePower();
      return;
    }
    const next = idx + dir;
    if (next < 0 || next >= CHANNELS.length) {
      audio.thunk();
      return;
    }
    if (navigator.vibrate) navigator.vibrate(8);
    tuneTo(next);
  }

  /* ---------- power ---------- */
  async function togglePower() {
    gesture();
    if (power) {
      power = false;
      mode = 'off';
      if (videoEl) videoEl.pause();
      audio.hiss(0);
      audio.click(420);
      return;
    }
    power = true;
    mode = 'warming';
    audio.thunk();
    await sleep(660);
    if (!power) return;
    mode = 'static';
    await sleep(480);
    if (!power) return;
    tuneTo(idx);
  }

  /* ---------- volume ---------- */
  function changeVol(d) {
    gesture();
    vol = Math.max(0, Math.min(100, vol + d));
    const filled = Math.round(vol / 12.5);
    volBars = vol === 0 ? 'صامت' : '▮'.repeat(filled) + '▯'.repeat(8 - filled);
    audio.click(vol > 0 ? 1150 : 620);
    clearTimeout(volTimer);
    volTimer = setTimeout(() => (volBars = ''), 1700);
    applyVolume();
    flashOsd();
  }

  function retry() {
    gesture();
    if (!power) return togglePower();
    tuneTo(idx);
  }

  /* ---------- swipe on the set ---------- */
  function swipeStart(e) {
    if (e.target.closest('.knob, .remote, button')) return;
    swipe = { x: e.clientX, y: e.clientY, t: Date.now() };
  }
  function swipeEnd(e) {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    const dt = Date.now() - swipe.t;
    swipe = null;
    if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.2 && dt < 900) {
      step(dx < 0 ? 1 : -1);
    }
  }

  /* ---------- boot ---------- */
  onMount(() => {
    if (roomEl) stage.attachHost(roomEl);
    stage.start();
    stage.setKnobTarget(0);
    debug = new URLSearchParams(location.search).has('debug');

    const t1 = setTimeout(() => {
      power = true;
      mode = 'warming';
      setTimeout(() => {
        mode = 'static';
        setTimeout(() => { if (power) tuneTo(0); }, 480);
      }, 660);
    }, 340);

    let fpsTimer = 0;
    if (debug) {
      fpsTimer = setInterval(() => { fps = window.__motion ? window.__motion.fps : 0; }, 400);
    }

    const onKey = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
      else if (e.key === ' ') { e.preventDefault(); togglePower(); }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(t1);
      clearInterval(fpsTimer);
      window.removeEventListener('keydown', onKey);
      stage.stop();
    };
  });
</script>

<div class="room" data-lit={mode} bind:this={roomEl}>
  <div class="wall" aria-hidden="true"></div>
  <div class="ceiling" aria-hidden="true"></div>
  <div class="picture" aria-hidden="true"></div>
  <div class="skirting" aria-hidden="true"></div>
  <div class="lamp" aria-hidden="true"><i class="cord"></i><i class="shade"></i><i class="bulb"></i></div>
  <div class="floor" aria-hidden="true"></div>
  <div class="tvlight" aria-hidden="true"></div>
  <div class="vignette" aria-hidden="true"></div>

  <div class="scene">
    <div class="table">
      <div class="tabletop" onpointerdown={swipeStart} onpointerup={swipeEnd} onpointercancel={() => (swipe = null)}>
        <div class="grainwood" aria-hidden="true"></div>
        <div class="cupring" aria-hidden="true"></div>
        <div class="wear" aria-hidden="true"></div>

        <Tv
          {stage}
          {mode}
          {osdShow}
          {osdCh}
          osdTitle={ch.title}
          {volBars}
          {buffering}
          bind:videoEl
          onstep={step}
          onretry={retry}
          ontouch={gesture} />
      </div>
      <div class="apron" aria-hidden="true"></div>

      <Remote
        onpower={togglePower}
        onchup={() => step(1)}
        onchdn={() => step(-1)}
        onvolup={() => changeVol(10)}
        onvoldn={() => changeVol(-10)}
        ontouch={gesture} />
      <div class="tlegs" aria-hidden="true"><i></i><i></i></div>
    </div>
  </div>

  <p class="hint" class:gone={hinted}>لف البكرة، أو اسحب على الشاشة</p>
  <footer class="foot">
    <span>قناة {ar(idx + 1)} من {ar(CHANNELS.length)}</span>
    <span class="sep" aria-hidden="true">·</span>
    <span>{ch.title}</span>
    {#if ch.sub}<span class="sep" aria-hidden="true">·</span><span>{ch.sub}</span>{/if}
  </footer>

  <div class="grain" aria-hidden="true"></div>
  <div class="dust" aria-hidden="true">
    {#each Array(6) as _, i}
      <i style="left:{(i * 37) % 100}%;top:{20 + ((i * 53) % 78)}%;animation-duration:{9 + (i % 7)}s;animation-delay:-{i * 0.7}s"></i>
    {/each}
  </div>
  {#if debug}
    <div class="fps">{fps} fps · {mode}</div>
  {/if}
</div>
