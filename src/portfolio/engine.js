/* engine.js — كل حركة الصفحة في حلقة رندر واحدة (rAF).
   اللمبة، حالة النور (دارك/لايت)، البارالاكس، عمق البراويز، وقلب البرواز.
   مفيش أي قراءة layout جوه الحلقة، والكتابة بتتوقف لما القيمة تثبت. */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const DARK = {
  ink: [232, 228, 220],
  muted: [158, 152, 142],
  pink: [236, 231, 222],
  pmuted: [124, 115, 105],
  pline: [255, 255, 255, 0.1],
  bulb: [242, 242, 242]
};
const LIGHT = {
  ink: [40, 34, 27],
  muted: [104, 94, 82],
  pink: [34, 29, 23],
  pmuted: [104, 94, 82],
  pline: [0, 0, 0, 0.13],
  bulb: [255, 245, 219]
};

const rgba = (a, b, t) =>
  'rgba(' +
  Math.round(lerp(a[0], b[0], t)) + ',' +
  Math.round(lerp(a[1], b[1], t)) + ',' +
  Math.round(lerp(a[2], b[2], t)) + ',' +
  lerp(a[3] === undefined ? 1 : a[3], b[3] === undefined ? 1 : b[3], t).toFixed(3) + ')';

function docTop(el) {
  let y = 0;
  let n = el;
  while (n) {
    y += n.offsetTop || 0;
    n = n.offsetParent;
  }
  return y;
}

