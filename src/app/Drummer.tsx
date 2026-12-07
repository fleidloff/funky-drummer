'use client';

import { useEffect, useReducer, useRef, useState, type KeyboardEvent } from 'react';
import { createPlayer, type Player } from '../audio/player';
import { INSTRUMENTS, STEPS, type Cell, type Instrument } from '../engine/groove';
import { PRESETS, type Preset } from '../engine/presets';
import {
  DEFAULT_STATE,
  decodeUrl,
  encodeUrl,
  initStore,
  loadLibrary,
  forkName,
  LIBRARY_STORAGE_KEY,
  parseLibrary,
  saveLibrary,
  storeReducer,
  type AppState,
  type Groove,
  type Action,
} from '../state';

const ROW_NAME: Record<Instrument, string> = { kick: 'Kick', snare: 'Snare', hihat: 'Hat' };
const COUNTS = ['', 'e', '+', 'a'];
const STATE_NAME = ['off', 'on', 'accent', 'open'];
const NOTICE_MS = 4000;
const UNDO_MS = 8000;
const newId = () => Math.random().toString(36).slice(2, 10);
const otherSeed = (current: number) => (current + 1 + Math.floor(Math.random() * 0xffff)) % 0x10000;

const countLabel = (step: number) => (step % 4 === 0 ? String(step / 4 + 1) : '');
const cellName = (inst: Instrument, step: number, cell: Cell) =>
  `${ROW_NAME[inst]}, beat ${Math.floor(step / 4) + 1}${step % 4 ? ' ' + COUNTS[step % 4] : ''}: ${STATE_NAME[cell]}`;
const isPreset = (p: Preset, s: AppState) => p.bpm === s.bpm && p.swing === s.swing && JSON.stringify(p.pattern) === JSON.stringify(s.pattern);
const shareUrl = (s: AppState) => `${location.href.split('#')[0]}#g=${encodeUrl(s)}`;

interface Position {
  bar: number;
  step: number;
  ghosts: number[];
  kick: boolean;
}

