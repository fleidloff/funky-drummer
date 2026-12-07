# Funky Drummer — technical architecture

## Context

Team lead t31 asked for an architecture design for a new web app. Nobody writes code in this step.
The app plays an endless late-60s funk groove that sounds like a human drummer. The user edits a 16-step by 3-row pattern (kick, snare, hihat).
The repo `/Users/frederik.leidloff/dev/funky-drummer-2` is empty. It holds only `docs/design/*` mockups, which are out of scope here. It is not a git repo yet. The public remote is `fleidloff/funky-drummer`.

**Where it belongs:** this is a standalone repo. thomann-app, thomann-app-api and services packages do not apply.

**After approval:** send the full design below to t31 with `hc send t31`.

---

## 1. Approaches (sound source)

All three approaches use the same pure engine, scheduler and state. Only the sound source differs.

| | A. Real-time synthesis per hit (**recommended**) | B. Synth pre-rendered to buffers | C. Self-recorded samples |
|---|---|---|---|
| How | Each hit builds a few Web Audio nodes (oscillators, noise buffer, filters, envelopes). | The same voices render once at load into AudioBuffers with an OfflineAudioContext (velocity layers × round-robin). Playback uses buffers. | A real kit is recorded, with 3–4 velocity layers and round-robin. |
| Cost | Smallest. One code path. About 200 lines. | +100 lines (render, pick a layer). 100–300 ms at startup. | Recording session, editing, 1–3 MB of assets. An agent cannot do it. |
| Realism | Good if velocity drives timbre, not only gain. Hats are the weakest part. | Same as A, and it allows heavier DSP. Velocity changes in steps. | Best. |
| Risk | Can sound "electronic" (808-like). | Same as A. | Nobody has a kit and a microphone yet. |

**Do not build it:** does not hold. This is a product request, not a change to existing code.

**Recommendation: A.**
- With no recorded kit available, synthesis is the only legal option that sounds like a kit.
- Synthesis gives continuous velocity → timbre (brightness, decay, snare-wire level). That is the main difference between "a drummer" and "a drum machine", and it is what ghost notes need.
- Write each voice against `BaseAudioContext` and an output `AudioNode`. Then B is a later optimization with no rewrite, if CPU on phones becomes a problem.
- C stays possible later as a different `kit.ts`, because the engine only outputs hits.

**Challenge to the task (not blocking):** Next.js adds static-export rules (basePath, no server, hydration with localStorage) to a page that is client-only. Vite would be smaller. The task requires Next.js, so this design uses it.

---

## 2. Files (one responsibility each)

```
package.json             scripts, deps: next, react, react-dom; dev: typescript, eslint, eslint-config-next, vitest, @types/*
next.config.ts           output:'export', basePath + assetPrefix from NEXT_PUBLIC_BASE_PATH, trailingSlash:true, images.unoptimized
tsconfig.json            strict, noUncheckedIndexedAccess
eslint.config.mjs        flat config with eslint-config-next (core-web-vitals + typescript)
src/app/layout.tsx       <html>, metadata, global CSS
src/app/page.tsx         server page, renders <Drummer/>
src/app/Drummer.tsx      'use client'. All UI: matrix, controls, presets, play/stop, fill, shortcuts. Holds state (useReducer), persists it, drives the player. Split it only as far as the visual direction needs.
src/engine/groove.ts     PURE. Types, seeded RNG, renderBar(): humanizer, swing, ghosts, open hats, variation, fills.
src/engine/presets.ts    PURE. 7 original presets as readable strings + parser.
src/engine/clock.ts      PURE. Scheduler math: step duration, due steps, re-anchor on BPM change, fill/phrase rule.
src/state.ts             PURE except two small storage functions. AppState type, defaults, validate, migrate, URL encode/decode, load/save localStorage.
src/audio/kit.ts         Web Audio. Voices (kick, snare, hihat closed/open + choke), master bus, room IR made in code.
src/audio/player.ts      Web Audio. AudioContext, Worker tick, look-ahead loop, uses clock.ts + groove.ts + kit.ts. createPlayer() → {start, stop, update, requestFill, currentStep}.
src/engine/groove.test.ts, src/engine/clock.test.ts, src/engine/presets.test.ts, src/state.test.ts
.github/workflows/ci.yml, .github/workflows/deploy.yml
```