export function createRoom() {
  const S = {
    lamp: 0, bulbTarget: 0,
    light: 0, lightTarget: 0, delay: 0,
    scroll: 0, glow: 0, running: false, lit: false, intro: 0, fps: 0,
    dx: 0, dy: 0, tx: 0, ty: 0
  };
  let host = null;
  let wall = null;
  let lampEl = null;
  let frames = [];
  let flips = [];
  let litLayers = [];
  let casts = [];
  let glows = [];
  let decor = null;
  let lines = [];
  let pulls = [];
  let swings = [];
  let depths = [];
  let lastPointer = 0;
  let lastDx = '';
  let lastLo = '';
  let lastCo = '';
  let lastCt = '';
  let lastGo = '';
  let last = 0;
  let nf = 0;
  let t0 = 0;
  let wrote = {};

  function attach(opts) {
    host = opts.host;
    wall = opts.wall;
    lampEl = opts.lamp;
    decor = opts.decor || null;
    frames = (opts.frames || []).map((el, i) => ({ el, tilt: i % 2 ? 0.7 : -0.9, mid: 0, k: 9, op: -1, dx: 9, dy: 9 }));
    litLayers = opts.litLayers || [];
    casts = opts.casts || [];
    glows = opts.glows || [];
    measure();
    window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    window.addEventListener('deviceorientation', onTilt, { passive: true });
  }

  /* عمق: ماوس على الديسكتوب، ميل الموبايل، أو سحب بالإصبع أفقيًا (مش رأسي
     عشان مايتخانقش مع السكرول). القيم بتتخمّد وترجع للصفر لوحدها. */
  function onPointer(e) {
    if (e.pointerType === 'mouse') {
      const w = window.innerWidth || 360;
      const h = window.innerHeight || 800;
      S.tx = clamp((e.clientX / w) * 2 - 1, -1, 1);
      S.ty = clamp((e.clientY / h) * 2 - 1, -1, 1);
      lastPointer = performance.now();
    } else if (e.buttons || e.pressure > 0) {
      const w = window.innerWidth || 360;
      S.tx = clamp(((e.clientX / w) * 2 - 1) * 0.8, -1, 1);
      lastPointer = performance.now();
    }
  }

  function onLeave() {
    S.tx = 0;
    S.ty = 0;
    lastPointer = 0;
  }

  function onTilt(e) {
    if (e.gamma === null || e.beta === null) return;
    S.tx = clamp(e.gamma / 26, -1, 1);
    S.ty = clamp((e.beta - 52) / 26, -1, 1);
    lastPointer = 0;
  }

  /* طبقة بتتحرك بمقدار بسيط حسب العمق — بتحل محل أي transform تاني */
  function attachDepth(el, amp) {
    if (!el) return;
    depths.push({ el, amp, last: '' });
  }

  function measure() {
    for (const f of frames) f.mid = docTop(f.el) + f.el.offsetHeight / 2;
  }

  function setVar(name, value) {
    if (wrote[name] === value) return;
    wrote[name] = value;
    host.style.setProperty(name, value);
  }

  /* اللمبة بس (الرعشة قبل ما تثبت) */
  function setBulb(on) {
    S.bulbTarget = on ? 1 : 0;
  }

  /* اللمبة + حالة النور. النور بيتأخر شوية عن اللمبة عشان الضوء ينتشر. */
  function setLamp(on) {
    S.bulbTarget = on ? 1 : 0;
    S.lightTarget = on ? 1 : 0;
    S.delay = on ? 0.16 : 0.02;
    S.lit = on;
  }

  function attachFlip(el) {
    const f = { el, v: 0, target: 0, vel: 0 };
    flips.push(f);
    return {
      set(on) {
        f.target = on ? 1 : 0;
      }
    };
  }

  /* حبل الغسيل: ريل بيتزحلق لنص الشاشة على القناة المختارة */
  function attachLine(el, target) {
    const l = { el, target, x: null, last: null };
    lines.push(l);
    return l;
  }

  /* درج: سحب مباشر بإحساس مقاومة، وبعدها سبرينج بيعدّي شوية وبيرجع */
  function attachPull(apply) {
    const p = { apply, v: 0, target: 0, vel: 0 };
    pulls.push(p);
    return {
      set(on) {
        p.target = on ? 1 : 0;
      },
      drag(v) {
        p.v = v < 0 ? 0 : v > 1.06 ? 1.06 : v;
        p.target = p.v;
        p.vel = 0;
        p.apply(p.v);
      },
      release(on) {
        p.target = on ? 1 : 0;
        p.vel = on ? 0.9 : -0.9;
      },
      value() {
        return p.v;
      }
    };
  }

  /* الستيلز المعلقة على الحبل: بندول حوالين المشبك */
  function attachSwing(el, getState) {
    const s = { el, getState, a: 0, v: 0, b: null, sc: -1, op: -1, dirty: true };
    swings.push(s);
    return {
      kick(d) {
        s.v += d;
      }
    };
  }

  function loop(ts) {
    if (!S.running) return;
    requestAnimationFrame(loop);
    if (!last) last = ts;
    const dt = clamp((ts - last) / 1000, 0, 0.05);
    last = ts;

    // fade in أول ما الصفحة تفتح
    if (S.intro < 1) S.intro = clamp(S.intro + dt * 1.5, 0, 1);

    // اللمبة أسرع من النور
    S.lamp += (S.bulbTarget - S.lamp) * clamp(dt * 5.5, 0, 1);
    if (S.delay > 0) S.delay -= dt;
    else S.light += (S.lightTarget - S.light) * clamp(dt * 2.0, 0, 1);

    const L = S.light < 0.001 ? 0 : S.light > 0.999 ? 1 : S.light;

    // رعشة قديمة بس وقت التسخين
    const warming = S.lamp > 0.02 && S.lamp < 0.995;
    const flick = warming ? 0.88 + 0.12 * Math.sin(ts * 0.0143) * Math.sin(ts * 0.0049 + 1.1) : 1;
    S.glow = clamp(S.lamp * flick, 0, 1);

    // --light بيتحرك كل فريم (compositing بس). ألوان النص بتتقسّم على ١٢ درجة
    // عشان مفيش إعادة رسم لكل سطر في كل فريم أثناء التحويل.
    const Lc = Math.round(L * 6) / 6;
    // طبقات النور بتتكتب inline على عناصرها بس — مفيش إعادة حساب ستايل للشجرة كلها
    const lo = L.toFixed(3);
    if (lo !== lastLo) {
      lastLo = lo;
      for (let i = 0; i < litLayers.length; i++) litLayers[i].style.opacity = lo;
    }
    const co = (0.66 - L * 0.4).toFixed(3);
    if (co !== lastCo) {
      lastCo = co;
      for (let i = 0; i < casts.length; i++) casts[i].style.opacity = co;
    }
    const go = (S.glow * (1 - L)).toFixed(3);
    if (go !== lastGo) {
      lastGo = go;
      for (let i = 0; i < glows.length; i++) glows[i].style.opacity = go;
    }
    const ct = 'translate3d(' + (-12 + L * 30).toFixed(1) + 'px,' + (14 - L * 4).toFixed(1) + 'px,0)';
    if (ct !== lastCt) {
      lastCt = ct;
      for (let i = 0; i < casts.length; i++) casts[i].style.transform = ct;
    }
    setVar('--lamp', (Math.round(S.glow * 50) / 50).toFixed(2));
    setVar('--ink', rgba(DARK.ink, LIGHT.ink, Lc));
    setVar('--muted', rgba(DARK.muted, LIGHT.muted, Lc));
    setVar('--pink', rgba(DARK.pink, LIGHT.pink, Lc));
    setVar('--pmuted', rgba(DARK.pmuted, LIGHT.pmuted, Lc));
    setVar('--pline', rgba(DARK.pline, LIGHT.pline, Lc));
    setVar('--bulbwarm', rgba(DARK.bulb, LIGHT.bulb, Lc));

    // عمق: تخميد ناعم + رجوع للسكون لو مفيش حركة
    if (lastPointer && ts - lastPointer > 1500) {
      S.tx = 0;
      S.ty = 0;
    }
    S.dx += (S.tx - S.dx) * clamp(dt * 2.6, 0, 1);
    S.dy += (S.ty - S.dy) * clamp(dt * 2.6, 0, 1);
    if (Math.abs(S.tx - S.dx) < 0.002 && Math.abs(S.ty - S.dy) < 0.002) {
      S.dx = S.tx;
      S.dy = S.ty;
    }
    const dx = S.dx;
    const dy = S.dy;

    const y = window.scrollY || 0;
    S.scroll += (y - S.scroll) * clamp(dt * 9, 0, 1);

    if (wall) wall.style.transform = 'translate3d(' + (dx * 1.6).toFixed(1) + 'px,' + (-S.scroll * 0.05 + dy * 1.6).toFixed(1) + 'px,0)';
    if (decor) decor.style.transform = 'translate3d(' + (dx * 2.4).toFixed(1) + 'px,' + (-S.scroll * 0.035 + dy * 2.4).toFixed(1) + 'px,0)';
    if (lampEl) lampEl.style.transform = 'translate3d(' + (dx * 2.2).toFixed(1) + 'px,' + (Math.max(-16, -S.scroll * 0.02) + dy * 2.2).toFixed(1) + 'px,0)';

    const dsig = dx.toFixed(2) + ',' + dy.toFixed(2);
    if (dsig !== lastDx) {
      lastDx = dsig;
      for (let i = 0; i < depths.length; i++) {
        const d = depths[i];
        const v = 'translate3d(' + (dx * d.amp).toFixed(1) + 'px,' + (dy * d.amp).toFixed(1) + 'px,0)';
        if (v !== d.last) {
          d.last = v;
          d.el.style.transform = v;
        }
      }
    }

    const h = window.innerHeight || 800;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const k = clamp((f.mid - S.scroll - h / 2) / h, -1.2, 1.2);
      if (Math.abs(k - f.k) > 0.002 || f.dx !== dx || f.dy !== dy) {
        f.k = k;
        f.dx = dx;
        f.dy = dy;
        f.el.style.transform =
          'translate3d(' + (dx * 4.6).toFixed(1) + 'px,' + (k * -16 + dy * 4.6).toFixed(1) + 'px,0) rotate(' + f.tilt + 'deg)';
      }
      // البرواز في نص الشاشة لازم يبقى معتم ١٠٠٪ — أي شفافية بتورّي اللي وراه
      const fade = Math.abs(k) < 0.32 ? 0 : Math.min(0.55, (Math.abs(k) - 0.32) * 1.15);
      const op = (1 - fade) * S.intro;
      if (Math.abs(op - f.op) > 0.01) {
        f.op = op;
        f.el.style.opacity = op.toFixed(2);
      }
    }

    // قلب البرواز: سبرينج خفيف بيهز شوية كأنه معلق بمسمار
    for (let i = 0; i < flips.length; i++) {
      const f = flips[i];
      if (Math.abs(f.v - f.target) < 0.0005 && Math.abs(f.vel) < 0.0005) continue;
      const acc = (f.target - f.v) * 120 - f.vel * 15;
      f.vel += acc * dt;
      f.v += f.vel * dt;
      if (Math.abs(f.v - f.target) < 0.002 && Math.abs(f.vel) < 0.02) { f.v = f.target; f.vel = 0; }
      f.el.style.transform = 'rotateY(' + (f.v * 180).toFixed(2) + 'deg)';
    }

    let moved = false;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const tx = l.target();
      if (l.x === null) l.x = tx;
      l.x += (tx - l.x) * clamp(dt * 7.5, 0, 1);
      if (Math.abs(tx - l.x) < 0.3) l.x = tx;
      const v = l.x.toFixed(1);
      if (v !== l.last) {
        l.last = v;
        moved = true;
        l.el.style.transform = 'translate3d(' + v + 'px,0,0)';
      }
    }

    for (let i = 0; i < pulls.length; i++) {
      const p = pulls[i];
      if (Math.abs(p.v - p.target) < 0.0008 && Math.abs(p.vel) < 0.0008) continue;
      const acc = (p.target - p.v) * 120 - p.vel * 14;
      p.vel += acc * dt;
      p.v += p.vel * dt;
      if (Math.abs(p.v - p.target) < 0.004 && Math.abs(p.vel) < 0.04) {
        p.v = p.target;
        p.vel = 0;
      }
      p.apply(p.v);
    }

    for (let i = 0; i < swings.length; i++) {
      const s = swings[i];
      const st = s.getState();
      if (st.r !== s.b) {
        s.b = st.r;
        s.dirty = true;
      }
      if (moved || Math.abs(st.s - s.sc) > 0.002 || Math.abs(st.o - s.op) > 0.004) {
        s.sc = st.s;
        s.op = st.o;
        s.dirty = true;
      }
      const ty = st.s < 0.995 ? 3 : 0;
      if (Math.abs(s.a - s.b) < 0.03 && Math.abs(s.v) < 0.03) {
        if (s.dirty) {
          s.a = s.b;
          s.v = 0;
          s.el.style.transform = 'translateY(' + ty + 'px) scale(' + st.s.toFixed(3) + ') rotate(' + s.b + 'deg)';
          s.el.style.opacity = st.o.toFixed(3);
          s.dirty = false;
        }
        continue;
      }
      const acc = (s.b - s.a) * 130 - s.v * 7.5;
      s.v += acc * dt;
      s.a += s.v * dt;
      s.el.style.transform = 'translateY(' + ty + 'px) scale(' + st.s.toFixed(3) + ') rotate(' + s.a.toFixed(2) + 'deg)';
      s.el.style.opacity = st.o.toFixed(3);
      s.dirty = true;
    }

    nf++;
    if (!t0) t0 = ts;
    if (ts - t0 >= 1000) {
      S.fps = Math.round((nf * 10000) / (ts - t0)) / 10;
      window.__motion = { fps: S.fps, light: Math.round(L * 1000) / 1000, lamp: Math.round(S.glow * 1000) / 1000, scrollY: Math.round(S.scroll) };
      nf = 0;
      t0 = ts;
    }
  }

  function start() {
    if (S.running) return;
    S.running = true;
    last = 0;
    requestAnimationFrame(loop);
  }

  function stop() {
    S.running = false;
    window.removeEventListener('resize', measure);
    window.removeEventListener('pointermove', onPointer);
    window.removeEventListener('pointerleave', onLeave);
    window.removeEventListener('deviceorientation', onTilt);
  }

  return { S, attach, setBulb, setLamp, attachFlip, attachLine, attachPull, attachSwing, attachDepth, start, stop };
}
