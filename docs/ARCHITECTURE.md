# Architecture

## Portfolio return

The header's Portfolio anchor returns in the same tab to the PELAGIC project
scene (`#pelagic`). `src/ui/portfolio.ts` uses port 4357 only from this app's
exact HTTP loopback origin on port 4392; other origins use the published
portfolio. `main.ts` wires the href before renderer startup so graphics failures
cannot remove the return path. The continuous ocean uses it; it neither changes the view
nor changes audio or simulation. URL tests cover local, hosted and lookalike
origins. Native navigation/fullscreen acceptance is separate.

Browser-only modules. `src/main.ts` composes platform, simulation, renderer and controls. The dependency direction is enforced by ESLint, with planted violations in `scripts/check-boundaries.mjs`.

## One interaction, end to end

`index.html` paints the portfolio background before loading `src/main.ts`. The composition root parses device settings through `src/platform/config.ts`, creates a `Creature` with seeded randomness, creates `OceanScene`, sizes the viewport and calls `setEcosystem(true)` once before connecting `src/ui/controls.ts`. There is one opening scene, no mode control and no automatic camera orbit. The first successful render adds `body.ready`; `src/style.css` reveals the canvas over the matching background in 520ms, immediately with reduced motion.

The stylesheet is linked in the head so styling does not wait for JavaScript.
`render/backdrop.ts` solves the linear clear value for the existing ACES output.
`OceanScene` also assigns it to `scene.background` so Three.js clears in the
active HDR target, avoiding a screen-encoded clear being tone-mapped again.

A click enters `src/ui/input.ts`, bound beside OrbitControls without capturing
pointers or preventing default. `PointerGesture` accepts one primary contact
moving no more than 6px. Drags, chords, secondary contacts, cancellation, blur
and hiding forfeit the click. `OceanScene.pointAt` projects an accepted click
onto a camera-facing plane, then `OceanLife.feed` validates and bounds food.
Orbiting therefore never drops food. The Light pulse button and Space instead
call `Creature.pulse`, which records a bounded ripple with explicit simulation
time. `src/platform/runtime.ts` supplies deltas to fixed 1/90-second tentacle
steps with a 100ms catch-up cap. Arrival at the body records a response time;
`src/render/shaders.ts` receives its age to light the bell and appendages.
Audio remains optional and gesture-initiated.

Tentacles use damped Verlet integration, injected time, and six distance-constraint sweeps per step. Their roots follow the contracting bell exactly. `OceanScene.updateFilaments` creates tapered tube surfaces and ruffled central ribbons from those chains; curl on the broad oral arms is artistic surface animation layered over the simulated centerline. The bell is a parametric spherical cap with a scalloped margin, two translucent surfaces and visible internal anatomy. Canals, tissue detail and pulse bands are shader functions. Three.js provides WebGL resource management, orbit controls, HDR bloom and output tone mapping; the anatomy, shaders and simulation are authored here.

`src/simulation/quality.ts` measures sustained frame times, ignores startup and long hidden-tab stalls, and adjusts render resolution with a bounded floor and device ceiling. High detail and low power override that controller. Hidden tabs stop advancing simulation; page-cache restoration preserves the scene. There is no storage, server or authentication layer because this encounter needs none.

## Keyboard and panels

`src/ui/keyboard.ts` binds page shortcuts on `document`. Escape closes the topmost open panel (settings before Add to ocean), even from a slider or select. H, M and F act once per physical press: auto-repeat, IME composition and any Ctrl, Meta or Alt chord are left to the browser, as is every key typed into an input, select, textarea or contenteditable region. Space pulses only when focus is outside buttons and editables, and is prevented there (including repeats) so the page does not scroll; on a button it is left untouched so native activation clicks exactly once.

