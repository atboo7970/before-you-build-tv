/* stage.js — the frame-by-frame engine behind the scene.
   One requestAnimationFrame loop owns the continuous motion: CRT static, the
   vertical roll while tuning, the tube warming up, the light the tube throws on
   the room, the dial spring, the remote press. Discrete app state (channel,
   power, volume) lives in Svelte; this module writes two canvases and a handful
   of CSS custom properties, and only when their value actually changed.

   Frame budget notes: noise and grain are pre-rendered tiles that get cycled and
   slid, so a frame is a couple of drawImage calls instead of a per-pixel loop.
   The per-pixel loop only runs when the tiles are built. */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const TILE_W = 320; // larger than the canvas, so one drawImage covers it
const TILE_H = 240;
const NOISE_TILES = 4;
const GRAIN_TILES = 3;

export function createStage() {
  const S = {
    mode: 'off', // off | warming | static | tuning | playing | nosignal | error
    energy: 0,
    targetEnergy: 0,
    power: 0,
    targetPower: 0,
    angle: 0,
    targetAngle: 0,
    glow: 0,
    press: 0,
    fps: 0,
    frames: 0,
    running: false
  };

  let host = document.documentElement;
  let screen = null;
  let sctx = null;
  let noiseTiles = [];
  let rollStrip = null;
  let last = 0;
  let tick = 0;
  let fFrames = 0;
  let fTime = 0;
  let tubeDirty = true;

  const vars = { glow: '', angle: '', press: '', tube: '' };

  /* ---------- pre-rendered assets ---------- */
  function makeNoiseTile() {
    const c = document.createElement('canvas');
    c.width = TILE_W;
    c.height = TILE_H;
    const cx = c.getContext('2d');
    const img = cx.createImageData(TILE_W, TILE_H);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      // contrast baked in: the CSS filter that used to do this cost a frame
      const r = Math.random();
      const v = (r * r * 300) | 0;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    return c;
  }

  function makeRollStrip() {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 64;
    const cx = c.getContext('2d');
    const g = cx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.26)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = g;
    cx.fillRect(0, 0, 1, 64);
    return c;
  }

  function attachHost(el) {
    if (el) host = el;
  }

  function attachScreen(canvas) {
    screen = canvas;
    sctx = canvas.getContext('2d', { alpha: false });
    if (!noiseTiles.length) for (let i = 0; i < NOISE_TILES; i++) noiseTiles.push(makeNoiseTile());
    if (!rollStrip) rollStrip = makeRollStrip();
    sctx.fillStyle = '#050505';
    sctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  /* ---------- state API ---------- */
  function setMode(mode) {
    if (S.mode === mode) return;
    S.mode = mode;
    S.targetEnergy =
      mode === 'static' || mode === 'nosignal'
        ? 1
        : mode === 'tuning'
          ? 1.15
          : mode === 'playing'
            ? 0.1
            : mode === 'warming'
              ? 0.5
              : 0;
    S.targetPower = mode === 'off' ? 0 : 1;
    tubeDirty = true;
  }

  function setKnobTarget(deg) {
    S.targetAngle = deg;
  }

  function pulsePress() {
    S.press = 1;
  }

  function setVar(name, val) {
    if (vars[name] === val) return;
    vars[name] = val;
    host.style.setProperty('--' + name, val);
  }

  /* ---------- drawing ---------- */
  function drawScreen() {
    if (!sctx) return;
    const w = screen.width;
    const h = screen.height;
    const p = S.power;

    if (p < 0.02 && S.targetPower === 0) {
      if (tubeDirty) {
        sctx.fillStyle = '#050505';
        sctx.fillRect(0, 0, w, h);
        tubeDirty = false;
      }
      return;
    }
    tubeDirty = true;

    sctx.globalAlpha = 1;
    sctx.fillStyle = '#050505';
    sctx.fillRect(0, 0, w, h);

    // warm-up: the line that opens into a raster
    if (p < 0.995) {
      const bandH = Math.max(1, h * Math.pow(p, 2.1));
      sctx.globalAlpha = 0.55 + 0.45 * p;
      sctx.fillStyle = '#f2f2f2';
      sctx.fillRect(0, (h - bandH) / 2, w, bandH);
      sctx.globalAlpha = 1;
      if (p < 0.3) return;
    }

    const e = S.energy;
    if (e < 0.03) return;

    // static: one tile, slid by a random offset every frame
    const tile = noiseTiles[tick % NOISE_TILES];
    const ox = (Math.random() * (TILE_W - w)) | 0;
    const oy = (Math.random() * (TILE_H - h)) | 0;
    sctx.globalAlpha = clamp(e, 0, 1) * (0.55 + 0.45 * p);
    sctx.drawImage(tile, -ox, -oy);

    // a couple of dark bars so it reads as a broadcast, not only snow
    sctx.globalAlpha = 0.12;
    sctx.fillStyle = '#000';
    sctx.fillRect(0, (Math.random() * h) | 0, w, h * 0.08);
    sctx.fillRect(0, (Math.random() * h) | 0, w, h * 0.04);

    if (S.mode === 'tuning') {
      sctx.globalAlpha = 0.45;
      for (let i = 0; i < 3; i++) {
        sctx.fillStyle = Math.random() > 0.5 ? '#fff' : '#000';
        sctx.fillRect(0, (Math.random() * h) | 0, w, 2 + Math.random() * 7);
      }
      const rollY = ((tick * 8) % (h + 64)) - 32;
      sctx.globalAlpha = 1;
      sctx.drawImage(rollStrip, 0, rollY - 32, w, 64);
    }
    sctx.globalAlpha = 1;
  }

  /* ---------- the loop ---------- */
  function loop(ts) {
    if (!S.running) return;
    requestAnimationFrame(loop);

    if (!last) last = ts;
    let dt = (ts - last) / 1000;
    last = ts;
    if (dt > 0.05) dt = 0.05;

    tick++;

    fFrames++;
    fTime += dt;
    if (fTime >= 0.5) {
      S.fps = fFrames / fTime;
      fFrames = 0;
      fTime = 0;
      window.__motion = { fps: Math.round(S.fps * 10) / 10, mode: S.mode, t: Math.round(ts) };
    }

    S.energy += (S.targetEnergy - S.energy) * clamp(dt * 9, 0, 1);
    S.power += (S.targetPower - S.power) * clamp(dt * (S.targetPower ? 5.5 : 12), 0, 1);
    S.angle += (S.targetAngle - S.angle) * clamp(dt * 14, 0, 1);
    S.press *= Math.max(0, 1 - dt * 5.5);

    const flick = 0.78 + Math.random() * 0.22;
    S.glow = clamp(S.energy, 0, 1.2) * flick * clamp(S.power, 0, 1);

    // the room light is a big soft surface: 15Hz reads as flicker and costs a
    // quarter of what a per-frame repaint does
    if (tick % 4 === 0) setVar('glow', S.glow.toFixed(2));
    setVar('angle', S.angle.toFixed(1) + 'deg');
    setVar('press', S.press.toFixed(2));
    setVar('tube', S.power.toFixed(2));

    drawScreen();
  }

  function start() {
    if (S.running) return;
    S.running = true;
    last = 0;
    requestAnimationFrame(loop);
  }

  function stop() {
    S.running = false;
  }

  return { S, attachHost, attachScreen, setMode, setKnobTarget, pulsePress, start, stop };
}
