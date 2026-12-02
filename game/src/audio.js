// Audio — everything is synthesised with WebAudio, so the game ships no
// sound files: an engine hum that follows speed, a skid hiss, countdown
// beeps and a small finish fanfare. Audio starts only after a user gesture.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
    } catch {
      return false;
    }
    // Engine: two detuned saws through a low-pass filter.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 700;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();
    // Skid: looped noise through a band-pass.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    skidSource = ctx.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 950;
    skidFilter.Q.value = 0.8;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSource.start();
    return true;
  }

  function beep(freq, dur, when = 0, type = 'sine', vol = 0.22) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    // Called every frame while racing: speed 0..1, throttle 0..1, slip 0..1.
    engine(speedRatio, throttle, slip) {
      if (!ctx || muted || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const freq = 55 + speedRatio * 240 + throttle * 25;
      engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.05);
      engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1600, t, 0.08);
      engineGain.gain.setTargetAtTime(0.05 + throttle * 0.05 + speedRatio * 0.03, t, 0.08);
      skidGain.gain.setTargetAtTime(Math.min(0.16, slip * 0.16), t, 0.06);
    },
    idle() {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0, t, 0.1);
      skidGain.gain.setTargetAtTime(0, t, 0.1);
    },
    countBeep(final) {
      ensure();
      beep(final ? 880 : 440, final ? 0.5 : 0.16, 0, 'sine', 0.25);
    },
    bump(strength) {
      if (!ctx || muted) return;
      beep(90 + strength * 40, 0.12, 0, 'triangle', Math.min(0.3, 0.1 + strength * 0.15));
    },
    finish() {
      ensure();
      if (muted) return;
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.35, i * 0.13, 'triangle', 0.22));
    },
  };
}