`src/ui/panels.ts` owns Settings, Add life and hidden-interface state. At most
one nonmodal disclosure is open; labels and `aria-expanded` stay synchronized.
Closing a panel returns focus only if it held focus. H makes header/footer
chrome inert, moving stranded focus to Show controls, then back to Hide
interface when restored. Canvas focus is never stolen and there is no trap.
The panel module retains its tested legacy visibility seam, but the current
application enables Add life once and exposes no mode toggle.

## Image capture

Save image calls `bindCapture` in `src/ui/capture.ts`, which asks `OceanScene.capture` for one fresh render of the live canvas and hands it to `requestPngDownload` in `src/platform/capture.ts`. That adapter encodes with `toDataURL('image/png')`, rejects encoder exceptions and non-PNG results such as a lost context's `data:,`, then clicks an unattached link named `pelagic-encounter.png` and clears its `href`. No object URL is created. Browsers cannot report whether a download was saved, so success is announced as a requested download to check, never as saved. Encode or dispatch failures announce that capture is unavailable, mark the button for retry and log only `capture.unavailable` with a reason; pixels and URLs are never logged. Capture never resets the camera or touches simulation state.

## Optional audio

Sound starts off. `OceanAudio` in `src/platform/audio.ts` creates its single `AudioContext` only inside the Sound button or `M` key handler in `src/ui/controls.ts`, builds three sine drones (55, 82.5 and 110.12 Hz) behind a master gain held at zero, and fades the master in only after `resume()` settles with the context running. Pulses use a 440→110 Hz sweep with a 2.5 s envelope; at most six pending pulse voices exist, and each is disconnected exactly once on end or disposal. Rejected resumes, a context that stays suspended, constructor or graph failures, and later device interruption all become `unavailable`: the button stays unpressed, the status says the ocean continues silently, and the next press retries (rebuilding only if the context closed). Every resume/suspend promise is settled inside the module, and a request epoch discards late results, so a resume that finishes after hide, toggle-off or disposal never turns sound on.

`bindAudioLifecycle`, called from `src/main.ts`, owns the page's audio listeners. `visibilitychange` and a persisted (BFCache) `pagehide` suspend the existing context; `pageshow` from the cache and becoming visible resume it only if sound was wanted. None of these can create a context. A final `pagehide` disposes the audio (stopping and disconnecting owned nodes and closing the context) and then stops the frame loop and renderer once. Cache restoration leaves the creature, aquarium and camera untouched.

## Continuous ocean

Startup calls `OceanScene.setEcosystem(true)` in `src/render/scene.ts`, seeds
`OceanLife` from `src/simulation/ocean.ts` once and creates `OceanRenderer` in
`src/render/ocean.ts`. The main jellyfish stays prominent alongside six fish,
one ray and one secondary jellyfish. No tank enclosure is rendered. Add life
uses the same bounded simulation and never resets the camera or toggles a mode.
Reset ocean explicitly restores the starter population without resetting the view.

A feed interaction projects the pointer through `OceanScene.pointAt`, then `OceanLife.feed` validates and bounds pellets. The main frame loop advances life at fixed 1/60-second steps. Fish use separation, alignment, cohesion, food attraction and obstacle avoidance. Rays and secondary jellyfish wander with bounded steering. Randomness is injected; snapshots prevent fish update order from changing flock forces. Pellets sink, are consumed or expire. Population and object caps bound CPU work and allocation.

The renderer batches fish bodies, tails, eyes and food with instancing. Rays use
deforming wings; secondary jellyfish use parametric bells and animated filaments.
Only the main jellyfish uses constrained Verlet appendages. Legacy rock/plant
APIs remain internal and are not seeded or offered by the current controls.
This is a bounded artistic ocean scene, with no fluid solver, care economy or
biological model. The bounded neighbor scan is quadratic; at 72 fish it favors
clear behavior over a spatial index.

The demo return is an unboxed chevron with a 44px hit area, keyboard focus ring,
accessible project-specific label and a Back to portfolio tooltip. Hover adds a
subtle glow; no persistent Portfolio text competes with the scene.
