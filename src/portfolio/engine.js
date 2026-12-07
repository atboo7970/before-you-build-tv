/* engine.js — كل حركة الصفحة في حلقة رندر واحدة (rAF):
   اللمبة، البارالاكس، وعمق البراويز.
   مفيش أي قراءة layout جوه الحلقة: المواضع بتتحسب مرة واحدة (وهي مش بتتغير
   لأن المحتوى ثابت)، فالحلقة بتكتب بس. */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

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
  const S = { lamp: 0, targetLamp: 0, scroll: 0, glow: 0, running: false, lit: false, fps: 0 };
  let host = null;
  let wall = null;
  let lampEl = null;
  let frames = [];
  let last = 0;
  let frames_ = 0;
  let t0 = 0;
  let wroteLamp = -1;
  let wroteWall = null;
  let wroteLampPos = null;
  let settleUntil = 0;

  function attach(opts) {
    host = opts.host;
    wall = opts.wall;
    lampEl = opts.lamp;
    frames = (opts.frames || []).map((el, i) => ({ el, tilt: i % 2 ? 0.7 : -0.9, mid: 0, k: 9, op: -1 }));
    measure();
    window.addEventListener('resize', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  }

  // مرة واحدة بس: مركز كل برواز في الصفحة (offsetTop مش بيتأثر بالـ transform)
  function measure() {
    for (const f of frames) f.mid = docTop(f.el) + f.el.offsetHeight / 2;
  }

  function setLamp(on) {
    S.targetLamp = on ? 1 : 0;
    S.lit = on;
    // الرعشة بتقف بعد ما اللمبة تسخن، عشان مفيش شغل كل فريم في الوضع الثابت
    if (on) settleUntil = performance.now() + 2600;
  }

  function loop(ts) {
    if (!S.running) return;
    requestAnimationFrame(loop);
    if (!last) last = ts;
    const dt = clamp((ts - last) / 1000, 0, 0.05);
    last = ts;

    S.lamp += (S.targetLamp - S.lamp) * clamp(dt * 3.4, 0, 1);
    const y = window.scrollY || 0;
    S.scroll += (y - S.scroll) * clamp(dt * 9, 0, 1);

    // رعشة خفيفة زي لمبة قديمة، محسوبة مش عشوائية كل فريم، وبتسكن بعد ثانيتين
    const settling = ts < settleUntil;
    const flick = settling && S.lamp > 0.03 ? 0.93 + 0.07 * Math.sin(ts * 0.0131) * Math.sin(ts * 0.0047 + 1.3) : 1;
    const glow = clamp(S.lamp * (0.6 + 0.4 * flick), 0, 1);

    if (Math.abs(glow - wroteLamp) > 0.003 || (glow === 0 && wroteLamp !== 0)) {
      host.style.setProperty('--lamp', glow.toFixed(3));
      wroteLamp = glow;
      S.glow = glow;
    }

    const wy = (-S.scroll * 0.05).toFixed(1);
    if (wall && wy !== wroteWall) { wall.style.transform = 'translate3d(0,' + wy + 'px,0)'; wroteWall = wy; }
    const ly = (-S.scroll * 0.025).toFixed(1);
    if (lampEl && ly !== wroteLampPos) { lampEl.style.transform = 'translate3d(0,' + ly + 'px,0)'; wroteLampPos = ly; }

    const h = window.innerHeight || 800;
    // البراويز بتظهر مع نور اللمبة، مش قبله
    const lit = 0.08 + 0.92 * S.glow;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const k = clamp((f.mid - S.scroll - h / 2) / h, -1.2, 1.2);
      if (Math.abs(k - f.k) > 0.002) {
        f.k = k;
        f.el.style.transform = 'translate3d(0,' + (k * -16).toFixed(1) + 'px,0) rotate(' + f.tilt + 'deg)';
      }
      const op = (1 - Math.min(0.55, Math.abs(k) * 0.8)) * lit;
      if (Math.abs(op - f.op) > 0.01) {
        f.op = op;
        f.el.style.opacity = op.toFixed(2);
      }
    }

    // عدّاد قياس داخلي فقط (مش بيترسم في الصفحة)
    frames_++;
    if (!t0) t0 = ts;
    if (ts - t0 >= 1000) {
      S.fps = Math.round((frames_ * 10000) / (ts - t0)) / 10;
      window.__motion = { fps: S.fps, lamp: Math.round(S.glow * 1000) / 1000, scrollY: Math.round(S.scroll) };
      frames_ = 0;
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

  return { S, attach, setLamp, start, stop };
}
