# Decisions and traps

- This is a client-only visual experience: use modules, not domain/application/repository layers. No stored records or network services.
- `simulation/` is browser- and Three.js-free, enforced by lint. `render/` consumes its state. Neither render nor platform imports UI.
- Pass elapsed time and seeded randomness explicitly. Keep logging in platform/logger.ts, config parsing total, and browser clocks in platform/runtime.ts.
- Port 4392 is pinned in scripts, Vite and the launcher. Never silently choose another port.
- Run `npm run verify` before reporting a release. Pre-push and CI run the same command. `git push --no-verify` is the documented emergency escape; it never substitutes for release verification.
- Keep the creature visible on first load. Do not add setup, accounts, or a start screen.

- Open directly into one continuous ocean scene: a prominent jellyfish, six fish, one ray and one secondary jellyfish. No solo/aquarium toggle, tank enclosure or automatic camera rotation. Population caps live in simulation/ocean.ts; rendering consumes that state. Additions are session-only and explicit reset restores the starter population. Secondary jellyfish have shader filaments, not the original constrained chains.