No vitest.config: the default node environment and `*.test.ts` discovery are enough. Do not use path aliases; relative imports keep Vitest config-free.
`src/engine/*` and `src/state.ts` must not import from `src/audio` or touch `window`. Add an ESLint `no-restricted-imports` / `no-restricted-globals` rule on `src/engine/**` for this.

---

## 3. Pure groove-engine API (`src/engine/groove.ts`)

```ts
export type Instrument = 'kick' | 'snare' | 'hihat';
export type Cell = 0 | 1 | 2;                 // off | hit | accent (hihat: 2 = open)
export type Pattern = Record<Instrument, Cell[]>; // each length 16

export interface Settings {
  bpm: number;        // 60..140
  swing: number;      // 0..1
  intensity: number;  // 0..1
  ghost: number;      // 0..1
  fillEvery: 0 | 4 | 8;
}

export interface Hit {
  step: number;       // 0..15 grid step it belongs to (playhead, dedupe)
  instrument: Instrument;
  open: boolean;      // hihat only
  offset: number;     // seconds from the nominal step time (swing + micro-timing + 32nd fills); may be negative
  velocity: number;   // 0..1, after intensity mapping
}

export interface BarContext { bar: number; seed: number; fill: boolean }

export function renderBar(p: Pattern, s: Settings, c: BarContext): Hit[]; // sorted by step, then offset
export function rng(seed: number, bar: number): () => number;             // mulberry32(hash(seed, bar))
```

**Determinism rule.** Each bar gets its own RNG from `(seed, bar)`. Bar N never depends on bars before it. So the player can render a bar again at any time when the user edits it, and tests get exact output.

**Pipeline inside renderBar** (each step is a small private function in the same file):

1. **Base hits** come from the pattern. Accent cells get a higher base velocity.
2. **Variation.** If the bar is not a fill bar and `rand < 0.15 + 0.2·intensity`, apply 1–2 mutations:
   - add a kick on an empty weak 16th (`e`/`a`);
   - move a kick on a weak position one step;
   - drop one hihat on an `a`;
   - make the step-14 hat open.
   Anchors stay fixed: the kick on step 0 and the snare backbeats (steps 4 and 12).
3. **Fill** if `c.fill`. Replace the last 1 or 2 beats (RNG; 2 beats more likely at high intensity) with a template:
   - 16th snare run with a crescendo;
   - snare/kick alternation;
   - flam-like 32nd pairs (second hit at `+stepDur/2`, lower velocity);
   - syncopated accents with a pickup kick.
   Hihat stays off in the fill beats except on the quarter notes. Steps 0–7 stay untouched, so a fill never changes hits that are already scheduled at the bar start.
4. **Ghost notes.** For each empty snare step, add a ghost with probability `ghost · (0.5 + intensity) · W[step]`. The weight table W gives high weight to the steps around the backbeats (3, 6, 7, 9, 11, 14, 15) and 0 on the backbeats. No ghost next to a fill run. Velocity is 0.12–0.30.
5. **Open hats.** Cell value 2 opens the hat. An auto open hat goes on step 14 (or 6) with probability `0.3 · intensity`, at most once per bar. The next closed hat chokes it (handled in the kit).
6. **Velocity shape** (deterministic, by position): quarter 1.0, `&` 0.8, `e`/`a` 0.6 for the hihat. Backbeat snare 1.0. Kick: downbeat 1.0, others 0.85. Add seeded noise of ±0.06 (triangular, i.e. the sum of two uniform values).
7. **Micro-timing** (deterministic, in ms, then seeded triangular noise of ±3 ms):
   - kick −5 ms (pushed);
   - backbeat snare +12 ms (laid back);
   - ghost snare +4 ms;
   - hihat 0 on quarters, +3 ms on offbeats.
   Total offset per hit is clamped to ±20 ms.
8. **Swing.** Odd steps (`e`, `a`) move by `swing · stepDur / 3`. 100 % = a full 16th triplet feel. Default 0.3.
9. **Intensity → dynamic range:** `v' = clamp(0.5 + (v − 0.5)·(0.6 + 0.8·intensity))`. The kit maps v' to gain over a 30 dB range, and the master gain does `0.55 + 0.45·intensity`.

The phrase rule lives in `clock.ts`: `isFillBar(bar, fillEvery, manual) = manual || (fillEvery > 0 && bar % fillEvery === fillEvery − 1)`.

---

## 4. Scheduler math (`src/engine/clock.ts` + `src/audio/player.ts`)

