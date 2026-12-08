<script>
  let { onpower = () => {}, onchup = () => {}, onchdn = () => {}, onvolup = () => {}, onvoldn = () => {}, ontouch = () => {} } = $props();

  let dx = $state(0);
  let dy = $state(0);
  let pressed = $state('');
  let drag = $state(null);

  function down(e) {
    if (e.target.closest('button')) return;
    drag = { x: e.clientX, y: e.clientY, dx, dy, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function move(e) {
    if (!drag) return;
    const mx = e.clientX - drag.x;
    const my = e.clientY - drag.y;
    if (Math.abs(mx) + Math.abs(my) > 6) drag.moved = true;
    if (!drag.moved) return;
    dx = drag.dx + mx;
    dy = drag.dy + my;
  }

  function up() {
    drag = null;
  }

  function fire(act, e) {
    e.stopPropagation();
    ontouch();
    pressed = act;
    setTimeout(() => { if (pressed === act) pressed = ''; }, 140);
    if (act === 'power') onpower();
    else if (act === 'chup') onchup();
    else if (act === 'chdn') onchdn();
    else if (act === 'volup') onvolup();
    else if (act === 'voldn') onvoldn();
  }
</script>

<div
  class="remote"
  class:dragging={drag?.moved}
  style="--dx:{dx}px; --dy:{dy}px"
  role="group"
  aria-label="ريموت التليفزيون"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}>
  <div class="rcase">
    <button class="rbtn power" class:press={pressed === 'power'} type="button" aria-label="تشغيل وإطفاء"
      onpointerdown={(e) => fire('power', e)}>
      <span class="ico-power" aria-hidden="true"></span>
    </button>

    <div class="rpad">
      <button class="rbtn" class:press={pressed === 'chup'} type="button" aria-label="القناة اللي بعدها"
        onpointerdown={(e) => fire('chup', e)}>CH<b>+</b></button>
      <button class="rbtn" class:press={pressed === 'chdn'} type="button" aria-label="القناة اللي قبلها"
        onpointerdown={(e) => fire('chdn', e)}>CH<b>−</b></button>
      <button class="rbtn" class:press={pressed === 'volup'} type="button" aria-label="علّي الصوت"
        onpointerdown={(e) => fire('volup', e)}>VOL<b>+</b></button>
      <button class="rbtn" class:press={pressed === 'voldn'} type="button" aria-label="وطّي الصوت"
        onpointerdown={(e) => fire('voldn', e)}>VOL<b>−</b></button>
    </div>

    <div class="rstrip" aria-hidden="true"></div>
    <div class="rdot" aria-hidden="true"></div>
  </div>
  <div class="rshadow" aria-hidden="true"></div>
</div>

<style>
  .remote {
    position: absolute;
    right: 3.6%;
    bottom: -22%;
    z-index: 5;
    width: clamp(26px, 7.2vw, 40px);
    transform: translate3d(var(--dx, 0px), calc(var(--dy, 0px) - var(--press) * 1.5px), 0)
      rotate(calc(-9deg + var(--press) * 1.4deg));
    touch-action: none;
    cursor: grab;
  }
  .remote.dragging { cursor: grabbing; }

  @media (min-width: 900px) {
    .remote { width: clamp(34px, 2.7vw, 58px); right: 3.2%; bottom: -9%; }
    .rbtn { font-size: 8px; }
  }

  .rcase {
    position: relative;
    border-radius: 9px / 7px;
    padding: 9% 12% 12%;
    background: linear-gradient(160deg, #454545 0%, #2d2d2d 42%, #1a1a1a 100%);
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.22) inset,
      0 -2px 8px rgba(0, 0, 0, 0.6) inset,
      0 1px 0 rgba(0, 0, 0, 0.6),
      0 8px 14px rgba(0, 0, 0, 0.6);
    border: 1px solid rgba(0, 0, 0, 0.6);
  }

  .rcase::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: linear-gradient(200deg, rgba(255, 255, 255, 0.24), transparent 46%);
    opacity: calc(var(--glow) * 0.75);
    pointer-events: none;
  }

  .rbtn {
    display: block;
    width: 100%;
    margin: 0 0 12%;
    padding: 9% 0;
    font: inherit;
    font-size: clamp(5px, 1.6vw, 8px);
    font-weight: 700;
    color: #d8d8d8;
    border-radius: 3px;
    border: 1px solid rgba(0, 0, 0, 0.7);
    background: linear-gradient(180deg, #383838, #202020);
    box-shadow: 0 1px 0 rgba(255, 255, 255, 0.14) inset, 0 2px 3px rgba(0, 0, 0, 0.6);
    cursor: pointer;
    transition: transform 0.08s ease, box-shadow 0.08s ease, filter 0.08s ease;
    touch-action: manipulation;
  }
  .rbtn b { font-weight: 800; }
  .rbtn:active,
  .rbtn.press {
    transform: translateY(1px) scale(0.97);
    box-shadow: 0 1px 0 rgba(0, 0, 0, 0.5) inset;
    filter: brightness(1.5);
  }

  .rbtn.power {
    width: 58%;
    margin: 0 auto 14%;
    aspect-ratio: 1;
    border-radius: 50%;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(180deg, #3c3c3c, #232323);
  }

  .ico-power {
    position: relative;
    width: 38%;
    aspect-ratio: 1;
    border: 1.6px solid #e6e6e6;
    border-top-color: transparent;
    border-radius: 50%;
    display: block;
  }
  .ico-power::after {
    content: "";
    position: absolute;
    left: 50%;
    top: -22%;
    width: 1.6px;
    height: 52%;
    margin-left: -0.8px;
    background: #e6e6e6;
    border-radius: 2px;
  }

  .rpad { margin-bottom: 4%; }

  .rstrip {
    height: 6px;
    border-radius: 2px;
    background: repeating-radial-gradient(circle at 50% 50%, rgba(0, 0, 0, 0.75) 0 1px, rgba(255, 255, 255, 0.05) 1px 2px);
    background-size: 3px 3px;
    opacity: 0.8;
    margin: 6% 0 8%;
  }

  .rdot {
    width: 18%;
    aspect-ratio: 1;
    margin: 0 auto;
    border-radius: 50%;
    background: radial-gradient(circle at 40% 35%, #555, #111 70%);
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.7), 0 1px 0 rgba(255, 255, 255, 0.1) inset;
  }

  .rshadow {
    position: absolute;
    left: -8%;
    right: -8%;
    bottom: -6px;
    height: 9px;
    border-radius: 50%;
    background: radial-gradient(closest-side, rgba(0, 0, 0, 0.65), transparent 75%);
    filter: blur(2px);
    z-index: -1;
  }
</style>
