# Architecture

This is a client-only visual experience. Browser-free `simulation/` owns the
organism's bounded motion; `render/` consumes its state; `ui/` binds controls.
There is no account. The browser stores the last swim snapshot, and the swim worker is the only network API. ESLint
and planted violations enforce module direction and ambient-service rules.

## One frame and interaction, end to end

1. `index.html` supplies the portfolio's #030907 background and a render-blocking
   stylesheet link. Navigation never waits for graphics. `src/main.ts` wires
   `ui/portfolio.ts` before renderer startup. Only exact HTTP loopback port 4392
   returns to port 4357; other origins use the published portfolio's #pelagic.
   `ui/portfolio.ts` fades the scene for 220ms before an ordinary same-tab
   return, navigating after a bounded 240ms. Modified clicks, downloads and
   reduced motion keep native link behavior. Page-cache restoration clears
   the departure state. The real href remains usable without this enhancement.
2. `main.ts` parses settings through `platform/config.ts`, creates `Creature`
   with a seeded random function, 64 marginal plus four oral chains, and a
   hero breadth of 1.32, then
   creates `render/scene.ts`'s `OceanScene`. The historical class name remains;
   the active scene contains the jellyfish, one manta and one hammerhead in
   open water. No aquarium or generic population controller is active.
3. `OceanScene` composes `render/jellyfish-bell.ts` and
   `render/jellyfish-filaments.ts`. They share time, pulse age, glow, tint and
   pixel-ratio uniforms. The bell root follows the actual creature position
   and contraction. Filaments consume the constrained chains in world space;
   decorative folds and light do not replace their physical centerlines.
   Breadth belongs to `Creature.scale`: the bell's world transform and the
   physical anchor coordinates receive exactly the same width and contraction.
   Historical creatures keep the default breadth of one.
   `jellyfish-bloom-geometry.ts` samples 20,000 seeded bell points from those
   same local surfaces and tissue depth. `jellyfish-bloom.ts` adds one additive
   draw; its shaders use the shared simulation clock and pulse age, with no
   second animation loop. Resize supplies CSS viewport height and pixel ratio
   together for world-sized splats. Bell tissue remains a quieter transparent
   layer beneath the particulate silhouette.
4. `platform/runtime.ts` supplies frame deltas. `Creature.advance` performs
   fixed 1/90-second Verlet integration and six constraint sweeps per step,
   with a 100ms catch-up cap. Roots follow `Creature.anchor` exactly. The
   renderer updates preallocated appendage buffers, then renders through a
   restrained HDR bloom pass, Three.js OutputPass and display-space FXAA.
   Frame/orientation records are also reused, avoiding per-sample object churn.
   Hidden tabs stop work.
   The appendage renderer also interpolates 12,224 seeded light motes along the
   actual chain segments. Point splats use circular soft coverage and compensate
   minimum pixel size by area; malformed segments are hidden with zero gain.
   Gain buffers upload only when that visibility changes, while moving positions
   continue to update in place.
   `simulation/open-water.ts` samples exactly two authored paths from that same
   absolute time and the jellyfish's center. It retains preallocated pose records
   and computes their tangent headings, banking and offset depth. The routes
   keep animal origins separated over a complete loop; this is choreography,
   not rigid-body collision or marine behavior.
   `render/open-water.ts` applies one uniform world scale and maps each model's
   local +Z onto the tangent before banking about that axis. It then owns
   `MantaRay` (`render/manta.ts`) and `Hammerhead` (`render/hammerhead.ts`),
   constructed by the scene, under a common group. Model updates articulate
   only local wings/tail; they never change their root transforms or run a loop.
   Three isolated seeded streams keep each model's construction and path phase
   independent of the other model's buffer/detail changes.
   The manta now carries 36,000 seeded points sampled by
   `manta-spectral-geometry.ts` through its real disc thickness and appendages.
   `manta-spectral-shaders.ts` shares the tissue's wing and tail deformation
   chunks, so the light stays attached. Four draws contain 62,497 vertices.
   `hammerhead-spectral.ts` samples 32,000 barycentric points from the actual
   triangles and replays them against the articulated mesh in reused buffers.
   Its two draws combine faint absorbing tissue and additive light. Both use
   world scale, projection, viewport height and pixel ratio for point sizing.
   The adapter applies scales 1.05 and 1.45 respectively, expanded separated
   paths and aspect-aware framing. These main dimensions match/exceed the
   jellyfish's rest height; apparent size still changes with depth and pose.
