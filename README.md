# Hover Racing

A futuristic hover-car racing career simulator that runs in the browser (TypeScript, Three.js, Vite).

## Run it
`npm ci && npm test && npm run build`, then publish `dist/hover.html` with `dist/app.js` (the project uses a claude.ai artifact).
Status, decisions and the resume point live in the claude.ai project's development record (`claude/development_record.md`).
Active branch: `development`.

## Layout
- `src/core` career data, builds, stats, saves, adaptive difficulty
- `src/world` the persistent sporting world: config (all leagues, calendar, terms and points are data), teams and drivers, seasons, standings, world events and the one `advance` function that moves the player's season forward (pure, no clock)
- `src/race` deterministic 60 Hz sim, AI, track, circuits, and the race scene (`view.ts`, `venue.ts`, `scatter.ts`)
- `src/art` toon/outline pipeline, car, workshop, mechanic, brand system (`brands.ts`), shared tokens
- `src/app` page wiring, race screen, audio, input, saves; `src/page.html` is the UI
- `test` unit and simulation tests (`npm test`, about 4 minutes)

## Rules the code keeps
- The sim knows nothing about graphics; visuals read car state and `r.events` only.
- Race state is never saved; saving happens outside races.
- Circuit looks are chosen per track by `identity` in `src/race/view.ts` (prestige, urban, remote). `?venue=remote` in the page address previews another look for testing.

## Known visual gaps (deferred, see the development record)
Boost trails for assisted cars, billboard-sprite vegetation, per-circuit venue design beyond the Kestrel Ridge benchmark, pit lane is visual only until pit logic exists, motion and frame rate verified only on the owner's machine.
