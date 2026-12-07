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
  const KEY = 'ramzy:light';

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
  let flipEl = $state(null);
  let frameEls = [];
  let flipCtl = null;

  let lampOn = $state(false);
  let pulling = $state(false);
  let showCordHint = $state(true);
  let active = $state(0);
  let ch = $state(0);
  let tuning = $state(false);
  let tvOn = $state(false);
  let osdShow = $state(false);
  let flipped = $state(false);
  let gestured = false;
  let seq = 0;
  let osdTimer = 0;

  const project = $derived(PROJECTS[ch]);

  let litLayers = [];
  let casts = [];
  let glows = [];
  function litRef(node) {
    litLayers.push(node);
    return { destroy() { litLayers = litLayers.filter((n) => n !== node); } };
  }
  function castRef(node) {
    casts.push(node);
    return { destroy() { casts = casts.filter((n) => n !== node); } };
  }
  function glowRef(node) {
    glows.push(node);
    return { destroy() { glows = glows.filter((n) => n !== node); } };
  }

  function frameRef(node) {
    frameEls.push(node);
    return { destroy() { frameEls = frameEls.filter((n) => n !== node); } };
  }

  function gesture() {
    if (!gestured) { gestured = true; audio.init(); }
  }

  function go(id) {
    gesture();
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function flashOsd() {
    osdShow = true;
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => (osdShow = false), 4200);
  }

  function tune(i) {
    const next = Math.max(0, Math.min(PROJECTS.length - 1, i));
    gesture();
    const my = ++seq;
    ch = next;
    flashOsd();
    if (!tvOn) {
      tvOn = true;
      tuning = false;
      stage.setMode('playing');
      audio.click(760);
      return;
    }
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

  /* اللمبة هي مفتاح النور: سحبة = لايت، سحبة تانية = دارك */
  function toggleLamp() {
    gesture();
    if (lampOn) {
      lampOn = false;
      room.setLamp(false);
      audio.thunk();
      try { localStorage.setItem(KEY, '0'); } catch (e) {}
      return;
    }
    pulling = true;
    audio.thunk();
    setTimeout(() => { pulling = false; }, 420);
    const steps = [70, 160, 100, 240, 120];
    let t = 0;
    steps.forEach((d, i) => {
      t += d;
      setTimeout(() => room.setBulb(i % 2 === 0), t);
    });
    setTimeout(() => {
      lampOn = true;
      room.setLamp(true);
      audio.click(720);
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
    }, t + 180);
  }

  function flipFrame() {
    gesture();
    flipped = !flipped;
    if (flipCtl) flipCtl.set(flipped);
    audio.click(560);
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
    room.attach({ host: hostEl, wall: wallEl, lamp: lampEl, frames: frameEls, litLayers, casts, glows });
    room.start();
    // الصوت بيتجهّز وقت التحميل، مش وقت أول لمسة (عشان التحويل يفضل ناعم)
    audio.init();
    if (screenEl) stage.attachScreen(screenEl);
    stage.setMode('off');
    if (flipEl) flipCtl = room.attachFlip(flipEl);

    // أول زيارة: الأوضة بتنوّر لوحدها. لو اختار دارك قبل كده، بنسيبها ضلمة.
    let pref = '1';
    try { pref = localStorage.getItem(KEY) || '1'; } catch (e) {}
    const t1 = setTimeout(() => {
      if (pref === '1') toggleLamp();
      else showCordHint = true;
    }, 620);
    const t2 = setTimeout(() => (showCordHint = false), 7000);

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
      clearTimeout(t2);
      io.disconnect();
      window.removeEventListener('keydown', onKey);
      room.stop();
      stage.stop();
    };
  });
</script>

