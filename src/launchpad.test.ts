import { describe, expect, it } from 'vitest';
import { PRESETS } from './engine/presets';
import { BTN, C, activePage, diff, ledFrame, padIntent, type Frame, type Mode } from './launchpad';
import { DEFAULT_STATE, emptyPattern, initStore, storeReducer, type Groove, type Store } from './state';

const flags = { playing: true, step: null, clearUndo: false, fillQueued: false };
const grid: Mode = { view: 'grid', page: 0, held: [] };
const color = (f: Frame, n: number) => f.get(n)?.color ?? C.off;

const withPattern = (): Store => {
  const pattern = emptyPattern();
  pattern.kick[0] = 1;
  pattern.snare[12] = 2;
  pattern.hihat[7] = 3;
  return initStore({ ...DEFAULT_STATE, pattern });
};

const library = (n: number, active: number): Store => {
  const grooves: Groove[] = Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `G${i}`, state: DEFAULT_STATE }));
  return storeReducer(initStore(DEFAULT_STATE), { type: 'init', library: { grooves, active: `g${active}` } });
};

describe('ledFrame', () => {
  it('grid view: cells, separator, empty row, beat marks and playhead', () => {
    const f = ledFrame(withPattern(), grid, { ...flags, step: 9 });
    expect(color(f, 81)).toBe(C.amber);
    expect(color(f, 35)).toBe(C.red);
    expect(color(f, 68)).toBe(C.green);
    for (let c = 1; c <= 8; c++) {
      expect(color(f, 50 + c)).toBe(C.blue);
      expect(color(f, 10 + c)).toBe(C.off);
    }
    expect([42, 32, 22].map((n) => color(f, n))).toEqual([C.white, C.white, C.white]);
    expect(color(f, 82)).not.toBe(C.white);
    expect(color(f, 85)).toBe(C.dim);
  });

  it('groove view: active bright, used dim, empty off; the active groove sits on its page', () => {
    const grooves: Mode = { view: 'grooves', page: 0, held: [] };
    const f = ledFrame(library(2, 1), grooves, flags);
    expect(color(f, 88)).toBe(C.white);
    expect(color(f, 87)).toBe(C.dim);
    expect(color(f, 71)).toBe(C.off);

    const big = library(70, 59);
    const page = activePage(big);
    expect(page).toBe(1);
    expect(color(ledFrame(big, { ...grooves, page }, flags), 82)).toBe(C.white);
  });

  it('Capture flashes while undo is possible and Custom lights while held', () => {
    const f = ledFrame(withPattern(), { ...grid, held: [BTN.custom] }, { ...flags, clearUndo: true });
    expect(f.get(BTN.capture)).toEqual({ color: C.dim, flash: C.white });
    expect(color(f, BTN.custom)).toBe(C.white);
  });
});

describe('padIntent', () => {
  const st = withPattern();
  it('maps pads to exact cell values and modifiers', () => {
    expect(padIntent(st, grid, 82)).toEqual({ kind: 'cell', inst: 'kick', step: 1, value: 1 });
    expect(padIntent(st, grid, 81)).toEqual({ kind: 'cell', inst: 'kick', step: 0, value: 0 });
    expect(padIntent(st, { ...grid, held: [BTN.accent] }, 82)).toEqual({ kind: 'cell', inst: 'kick', step: 1, value: 2 });
    expect(padIntent(st, { ...grid, held: [BTN.open] }, 82)).toBeNull();
    expect(padIntent(st, { ...grid, held: [BTN.open] }, 61)).toEqual({ kind: 'cell', inst: 'hihat', step: 0, value: 3 });
    expect(padIntent(st, grid, 55)).toBeNull();
    expect(padIntent(st, grid, 15)).toBeNull();
  });

  it('resolves groove slots by id and fader columns by value', () => {
    const lib = library(2, 1);
    expect(padIntent(lib, { view: 'grooves', page: 0, held: [] }, 87)).toEqual({ kind: 'select', id: 'g0' });
    expect(padIntent(lib, { view: 'grooves', page: 0, held: [] }, 81)).toEqual({ kind: 'preset', id: PRESETS[0]!.id });
    expect(padIntent(lib, { view: 'grooves', page: 0, held: [] }, 71)).toBeNull();
    expect(padIntent(st, { ...grid, held: [BTN.intensity] }, 48)).toEqual({ kind: 'feel', key: 'intensity', value: 100 });
    expect(padIntent(st, grid, BTN.custom)).toEqual({ kind: 'take' });
    expect(padIntent(st, grid, BTN.capture)).toEqual({ kind: 'clear' });
  });
});

describe('diff', () => {
  it('sends only changed LEDs, with a second message for flashing', () => {
    const a: Frame = new Map([[81, { color: C.amber }]]);
    expect(diff(a, new Map(a))).toEqual([]);
    expect(diff(a, new Map([[81, { color: C.red }]]))).toEqual([[0x90, 81, C.red]]);
    expect(diff(a, new Map())).toEqual([[0x90, 81, C.off]]);
    expect(diff(new Map(), new Map([[BTN.capture, { color: C.dim, flash: C.white }]]))).toEqual([
      [0xb0, BTN.capture, C.dim],
      [0xb1, BTN.capture, C.white],
    ]);
  });
});