```ts
stepDur(bpm) = 60 / bpm / 4
interface Clock { bar: number; barStart: number; nextStep: number }   // barStart in AudioContext seconds
stepTime(c, bpm, step) = c.barStart + step * stepDur(bpm)
due(c, bpm, horizon): { steps: {bar, step}[]; clock: Clock }  // every step with stepTime < horizon; rolls bar at 16
retime(c, oldBpm, newBpm): Clock  // keeps the next step's time: barStart' = stepTime(c,old,nextStep) − nextStep·stepDur(new)
```

**Player loop:**
- **Tick.** A Worker made from a Blob (`setInterval(() => postMessage(0), 25)`) sends a tick every 25 ms. A Worker is less throttled than `setTimeout` in background tabs, and the Blob form needs no bundler setup.
- **Each tick:**
  1. Set `horizon = ctx.currentTime + 0.1`.
  2. Call `due()` to get the steps that are due.
  3. For each step, take the cached `renderBar` result for that bar and schedule its hits at `max(stepTime + hit.offset, ctx.currentTime)`.
- **Margin.** The look-ahead (100 ms) must be larger than tick jitter plus the largest negative offset (20 ms). Then the clamp only acts on the first hit after start.
- **Cache.** The player keeps one rendered bar. On `update(state)` it drops the cache. The next due step renders the bar again, which is safe because rendering is deterministic. It only plays steps ≥ `nextStep`, so pattern edits sound within ~100 ms.
- **BPM change:** `clock = retime(...)`, then drop the cache.
- **Manual fill:** `requestFill()` sets a flag. The flag is used when the clock rolls to the next bar, so the fill "plays in the next bar". If the user presses F within the last 100 ms of a bar, step 0 of the next bar is already scheduled. Fills never change steps 0–7, so this is safe.
- **Start** runs in the user gesture: `ctx.resume()`, then `clock = {bar: 0, barStart: now + 0.05, nextStep: 0}`.
- **Stop:** each play session has its own GainNode. On stop, ramp it to 0 over 30 ms and disconnect it. This silences the hits that are already scheduled, without tracking every node.
- **Playhead:** the player keeps a small queue of `{time, step}`. The UI reads it in `requestAnimationFrame` and compares with `ctx.currentTime − (ctx.outputLatency ?? 0)`.

---

## 5. Synth voice design (`src/audio/kit.ts`)

Each voice is `play(ctx: BaseAudioContext, out: AudioNode, time, velocity)`. One white-noise buffer (1 s) is created once and shared.

**Velocity drives timbre, not only gain:**
- **Kick (60s "thud", not 808):**
  - body: sine, pitch from `90 + 40v` Hz down to 52 Hz (exp ramp over 50 ms), amp decay 160–260 ms;
  - beater click: noise for 4 ms → highpass 1.5 kHz, level ∝ v²;
  - light tanh WaveShaper for 2nd/3rd harmonics, then lowpass 3.5 kHz.
- **Snare:**
  - body: two triangle oscillators, 180 Hz and 330 Hz, pitch drop 8 % over 30 ms, decay 70–120 ms;
  - wires: noise → highpass 1.2 kHz → peaking +4 dB at 5 kHz, decay 120–260 ms;
  - wire level ∝ v^1.5, filter brightness rises with v.
- **Ghost snare:** the same voice at low v. Body leads, the wires are short and dark (lowpass about 3 kHz at v < 0.35). No separate voice.
- **Hihat:**
  - 6 square oscillators at metallic ratios (40 Hz × [2, 3, 4.16, 5.43, 6.79, 8.21]) plus 30 % noise → bandpass 10 kHz → highpass 7 kHz;
  - closed: decay 25–60 ms, rises with v;
  - open: decay 350 ms, slower attack shape;
  - choke: the kit remembers the last open hat's gain node and start time. A closed hat at time t > openStart does `cancelAndHoldAtTime(t)` (fallback: `cancelScheduledValues(t)` + `setValueAtTime`), then `setTargetAtTime(0, t, 0.008)`.
- **Human color:** ±1.5 % random pitch and ±1 dB per hit with `Math.random` (audio-side only, no test needed).
- **Master bus:** per-drum gains → tanh saturation (soft, "tape") → DynamicsCompressor (ratio 3, slow attack keeps transients) → destination. A 12 % send goes to a ConvolverNode with a 0.4 s room IR made in code (decaying stereo noise, lowpassed). No sample files anywhere.

---

## 6. State, storage and URL (`src/state.ts`)

