# Decisions and traps

- This is a client-only visual experience: use modules, not domain/application/repository layers. No stored records or network services.
- `simulation/` is browser- and Three.js-free, enforced by lint. `render/` consumes its state. Neither render nor platform imports UI.
- Pass elapsed time and seeded randomness explicitly. Keep logging in platform/logger.ts, config parsing total, and browser clocks in platform/runtime.ts.
- Port 4392 is pinned in scripts, Vite and the launcher. Never silently choose another port.
- Run `npm run verify` before reporting a release. Pre-push and CI run the same command. `git push --no-verify` is the documented emergency escape; it never substitutes for release verification.
- Keep the creature visible on first load. Do not add setup, accounts, or a start screen.
- Spectral Bloom is the approved aesthetic: luminous particulate volume, a broad readable bell and flowing light ribbons. Preserve translucency and graceful motion; do not revert to a bright anatomical wire diagram or add a concept/mode picker. Hero breadth is passed to Creature and shared by actual roots and bell scale; legacy default proportions stay unchanged.

- The current direction is ONE exceptional jellyfish. The user rejected the supporting creatures on November 27. No fish, ray, secondary jellyfish, aquarium, Add life or automatic camera rotation in the active scene. Keep legacy ocean modules and tests isolated in source, not in the rendered composition.
- Bell/anatomy belongs in render/jellyfish-bell.ts; constrained-chain appendages in render/jellyfish-filaments.ts. Scene composes their shared uniforms and owns the camera, postprocessing and disposal. Avoid white wireframe silhouettes, opaque anatomy, uniform noodles and excessive bloom. Review actual native rendering; CPU shader-math tests cannot establish compositor output or beauty.
