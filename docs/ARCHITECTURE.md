# Architecture

Browser-only modules. `src/main.ts` composes platform, simulation, renderer and controls. The dependency direction is enforced by ESLint, with planted violations in `scripts/check-boundaries.mjs`.

The foundation request trace: page loads `src/main.ts`, calls total `src/platform/config.ts`, routes diagnostics through `src/platform/logger.ts`, then sets the initial presentation. The visual request trace will be documented with the renderer implementation.
