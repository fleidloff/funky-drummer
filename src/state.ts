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

const LEGACY_KEY = 'funky-drummer:state';
const LIBRARY_KEY = 'funky-drummer:grooves';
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

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}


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

export const LIBRARY_VERSION = 1;

export interface LoadedLibrary extends Library {
  newer: boolean;
}

export function parseLibrary(raw: unknown, legacy: unknown): LoadedLibrary {
  const lib = raw as { v?: unknown; grooves?: unknown; active?: unknown } | null;
  if (typeof lib === 'object' && lib !== null && typeof lib.v === 'number' && lib.v > LIBRARY_VERSION) {
    return { grooves: [], active: null, newer: true };
  }
  if (typeof lib === 'object' && lib !== null && lib.v === LIBRARY_VERSION && Array.isArray(lib.grooves)) {
    const seen = new Set<string>();
    const grooves: Groove[] = [];
    for (const g of lib.grooves) {
      const state = isGroove(g) ? migrate(g.state) : null;
      if (!isGroove(g) || !state || seen.has(g.id)) continue;
      seen.add(g.id);
      grooves.push({ id: g.id, name: g.name.trim().slice(0, NAME_MAX), state });
    }
    const active = grooves.some((g) => g.id === lib.active) ? (lib.active as string) : null;
    return { grooves, active, newer: false };
  }
  const old = migrate(legacy);
  return old
    ? { grooves: [{ id: 'mine', name: 'My groove', state: old }], active: 'mine', newer: false }
    : { grooves: [], active: null, newer: false };
}

export const LIBRARY_STORAGE_KEY = LIBRARY_KEY;
export const loadLibrary = () => parseLibrary(read(LIBRARY_KEY), read(LEGACY_KEY));
export const saveLibrary = (l: Library) => write(LIBRARY_KEY, { v: LIBRARY_VERSION, grooves: l.grooves, active: l.active });

type Patch = Pick<AppState, 'pattern' | 'bpm' | 'swing' | 'intensity' | 'ghost' | 'fillEvery' | 'seed'>;

export type Action =
  | { type: 'init'; library: Library }
  | { type: 'set'; patch: Partial<Patch>; newId: string }
  | { type: 'cycle'; inst: Instrument; step: number; newId: string }
  | { type: 'cell'; inst: Instrument; step: number; value: Cell; newId: string }
  | { type: 'preset'; id: string }
  | { type: 'select'; id: string }
  | { type: 'add'; newId: string }
  | { type: 'rename'; id: string; name: string }
  | { type: 'delete'; id: string }
  | { type: 'restore'; groove: Groove; index: number; active: boolean }
  | { type: 'link'; state: AppState; newId: string }
  | { type: 'merge'; remote: Library }
  | { type: 'saved' };

export interface Store extends Library {
  state: AppState;
  switches: number;
  dirty: string[];
}

const ACTIVE = '#active';

export const initStore = (state: AppState): Store => ({ state, grooves: [], active: null, switches: 0, dirty: [] });

const sameGroove = (a: AppState, b: AppState) => encodeUrl(a) === encodeUrl(b);

