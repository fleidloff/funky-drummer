import { INSTRUMENTS, maxCell, type Cell, type Instrument } from './engine/groove';
import { PRESETS } from './engine/presets';
import { activeSlotId, isEmpty, type Store } from './state';

// Source: Novation "Launchpad X Programmer's reference manual": SysEx p.6-8, layout p.10, palette p.12, LED channels p.13.
const SYSEX = [0xf0, 0x00, 0x20, 0x29, 0x02, 0x0c];
const PROGRAMMER = [...SYSEX, 0x0e, 0x01, 0xf7];
const LIVE = [...SYSEX, 0x0e, 0x00, 0xf7];
const PORT = 'LPX MIDI';
const LOCK = 'funky-drummer:launchpad';

export const C = { off: 0, dim: 1, white: 3, red: 5, amber: 9, green: 21, blue: 45 } as const;

export const BTN = {
  up: 91, down: 92, left: 93, right: 94, session: 95, note: 96, custom: 97, capture: 98,
  fillEvery: 89, intensity: 79, swing: 69, ghost: 59, accent: 49, open: 39, fillNow: 29, play: 19,
} as const;

export const HOLD: readonly number[] = [BTN.intensity, BTN.swing, BTN.ghost, BTN.accent, BTN.open, BTN.custom];
const FADERS = { [BTN.intensity]: 'intensity', [BTN.swing]: 'swing', [BTN.ghost]: 'ghost' } as const;
type FaderKey = (typeof FADERS)[keyof typeof FADERS];
const PAGE = 64;

export type View = 'grid' | 'grooves';
export interface Mode {
  view: View;
  page: number;
  held: number[];
}
export interface Led {
  color: number;
  flash?: number;
}
export type Frame = Map<number, Led>;
export interface Flags {
  playing: boolean;
  step: number | null;
  clearUndo: boolean;
  fillQueued: boolean;
}

export type Intent =
  | { kind: 'cell'; inst: Instrument; step: number; value: Cell }
  | { kind: 'select'; id: string }
  | { kind: 'preset'; id: string }
  | { kind: 'feel'; key: FaderKey; value: number }
  | { kind: 'view'; view: View }
  | { kind: 'page'; page: number }
  | { kind: 'bpm'; delta: 1 | -1 }
  | { kind: 'clear' }
  | { kind: 'take' }
  | { kind: 'fill' }
  | { kind: 'fillEvery'; value: 0 | 4 | 8 }
  | { kind: 'play' };

const pad = (row: number, col: number) => row * 10 + col;
const isPad = (n: number) => n % 10 >= 1 && n % 10 <= 8 && n >= 11 && n <= 88;
const isButton = (n: number) => n % 10 === 9 || (n >= 91 && n <= 99);
const slotPad = (i: number) => pad(8 - Math.floor(i / 8), (i % 8) + 1);
const padSlot = (n: number) => (8 - Math.floor(n / 10)) * 8 + (n % 10) - 1;
const slots = (st: Store) => [...PRESETS.map((p) => p.id), ...st.grooves.map((g) => g.id)];
const isPresetId = (id: string) => PRESETS.some((p) => p.id === id);
const lastPage = (st: Store) => Math.floor((slots(st).length - 1) / PAGE);
const clampPage = (st: Store, page: number) => Math.max(0, Math.min(lastPage(st), page));
const fader = (held: number[]) => held.findLast((cc) => cc in FADERS) as keyof typeof FADERS | undefined;
const FILL_NEXT = { 0: 4, 4: 8, 8: 0 } as const;

export const activePage = (st: Store) => Math.max(0, Math.floor(slots(st).indexOf(activeSlotId(st) ?? '') / PAGE));

function cellAt(n: number): { inst: Instrument; step: number } | null {
  const row = Math.floor(n / 10);
  const r = row >= 6 ? 8 - row : 4 - row;
  if (row === 5 || row === 1 || r < 0 || r > 2) return null;
  return { inst: INSTRUMENTS[r]!, step: (row >= 6 ? 0 : 8) + (n % 10) - 1 };
}

