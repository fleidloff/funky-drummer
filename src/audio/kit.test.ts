import { describe, expect, it } from 'vitest';
import { noiseOffset } from './kit';

describe('noiseOffset', () => {
  it('keeps offset + duration inside the noise buffer', () => {
    for (const dur of [0.003, 0.5, 1, 1.8, 2, 3]) {
      for (const rand of [0, 0.5, 0.999999]) {
        expect(noiseOffset(rand, dur) + Math.min(dur, 2)).toBeLessThanOrEqual(2);
        expect(noiseOffset(rand, dur)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
