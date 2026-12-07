import { describe, expect, it } from 'vitest';
import { drift, fillStart, renderBar, vary, type BarContext, type Hit, type Settings } from './groove';
import { PRESETS } from './presets';

const pattern = PRESETS[0]!.pattern;
const base: Settings = { bpm: 96, swing: 0, intensity: 0.5, ghost: 0.5, fillEvery: 0 };
const ctx = (bar: number, extra: Partial<BarContext> = {}): BarContext => ({ bar, seed: 7, fill: false, prevFill: false, ...extra });
const bars = (n: number, s: Settings = base, extra: Partial<BarContext> = {}) =>
  Array.from({ length: n }, (_, bar) => renderBar(pattern, s, ctx(bar, extra)));
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const sd = 60 / 96 / 4;

describe('renderBar', () => {
  it('is deterministic per (pattern, settings, seed, bar)', () => {
    expect(renderBar(pattern, base, ctx(5))).toEqual(renderBar(pattern, base, ctx(5)));
    expect(renderBar(pattern, base, ctx(5))).not.toEqual(renderBar(pattern, base, ctx(6)));
  });

  it('pushes the kick, lays back the backbeat and clamps the humanizer', () => {
    const hits = bars(100).flat();
    expect(median(hits.filter((h) => h.voice === 'kick').map((h) => h.offset))).toBeLessThan(0);
    expect(median(hits.filter((h) => h.voice === 'snare' && !h.ghost && (h.step === 4 || h.step === 12)).map((h) => h.offset))).toBeGreaterThan(0);
    for (const h of hits) expect(Math.abs(h.offset)).toBeLessThanOrEqual(0.025 + 1e-9);
  });

  it('drift is smooth and correlated, not white', () => {
    const xs = Array.from({ length: 400 }, (_, i) => drift(3, i));
    const jump = Math.max(...xs.slice(1).map((x, i) => Math.abs(x - xs[i]!)));
    expect(Math.max(...xs.map(Math.abs))).toBeLessThanOrEqual(0.008);
    expect(Math.max(...xs.map(Math.abs))).toBeGreaterThan(0.004);
    expect(jump).toBeLessThan(0.004);
  });

  it('swing moves odd steps by up to a third of a step', () => {
    const odd = (s: Settings) => bars(20, s).flat().filter((h) => h.voice === 'hihat' && h.step % 2 === 1);
    const straight = odd(base);
    const swung = odd({ ...base, swing: 1 });
    straight.forEach((h, i) => expect(swung[i]!.offset - h.offset).toBeCloseTo(sd / 3, 9));
  });

  it('accents hihat quarters over e/a', () => {
    const hats = bars(50).flat().filter((h) => h.voice === 'hihat');
    const avg = (xs: Hit[]) => xs.reduce((a, h) => a + h.velocity, 0) / xs.length;
    expect(avg(hats.filter((h) => h.step % 4 === 0))).toBeGreaterThan(avg(hats.filter((h) => h.step % 2 === 1)));
  });

  it('keeps user accents louder than plain hits', () => {
    const kicks = bars(50).flat().filter((h) => h.voice === 'kick');
    const one = kicks.filter((h) => h.step === 0).map((h) => h.velocity);
    const rest = kicks.filter((h) => h.step === 6).map((h) => h.velocity);
    expect(median(one)).toBeGreaterThan(median(rest));
  });

  it('varies velocity by at least 2 dB SD over 64 bars', () => {
    const v = bars(64).flat().filter((h) => h.voice === 'hihat' && h.step === 2).map((h) => h.velocity * 30);
    const mean = v.reduce((a, x) => a + x, 0) / v.length;
    const sdDb = Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / v.length);
    expect(v.length).toBe(64);
    expect(sdDb).toBeGreaterThanOrEqual(2);
  });

  it('plays hihat accent closed and louder, open hat open', () => {
    const p = { ...pattern, hihat: pattern.hihat.map((_, i) => (i === 2 ? 2 : i === 6 ? 3 : 1)) as typeof pattern.hihat };
    const hits = Array.from({ length: 50 }, (_, bar) => renderBar(p, { ...base, intensity: 0.2 }, ctx(bar))).flat();
    const at = (step: number) => hits.filter((h) => h.voice === 'hihat' && h.step === step);
    expect(at(2).every((h) => !h.open)).toBe(true);
    expect(at(6).every((h) => h.open)).toBe(true);
    expect(median(at(2).map((h) => h.velocity))).toBeGreaterThan(median(at(10).map((h) => h.velocity)));
  });

  it('gives each voice its own drift, so limbs are not locked', () => {
    const diffs = bars(64).map((hits) => {
      const kick = hits.find((h) => h.voice === 'kick' && h.step === 0)!;
      const hat = hits.find((h) => h.voice === 'hihat' && h.step === 0)!;
      return kick.offset - hat.offset;
    });
    expect(Math.max(...diffs) - Math.min(...diffs)).toBeGreaterThan(0.004);
  });

  it('keeps accented hits varied instead of clamping them to one value', () => {
    for (const intensity of [0.5, 1]) {
      const v = bars(50, { ...base, intensity }).flat().filter((h) => h.voice === 'kick' && h.step === 0).map((h) => h.velocity);
      expect(new Set(v).size).toBeGreaterThan(40);
      expect(Math.max(...v)).toBeLessThan(1);
    }
  });

  it('widens the dynamic range with intensity', () => {
    const spread = (i: number) => {
      const v = bars(30, { ...base, intensity: i }).flat().filter((h) => !h.ghost).map((h) => h.velocity);
      return Math.max(...v) - Math.min(...v);
    };
    expect(spread(1)).toBeGreaterThan(spread(0));
  });
});