5. OrbitControls owns both left/right drag and wheel/pinch. `ui/input.ts`
   listens beside it without capturing pointers or preventing default. One
   still primary contact can pulse; drags, chords, a second contact, cancel,
   blur and hiding forfeit that click. Hover guides the bounded attraction
   target. The legacy optional ocean input seam stays tested but is not used
   by the active composition.
6. `Creature.pulse` records a bounded ripple with explicit simulation time.
   Arrival records a response timestamp; shared pulse age drives traveling
   bell and appendage light. Light pulse and Space use the same command.

The first successful render adds `body.ready`, revealing the canvas in 520ms;
reduced motion removes that transition and starts gentle simulation. No start
screen or automatic camera orbit is introduced. `simulation/quality.ts`
adjusts resolution only after sustained frame measurements, with a bounded
floor and device ceiling; High detail and Low power explicitly override it.

## Background, geometry and lifetime

`render/backdrop.ts` solves a pre-tone linear color for the existing Three.js
ACES fit. Both clear color and `scene.background` use it: the latter forces
the background clear inside the active HDR target, avoiding the stale
display-encoded clear found during native acceptance. Bloom close to luminous
tissue is intentional; the empty field matches the portfolio.

Bell and appendage detail is procedural geometry and authored shaders. Root
scene composition owns framing, shared uniforms and postprocessing. GPU buffers
are bounded; no model component starts a second animation loop. Scene disposal
is idempotent and deduplicates geometries/materials, including companion skins,
points and lines,
then releases the guide-light texture, composer, bloom, output pass and renderer.
The older ocean, secondary jellyfish and panel modules remain in source with
tests but are not part of this presentation or its UI. The selected manta and
hammerhead use the new authored models rather than that legacy population code.

## Controls, audio and capture

`ui/settings.ts` owns one nonmodal disclosure and hidden-interface state. It
keeps labels/aria-expanded synchronized and restores focus only from hidden
content. Hidden chrome is inert; Show controls stays keyboard reachable. The
existing `ui/keyboard.ts` ignores edits, composition, repeats and browser chords;
Space on buttons stays native, Escape closes settings, and H/M/F route to the
same interface/audio/fullscreen commands.

`platform/audio.ts` creates one AudioContext only after an explicit sound
gesture. It awaits resume, fades safely, bounds pulse voices and discards late
promise results after hide, disable or disposal. Visibility and persisted
pagehide suspend existing audio; pageshow resumes only if previously requested.
Final pagehide disposes audio and stops the frame loop/scene exactly once.

`ui/capture.ts` asks the scene for a fresh frame, then
`platform/capture.ts` requests a PNG download. Encoder and dispatch failures
are retryable and log no image data. Success says download requested, never
claims the browser wrote a file. Capture preserves simulation and camera state.

## Swim sandbox

Clicking a visible animal, or pressing 1, 2 or 3, pilots that animal immediately. WASD or the arrows move along the mouse look direction, Q and E change depth, and Space or the pulse button fires that animal's signature action: a jellyfish light pulse, a manta glide burst or a hammerhead dash. The existing spectral pulse age still drives the light. Escape, or Reset view, eases the camera back to the scenic orbit and the animals steer home. While any animal is under control, the other two yield and separate instead of staying on the authored paths. Those paths remain the scenic rest pose and still share simulation time.

`simulation/swim.ts` is the motion step. The browser predicts it and posts bounded batches to same-origin `POST /api/swim`. `src/server/worker.ts` validates the snapshot and runs that same step. `GET /api/health` only reports the service. Vite middleware serves both on port 4392 during development. `npm run build` writes the API-only bundle to `dist-server/worker.js` and a same-origin Sites Worker to `dist/server/index.js`. Parent deployment of that artifact is still pending. A failed or stale response never replaces the last good snapshot and never labels the link live. The tab hides by skipping frames. The browser store keeps the last valid freed snapshot so a reload can ease back into the overview without dropping those positions.

## Deliberate limits

This is an artistic scene, not a scientific species model or fluid solver.
Organic surface detail is analytic and translucent rendering is approximate.
Unit tests protect topology, finite state, anchors, input/focus and lifecycle;
they cannot establish visual quality, compositor output or physical audio.
Native acceptance and unperformed checks belong in VERIFICATION.md.
