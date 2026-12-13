import { describe, expect, it } from 'vitest';
import { DEFAULT_STATE, decodeUrl, emptyPattern, encodeUrl, forkName, initStore, mergeGrooves, parseLibrary, storeReducer, type Groove, type Store, migrate, validate, type AppState } from './state';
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

describe('groove library storage', () => {
  const groove = (id: string, state: unknown = DEFAULT_STATE, name = id) => ({ id, name, state });

  it('migrates the old single-groove key into the first own groove', () => {
    const lib = parseLibrary(null, { ...DEFAULT_STATE, bpm: 111 });
    expect(lib.grooves).toHaveLength(1);
    expect(lib.grooves[0]!.state.bpm).toBe(111);
    expect(lib.active).toBe(lib.grooves[0]!.id);
  });

  it('survives garbage and missing storage', () => {
    for (const raw of [null, undefined, 'x', 42, [], {}, { v: 'x', grooves: [] }, { v: 1, grooves: 'no' }]) {
      expect(parseLibrary(raw, null)).toEqual({ grooves: [], active: null, newer: false });
      expect(parseLibrary(raw, { v: 9 })).toEqual({ grooves: [], active: null, newer: false });
    }
  });

  it('flags a library from a newer version instead of reading it', () => {
    const lib = parseLibrary({ v: 2, grooves: [groove('a')], active: 'a' }, DEFAULT_STATE);
    expect(lib).toEqual({ grooves: [], active: null, newer: true });
  });

  it('drops only invalid entries and an unknown active id', () => {
    const raw = {
      v: 1,
      active: 'gone',
      grooves: [
        groove('a'),
        groove('b', { ...DEFAULT_STATE, bpm: 300 }),
        groove('', DEFAULT_STATE, 'no id'),
        groove('c', DEFAULT_STATE, '   '),
        null,
        groove('a', DEFAULT_STATE, 'duplicate'),
        groove('d', { ...DEFAULT_STATE, ghost: 10 }, '  Late  '),
      ],
    };
    const lib = parseLibrary(raw, { ...DEFAULT_STATE, bpm: 70 });
    expect(lib.grooves.map((g) => [g.id, g.name])).toEqual([['a', 'a'], ['d', 'Late']]);
    expect(lib.active).toBeNull();
    expect(parseLibrary({ ...raw, active: 'd' }, null).active).toBe('d');
  });
});

