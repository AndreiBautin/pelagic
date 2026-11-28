# Testing

`npm run verify`: strict compiler, ESLint (including planted architecture violations), Prettier, Vitest, Vite build. Test configuration at the unknown-input boundary and simulation invariants that could drift silently.

## Deliberately not tested automatically

Pixel-perfect appearance, subjective beauty, and physical speaker output require visual/listening review. The audio fakes establish graph shape and lifecycle ordering only; they do not establish that a browser produces audible sound, honors autoplay policy, or restores from BFCache. Unit tests do not pretend to establish those. There is no backend or persistence to mock. Different GPUs and physical mobile devices are not established by a desktop check.

## Silent failures covered

- Entry markup keeps the portfolio background before modules load, links the
  stylesheet in the head rather than injecting it through JavaScript, retains
  the portfolio return and exposes no mode switch or rock/plant controls.
- The starter-population test now asserts six fish, one ray, one companion
  jellyfish and no props; repeated seeding preserves additions and explicit
  reset restores those counts. The main jellyfish is rendered separately.
- Supporting jellyfish geometry tests check finite buffers, closed bell seams,
  tapered filaments and bounded allocations. These are structural checks, not
  evidence of subjective visual quality or GLSL compilation.
- The backdrop test checks the inverse tone curve against Three.js' ACES fit.
  It does not exercise the compositor. Native acceptance caught a render-target
  clear mismatch that those pure math checks could not detect.

- Equal simulated state after two seconds at 30 versus 60 render frames per second.
- Exact tentacle roots, finite state, and bounded segment stretch after thirty seconds of strong current and attraction.
- Delayed light arrival, exactly one response, bounded ripple allocation and expiration.
- Bounded attraction, malformed pointer input, invalid deltas and a resumed-tab time cap.
- Bell seam closure, literal crown/rim coordinates, and contraction bounds.
- Adaptive resolution warm-up, sustained-load reduction, floor and recovery ceiling.
- Canvas pointer ownership in `tests/input.test.ts`, dispatching pointer, blur and visibility events through plain `EventTarget`s into `bindCanvasInput` with the real `Creature` and `OceanLife`: one pulse or one feed per single click, hover guidance, no pulse or food from drags (including an aquarium drag that returns to its origin), right/middle/chorded buttons or two-pointer pinches, no completion by an unrelated pointer-up, lamp and attraction release on cancel, blur and hidden page without changing simulated time, position, ripples or animals, and a later real click working normally. These establish listener logic only, not native touch delivery or OrbitControls interplay in a browser.
- Keyboard and panel composition in `tests/controls.test.ts`, dispatching keydown and click events through plain `EventTarget` fakes into the real `bindShortcuts` and `bindPanels` wiring: H/M/F once per press with repeats ignored, Ctrl/Meta/Alt chords and IME composition inert and not prevented, letters and Space ignored in inputs, selects, textareas and contenteditable, Space on a button left to native activation (one click, one pulse), Escape priority from a form control, `aria-expanded` and settings label consistency across settings, Add to ocean, mode and hide/show transitions, focus restored out of a closed or hidden panel without stealing focus from the canvas, and later actions working normally. These establish listener and focus bookkeeping, not native browser behavior: real key delivery and repeat flags, Space activation on keyup, focus after `inert`, and screen-reader announcements still need native browser/assistive-technology acceptance.
- Image capture in `tests/capture.test.ts`, with fake canvas encoders and links: one download requested under the original PNG name with the real encoding, encoder exceptions and `data:,` results and link dispatch failures reported as unavailable with retry, a throwing scene contained, repeated failures then successes each handled independently with the link reference released, an announcement that says requested rather than saved, no pixel data in logs, and no camera or simulation change. Whether a browser actually writes the file and the image quality remain native acceptance.
- Total malformed configuration handling and structured logger filtering.
- Audio lifecycle in `tests/audio.test.ts`, against structural fakes of the Web Audio nodes that record real schedule calls: no context before an explicit enable (visibility and page restoration never create one), the exact drone graph and pulse envelope, one context across toggles, bounded pending pulse nodes with idempotent release, constructor/graph/resume failures and device interruption reported as unavailable with retry, suspend/close rejections absorbed, late resumes after hide, toggle-off or disposal ignored, idempotent disposal, and BFCache versus final `pagehide` through `bindAudioLifecycle`.

`scripts/check-boundaries.mjs` injects seven representative violations into ESLint's in-memory API; they must be rejected. This proves the restrictions on browser-free simulation, module direction, ambient time/randomness, persistence and direct logging actually fire.

Desktop Chrome visual review has confirmed rendered shaders, color switching, glow changes, a pulse response and camera orbit. The settings display approximately 60 fps at 100% render resolution on the current desktop. This is an observation, not a cross-device performance guarantee.

Aquarium tests in `tests/ocean.test.ts` cover fixed-step equivalence at different frame rates, starter population idempotence, allocation limits, malformed feeding input, food consumption and expiry, finite bounded movement under strong current, catch-up limits and explicit reset. Rendering and animal appearance require native browser review; unit tests cannot establish transparency quality or cross-device performance.

The aquarium wording above describes retained test seams from the earlier
two-mode UI. The current page always uses the continuous ocean. The same
pointer and panel guards remain in use; no mode-switch control is exposed.

See [current native acceptance](VERIFICATION.md) for the November 27 revision.
