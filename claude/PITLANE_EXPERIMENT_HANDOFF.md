# Pit-lane scene experiment handoff

**Canonical design brief:** [`PITLANE_VISUAL_BRIEF.md`](../PITLANE_VISUAL_BRIEF.md)

Read the canonical brief before doing any pit-lane visual work. It contains the purpose, reference-image location, visual rules, technical orientation, branch safety rules, rejected approaches and continuity process.

## Important current status

This is an isolated visual workshop on `pitlane-scene-experiment`. The user wants an independent ChatGPT-created pit-lane environment inspired by the original ChatGPT-generated concept image from an earlier project conversation.

The user has rejected the current experimental scene as visually unsuccessful. It is disposable prior work, not a design foundation.

The original concept image is not yet in the repository. The user plans to add it at:

`references/pitlane-concept.png`

**Do not build another scene until that image has been added and actually inspected.** Do not substitute Claude's existing pit-lane layout, a generic pit lane, or invented details for the reference.

## Technical orientation

The project uses TypeScript and Three.js. Previously identified files include:

- `src/art/diorama.ts` — scene/environment construction and switching.
- `src/art/pits.ts` — Claude's existing pit-lane environment; technical interface reference only, not a visual base.
- `src/art/wing.ts` — facility/environment context and `WingCtx`.
- `src/art/figure.ts` — character rig.
- `src/art/life.ts` — character animation.
- `src/art/toon.ts` — toon shading and outlines.
- `src/art/kit.ts` — shared geometry helpers.
- `src/art/site.ts` — facility exterior/context.

Re-open current source before relying on any API details.

## Branch safety

- Work only on `pitlane-scene-experiment` unless the user explicitly authorises otherwise.
- Do not modify `development`, `main`, or `playtest`.
- Do not merge or port work into the main game without the user's approval.
- The experimental branch has its own deployment workflow. The public Pages destination is shared, so deploying the experiment can temporarily replace the public site's displayed build; this does not modify the `playtest` branch.
