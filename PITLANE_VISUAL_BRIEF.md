# Pit-lane visual experiment — source of truth

> **Read this document before doing any further pit-lane visual work.**
>
> The original concept image is the primary visual target. It is not currently committed to this branch. The user will add it at `references/pitlane-concept.png` (or update the path below if they choose another filename). Until that image is present and has actually been inspected, do not claim to be matching it and do not build another speculative scene.

## Purpose

This branch, `pitlane-scene-experiment`, is a disposable visual workshop for developing an alternative 3D pit-lane environment for Hover Car Game.

The goal is for ChatGPT to create its own implementation inspired by the original ChatGPT-generated pit-lane concept image from the earlier project conversation. This is **not** an exercise in decorating, extending, or reinterpreting Claude's existing pit-lane scene.

The user has explicitly rejected the current independent experiment as visually unsuccessful. Treat the current `src/art/pits_experiment.ts` as disposable prior work, not as a design foundation or something that must be preserved.

## Visual reference

- **Primary reference (to be added by user):** `references/pitlane-concept.png`
- **Reference status:** pending. The image has not yet been recovered into this repository.
- **Required process once added:** open and inspect the actual image before making design decisions. Record concrete observations below, based on what is visibly present. Do not fill this section with guesses beforehand.

### Observations from the actual reference

The image has been inspected. It is a wide, elevated three-quarter/isometric view of a busy, premium race-team paddock. Game UI overlays in the screenshot are not part of the 3D scene.

- **Composition:** A large central Raven Motorsport garage dominates, viewed from above and slightly in front. The apron fills most of the view; the pit lane crosses the foreground/right, with neighbouring teams and grandstands receding behind.
- **Architecture:** A substantial multi-level team facility with a broad dark fascia, vivid orange panels, upper deck/roofline, railings, equipment rooms and visible structural depth. The garage is open to the apron, not a flat façade.
- **Working area:** A broad tiled/concrete apron transitions clearly to the trackside pit lane. Tool cabinets, carts, barriers, tyre stacks, screens and service stations form purposeful clusters and lanes.
- **Car:** One large, highly visible hovercar is the focal object, positioned on the apron directly outside the open garage with clear space around its silhouette.
- **Staff:** Numerous team members perform varied tasks: working around the car, consulting equipment, moving between stations, talking in pairs and monitoring the pit lane. Activity is organised, not random crowd clutter.
- **Venue:** A neighbouring garage with its own identity and awning sits to the right; grandstands, spectators, track infrastructure, flags, lighting masts and distant structures establish a race-weekend setting.
- **Palette and atmosphere:** Bright warm daylight and strong graphic contrast. Black/charcoal and vivid orange team identity balanced by cool concrete, steel and blue-grey shadows. Rich illustrated/comic-book finish with crisp outlines, layered detail and warm highlights.
- **Camera and hierarchy:** Fixed elevated three-quarter view, wide enough to include the team facility, apron, pit lane and venue. Garage branding and hovercar first; working apron and staff second; pit lane and wider event context third.
- **Recognisable details:** Large team crest/signage and garage number; orange-and-black architecture; deep open garage interior; hero hovercar; orderly equipment clusters; canopy areas; tyre stacks; trackside pit-wall desks and monitors; neighbouring team and grandstand.

Game and art-direction context

The wider game is a management simulation. The 3D racing experience is its visual hook, but pit-lane and other management environments are one part of a larger game.

Known project-wide visual direction:
- Stylised low-poly / cel-shaded 3D.
- Bold, readable shapes and silhouettes; graphic, illustrated character rather than photorealistic rendering.
- Strong form and visual hierarchy; avoid generic primitive clutter.
- Management environments should read as composed, fixed-camera dioramas / cutaways rather than free-roaming levels.
- The scene should feel like a functioning racing operation, with purposeful environmental storytelling and activity.
- Existing toon shading and outline infrastructure should be reused where appropriate rather than replaced casually.

These are broad project constraints, **not a substitute for the missing reference image**. The reference image takes priority for the specific pit-lane composition, mood and design language, provided it can be implemented within the game's technical constraints.

