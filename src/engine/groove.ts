export type Instrument = 'kick' | 'snare' | 'hihat';
export type Voice = Instrument | 'tomHi' | 'tomLo' | 'crash';
export type Cell = 0 | 1 | 2;
export type Pattern = Record<Instrument, Cell[]>;

export const INSTRUMENTS: readonly Instrument[] = ['kick', 'snare', 'hihat'];
export const STEPS = 16;

export interface Settings {
  bpm: number;
  swing: number;
  intensity: number;
  ghost: number;
  fillEvery: 0 | 4 | 8;
}

export interface Hit {
  step: number;
  voice: Voice;
  open: boolean;
  ghost: boolean;
  offset: number;
  velocity: number;
}

export interface BarContext {
  bar: number;
  seed: number;
  fill: boolean;
  prevFill: boolean;
}

const enum Stage { Vary = 1, Fill, GhostFigure, GhostBar, OpenHat, Velocity, Timing, Drift }

const VOICE_ID: Record<Voice, number> = { kick: 0, snare: 1, hihat: 2, tomHi: 3, tomLo: 4, crash: 5 };
const GHOST_WEIGHT = [0, 0.1, 0.3, 0.6, 0, 0.3, 0.7, 0.8, 0.2, 0.7, 0.4, 0.8, 0, 0.3, 0.6, 0.7];
const BACKBEATS = [4, 12];
const MAX_OFFSET = 0.025;
const DRIFT = 0.008;
const DRIFT_PERIOD = 6;

