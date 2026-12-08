<script>
  import { onMount } from 'svelte';

  let {
    stage,
    mode = 'off',
    osdShow = true,
    osdCh = '',
    osdTitle = '',
    volBars = '',
    buffering = false,
    videoEl = $bindable(null),
    onretry = () => {}
  } = $props();

  let canvasEl = $state(null);

  onMount(() => {
    if (canvasEl) stage.attachScreen(canvasEl);
  });

  const showNoise = $derived(mode === 'static' || mode === 'tuning' || mode === 'nosignal');

  // عدّاد الفيلم في أول الشريط: بنكتبه على الشاشة عشان الرقم الكبير ميتقريش كرقم قناة
  let counting = $state(false);
  function onTime(e) {
    const t = e.currentTarget.currentTime;
    counting = t > 0.2 && t < 5.4;
  }
</script>

<div class="screen" data-mode={mode}>
  <canvas class="noise" bind:this={canvasEl} class:on={showNoise} width="200" height="150" aria-hidden="true"></canvas>

  <video
    class="video"
    bind:this={videoEl}
    class:on={mode === 'playing'}
    playsinline
    loop
    preload="none"
    poster="assets/poster.jpg"
    ontimeupdate={onTime}
    aria-label="الحلقة الأولى"></video>

  {#if counting && mode === 'playing'}
    <div class="countnote" aria-hidden="true">عدّاد الفيلم</div>
  {/if}

  <div class="osd" class:hide={!osdShow}>
    <div class="osd-ch">{osdCh}</div>
    <div class="osd-title">{osdTitle}</div>
    {#if volBars}
      <div class="osd-vol"><i></i><span>{volBars}</span></div>
    {/if}
  </div>

  {#if mode === 'nosignal'}
    <div class="nosignal">لا إشارة</div>
  {/if}

  {#if buffering}
    <div class="buffering"><i></i><span>بيحمّل</span></div>
  {/if}

  {#if mode === 'error'}
    <div class="errorbox">
      <p>الفيديو مش راضي يفتح</p>
      <button type="button" onclick={onretry}>جرّب تاني</button>
    </div>
  {/if}

  <div class="scanlines" aria-hidden="true"></div>
  <div class="glass" aria-hidden="true"></div>
</div>

<style>
  .screen {
    position: relative;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    border-radius: 9% / 8%;
    background: #080808;
    isolation: isolate;
    box-shadow: 0 0 0 2px #050505;
    transform: translateZ(0);
  }

  .noise,
  .video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .noise {
    image-rendering: pixelated;
    opacity: 0;
    transition: opacity 0.2s linear;
  }
  .noise.on { opacity: 1; }

  .video {
    object-fit: cover;
    opacity: 0;
    transition: opacity 0.4s ease-out;
    transform: scale(1.012);
  }
  .video.on { opacity: 1; }

  .countnote {
    position: absolute;
    right: 5%;
    bottom: 5%;
    z-index: 3;
    font-size: clamp(7px, 2.2vw, 10px);
    font-weight: 700;
    letter-spacing: 0.02em;
    color: rgba(255, 255, 255, 0.78);
    background: rgba(0, 0, 0, 0.6);
    padding: 2px 7px;
    border-radius: 2px;
    pointer-events: none;
  }

  .osd {
    position: absolute;
    top: 7%;
    left: 6%;
    text-align: left;
    pointer-events: none;
    opacity: 1;
    transition: opacity 0.5s ease;
    color: #f6f6f6;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
    font-weight: 700;
    line-height: 1.5;
    padding: 6px 9px;
    border-radius: 3px;
    background: rgba(4, 4, 4, 0.86);
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.6);
  }
  .osd.hide { opacity: 0; }
  .osd-ch { font-size: clamp(10px, 3.4vw, 16px); letter-spacing: 0.02em; }
  .osd-title { font-size: clamp(8px, 2.5vw, 12px); font-weight: 600; opacity: 0.85; margin-top: 0.35em; }
  .osd-vol {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-top: 0.45em;
    justify-content: flex-start;
    font-size: clamp(8px, 2.6vw, 12px);
  }
  .osd-vol i {
    width: 11px;
    height: 9px;
    border: 1px solid #f0f0f0;
    border-right: 0;
    border-radius: 1px;
    box-shadow: 0 0 6px rgba(255, 255, 255, 0.5);
  }
  .osd-vol span { letter-spacing: 1px; font-size: clamp(9px, 2.8vw, 13px); }

  .nosignal {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: clamp(14px, 4.6vw, 24px);
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #f2f2f2;
    text-shadow: 0 0 2px #000, 0 0 14px rgba(255, 255, 255, 0.55);
    animation: jitter 3.6s steps(2, end) infinite;
    pointer-events: none;
  }
  @keyframes jitter {
    0%, 92%, 100% { transform: translate3d(0, 0, 0); }
    94% { transform: translate3d(0, -2px, 0); }
    96% { transform: translate3d(1px, 1px, 0); }
    98% { transform: translate3d(-1px, 0, 0); }
  }

  .buffering {
    position: absolute;
    bottom: 8%;
    left: 7%;
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: clamp(8px, 2.5vw, 11px);
    color: #eee;
    text-shadow: 0 0 2px #000, 0 0 8px rgba(255, 255, 255, 0.4);
    pointer-events: none;
  }
  .buffering i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.22);
    border-top-color: #eee;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }

  .errorbox {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 9px;
    padding: 10%;
    text-align: center;
    background: rgba(6, 6, 6, 0.85);
    color: #eee;
    font-size: clamp(9px, 2.8vw, 13px);
  }
  .errorbox p { margin: 0; opacity: 0.9; }
  .errorbox button {
    font: inherit;
    font-size: clamp(9px, 2.8vw, 12px);
    padding: 5px 13px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.35);
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    cursor: pointer;
  }
  .errorbox button:active { background: rgba(255, 255, 255, 0.18); }

  .scanlines {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      repeating-linear-gradient(180deg, rgba(0, 0, 0, 0.34) 0 1px, rgba(0, 0, 0, 0) 1px 3px),
      repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.028) 0 1px, transparent 1px 2px);
    opacity: calc(0.15 + var(--tube) * 0.85);
  }

  /* the set is much bigger on a wide screen: keep the on-screen type in proportion */
  @media (min-width: 900px) {
    .osd-ch { font-size: 20px; }
    .osd-title { font-size: 15px; }
    .osd-vol { font-size: 15px; }
    .osd-vol span { font-size: 16px; }
    .nosignal { font-size: 32px; }
    .countnote { font-size: 12px; }
    .buffering { font-size: 13px; }
    .errorbox { font-size: 15px; }
    .errorbox button { font-size: 14px; }
  }

  .glass {
    position: absolute;
    inset: 0;
    pointer-events: none;
    border-radius: inherit;
    background:
      radial-gradient(120% 92% at 50% 42%, transparent 40%, rgba(0, 0, 0, 0.55) 88%, rgba(0, 0, 0, 0.84) 100%),
      linear-gradient(122deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.02) 26%, transparent 44%);
    box-shadow: 0 0 40px rgba(0, 0, 0, 0.6) inset, 0 0 12px rgba(255, 255, 255, 0.07) inset;
    opacity: calc(0.1 + var(--tube) * 0.9);
  }
</style>