export function uniqueName(base: string, grooves: Groove[]): string {
  const names = new Set(grooves.map((g) => g.name));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

const matchPreset = (s: AppState) =>
  PRESETS.find((p) => p.bpm === s.bpm && p.swing === s.swing && JSON.stringify(p.pattern) === JSON.stringify(s.pattern));
const presetName = (s: AppState) => matchPreset(s)?.name;

export const presetId = (st: Store) => (st.active ? null : matchPreset(st.state)?.id ?? null);
export const activeSlotId = (st: Store) => st.active ?? presetId(st);

export const emptyPattern = (): Pattern => ({ kick: Array(STEPS).fill(0), snare: Array(STEPS).fill(0), hihat: Array(STEPS).fill(0) });
export const isEmpty = (p: Pattern) => INSTRUMENTS.every((i) => p[i].every((c) => c === 0));

export const forkName = (st: Store) => (st.active ? null : uniqueName(presetName(st.state) ?? 'Groove', st.grooves));

const touch = (st: Store, ...ids: string[]) => [...new Set([...st.dirty, ...ids])];

function commit(st: Store, state: AppState, newId: string): Store {
  if (st.active) {
    return { ...st, state, grooves: st.grooves.map((g) => (g.id === st.active ? { ...g, state } : g)), dirty: touch(st, st.active) };
  }
  const groove = { id: newId, name: forkName(st)!, state };
  return { ...st, state, grooves: [...st.grooves, groove], active: newId, dirty: touch(st, newId, ACTIVE) };
}

const switchTo = (st: Store, state: AppState, active: string | null, ...ids: string[]): Store => ({
  ...st, state, active, switches: st.switches + 1, dirty: touch(st, ACTIVE, ...ids),
});

export function mergeGrooves(local: Groove[], dirty: string[], remote: Groove[]): Groove[] {
  const mine = new Map(local.map((g) => [g.id, g]));
  const changed = new Set(dirty);
  const merged = remote.flatMap((g) => (changed.has(g.id) ? (mine.has(g.id) ? [mine.get(g.id)!] : []) : [g]));
  const known = new Set(merged.map((g) => g.id));
  return [...merged, ...local.filter((g) => changed.has(g.id) && !known.has(g.id) && !remote.some((r) => r.id === g.id))];
}

export function storeReducer(st: Store, a: Action): Store {
  const s = st.state;
  switch (a.type) {
    case 'init': {
      const g = a.library.grooves.find((x) => x.id === a.library.active);
      return { ...switchTo({ ...st, grooves: a.library.grooves }, g?.state ?? s, g ? g.id : null), dirty: [] };
    }
    case 'set':
      return commit(st, { ...s, ...a.patch }, a.newId);
    case 'cycle': {
      const row = [...s.pattern[a.inst]];
      row[a.step] = (((row[a.step] ?? 0) + 1) % (maxCell(a.inst) + 1)) as Cell;
      return commit(st, { ...s, pattern: { ...s.pattern, [a.inst]: row } }, a.newId);
    }
    case 'cell': {
      const row = [...s.pattern[a.inst]];
      if (!Number.isInteger(a.step) || a.step < 0 || a.step >= STEPS || a.value > maxCell(a.inst) || row[a.step] === a.value) return st;
      row[a.step] = a.value;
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
      const groove = { id: a.newId, name: uniqueName(base, st.grooves), state: s };
      return { ...st, grooves: [...st.grooves, groove], active: a.newId, dirty: touch(st, a.newId, ACTIVE) };
    }
    case 'rename': {
      const name = a.name.trim().slice(0, NAME_MAX);
      return name ? { ...st, grooves: st.grooves.map((g) => (g.id === a.id ? { ...g, name } : g)), dirty: touch(st, a.id) } : st;
    }
    case 'delete':
      return {
        ...st,
        grooves: st.grooves.filter((g) => g.id !== a.id),
        active: st.active === a.id ? null : st.active,
        dirty: touch(st, a.id, ACTIVE),
      };
    case 'restore': {
      if (st.grooves.some((g) => g.id === a.groove.id)) return st;
      const grooves = [...st.grooves];
      grooves.splice(Math.min(a.index, grooves.length), 0, a.groove);
      const next = { ...st, grooves, dirty: touch(st, a.groove.id) };
      return a.active ? switchTo(next, a.groove.state, a.groove.id) : next;
    }
    case 'link': {
      const preset = PRESETS.find((p) => p.take === a.state.seed && presetName(a.state) === p.name);
      if (preset) return switchTo(st, a.state, null);
      const active = st.grooves.find((g) => g.id === st.active);
      if (active && sameGroove(active.state, a.state)) return st;
      const same = st.grooves.find((g) => sameGroove(g.state, a.state));
      if (same) return switchTo(st, same.state, same.id);
      const groove = { id: a.newId, name: uniqueName('Shared', st.grooves), state: a.state };
      return switchTo({ ...st, grooves: [...st.grooves, groove] }, a.state, a.newId, a.newId);
    }
    case 'merge': {
      const grooves = mergeGrooves(st.grooves, st.dirty, a.remote.grooves);
      const current = grooves.find((g) => g.id === st.active);
      if (!current) return { ...st, grooves, active: null };
      if (sameGroove(current.state, s)) return { ...st, grooves };
      return { ...st, grooves, state: current.state, switches: st.switches + 1 };
    }
    case 'saved':
      return st.dirty.length ? { ...st, dirty: [] } : st;
  }
}
