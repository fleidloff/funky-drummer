import { describe, expect, it } from 'vitest';
import { DEFAULT_STATE, decodeUrl, encodeUrl, initStore, storeReducer, migrate, validate, type AppState } from './state';
import { PRESETS } from './engine/presets';
import type { Cell } from './engine/groove';

const random = (r: () => number): AppState => {
  const row = (max = 2) => Array.from({ length: 16 }, () => Math.floor(r() * (max + 1)) as Cell);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  return {
    v: 1,
    pattern: { kick: row(), snare: row(), hihat: row(3) },
    bpm: int(60, 140),
    swing: int(0, 100),
    intensity: int(0, 100),
    ghost: int(0, 100),
    fillEvery: ([0, 4, 8] as const)[int(0, 2)]!,
    seed: int(0, 0xffff),
  };
};

const bytes = (hash: string) => Uint8Array.from(atob(hash.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pack = (b: Uint8Array, fixSum = true) => {
  if (fixSum) b[20] = b.subarray(0, 20).reduce((a, x) => a + x, 0) & 0xff;
  return 'g=' + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_');
};

describe('URL', () => {
  it('round-trips random valid states in 28 characters', () => {
    let seed = 1;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const s = random(r);
      const enc = encodeUrl(s);
      expect(enc).toMatch(/^[A-Za-z0-9_-]{28}$/);
      expect(decodeUrl('#g=' + enc)).toEqual(s);
    }
  });

  it('rejects bad input', () => {
    const good = encodeUrl(DEFAULT_STATE);
    expect(decodeUrl('#g=' + good)).toEqual(DEFAULT_STATE);
    expect(decodeUrl('')).toBeNull();
    expect(decodeUrl('#')).toBeNull();
    expect(decodeUrl('#g=' + good.slice(1))).toBeNull();
    expect(decodeUrl('#g=' + good + 'A')).toBeNull();
    expect(decodeUrl('#g=' + good.slice(0, 27) + '*')).toBeNull();
    expect(decodeUrl('#x=' + good)).toBeNull();

    const v2 = bytes(good);
    v2[0] = 2;
    expect(decodeUrl(pack(v2))).toBeNull();

    const cell3 = bytes(good);
    cell3[1] = cell3[1]! | 3;
    expect(decodeUrl(pack(cell3))).toBeNull();

    const bpm = bytes(good);
    bpm[13] = 200;
    expect(decodeUrl(pack(bpm))).toBeNull();

    const fill = bytes(good);
    fill[17] = 5;
    expect(decodeUrl(pack(fill))).toBeNull();

    const sum = bytes(good);
    sum[14] = 50;
    expect(decodeUrl(pack(sum, false))).toBeNull();
  });
});

describe('validate and migrate', () => {
  it('migrate rejects garbage', () => {
    for (const x of [null, undefined, 'x', 42, [], {}, { v: 99 }, { v: 2 }]) expect(migrate(x)).toBeNull();
    expect(migrate(JSON.parse(JSON.stringify(DEFAULT_STATE)))).toEqual(DEFAULT_STATE);
  });

  it('validate checks lengths, ranges and types', () => {
    const bad = (patch: Record<string, unknown>) => validate({ ...DEFAULT_STATE, ...patch });
    expect(bad({ pattern: { ...DEFAULT_STATE.pattern, kick: [1, 0] } })).toBeNull();
    expect(bad({ pattern: { ...DEFAULT_STATE.pattern, snare: Array(16).fill(3) } })).toBeNull();
    expect(bad({ pattern: { kick: DEFAULT_STATE.pattern.kick } })).toBeNull();
    expect(bad({ pattern: { ...DEFAULT_STATE.pattern, kick: Array(16).fill(3) } })).toBeNull();
    expect(bad({ pattern: { ...DEFAULT_STATE.pattern, hihat: Array(16).fill(3) } })).not.toBeNull();
    expect(bad({ bpm: 59 })).toBeNull();
    expect(bad({ bpm: 96.5 })).toBeNull();
    expect(bad({ swing: -1 })).toBeNull();
    expect(bad({ fillEvery: 2 })).toBeNull();
    expect(bad({ seed: 70000 })).toBeNull();
    expect(bad({})).toEqual(DEFAULT_STATE);
  });
});

describe('store', () => {
  it('a preset load sets pattern, tempo, swing and seed from its take', () => {
    const st = storeReducer(initStore(DEFAULT_STATE), { type: 'preset', id: PRESETS[3]!.id });
    expect(st.state.pattern).toEqual(PRESETS[3]!.pattern);
    expect(st.state.bpm).toBe(PRESETS[3]!.bpm);
    expect(st.state.seed).toBe(PRESETS[3]!.take);
  });

  it('cycles hihat through four states and others through three', () => {
    let st = initStore({ ...DEFAULT_STATE, pattern: { kick: Array(16).fill(0), snare: Array(16).fill(0), hihat: Array(16).fill(0) } });
    const seen = { kick: [] as number[], hihat: [] as number[] };
    for (let i = 0; i < 4; i++) {
      st = storeReducer(st, { type: 'cycle', inst: 'kick', step: 0 });
      st = storeReducer(st, { type: 'cycle', inst: 'hihat', step: 0 });
      seen.kick.push(st.state.pattern.kick[0]!);
      seen.hihat.push(st.state.pattern.hihat[0]!);
    }
    expect(seen.kick).toEqual([1, 2, 0, 1]);
    expect(seen.hihat).toEqual([1, 2, 3, 0]);
  });

  it('a loaded link is not persisted until the user edits it', () => {
    const st = storeReducer(initStore(DEFAULT_STATE), { type: 'load', state: { ...DEFAULT_STATE, bpm: 120 }, persist: false });
    expect(st.persist).toBe(false);
    expect(storeReducer(st, { type: 'cycle', inst: 'kick', step: 1 }).persist).toBe(true);
    expect(storeReducer(st, { type: 'set', patch: { bpm: 100 } }).persist).toBe(true);
  });
});
