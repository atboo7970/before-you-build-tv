<script>
  import { onMount } from 'svelte';
  import { NAME, YEAR, ROLE, TAGLINE, ABOUT, BULLETS, SERVICES, PROJECTS, QUOTES, CONTACT } from './data.js';
  import { stillFor } from './stills.js';
  import { createRoom } from './engine.js';
  import { createStage } from '../lib/stage.js';
  import { createAudio } from '../lib/audio.js';
  import avatarUrl from '../assets/portfolio/ramzy-avatar.jpg';

  /* كل قناة معاها صورة حلقتها المولّدة (scripts/gen-stills.mjs) */
  const CH = PROJECTS.map((p, i) => ({ ...p, stills: [stillFor(i)].filter(Boolean) }));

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
  let workFlipEl = $state(null);
  let decorEl = $state(null);
  let stripEl = $state(null);
  let railEl = $state(null);
  let cardEl = $state(null);
  let drawerEl = $state(null);
  let workFlipCtl = null;
  let lineCtl = null;
  let drawerCtl = null;
  let projectOpen = $state(false);
  let drawerOpen = $state(false);
  let lineW = 0;
  let railW = 0;
  let lineOff = [];
  let dStart = null;
  let dMoved = 0;
  let dPull = 0;
  let suppressClick = false;
  let swings = [];
  let lastKick = -1;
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
  let tuneTimer = 0;
  let hissTimer = 0;
  let crtEl = $state(null);
  let picEl = $state(null);
  let flickEl = $state(null);
  let washA = $state(null);
  let washB = $state(null);
  let glowA = $state(null);
  let glowB = $state(null);
  let tvBoxEl = $state(null);
  let frontTableEl = $state(null);
  let rugEl = $state(null);
  let washFlip = false;
  let tvLive = $state(false);

  const project = $derived(CH[ch]);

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

  /* ---------- لون القناة ----------
     كل قناة بتبوّي ضوء بلونها على الحيطة والأرضية وظل البراويز.
     الطبقات بتتبني مرة واحدة لكل قناة وبتتعمل بينهم cross-fade بالشفافية بس
     (compositing، مفيش إعادة رسم كل فريم ولا إعادة حساب ستايل للشجرة). */
  function washBg(p, lit) {
    const h = p.hue ?? 34;
    const s = p.sat ?? 55;
    const hc = (h + 168) % 360;
    const a = lit ? 0.12 : 0.34;
    return (
      'radial-gradient(118% 82% at 26% 0%, hsla(' + h + ',' + s + '%,58%,' + a + ') 0%, hsla(' + h + ',' + s + '%,50%,' + (a * 0.46).toFixed(3) + ') 40%, transparent 74%),' +
      'linear-gradient(0deg, hsla(' + h + ',' + s + '%,40%,' + (lit ? 0.1 : 0.26) + ') 0%, transparent 34%),' +
      'radial-gradient(92% 62% at 90% 92%, hsla(' + hc + ',' + Math.min(72, s + 10) + '%,46%,' + (lit ? 0.06 : 0.14) + ') 0%, transparent 68%)'
    );
  }

  function glowBg(p, lit) {
    const h = p.hue ?? 34;
    const s = p.sat ?? 55;
    return (
      'radial-gradient(closest-side at 26% 4%, hsla(' + h + ',' + s + '%,62%,' + (lit ? 0.26 : 0.34) + ') 0%, hsla(' +
      h + ',' + s + '%,52%,' + (lit ? 0.1 : 0.14) + ') 46%, transparent 76%)'
    );
  }

  function fadeTo(el, to, dur) {
    if (!el) return;
    const from = parseFloat(getComputedStyle(el).opacity) || 0;
    el.getAnimations().forEach((a) => a.cancel());
    if (!dur) {
      el.style.opacity = String(to);
      return;
    }
    el.animate([{ opacity: from }, { opacity: to }], {
      duration: dur,
      easing: 'cubic-bezier(.4,0,.2,1)',
      fill: 'forwards'
    });
  }

  function paintPalette(instant) {
    const p = CH[ch] || CH[0];
    const lit = lampOn;
    const next = washFlip ? washA : washB;
    const prev = washFlip ? washB : washA;
    const gn = washFlip ? glowA : glowB;
    const gp = washFlip ? glowB : glowA;
    washFlip = !washFlip;
    if (!next || !gn) return;
    const dur = instant ? 0 : 400;
    next.style.backgroundImage = washBg(p, lit);
    gn.style.backgroundImage = glowBg(p, lit);
    fadeTo(next, 1, dur);
    fadeTo(prev, 0, dur);
    fadeTo(gn, lit ? 0.8 : 1, dur);
    fadeTo(gp, 0, dur);
    if (hostEl) hostEl.style.setProperty('--casttint', p.hue + ', ' + (p.sat ?? 55) + '%');
  }

  /* ---------- تسخين الشاشة ----------
     خط أبيض بياخد الشاشة كلها، رعشة، وبعدها الصورة بتستقر. ٤٥٠ مللي. */
  function crtWarm() {
    if (crtEl) {
      crtEl.animate(
        [
          { transform: 'scale(1,0.04)', opacity: 0.9 },
          { transform: 'scale(1,1.07)', opacity: 1, offset: 0.4 },
          { transform: 'scale(1,0.88)', opacity: 0.78, offset: 0.52 },
          { transform: 'scale(1,1)', opacity: 1, offset: 0.66 },
          { transform: 'scale(1,1)', opacity: 0 }
        ],
        { duration: 450, easing: 'linear' }
      );
    }
    if (flickEl) {
      flickEl.animate(
        [
          { opacity: 0 },
          { opacity: 0.5, offset: 0.1 },
          { opacity: 0.06, offset: 0.2 },
          { opacity: 0.34, offset: 0.38 },
          { opacity: 0.04, offset: 0.56 },
          { opacity: 0 }
        ],
        { duration: 450, easing: 'steps(1,end)' }
      );
    }
    if (picEl) {
      picEl.animate(
        [
          { transform: 'scale(1.12,0.4)', opacity: 0, filter: 'brightness(2.6) contrast(0.5)' },
          { transform: 'scale(1.02,1.04)', opacity: 1, filter: 'brightness(1.45) contrast(0.92)', offset: 0.58 },
          { transform: 'scale(1,1)', opacity: 1, filter: 'brightness(1) contrast(1)' }
        ],
        { duration: 520, easing: 'cubic-bezier(.2,.72,.28,1)' }
      );
    }
  }

  /* تنقيل القناة: تشويش حقيقي، بعدين الشاشة بتسخن والصورة بتستقر */
  function switchChannel(next) {
    const changed = next !== ch;
    const my = ++seq;
    ch = next;
    flashOsd();
    paintPalette(false);
    if (!tvOn) {
      tvOn = true;
      tuning = false;
      stage.setMode('playing');
      audio.click(760);
      crtWarm();
      return;
    }
    if (!changed) {
      audio.click(900);
      return;
    }
    audio.tune();
    audio.burst(0.15, 0.42);
    audio.hiss(0.2);
    tuning = true;
    stage.setMode('tuning');
    clearTimeout(tuneTimer);
    tuneTimer = setTimeout(() => {
      if (my !== seq) return;
      tuning = false;
      stage.setMode('playing');
      audio.hiss(0.05);
      audio.click(900);
      crtWarm();
      clearTimeout(hissTimer);
      hissTimer = setTimeout(() => audio.hiss(0.015), 560);
    }, 300);
  }

  function tune(i) {
    const next = Math.max(0, Math.min(CH.length - 1, i));
    gesture();
    switchChannel(next);
  }

  /* اللمبة هي مفتاح النور: سحبة = لايت، سحبة تانية = دارك */
  function toggleLamp() {
    gesture();
    if (lampOn) {
      lampOn = false;
      room.setLamp(false);
      paintPalette(false);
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
      paintPalette(false);
      audio.click(720);
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
    }, t + 180);
  }

  const lineCards = $derived.by(() => {
    const out = [];
    CH.forEach((pr, i) => {
      if (pr.stills && pr.stills.length) pr.stills.forEach((src) => out.push({ i, src, t: pr.t }));
      else out.push({ i, src: null, t: pr.t });
    });
    return out;
  });

  /* القياس بلَيّاوت الكروت بس (offsetLeft/offsetWidth) — التحويلات اللي
     البندول بيكتبها مش بتلوّث الأرقام، فالكارت المختار بيقف في نص الشريط بالظبط. */
  function measureLine() {
    if (!railEl || !stripEl) return;
    lineW = stripEl.clientWidth;
    const pad = Math.round(lineW / 2) + 'px';
    railEl.style.paddingLeft = pad;
    railEl.style.paddingRight = pad;
    const cards = Array.prototype.slice.call(railEl.children);
    railW = railEl.scrollWidth;
    lineOff = cards.map((c) => railW - lineW / 2 - (c.offsetLeft + c.offsetWidth / 2));
  }

  function slipState(k) {
    const x = lineCtl && lineCtl.x ? lineCtl.x : 0;
    const c = lineOff[k] === undefined ? 0 : lineOff[k] - x;
    const t = Math.min(1.25, Math.abs(c) / (lineW * 0.6));
    const card = lineCards[k];
    return {
      r: card && card.i === ch ? 0 : k % 2 ? 1.4 : -1.7,
      s: 1 - 0.34 * t * t,
      o: Math.max(0, 1 - 1.3 * t)
    };
  }

  function lineTarget() {
    if (!lineOff.length) return 0;
    const i = Math.min(ch, lineOff.length - 1);
    const tx = lineOff[i];
    const max = Math.max(0, railW - lineW);
    return tx < 0 ? 0 : tx > max ? max : tx;
  }

  function openProject(i) {
    const next = Math.max(0, Math.min(CH.length - 1, i));
    gesture();
    switchChannel(next);
    if (!projectOpen) {
      projectOpen = true;
      if (workFlipCtl) workFlipCtl.set(true);
    }
  }

  function closeProject() {
    gesture();
    projectOpen = false;
    if (workFlipCtl) workFlipCtl.set(false);
    audio.click(600);
  }

  function stepProject(d) {
    const next = ch + d;
    if (next < 0 || next >= CH.length) return;
    gesture();
    switchChannel(next);
  }

  function setDrawer(on) {
    if (on === drawerOpen) return;
    drawerOpen = on;
    gesture();
    audio.click(on ? 520 : 380);
    if (drawerCtl) drawerCtl.release(on);
  }

  function drawerDown(e) {
    dStart = e.clientY;
    dMoved = 0;
    dPull = drawerOpen ? 1 : 0;
    if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
  }

  function drawerMove(e) {
    if (dStart === null) return;
    dMoved = e.clientY - dStart;
    const dy = dPull * 58 + dMoved;
    if (drawerCtl) drawerCtl.drag(dy <= 0 ? 0 : 1 - Math.exp(-dy / 55));
  }

  function drawerUp() {
    if (dStart === null) return;
    const dy = dPull * 58 + dMoved;
    const open = dy > 44;
    dStart = null;
    suppressClick = true;
    drawerOpen = open;
    gesture();
    audio.click(open ? 520 : 380);
    if (drawerCtl) drawerCtl.release(open);
  }

  function drawerClick() {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    setDrawer(!drawerOpen);
  }

  $effect(() => {
    const i = ch;
    if (i === lastKick) return;
    const prev = lastKick;
    lastKick = i;
    if (!swings.length) return;
    if (swings[i]) swings[i].kick(82);
    if (prev >= 0 && swings[prev]) swings[prev].kick(-44);
  });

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
    room.attach({ host: hostEl, wall: wallEl, lamp: lampEl, decor: decorEl, frames: frameEls, litLayers, casts, glows });
    room.start();
    // الصوت بيتجهّز وقت التحميل، مش وقت أول لمسة (عشان التحويل يفضل ناعم)
    audio.init();
    if (screenEl) stage.attachScreen(screenEl);
    stage.setMode('off');
    room.attachDepth(tvBoxEl, 5);
    room.attachDepth(frontTableEl, 11);
    room.attachDepth(rugEl, 3);
    paintPalette(true);
    if (flipEl) flipCtl = room.attachFlip(flipEl);
    if (workFlipEl) workFlipCtl = room.attachFlip(workFlipEl);
    if (railEl) {
      measureLine();
      lineCtl = room.attachLine(railEl, lineTarget);
      swings = Array.prototype.slice.call(railEl.children).map((el, k) => room.attachSwing(el, () => slipState(k)));
    }
    if (cardEl && drawerEl) {
      drawerCtl = room.attachPull((v) => {
        cardEl.style.transform =
          'translate3d(0,' + ((1 - v) * 56).toFixed(1) + 'px,0) rotate(' + (-1.2 + v * 1.2).toFixed(2) + 'deg)';
        cardEl.style.opacity = Math.min(1, Math.max(0, (v - 0.15) * 2.4)).toFixed(2);
        drawerEl.style.transform = 'translate3d(0,' + (v * 6).toFixed(1) + 'px,0)';
      });
    }
    window.addEventListener('resize', measureLine);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureLine);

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

    let io2 = null;
    const workEl = document.getElementById('work');
    if (workEl) {
      io2 = new IntersectionObserver((es) => { for (const e of es) tvLive = e.isIntersecting; }, { rootMargin: '25% 0px 25% 0px' });
      io2.observe(workEl);
    }

    const onKey = (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); tune(ch + 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); tune(ch - 1); }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      io.disconnect();
      if (io2) io2.disconnect();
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

  <div class="chan-wash" aria-hidden="true">
    <i class="cw" bind:this={washA}></i>
    <i class="cw" bind:this={washB}></i>
  </div>
  <div class="chan-glow" aria-hidden="true">
    <i class="cg" bind:this={glowA}></i>
    <i class="cg" bind:this={glowB}></i>
  </div>

  <div class="decor" bind:this={decorEl} aria-hidden="true">
    <div class="paint-wear"></div>
    <div class="small-frame"><img src={avatarUrl} alt="" /></div>
  </div>
  <div class="rug" bind:this={rugEl} aria-hidden="true"></div>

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
      <div class="front-table" bind:this={frontTableEl} aria-hidden="true">
        <span class="papers"></span>
        <span class="glass-cup"></span>
      </div>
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
        <div class="frame flip-frame">
          <div class="flipper work-flipper" bind:this={workFlipEl}>
          <div class="face">
          <div class="sheet work">
            <span class="paper" use:litRef aria-hidden="true"></span>
            <span class="kicker">أعمالي</span>
            <h2>نماذج من الحملات والإعلانات</h2>

            <div class="line-strip" bind:this={stripEl}>
              <svg class="wire" viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true">
                <path class="wcast" d="M0 2 Q150 16 300 2" />
                <path class="wline" d="M0 2 Q150 16 300 2" />
              </svg>
              <div class="line-rail" bind:this={railEl}>
                {#each lineCards as c, k (k)}
                  <div class="slip" class:on={c.i === ch}>
                    <span class="peg" aria-hidden="true"></span>
                    {#if c.src}
                      <img src={c.src} alt={c.t} />
                    {:else}
                      <span class="slip-t" dir="rtl">{c.t}</span>
                      <span class="slip-g" dir="rtl">{CH[c.i].tag}</span>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>

            <div class="stage-tv" bind:this={tvBoxEl}>
              <div class="tv" onpointerdown={swipeStart} onpointerup={swipeEnd} onpointercancel={() => (swipe = null)}>
                <div class="cabinet">
                  <div class="bezel">
                    <div class="screen" class:tuning class:still={!tvLive}>
                      <div class="pic" class:live={tvOn} bind:this={picEl} aria-hidden="true">
                        <div class="pic-in">
                          {#if project.stills && project.stills.length}
                            <img src={project.stills[0]} alt="" />
                          {:else}
                            <span class="pic-ch">{ar(ch + 1)}</span>
                            <span class="pic-ln"></span>
                            <span class="pic-t">{project.tag}</span>
                          {/if}
                        </div>
                      </div>
                      <canvas class="noise" bind:this={screenEl} width="200" height="150" aria-hidden="true"></canvas>
                      <div class="crt-line" bind:this={crtEl} aria-hidden="true"></div>
                      <div class="crt-flick" bind:this={flickEl} aria-hidden="true"></div>
                      <div class="grain" aria-hidden="true"></div>
                      <div class="mirror" class:off={tvOn} aria-hidden="true"></div>
                      <div class="cardosd" class:hide={tuning || !osdShow || !tvOn}>
                        <span class="ch">{#if ch === 0}الأحدث · {:else}القناة {/if}{ar(ch + 1)}</span>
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
                      aria-valuemax={CH.length}
                      aria-valuenow={ch + 1}
                      style="--rot:{(ch - 1) * 34}deg"
                      onpointerdown={knobDown}
                      onpointermove={knobMove}
                      onclick={() => tune(Math.min(CH.length - 1, ch + 1))}
                      onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tune(Math.min(CH.length - 1, ch + 1)); } }}>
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
              {#each CH as p, i}
                <button type="button" role="tab" aria-selected={tvOn && i === ch} class:on={tvOn && i === ch} class:first={i === 0} onclick={() => openProject(i)}>
                  <span class="n">{ar(i + 1)}</span>
                  <span class="t">{p.t}{#if i === 0}<span class="fresh">الأحدث</span>{/if}</span>
                  <span class="g">{p.tag}</span>
                </button>
              {/each}
            </div>
          </div>
          </div>
          <div class="face back">
            <div class="sheet work-detail">
              <span class="paper" use:litRef aria-hidden="true"></span>
              <div class="dhead">
                <span class="dch">{ar(ch + 1)}</span>
                <span class="kicker">{#if ch === 0}الأحدث · {/if}القناة {ar(ch + 1)} من {ar(CH.length)}</span>
              </div>
              <span class="dwm" aria-hidden="true">{ar(ch + 1)}</span>
              <div class="dbody">
                <h2 class="dtitle">{project.t}</h2>
                <span class="dtag">{project.tag}</span>
                {#if project.summary}<p class="body dsum">{project.summary}</p>{/if}
                {#if project.client || project.role || project.year}
                  <dl class="dfields">
                    {#if project.client}<div><dt>العميل</dt><dd>{project.client}</dd></div>{/if}
                    {#if project.role}<div><dt>الشغل</dt><dd>{project.role}</dd></div>{/if}
                    {#if project.year}<div><dt>السنة</dt><dd>{project.year}</dd></div>{/if}
                  </dl>
                {/if}
                {#if project.stills && project.stills.length}
                  <div class="dstills">
                    {#each project.stills as st}<img src={st} alt={project.t} />{/each}
                  </div>
                {/if}
              </div>
              <div class="dfoot">
                <span>{NAME}</span>
                <span>{YEAR}</span>
              </div>
              <div class="dnav">
                <button type="button" onclick={() => stepProject(-1)} disabled={ch === 0}>السابق</button>
                <button type="button" class="dback" onclick={closeProject}>الفهرس</button>
                <button type="button" onclick={() => stepProject(1)} disabled={ch === CH.length - 1}>التالي</button>
              </div>
            </div>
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
            <div class="drawer-unit">
              <div class="drawer-card" bind:this={cardEl} aria-hidden={!drawerOpen}>
                <span class="dc-name">{NAME}</span>
                <span class="dc-role">{ROLE}</span>
                <span class="dc-meta">القاهرة · {CONTACT.email}</span>
              </div>
              <button
                class="drawer"
                bind:this={drawerEl}
                type="button"
                aria-expanded={drawerOpen}
                aria-label="افتح درج كارت التواصل"
                onpointerdown={drawerDown}
                onpointermove={drawerMove}
                onpointerup={drawerUp}
                onpointercancel={drawerUp}
                onclick={drawerClick}>
                <span class="handle" aria-hidden="true"></span>
                <span>اسحب</span>
              </button>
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
    --casttint: 34, 55%;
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

  /* ---------- نور القناة ---------- */
  .chan-wash { position: fixed; inset: 0; z-index: 0; pointer-events: none; }
  .chan-glow {
    position: fixed;
    top: -30vmin;
    left: 26%;
    width: 170vmin;
    height: 140vmin;
    margin-left: -85vmin;
    z-index: 0;
    pointer-events: none;
  }
  .cw,
  .cg { position: absolute; inset: 0; display: block; opacity: 0; will-change: opacity; }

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
    background: radial-gradient(
      112% 104% at 50% 44%,
      hsla(var(--casttint, 34, 55%), 20%, 0.95) 0%,
      hsla(var(--casttint, 34, 55%), 28%, 0.62) 52%,
      hsla(var(--casttint, 34, 55%), 30%, 0) 88%
    );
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
  #contact .frame-slot { margin-bottom: 28px; }
  #contact .sheet { padding-bottom: 8px; }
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
    margin: 8px 0 4px;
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
  .stage-tv { position: relative; padding-bottom: 7px; margin: 18px 0 3px; }
  .tv { position: relative; z-index: 2; margin: 0 auto -5px; width: min(86%, 236px); }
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
  .screen { isolation: isolate; }
  .screen::after {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 9;
    pointer-events: none;
    border-radius: inherit;
    box-shadow: inset 2px 0 0 rgba(255, 70, 90, 0.16), inset -2px 0 0 rgba(70, 190, 255, 0.15);
  }
  .pic {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 0.2s linear;
    background: radial-gradient(120% 100% at 50% 34%, #201e1b 0%, #0c0c0b 62%, #050505 100%);
  }
  .pic.live { opacity: 1; }
  .pic-in {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    animation: kenburns 24s ease-in-out infinite alternate;
    will-change: transform;
  }
  .pic-in img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: grayscale(1) contrast(1.05); }
  .pic-ch {
    font-size: clamp(56px, 19vw, 88px);
    font-weight: 800;
    line-height: 0.9;
    letter-spacing: -0.05em;
    color: rgba(248, 245, 238, 0.92);
    text-shadow: 1px 0 rgba(255, 46, 76, 0.38), -1px 0 rgba(46, 190, 255, 0.32), 0 6px 22px rgba(0, 0, 0, 0.72);
  }
  .pic-ln { width: 44%; height: 1px; margin: 7px 0 5px; background: linear-gradient(90deg, transparent, rgba(240, 236, 226, 0.55), transparent); }
  .pic-t { font-size: clamp(7px, 2.1vw, 8.5px); letter-spacing: 0.2em; color: rgba(240, 236, 226, 0.62); }
  @keyframes kenburns {
    0% { transform: scale(1) translate3d(0, 0, 0); }
    100% { transform: scale(1.09) translate3d(-2%, -2.4%, 0); }
  }
  .crt-line {
    position: absolute;
    inset: 0;
    opacity: 0;
    transform: scale(1, 0.04);
    transform-origin: 50% 50%;
    pointer-events: none;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0) 0%, rgba(252, 250, 244, 0.94) 44%, rgba(255, 255, 255, 0.42) 56%, rgba(255, 255, 255, 0) 100%);
  }
  .crt-flick { position: absolute; inset: 0; opacity: 0; pointer-events: none; background: #fff; mix-blend-mode: screen; }
  .screen.still .grain,
  .screen.still .pic-in { animation-play-state: paused; }
  .grain {
    position: absolute;
    inset: -20%;
    opacity: 0.12;
    pointer-events: none;
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3'/></filter><rect width='120' height='120' filter='url(%23n)' opacity='0.55'/></svg>");
    background-size: 120px 120px;
    animation: grain 0.8s steps(1) infinite;
    will-change: transform;
  }
  @keyframes grain {
    0% { transform: translate3d(0, 0, 0); }
    25% { transform: translate3d(-4%, 3%, 0); }
    50% { transform: translate3d(3%, -4%, 0); }
    75% { transform: translate3d(-3%, -2%, 0); }
    100% { transform: translate3d(2%, 4%, 0); }
  }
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
    top: 5px;
    right: 5px;
    display: flex;
    align-items: center;
    padding: 2px 6px;
    border-radius: 2px;
    text-align: right;
    color: #f2f0ea;
    text-shadow: 0 1px 2px #000;
    transition: opacity 0.4s ease;
    background: rgba(0, 0, 0, 0.5);
  }
  .cardosd.hide { opacity: 0; }
  .cardosd .ch { font-size: 7px; letter-spacing: 0.1em; line-height: 1.4; opacity: 0.9; }
  .cardosd .ti,
  .cardosd .tg { display: none; }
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

  .channels { display: grid; gap: 2px; margin-top: 7px; }
  .channels button {
    display: grid;
    grid-template-columns: 13px 1fr auto;
    align-items: center;
    gap: 7px;
    font: inherit;
    font-size: clamp(9.5px, 2.8vw, 11px);
    text-align: right;
    padding: 5px 7px;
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
  .quotes { display: grid; gap: 6px; }
  .quotes blockquote {
    margin: 0;
    padding: 8px 10px;
    border: 1px solid var(--pline);
    border-right: 2px solid var(--pmuted);
    border-radius: 2px;
  }
  .quotes p { margin: 0 0 4px; font-size: clamp(10.5px, 2.9vw, 12px); line-height: 1.65; color: var(--pink); opacity: 0.88; }
  .quotes cite { font-size: 9.5px; color: var(--pmuted); font-style: normal; }
  /* ---------- عمق الأوضة: سجادة، ورق، كوباية، كابل، فيشة، برواز صغير، حيطة ---------- */
  .decor { position: fixed; inset: 0; z-index: 0; pointer-events: none; will-change: transform; }
  .paint-wear {
    position: absolute; left: 0; right: 0; bottom: 22%; height: 84px; opacity: 0.6;
    background:
      radial-gradient(34% 62% at 9% 100%, rgba(0, 0, 0, 0.55), transparent 72%),
      radial-gradient(22% 40% at 27% 100%, rgba(0, 0, 0, 0.4), transparent 74%),
      radial-gradient(40% 70% at 47% 100%, rgba(0, 0, 0, 0.5), transparent 72%),
      radial-gradient(18% 34% at 63% 100%, rgba(0, 0, 0, 0.38), transparent 76%),
      radial-gradient(32% 56% at 79% 100%, rgba(0, 0, 0, 0.46), transparent 72%),
      radial-gradient(16% 30% at 93% 100%, rgba(0, 0, 0, 0.34), transparent 76%);
  }
  .room.lit .paint-wear {
    opacity: 0.15;
    background:
      radial-gradient(34% 62% at 9% 100%, rgba(96, 74, 44, 0.9), transparent 72%),
      radial-gradient(22% 40% at 27% 100%, rgba(96, 74, 44, 0.7), transparent 74%),
      radial-gradient(40% 70% at 47% 100%, rgba(96, 74, 44, 0.85), transparent 72%),
      radial-gradient(18% 34% at 63% 100%, rgba(96, 74, 44, 0.6), transparent 76%),
      radial-gradient(32% 56% at 79% 100%, rgba(96, 74, 44, 0.8), transparent 72%),
      radial-gradient(16% 30% at 93% 100%, rgba(96, 74, 44, 0.55), transparent 76%);
  }
  .small-frame {
    position: absolute; right: 20px; top: 46%; width: 84px; height: 57px; padding: 4px;
    background: #171614; border-radius: 1px; transform: rotate(3.4deg);
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(0, 0, 0, 0.7);
  }
  .small-frame img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 22%; transform: scale(1.35); filter: grayscale(1) brightness(0.62) contrast(1.08); }
  .room.lit .small-frame {
    background: linear-gradient(160deg, #a5855c, #7a5c3b 60%, #5b4429);
    box-shadow: 0 8px 16px rgba(70, 50, 30, 0.3), 0 0 0 1px rgba(0, 0, 0, 0.25);
  }
  .room.lit .small-frame img { filter: grayscale(1) sepia(0.2) brightness(0.94) contrast(1.02); }
  .rug {
    position: fixed; left: -8%; right: -8%; bottom: 0; height: 122px; z-index: 0; pointer-events: none;
    border-radius: 50% 50% 0 0 / 26px 26px 0 0;
    background:
      repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.2) 0 2px, transparent 2px 13px),
      linear-gradient(180deg, #2d2822, #1d1915 70%, #151210);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07);
  }
  .rug::after { content: ""; position: absolute; inset: 7px 16px 0; border-top: 1px solid rgba(255, 255, 255, 0.045); border-radius: 50% 50% 0 0 / 20px 20px 0 0; }
  .room.lit .rug {
    background:
      repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.1) 0 2px, transparent 2px 13px),
      linear-gradient(180deg, #8d5c48, #71463a 70%, #5a3630);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
  }
  .room.lit .rug::after { border-top-color: rgba(0, 0, 0, 0.14); }

  .papers {
    position: absolute; bottom: 100%; left: 13px; width: 44px; height: 8px; border-radius: 1px;
    background: #ddd6c6; transform: rotate(-1.6deg);
    box-shadow: 0 1px 0 rgba(0, 0, 0, 0.4), inset 0 1px 0 #efe8d8;
  }
  .room.lit .papers { background: #f4ecdb; box-shadow: 0 1px 0 rgba(0, 0, 0, 0.18), inset 0 1px 0 #fffdf7; }
  .glass-cup {
    position: absolute; bottom: 100%; left: 63px; width: 14px; height: 23px; border-radius: 2px 2px 5px 5px;
    background: linear-gradient(90deg, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0.05) 62%, rgba(255, 255, 255, 0.18));
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.45), inset 0 0 0 1px rgba(255, 255, 255, 0.24);
  }
  .room.lit .glass-cup { background: linear-gradient(90deg, rgba(255, 255, 255, 0.6), rgba(255, 255, 255, 0.14) 62%, rgba(255, 255, 255, 0.4)); box-shadow: 0 4px 8px rgba(80, 58, 32, 0.3), inset 0 0 0 1px rgba(255, 255, 255, 0.7); }

  /* ---------- حبل الغسيل: ستيلز المشاريع ---------- */
  .line-strip {
    position: relative; height: 58px; margin: 6px 0 0; overflow: hidden;
    -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 13%, #000 87%, transparent 100%);
    mask-image: linear-gradient(90deg, transparent 0, #000 13%, #000 87%, transparent 100%);
  }
  .wire { position: absolute; left: 0; top: 0; width: 100%; height: 17px; }
  .wire path { fill: none; stroke: rgba(226, 220, 208, 0.28); stroke-width: 1; vector-effect: non-scaling-stroke; }
  .room.lit .wire path { stroke: rgba(72, 54, 34, 0.38); }
  .line-rail { position: absolute; top: 11px; right: 0; display: flex; gap: 6px; padding: 0 92px; will-change: transform; }
  .slip {
    position: relative; flex: 0 0 60px; width: 60px; height: 46px; padding: 4px 4px 3px;
    border-radius: 1px; direction: rtl; display: flex; flex-direction: column; gap: 2px;
    align-items: center; justify-content: center; text-align: center;
    background: linear-gradient(180deg, #e8e1d1, #d8d0be); color: #241f19;
    box-shadow: 0 3px 7px rgba(0, 0, 0, 0.5);
    transform-origin: 50% -6px; opacity: 0.6;
    transition: opacity 0.18s, box-shadow 0.18s;
  }
  .slip:nth-child(even) { transform: rotate(1.4deg); }
  .slip.on { opacity: 1; }
  .slip .peg {
    position: absolute; top: -6px; left: 50%; margin-left: -3px; width: 6px; height: 11px; border-radius: 1px;
    background: linear-gradient(180deg, #d3c7a6, #8f8264);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
  }
  .slip img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 1px; }
  .slip-t { font-size: 7.3px; line-height: 1.32; font-weight: 700; }
  .slip-g { font-size: 6.4px; opacity: 0.62; }
  .room.lit .slip { background: linear-gradient(180deg, #fffdf6, #f2ebd9); box-shadow: 0 3px 7px rgba(70, 50, 30, 0.26), 0 0 0 1px rgba(70, 50, 30, 0.14); }
  .room.lit .slip.on { box-shadow: 0 6px 13px rgba(70, 50, 30, 0.3), 0 0 0 1px rgba(0, 0, 0, 0.14); }

  /* ---------- شاشة تفاصيل المشروع ---------- */
  .work-flipper { height: 514px; }
  /* الكارت مقاسه ثابت، فالعناوين بتتقفل على مقاس الموبايل عشان مايفضلش سكرول على الشاشات الكبيرة */
  .work h2 { font-size: clamp(15px, 4.4vw, 16px); }
  .work .channels button { font-size: 10px; }
  .work-detail { display: flex; flex-direction: column; padding: 22px 17px 74px; }
  .work-detail::after {
    content: ""; position: absolute; inset: 9px; border: 1px solid var(--pline);
    border-radius: 2px; pointer-events: none; z-index: 0;
  }
  .dtop { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .dhead {
    position: relative; z-index: 1; display: flex; align-items: flex-start; justify-content: space-between;
    gap: 10px; padding-bottom: 13px; border-bottom: 1px solid var(--pline);
  }
  .dch { font-size: 54px; font-weight: 800; line-height: 0.82; letter-spacing: -0.04em; color: var(--pink); }
  .dbody { position: relative; z-index: 1; margin-top: 26px; }
  .dwm {
    position: absolute; left: 0; right: 0; top: 96px; bottom: 74px; z-index: 0;
    display: grid; place-items: center; pointer-events: none;
    font-size: clamp(150px, 46vw, 196px); font-weight: 800; line-height: 1;
    letter-spacing: -0.05em; color: var(--pink); opacity: 0.075;
  }
  .room.lit .dwm { opacity: 0.1; }
  .dtitle { margin: 0; font-size: clamp(19px, 5.4vw, 23px); line-height: 1.42; font-weight: 800; }
  .dtag {
    display: inline-block; margin-top: 13px; padding: 3px 9px; font-size: 9.5px; letter-spacing: 0.06em;
    color: var(--pink); border: 1px solid var(--pline); border-radius: 999px; opacity: 0.85;
  }
  .dsum { margin-top: 9px; }
  .dfoot {
    position: relative; z-index: 1; margin-top: auto; display: flex; justify-content: space-between;
    padding-top: 10px; border-top: 1px solid var(--pline);
    font-size: 9px; letter-spacing: 0.08em; color: var(--pmuted);
  }
  .dfields { margin: 14px 0 0; display: grid; gap: 0; }
  .dfields div { display: grid; grid-template-columns: 44px 1fr; gap: 8px; padding: 7px 0; border-top: 1px solid var(--pline); }
  .dfields dt { font-size: 9.5px; color: var(--pmuted); }
  .dfields dd { margin: 0; font-size: clamp(10.5px, 3vw, 12px); color: var(--pink); line-height: 1.5; }
  .dstills { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 12px; }
  .dstills img { width: 100%; height: 62px; object-fit: cover; filter: grayscale(1); border-radius: 1px; }
  .dnav { position: absolute; left: 14px; right: 14px; bottom: 13px; display: flex; gap: 6px; }
  .dnav button {
    flex: 1 1 0; font: inherit; font-size: 10.5px; padding: 9px 4px; border-radius: 2px;
    border: 1px solid var(--pline); background: none; color: var(--pink); cursor: pointer;
  }
  .dnav button:disabled { opacity: 0.28; cursor: default; }
  .dnav .dback { font-weight: 800; background: var(--pink); color: #14110e; border-color: transparent; }
  .room.lit .dnav .dback { background: #1a1610; color: #f8f2e6; }

  .fresh {
    display: inline-block; margin-right: 6px; padding: 0 4px; font-size: 7.6px; letter-spacing: 0;
    border: 1px solid currentColor; border-radius: 8px; opacity: 0.66; vertical-align: 1px;
  }

  /* ---------- درج كارت التواصل ---------- */
  .drawer-unit { position: relative; height: 78px; margin-top: 8px; overflow: hidden; }
  .drawer-card {
    position: absolute; left: 6px; right: 6px; top: 0; height: 54px; padding: 5px 11px;
    display: flex; flex-direction: column; justify-content: center; gap: 2px;
    border-radius: 2px; color: #241f19; opacity: 0; will-change: transform, opacity;
    background-image: repeating-linear-gradient(180deg, transparent 0 13px, rgba(60, 46, 28, 0.055) 13px 14px),
      linear-gradient(180deg, #f8f2e3, #e9e1ce);
    box-shadow: 0 5px 13px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(0, 0, 0, 0.2);
  }
  .dc-name { font-size: 12px; font-weight: 800; }
  .dc-role { font-size: 9.5px; opacity: 0.74; }
  .dc-meta { font-size: 9px; opacity: 0.6; }
  .drawer {
    position: absolute; left: 0; right: 0; bottom: 0; height: 24px;
    display: flex; align-items: center; justify-content: center; gap: 8px;
    font: inherit; font-size: 9.5px; letter-spacing: 0.08em; color: rgba(242, 237, 227, 0.66);
    border: 0; border-radius: 2px 2px 0 0; cursor: grab; touch-action: none; will-change: transform;
    background-image:
      repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.16) 0 1px, transparent 1px 9px),
      linear-gradient(180deg, #4a463f, #2b2825 70%, #1c1a17);
    box-shadow: 0 -1px 0 rgba(255, 255, 255, 0.1) inset, 0 6px 14px rgba(0, 0, 0, 0.5);
  }
  .drawer .handle { width: 26px; height: 4px; border-radius: 2px; background: linear-gradient(180deg, #cba96a, #8a6f3c); box-shadow: 0 1px 1px rgba(0, 0, 0, 0.6); }
  .room.lit .drawer {
    color: rgba(38, 28, 16, 0.78);
    background-image:
      repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.1) 0 1px, transparent 1px 9px),
      linear-gradient(180deg, #a9885e, #806444 70%, #5d4629);
    box-shadow: 0 -1px 0 rgba(255, 255, 255, 0.3) inset, 0 6px 14px rgba(80, 60, 35, 0.3);
  }
  /* الحبل: ظل على الحيطة، مسمارين في الطرفين، ومشابك ليها وزن */
  .wire .wcast { fill: none; stroke: rgba(0, 0, 0, 0.42); stroke-width: 2.6; vector-effect: non-scaling-stroke; transform: translate(2px, 4px); }
  .wire .wline { fill: none; stroke: rgba(232, 226, 214, 0.42); stroke-width: 1.1; vector-effect: non-scaling-stroke; }
  .room.lit .wire .wcast { stroke: rgba(70, 50, 28, 0.26); }
  .room.lit .wire .wline { stroke: rgba(58, 44, 28, 0.55); }
  .line-strip::before,
  .line-strip::after {
    content: ""; position: absolute; top: -1px; width: 3px; height: 3px; border-radius: 50%;
    background: rgba(214, 206, 190, 0.5); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.6); z-index: 2;
  }
  .line-strip::before { right: 0; }
  .line-strip::after { left: 0; }
  .slip::before {
    content: ""; position: absolute; top: -3px; left: 50%; width: 12px; height: 5px; margin-left: -6px;
    background: radial-gradient(closest-side, rgba(0, 0, 0, 0.4), transparent); z-index: 1;
  }
  .slip .peg::before {
    content: ""; position: absolute; inset: 0; border-radius: 1px;
    background: linear-gradient(180deg, #e2d5b4, #a4956f 58%, #6f6350);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  }
  .slip .peg::after {
    content: ""; position: absolute; left: 0; right: 0; top: 5px; height: 1.5px;
    background: linear-gradient(90deg, transparent, rgba(88, 78, 58, 0.95), transparent);
  }
  .slip .peg { z-index: 3; background: none; box-shadow: none; }
  .slip.on { box-shadow: 0 7px 15px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.2); }
  .room.lit .slip.on { box-shadow: 0 7px 15px rgba(70, 50, 30, 0.34), 0 0 0 1px rgba(0, 0, 0, 0.16); }

  /* تفاصيل المشروع: كارت قناة مطبوع */
  .dch {
    display: grid; place-items: center; width: 34px; height: 34px; flex: 0 0 34px;
    font-size: 17px; font-weight: 800; color: var(--pink);
    border: 1px solid var(--pline); border-radius: 3px;
  }
  .room.lit .dch { border-color: rgba(90, 68, 40, 0.28); }
  .dtop { display: flex; align-items: center; gap: 9px; }

  /* القناة صفر: الأحدث */
  .channels button.first .n { color: #cba96a; opacity: 1; }
  .channels button.first.on .n { color: rgba(0, 0, 0, 0.6); }
  .room.lit .channels button.first.on .n { color: rgba(255, 255, 255, 0.66); }
</style>
