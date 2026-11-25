# Testing

`npm run verify`: strict compiler, ESLint (including planted architecture violations), Prettier, Vitest, Vite build. Test configuration at the unknown-input boundary and simulation invariants that could drift silently.

## Deliberately not tested automatically

Pixel-perfect appearance, subjective beauty, and physical speaker output require visual/listening review. Unit tests do not pretend to establish those. There is no backend or persistence to mock.
