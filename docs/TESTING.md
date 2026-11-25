# Testing

`npm run verify`: strict compiler, ESLint (including planted architecture violations), Prettier, Vitest, Vite build. Test configuration at the unknown-input boundary and simulation invariants that could drift silently.

## Deliberately not tested automatically

Pixel-perfect appearance, subjective beauty, and physical speaker output require visual/listening review. Unit tests do not pretend to establish those. There is no backend or persistence to mock. Different GPUs and physical mobile devices are not established by a desktop check.

## Silent failures covered

- Equal simulated state after two seconds at 30 versus 60 render frames per second.
- Exact tentacle roots, finite state, and bounded segment stretch after thirty seconds of strong current and attraction.
- Delayed light arrival, exactly one response, bounded ripple allocation and expiration.
- Bounded attraction, malformed pointer input, invalid deltas and a resumed-tab time cap.
- Bell seam closure, literal crown/rim coordinates, and contraction bounds.
- Adaptive resolution warm-up, sustained-load reduction, floor and recovery ceiling.
- Total malformed configuration handling and structured logger filtering.

`scripts/check-boundaries.mjs` injects seven representative violations into ESLint's in-memory API; they must be rejected. This proves the restrictions on browser-free simulation, module direction, ambient time/randomness, persistence and direct logging actually fire.

Desktop Chrome visual review has confirmed rendered shaders, color switching, glow changes, a pulse response and camera orbit. The settings display approximately 60 fps at 100% render resolution on the current desktop. This is an observation, not a cross-device performance guarantee.

Aquarium tests in `tests/ocean.test.ts` cover fixed-step equivalence at different frame rates, starter population idempotence, allocation limits, malformed feeding input, food consumption and expiry, finite bounded movement under strong current, catch-up limits and explicit reset. Rendering and animal appearance require native browser review; unit tests cannot establish transparency quality or cross-device performance.
