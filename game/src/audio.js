// Emberline Air Mail — synthesized sound, no audio files.
// A puttering prop engine whose note follows the throttle, a chime for each
// mail ring, a thud and tyre chirp on touchdown, and a stall warner.

export function createAudio() {
  let ctx = null;
  let engineOsc = null, engineGain = null, noiseGain = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass'; lowpass.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(lowpass); lowpass.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start();
    // Prop wash: filtered noise under the engine note.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.6;
    noiseGain = ctx.createGain(); noiseGain.gain.value = 0;
    noise.connect(band); band.connect(noiseGain); noiseGain.connect(ctx.destination);
    noise.start();
    return true;
  }

  function blip(freq, dur, type = 'sine', vol = 0.16, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    setMuted(m) { muted = m; if (engineGain) engineGain.gain.value = 0; if (noiseGain) noiseGain.gain.value = 0; },
    get muted() { return muted; },
    engine(throttle, speed, running) {
      if (!ctx || muted) return;
      const rpm = running ? 42 + throttle * 68 + speed * 0.12 : 0;
      engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.075 : 0, ctx.currentTime, 0.1);
      noiseGain.gain.setTargetAtTime(running ? 0.012 + speed * 0.0006 : 0, ctx.currentTime, 0.15);
    },
    ring(low) { blip(880, 0.18, 'sine', 0.18); blip(low ? 1320 : 1174, 0.26, 'sine', 0.14, 0.07); },
    touchdown(grade) {
      blip(grade === 'greased' ? 240 : 150, 0.22, 'triangle', 0.22);
      blip(1900, 0.07, 'square', 0.05, 0.02);
    },
    crash() { blip(70, 0.5, 'sawtooth', 0.25); blip(48, 0.7, 'triangle', 0.22, 0.05); },
    stallWarn() { blip(1240, 0.12, 'square', 0.07); },
    gear() { blip(520, 0.09, 'triangle', 0.1); blip(390, 0.12, 'triangle', 0.1, 0.09); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.3, 'triangle', 0.14, i * 0.11)); },
  };
}