describe('store', () => {
  const ids = (st: Store) => st.grooves.map((g) => g.id);

  it('a preset is loaded unlinked; the first edit creates an own groove, later edits update it', () => {
    let st = storeReducer(initStore(DEFAULT_STATE), { type: 'preset', id: PRESETS[3]!.id });
    expect(st.grooves).toHaveLength(0);
    expect(st.active).toBeNull();
    expect(st.state.seed).toBe(PRESETS[3]!.take);
    st = storeReducer(st, { type: 'cycle', inst: 'kick', step: 1, newId: 'n1' });
    expect(ids(st)).toEqual(['n1']);
    expect(st.grooves[0]!.name).toBe(PRESETS[3]!.name);
    st = storeReducer(st, { type: 'set', patch: { bpm: 90 }, newId: 'n2' });
    expect(ids(st)).toEqual(['n1']);
    expect(st.grooves[0]!.state.bpm).toBe(90);
  });

  it('a preset click never overwrites the active own groove', () => {
    let st = storeReducer(initStore(DEFAULT_STATE), { type: 'add', newId: 'mine' });
    st = storeReducer(st, { type: 'cycle', inst: 'snare', step: 2, newId: 'x' });
    const mine = st.grooves[0]!.state;
    st = storeReducer(st, { type: 'preset', id: PRESETS[1]!.id });
    st = storeReducer(st, { type: 'cycle', inst: 'kick', step: 3, newId: 'p1' });
    expect(st.grooves.find((g) => g.id === 'mine')!.state).toEqual(mine);
    expect(ids(st)).toEqual(['mine', 'p1']);
  });

  it('a share link that equals a preset loads the preset unforked', () => {
    const link = { ...DEFAULT_STATE, pattern: PRESETS[2]!.pattern, bpm: PRESETS[2]!.bpm, swing: PRESETS[2]!.swing, seed: PRESETS[2]!.take, ghost: 70 };
    const st = storeReducer(storeReducer(initStore(DEFAULT_STATE), { type: 'add', newId: 'mine' }), { type: 'link', state: link, newId: 'l1' });
    expect(ids(st)).toEqual(['mine']);
    expect(st.active).toBeNull();
    expect(st.state).toEqual(link);
  });

  it('a share link that equals an own groove selects it, preferring the active one', () => {
    let st = storeReducer(initStore({ ...DEFAULT_STATE, bpm: 123 }), { type: 'add', newId: 'a' });
    st = storeReducer(st, { type: 'add', newId: 'b' });
    const link = st.state;
    const same = storeReducer(st, { type: 'link', state: { ...link }, newId: 'l1' });
    expect(same).toBe(st);
    st = storeReducer(st, { type: 'preset', id: PRESETS[0]!.id });
    st = storeReducer(st, { type: 'link', state: { ...link }, newId: 'l2' });
    expect(ids(st)).toEqual(['a', 'b']);
    expect(st.active).toBe('a');
  });

  it('any other share link opens as a new Shared groove', () => {
    const st = storeReducer(storeReducer(initStore(DEFAULT_STATE), { type: 'add', newId: 'mine' }), {
      type: 'link',
      state: { ...DEFAULT_STATE, bpm: 131 },
      newId: 'l1',
    });
    expect(ids(st)).toEqual(['mine', 'l1']);
    expect(st.grooves[1]!.name).toBe('Shared');
    expect(st.active).toBe('l1');
  });

  it('a reload without a hash restores the active groove and creates nothing', () => {
    const grooves: Groove[] = [
      { id: 'a', name: 'A', state: { ...DEFAULT_STATE, bpm: 70 } },
      { id: 'b', name: 'B', state: { ...DEFAULT_STATE, bpm: 80 } },
    ];
    const st = storeReducer(initStore(DEFAULT_STATE), { type: 'init', library: { grooves, active: 'b' } });
    expect(st.grooves).toEqual(grooves);
    expect(st.active).toBe('b');
    expect(st.state.bpm).toBe(80);
    expect(st.dirty).toEqual([]);
  });

  it('names the fork before the first edit on a preset', () => {
    const st = initStore(DEFAULT_STATE);
    expect(forkName(st)).toBe(PRESETS[0]!.name);
    expect(forkName(storeReducer(st, { type: 'add', newId: 'a' }))).toBeNull();
  });

  it('delete and restore keep the groove and its place', () => {
    let st = storeReducer(initStore(DEFAULT_STATE), { type: 'add', newId: 'a' });
    st = storeReducer(st, { type: 'add', newId: 'b' });
    const b = st.grooves[1]!;
    st = storeReducer(st, { type: 'delete', id: 'b' });
    expect(st.active).toBeNull();
    st = storeReducer(st, { type: 'restore', groove: b, index: 1, active: true });
    expect(ids(st)).toEqual(['a', 'b']);
    expect(st.active).toBe('b');
  });

  it('rename trims, limits length and ignores empty names; new names stay unique', () => {
    let st = storeReducer(initStore(DEFAULT_STATE), { type: 'add', newId: 'a' });
    st = storeReducer(st, { type: 'add', newId: 'b' });
    expect(st.grooves.map((g) => g.name)).toEqual(['Back Stairs', 'Back Stairs 2']);
    st = storeReducer(st, { type: 'rename', id: 'a', name: '   ' });
    expect(st.grooves[0]!.name).toBe('Back Stairs');
    st = storeReducer(st, { type: 'rename', id: 'a', name: '  ' + 'x'.repeat(50) });
    expect(st.grooves[0]!.name).toHaveLength(32);
  });

  it('cycles hihat through four states and others through three', () => {
    let st = initStore({ ...DEFAULT_STATE, pattern: { kick: Array(16).fill(0), snare: Array(16).fill(0), hihat: Array(16).fill(0) } });
    const seen = { kick: [] as number[], hihat: [] as number[] };
    for (let i = 0; i < 4; i++) {
      st = storeReducer(st, { type: 'cycle', inst: 'kick', step: 0, newId: 'g' });
      st = storeReducer(st, { type: 'cycle', inst: 'hihat', step: 0, newId: 'g' });
      seen.kick.push(st.state.pattern.kick[0]!);
      seen.hihat.push(st.state.pattern.hihat[0]!);
    }
    expect(seen.kick).toEqual([1, 2, 0, 1]);
    expect(seen.hihat).toEqual([1, 2, 3, 0]);
  });
});