describe('ghost notes', () => {
  const ghosts = (s: Settings) => bars(200, s).map((hits) => hits.filter((h) => h.ghost));

  it('adds none at ghost 0', () => {
    expect(ghosts({ ...base, ghost: 0 }).flat()).toHaveLength(0);
  });

  it('adds at least one per bar at ghost 1, never on the backbeat, quieter than the backbeat at any intensity', () => {
    for (const intensity of [0, 0.5, 1]) {
      const s = { ...base, ghost: 1, intensity };
      const all = ghosts(s);
      for (const bar of all) expect(bar.length).toBeGreaterThanOrEqual(1);
      bars(200, s).forEach((hits) => {
        const beats = hits.filter((h) => h.voice === 'snare' && !h.ghost && (h.step === 4 || h.step === 12));
        const backbeat = beats.reduce((a, h) => a + h.velocity, 0) / beats.length;
        for (const g of hits.filter((h) => h.ghost)) {
          expect([4, 12]).not.toContain(g.step);
          expect(g.voice).toBe('snare');
          expect(g.velocity).toBeLessThanOrEqual(backbeat - 0.3 + 1e-9);
          expect(g.velocity).toBeGreaterThanOrEqual(backbeat - 0.5 - 1e-9);
        }
      });
    }
  });

  it('repeats one figure within a 4-bar phrase, changing at most one ghost per bar', () => {
    const all = ghosts({ ...base, ghost: 0.8 }).map((bar) => new Set(bar.map((g) => g.step)));
    for (let p = 0; p < 200; p += 4) {
      const sizes = all.slice(p, p + 4).map((s) => s.size);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(2);
    }
  });
});

describe('variation', () => {
  it('keeps the anchors and mutates a sane share of bars', () => {
    let changed = 0;
    for (let bar = 0; bar < 200; bar++) {
      const v = vary(pattern, base, bar, 7);
      expect(v.kick[0]).toBe(pattern.kick[0]);
      expect(v.snare[4]).toBe(pattern.snare[4]);
      expect(v.snare[12]).toBe(pattern.snare[12]);
      if (JSON.stringify(v) !== JSON.stringify(pattern)) changed++;
    }
    expect(changed / 200).toBeGreaterThan(0.05);
    expect(changed / 200).toBeLessThan(0.45);
  });
});

describe('fills', () => {
  it('fillStart is 8 or 12, deterministic, and earlier with more intensity', () => {
    const starts = (i: number) => Array.from({ length: 200 }, (_, bar) => fillStart(7, bar, i));
    expect(starts(0.5)).toEqual(starts(0.5));
    for (const s of starts(0.5)) expect([8, 12]).toContain(s);
    const eights = (i: number) => starts(i).filter((s) => s === 8).length;
    expect(eights(1)).toBeGreaterThan(eights(0));
  });

  it('leaves steps before the fill untouched and adds more snare and toms after it', () => {
    let fillDrums = 0;
    let plainDrums = 0;
    for (let bar = 0; bar < 50; bar++) {
      const plain = renderBar(pattern, base, ctx(bar));
      const fill = renderBar(pattern, base, ctx(bar, { fill: true }));
      const start = fillStart(7, bar, base.intensity);
      const before = (hits: Hit[]) => hits.filter((h) => h.step < start - 1);
      expect(before(fill)).toEqual(before(plain));
      expect(fill.some((h) => h.ghost && h.step === start - 1)).toBe(false);
      const drums = (hits: Hit[]) => hits.filter((h) => h.step >= start && h.voice !== 'hihat' && h.voice !== 'kick').length;
      fillDrums += drums(fill);
      plainDrums += drums(plain);
      expect(fill.filter((h) => h.voice === 'hihat' && h.step >= start).every((h) => h.step % 4 === 0 && !h.open)).toBe(true);
    }
    expect(fillDrums).toBeGreaterThan(plainDrums);
  });

  it('crashes on beat 1 only after a fill bar, with probability 0.3 + 0.4 x intensity', () => {
    expect(bars(50).flat().some((h) => h.voice === 'crash')).toBe(false);
    for (const intensity of [0, 1]) {
      const share = bars(400, { ...base, intensity }, { prevFill: true }).filter((hits) => hits.some((h) => h.voice === 'crash' && h.step === 0)).length / 400;
      expect(Math.abs(share - (0.3 + 0.4 * intensity))).toBeLessThan(0.08);
    }
  });

  it('carries the fill push into the first steps of the next bar', () => {
    for (let bar = 1; bar < 30; bar++) {
      const plain = renderBar(pattern, base, ctx(bar));
      const after = renderBar(pattern, base, ctx(bar, { prevFill: true }));
      const kick = (hits: Hit[]) => hits.find((h) => h.voice === 'kick' && h.step === 0)!.offset;
      const hat = (hits: Hit[], step: number) => hits.find((h) => h.voice === 'hihat' && h.step === step)!.offset;
      expect(kick(after) - kick(plain)).toBeLessThan(-0.004);
      expect(hat(after, 1) - hat(plain, 1)).toBeLessThan(0);
      expect(hat(after, 1) - hat(plain, 1)).toBeGreaterThan(kick(after) - kick(plain));
      expect(hat(after, 2)).toBe(hat(plain, 2));
    }
  });
});