## Non-negotiable design rules

1. **Reference first.** Inspect the actual concept image before designing or coding the next version.
2. **Independent composition.** Do not use Claude's existing `buildPits()` scene as the visual base. Do not simply add props, a canopy, mechanics, or equipment to it and call that a new interpretation.
3. **Match the image's visual idea, not every pixel.** The target is a simplified, game-compatible 3D scene that captures the reference's composition, atmosphere, architecture and visual identity. It is not a pixel-perfect replica.
4. **Focal hierarchy matters.** Every major object must support the composition. Avoid scattering generic props and characters just to make the scene look busy.
5. **Operational life should feel intentional.** Staff, tools, vehicles and venue details should communicate a believable racing operation, not become visual noise.
6. **Use the existing game systems.** Fit the scene into the current Three.js / TypeScript art architecture, shared geometry helpers, character rig, animation/update conventions, scene bounds and toon rendering. Inspect the current code before implementing.
7. **Keep it isolated.** Work only on `pitlane-scene-experiment` unless the user explicitly authorises another branch. Do not alter `development`, `main`, or `playtest`.
8. **Do not promote without approval.** A successful build is not proof of visual success. The user must see and approve the result before anything is merged or ported into the main development work.

## Technical orientation

The project uses TypeScript and Three.js. Previously identified relevant files include:

- `src/art/diorama.ts` — scene/environment construction and switching.
- `src/art/pits.ts` — Claude's existing pit-lane environment; reference for technical interfaces only, not for visual composition.
- `src/art/wing.ts` — facility/environment context and `WingCtx`.
- `src/art/figure.ts` — character rig and mechanic creation.
- `src/art/life.ts` — character animation.
- `src/art/toon.ts` — toon shading and outlines.
- `src/art/kit.ts` — shared geometry helpers.
- `src/art/site.ts` — facility exterior/context.

These filenames and responsibilities are orientation from earlier inspection, not permission to assume APIs remain unchanged. Re-open the current branch files before coding.

## Current experiment status

- Branch: `pitlane-scene-experiment`
- Baseline: created from `development`.
- Current experimental implementation: `src/art/pits_experiment.ts`.
- Current implementation status: user has rejected its visual result. It is disposable and should not constrain the next attempt.
- The branch has its own experimental GitHub Pages workflow. Do not modify the existing `playtest` deployment workflow.
- The public GitHub Pages site is shared: deploying this branch can temporarily replace what the public URL displays. The `playtest` branch itself remains separate.
- No changes from this experiment are approved for `development`.

## Working method for future chats / agents

At the start of any new chat or coding session:

1. Read this file.
2. Check whether `references/pitlane-concept.png` exists on this branch.
3. If it exists, inspect the actual image before proceeding. If it does not, stop visual implementation and ask the user to add the reference; do not improvise another design.
4. Inspect the current experimental source and the relevant game interfaces.
5. State the visual interpretation in a short, concrete plan tied to visible features in the reference.
6. Build a small first pass that prioritises the reference's composition and major forms over decorative detail.
7. Build and deploy only when useful; then assess the rendered result against the reference and user feedback.
8. Record meaningful design decisions, rejected approaches and current status in this document so context survives chat changes.

### Continuity rule

This repository brief is the durable project memory for this experiment. Chat history is supplementary. If chat recollection conflicts with this file or the actual reference image, use the actual image and the user's latest explicit direction.

## Decision log

### Rejected approach — overlay on Claude's original pit lane

The first experiment called Claude's existing `buildPits()` and layered props and crew onto it. The user clarified that this was not the requested task: they wanted an independent ChatGPT-created interpretation of the original ChatGPT concept image.

### Rejected approach — speculative independent primitive scene

A subsequent attempt created a new garage row, canopy, hovercar, mechanics, equipment stations, pit wall and timing screens without access to the original concept image. The user found this result very poor. Do not repeat this approach or treat those invented elements as requirements.

### Current next step

Wait for the user to add the original concept image at `references/pitlane-concept.png`. Then inspect it and update the observations section before writing another scene.