```ts
interface AppState {        // in-memory, current version
  v: 1;
  pattern: Pattern;
  bpm: number;              // int 60..140
  swing: number;            // int 0..100
  intensity: number;        // int 0..100
  ghost: number;            // int 0..100
  fillEvery: 0 | 4 | 8;
  seed: number;             // uint16, so a shared link sounds the same
}
validate(x: unknown): AppState | null   // one strict checker for every source
migrate(x: unknown): AppState | null    // switch on x.v; v1 → validate; future: v1 → v2 steps
encodeUrl(s): string / decodeUrl(hash): AppState | null
loadStored(): AppState | null; saveStored(s): void   // try/catch: private mode, quota, JSON errors
```

UI uses 0–100 integers. The engine gets them as 0..1 numbers.

**URL format:** hash `#g=<base64url>`. A hash never reaches the server, and it avoids the Suspense rules for `useSearchParams` in a static export. There are 21 bytes, which gives 28 characters:

| Bytes | Content |
|---|---|
| 0 | version (1) |
| 1–12 | 48 cells × 2 bits (kick, snare, hihat, step 0..15) |
| 13 | bpm |
| 14 | swing |
| 15 | intensity |
| 16 | ghost |
| 17 | fillEvery |
| 18–19 | seed |
| 20 | checksum (sum mod 256) |

Use DataView + `btoa`/`atob` with the `-_` replacement. No dependency.

**Untrusted input.** `decodeUrl` rejects the link when any of these is wrong:
- the length;
- the base64 alphabet;
- the version;
- a cell value of 3;
- a value out of range;
- the checksum.

Then it passes the result to `validate`. It never clamps silently. On rejection, the app loads storage or the default and shows "Link was invalid". No value from the URL reaches the DOM as HTML.

**Load order (in useEffect after mount, so no hydration mismatch):** URL hash → localStorage (key `funky-drummer:state`) → the first preset. Before mount the matrix renders the default preset.

**Save:** on every change, debounced by 300 ms:
- `saveStored`;
- `history.replaceState(null, '', '#g=' + encodeUrl(s))`.

The address bar is always shareable, and "Copy link" copies `location.href`.

---

## 7. Presets (`src/engine/presets.ts`, original patterns, tune by ear)

Strings use `.` = off, `x` = hit, `X` = accent, `O` = open hat. Auto ghosts are added on top.

| Name | BPM | Swing | Kick | Snare | Hihat |
|---|---|---|---|---|---|
| Pocket | 96 | 30 | `x.....x...x..x..` | `....X.......X...` | `xxxxxxxxxxxxxxOx` |
| Sidewalk | 104 | 20 | `x.x....x..x.....` | `....X..x.x..X...` | `x.x.x.x.x.x.x.x.` |
| Stutter | 92 | 35 | `x..x..x..x....x.` | `....X.....x.X..x` | `xxxxxxxxxxxxxxxx` |
| Low Ride | 88 | 25 | `x......xx.......` | `....X.......X...` | `x.xxx.xxx.xxx.Ox` |
| Two Step | 100 | 15 | `x.x...x..x..x...` | `....X.......X...` | `xxxxxxxxxxxxxxxx` |
| Half Grease | 76 | 40 | `x.........x.....` | `........X.......` | `xxxxxxxxxxxxxxxx` |
| Lean | 84 | 30 | `x..x....x.x....x` | `....X.......X...` | `x.x.x.x.x.x.xOx.` |

A preset sets pattern, bpm and swing. It does not change intensity, ghost or fill.

---

## 8. Controls and keys

- BPM 60–140, intensity, swing, ghost amount, fill every (off / 4 / 8), play/stop, fill button, preset select, copy link.
- A cell click cycles off → hit → accent/open → off.
- **Space** toggles play. Skip it when focus is on a button, input or select, so it does not toggle twice.
- **F** queues a fill. Skip it when a modifier is held, so Cmd/Ctrl+F still opens browser search.
- Use `aria-pressed` on cells, a label on each slider, and a visible focus style. With reduced motion, the playhead moves without animation.

---

## 9. Tests (Vitest, node)