describe('multi-tab merge', () => {
  const g = (id: string, bpm: number, name = id): Groove => ({ id, name, state: { ...DEFAULT_STATE, bpm } });

  it('takes the other tab for ids this tab did not change, keeps ours for ids we changed', () => {
    const local = [g('a', 70), g('b', 71), g('mine', 72)];
    const remote = [g('a', 90, 'A renamed'), g('b', 91), g('theirs', 92)];
    const merged = mergeGrooves(local, ['b', 'mine'], remote);
    expect(merged.map((x) => [x.id, x.name, x.state.bpm])).toEqual([
      ['a', 'A renamed', 90],
      ['b', 'b', 71],
      ['theirs', 'theirs', 92],
      ['mine', 'mine', 72],
    ]);
  });

  it('respects deletes on both sides', () => {
    const merged = mergeGrooves([g('a', 70), g('c', 72)], ['b'], [g('b', 71), g('c', 72)]);
    expect(merged.map((x) => x.id)).toEqual(['c']);
  });

  it('switches state when the other tab edited our active groove', () => {
    let st = storeReducer(initStore(DEFAULT_STATE), { type: 'init', library: { grooves: [g('a', 70)], active: 'a' } });
    st = storeReducer(st, { type: 'saved' });
    const merged = storeReducer(st, { type: 'merge', remote: { grooves: [g('a', 99), g('theirs', 100)], active: 'theirs' } });
    expect(merged.state.bpm).toBe(99);
    expect(merged.active).toBe('a');
    expect(merged.grooves.map((x) => x.id)).toEqual(['a', 'theirs']);
    expect(merged.switches).toBe(st.switches + 1);
  });
});

describe('cell and clear', () => {
  const cells = (st: Store) => [...st.state.pattern.kick, ...st.state.pattern.snare, ...st.state.pattern.hihat];

  it('cell sets the exact value and forks a preset', () => {
    const st = initStore(DEFAULT_STATE);
    const next = storeReducer(st, { type: 'cell', inst: 'snare', step: 3, value: 2, newId: 'n' });
    expect(next.active).toBe('n');
    expect(next.state.pattern.snare[3]).toBe(2);
    const changed = cells(next).filter((c, i) => c !== cells(st)[i]);
    expect(changed).toEqual([2]);
  });

  it('cell with the same or an invalid value changes nothing', () => {
    const st = initStore(DEFAULT_STATE);
    const cur = st.state.pattern.kick[0]!;
    expect(storeReducer(st, { type: 'cell', inst: 'kick', step: 0, value: cur, newId: 'n' })).toBe(st);
    expect(storeReducer(st, { type: 'cell', inst: 'kick', step: 1, value: 3, newId: 'n' })).toBe(st);
    expect(storeReducer(st, { type: 'cell', inst: 'kick', step: 16, value: 1, newId: 'n' })).toBe(st);
  });

  it('clear empties all 48 cells and undo restores them in the same groove', () => {
    const st = initStore(DEFAULT_STATE);
    const saved = st.state.pattern;
    const cleared = storeReducer(st, { type: 'set', patch: { pattern: emptyPattern() }, newId: 'c' });
    expect(cells(cleared)).toEqual(Array(48).fill(0));
    const undone = storeReducer(cleared, { type: 'set', patch: { pattern: saved }, newId: 'other' });
    expect(undone.state.pattern).toEqual(saved);
    expect(undone.grooves.map((g) => g.id)).toEqual(['c']);
    expect(undone.active).toBe('c');
  });
});
