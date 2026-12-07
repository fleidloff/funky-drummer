import { describe, expect, it } from 'vitest';
import { due, isFillBar, manualFillBar, retime, stepDur, stepTime, type Clock } from './clock';
import { fillStart } from './groove';

describe('clock', () => {
  it('stepDur', () => {
    expect(stepDur(120)).toBe(0.125);
  });

  it('due returns steps across a bar rollover', () => {
    const c: Clock = { bar: 2, barStart: 10, nextStep: 14 };
    const { steps, clock } = due(c, 120, 11.7, 12.3);
    expect(steps.map((s) => [s.bar, s.step])).toEqual([[2, 14], [2, 15], [3, 0], [3, 1], [3, 2]]);
    expect(steps[2]!.time).toBeCloseTo(12, 9);
    expect(clock).toEqual({ bar: 3, barStart: 12, nextStep: 3 });
  });

  it('re-anchors after a gap instead of bursting missed steps', () => {
    const c: Clock = { bar: 0, barStart: 0, nextStep: 4 };
    const { steps, clock } = due(c, 120, 5.06, 5.16);
    expect(steps.map((s) => [s.bar, s.step])).toEqual([[2, 9]]);
    expect(steps[0]!.time).toBeGreaterThanOrEqual(5.06);
    expect(clock.bar).toBe(2);
  });

  it('retime keeps the next step time', () => {
    const c: Clock = { bar: 1, barStart: 4, nextStep: 6 };
    const r = retime(c, 96, 128);
    expect(stepTime(r, 128, 6)).toBeCloseTo(stepTime(c, 96, 6), 12);
    expect(r.nextStep).toBe(6);
  });

  it('isFillBar', () => {
    expect([0, 1, 2, 3, 7].map((b) => isFillBar(b, 0, false))).toEqual([false, false, false, false, false]);
    expect([0, 3, 4, 7].map((b) => isFillBar(b, 4, false))).toEqual([false, true, false, true]);
    expect([3, 7, 15].map((b) => isFillBar(b, 8, false))).toEqual([false, true, true]);
    expect(isFillBar(0, 0, true)).toBe(true);
  });

  it('manual fill goes into the current bar until its first step is scheduled', () => {
    const at = (nextStep: number) => manualFillBar({ bar: 5, barStart: 0, nextStep }, 7, 0.5);
    expect(at(6)).toBe(5);
    expect(at(13)).toBe(6);
    const start = fillStart(7, 5, 0.5);
    expect(at(start)).toBe(5);
    expect(at(start + 1)).toBe(6);
  });
});
