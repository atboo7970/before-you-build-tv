<script>
  import { onMount } from 'svelte';
  import { NAME, YEAR, ROLE, TAGLINE, ABOUT, BULLETS, SERVICES, PROJECTS, QUOTES, CONTACT } from './data.js';
  import { createRoom } from './engine.js';
  import { createStage } from '../lib/stage.js';
  import { createAudio } from '../lib/audio.js';
  import avatarUrl from '../assets/portfolio/ramzy-avatar.jpg';

  const room = createRoom();
  const stage = createStage();
  const audio = createAudio();

  const AR = '٠١٢٣٤٥٦٧٨٩';
  const ar = (n) => String(n).replace(/\d/g, (d) => AR[+d]);

  const STOPS = [
    { id: 'entrance', label: 'البداية' },
    { id: 'about', label: 'عنّي' },
    { id: 'services', label: 'خدماتي' },
    { id: 'work', label: 'أعمالي' },
    { id: 'contact', label: 'تواصل' }
  ];

  let hostEl = $state(null);
  let wallEl = $state(null);
  let lampEl = $state(null);
  let screenEl = $state(null);
  let frameEls = [];

  let lampOn = $state(false);
  let pulling = $state(false);
  let active = $state(0);
  let ch = $state(0);
  let tuning = $state(false);
  let osdShow = $state(true);
  let hinted = $state(false);
  let gestured = false;
  let seq = 0;
  let osdTimer = 0;

  const project = $derived(PROJECTS[ch]);

  function frameRef(node) {
    frameEls.push(node);
    return { destroy() { frameEls = frameEls.filter((n) => n !== node); } };
  }

  function gesture() {
    if (!gestured) { gestured = true; audio.init(); }
    hinted = true;
  }

  function go(id) {
    gesture();
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function flashOsd() {
    osdShow = true;
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => (osdShow = false), 3800);
  }

  function tune(i) {
    const next = Math.max(0, Math.min(PROJECTS.length - 1, i));
    gesture();
    const my = ++seq;
    ch = next;
    flashOsd();
    if (!lampOn) return;
    audio.tune();
    tuning = true;
    stage.setMode('tuning');
    setTimeout(() => {
      if (my !== seq) return;
      tuning = false;
      stage.setMode('playing');
      audio.click(900);
    }, 620);
  }

  function pullLamp() {
    if (lampOn) return;
    gesture();
    pulling = true;
    audio.thunk();
    setTimeout(() => { pulling = false; }, 420);
    const steps = [60, 150, 90, 260, 120, 0];
    let t = 0;
    steps.forEach((d, i) => {
      t += d;
      setTimeout(() => {
        if (i === steps.length - 1) {
          lampOn = true;
          room.setLamp(true);
          audio.click(700);
        } else {
          room.setLamp(i % 2 === 1);
        }
      }, t);
    });
  }

  let swipe = null;
  function swipeStart(e) { swipe = { x: e.clientX, y: e.clientY, t: Date.now() }; }
  function swipeEnd(e) {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    const dt = Date.now() - swipe.t;
    swipe = null;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy) * 1.2 && dt < 900) tune(ch + (dx < 0 ? 1 : -1));
  }

  let drag = null;
  function knobDown(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const cy = r.top + r.height / 2;
    const cx = r.left + r.width / 2;
    drag = { cx, cy, last: Math.atan2(e.clientY - cy, e.clientX - cx), acc: 0 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function knobMove(e) {
    if (!drag) return;
    const a = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx);
    let d = a - drag.last;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    drag.last = a;
    drag.acc += d;
    while (Math.abs(drag.acc) > 0.42) {
      const dir = drag.acc > 0 ? 1 : -1;
      drag.acc -= dir * 0.42;
      tune(ch + dir);
    }
  }

  onMount(() => {
    room.attach({ host: hostEl, wall: wallEl, lamp: lampEl, frames: frameEls });
    room.start();
    if (screenEl) stage.attachScreen(screenEl);
    stage.setMode('off');

    const t1 = setTimeout(() => pullLamp(), 700);

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const i = STOPS.findIndex((s) => s.id === e.target.id);
            if (i >= 0) active = i;
          }
        }
      },
      { rootMargin: '-45% 0px -45% 0px' }
    );
    STOPS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    });

    const onKey = (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); tune(ch + 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); tune(ch - 1); }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(t1);
      io.disconnect();
      window.removeEventListener('keydown', onKey);
      room.stop();
      stage.stop();
    };
  });
