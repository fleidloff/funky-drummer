'use client';

import { useEffect, useReducer, useRef, useState, type KeyboardEvent } from 'react';
import { createPlayer, type Player } from '../audio/player';
import { INSTRUMENTS, STEPS, type Cell, type Instrument } from '../engine/groove';
import { PRESETS } from '../engine/presets';
import { DEFAULT_STATE, decodeUrl, encodeUrl, loadPrefs, loadStored, savePrefs, saveStored, type AppState, type Prefs } from '../state';

type Action =
  | { type: 'set'; patch: Partial<Omit<AppState, 'v' | 'pattern'>> }
  | { type: 'cycle'; inst: Instrument; step: number }
  | { type: 'preset'; id: string }
  | { type: 'load'; state: AppState };

function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'set':
      return { ...s, ...a.patch };
    case 'cycle': {
      const row = [...s.pattern[a.inst]];
      row[a.step] = (((row[a.step] ?? 0) + 1) % 3) as Cell;
      return { ...s, pattern: { ...s.pattern, [a.inst]: row } };
    }
    case 'preset': {
      const p = PRESETS.find((x) => x.id === a.id);
      return p ? { ...s, pattern: p.pattern, bpm: p.bpm, swing: p.swing } : s;
    }
    case 'load':
      return a.state;
  }
}

const ROW_NAME: Record<Instrument, string> = { kick: 'Kick', snare: 'Snare', hihat: 'Hat' };
const COUNTS = ['', 'e', '+', 'a'];
const STATE_NAME = ['off', 'on', 'accent'];
const HAT_STATE_NAME = ['off', 'on', 'open'];

const countLabel = (step: number) => (step % 4 === 0 ? String(step / 4 + 1) : COUNTS[step % 4]);
const cellName = (inst: Instrument, step: number, cell: Cell) =>
  `${ROW_NAME[inst]}, beat ${Math.floor(step / 4) + 1}${step % 4 ? ' ' + COUNTS[step % 4] : ''}: ${(inst === 'hihat' ? HAT_STATE_NAME : STATE_NAME)[cell]}`;
const samePattern = (a: AppState, id: string) => {
  const p = PRESETS.find((x) => x.id === id);
  return !!p && p.bpm === a.bpm && p.swing === a.swing && INSTRUMENTS.every((i) => p.pattern[i].join() === a.pattern[i].join());
};
const shareUrl = (s: AppState) => `${location.href.split('#')[0]}#g=${encodeUrl(s)}`;

interface Position {
  bar: number;
  step: number;
  ghosts: number[];
  kick: boolean;
  needle: number;
}

