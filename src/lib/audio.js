/* audio.js — the room's sound, synthesised: no audio files.
   Mains hum + static hiss that follows the picture, a heterodyne whistle while
   tuning, a clunk when a channel locks, and a click on the remote. */

export function createAudio() {
  let ctx = null;
  let hissGain = null;
  let humGain = null;
  let noiseBuf = null;
  let ready = false;

  function init() {
    if (ready) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();

      // white noise source, reused for hiss
      const len = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      noiseBuf = buf;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 2300;
      band.Q.value = 0.6;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 620;

      hissGain = ctx.createGain();
      hissGain.gain.value = 0;

      src.connect(band).connect(hp).connect(hissGain).connect(ctx.destination);
      src.start();

      // mains hum: 50 Hz + harmonic, very quiet
      humGain = ctx.createGain();
      humGain.gain.value = 0.006;
      const hum = ctx.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 50;
      const hum2 = ctx.createOscillator();
      hum2.type = 'sine';
      hum2.frequency.value = 100;
      const hum2g = ctx.createGain();
      hum2g.gain.value = 0.35;
      hum.connect(humGain);
      hum2.connect(hum2g).connect(humGain);
      humGain.connect(ctx.destination);
      hum.start();
      hum2.start();

      ready = true;
    } catch (e) {
      ready = false;
    }
  }

  function hiss(level) {
    if (!ready || !hissGain) return;
    hissGain.gain.setTargetAtTime(Math.max(0, level), ctx.currentTime, 0.16);
  }

  /* دفعة تشويش قصيرة على تنقيل القناة — بتدخل مع صوت البكرة وتخفت لوحدها */
  function burst(level = 0.15, dur = 0.44) {
    if (!ready || !noiseBuf) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3600, t);
    bp.frequency.exponentialRampToValueAtTime(1400, t + dur);
    bp.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function tune() {
    if (!ready) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(1750, t + 0.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);
    o.connect(lp).connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.72);

    const t2 = t + 0.56;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(115, t2);
    o2.frequency.exponentialRampToValueAtTime(44, t2 + 0.16);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.08, t2);
    g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.26);
    o2.connect(g2).connect(ctx.destination);
    o2.start(t2);
    o2.stop(t2 + 0.3);
  }

  function click(freq = 900) {
    if (!ready) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.06);
  }

  function thunk() {
    if (!ready) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.15);
  }

  return { init, hiss, burst, tune, click, thunk, get ready() { return ready; } };
}