- **groove.test.ts**
  - The same (pattern, settings, seed, bar) gives an equal result. A different bar gives a different result.
  - The micro-timing sign: the median kick offset is < 0, the backbeat snare offset is > 0, and every offset is within ±20 ms (with swing 0).
  - Swing 0 → odd-step hihat offset ≈ micro-timing only. Swing 1 → +stepDur/3.
  - Hihat quarter velocity > `e`/`a` velocity on average over 50 bars.
  - Ghosts: ghost = 0 → no added snare hits. Ghost = 1 → ≥ 1 per bar. Never on 4 or 12. Velocity ≤ 0.3.
  - Variation keeps the anchors (kick 0, snare 4/12) over 200 bars. The share of mutated bars is between 5 % and 45 %.
  - Fill: steps 0–7 are the same as in the non-fill render. The last beats have more snare hits than the groove.
  - Intensity 0 vs 1: the velocity spread is larger at 1.
- **clock.test.ts**
  - `due` returns the right steps across a bar rollover.
  - `retime` keeps the next step's time when the BPM changes.
  - `isFillBar` for fillEvery 0/4/8 and manual.
  - stepDur(120) = 0.125.
- **state.test.ts**
  - encode → decode round-trip for random valid states.
  - Rejects: a wrong length, a bad character, version 2, cell 3, bpm 200, a bad checksum, an empty hash.
  - `migrate` with garbage, null, `{v: 99}` → null.
  - `validate` checks the array lengths.
- **presets.test.ts**: every preset parses to 3 × 16 cells and round-trips through the URL.

---

## 10. npm scripts

```json
"dev": "next dev",
"build": "next build",
"lint": "eslint .",
"typecheck": "tsc --noEmit",
"test": "vitest run",
"check": "npm run lint && npm run typecheck && npm run test && npm run build"
```

`next build` writes `out/`.

---

## 11. GitHub Actions

**ci.yml**
- Triggers: `push` and `pull_request`.
- Steps: checkout, setup-node 22 with `cache: npm`, `npm ci`, `npm run check`.

**deploy.yml**
- Triggers: `push` to main and `workflow_dispatch`.
- Permissions: `contents: read`, `pages: write`, `id-token: write`. Concurrency group `pages`.
- Job `build`:
  1. checkout, setup-node, `npm ci`;
  2. `actions/configure-pages` (id `pages`);
  3. `npm run check` with `NEXT_PUBLIC_BASE_PATH: ${{ steps.pages.outputs.base_path }}`;
  4. `actions/upload-pages-artifact` with `path: out`.
- Job `deploy`: `needs: build`, environment `github-pages`, `actions/deploy-pages`.

`main` has no protection, so deploy runs the checks again. Pages from Actions does not run Jekyll, so `_next/` works without `.nojekyll`.

---

## 12. Risks

1. **Realism of synthesis.** This is the biggest risk. Hats and the snare can sound electronic. Plan time to tune by ear, and keep "path C (self-recorded kit)" open.
2. **iOS mute switch** silences Web Audio. A known workaround plays a silent `<audio>` element. Leave it out at first and note it.
3. **Autoplay.** The AudioContext must be created or resumed inside the click or keydown handler.
4. **Background tabs.** The Worker tick helps. If the tab is frozen (mobile), playback stops. This is acceptable.
5. **Next static export:** the basePath must match the Pages path, and localStorage is only safe in effects. Test with `npx serve out` under a sub-path before the first deploy.
6. **CPU on low-end phones.** About 40 hits per bar × 6–10 nodes each is fine on desktop. If it glitches, use approach B (pre-render) with the same voice code.
7. **`cancelAndHoldAtTime`** is missing in Firefox. Use the fallback path.

---

## 13. Ordered steps for the coder

1. `git init` and connect the remote (see open question 1). Scaffold Next with TypeScript, App Router, ESLint and no Tailwind (`create-next-app`, the visual choice comes later). Add Vitest. Set the tsconfig to strict + `noUncheckedIndexedAccess`.
2. `next.config.ts` for static export with basePath/assetPrefix from env. Check `npm run build` → `out/`.
3. `src/engine/groove.ts` (types, rng, renderBar) + `groove.test.ts`, test first.
4. `src/engine/clock.ts` + `clock.test.ts`.
5. `src/engine/presets.ts` + test.
6. `src/state.ts` + `state.test.ts`.
7. `src/audio/kit.ts`: voices + master bus. Check by ear with a temporary button that plays each voice at v = 0.2/0.6/1.0, then remove it.
8. `src/audio/player.ts`: Worker tick, look-ahead loop, start/stop/update/requestFill/playhead.
9. `src/app/Drummer.tsx`: state, load order, debounced save + hash, controls, keys, playhead. Keep the layout neutral until the visual direction is chosen.
10. ESLint rule that keeps `src/engine/**` free of DOM and audio.
11. `.github/workflows/ci.yml` and `deploy.yml`. Set repo Settings → Pages → Source to "GitHub Actions".
12. Run `npm run check`. Test `out/` locally under a sub-path. Listen at 60, 96 and 140 BPM with fills on 4 and with a manual fill.