function mix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function rng(seed: number, bar: number, stage = 0): () => number {
  let a = mix(mix(mix(seed + 0x9e3779b9) ^ (bar + 0x7f4a7c15)) ^ (stage * 0x632be5ab));
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const one = (seed: number, bar: number, stage: number, key: number) => rng(seed, bar, stage * 4096 + key)();
const tri = (seed: number, bar: number, stage: number, key: number) =>
  one(seed, bar, stage, key) + one(seed, bar, stage, key + 2048) - 1;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function drift(seed: number, absStep: number): number {
  const k = Math.floor(absStep / DRIFT_PERIOD);
  const f = absStep / DRIFT_PERIOD - k;
  const a = one(seed, k, Stage.Drift, 0) * 2 - 1;
  const b = one(seed, k + 1, Stage.Drift, 0) * 2 - 1;
  const w = (1 - Math.cos(f * Math.PI)) / 2;
  return (a + (b - a) * w) * DRIFT;
}

export function fillStart(seed: number, bar: number, intensity: number): 8 | 12 {
  return rng(seed, bar, Stage.Fill)() < 0.25 + 0.5 * intensity ? 8 : 12;
}

interface Note {
  step: number;
  voice: Voice;
  open: boolean;
  ghost: boolean;
  fill: boolean;
  base: number;
  sub: number;
}

const note = (step: number, voice: Voice, base: number, extra: Partial<Note> = {}): Note => ({
  step, voice, base, open: false, ghost: false, fill: false, sub: 0, ...extra,
});

export function vary(p: Pattern, s: Settings, bar: number, seed: number): Pattern {
  const phrase = s.fillEvery || 4;
  const pos = bar % phrase;
  const weight = pos === 0 ? 0.4 : pos === phrase - 1 ? 1.6 : 1;
  const r = rng(seed, bar, Stage.Vary);
  const out: Pattern = { kick: [...p.kick], snare: [...p.snare], hihat: [...p.hihat] };
  if (r() >= (0.15 + 0.2 * s.intensity) * weight) return out;
  const pick = (xs: number[]) => xs[Math.floor(r() * xs.length)];
  const count = r() < 0.6 ? 1 : 2;
  for (let n = 0; n < count; n++) {
    const kind = Math.floor(r() * 4);
    if (kind === 0) {
      const at = pick([...Array(STEPS).keys()].filter((i) => i % 2 === 1 && !out.kick[i]));
      if (at !== undefined) out.kick[at] = 1;
    } else if (kind === 1) {
      const from = pick([...Array(STEPS).keys()].filter((i) => i % 2 === 1 && out.kick[i]));
      if (from !== undefined) {
        const to = from + (r() < 0.5 ? -1 : 1);
        if (to > 0 && to < STEPS && !out.kick[to]) {
          out.kick[to] = out.kick[from] ?? 1;
          out.kick[from] = 0;
        }
      }
    } else if (kind === 2) {
      const at = pick([...Array(STEPS).keys()].filter((i) => i % 4 === 3 && out.hihat[i]));
      if (at !== undefined) out.hihat[at] = 0;
    } else if (out.hihat[14]) {
      out.hihat[14] = 2;
    }
  }
  return out;
}

function ghostSteps(p: Pattern, s: Settings, c: BarContext): number[] {
  if (s.ghost <= 0) return [];
  const free = (i: number) => !p.snare[i] && (GHOST_WEIGHT[i] ?? 0) > 0;
  const fr = rng(c.seed, Math.floor(c.bar / 4), Stage.GhostFigure);
  const figure = new Set<number>();
  for (let i = 0; i < STEPS; i++) {
    const prob = Math.min(0.9, s.ghost * (0.5 + s.intensity) * (GHOST_WEIGHT[i] ?? 0));
    if (fr() < prob && free(i)) figure.add(i);
  }
  if (!figure.size && fr() < s.ghost * 2) {
    const best = [...Array(STEPS).keys()].filter(free).sort((a, b) => (GHOST_WEIGHT[b] ?? 0) - (GHOST_WEIGHT[a] ?? 0))[0];
    if (best !== undefined) figure.add(best);
  }
  const br = rng(c.seed, c.bar, Stage.GhostBar);
  const change = br();
  if (change < 0.25 && figure.size > 1) {
    const xs = [...figure];
    figure.delete(xs[Math.floor(br() * xs.length)] ?? -1);
  } else if (change < 0.5) {
    const xs = [...Array(STEPS).keys()].filter((i) => free(i) && !figure.has(i));
    const at = xs[Math.floor(br() * xs.length)];
    if (at !== undefined) figure.add(at);
  }
  return [...figure];
}

const FILLS: Record<4 | 8, string[]> = {
  8: ['sssshhll', 'skskskSl', 'f.f.hhll', 'S..S.kSl'],
  4: ['sshl', 'skhl', 'ffhl', 'SkSl'],
};

function fillNotes(start: 8 | 12, r: () => number): Note[] {
  const len = (STEPS - start) as 4 | 8;
  const tpl = FILLS[len][Math.floor(r() * FILLS[len].length)] ?? '';
  const out: Note[] = [];
  [...tpl].forEach((ch, i) => {
    const step = start + i;
    const base = Math.min(1, 0.5 + (0.5 * i) / (len - 1) + (ch === 'S' ? 0.15 : 0));
    const voice: Voice | null =
      ch === 's' || ch === 'S' || ch === 'f' ? 'snare' : ch === 'k' ? 'kick' : ch === 'h' ? 'tomHi' : ch === 'l' ? 'tomLo' : null;
    if (!voice) return;
    out.push(note(step, voice, base, { fill: true }));
    if (ch === 'f') out.push(note(step, 'snare', base * 0.6, { fill: true, sub: 0.5 }));
  });
  return out;
}

function positionWeight(voice: Voice, step: number): number {
  if (voice === 'hihat') return step % 4 === 0 ? 1 : step % 2 === 0 ? 0.8 : 0.6;
  if (voice === 'snare') return BACKBEATS.includes(step) ? 1 : 0.85;
  if (voice === 'kick') return step === 0 ? 1 : 0.85;
  return 1;
}

function microTiming(n: Note): number {
  if (n.voice === 'kick' || n.voice === 'crash') return -0.005;
  if (n.voice === 'snare') return n.ghost ? 0.004 : BACKBEATS.includes(n.step) && !n.fill ? 0.012 : 0;
  if (n.voice === 'hihat') return n.step % 4 === 0 ? 0 : 0.003;
  return 0;
}

export const mapIntensity = (v: number, intensity: number) => clamp(0.5 + (v - 0.5) * (0.6 + 0.8 * intensity), 0, 1);

export function renderBar(p: Pattern, s: Settings, c: BarContext): Hit[] {
  const sd = 60 / s.bpm / 4;
  const pat = vary(p, s, c.bar, c.seed);
  let notes: Note[] = [];

  for (const inst of INSTRUMENTS) {
    pat[inst].forEach((cell, step) => {
      if (!cell) return;
      if (inst === 'hihat') notes.push(note(step, 'hihat', 0.85, { open: cell === 2 }));
      else notes.push(note(step, inst, cell === 2 ? 1 : 0.78));
    });
  }

  if (!notes.some((n) => n.open) && one(c.seed, c.bar, Stage.OpenHat, 0) < 0.3 * s.intensity) {
    const at = one(c.seed, c.bar, Stage.OpenHat, 1) < 0.75 ? 14 : 6;
    const hat = notes.find((n) => n.voice === 'hihat' && n.step === at);
    if (hat) hat.open = true;
  }

  const start = c.fill ? fillStart(c.seed, c.bar, s.intensity) : STEPS;
  for (const step of ghostSteps(pat, s, c)) {
    if (!c.fill || step < start - 1) notes.push(note(step, 'snare', 0, { ghost: true }));
  }

  if (c.fill) {
    const fr = rng(c.seed, c.bar, Stage.Fill);
    fr();
    notes = notes.filter((n) => n.step < start || (n.voice === 'hihat' && n.step % 4 === 0));
    for (const n of notes) if (n.step >= start) n.open = false;
    notes.push(...fillNotes(start as 8 | 12, fr));
  }
  if (c.prevFill) notes.push(note(0, 'crash', 0.95));

  const backbeat = mapIntensity(0.9, s.intensity);
  const hits = notes.map((n): Hit => {
    const key = n.step * 16 + VOICE_ID[n.voice] * 2 + (n.sub ? 1 : 0);
    let velocity: number;
    if (n.ghost) {
      velocity = backbeat + (-15 + 6 * one(c.seed, c.bar, Stage.Velocity, key)) / 30;
    } else {
      velocity = mapIntensity(n.base * (n.fill ? 1 : positionWeight(n.voice, n.step)) + 0.06 * tri(c.seed, c.bar, Stage.Velocity, key), s.intensity);
    }
    const push = n.step >= start ? -0.025 * (n.step - start + n.sub) * sd : 0;
    const human = microTiming(n) + drift(c.seed, c.bar * STEPS + n.step) + 0.003 * tri(c.seed, c.bar, Stage.Timing, key) + push;
    const swing = n.step % 2 === 1 ? (s.swing * sd) / 3 : 0;
    return {
      step: n.step,
      voice: n.voice,
      open: n.open,
      ghost: n.ghost,
      offset: clamp(human, -MAX_OFFSET, MAX_OFFSET) + swing + n.sub * sd,
      velocity: clamp(velocity, 0.05, 1),
    };
  });
  return hits.sort((a, b) => a.step - b.step || a.offset - b.offset);
}