</script>

<div class="room" bind:this={hostEl} class:lit={lampOn}>
  <div class="wall" bind:this={wallEl} aria-hidden="true"></div>
  <div class="ceiling" aria-hidden="true"></div>
  <div class="rail" aria-hidden="true"></div>
  <div class="floor" aria-hidden="true"></div>
  <div class="skirting" aria-hidden="true"></div>

  <div class="lamp" bind:this={lampEl} aria-hidden="true">
    <i class="cord"></i>
    <i class="shade"></i>
    <i class="bulb"></i>
    <i class="chain" class:pulled={pulling}></i>
  </div>

  <div class="dust" aria-hidden="true">
    {#each Array(5) as _, i}
      <i style="left:{(i * 41) % 100}%;top:{16 + ((i * 47) % 70)}%;animation-duration:{10 + (i % 6)}s;animation-delay:-{i * 0.9}s"></i>
    {/each}
  </div>
  <div class="glow" aria-hidden="true"></div>

  <header class="top">
    <span class="mark">{NAME}</span>
    <span class="sep" aria-hidden="true">·</span>
    <span class="role">بورتفوليو</span>
  </header>

  <nav class="nav" aria-label="أقسام">
    {#each STOPS as s, i}
      <button type="button" class:on={active === i} onclick={() => go(s.id)}>{s.label}</button>
    {/each}
  </nav>

  <main>
    <section id="entrance" class="stop">
      <div class="frame card-frame" use:frameRef>
        <div class="hang" aria-hidden="true"></div>
        <div class="card">
          <img class="portrait" src={avatarUrl} alt="رمزي" />
          <div class="printed">
            <div class="p-name">{NAME}</div>
            <div class="p-role">{ROLE}</div>
            <div class="p-meta"><span>{YEAR}</span><span>تصوير إعلانات</span><span>القاهرة</span></div>
          </div>
        </div>
        <div class="plate">٠١ — البداية</div>
      </div>
      <p class="tagline">{TAGLINE}</p>
      <div class="hero-block">
        <ul class="pills" aria-label="الخدمات">
          {#each SERVICES.slice(0, 3) as s}<li>{s.t}</li>{/each}
        </ul>
        <div class="hero-cta">
          <a class="btn solid" href="mailto:{CONTACT.email}">احجز استشارة</a>
          <button class="btn ghost" type="button" onclick={() => go('work')}>شوف الأعمال</button>
        </div>
        {#if !lampOn}
          <button class="pullbtn" type="button" onclick={pullLamp}>اسحب خيط اللمبة</button>
        {/if}
      </div>
      <div class="front-table" aria-hidden="true"></div>
    </section>

    <section id="about" class="stop">
      <div class="frame" use:frameRef>
        <div class="hang" aria-hidden="true"></div>
        <div class="sheet">
          <span class="kicker">من هو رمزي؟</span>
          <h2>{TAGLINE}</h2>
          <p class="body">{ABOUT}</p>
          <ul class="ticks">
            {#each BULLETS as b}<li>{b}</li>{/each}
          </ul>
        </div>
        <div class="plate">٠٢ — عنّي</div>
      </div>
    </section>

    <section id="services" class="stop">
      <div class="frame" use:frameRef>
        <div class="hang" aria-hidden="true"></div>
        <div class="sheet">
          <span class="kicker">خدماتي</span>
          <h2>ماذا أقدم لعلامتك التجارية؟</h2>
          <div class="grid">
            {#each SERVICES as s, i}
              <div class="svc">
                <span class="num">{ar(i + 1)}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </div>
            {/each}
          </div>
        </div>
        <div class="plate">٠٣ — خدماتي</div>
      </div>
    </section>

    <section id="work" class="stop">
      <div class="frame" use:frameRef>
        <div class="hang" aria-hidden="true"></div>
        <div class="sheet work">
          <span class="kicker">أعمالي</span>
          <h2>نماذج من الحملات والإعلانات</h2>

          <div class="stage-tv">
          <div class="tv" onpointerdown={swipeStart} onpointerup={swipeEnd} onpointercancel={() => (swipe = null)}>
            <div class="cabinet">
              <div class="bezel">
                <div class="screen" class:tuning>
                  <canvas class="noise" bind:this={screenEl} width="200" height="150" aria-hidden="true"></canvas>
                  <div class="cardosd" class:hide={tuning || !osdShow}>
                    <span class="ch">القناة {ar(ch + 1)}</span>
                    <span class="ti">{project.t}</span>
                    <span class="tg">{project.tag} · {YEAR}</span>
                  </div>
                  <div class="scanlines" aria-hidden="true"></div>
                  <div class="glass" aria-hidden="true"></div>
                </div>
              </div>
              <div class="panel">
                <div
                  class="knob"
                  role="slider"
                  tabindex="0"
                  aria-label="بكرة القنوات"
                  aria-valuemin="1"
                  aria-valuemax={PROJECTS.length}
                  aria-valuenow={ch + 1}
                  style="--rot:{(ch - 1) * 34}deg"
                  onpointerdown={knobDown}
                  onpointermove={knobMove}
                  onclick={() => tune(ch + 1)}
                  onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tune(ch + 1); } }}>
                  <span class="knob-mark"></span>
                </div>
                <div class="knobcap">CH</div>
                <div class="grille" aria-hidden="true"></div>
                <div class="led" aria-hidden="true"></div>
              </div>
            </div>
          </div>
          <div class="tabletop" aria-hidden="true"></div>
          </div>

          <div class="channels" role="tablist" aria-label="الحملات">
            {#each PROJECTS as p, i}
              <button type="button" role="tab" aria-selected={i === ch} class:on={i === ch} onclick={() => tune(i)}>
                <span class="n">{ar(i + 1)}</span>
                <span class="t">{p.t}</span>
                <span class="g">{p.tag}</span>
              </button>
            {/each}
          </div>
        </div>
        <div class="plate">٠٤ — أعمالي</div>
      </div>
    </section>

    <section id="contact" class="stop">
      <div class="frame" use:frameRef>
        <div class="hang" aria-hidden="true"></div>
        <div class="sheet">
          <span class="kicker">تواصل</span>
          <h2>خلّينا نبدأ مشروعك الإعلاني</h2>
          <p class="body">احجز استشارة سريعة لمناقشة فكرة إعلانك، الإطلالة المناسبة، وتفاصيل التنفيذ.</p>
          <a class="cta" href="mailto:{CONTACT.email}">{CONTACT.email}</a>
          <div class="links">
            <a href={CONTACT.facebook} target="_blank" rel="noopener">فيسبوك</a>
            <a href={CONTACT.site} target="_blank" rel="noopener">الموقع الحالي</a>
          </div>
          <div class="quotes">
            {#each QUOTES as q}
              <blockquote>
                <p>{q.q}</p>
                <cite>{q.n} — {q.r}</cite>
              </blockquote>
            {/each}
          </div>
        </div>
        <div class="plate">٠٥ — تواصل</div>
      </div>
    </section>
  </main>

</div>

<style>
  .room {
    position: relative;
    min-height: 100dvh;
    overflow: hidden;
    background: radial-gradient(120% 80% at 50% 12%, #141414 0%, #0c0c0c 40%, #050505 100%);
  }

  .wall {
    position: fixed;
    inset: -10% 0 0 0;
    z-index: 0;
    background-image:
      repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.014) 0 1px, transparent 1px 46px),
      repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.28) 0 1px, transparent 1px 92px),
      radial-gradient(120% 90% at 50% 0%, #1d1d1d 0%, #121212 46%, #080808 100%);
    opacity: calc(0.35 + var(--lamp) * 0.65);
  }
  .rail {
    position: fixed;
    left: 0;
    right: 0;
    top: 62%;
    height: 6px;
    z-index: 0;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(0, 0, 0, 0.5));
    opacity: calc(0.25 + var(--lamp) * 0.75);
  }
  .ceiling {
    position: fixed;
    inset: 0 0 auto 0;
    height: 18%;
    z-index: 0;
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.9), rgba(0, 0, 0, 0.2) 60%, transparent);
  }
  .floor {
    position: fixed;
    inset: auto 0 0 0;
    height: 22%;
    z-index: 0;
    background:
      repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.03) 0 1px, transparent 1px 70px),
      linear-gradient(180deg, #0f0f0f, #070707);
    opacity: calc(0.4 + var(--lamp) * 0.6);
  }
  .skirting {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 22%;
    height: 9px;
    z-index: 0;
    background: linear-gradient(180deg, #232323, #0c0c0c);
    opacity: calc(0.3 + var(--lamp) * 0.7);
  }

  .lamp {
    position: fixed;
    top: 0;
    left: 26%;
    margin-left: -31px;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    pointer-events: none;
  }
  .lamp .cord { width: 2px; height: 46px; background: linear-gradient(180deg, #101010, #2c2c2c); }
  .lamp .shade {
    width: 62px;
    height: 30px;
    background: linear-gradient(180deg, #303030, #141414 72%);
    clip-path: polygon(16% 0, 84% 0, 100% 100%, 0 100%);
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.55);
  }
  .lamp .bulb {
    width: 12px;
    height: 9px;
    border-radius: 50%;
    background: #f2f2f2;
    opacity: calc(0.12 + var(--lamp) * 0.88);
    box-shadow: 0 0 calc(10px + var(--lamp) * 40px) calc(2px + var(--lamp) * 14px) rgba(255, 255, 255, calc(var(--lamp) * 0.35));
  }
  .lamp .chain {
    width: 1px;
    height: 26px;
    background: repeating-linear-gradient(180deg, #6b6b6b 0 2px, transparent 2px 4px);
    transform-origin: top center;
    transition: transform 0.18s ease;
    opacity: 0.7;
  }
  .lamp .chain.pulled { transform: translateY(10px) scaleY(1.12); }

  .glow {
    position: fixed;
    top: -18vmin;
    left: 26%;
    width: 150vmin;
    height: 120vmin;
    margin-left: -75vmin;
    z-index: 0;
    pointer-events: none;
    opacity: var(--lamp);
    background: radial-gradient(closest-side, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0.07) 46%, transparent 76%);
  }

  .dust { position: fixed; inset: 0; z-index: 1; pointer-events: none; opacity: calc(0.1 + var(--lamp) * 0.6); }
  .dust i {
    position: absolute;
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.55);
    animation: float linear infinite;
    will-change: transform;
  }
  @keyframes float {
    0% { transform: translate3d(0, 0, 0) scale(1); }
    50% { transform: translate3d(-12px, -70px, 0) scale(0.9); }
    100% { transform: translate3d(-24px, -140px, 0) scale(0.75); }
  }

  .top {
    position: fixed;
    top: calc(env(safe-area-inset-top) + 12px);
    right: 16px;
    z-index: 6;
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 11px;
    color: rgba(235, 235, 235, 0.7);
  }
  .top .mark { font-weight: 800; color: #f2f2f2; }
  .top .sep { opacity: 0.4; }
  .top .role { opacity: 0.75; }

  .nav {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 8;
    display: flex;
    align-items: flex-end;
    gap: 2px;
    padding: 6px 8px calc(env(safe-area-inset-bottom) + 6px);
    background: linear-gradient(180deg, rgba(8, 8, 8, 0.78), rgba(6, 6, 6, 0.97));
    border-top: 1px solid rgba(255, 255, 255, 0.07);
  }
  .nav button {
    flex: 1 1 0;
    font: inherit;
    font-size: 10.5px;
    padding: 4px 2px 6px;
    border: 0;
    background: none;
    color: rgba(232, 232, 232, 0.42);
    cursor: pointer;
    border-radius: 4px;
    transition: color 0.25s ease;
  }
  .nav button::before {
    content: "";
    display: block;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: #fff;
    margin: 0 auto 5px;
    opacity: 0;
    transition: opacity 0.25s ease;
  }
  .nav button.on { color: #fff; }
  .nav button.on::before { opacity: 1; }

  .hint {
    position: fixed;
    bottom: calc(env(safe-area-inset-bottom) + 18px);
    left: 50%;
    transform: translateX(-50%);
    z-index: 6;
    margin: 0;
    font-size: 11px;
    color: rgba(235, 235, 235, 0.55);
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(10, 10, 10, 0.6);
    transition: opacity 0.4s ease;
  }
  .hint.gone { opacity: 0; }

  main { position: relative; z-index: 3; }

  .stop {
    box-sizing: border-box;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: 11px;
    padding: 92px 14px 96px;
  }
  #entrance { padding-top: 112px; padding-bottom: 72px; }
  .hero-block {
    margin-top: auto;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 9px;
    padding-bottom: 30px;
  }
  .front-table {
    position: relative;
    z-index: 2;
    width: calc(100% + 28px);
    margin: 0 -14px;
    height: 26px;
    background-image:
      repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.3) 0 1px, transparent 1px 7px, rgba(0, 0, 0, 0.16) 7px 11px),
      repeating-linear-gradient(88deg, rgba(255, 255, 255, 0.03) 0 3px, transparent 3px 26px),
      linear-gradient(180deg, #4b4843, #302e2b 58%, #1c1b19);
    box-shadow: 0 -1px 0 rgba(255, 255, 255, 0.1) inset, 0 -12px 26px rgba(0, 0, 0, 0.55);
  }

  .frame {
    position: relative;
    width: min(90vw, 430px);
    padding: 9px;
    border-radius: 4px;
    background: linear-gradient(160deg, #2e2e2e, #191919 55%, #101010);
    box-shadow:
      0 0 0 1px rgba(0, 0, 0, 0.9),
      0 18px 34px rgba(0, 0, 0, 0.65),
      0 1px 0 rgba(255, 255, 255, 0.1) inset;
    will-change: transform, opacity;
  }
  .hang {
    position: absolute;
    top: -36px;
    left: 50%;
    width: 62%;
    height: 36px;
    transform: translateX(-50%);
    opacity: calc(0.15 + var(--lamp) * 0.85);
  }
  .hang::before,
  .hang::after {
    content: "";
    position: absolute;
    top: 0;
    left: 50%;
    width: 1px;
    height: 100%;
    background: linear-gradient(180deg, rgba(205, 205, 205, 0.55), rgba(160, 160, 160, 0.12));
    transform-origin: top center;
  }
  .hang::before { transform: rotate(30deg); }
  .hang::after { transform: rotate(-30deg); }
  .plate {
    margin-top: 7px;
    position: relative;
    z-index: 2;
    text-align: center;
    font-size: 10px;
    letter-spacing: 0.08em;
    color: rgba(240, 240, 240, 0.55);
  }

  .sheet {
    background: linear-gradient(180deg, #dedbd5, #d2cfc9 70%, #c9c6c0);
    color: #1b1b1b;
    border-radius: 2px;
    padding: 16px 15px 18px;
    box-shadow: inset 0 0 26px rgba(0, 0, 0, 0.18);
  }
  .kicker {
    display: inline-block;
    font-size: 10px;
    letter-spacing: 0.14em;
    color: #6a6a6a;
    border-bottom: 1px solid rgba(0, 0, 0, 0.2);
    padding-bottom: 3px;
  }
  .sheet h2 {
    margin: 9px 0 8px;
    font-size: clamp(15px, 4.4vw, 19px);
    line-height: 1.35;
    font-weight: 800;
  }
  .body {
    margin: 0 0 10px;
    font-size: clamp(11.5px, 3.2vw, 13.5px);
    line-height: 1.75;
    color: #2a2a2a;
  }
  .ticks {
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
    display: grid;
    grid-template-columns: 1fr;
    gap: 5px;
    font-size: clamp(11px, 3vw, 12.5px);
    color: #333;
  }
  .ticks li::before { content: "—"; color: #8a8a8a; margin-left: 6px; }

  .card-frame { padding: 0; background: none; box-shadow: none; }
  .card-frame .plate { margin-top: 16px; }
  .card {
    position: relative;
    background: linear-gradient(180deg, #e2dfd9, #cfccc6);
    border-radius: 3px;
    padding: 14px;
    box-shadow: 0 0 0 8px #1d1d1d, 0 0 0 9px #000, 0 20px 36px rgba(0, 0, 0, 0.7);
    display: flex;
    gap: 12px;
    align-items: center;
    transform: rotate(-1.2deg);
  }
  .portrait {
    width: 40%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: 2px;
    filter: grayscale(1) contrast(1.05);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
  }
  .printed { flex: 1 1 auto; min-width: 0; }
  .p-name {
    font-size: clamp(26px, 9vw, 40px);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.01em;
    color: #151515;
  }
  .p-role {
    margin-top: 5px;
    font-size: clamp(10px, 3vw, 12px);
    color: #3b3b3b;
    line-height: 1.5;
  }
  .p-meta {
    margin-top: 9px;
    padding-top: 7px;
    border-top: 1px dashed rgba(0, 0, 0, 0.25);
    display: flex;
    gap: 8px;
    font-size: 9.5px;
    letter-spacing: 0.06em;
    color: #5c5c5c;
  }
  .tagline {
    margin: 0;
    max-width: 88vw;
    text-align: center;
    font-size: clamp(12px, 3.4vw, 14px);
    color: rgba(240, 240, 240, 0.75);
  }
  .pills {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 5px;
    margin: 2px 0 0;
    padding: 0;
    max-width: 92vw;
  }
  .pills li {
    font-size: clamp(9.5px, 2.7vw, 11px);
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    color: rgba(240, 240, 240, 0.7);
    background: rgba(255, 255, 255, 0.04);
  }
  .hero-cta { display: flex; gap: 8px; margin-top: 2px; }
  .btn {
    font: inherit;
    font-size: clamp(11px, 3.1vw, 12.5px);
    font-weight: 700;
    padding: 9px 16px;
    border-radius: 3px;
    text-decoration: none;
    cursor: pointer;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: none;
    color: #f0f0f0;
  }
  .btn.solid { background: #ededed; color: #111; border-color: #ededed; }

  .pullbtn {
    font: inherit;
    font-size: 11px;
    padding: 7px 14px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.25);
    background: rgba(255, 255, 255, 0.06);
    color: #eee;
    cursor: pointer;
  }

  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 9px; margin-top: 6px; }
  .svc { border-top: 1px solid rgba(0, 0, 0, 0.16); padding-top: 6px; }
  .svc .num { font-size: 8.5px; letter-spacing: 0.1em; color: #7d7d7d; }
  .svc h3 { margin: 2px 0 3px; font-size: clamp(11px, 3.1vw, 13px); font-weight: 800; line-height: 1.35; }
  .svc p { margin: 0; font-size: clamp(9.5px, 2.65vw, 11px); line-height: 1.6; color: #3d3d3d; }

  .stage-tv { position: relative; padding-bottom: 12px; margin: 12px 0 6px; }
  .work .tv { position: relative; z-index: 2; margin: 0 auto; width: min(74%, 260px); }
  .tabletop {
    position: absolute;
    left: -6px;
    right: -6px;
    bottom: 0;
    height: 17px;
    z-index: 1;
    border-radius: 1px;
    background-image:
      repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.3) 0 1px, transparent 1px 7px, rgba(0, 0, 0, 0.14) 7px 11px),
      linear-gradient(180deg, #59564f, #35332f 62%, #201f1d);
    box-shadow: 0 6px 12px rgba(0, 0, 0, 0.4), 0 1px 0 rgba(255, 255, 255, 0.14) inset;
  }
  .cabinet {
    display: flex;
    gap: 3%;
    padding: 4% 4% 3.4%;
    border-radius: 9px;
    background: linear-gradient(165deg, #4a4a4a, #2b2b2b 40%, #191919);
    box-shadow: 0 1px 0 rgba(255, 255, 255, 0.18) inset, 0 10px 20px rgba(0, 0, 0, 0.5);
  }
  .bezel { flex: 1 1 auto; min-width: 0; padding: 3.4%; border-radius: 7px; background: linear-gradient(160deg, #0e0e0e, #1b1b1b 60%, #0c0c0c); }
  .screen {
    position: relative;
    aspect-ratio: 4/3;
    border-radius: 9% / 8%;
    overflow: hidden;
    background: #070707;
    box-shadow: 0 0 0 2px #040404;
  }
  .noise { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; opacity: 0; transition: opacity 0.18s; }
  .screen.tuning .noise { opacity: 1; }
  .cardosd {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 10%;
    text-align: center;
    color: #f4f4f4;
    text-shadow: 0 1px 3px #000;
    transition: opacity 0.4s ease;
  }
  .cardosd.hide { opacity: 0; }
  .cardosd .ch { font-size: clamp(8px, 2.6vw, 10px); letter-spacing: 0.1em; opacity: 0.75; }
  .cardosd .ti { font-size: clamp(10px, 3.2vw, 13px); font-weight: 800; line-height: 1.4; }
  .cardosd .tg { font-size: clamp(8px, 2.4vw, 10px); opacity: 0.7; }
  .scanlines {
    position: absolute;
    inset: 0;
    background: repeating-linear-gradient(180deg, rgba(0, 0, 0, 0.35) 0 1px, transparent 1px 3px);
    pointer-events: none;
  }
  .glass {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(120% 92% at 50% 42%, transparent 42%, rgba(0, 0, 0, 0.6) 90%);
    pointer-events: none;
  }
  .panel { flex: 0 0 18%; display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 4px; padding: 3% 0; }
  .knob {
    position: relative;
    width: clamp(24px, 7vw, 34px);
    aspect-ratio: 1;
    border-radius: 50%;
    background: conic-gradient(from 0deg, #232323 0 6deg, #363636 6deg 12deg, #232323 12deg 18deg), radial-gradient(circle at 34% 28%, #4a4a4a, #1c1c1c 70%);
    box-shadow: 0 1px 0 rgba(255, 255, 255, 0.2) inset, 0 3px 8px rgba(0, 0, 0, 0.55);
    transform: rotate(var(--rot, 0deg));
    transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
    touch-action: none;
    cursor: grab;
    outline: none;
  }
  .knob-mark { position: absolute; top: 9%; left: 50%; width: 2px; height: 34%; margin-left: -1px; background: #eee; border-radius: 2px; }
  .knobcap { font-size: 6px; letter-spacing: 0.14em; color: rgba(240, 240, 240, 0.4); }
  .grille { flex: 1 1 auto; width: 66%; min-height: 10px; background: repeating-linear-gradient(180deg, rgba(0, 0, 0, 0.6) 0 2px, rgba(255, 255, 255, 0.05) 2px 4px); }
  .led { width: 4px; height: 4px; border-radius: 50%; background: #f0f0f0; box-shadow: 0 0 6px rgba(255, 255, 255, 0.8); opacity: calc(0.2 + var(--lamp) * 0.8); }

  .channels { display: grid; gap: 3px; margin-top: 9px; }
  .channels button {
    display: grid;
    grid-template-columns: 13px 1fr auto;
    align-items: center;
    gap: 7px;
    font: inherit;
    font-size: clamp(9.5px, 2.8vw, 11px);
    text-align: right;
    padding: 6px 7px;
    border: 1px solid rgba(0, 0, 0, 0.13);
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.32);
    color: #2a2a2a;
    cursor: pointer;
    line-height: 1.4;
  }
  .channels button .n { font-size: 8.5px; color: #7d7d7d; }
  .channels button .t { min-width: 0; overflow-wrap: anywhere; }
  .channels button .g { font-size: 8.5px; color: #6f6f6f; white-space: nowrap; }
  .channels button.on { background: #1e1e1e; color: #f4f4f4; border-color: #1e1e1e; }
  .channels button.on .n,
  .channels button.on .g { color: rgba(255, 255, 255, 0.62); }

  .cta {
    display: inline-block;
    margin: 6px 0 8px;
    padding: 9px 14px;
    border-radius: 3px;
    background: #1c1c1c;
    color: #f4f4f4;
    text-decoration: none;
    font-size: clamp(11px, 3.2vw, 13px);
    font-weight: 700;
  }
  .links { display: flex; gap: 12px; margin-bottom: 12px; }
  .links a { font-size: 11px; color: #333; text-decoration: none; border-bottom: 1px solid rgba(0, 0, 0, 0.3); padding-bottom: 1px; }
  .quotes { display: grid; gap: 8px; }
  .quotes blockquote {
    margin: 0;
    padding: 8px 10px;
    background: rgba(255, 255, 255, 0.45);
    border-right: 2px solid rgba(0, 0, 0, 0.35);
    border-radius: 2px;
  }
  .quotes p { margin: 0 0 4px; font-size: clamp(10.5px, 2.9vw, 12px); line-height: 1.65; color: #2b2b2b; }
  .quotes cite { font-size: 9.5px; color: #666; font-style: normal; }

  @media (min-width: 420px) {
    .work .tv { width: 62%; }
  }
</style>