<div class="room" bind:this={hostEl} class:lit={lampOn}>
  <div class="wall" bind:this={wallEl} aria-hidden="true"></div>
  <div class="wall wall-lit" use:litRef aria-hidden="true"></div>
  <div class="ceiling" aria-hidden="true"></div>
  <div class="ceiling ceiling-lit" use:litRef aria-hidden="true"></div>
  <div class="rail" aria-hidden="true"></div>
  <div class="rail rail-lit" use:litRef aria-hidden="true"></div>
  <div class="floor" aria-hidden="true"></div>
  <div class="floor floor-lit" use:litRef aria-hidden="true"></div>
  <div class="skirting" aria-hidden="true"></div>
  <div class="skirting skirting-lit" use:litRef aria-hidden="true"></div>

  <button class="lamp" bind:this={lampEl} type="button" onclick={toggleLamp}
    aria-pressed={lampOn} aria-label={lampOn ? 'اطفي اللمبة (دارك مود)' : 'نوّر اللمبة (لايت مود)'}>
    <span class="cord"></span>
    <span class="shade"></span>
    <span class="bulb"></span>
    <span class="chain" class:pulled={pulling}></span>
    <span class="cord-hint" class:show={showCordHint && !lampOn && active === 0}>اسحب الخيط</span>
  </button>

  <div class="dust" aria-hidden="true">
    {#each Array(5) as _, i}
      <i style="left:{(i * 41) % 100}%;top:{16 + ((i * 47) % 70)}%;animation-duration:{10 + (i % 6)}s;animation-delay:-{i * 0.9}s"></i>
    {/each}
  </div>
  <div class="glow" use:glowRef aria-hidden="true"></div>
  <div class="glow-warm" use:litRef aria-hidden="true"></div>

  <header class="top">
    <span class="mark">{NAME}</span>
    <span class="sep" aria-hidden="true">·</span>
    <span class="role">بورتفوليو</span>
  </header>

  <nav class="nav" aria-label="أقسام">
    <span class="nav-lit" use:litRef aria-hidden="true"></span>
    {#each STOPS as s, i}
      <button type="button" class:on={active === i} onclick={() => go(s.id)}>{s.label}</button>
    {/each}
  </nav>

  <main>
    <!-- ٠١ البداية -->
    <section id="entrance" class="stop">
      <div class="frame-slot card-slot" use:frameRef>
        <div class="cast" use:castRef aria-hidden="true"></div>
        <div class="hang" aria-hidden="true"></div>
        <div class="frame card-frame">
          <div class="card">
            <span class="paper" use:litRef aria-hidden="true"></span>
            <img class="portrait" src={avatarUrl} alt="رمزي" />
            <div class="printed">
              <div class="p-name">{NAME}</div>
              <div class="p-role">{ROLE}</div>
              <div class="p-meta"><span>{YEAR}</span><span>تصوير إعلانات</span><span>القاهرة</span></div>
            </div>
          </div>
        </div>
      </div>
      <div class="plate">٠١ — البداية</div>
      <p class="tagline">{TAGLINE}</p>
      <div class="hero-block">
        <ul class="pills" aria-label="الخدمات">
          {#each SERVICES.slice(0, 3) as s}<li>{s.t}</li>{/each}
        </ul>
        <div class="hero-cta">
          <a class="btn solid" href="mailto:{CONTACT.email}">احجز استشارة</a>
          <button class="btn ghost" type="button" onclick={() => go('work')}>شوف الأعمال</button>
        </div>
      </div>
      <div class="front-table" aria-hidden="true"></div>
    </section>

    <!-- ٠٢ عنّي: البرواز بيتقلب -->
    <section id="about" class="stop">
      <div class="frame-slot" use:frameRef>
        <div class="cast" use:castRef aria-hidden="true"></div>
        <div class="hang" aria-hidden="true"></div>
        <div class="frame flip-frame">
          <div class="wood" use:litRef aria-hidden="true"></div>
          <div class="flipper" bind:this={flipEl}>
            <div class="face">
              <div class="sheet">
                <span class="paper" use:litRef aria-hidden="true"></span>
                <span class="kicker">من هو رمزي؟</span>
                <h2>{TAGLINE}</h2>
                <p class="body">{ABOUT}</p>
                <button class="flipbtn" type="button" onclick={flipFrame}>اقلب البرواز ←</button>
              </div>
            </div>
            <div class="face back">
              <div class="sheet">
                <span class="paper" use:litRef aria-hidden="true"></span>
                <span class="kicker">في سطور</span>
                <h2>اللي بتعامل معاه بياخده</h2>
                <ul class="ticks">
                  {#each BULLETS as b}<li>{b}</li>{/each}
                </ul>
                <button class="flipbtn" type="button" onclick={flipFrame}>ارجع →</button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="plate">٠٢ — عنّي</div>
    </section>

    <!-- ٠٣ خدماتي -->
    <section id="services" class="stop">
      <div class="frame-slot" use:frameRef>
        <div class="cast" use:castRef aria-hidden="true"></div>
        <div class="hang" aria-hidden="true"></div>
        <div class="frame">
          <div class="wood" use:litRef aria-hidden="true"></div>
          <div class="sheet">
            <span class="paper" use:litRef aria-hidden="true"></span>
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
        </div>
      </div>
      <div class="plate">٠٣ — خدماتي</div>
    </section>

    <!-- ٠٤ أعمالي: التليفزيون فهرس الشغل -->
    <section id="work" class="stop">
      <div class="frame-slot" use:frameRef>
        <div class="cast" use:castRef aria-hidden="true"></div>
        <div class="hang" aria-hidden="true"></div>
        <div class="frame">
          <div class="sheet work">
            <span class="paper" use:litRef aria-hidden="true"></span>
            <span class="kicker">أعمالي</span>
            <h2>نماذج من الحملات والإعلانات</h2>

            <div class="stage-tv">
              <div class="tv" onpointerdown={swipeStart} onpointerup={swipeEnd} onpointercancel={() => (swipe = null)}>
                <div class="cabinet">
                  <div class="bezel">
                    <div class="screen" class:tuning>
                      <canvas class="noise" bind:this={screenEl} width="200" height="150" aria-hidden="true"></canvas>
                      <div class="mirror" class:off={tvOn} aria-hidden="true"></div>
                      <div class="cardosd" class:hide={tuning || !osdShow || !tvOn}>
                        <span class="ch">القناة {ar(ch + 1)}</span>
                        <span class="ti">{project.t}</span>
                        <span class="tg">{project.tag} · {YEAR}</span>
                      </div>
                      <div class="standby" class:hide={tvOn}>
                        <span>التليفزيون مقفول</span>
                        <span class="small">دوس على الشاشة أو لف البكرة</span>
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
                <button type="button" role="tab" aria-selected={tvOn && i === ch} class:on={tvOn && i === ch} onclick={() => tune(i)}>
                  <span class="n">{ar(i + 1)}</span>
                  <span class="t">{p.t}</span>
                  <span class="g">{p.tag}</span>
                </button>
              {/each}
            </div>
          </div>
        </div>
      </div>
      <div class="plate">٠٤ — أعمالي</div>
    </section>

    <!-- ٠٥ تواصل -->
    <section id="contact" class="stop">
      <div class="frame-slot" use:frameRef>
        <div class="cast" use:castRef aria-hidden="true"></div>
        <div class="hang" aria-hidden="true"></div>
        <div class="frame">
          <div class="wood" use:litRef aria-hidden="true"></div>
          <div class="sheet">
            <span class="paper" use:litRef aria-hidden="true"></span>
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
        </div>
      </div>
      <div class="plate">٠٥ — تواصل</div>
    </section>
  </main>
</div>

<style>
  .room {
    position: relative;
    min-height: 100dvh;
    overflow: hidden;
    --lamp: 0;
    --light: 0;
    --ink: rgb(232, 228, 220);
    --muted: rgb(158, 152, 142);
    --pink: rgb(236, 231, 222);
    --pmuted: rgb(124, 115, 105);
    --pline: rgba(255, 255, 255, 0.1);
    --bulbwarm: rgb(242, 242, 242);
    background: #060606;
  }

  /* ---------- الأوضة ---------- */
  .wall {
    position: fixed;
    inset: -10% 0 0 0;
    z-index: 0;
    background-image:
      repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.014) 0 1px, transparent 1px 46px),
      repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.28) 0 1px, transparent 1px 92px),
      radial-gradient(120% 90% at 50% 0%, #1c1b1a 0%, #121110 46%, #080807 100%);
  }
  .wall-lit {
    opacity: 0.005;
    will-change: opacity;
    background-image:
      radial-gradient(150% 120% at 26% 2%, transparent 34%, rgba(74, 55, 32, 0.3) 100%),
      repeating-linear-gradient(90deg, rgba(120, 96, 62, 0.028) 0 1px, transparent 1px 46px),
      radial-gradient(120% 95% at 26% 0%, #f7f0e1 0%, #ecdfc7 44%, #d2c1a2 100%);
  }
  .ceiling {
    position: fixed;
    inset: 0 0 auto 0;
    height: 18%;
    z-index: 0;
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.9), rgba(0, 0, 0, 0.2) 60%, transparent);
  }
  .ceiling-lit {
    opacity: 0.005;
    will-change: opacity;
    background: linear-gradient(180deg, rgba(120, 96, 62, 0.28), rgba(120, 96, 62, 0.06) 60%, transparent);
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
  .rail-lit {
    opacity: 0.005;
    will-change: opacity;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.4), rgba(120, 96, 62, 0.16));
  }
  .floor {
    position: fixed;
    inset: auto 0 0 0;
    height: 22%;
    z-index: 0;
    background:
      repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.03) 0 1px, transparent 1px 70px),
      linear-gradient(180deg, #0f0e0d, #060606);
  }
  .floor-lit {
    opacity: 0.005;
    will-change: opacity;
    background:
      repeating-linear-gradient(90deg, rgba(90, 70, 44, 0.14) 0 1px, transparent 1px 70px),
      linear-gradient(180deg, #c6b494, #a48f6d);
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
  .skirting-lit {
    opacity: 0.005;
    will-change: opacity;
    background: linear-gradient(180deg, #a0906f, #6e6151);
  }

  /* ---------- اللمبة (زرار النور) ---------- */
  .lamp {
    position: fixed;
    top: 0;
    left: 26%;
    margin-left: -46px;
    width: 92px;
    z-index: 7;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 0 0 10px;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .lamp .cord { width: 2px; height: 40px; background: linear-gradient(180deg, #101010, #34312c); }
  .lamp .shade {
    width: 62px;
    height: 30px;
    background: linear-gradient(180deg, #35322d, #171614 72%);
    clip-path: polygon(16% 0, 84% 0, 100% 100%, 0 100%);
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.55);
  }
  .lamp .bulb {
    width: 13px;
    height: 10px;
    border-radius: 50%;
    background: var(--bulbwarm);
    opacity: calc(0.1 + var(--lamp) * 0.9);
    box-shadow: 0 0 calc(8px + var(--lamp) * 46px) calc(1px + var(--lamp) * 16px) rgba(255, 246, 219, calc(var(--lamp) * 0.42));
  }
  .lamp .chain {
    width: 1px;
    height: 26px;
    background: repeating-linear-gradient(180deg, #7c766a 0 2px, transparent 2px 4px);
    transform-origin: top center;
    transition: transform 0.18s ease;
    opacity: 0.75;
  }
  .lamp .chain.pulled { transform: translateY(12px) scaleY(1.14); }
  .cord-hint {
    position: absolute;
    top: 96px;
    font-size: 9px;
    letter-spacing: 0.06em;
    color: var(--muted);
    background: rgba(0, 0, 0, 0.35);
    padding: 2px 7px;
    border-radius: 999px;
    opacity: 0;
    transition: opacity 0.5s ease;
    white-space: nowrap;
  }
  .cord-hint.show { opacity: 0.9; }

  .glow {
    position: fixed;
    top: -18vmin;
    left: 26%;
    width: 150vmin;
    height: 120vmin;
    margin-left: -75vmin;
    z-index: 0;
    pointer-events: none;
    opacity: 0;
    background: radial-gradient(closest-side, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.07) 46%, transparent 76%);
  }
  .glow-warm {
    position: fixed;
    top: -26vmin;
    left: 26%;
    width: 190vmin;
    height: 150vmin;
    margin-left: -95vmin;
    z-index: 0;
    pointer-events: none;
    opacity: 0.005;
    will-change: opacity;
    background: radial-gradient(closest-side, rgba(255, 246, 219, 0.42), rgba(255, 240, 205, 0.12) 44%, transparent 74%);
  }

  .dust { position: fixed; inset: 0; z-index: 1; pointer-events: none; opacity: calc(0.08 + var(--lamp) * 0.55); }
  .dust i {
    position: absolute;
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.5);
    animation: float linear infinite;
    will-change: transform;
  }
  @keyframes float {
    0% { transform: translate3d(0, 0, 0) scale(1); }
    50% { transform: translate3d(-12px, -70px, 0) scale(0.9); }
    100% { transform: translate3d(-24px, -140px, 0) scale(0.75); }
  }

  /* ---------- كروم ---------- */
  .top {
    position: fixed;
    top: calc(env(safe-area-inset-top) + 12px);
    right: 16px;
    z-index: 6;
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 11px;
    color: var(--muted);
  }
  .top .mark { font-weight: 800; color: var(--ink); }
  .top .sep { opacity: 0.4; }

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
    background: rgba(6, 6, 5, 0.92);
    border-top: 1px solid rgba(255, 255, 255, 0.06);
  }
  .nav-lit {
    position: absolute;
    inset: 0;
    z-index: 0;
    opacity: 0.005;
    will-change: opacity;
    background: rgba(244, 236, 220, 0.96);
    border-top: 1px solid rgba(120, 96, 62, 0.25);
  }
  .nav button {
    position: relative;
    z-index: 1;
    flex: 1 1 0;
    font: inherit;
    font-size: 10.5px;
    padding: 4px 2px 6px;
    border: 0;
    background: none;
    color: var(--muted);
    cursor: pointer;
    border-radius: 4px;
  }
  .nav button::before {
    content: "";
    display: block;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: currentColor;
    margin: 0 auto 5px;
    opacity: 0;
    transition: opacity 0.25s ease;
  }
  .nav button.on { color: var(--ink); }
  .nav button.on::before { opacity: 1; }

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

  /* ---------- البراويز ---------- */
  .frame-slot {
    position: relative;
    width: min(90vw, 430px);
    will-change: transform, opacity;
  }
  .cast {
    position: absolute;
    left: 6px;
    right: 6px;
    top: 10px;
    bottom: 18px;
    z-index: 0;
    border-radius: 4px;
    background: radial-gradient(112% 104% at 50% 44%, rgba(0, 0, 0, 0.95) 0%, rgba(0, 0, 0, 0.62) 52%, rgba(0, 0, 0, 0) 88%);
    opacity: 0.66;
    will-change: opacity, transform;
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
  .room.lit .hang::before,
  .room.lit .hang::after {
    background: linear-gradient(180deg, rgba(86, 66, 40, 0.55), rgba(86, 66, 40, 0.12));
  }

  .frame {
    position: relative;
    z-index: 1;
    padding: 9px;
    border-radius: 4px;
    background: linear-gradient(160deg, #33302b, #1c1a18 55%, #100f0e);
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.85), 0 1px 0 rgba(255, 255, 255, 0.1) inset;
  }
  .wood {
    position: absolute;
    inset: 0;
    z-index: 0;
    border-radius: 4px;
    background: linear-gradient(160deg, #a5855c, #7a5c3b 55%, #5b4429);
    opacity: 0.005;
    will-change: opacity;
  }
  .plate {
    position: relative;
    z-index: 2;
    margin-top: 24px;
    text-align: center;
    font-size: 10px;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  .card-slot .cast { top: 14px; }
  .card-frame { padding: 0; background: none; box-shadow: none; }
  .card-slot .plate { margin-top: 22px; }

  .sheet {
    position: relative;
    z-index: 1;
    overflow: hidden;
    border-radius: 2px;
    padding: 16px 15px 18px;
    background: linear-gradient(180deg, #1d1c1a, #171614 70%, #121110);
    box-shadow: inset 0 0 0 1px var(--pline);
  }
  .paper {
    position: absolute;
    inset: 0;
    z-index: -1;
    opacity: 0.005;
    will-change: opacity;
    background: linear-gradient(180deg, #fbf7ee, #f4eee1 70%, #eee7d8);
  }
  .kicker {
    display: inline-block;
    font-size: 10px;
    letter-spacing: 0.14em;
    color: var(--pmuted);
    border-bottom: 1px solid var(--pline);
    padding-bottom: 3px;
  }
  .sheet h2 {
    margin: 9px 0 8px;
    font-size: clamp(15px, 4.4vw, 19px);
    line-height: 1.35;
    font-weight: 800;
    color: var(--pink);
  }
  .body {
    margin: 0 0 10px;
    font-size: clamp(11.5px, 3.2vw, 13.5px);
    line-height: 1.75;
    color: var(--pink);
    opacity: 0.92;
  }
  .ticks {
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
    display: grid;
    grid-template-columns: 1fr;
    gap: 5px;
    font-size: clamp(11px, 3vw, 12.5px);
    color: var(--pink);
    opacity: 0.9;
  }
  .ticks li::before { content: "—"; color: var(--pmuted); margin-left: 6px; }

  /* كارت البيانات */
  .card {
    position: relative;
    border-radius: 3px;
    padding: 14px;
    background: linear-gradient(180deg, #201e1b, #171614);
    box-shadow: 0 0 0 8px #1d1b19, 0 0 0 9px #000, 0 20px 36px rgba(0, 0, 0, 0.6);
    display: flex;
    gap: 12px;
    align-items: center;
    transform: rotate(-1.2deg);
  }
  .room.lit .card {
    box-shadow: 0 0 0 8px #6b5335, 0 0 0 9px #3c2e1c, 0 20px 36px rgba(70, 52, 30, 0.42);
  }
  .card .paper { position: absolute; z-index: 0; }
  .card > :not(.paper) { position: relative; z-index: 1; }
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
    color: var(--pink);
  }
  .p-role { margin-top: 5px; font-size: clamp(10px, 3vw, 12px); color: var(--pmuted); line-height: 1.5; }
  .p-meta {
    margin-top: 9px;
    padding-top: 7px;
    border-top: 1px dashed var(--pline);
    display: flex;
    gap: 8px;
    font-size: 9.5px;
    letter-spacing: 0.06em;
    color: var(--pmuted);
  }

  .tagline {
    margin: 0;
    max-width: 88vw;
    text-align: center;
    font-size: clamp(12px, 3.4vw, 14px);
    color: var(--ink);
    opacity: 0.8;
  }
  .hero-block {
    margin-top: auto;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 9px;
    padding-bottom: 30px;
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
    border: 1px solid var(--pline);
    color: var(--ink);
    opacity: 0.72;
  }
  .room.lit .pills li {
    opacity: 1;
    background: rgba(255, 255, 255, 0.42);
    border-color: rgba(86, 66, 40, 0.22);
  }
  .room.lit .btn.ghost { background: rgba(255, 255, 255, 0.42); border-color: rgba(86, 66, 40, 0.28); }
  .hero-cta { display: flex; gap: 8px; margin-top: 2px; }
  .btn {
    font: inherit;
    font-size: clamp(11px, 3.1vw, 12.5px);
    font-weight: 700;
    padding: 9px 16px;
    border-radius: 3px;
    text-decoration: none;
    cursor: pointer;
    border: 1px solid var(--pline);
    background: none;
    color: var(--ink);
  }
  .btn.solid { background: var(--ink); color: #111; border-color: var(--ink); }
  .room.lit .btn.solid { background: #241f19; color: #f7f1e4; border-color: #241f19; }

  .front-table {
    position: relative;
    z-index: 2;
    width: calc(100% + 28px);
    margin: 0 -14px;
    height: 20px;
    background-image:
      repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.17) 0 1px, transparent 1px 10px),
      repeating-linear-gradient(89deg, rgba(255, 255, 255, 0.025) 0 4px, transparent 4px 34px),
      linear-gradient(180deg, #3b3935, #262523 62%, #151413);
    box-shadow: 0 -1px 0 rgba(255, 255, 255, 0.09) inset, 0 -12px 26px rgba(0, 0, 0, 0.55);
  }
  .room.lit .front-table {
    background-image:
      repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.12) 0 1px, transparent 1px 10px),
      repeating-linear-gradient(89deg, rgba(255, 255, 255, 0.06) 0 4px, transparent 4px 34px),
      linear-gradient(180deg, #a9885e, #806444 62%, #5d4629);
    box-shadow: 0 -1px 0 rgba(255, 255, 255, 0.3) inset, 0 -12px 26px rgba(80, 60, 35, 0.35);
  }

  /* الخدمات */
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 9px; margin-top: 6px; }
  .svc { border-top: 1px solid var(--pline); padding-top: 6px; }
  .svc .num { font-size: 8.5px; letter-spacing: 0.1em; color: var(--pmuted); }
  .svc h3 { margin: 2px 0 3px; font-size: clamp(11px, 3.1vw, 13px); font-weight: 800; line-height: 1.35; color: var(--pink); }
  .svc p { margin: 0; font-size: clamp(9.5px, 2.65vw, 11px); line-height: 1.6; color: var(--pink); opacity: 0.78; }

  /* البرواز اللي بيتقلب */
  .flip-frame { perspective: 1200px; }
  .flipper {
    position: relative;
    height: 306px;
    transform-style: preserve-3d;
    will-change: transform;
  }
  .face { position: absolute; inset: 0; backface-visibility: hidden; }
  .face .sheet { height: 100%; overflow: hidden; }
  .face.back { transform: rotateY(180deg); }
  .flipbtn {
    margin-top: 10px;
    font: inherit;
    font-size: 10.5px;
    padding: 6px 10px;
    border-radius: 2px;
    border: 1px solid var(--pline);
    background: none;
    color: var(--pink);
    cursor: pointer;
  }

  /* التليفزيون */
  .stage-tv { position: relative; padding-bottom: 9px; margin: 12px 0 6px; }
  .tv { position: relative; z-index: 2; margin: 0 auto -5px; width: min(74%, 260px); }
  .tabletop {
    position: absolute;
    left: 7%;
    right: 7%;
    bottom: 0;
    height: 13px;
    z-index: 1;
    border-radius: 1px;
    background-image:
      repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.2) 0 1px, transparent 1px 8px),
      linear-gradient(180deg, #4b4841, #2b2926 66%, #1a1917);
    box-shadow: 0 5px 11px rgba(0, 0, 0, 0.42), 0 1px 0 rgba(255, 255, 255, 0.12) inset;
  }
  .cabinet {
    display: flex;
    gap: 3%;
    padding: 4% 4% 3.4%;
    border-radius: 9px;
    background: linear-gradient(165deg, #4a4741, #2b2926 40%, #191817);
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
  .mirror {
    position: absolute;
    inset: 0;
    opacity: 1;
    transition: opacity 0.35s ease;
    background:
      radial-gradient(58% 44% at 32% 26%, rgba(255, 246, 219, 0.16), transparent 72%),
      linear-gradient(152deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0.02) 34%, rgba(0, 0, 0, 0.62) 100%);
  }
  .mirror.off { opacity: 0; }
  .standby {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    color: rgba(240, 236, 228, 0.5);
    font-size: clamp(9px, 2.7vw, 11px);
    transition: opacity 0.35s ease;
  }
  .standby.hide { opacity: 0; }
  .standby .small { font-size: clamp(8px, 2.3vw, 9.5px); opacity: 0.7; }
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
  .led { width: 4px; height: 4px; border-radius: 50%; background: #f6efdc; box-shadow: 0 0 6px rgba(255, 246, 219, 0.8); opacity: calc(0.15 + var(--lamp) * 0.85); }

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
    border: 1px solid var(--pline);
    border-radius: 2px;
    background: none;
    color: var(--pink);
    cursor: pointer;
    line-height: 1.4;
  }
  .channels button .n { font-size: 8.5px; color: var(--pmuted); }
  .channels button .t { min-width: 0; overflow-wrap: anywhere; }
  .channels button .g { font-size: 8.5px; color: var(--pmuted); white-space: nowrap; }
  .channels button.on { background: var(--pink); }
  .channels button.on .t { color: #14110e; }
  .channels button.on .n,
  .channels button.on .g { color: rgba(0, 0, 0, 0.55); }
  .room.lit .channels button.on { background: #1a1610; border-color: #1a1610; }
  .room.lit .channels button.on .t { color: #f8f2e6; }
  .room.lit .channels button.on .n,
  .room.lit .channels button.on .g { color: rgba(255, 255, 255, 0.62); }

  /* التواصل */
  .cta {
    display: inline-block;
    margin: 6px 0 8px;
    padding: 9px 14px;
    border-radius: 3px;
    background: var(--pink);
    color: #14110e;
    text-decoration: none;
    font-size: clamp(11px, 3.2vw, 13px);
    font-weight: 700;
  }
  .room.lit .cta { color: #f8f2e6; }
  .links { display: flex; gap: 12px; margin-bottom: 12px; }
  .links a { font-size: 11px; color: var(--pink); text-decoration: none; border-bottom: 1px solid var(--pline); padding-bottom: 1px; }
  .quotes { display: grid; gap: 8px; }
  .quotes blockquote {
    margin: 0;
    padding: 8px 10px;
    border: 1px solid var(--pline);
    border-right: 2px solid var(--pmuted);
    border-radius: 2px;
  }
  .quotes p { margin: 0 0 4px; font-size: clamp(10.5px, 2.9vw, 12px); line-height: 1.65; color: var(--pink); opacity: 0.88; }
  .quotes cite { font-size: 9.5px; color: var(--pmuted); font-style: normal; }
</style>
