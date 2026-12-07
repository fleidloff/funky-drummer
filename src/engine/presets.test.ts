import { describe, expect, it } from 'vitest';
import { PRESETS, parseRow } from './presets';
import { DEFAULT_STATE, decodeUrl, encodeUrl } from '../state';

describe('presets', () => {
  it('has six presets of 3 x 16 cells that round-trip through the URL', () => {
    expect(PRESETS).toHaveLength(6);
    for (const p of PRESETS) {
      for (const row of Object.values(p.pattern)) expect(row).toHaveLength(16);
      const s = { ...DEFAULT_STATE, pattern: p.pattern, bpm: p.bpm, swing: p.swing };
      expect(decodeUrl('#g=' + encodeUrl(s))).toEqual(s);
    }
  });

  it('rejects a bad row', () => {
    expect(() => parseRow('x...')).toThrow();
  });
});