export function ledFrame(st: Store, mode: Mode, f: Flags): Frame {
  const out: Frame = new Map();
  const s = st.state;
  const held = fader(mode.held);
  if (held) {
    const level = Math.round((s[FADERS[held]] * 7) / 100);
    for (let row = 1; row <= 8; row++) for (let col = 1; col <= level + 1; col++) out.set(pad(row, col), { color: C.amber });
  } else if (mode.view === 'grid') {
    INSTRUMENTS.forEach((inst, r) =>
      s.pattern[inst].forEach((cell, step) => {
        const n = pad((step < 8 ? 8 : 4) - r, (step % 8) + 1);
        const color = f.step === step ? C.white : [step % 4 === 0 ? C.dim : C.off, C.amber, C.red, C.green][cell]!;
        if (color) out.set(n, { color });
      }),
    );
    for (let col = 1; col <= 8; col++) out.set(pad(5, col), { color: C.blue });
  } else {
    const ids = slots(st);
    const active = activeSlotId(st);
    const page = clampPage(st, mode.page);
    for (let i = 0; i < PAGE; i++) {
      const id = ids[page * PAGE + i];
      if (id) out.set(slotPad(i), { color: id === active ? C.white : C.dim });
    }
  }

  const grooves = mode.view === 'grooves';
  const page = clampPage(st, mode.page);
  out.set(BTN.note, { color: grooves ? C.dim : C.white });
  out.set(BTN.session, { color: grooves ? C.white : C.dim });
  if (grooves && page > 0) out.set(BTN.up, { color: C.dim });
  if (grooves && page < lastPage(st)) out.set(BTN.down, { color: C.dim });
  if (s.bpm > 60) out.set(BTN.left, { color: C.dim });
  if (s.bpm < 140) out.set(BTN.right, { color: C.dim });
  out.set(BTN.custom, { color: mode.held.includes(BTN.custom) ? C.white : C.dim });
  if (f.clearUndo) out.set(BTN.capture, { color: C.dim, flash: C.white });
  else if (!isEmpty(s.pattern)) out.set(BTN.capture, { color: C.dim });

  out.set(BTN.fillEvery, { color: { 0: C.dim, 4: C.amber, 8: C.white }[s.fillEvery] });
  for (const cc of [BTN.intensity, BTN.swing, BTN.ghost]) out.set(cc, { color: mode.held.includes(cc) ? C.white : C.dim });
  out.set(BTN.accent, { color: mode.held.includes(BTN.accent) ? C.red : C.dim });
  out.set(BTN.open, { color: mode.held.includes(BTN.open) ? C.green : C.dim });
  out.set(BTN.fillNow, f.fillQueued ? { color: C.dim, flash: C.white } : { color: C.dim });
  out.set(BTN.play, { color: f.playing ? C.green : C.dim });
  return out;
}

export function padIntent(st: Store, mode: Mode, n: number): Intent | null {
  const grooves = mode.view === 'grooves';
  const page = clampPage(st, mode.page);
  switch (n) {
    case BTN.up: return grooves && page > 0 ? { kind: 'page', page: page - 1 } : null;
    case BTN.down: return grooves && page < lastPage(st) ? { kind: 'page', page: page + 1 } : null;
    case BTN.left: return { kind: 'bpm', delta: -1 };
    case BTN.right: return { kind: 'bpm', delta: 1 };
    case BTN.session: return { kind: 'view', view: 'grooves' };
    case BTN.note: return { kind: 'view', view: 'grid' };
    case BTN.capture: return { kind: 'clear' };
    case BTN.custom: return { kind: 'take' };
    case BTN.fillEvery: return { kind: 'fillEvery', value: FILL_NEXT[st.state.fillEvery] };
    case BTN.fillNow: return { kind: 'fill' };
    case BTN.play: return { kind: 'play' };
  }
  if (!isPad(n)) return null;
  const held = fader(mode.held);
  if (held) return { kind: 'feel', key: FADERS[held], value: Math.round((((n % 10) - 1) * 100) / 7) };
  if (grooves) {
    const id = slots(st)[page * PAGE + padSlot(n)];
    if (!id || id === activeSlotId(st)) return null;
    return isPresetId(id) ? { kind: 'preset', id } : { kind: 'select', id };
  }
  const at = cellAt(n);
  if (!at) return null;
  const cur = st.state.pattern[at.inst][at.step] ?? 0;
  const open = mode.held.includes(BTN.open);
  const accent = mode.held.includes(BTN.accent);
  const toggle = (v: Cell): Cell => (cur === v ? 0 : v);
  if (open && maxCell(at.inst) === 3) return { kind: 'cell', ...at, value: toggle(3) };
  if (open && !accent) return null;
  return { kind: 'cell', ...at, value: accent ? toggle(2) : cur ? 0 : 1 };
}