export default function Drummer() {
  const [state, dispatch] = useReducer(reducer, DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>({ freeze: false });
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState<Position | null>(null);
  const [fillBar, setFillBar] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [active, setActive] = useState<[number, number]>([0, 0]);
  const player = useRef<Player | null>(null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const load = (first: boolean) => {
      const hash = location.hash;
      const fromUrl = decodeUrl(hash);
      if (fromUrl) return dispatch({ type: 'load', state: fromUrl });
      if (hash.length > 1) setMessage('Link was invalid. Loaded your last groove instead.');
      if (!first) return;
      const stored = loadStored();
      if (stored) dispatch({ type: 'load', state: stored });
    };
    load(true);
    // Reading localStorage must wait for mount to keep the static HTML and hydration in step.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefs(loadPrefs());
    setLoaded(true);
    const onHash = () => load(false);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      saveStored(state);
      history.replaceState(null, '', `#g=${encodeUrl(state)}`);
    }, 300);
    return () => clearTimeout(t);
  }, [state, loaded]);

  useEffect(() => {
    player.current?.update(state);
  }, [state]);

  useEffect(() => () => player.current?.stop(), []);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      const f = player.current?.frame();
      if (f) {
        setPos((p) => {
          const step = prefs.freeze ? -1 : f.step;
          if (p && p.bar === f.bar && p.step === step) return p;
          const now = f.hits.filter((h) => h.step === f.step);
          const loud = Math.max(0, ...now.filter((h) => h.voice === 'kick' || h.voice === 'snare').map((h) => h.velocity));
          return {
            bar: f.bar,
            step,
            ghosts: f.hits.filter((h) => h.ghost).map((h) => h.step),
            kick: now.some((h) => h.voice === 'kick'),
            needle: loud ? -12 + 18 * loud : -30,
          };
        });
        setFillBar((fb) => {
          if (fb === null || f.bar <= fb) return fb;
          setMessage('Fill played.');
          return null;
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, prefs.freeze]);

  function start() {
    try {
      player.current ??= createPlayer(() => {
        setPlaying(false);
        setFillBar(null);
        setMessage('Audio was interrupted. Press play to go on.');
      });
      player.current.start(state);
      setPlaying(true);
      setPos(null);
      setMessage(`Rolling at ${state.bpm} BPM.`);
    } catch {
      setMessage('Audio is not available in this browser.');
    }
  }

  function stop() {
    if (!playing) return;
    player.current?.stop();
    setPlaying(false);
    setFillBar(null);
    setMessage('Stopped.');
  }

  const toggle = () => (playing ? stop() : start());

  function fill() {
    const bar = player.current?.requestFill() ?? null;
    if (bar === null || !playing) return setMessage('Press play first, then fill.');
    setFillBar(bar);
    setMessage(bar === (pos?.bar ?? 0) ? 'Fill at the end of this bar.' : 'Fill at the end of the next bar.');
  }

  async function share() {
    const url = shareUrl(state);
    history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Link copied. Paste it to a friend.');
    } catch {
      setMessage('Could not copy. The link is in the address bar.');
    }
  }

  function setFreeze(freeze: boolean) {
    const next = { ...prefs, freeze };
    setPrefs(next);
    savePrefs(next);
  }

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target instanceof Element ? e.target : document.body;
      const typing = t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && t.type === 'text');
      if (e.key === ' ') {
        if (t.closest('button, a, select, textarea') || (t instanceof HTMLInputElement && t.type !== 'range')) return;
        e.preventDefault();
        if (!e.repeat) toggle();
      } else if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !typing) {
        e.preventDefault();
        fill();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  function cycle(r: number, step: number) {
    const inst = INSTRUMENTS[r]!;
    const next = (((state.pattern[inst][step] ?? 0) + 1) % 3) as Cell;
    dispatch({ type: 'cycle', inst, step });
    setActive([r, step]);
    setMessage(cellName(inst, step, next));
  }

  function onGridKey(e: KeyboardEvent) {
    const [r, s] = active;
    const move: Record<string, [number, number]> = {
      ArrowRight: [r, Math.min(STEPS - 1, s + 1)],
      ArrowLeft: [r, Math.max(0, s - 1)],
      ArrowDown: [Math.min(2, r + 1), s],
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

  const presetId = PRESETS.find((p) => samePattern(state, p.id))?.id ?? '';
  const phrase = state.fillEvery || 8;
  const shownBar = pos?.bar ?? 0;
  const inPhrase = shownBar % phrase;
  const step = playing ? pos?.step ?? -1 : -1;
  const nextFill = state.fillEvery ? shownBar + (state.fillEvery - 1 - inPhrase) + 1 : null;
  const fillLine = !playing
    ? state.fillEvery ? `Fill every ${state.fillEvery} bars` : 'Fills off'
    : fillBar !== null ? 'Fill queued' : nextFill ? `Next fill in bar ${nextFill}` : 'Fills off';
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
        onChange={(e) => dispatch({ type: 'set', patch: { [id]: Number(e.target.value) } })}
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
      style={{ '--reel-s': `${(230 / state.bpm).toFixed(2)}s`, '--needle': `${playing ? pos?.needle ?? -30 : -38}deg` } as React.CSSProperties}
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
          <p className="plate-id engrave">Rhythm unit · 3 voices · 16 steps · ser. 0412</p>
        </div>

        <div className="deck">
          <svg className="reels" viewBox="0 0 150 70" aria-hidden="true">
            <line x1="34" y1="66" x2="116" y2="66" stroke="var(--ink)" strokeWidth="2" />
            {[
              [34, 32, 22, 20],
              [116, 24, 20, 18],
            ].map(([cx, r1, r2, r3]) => (
              <g className="reel" key={cx}>
                <circle cx={cx} cy="34" r={r1} fill="var(--ink)" />
                <circle cx={cx} cy="34" r={r2} fill="var(--plate-band)" />
                {[0, 120, 240].map((a) => (
                  <path key={a} d={`M${cx} 34 L${cx} ${34 - r3!} A${r3} ${r3} 0 0 1 ${cx! + r3! * Math.sin(Math.PI / 3)} ${34 - r3! * Math.cos(Math.PI / 3)} Z`} transform={`rotate(${a} ${cx} 34)`} fill="var(--ink)" opacity=".9" />
                ))}
                <circle cx={cx} cy="34" r="5" fill="var(--plate)" />
              </g>
            ))}
          </svg>
          <div className="counter-block">
            <span className="engrave" id="bar-label">Bar</span>
            <div className="counter" role="img" aria-label={`Bar ${shownBar + 1}, bar ${inPhrase + 1} of ${phrase} in the phrase`}>
              {String((shownBar + 1) % 10000).padStart(4, '0').split('').map((d, i) => (
                <span key={i} aria-hidden="true">{d}</span>
              ))}
            </div>
            <ol className="phrase" aria-hidden="true">
              {Array.from({ length: phrase }, (_, i) => {
                const isFillLamp = state.fillEvery > 0 && i === phrase - 1;
                return <li key={i} className={`${playing && i <= inPhrase ? 'lit' : ''} ${isFillLamp ? 'fill' : ''}`}>{isFillLamp ? 'Fill' : ''}</li>;
              })}
            </ol>
            <p className="fill-line">{fillLine}</p>
          </div>
        </div>

        <div className="vu" aria-hidden="true">
          <svg viewBox="0 0 168 104">
            <rect x="1" y="1" width="166" height="102" rx="4" fill="var(--meter-face)" stroke="#2B1D12" strokeWidth="2" />
            <path d="M24 60 A70 70 0 0 1 124 34" fill="none" stroke="#2B1D12" strokeWidth="1.5" />
            <path d="M124 34 A70 70 0 0 1 146 60" fill="none" stroke="#A3241B" strokeWidth="4" />
            <g stroke="#2B1D12" strokeWidth="1.5">
              <line x1="28" y1="57" x2="24" y2="50" /><line x1="48" y1="40" x2="45" y2="33" /><line x1="70" y1="30" x2="69" y2="23" />
              <line x1="94" y1="28" x2="95" y2="21" /><line x1="114" y1="33" x2="117" y2="26" />
            </g>
            <g fontFamily="var(--type)" fontSize="9" fill="#2B1D12" textAnchor="middle">
              <text x="22" y="45">20</text><text x="43" y="29">10</text><text x="68" y="19">5</text><text x="96" y="17">0</text><text x="124" y="22" fill="#A3241B">+</text>
            </g>
            <text x="84" y="76" fontFamily="var(--engrave)" fontSize="11" fill="#2B1D12" textAnchor="middle">VU</text>
            <g className="needle"><line x1="84" y1="92" x2="84" y2="22" stroke="#1B130C" strokeWidth="1.5" /></g>
            <rect x="64" y="88" width="40" height="14" fill="#2B1D12" />
          </svg>
        </div>
      </header>

      <section className="section shelf" aria-label="Presets">
        <fieldset className="spines-set">
          <legend className="engrave">Tape shelf</legend>
          <div className="spines">
            {PRESETS.map((p) => (
              <div className="spine" key={p.id}>
                <input type="radio" name="preset" id={`p-${p.id}`} checked={presetId === p.id} onChange={() => dispatch({ type: 'preset', id: p.id })} />
                <label htmlFor={`p-${p.id}`}>
                  {p.name}
                  <small>take {p.take} · {p.bpm}</small>
                </label>
              </div>
            ))}
          </div>
        </fieldset>
        <div className="preset-select">
          <label className="engrave" htmlFor="preset-select">Tape</label>
          <select id="preset-select" value={presetId} onChange={(e) => dispatch({ type: 'preset', id: e.target.value })}>
            {!presetId && <option value="">Your groove</option>}
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.name} · {p.bpm}</option>
            ))}
          </select>
        </div>
      </section>

      <section className="section matrix" aria-labelledby="matrix-label">
        <div className="matrix-head">
          <h2 className="engrave" id="matrix-label">Pattern · one bar · sixteenths</h2>
        </div>
        <div className="halves" role="group" aria-labelledby="matrix-label" aria-describedby="legend" onKeyDown={onGridKey}>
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
                        data-open={inst === 'hihat' && cell === 2}
                        tabIndex={isActive ? 0 : -1}
                        aria-label={cellName(inst, s, cell)}
                        aria-pressed={cell > 0}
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
        <p className="legend engrave" id="legend">
          Press a key once <b>on</b> · twice <b>accent ▲</b> (hat: <b>open ○</b>) · three times <b>off</b> · arrow keys move · <b>(•)</b> ghost notes the drummer adds
        </p>
      </section>

      <section className="section strip" aria-label="Controls">
        <fieldset className="faders">
          <legend className="sr">Feel</legend>
          {fader('bpm', 'Tempo', 60, 140, `${state.bpm} BPM`, `${state.bpm} BPM`)}
          {fader('intensity', 'Intensity', 0, 100, `${state.intensity}`, `${state.intensity} percent`)}
          {fader('swing', 'Swing', 0, 100, `${state.swing}%`, `${state.swing} percent`)}
          {fader('ghost', 'Ghost notes', 0, 100, `${state.ghost}`, `${state.ghost} percent`)}
        </fieldset>

        <fieldset className="bank">
          <legend className="engrave">Fill every</legend>
          <div className="keys">
            {([0, 4, 8] as const).map((n) => (
              <span key={n}>
                <input type="radio" name="fill-every" id={`ff${n}`} checked={state.fillEvery === n} onChange={() => dispatch({ type: 'set', patch: { fillEvery: n } })} />
                <label htmlFor={`ff${n}`}>{n ? `${n} bars` : 'Off'}</label>
              </span>
            ))}
          </div>
          <label className="freeze engrave">
            <input type="checkbox" checked={prefs.freeze} onChange={(e) => setFreeze(e.target.checked)} /> Freeze playhead lamps
          </label>
        </fieldset>

        <div className="transport">
          <button className="key stop" type="button" onClick={stop}>
            <svg viewBox="0 0 30 30" aria-hidden="true"><rect x="7" y="7" width="16" height="16" /></svg>Stop
          </button>
          <button className="key play" type="button" aria-pressed={playing} aria-keyshortcuts="Space" onClick={toggle}>
            <svg viewBox="0 0 30 30" aria-hidden="true"><path d="M8 5 L25 15 L8 25Z" /></svg>Play<kbd aria-hidden="true">Space</kbd>
          </button>
          <button className="key fill" type="button" data-armed={fillBar !== null} aria-keyshortcuts="F" onClick={fill}>
            <svg viewBox="0 0 30 30" aria-hidden="true"><path d="M4 22h4v-6H4zm6 0h4V11h-4zm6 0h4V6h-4zm6 0h4V14h-4z" /></svg>Fill<kbd aria-hidden="true">F</kbd>
          </button>
          <button className="share" type="button" onClick={share}>
            <span className="share-long">Copy share link</span><span className="share-short">Share</span> <small>groove in URL</small>
          </button>
          <p className="note" aria-hidden="true">{message}</p>
        </div>
      </section>

      <footer className="plate engrave">
        <span>Space = play / stop · F = fill · arrows move in the pattern</span>
        <span>Synthesized kit · no samples</span>
      </footer>
      <p className="sr" role="status">{message}</p>
    </main>
  );
}
