import type { Hit } from '../engine/groove';

export interface Kit {
  input: AudioNode;
  play(dest: AudioNode, hit: Hit, time: number): void;
  setIntensity(intensity: number): void;
  resetChoke(): void;
}

const LEVEL = { kick: 1, snare: 0.7, hihat: 0.32, tomHi: 0.6, tomLo: 0.7, crash: 0.28 };

const NOISE_SECONDS = 2;
const SNARE_MODES = [1, 1.594, 2.136, 2.296];

const dbGain = (v: number) => Math.pow(10, 1.5 * (v - 1));

export const noiseOffset = (rand: number, dur: number, bufferDur = NOISE_SECONDS) => rand * Math.max(0, bufferDur - dur);

function tanhCurve(drive: number) {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(drive * x) / Math.tanh(drive);
  }
  return curve;
}

function roomImpulse(ctx: BaseAudioContext) {
  const len = Math.floor(ctx.sampleRate * 0.4);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp += 0.35 * (Math.random() * 2 - 1 - lp);
      d[i] = lp * Math.pow(1 - i / len, 3);
    }
  }
  return ir;
}

export function createKit(ctx: BaseAudioContext): Kit {
  const noise = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const kickCurve = tanhCurve(2.2);

  const bus = ctx.createGain();
  const tape = ctx.createWaveShaper();
  tape.curve = tanhCurve(1.4);
  tape.oversample = '2x';
  const comp = ctx.createDynamicsCompressor();
  comp.ratio.value = 3;
  comp.threshold.value = -14;
  comp.attack.value = 0.02;
  comp.release.value = 0.15;
  const send = ctx.createGain();
  send.gain.value = 0.12;
  const room = ctx.createConvolver();
  room.buffer = roomImpulse(ctx);
  bus.connect(tape).connect(comp).connect(ctx.destination);
  bus.connect(send).connect(room).connect(comp);

  let openHat: { gain: GainNode; start: number } | null = null;

  const noiseSrc = (t: number, dur: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.start(t, noiseOffset(Math.random(), dur), Math.min(dur, NOISE_SECONDS));
    return src;
  };

  const env = (t: number, peak: number, decay: number, attack = 0.001) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + attack, decay / 4);
    return g;
  };

  const filter = (type: BiquadFilterType, freq: number, q = 0.7, gain = 0) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.gain.value = gain;
    return f;
  };

  const choke = (t: number) => {
    if (!openHat || t <= openHat.start) return;
    const g = openHat.gain.gain;
    if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(t);
    else {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
    }
    g.setTargetAtTime(0, t, 0.008);
    openHat = null;
  };

  function kick(out: AudioNode, t: number, v: number) {
    const amp = dbGain(v);
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(95 + 35 * v, t);
    osc.frequency.exponentialRampToValueAtTime(62, t + 0.04);
    const shaper = ctx.createWaveShaper();
    shaper.curve = kickCurve;
    const lp = filter('lowpass', 3500);
    shaper.connect(lp).connect(out);
    osc.connect(env(t, amp, 0.12 + 0.08 * v, 0.002)).connect(shaper);
    osc.start(t);
    osc.stop(t + 0.4);
    const beater = ctx.createOscillator();
    beater.type = 'triangle';
    beater.frequency.setValueAtTime(180, t);
    beater.frequency.exponentialRampToValueAtTime(110, t + 0.03);
    beater.connect(env(t, amp * (0.35 + 0.3 * v), 0.06, 0.001)).connect(shaper);
    beater.start(t);
    beater.stop(t + 0.2);
    noiseSrc(t, 0.005).connect(filter('highpass', 1500)).connect(env(t, amp * v * v * 0.5, 0.004)).connect(out);
  }

  function snare(out: AudioNode, t: number, v: number, ghost: boolean) {
    const amp = dbGain(v);
    const strike = Math.random();
    const decay = 0.8 + 0.4 * v;
    SNARE_MODES.forEach((ratio, i) => {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(185 * ratio * 1.04, t);
      osc.frequency.exponentialRampToValueAtTime(185 * ratio, t + 0.025);
      const level = i === 0 ? 1 - 0.45 * strike : (0.25 + 0.55 * strike) / i;
      osc.connect(env(t, amp * 0.4 * level * (ghost ? 1.3 : 1 - 0.25 * strike), (0.09 - 0.012 * i) * decay)).connect(out);
      osc.start(t);
      osc.stop(t + 0.35);
    });
    const dark = ghost || v < 0.35;
    const wires = amp * (dark ? 0.3 : Math.pow(v, 1.5) * (0.6 + 0.4 * strike));
    noiseSrc(t, 0.5)
      .connect(filter('highpass', 1800))
      .connect(filter('bandpass', dark ? 3500 : 4500 + 2500 * v, 0.8))
      .connect(env(t + 0.004, wires, dark ? 0.08 : 0.18 + 0.2 * v, 0.003))
      .connect(out);
    noiseSrc(t, 0.03)
      .connect(filter('highpass', 1200))
      .connect(filter('lowpass', dark ? 3000 : 6000 + 8000 * v))
      .connect(env(t, amp * 0.5 * (0.5 + 0.5 * strike), 0.02))
      .connect(out);
  }

  function hihat(out: AudioNode, t: number, v: number, open: boolean) {
    choke(t);
    const amp = dbGain(v);
    const g = env(t, amp, open ? 0.35 : 0.025 + 0.035 * v, open ? 0.006 : 0.0008);
    const shelf = filter('highshelf', 9000, 0.7, -6 + 8 * v);
    const src = noiseSrc(t, open ? 1 : 0.2);
    for (const [f, q] of [[7100, 4], [10200, 5], [13400, 3]] as const) src.connect(filter('bandpass', f, q)).connect(shelf);
    shelf.connect(filter('highpass', 6000)).connect(g).connect(out);
    noiseSrc(t, 0.003).connect(filter('bandpass', 4000, 1.2)).connect(env(t, amp * 0.5, 0.003)).connect(out);
    if (open) openHat = { gain: g, start: t };
  }

  function tom(out: AudioNode, t: number, v: number, freq: number) {
    const amp = dbGain(v);
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(freq * 1.4, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.08);
    osc.connect(env(t, amp, 0.28)).connect(out);
    osc.start(t);
    osc.stop(t + 0.8);
    noiseSrc(t, 0.05).connect(filter('lowpass', 1800)).connect(env(t, amp * 0.25, 0.04)).connect(out);
  }

  function crash(out: AudioNode, t: number, v: number) {
    noiseSrc(t, 1.8)
      .connect(filter('highpass', 4500))
      .connect(filter('peaking', 8000, 1, 5))
      .connect(env(t, dbGain(v), 1.6, 0.003))
      .connect(out);
  }

  const voiceGain = new Map<AudioNode, Record<keyof typeof LEVEL, GainNode>>();
  const voiceOut = (dest: AudioNode, voice: keyof typeof LEVEL) => {
    let gains = voiceGain.get(dest);
    if (!gains) {
      gains = Object.fromEntries(
        Object.entries(LEVEL).map(([k, level]) => {
          const g = ctx.createGain();
          g.gain.value = level;
          g.connect(dest);
          return [k, g];
        }),
      ) as Record<keyof typeof LEVEL, GainNode>;
      voiceGain.clear();
      voiceGain.set(dest, gains);
    }
    return gains[voice];
  };

  return {
    input: bus,
    play(dest, hit, time) {
      const out = voiceOut(dest, hit.voice);
      const v = hit.velocity;
      if (hit.voice === 'kick') kick(out, time, v);
      else if (hit.voice === 'snare') snare(out, time, v, hit.ghost);
      else if (hit.voice === 'hihat') hihat(out, time, v, hit.open);
      else if (hit.voice === 'tomHi') tom(out, time, v, 165);
      else if (hit.voice === 'tomLo') tom(out, time, v, 105);
      else crash(out, time, v);
    },
    setIntensity(intensity) {
      bus.gain.setTargetAtTime(0.55 + 0.45 * intensity, ctx.currentTime, 0.05);
    },
    resetChoke() {
      openHat = null;
    },
  };
}