export default function Drummer() {
  const [store, dispatch] = useReducer(storeReducer, DEFAULT_STATE, initStore);
  const state = store.state;
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState<Position | null>(null);
  const [fillBar, setFillBar] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [active, setActive] = useState<[number, number]>([0, 0]);
  const player = useRef<Player | null>(null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const fillBarRef = useRef<number | null>(null);
  const keys = useRef({ toggle: () => {}, fill: () => {} });
  const switches = useRef(0);
  const chipRow = useRef<HTMLDivElement | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<{ groove: Groove; index: number; active: boolean }[]>([]);
  const canSave = useRef(true);
  const saveFailed = useRef(false);
  const flush = useRef(() => {});
  const toast = useRef<HTMLDivElement | null>(null);

  const say = (text: string, onPhone = false) => {
    setMessage(text);
    if (onPhone) setNotice(text);
  };
  const setFill = (bar: number | null) => {
    fillBarRef.current = bar;
    setFillBar(bar);
  };

  useEffect(() => {
    const library = loadLibrary();
    canSave.current = !library.newer;
    dispatch({ type: 'init', library });
    // Reading the URL and localStorage must wait for mount to keep the static HTML and hydration in step.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (library.newer) say('Your grooves were saved by a newer version of this app. Changes here are not saved.', true);
    const consumeHash = (first: boolean) => {
      const hash = location.hash;
      if (hash.length <= 1) return;
      window.history.replaceState(null, '', location.pathname + location.search);
      const shared = decodeUrl(hash);
      if (shared) {
        dispatch({ type: 'link', state: shared, newId: newId() });
        say('Opened the shared groove.', true);
      } else if (!first) say('Link was invalid. Kept the current groove.', true);
      else say(library.active ? 'Link was invalid. Loaded your last groove.' : 'Link was invalid. Loaded the default groove.', true);
    };
    consumeHash(true);
    setLoaded(true);
    const onHash = () => consumeHash(false);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LIBRARY_STORAGE_KEY || e.newValue === null) return;
      let raw: unknown = null;
      try {
        raw = JSON.parse(e.newValue);
      } catch {
        return;
      }
      const remote = parseLibrary(raw, null);
      if (remote.newer) {
        if (canSave.current) say('A newer version of this app saved your grooves. Changes here are not saved.', true);
        canSave.current = false;
      } else dispatch({ type: 'merge', remote });
    };
    const onHide = () => flush.current();
    const onVisibility = () => document.visibilityState === 'hidden' && flush.current();
    window.addEventListener('hashchange', onHash);
    window.addEventListener('storage', onStorage);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!loaded) return;
    const save = () => {
      if (!store.dirty.length || !canSave.current) return;
      if (saveLibrary(store)) dispatch({ type: 'saved' });
      else if (!saveFailed.current) {
        saveFailed.current = true;
        say('Could not save your grooves on this device. Private mode or full storage?', true);
      }
    };
    flush.current = save;
    const t = setTimeout(save, 300);
    return () => clearTimeout(t);
  }, [store, loaded]);

  useEffect(() => {
    if (store.switches !== switches.current) {
      switches.current = store.switches;
      player.current?.queue(state);
    } else {
      player.current?.update(state);
    }
  }, [state, store.switches]);

  useEffect(() => {
    if (!deleted.length) return;
    const t = setTimeout(() => {
      const hadFocus = toast.current?.contains(document.activeElement);
      setDeleted([]);
      if (hadFocus) requestAnimationFrame(() => chipRow.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus());
    }, UNDO_MS);
    return () => clearTimeout(t);
  }, [deleted]);

  useEffect(() => () => player.current?.stop(), []);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      const f = player.current?.frame();
      if (f) {
        setPos((p) => {
          const step = f.step;
          if (p && p.bar === f.bar && p.step === step) return p;
          const now = f.hits.filter((h) => h.step === f.step);
          return {
            bar: f.bar,
            step,
            ghosts: f.hits.filter((h) => h.ghost).map((h) => h.step),
            kick: now.some((h) => h.voice === 'kick'),
          };
        });
        if (fillBarRef.current !== null && f.bar > fillBarRef.current) {
          setFill(null);
          say('Fill played.');
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  function start() {
    try {
      player.current ??= createPlayer(() => {
        setPlaying(false);
        setFill(null);
        say('Audio was interrupted. Press play to go on.', true);
      });
      player.current.start(state);
      setPlaying(true);
      setPos(null);
      say(`Rolling at ${state.bpm} BPM.`);
    } catch {
      say('Audio is not available in this browser.', true);
    }
  }

  function stop() {
    if (!playing) return;
    player.current?.stop();
    setPlaying(false);
    setFill(null);
    say('Stopped.');
  }

  const toggle = () => (playing ? stop() : start());

  function fill() {
    if (!playing) return say('Press play first, then fill.', true);
    if (fillBarRef.current !== null) return;
    const bar = player.current?.requestFill() ?? null;
    if (bar === null) return;
    setFill(bar);
    say(bar === (pos?.bar ?? 0) ? 'Fill at the end of this bar.' : 'Fill at the end of the next bar.');
  }

  function newTake() {
    const seed = otherSeed(state.seed);
    edit({ type: 'set', patch: { seed }, newId: newId() }, `New take ${seed}. `);
  }

  function selectGroove(id: string) {
    if (id === store.active) return;
    dispatch({ type: 'select', id });
    say(playing ? 'Switches at the next bar.' : `${store.grooves.find((g) => g.id === id)?.name ?? 'Groove'} loaded.`);
  }

  function addGroove() {
    dispatch({ type: 'add', newId: newId() });
    say('Saved as a new groove.');
  }

  function deleteGroove(id: string) {
    const index = store.grooves.findIndex((g) => g.id === id);
    const groove = store.grooves[index];
    if (!groove) return;
    setDeleted((d) => [...d, { groove, index, active: store.active === id }]);
    dispatch({ type: 'delete', id });
    say(`Deleted ${groove.name}. Undo is next to the grooves.`, true);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.toast button')?.focus());
  }

  function undoDelete() {
    const last = deleted.at(-1);
    if (!last) return;
    dispatch({ type: 'restore', ...last });
    setDeleted(deleted.slice(0, -1));
    say(`Restored ${last.groove.name}.`);
    requestAnimationFrame(() => chipRow.current?.querySelector<HTMLButtonElement>(`[data-id="${last.groove.id}"]`)?.focus());
  }

  function edit(action: Action, text = '') {
    const fork = forkName(store);
    dispatch(action);
    if (fork) say(`${text}Saved as ${fork}.`);
    else if (text) say(text);
  }

  function finishRename(id: string, name: string | null) {
    if (name !== null) dispatch({ type: 'rename', id, name });
    setRenaming(null);
    requestAnimationFrame(() => chipRow.current?.querySelector<HTMLButtonElement>(`[data-id="${id}"]`)?.focus());
  }

  function onChipKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target instanceof HTMLInputElement) return;
    const buttons = [...(chipRow.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const i = buttons.indexOf(e.target as HTMLButtonElement);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: buttons.length - 1 }[e.key];
    const id = (e.target as HTMLElement).dataset.id;
    if (to !== undefined) {
      e.preventDefault();
      buttons[Math.max(0, Math.min(buttons.length - 1, to))]?.focus();
    } else if (id && e.key === 'F2') {
      e.preventDefault();
      setRenaming(id);
    } else if (id && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      deleteGroove(id);
    }
  }

  async function share() {
    const url = shareUrl(state);
    try {
      await navigator.clipboard.writeText(url);
      say('Link copied. Paste it to a friend.', true);
    } catch {
      window.prompt('Copy this link:', url);
    }
  }

  useEffect(() => {
    keys.current = { toggle, fill };
  });

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target instanceof Element ? e.target : document.body;
      const typing = t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && t.type === 'text');
      if (e.key === ' ') {
        if (t.closest('button, a, select, textarea') || (t instanceof HTMLInputElement && t.type !== 'range')) return;
        e.preventDefault();
        if (!e.repeat) keys.current.toggle();
      } else if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !typing) {
        e.preventDefault();
        keys.current.fill();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function cycle(r: number, step: number) {
    const inst = INSTRUMENTS[r]!;
    const next = (((state.pattern[inst][step] ?? 0) + 1) % (inst === 'hihat' ? 4 : 3)) as Cell;
    edit({ type: 'cycle', inst, step, newId: newId() }, `${cellName(inst, step, next)}. `);
    setActive([r, step]);
  }

  function onGridKey(e: KeyboardEvent) {
    const [r, s] = active;
    const move: Record<string, [number, number]> = {
      ArrowRight: [r, Math.min(STEPS - 1, s + 1)],
      ArrowLeft: [r, Math.max(0, s - 1)],
      ArrowDown: [Math.min(INSTRUMENTS.length - 1, r + 1), s],
      ArrowUp: [Math.max(0, r - 1), s],
      Home: [r, 0],
      End: [r, STEPS - 1],
    };
    const to = move[e.key];
    if (!to) return;
    e.preventDefault();
    setActive(to);
    cells.current[to[0] * STEPS + to[1]]?.focus();
  }

  const presetId = store.active ? '' : PRESETS.find((p) => isPreset(p, state))?.id ?? '';
  const chipStop = store.active ?? store.grooves[0]?.id ?? 'add';
  const shownBar = pos?.bar ?? 0;
  const step = playing ? pos?.step ?? -1 : -1;
  const nextFill = state.fillEvery ? shownBar - (shownBar % state.fillEvery) + state.fillEvery : null;
  const fillLine = !playing ? '' : fillBar !== null ? 'Fill queued' : nextFill ? `Next fill in bar ${nextFill}` : '';
  const ghosts = playing ? pos?.ghosts ?? [] : [];

  const fader = (id: 'bpm' | 'intensity' | 'swing' | 'ghost', label: string, min: number, max: number, out: string, text?: string) => (
    <div className="fader">
      <input
        type="range"
        id={id}
        min={min}
        max={max}
        value={state[id]}
        aria-valuetext={text}
        onChange={(e) => edit({ type: 'set', patch: { [id]: Number(e.target.value) }, newId: newId() })}
      />
      <output htmlFor={id}>{out}</output>
      <label className="engrave" htmlFor={id}>{label}</label>
    </div>
  );

  return (
    <main
      className="console"
      data-playing={playing}
      data-kick={playing && !!pos?.kick}
      aria-labelledby="title"
    >
      <span className="screw tl" aria-hidden="true" />
      <span className="screw tr" aria-hidden="true" />
      <span className="screw bl" aria-hidden="true" />
      <span className="screw br" aria-hidden="true" />

      <header className="bridge">
        <div className="title-block">
          <div className="tape-strip">
            <h1 id="title">Funky Drummer</h1>
          </div>
        </div>

        <div className="deck">
          <div className="counter-block">
            <span className="engrave" id="bar-label">Bar</span>
            <div className="counter" role="img" aria-label={`Bar ${shownBar + 1}`}>
              {String((shownBar + 1) % 10000).padStart(4, '0').split('').map((d, i) => (
                <span key={i} aria-hidden="true">{d}</span>
              ))}
            </div>
            <p className="fill-line">
              <span className={notice ? 'hide-on-phone' : ''}>{fillLine}</span>
              {notice && <span className="phone-notice" aria-hidden="true">{notice}</span>}
            </p>
          </div>
        </div>

      </header>

      <section className="section shelf" aria-label="Grooves">
        <fieldset className="spines-set">
          <legend className="sr">Preset</legend>
          <div className="spines">
            {PRESETS.map((p) => (
              <div className="spine" key={p.id}>
                <input type="radio" name="preset" id={`p-${p.id}`} checked={presetId === p.id} onChange={() => dispatch({ type: 'preset', id: p.id })} />
                <label htmlFor={`p-${p.id}`}>
                  {p.name}
                  <small>{p.bpm} BPM</small>
                </label>
              </div>
            ))}
          </div>
        </fieldset>
        <div className="preset-select">
          <label className="sr" htmlFor="preset-select">Preset</label>
          <select id="preset-select" value={presetId} onChange={(e) => dispatch({ type: 'preset', id: e.target.value })}>
            {!presetId && <option value="">Presets</option>}
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.name} · {p.bpm}</option>
            ))}
          </select>
        </div>
        <div className="take">
          <button type="button" className="small-key" onClick={newTake} title="Same groove, new variations">New take</button>
        </div>
        <div className="mine" role="toolbar" aria-label="My grooves" ref={chipRow} onKeyDown={onChipKey}>
          {store.grooves.map((g) =>
            renaming === g.id ? (
              <input
                key={g.id}
                className="chip-edit"
                defaultValue={g.name}
                maxLength={32}
                aria-label={`Name for ${g.name}`}
                autoFocus
                onFocus={(e) => e.target.select()}
                onBlur={(e) => finishRename(g.id, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') finishRename(g.id, e.currentTarget.value);
                  if (e.key === 'Escape') finishRename(g.id, null);
                }}
              />
            ) : (
              <span className="chip-wrap" key={g.id}>
                <button
                  type="button"
                  className="chip"
                  data-id={g.id}
                  aria-pressed={g.id === store.active}
                  aria-keyshortcuts="F2 Delete"
                  title="F2 renames, Delete removes"
                  tabIndex={g.id === chipStop ? 0 : -1}
                  onClick={() => selectGroove(g.id)}
                >
                  {g.name}
                </button>
                {g.id === store.active && (
                  <>
                    <button type="button" className="chip-tool" tabIndex={-1} aria-label={`Rename ${g.name}`} onClick={() => setRenaming(g.id)}>✎</button>
                    <button type="button" className="chip-tool" tabIndex={-1} aria-label={`Delete ${g.name}`} onClick={() => deleteGroove(g.id)}>×</button>
                  </>
                )}
              </span>
            ),
          )}
          <button type="button" className="chip add" tabIndex={chipStop === 'add' ? 0 : -1} aria-label="New groove" title="New groove" onClick={addGroove}>+</button>
        </div>
        {deleted.length > 0 && (
          <div className="toast" ref={toast}>
            Deleted {deleted.at(-1)!.groove.name}
            <button type="button" className="small-key" onClick={undoDelete}>Undo</button>
          </div>
        )}
      </section>

      <section className="section matrix" aria-labelledby="matrix-label">
        <h2 className="sr" id="matrix-label">Pattern</h2>
        <p className="sr" id="grid-help">Arrow keys, Home and End move. Enter or Space changes a step: off, on, accent; the hat also has open.</p>
        <div className="halves" role="group" aria-labelledby="matrix-label" aria-describedby="grid-help" onKeyDown={onGridKey}>
          {[0, 1].map((h) => (
            <div className="half" key={h}>
              <div className="tally-row" aria-hidden="true">
                {Array.from({ length: 8 }, (_, i) => {
                  const s = h * 8 + i;
                  return <span key={s} className={`tally${s % 4 === 0 ? ' beat' : ''}${s === step ? ' now' : ''}`}>{countLabel(s)}</span>;
                })}
              </div>
              {INSTRUMENTS.map((inst, r) => (
                <div className="row" key={inst}>
                  <div className="row-label" aria-hidden="true"><span>{ROW_NAME[inst]}</span></div>
                  {Array.from({ length: 8 }, (_, i) => {
                    const s = h * 8 + i;
                    const cell = state.pattern[inst][s] ?? 0;
                    const isActive = active[0] === r && active[1] === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        ref={(el) => { cells.current[r * STEPS + s] = el; }}
                        className={`cell${Math.floor(s / 4) % 2 ? ' band' : ''}${s === step ? ' now' : ''}`}
                        data-v={cell}
                        tabIndex={isActive ? 0 : -1}
                        aria-label={cellName(inst, s, cell)}
                        onMouseDown={(e) => e.preventDefault()}
                        onFocus={() => setActive([r, s])}
                        onClick={() => cycle(r, s)}
                      >
                        {inst === 'snare' && !cell && ghosts.includes(s) && <span className="ghost" aria-hidden="true">(•)</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="section strip" aria-label="Controls">
        <fieldset className="faders">
          <legend className="sr">Feel</legend>
          {fader('bpm', 'Tempo', 60, 140, `${state.bpm} BPM`, `${state.bpm} BPM`)}
          {fader('intensity', 'Intensity', 0, 100, `${state.intensity}`, `${state.intensity} percent`)}
          {fader('swing', 'Swing', 0, 100, `${state.swing}%`, `${state.swing} percent`)}
          {fader('ghost', 'Ghosts', 0, 100, `${state.ghost}`, `${state.ghost} percent`)}
        </fieldset>

        <fieldset className="bank">
          <legend className="engrave">Fills</legend>
          <div className="keys">
            {([0, 4, 8] as const).map((n) => (
              <span key={n}>
                <input type="radio" name="fill-every" id={`ff${n}`} checked={state.fillEvery === n} onChange={() => edit({ type: 'set', patch: { fillEvery: n }, newId: newId() })} />
                <label htmlFor={`ff${n}`}>{n ? `${n} bars` : 'Off'}</label>
              </span>
            ))}
          </div>
        </fieldset>

        <div className="transport">
          <button className="key play" type="button" aria-label="Play" aria-pressed={playing} aria-keyshortcuts="Space" title="Play / stop (Space)" onClick={toggle}>
            <svg viewBox="0 0 30 30" aria-hidden="true">{playing ? <rect x="7" y="7" width="16" height="16" /> : <path d="M8 5 L25 15 L8 25Z" />}</svg>
            {playing ? 'Stop' : 'Play'}
          </button>
          <button className="key fill" type="button" data-armed={fillBar !== null} aria-keyshortcuts="F" title="Fill (F)" onClick={fill}>
            <svg viewBox="0 0 30 30" aria-hidden="true"><path d="M4 22h4v-6H4zm6 0h4V11h-4zm6 0h4V6h-4zm6 0h4V14h-4z" /></svg>Fill
          </button>
          <button className="share" type="button" onClick={share} title="Copy a link to this groove">
            Share
          </button>
          <p className="note" aria-hidden="true">{message}</p>
        </div>
      </section>

      <p className="sr" role="status">{message}</p>
    </main>
  );
}