---

## 14. Open questions

1. Which repo? The working dir `funky-drummer-2` is not a git repo. Is the target `fleidloff/funky-drummer` (public, Pages path `/funky-drummer`)?
2. Cell states: is 3 states (off / hit / accent, with hihat accent = open) OK, or do you want plain on/off with only automatic accents?
3. Fills with only kick, snare and hihat are authentic for snare-led 60s funk, but simple. Add two tom voices and a crash on the downbeat after a fill (not in the matrix, about 40 lines)?
4. Does anyone have a real kit to record (approach C) later, or is synthesis final?

---

## 15. Answers to open questions (team lead)

1. Local repo only: `git init`, no remote, no push. Pages basePath comes from env (`NEXT_PUBLIC_BASE_PATH`); deploy.yml takes it from `actions/configure-pages`.
2. Cells have 3 states: off / hit / accent. On the hihat row, state 2 = open hat. Hihat accents are automatic, by position.
3. Yes: add a rack tom and a floor tom voice for fills (not in the matrix), and an optional crash on the downbeat after a fill. Keep it small.
4. Synthesis is final for this release.
5. Manual fill timing: the fill goes into the CURRENT bar if its first fill step has not been scheduled yet; otherwise into the next bar.
6. UI follows docs/design/DECISION.md (direction 1, studio, user decision, with the listed borrowings).

---

## 16. Binding amendments after devil's-advocate review (team lead)

Apply ALL fixes for objections 1-7 in the review below. Where §16 and earlier sections disagree, §16 wins. Lead decisions on the open points:
- Humanizer: correlated drift `drift(seed, absoluteStep)` (smooth value noise, about ±8 ms, period 1-2 beats) plus the per-instrument offsets; slight push across fill beats. Clamp total to ±25 ms.
- Ghosts: one ghost figure per seed and 4-bar phrase, 0-1 ghost added or dropped per bar, probability capped at 0.9. Ghost loudness is set in dB below the backbeat AFTER intensity mapping, so ghosts stay audible.
- Velocity: `v = cellBase(cell) × positionWeight(instrument, step) + noise`. User accents are kept.
- RNG: one stream per stage, `rng(seed, bar, stage)`.
- Fills: pure `fillStart(seed, bar, intensity): 8 | 12`. Manual fill goes in the CURRENT bar when `nextStep <= fillStart`, otherwise in the next bar. Variation still applies before the fill start. Types: `Instrument` (pattern rows) vs `Voice = Instrument | 'tomHi' | 'tomLo' | 'crash'`; `BarContext.prevFill` for the crash on beat 1 after a fill. Keep toms (small) and the crash.
- Hihat voice: noise through 2-3 resonant bandpasses plus a short stick transient; metallic squares only at a low mix.
- Scheduler: re-anchor after gaps (sleep/frozen tab), never a burst. `navigator.audioSession.type = 'playback'` when supported. Handle `ctx.onstatechange` (interrupted/suspended). Stop terminates the tick and clears choke state.
- Cut: per-hit random pitch wobble. Keep the small generated room reverb (low send).
- Grid a11y: one tab stop with roving tabindex, arrows/Home/End, stable names like "Snare, step 5: accent", changes announced in a `role="status"` region, no focus on mouse down, Space plays/stops unless focus is on a button that Space activates.
- Prefs that are not part of the groove (e.g. freeze playhead) go in a separate `funky-drummer:prefs` key, not the URL.
- Presets: 6, using the studio design names (Back Stairs, Hot Comb, Lino Floor, Payday, Third Shift, Sticky Fader) with original patterns. UI follows direction 1, studio (user decision, see docs/design/DECISION.md).
- Typecheck works in a fresh checkout (`next typegen && tsc --noEmit` or commit `next-env.d.ts`). Icons via `app/icon.*` so basePath applies.
- Player exposes the current bar's rendered hits (with a ghost flag) for the "(•)" marks.

### Review text
## Top 3 objections (ranked by impact)

