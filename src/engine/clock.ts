import { fillStart, STEPS } from './groove';

export interface Clock {
  bar: number;
  barStart: number;
  nextStep: number;
}

export interface DueStep {
  bar: number;
  step: number;
  time: number;
}

export const stepDur = (bpm: number) => 60 / bpm / 4;

export const stepTime = (c: Clock, bpm: number, step: number) => c.barStart + step * stepDur(bpm);

export function due(c: Clock, bpm: number, now: number, horizon: number): { steps: DueStep[]; clock: Clock } {
  const sd = stepDur(bpm);
  let clock = { ...c };
  if (stepTime(clock, bpm, clock.nextStep) < now - sd) {
    const abs = Math.ceil((now - clock.barStart) / sd);
    const bars = Math.floor(abs / STEPS);
    clock = { bar: clock.bar + bars, barStart: clock.barStart + bars * STEPS * sd, nextStep: abs - bars * STEPS };
  }
  const steps: DueStep[] = [];
  while (stepTime(clock, bpm, clock.nextStep) < horizon) {
    steps.push({ bar: clock.bar, step: clock.nextStep, time: stepTime(clock, bpm, clock.nextStep) });
    clock.nextStep++;
    if (clock.nextStep === STEPS) clock = { bar: clock.bar + 1, barStart: clock.barStart + STEPS * sd, nextStep: 0 };
  }
  return { steps, clock };
}

export function retime(c: Clock, oldBpm: number, newBpm: number): Clock {
  return { ...c, barStart: stepTime(c, oldBpm, c.nextStep) - c.nextStep * stepDur(newBpm) };
}

export const isFillBar = (bar: number, fillEvery: 0 | 4 | 8, manual: boolean) =>
  manual || (fillEvery > 0 && bar % fillEvery === fillEvery - 1);

export const manualFillBar = (c: Clock, seed: number, intensity: number) =>
  c.nextStep <= fillStart(seed, c.bar, intensity) ? c.bar : c.bar + 1;