export function diff(prev: Frame, next: Frame): number[][] {
  const out: number[][] = [];
  for (const n of new Set([...prev.keys(), ...next.keys()])) {
    const a = prev.get(n);
    const b = next.get(n) ?? { color: C.off };
    if (a && a.color === b.color && a.flash === b.flash) continue;
    if (!a && b.color === C.off && b.flash === undefined) continue;
    const status = isButton(n) ? 0xb0 : 0x90;
    out.push([status, n, b.color]);
    if (b.flash !== undefined) out.push([status + 1, n, b.flash]);
  }
  return out;
}

const ALL: number[] = [];
for (let row = 1; row <= 9; row++) for (let col = 1; col <= 9; col++) if (pad(row, col) !== 99) ALL.push(pad(row, col));
const unknown = (): Frame => new Map(ALL.map((n) => [n, { color: -1 }]));

export type Status = 'busy' | 'ready' | 'absent' | 'denied' | 'paused';
export interface Link {
  send(frame: Frame): void;
  close(): void;
}

export const midiSupported = () => typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator && 'locks' in navigator;

export async function midiGranted(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'midi', sysex: true } as PermissionDescriptor)).state === 'granted';
  } catch {
    return false;
  }
}

export function connect(h: { onPress(n: number, down: boolean): void; onStatus(s: Status): void; frame(): Frame }): Link {
  let access: MIDIAccess | null = null;
  let input: MIDIInput | null = null;
  let output: MIDIOutput | null = null;
  let cache: Frame = new Map();
  let release: (() => void) | null = null;
  let waiting: AbortController | null = null;
  let closed = false;
  let runId = 0;

  const onMessage = (e: MIDIMessageEvent) => {
    const [status = 0, n = 0, v = 0] = e.data ?? [];
    const kind = status & 0xf0;
    if (kind === 0x90 || kind === 0x80 || kind === 0xb0) h.onPress(n, kind !== 0x80 && v > 0);
  };

  const send = (frame: Frame) => {
    if (!output) return;
    for (const m of diff(cache, frame)) output.send(m);
    cache = frame;
  };

  const find = <T extends MIDIPort>(ports: Iterable<T>) =>
    [...ports].find((p) => p.state === 'connected' && p.name?.includes(PORT)) ?? null;

  const attach = () => {
    if (!access || !release) return;
    const i = find(access.inputs.values());
    const o = find(access.outputs.values());
    if (i !== input) {
      if (input) input.onmidimessage = null;
      input = i;
      if (i) i.onmidimessage = onMessage;
    }
    if (o !== output) {
      output = o;
      if (o) {
        o.send(PROGRAMMER);
        cache = unknown();
        send(h.frame());
      }
    }
    h.onStatus(input && output ? 'ready' : 'absent');
  };

  const detach = () => {
    if (output) {
      send(new Map());
      output.send(LIVE);
    }
    if (input) input.onmidimessage = null;
    if (access) access.onstatechange = null;
    input = output = null;
    release?.();
    release = null;
    waiting?.abort();
    waiting = null;
    runId++;
  };

  const run = async () => {
    const id = ++runId;
    const stale = () => closed || id !== runId;
    try {
      access ??= await navigator.requestMIDIAccess({ sysex: true });
    } catch {
      if (!stale()) h.onStatus('denied');
      return;
    }
    const held = await navigator.locks.query().catch(() => null);
    if (stale()) return;
    if (held?.held?.some((l) => l.name === LOCK)) h.onStatus('busy');
    waiting = new AbortController();
    navigator.locks
      .request(LOCK, { signal: waiting.signal }, () => {
        if (stale()) return;
        waiting = null;
        access!.onstatechange = attach;
        const done = new Promise<void>((r) => (release = r));
        attach();
        return done;
      })
      .catch((e: unknown) => {
        if (!(e instanceof DOMException && e.name === 'AbortError')) console.error('Launchpad:', e);
      });
  };

  const onHide = () => {
    detach();
    if (!closed) h.onStatus('paused');
  };
  const onShow = (e: PageTransitionEvent) => e.persisted && !closed && void run();
  window.addEventListener('pagehide', onHide);
  window.addEventListener('pageshow', onShow);
  void run();

  return {
    send,
    close() {
      closed = true;
      detach();
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
    },
  };
}
