# Pit-lane scene experiment

## What this is
A deliberately isolated visual experiment for the Hover Car Game. It does not replace or edit the current pit-lane scene.

## Files
- `src/art/pits_experiment.ts` — new experimental builder.
- `src/art/pits.ts` — unchanged; used as the existing visual foundation.

## How it works
`buildPitLaneExperiment(k)` first calls the current `buildPits(k)`, then adds a stronger garage-apron focal area, a shallow service canopy, equipment clusters, wheel stacks, a pit board, and two crew figures using the existing character rig.

It accepts the same `WingCtx` as `buildPits`, so it is designed to be a drop-in alternative at the point where the diorama currently constructs the circuit environment. It returns an object with an optional `update(t)` method for the two crew figures.

## Integration is intentionally not performed here
No imports, scene selection, camera settings, animation loops, or existing source files are changed. Claude should:
1. Review the experimental builder and check its geometry against the current scene bounds.
2. Temporarily change the diorama's circuit environment builder from `buildPits` to `buildPitLaneExperiment` on a local/integration branch.
3. If using the crew animation, retain the returned object and call its `update(t)` from the existing scene update loop.
4. Run `npm run build` and the relevant tests.
5. Visually inspect the result in-game, adjust positioning/overlap, and decide whether to merge or discard the experiment.

## Safety
This branch is based on `development`. It does not touch `main`, `development`, or `playtest`. The original `pits.ts` is not modified.
