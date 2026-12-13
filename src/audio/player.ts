import { due, isFillBar, manualFillBar, retime, stepTime, type Clock } from '../engine/clock';
import { fillStart, renderBar, STEPS, type Hit } from '../engine/groove';
import { toSettings, type AppState } from '../state';
import { createKit, type Kit } from './kit';

const LOOKAHEAD = 0.15;
const TICK = 'setInterval(() => postMessage(0), 25)';

export interface Frame {
  bar: number;
  step: number;
  hits: Hit[];
}

export interface Player {
  start(state: AppState): void;
  stop(): void;
  update(state: AppState): void;
  queue(state: AppState): void;
  requestFill(): number | null;
  frame(): Frame | null;
}

export function createPlayer(onInterrupt: () => void, onTick: () => void): Player {
  let ctx: AudioContext | null = null;
  let kit: Kit | null = null;
  let worker: Worker | null = null;
  let session: GainNode | null = null;
  let clock: Clock | null = null;
  let state: AppState | null = null;
  let manualBar: number | null = null;
  let renders = new Map<number, Hit[]>();
  let queue: { time: number; bar: number; step: number }[] = [];
  let tickUrl: string | null = null;
  let pending: AppState | null = null;

  const isFill = (bar: number) => !!state && isFillBar(bar, state.fillEvery, manualBar === bar);

  function barHits(bar: number): Hit[] {
    let hits = renders.get(bar);
    if (!hits && state) {
      hits = renderBar(state.pattern, toSettings(state), { bar, seed: state.seed, fill: isFill(bar), prevFill: bar > 0 && isFill(bar - 1) });
      renders.set(bar, hits);
      for (const k of renders.keys()) if (k < bar - 1) renders.delete(k);
    }
    return hits ?? [];
  }

  function tick() {
    if (!ctx || !kit || !session || !clock || !state) return;
    const now = ctx.currentTime;
    if (pending && clock.nextStep === 0) {
      clock = retime(clock, state.bpm, pending.bpm);
      state = pending;
      pending = null;
      renders = new Map();
      kit.setIntensity(state.intensity / 100);
    }
    const horizon = pending ? Math.min(now + LOOKAHEAD, stepTime(clock, state.bpm, STEPS)) : now + LOOKAHEAD;
    const res = due(clock, state.bpm, now, horizon);
    clock = res.clock;
    for (const { bar, step, time } of res.steps) {
      for (const hit of barHits(bar)) if (hit.step === step) kit.play(session, hit, Math.max(time + hit.offset, now));
      queue.push({ time, bar, step });
    }
    if (manualBar !== null && clock.bar > manualBar + 1) manualBar = null;
    onTick();
  }

  function stop() {
    worker?.terminate();
    worker = null;
    if (ctx && session) {
      const s = session;
      s.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
      setTimeout(() => s.disconnect(), 150);
    }
    session = null;
    clock = null;
    manualBar = null;
    pending = null;
    renders = new Map();
    queue = [];
    kit?.resetChoke();
  }

  return {
    start(s) {
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' });
        kit = createKit(ctx);
        const audioSession = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
        if (audioSession) audioSession.type = 'playback';
        ctx.onstatechange = () => {
          if (session && ctx?.state !== 'running') {
            stop();
            onInterrupt();
          }
        };
      }
      stop();
      void ctx.resume();
      state = s;
      kit!.setIntensity(s.intensity / 100);
      session = ctx.createGain();
      session.connect(kit!.input);
      clock = { bar: 0, barStart: ctx.currentTime + 0.05, nextStep: 0 };
      tickUrl ??= URL.createObjectURL(new Blob([TICK], { type: 'text/javascript' }));
      worker = new Worker(tickUrl);
      worker.onmessage = tick;
      tick();
    },
    stop,
    update(s) {
      if (pending) {
        pending = s;
        return;
      }
      const current = clock && state && isFill(clock.bar) && clock.nextStep > fillStart(state.seed, clock.bar, state.intensity / 100)
        ? renders.get(clock.bar)
        : undefined;
      if (clock && state && s.bpm !== state.bpm) clock = retime(clock, state.bpm, s.bpm);
      state = s;
      renders = new Map(current && clock ? [[clock.bar, current]] : []);
      kit?.setIntensity(s.intensity / 100);
    },
    queue(s) {
      if (clock) pending = s;
      else state = s;
    },
    requestFill() {
      if (!clock || !state) return null;
      if (manualBar !== null && manualBar >= clock.bar) return manualBar;
      manualBar = manualFillBar(clock, state.seed, state.intensity / 100);
      renders.delete(manualBar);
      renders.delete(manualBar + 1);
      return manualBar;
    },
    frame() {
      if (!ctx || !clock) return null;
      const t = ctx.currentTime - (ctx.outputLatency || 0);
      let i = -1;
      while (i + 1 < queue.length && queue[i + 1]!.time <= t) i++;
      if (i < 0) return null;
      queue = queue.slice(i);
      const { bar, step } = queue[0]!;
      return { bar, step, hits: barHits(bar) };
    },
  };
}
