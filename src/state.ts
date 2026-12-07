import { INSTRUMENTS, maxCell, STEPS, type Cell, type Instrument, type Pattern, type Settings } from './engine/groove';
import { PRESETS } from './engine/presets';

export interface AppState {
  v: 1;
  pattern: Pattern;
  bpm: number;
  swing: number;
  intensity: number;
  ghost: number;
  fillEvery: 0 | 4 | 8;
  seed: number;
}

export interface Prefs {
  freeze: boolean;
}

const STORE_KEY = 'funky-drummer:state';
const PREFS_KEY = 'funky-drummer:prefs';
const URL_BYTES = 21;
const FILL_EVERY = [0, 4, 8] as const;

const first = PRESETS[0]!;
export const DEFAULT_STATE: AppState = {
  v: 1,
  pattern: first.pattern,
  bpm: first.bpm,
  swing: first.swing,
  intensity: 60,
  ghost: 45,
  fillEvery: 8,
  seed: first.take,
};

const isInt = (x: unknown, lo: number, hi: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;

const isRow = (x: unknown, max: Cell): x is Cell[] =>
  Array.isArray(x) && x.length === STEPS && x.every((c) => isInt(c, 0, max));

export function validate(x: unknown): AppState | null {
  if (typeof x !== 'object' || x === null) return null;
  const o = x as Record<string, unknown>;
  const p = o.pattern as Record<string, unknown> | null | undefined;
  if (o.v !== 1 || typeof p !== 'object' || p === null || !INSTRUMENTS.every((i) => isRow(p[i], maxCell(i)))) return null;
  if (!isInt(o.bpm, 60, 140) || !isInt(o.swing, 0, 100) || !isInt(o.intensity, 0, 100) || !isInt(o.ghost, 0, 100)) return null;
  if (!FILL_EVERY.includes(o.fillEvery as 0) || !isInt(o.seed, 0, 0xffff)) return null;
  return {
    v: 1,
    pattern: { kick: [...(p.kick as Cell[])], snare: [...(p.snare as Cell[])], hihat: [...(p.hihat as Cell[])] },
    bpm: o.bpm,
    swing: o.swing,
    intensity: o.intensity,
    ghost: o.ghost,
    fillEvery: o.fillEvery as 0 | 4 | 8,
    seed: o.seed,
  };
}

export function migrate(x: unknown): AppState | null {
  if (typeof x !== 'object' || x === null) return null;
  switch ((x as { v?: unknown }).v) {
    case 1:
      return validate(x);
    default:
      return null;
  }
}

export const toSettings = (s: AppState): Settings => ({
  bpm: s.bpm,
  swing: s.swing / 100,
  intensity: s.intensity / 100,
  ghost: s.ghost / 100,
  fillEvery: s.fillEvery,
});

export function encodeUrl(s: AppState): string {
  const b = new Uint8Array(URL_BYTES);
  const d = new DataView(b.buffer);
  b[0] = 1;
  INSTRUMENTS.forEach((inst, r) =>
    s.pattern[inst].forEach((cell, step) => {
      const i = r * STEPS + step;
      b[1 + (i >> 2)]! |= cell << ((i & 3) * 2);
    }),
  );
  b[13] = s.bpm;
  b[14] = s.swing;
  b[15] = s.intensity;
  b[16] = s.ghost;
  b[17] = s.fillEvery;
  d.setUint16(18, s.seed);
  b[20] = b.subarray(0, 20).reduce((a, x) => a + x, 0) & 0xff;
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_');
}

export function decodeUrl(hash: string): AppState | null {
  const m = /^#?g=([A-Za-z0-9_-]{28})$/.exec(hash);
  if (!m) return null;
  const b = Uint8Array.from(atob(m[1]!.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  if (b.length !== URL_BYTES || b[0] !== 1) return null;
  if ((b.subarray(0, 20).reduce((a, x) => a + x, 0) & 0xff) !== b[20]) return null;
  const pattern = {} as Record<string, number[]>;
  INSTRUMENTS.forEach((inst, r) => {
    pattern[inst] = Array.from({ length: STEPS }, (_, step) => {
      const i = r * STEPS + step;
      return (b[1 + (i >> 2)]! >> ((i & 3) * 2)) & 3;
    });
  });
  return validate({
    v: 1,
    pattern,
    bpm: b[13],
    swing: b[14],
    intensity: b[15],
    ghost: b[16],
    fillEvery: b[17],
    seed: new DataView(b.buffer).getUint16(18),
  });
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full quota: the URL hash still holds the groove.
  }
}

export const loadStored = () => migrate(read(STORE_KEY));
export const saveStored = (s: AppState) => write(STORE_KEY, s);

export function loadPrefs(): Prefs {
  const p = read(PREFS_KEY) as Partial<Prefs> | null;
  return { freeze: p?.freeze === true };
}
export const savePrefs = (p: Prefs) => write(PREFS_KEY, p);

type Feel = Pick<AppState, 'bpm' | 'swing' | 'intensity' | 'ghost' | 'fillEvery' | 'seed'>;

export type Action =
  | { type: 'set'; patch: Partial<Feel> }
  | { type: 'cycle'; inst: Instrument; step: number }
  | { type: 'preset'; id: string }
  | { type: 'load'; state: AppState; persist: boolean };

export interface Store {
  state: AppState;
  persist: boolean;
}

export const initStore = (state: AppState): Store => ({ state, persist: true });

export function storeReducer({ state: s }: Store, a: Action): Store {
  switch (a.type) {
    case 'set':
      return { state: { ...s, ...a.patch }, persist: true };
    case 'cycle': {
      const row = [...s.pattern[a.inst]];
      row[a.step] = (((row[a.step] ?? 0) + 1) % (maxCell(a.inst) + 1)) as Cell;
      return { state: { ...s, pattern: { ...s.pattern, [a.inst]: row } }, persist: true };
    }
    case 'preset': {
      const p = PRESETS.find((x) => x.id === a.id);
      return { state: p ? { ...s, pattern: p.pattern, bpm: p.bpm, swing: p.swing, seed: p.take } : s, persist: true };
    }
    case 'load':
      return { state: a.state, persist: a.persist };
  }
}