### 1. The "human" model is a drum-machine humanizer. It will not sound like a drummer.
**Claim.** All variation is independent per hit or per bar. Fixed offsets + tiny white noise is what an MPC "humanize" knob does.
**Evidence.**
- ARCHITECTURE.md:112-117: timing noise is triangular ±3 ms (SD ≈ 1.2 ms). Listeners do not hear that. Recorded drummers deviate in the 5–15 ms range, and the deviation drifts slowly (it is correlated), it is not white.
- ARCHITECTURE.md:109: ghosts are rolled fresh each bar. At ghost = 1 and intensity = 1 the probability is `1.5·W`, so above 1 for every weighted step: 7 ghosts in every bar, a constant roll. Real funk ghost figures repeat bar to bar and change a little.
- ARCHITECTURE.md:97: variation is also rolled fresh each bar, with no link to phrase position.
- Velocity contradiction (ARCHITECTURE.md:109 vs :119 vs :267): ghosts are 0.12–0.30, then intensity mapping runs. Intensity 0: v = 0.30 → 0.38, so the test "ghost velocity ≤ 0.3" fails. Intensity 1: v = 0.12 → −0.03 → clamped to 0, so the quietest ghosts are silent. v = 0.2 → 0.08 → about −28 dB in the 30 dB map: not audible on a phone speaker.
- ARCHITECTURE.md:111 vs :96: "velocity shape by position" does not say whether it multiplies or replaces the cell accent. If it replaces it, user accents are lost.
- ARCHITECTURE.md:166: the hihat is the classic 808 six-square recipe. The hihat plays 16 times a bar, so it sets the "machine" impression more than any other voice.
**Fix.**
- Timing: add a pure, stateless drift `drift(seed, absoluteStep)` from smooth value noise (amplitude about ±8 ms, period 1–2 beats), plus a small push (+2–4 % tempo feel, i.e. negative offsets growing) across fill beats. It depends only on (seed, absolute step), so the determinism rule (:92) still holds.
- Ghosts: pick one ghost figure per seed (and per 4-bar phrase). Each bar plays that figure, with 0–1 ghost added or dropped. Cap the probability at 0.9.
- Variation: weight it by phrase position (low in bar 1 of a phrase, higher in the bar before a fill).
- Velocity: define one formula: `v = cellBase(cell) × positionWeight(instrument, step) + noise`. Apply the intensity mapping to non-ghost hits only. Set ghosts in dB after mapping (for example −20 to −12 dB below the backbeat), so they stay audible at every intensity. Fix the test to match.
- Hihat: use noise through 2–3 resonant bandpasses + a short stick transient, with brightness from velocity. Keep the six squares at a low mix, or drop them.
**What changes my mind:** a blind A/B on phone speakers where listeners cannot tell the plan's model from a correlated-drift model.

### 2. Fill design contradicts itself and the API cannot carry §15 decisions.
**Claim.** The engine rules, the test and the lead decisions cannot all be true.
**Evidence.**
- ARCHITECTURE.md:97 "variation only if not a fill bar" + one shared RNG stream per bar (:89) → in a fill bar, steps 0–7 lose their mutations and ghost draws shift. Then the test at :269 "steps 0–7 are the same as in the non-fill render" fails whenever the plain bar had a mutation in 0–7.
- §15.5 (:364) puts a manual fill into the CURRENT bar if its first step is not scheduled yet. But fill length (1 or 2 beats) is chosen by RNG inside `renderBar` (:103), so the player cannot know the first fill step without a trial render. §4 (:144) still says "next bar". The coder gets two opposite rules.
- §15.3 (:362) adds toms and a crash. `Instrument` (:66) is also the key of `Pattern` (:68), so adding `'tom'` to `Instrument` forces tom rows into the pattern, the URL format and validation. `BarContext` (:86) has no "previous bar was a fill" flag, so the crash after a manual fill cannot be decided by a pure `renderBar`.
**Fix.**
- Use one RNG stream per stage: `rng(seed, bar, stage)`. Then fill, ghosts and variation do not shift each other.
- Keep variation on fill bars, but limit it to steps before the fill start.
- Export a pure `fillStart(seed, bar, intensity): 8 | 12`. The player compares it with `nextStep` (rule §15.5). Delete the "next bar" text in §4.
- Split types: `Instrument` (pattern rows) and `Voice = Instrument | 'tomHi' | 'tomLo' | 'crash'` (hits). Add `prevFill: boolean` to `BarContext`.
- Add tests: manual fill at nextStep 6 lands in this bar; at nextStep 13 lands next bar; crash only after a fill bar.
**What changes my mind:** a written fill rule where §4, §15.5, :97 and :269 agree.

