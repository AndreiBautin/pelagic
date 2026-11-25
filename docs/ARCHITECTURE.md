# Architecture

Browser-only modules. `src/main.ts` composes platform, simulation, renderer and controls. The dependency direction is enforced by ESLint, with planted violations in `scripts/check-boundaries.mjs`.

## One interaction, end to end

`index.html` loads `src/main.ts`. The composition root parses device settings through `src/platform/config.ts`, creates a `Creature` with seeded randomness, creates `OceanScene`, then connects `src/ui/controls.ts`.

A click on the canvas enters `controls.ts`. `OceanScene.pointAt` in `src/render/scene.ts` projects the pointer onto a camera-facing plane. `Creature.pulse` in `src/simulation/creature.ts` records a bounded ripple with an explicit simulation timestamp. `src/platform/runtime.ts` supplies animation-frame deltas; `Creature.advance` consumes them in fixed 1/90-second steps, with a 100 ms catch-up cap. When a spherical ripple reaches the moving body, the simulation records a response time. The renderer feeds its age into `src/render/shaders.ts`, where a bright band travels over the bell and down the tentacles. A screen-facing ring visualizes the expanding disturbance. Optional audio is handled separately by `src/platform/audio.ts`.

Tentacles use damped Verlet integration, injected time, and six distance-constraint sweeps per step. Their roots follow the contracting bell exactly. `OceanScene.updateFilaments` creates tapered tube surfaces and ruffled central ribbons from those chains; curl on the broad oral arms is artistic surface animation layered over the simulated centerline. The bell is a parametric spherical cap with a scalloped margin, two translucent surfaces and visible internal anatomy. Canals, tissue detail and pulse bands are shader functions. Three.js provides WebGL resource management, orbit controls, HDR bloom and output tone mapping; the anatomy, shaders and simulation are authored here.

`src/simulation/quality.ts` measures sustained frame times, ignores startup and long hidden-tab stalls, and adjusts render resolution with a bounded floor and device ceiling. High detail and low power override that controller. Hidden tabs stop advancing simulation; page-cache restoration preserves the scene. There is no data model, storage, server or authentication layer because this encounter needs none.
