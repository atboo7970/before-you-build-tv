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
    scroll: 0, glow: 0, running: false, lit: false, intro: 0, fps: 0
  };
  let host = null;
  let wall = null;
  let lampEl = null;
  let frames = [];
  let flips = [];
  let litLayers = [];
  let casts = [];
  let glows = [];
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
    frames = (opts.frames || []).map((el, i) => ({ el, tilt: i % 2 ? 0.7 : -0.9, mid: 0, k: 9, op: -1 }));
    litLayers = opts.litLayers || [];
    casts = opts.casts || [];
    glows = opts.glows || [];
    measure();
    window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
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

    const y = window.scrollY || 0;
    S.scroll += (y - S.scroll) * clamp(dt * 9, 0, 1);

    if (wall) wall.style.transform = 'translate3d(0,' + (-S.scroll * 0.05).toFixed(1) + 'px,0)';
    if (lampEl) lampEl.style.transform = 'translate3d(0,' + Math.max(-16, -S.scroll * 0.02).toFixed(1) + 'px,0)';

    const h = window.innerHeight || 800;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const k = clamp((f.mid - S.scroll - h / 2) / h, -1.2, 1.2);
      if (Math.abs(k - f.k) > 0.002) {
        f.k = k;
        f.el.style.transform = 'translate3d(0,' + (k * -16).toFixed(1) + 'px,0) rotate(' + f.tilt + 'deg)';
      }
      const op = (1 - Math.min(0.55, Math.abs(k) * 0.8)) * S.intro;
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
  }

  return { S, attach, setBulb, setLamp, attachFlip, start, stop };
}