### 3. The scheduler fails on real phones and after sleep.
**Claim.** The loop handles the happy path only.
**Evidence.**
- ARCHITECTURE.md:131/:140: `due()` returns every step with `stepTime < horizon`, and each is scheduled at `max(t, currentTime)`. After laptop sleep, a frozen tab, or an iOS audio interruption, `currentTime` can be far ahead of the clock. Then hundreds of missed steps are scheduled at the same instant: one loud burst.
- ARCHITECTURE.md:323 leaves the iOS mute switch "out at first". With the ringer switch on silent, Web Audio is muted on iPhone. For many phone users the app plays nothing. The goal says "phone" and "finished".
- iOS sets `ctx.state` to `'interrupted'` (call, Siri, lock). The plan has no `statechange` handling, so after the interruption the app shows "running" with no sound.
- Stop (:146) does not say to stop the Worker or reset the open-hat choke memory in `kit.ts` (:169) between sessions.
**Fix.**
- In `due()`: if `stepTime(nextStep) < currentTime − stepDur`, re-anchor the clock to the next step after now and drop the missed steps. Add a clock test for a 5 s gap.
- Set `navigator.audioSession.type = 'playback'` when supported (Safari 16.4+). It is one line and fixes the mute switch. Keep the silent `<audio>` fallback only if testing shows it is needed.
- Listen to `ctx.onstatechange`: on `interrupted`/`suspended` while playing, show stopped or call `resume()` on the next gesture, then re-anchor.
- Stop: terminate the Worker tick (or pause it), clear the choke state.
**What changes my mind:** a manual test on an iPhone with the silent switch on, and a 60 s sleep/resume test, both passing with the plan as written.

## Further objections (lower impact, short)

4. **48-cell grid accessibility.** Each cap is a native button (direction-3:77): 48 tab stops (96 key presses to cross the matrix). §8 (:256) uses `aria-pressed`, which is two-state; the cell has three states. A changed accessible name on the focused button is not announced reliably (VoiceOver). Space (:254) is skipped on buttons, but a mouse click focuses the cell in Chrome/Firefox, so after one cell click Space edits the pattern instead of playing. Space is also skipped on range inputs, which do not use Space.
   **Fix:** one tab stop for the matrix (roving tabindex; arrows, Home/End, Up/Down between rows). Stable name "Snare, step 5", state in the name suffix and announced via the existing `role="status"` line on change. Do not focus cells on pointer down (`preventDefault` on mousedown). Let Space play/stop when focus is on a range input.
5. **State v1 is already incomplete.** The design needs a "freeze playhead" setting (direction-3:73), and maybe a manual theme. `AppState` (:178) has neither, which forces a v2 migration at once. **Fix:** a separate `funky-drummer:prefs` key, not in the URL. Also: §7 has 7 presets with other names; the design has 6 keys (3 × 2) and new names. Pick 6 and use the design names.
6. **Build order in CI.** `check` runs `tsc --noEmit` before `next build` (:293). In a fresh checkout `next-env.d.ts` and `.next/types` are missing (create-next-app gitignores the first). **Fix:** `"typecheck": "next typegen && tsc --noEmit"`, or commit `next-env.d.ts`. Also: `next/font/google` needs network at build time (fine on GitHub, fails offline). Use `app/icon.*` files, not `metadata.icons` with absolute paths, so the basePath is applied.
7. **Ghost "(•)" marks need data the player does not give.** `createPlayer()` (:53) exposes only `currentStep`. **Fix:** expose the rendered hits of the current bar (or the playhead queue entries with a `ghost` flag).

## Scope that can be cut
- Room convolver with generated IR (:171): the tanh + compressor bus is enough for v1.
- Per-hit ±1.5 % random pitch (:170): real drums do not change pitch per hit; it sounds like tuning wobble.
- Toms + crash (§15.3): the largest optional item; if kept, keep only the crash.
- Seven-segment SVG digits, phrase lamp ring, title pulse: decoration; build after the core works.
- The 7th preset.

## Steelman
Synthesis with velocity-driven timbre, a deterministic per-bar render and a Worker look-ahead loop is the smallest design that can be tested in node and edited live without glitches. All objections above are changes inside the same files and API shape, not a different architecture.

