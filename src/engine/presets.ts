import type { Cell, Pattern } from './groove';

export interface Preset {
  id: string;
  name: string;
  take: number;
  bpm: number;
  swing: number;
  pattern: Pattern;
}

export function parseRow(row: string): Cell[] {
  if (!/^[.xXO]{16}$/.test(row)) throw new Error(`Bad preset row: ${row}`);
  return [...row].map((ch) => (ch === '.' ? 0 : ch === 'x' ? 1 : 2));
}

const preset = (id: string, name: string, take: number, bpm: number, swing: number, kick: string, snare: string, hihat: string): Preset => ({
  id, name, take, bpm, swing, pattern: { kick: parseRow(kick), snare: parseRow(snare), hihat: parseRow(hihat) },
});

export const PRESETS: readonly Preset[] = [
  preset('back-stairs', 'Back Stairs', 3, 96, 30, 'X.....x...x..x..', '....X.......X...', 'xxxxxxxxxxxxxxOx'),
  preset('hot-comb', 'Hot Comb', 1, 104, 20, 'x.x....x..x.....', '....X..x.x..X...', 'x.x.x.x.x.x.x.x.'),
  preset('lino-floor', 'Lino Floor', 7, 88, 25, 'x......xx.......', '....X.......X...', 'x.xxx.xxx.xxx.Ox'),
  preset('payday', 'Payday', 2, 112, 15, 'x..x..x..x....x.', '....X.....x.X..x', 'xxxxxxxxxxxxxxxx'),
  preset('third-shift', 'Third Shift', 4, 78, 40, 'x.........x.....', '........X.......', 'xxxxxxxxxxxxxxxx'),
  preset('sticky-fader', 'Sticky Fader', 5, 120, 10, 'x..x....x.x....x', '....X.......X...', 'x.x.x.xOx.x.x.xO'),
];
