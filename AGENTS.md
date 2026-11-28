# Decisions and traps

- Use modules, not domain/application/repository layers. The browser keeps the last swim snapshot. The only network service is the stateless `src/server/worker.ts` swim batch on `/api/swim`.
- `simulation/` is browser- and Three.js-free, enforced by lint. `render/` consumes its state. Neither render nor platform imports UI.
- Pass elapsed time and seeded randomness explicitly. Keep logging in platform/logger.ts, config parsing total, and browser clocks in platform/runtime.ts.
- Port 4392 is pinned in scripts, Vite and the launcher. Never silently choose another port.
- Run `npm run verify` before reporting a release. Pre-push and CI run the same command. `git push --no-verify` is the documented emergency escape; it never substitutes for release verification.
- Keep the creature visible on first load. Do not add setup, accounts, or a start screen.
- Spectral Bloom is the approved aesthetic: luminous particulate volume, a broad readable bell and flowing light ribbons. Preserve translucency and graceful motion; do not revert to a bright anatomical wire diagram or add a concept/mode picker. Hero breadth is passed to Creature and shared by actual roots and bell scale; legacy default proportions stay unchanged.
- Latest companion revision: the manta and hammerhead must match/exceed the jellyfish's scale and use its luminous particle/translucent-tissue style. Opaque petrol/slate bodies with sparse speckles were only an initial pass and are superseded. Keep larger-body clearance and framing tests in sync when changing scale.

- Latest November 27 direction: retain the Spectral Bloom jellyfish and add exactly one manta ray and one hammerhead in the SAME open-water scene. This supersedes the earlier no-companion rule. No aquarium, enclosure, floor, fish school, second jellyfish, population picker, Add life or automatic camera rotation. Keep legacy ocean modules/tests isolated in source. New companion poses belong in simulation/open-water.ts; model geometry/materials in render/manta*.ts and render/hammerhead*.ts. Scene owns transforms, framing, shared time and resource disposal.
- Bell/anatomy belongs in render/jellyfish-bell.ts; constrained-chain appendages in render/jellyfish-filaments.ts. Scene composes their shared uniforms and owns the camera, postprocessing and disposal. Avoid white wireframe silhouettes, opaque anatomy, uniform noodles and excessive bloom. Review actual native rendering; CPU shader-math tests cannot establish compositor output or beauty.
