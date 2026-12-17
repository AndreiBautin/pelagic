# PELAGIC

An interactive ocean scene for exploring luminous particle creatures.

**Live demo:** [Meet PELAGIC](https://pelagic.andreibautin94.chatgpt.site/)

On Dec 17, 2026, the hosted demo showed Jellyfish, Manta and Hammerhead.
The exact build commit was not independently verified.

**Verify:** `npm run verify`

**Engineering decision and tradeoff:** Pass elapsed time into the simulation so
tentacles can be tested without a browser. Three.js handles GPU resources and
bloom; authored geometry and shaders create the appearance. Simulation checks
alone do not establish the rendered result. This is an artistic simulation,
not a scientific reconstruction.

## Experience

A fullscreen open-water scene with three luminous particle animals: a flowing
jellyfish, a broad gliding manta ray and a hammerhead with a lateral tail stroke. One continuous space,
with no aquarium or population controls.
No account, data collection or backend.

Drag to orbit, scroll to inspect and click to pulse. The jellyfish's sixty-eight constrained
appendages carry the surfaces and traveling light. The bell has 20,000 seeded
points, with another 12,224 motes following the physical appendages. Adaptive resolution,
optional synthesized sound and PNG captures remain available. Light pulse
or Space sends a ripple; F, M and H control fullscreen, sound and interface visibility.

`npm run verify` runs typecheck, lint, formatting, tests, and production build. The same gate runs before push and release.

Built with strict TypeScript, Three.js, WebGL 2 and Vite.

[Architecture](docs/ARCHITECTURE.md) | [Tests and limits](docs/TESTING.md) | [Deployment](docs/DEPLOYMENT.md) | [Interview guide](docs/INTERVIEW_GUIDE.md)

## Run it

Double-click `start-app.bat` (Node 22+). It installs dependencies, checks port 4392, starts the app, waits for readiness, and opens http://127.0.0.1:4392.
