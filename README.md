# Funky Drummer

A web app that plays an endless, humanized late-60s funk drum groove. You edit a 16-step pattern for kick, snare and hi-hat, set tempo, intensity, swing and ghost notes, and keep your own grooves. The kit is synthesized with Web Audio, so there are no sample files.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Generate Next.js route types, then run `tsc --noEmit`. |
| `npm run test` | Run the Vitest unit tests. |
| `npm run build` | Build the static site into `out/`. |
| `npm run check` | Run lint, typecheck, test and build. |

## Deploy to GitHub Pages

Set Settings > Pages > Source to "GitHub Actions" once.
The deploy workflow takes `NEXT_PUBLIC_BASE_PATH` from `actions/configure-pages`.
