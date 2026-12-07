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

const LEGACY_KEY = 'funky-drummer:state';
const LIBRARY_KEY = 'funky-drummer:grooves';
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

export function loadPrefs(): Prefs {
  const p = read(PREFS_KEY) as Partial<Prefs> | null;
  return { freeze: p?.freeze === true };
}
export const savePrefs = (p: Prefs) => write(PREFS_KEY, p);

export interface Groove {
  id: string;
  name: string;
  state: AppState;
}

export interface Library {
  grooves: Groove[];
  active: string | null;
}

const NAME_MAX = 32;
const isGroove = (x: unknown): x is { id: string; name: string; state: unknown } => {
  const g = x as Record<string, unknown> | null;
  return typeof g === 'object' && g !== null && typeof g.id === 'string' && g.id.length > 0 && g.id.length <= 64
    && typeof g.name === 'string' && g.name.trim().length > 0;
};

export function parseLibrary(raw: unknown, legacy: unknown): Library {
  const lib = raw as { v?: unknown; grooves?: unknown; active?: unknown } | null;
  if (typeof lib === 'object' && lib !== null && lib.v === 1 && Array.isArray(lib.grooves)) {
    const seen = new Set<string>();
    const grooves: Groove[] = [];
    for (const g of lib.grooves) {
      const state = isGroove(g) ? migrate(g.state) : null;
      if (!isGroove(g) || !state || seen.has(g.id)) continue;
      seen.add(g.id);
      grooves.push({ id: g.id, name: g.name.trim().slice(0, NAME_MAX), state });
    }
    const active = grooves.some((g) => g.id === lib.active) ? (lib.active as string) : null;
    return { grooves, active };
  }
  const old = migrate(legacy);
  return old ? { grooves: [{ id: 'mine', name: 'My groove', state: old }], active: 'mine' } : { grooves: [], active: null };
}

export const loadLibrary = () => parseLibrary(read(LIBRARY_KEY), read(LEGACY_KEY));
export const saveLibrary = (l: Library) => write(LIBRARY_KEY, { v: 1, ...l });

type Feel = Pick<AppState, 'bpm' | 'swing' | 'intensity' | 'ghost' | 'fillEvery' | 'seed'>;

export type Action =
  | { type: 'init'; library: Library }
  | { type: 'set'; patch: Partial<Feel>; newId: string }
  | { type: 'cycle'; inst: Instrument; step: number; newId: string }
  | { type: 'preset'; id: string }
  | { type: 'select'; id: string }
  | { type: 'add'; newId: string }
  | { type: 'rename'; id: string; name: string }
  | { type: 'delete'; id: string }
  | { type: 'restore'; groove: Groove; index: number; active: boolean }
  | { type: 'link'; state: AppState; newId: string };

export interface Store extends Library {
  state: AppState;
  switches: number;
}

export const initStore = (state: AppState): Store => ({ state, grooves: [], active: null, switches: 0 });

const sameGroove = (a: AppState, b: AppState) => encodeUrl(a) === encodeUrl(b);

export function uniqueName(base: string, grooves: Groove[]): string {
  const names = new Set(grooves.map((g) => g.name));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

const presetName = (s: AppState) =>
  PRESETS.find((p) => p.bpm === s.bpm && p.swing === s.swing && JSON.stringify(p.pattern) === JSON.stringify(s.pattern))?.name;

function commit(st: Store, state: AppState, newId: string): Store {
  if (st.active) return { ...st, state, grooves: st.grooves.map((g) => (g.id === st.active ? { ...g, state } : g)) };
  const groove = { id: newId, name: uniqueName(presetName(st.state) ?? 'Groove', st.grooves), state };
  return { ...st, state, grooves: [...st.grooves, groove], active: newId };
}

const switchTo = (st: Store, state: AppState, active: string | null): Store => ({ ...st, state, active, switches: st.switches + 1 });

export function storeReducer(st: Store, a: Action): Store {
  const s = st.state;
  switch (a.type) {
    case 'init': {
      const g = a.library.grooves.find((x) => x.id === a.library.active);
      return switchTo({ ...st, grooves: a.library.grooves }, g?.state ?? s, g ? g.id : null);
    }
    case 'set':
      return commit(st, { ...s, ...a.patch }, a.newId);
    case 'cycle': {
      const row = [...s.pattern[a.inst]];
      row[a.step] = (((row[a.step] ?? 0) + 1) % (maxCell(a.inst) + 1)) as Cell;
      return commit(st, { ...s, pattern: { ...s.pattern, [a.inst]: row } }, a.newId);
    }
    case 'preset': {
      const p = PRESETS.find((x) => x.id === a.id);
      return p ? switchTo(st, { ...s, pattern: p.pattern, bpm: p.bpm, swing: p.swing, seed: p.take }, null) : st;
    }
    case 'select': {
      const g = st.grooves.find((x) => x.id === a.id);
      return g && g.id !== st.active ? switchTo(st, g.state, g.id) : st;
    }
    case 'add': {
      const base = st.grooves.find((g) => g.id === st.active)?.name ?? presetName(s) ?? 'Groove';
      return { ...st, grooves: [...st.grooves, { id: a.newId, name: uniqueName(base, st.grooves), state: s }], active: a.newId };
    }
    case 'rename': {
      const name = a.name.trim().slice(0, NAME_MAX);
      return name ? { ...st, grooves: st.grooves.map((g) => (g.id === a.id ? { ...g, name } : g)) } : st;
    }
    case 'delete':
      return { ...st, grooves: st.grooves.filter((g) => g.id !== a.id), active: st.active === a.id ? null : st.active };
    case 'restore': {
      if (st.grooves.some((g) => g.id === a.groove.id)) return st;
      const grooves = [...st.grooves];
      grooves.splice(Math.min(a.index, grooves.length), 0, a.groove);
      return a.active ? switchTo({ ...st, grooves }, a.groove.state, a.groove.id) : { ...st, grooves };
    }
    case 'link': {
      const same = st.grooves.find((g) => sameGroove(g.state, a.state));
      if (same) return same.id === st.active ? st : switchTo(st, same.state, same.id);
      const groove = { id: a.newId, name: uniqueName('Shared', st.grooves), state: a.state };
      return switchTo({ ...st, grooves: [...st.grooves, groove] }, a.state, a.newId);
    }
  }
}
