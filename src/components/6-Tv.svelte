<script>
  import Screen from './Screen.svelte';

  let {
    stage,
    mode = 'off',
    osdShow = true,
    osdCh = '',
    osdTitle = '',
    volBars = '',
    buffering = false,
    videoEl = $bindable(null),
    onstep = () => {},
    onretry = () => {},
    ontouch = () => {}
  } = $props();

  const DETENT = 0.42; // radians of dial travel per channel step
  let drag = null;

  function pointerdown(e) {
    ontouch();
    drag = { last: angleOf(e), acc: 0 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.classList.add('grab');
    e.preventDefault();
  }

  function angleOf(e) {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  }

  function pointermove(e) {
    if (!drag) return;
    const a = angleOf(e);
    let d = a - drag.last;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    drag.last = a;
    drag.acc += d;
    while (Math.abs(drag.acc) >= DETENT) {
      const dir = drag.acc > 0 ? 1 : -1;
      drag.acc -= dir * DETENT;
      onstep(dir);
    }
  }

  function pointerup() {
    drag = null;
  }
</script>

<div class="tv">
  <div class="cabinet">
    <div class="bezel">
      <Screen {stage} {mode} {osdShow} {osdCh} {osdTitle} {volBars} {buffering} bind:videoEl {onretry} />
    </div>

    <div class="panel">
      <div class="brand">قبل ما تبني</div>
      <div class="knobwrap">
        <div
          class="knob"
          role="slider"
          tabindex="0"
          aria-label="بكرة القنوات"
          aria-valuemin="1"
          aria-valuemax="4"
          aria-valuenow="1"
          onpointerdown={pointerdown}
          onpointermove={pointermove}
          onpointerup={pointerup}
          onpointercancel={pointerup}
          onclick={() => { ontouch(); onstep(1); }}
          onkeydown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onstep(1); }
          }}>
          <span class="knob-mark"></span>
        </div>
        <div class="knobcap">CH</div>
      </div>
      <div class="grille" aria-hidden="true"></div>
      <div class="led" aria-hidden="true"></div>
    </div>
  </div>
  <div class="legs" aria-hidden="true"><i></i><i></i></div>
</div>

<style>
  .tv {
    position: relative;
    margin: 0 auto;
    width: min(94vw, 460px);
    z-index: 3;
  }

  @media (min-aspect-ratio: 1/1) {
    .tv { width: min(58vw, 420px); }
  }

  /* on a wide screen the set scales with the table it stands on */
  @media (min-width: 900px) {
    .tv { width: calc(var(--set, 900px) * 0.66); }
    .brand { font-size: 12px; }
    .knob { width: 54px; height: 54px; }
    .knobcap { font-size: 9px; }
    .grille { height: 18px; }
    .led { width: 6px; height: 6px; }
  }

  .cabinet {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2%;
    padding: 3.2% 3.2% 2.4%;
    border-radius: 11px;
    background: linear-gradient(165deg, #4c4c4c 0%, #363636 36%, #262626 70%, #1b1b1b 100%);
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.18) inset,
      0 -2px 10px rgba(0, 0, 0, 0.6) inset,
      0 2px 0 rgba(0, 0, 0, 0.5),
      0 14px 28px rgba(0, 0, 0, 0.55);
  }

  .bezel {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    padding: 3.6%;
    border-radius: 9px;
    background: linear-gradient(160deg, #0f0f0f, #1c1c1c 55%, #0d0d0d);
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.8), 0 2px 6px rgba(0, 0, 0, 0.65) inset;
  }

  .panel {
    flex: 0 0 auto;
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 2.6% 1.5% 0.4%;
    min-width: 0;
    width: 100%;
  }

  .brand {
    font-size: clamp(6px, 1.8vw, 10px);
    font-weight: 700;
    color: rgba(240, 240, 240, 0.5);
    text-align: center;
    line-height: 1.15;
    white-space: nowrap;
  }

  .knobwrap { display: flex; flex-direction: column; align-items: center; gap: 3px; }

  .knob {
    position: relative;
    width: clamp(30px, 9vw, 46px);
    height: clamp(30px, 9vw, 46px);
    border-radius: 50%;
    background:
      conic-gradient(from 0deg, #242424 0 6deg, #383838 6deg 12deg, #242424 12deg 18deg),
      radial-gradient(circle at 34% 28%, #4a4a4a, #1e1e1e 70%);
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.22) inset,
      0 -3px 8px rgba(0, 0, 0, 0.6) inset,
      0 4px 10px rgba(0, 0, 0, 0.55);
    cursor: grab;
    touch-action: none;
    transform: rotate(var(--knob-rot, 0deg));
    outline: none;
  }
  .knob:focus-visible { box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.45), 0 4px 10px rgba(0, 0, 0, 0.55); }
  .knob.grab { cursor: grabbing; }

  .knob-mark {
    position: absolute;
    top: 9%;
    left: 50%;
    width: 2px;
    height: 34%;
    margin-left: -1px;
    border-radius: 2px;
    background: linear-gradient(180deg, #f2f2f2, rgba(242, 242, 242, 0.2));
    box-shadow: 0 0 6px rgba(255, 255, 255, 0.5);
  }

  .knobcap { font-size: clamp(5px, 1.5vw, 8px); letter-spacing: 0.14em; color: rgba(240, 240, 240, 0.38); }

  .grille {
    flex: 1 1 auto;
    width: auto;
    height: clamp(10px, 3vw, 16px);
    min-height: 0;
    border-radius: 3px;
    background: repeating-linear-gradient(180deg, rgba(0, 0, 0, 0.6) 0 2px, rgba(255, 255, 255, 0.05) 2px 4px);
    opacity: 0.8;
  }

  .led {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #f0f0f0;
    box-shadow: 0 0 7px rgba(255, 255, 255, calc(0.15 + var(--tube) * 0.85));
    opacity: calc(0.25 + var(--tube) * 0.75);
  }

  .legs {
    position: absolute;
    left: 15%;
    right: 15%;
    bottom: -7px;
    height: 8px;
    display: flex;
    justify-content: space-between;
  }
  .legs i {
    width: 13%;
    height: 100%;
    background: linear-gradient(180deg, #242424, #0c0c0c);
    clip-path: polygon(18% 0, 82% 0, 100% 100%, 0 100%);
  }
</style>
