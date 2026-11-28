# PELAGIC

A fullscreen open-water scene with three luminous particle animals: a flowing
jellyfish, a broad gliding manta ray and a hammerhead with a lateral tail stroke. One continuous space,
with no aquarium or population controls.
No account, data collection or backend.

[Meet PELAGIC](https://pelagic.andreibautin94.chatgpt.site/)

Drag to orbit, scroll to inspect and click to pulse. The jellyfish's sixty-eight constrained
appendages carry the surfaces and traveling light. The bell has 20,000 seeded
points, with another 12,224 motes following the physical appendages. Adaptive resolution,
optional synthesized sound and PNG captures remain available. Light pulse
or Space sends a ripple; F, M and H control fullscreen, sound and interface visibility.

Double-click `start-app.bat` (Node 22+). It installs dependencies, checks port 4392, starts the app, waits for readiness, and opens http://127.0.0.1:4392.

`npm run verify` runs typecheck, lint, formatting, tests, and production build. The same gate runs before push and release. The simulation receives elapsed time rather than reading a clock: the tentacles can be verified without a browser.

Strict TypeScript + Three.js/WebGL 2 + Vite. Three.js manages GPU resources and bloom; authored parametric geometry, shaders and constrained chains create the creature. This is an artistic simulation, not a scientific reconstruction.

[Architecture](docs/ARCHITECTURE.md) · [Tests and limits](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Interview guide](docs/INTERVIEW_GUIDE.md)

The user selected these two authored companions after the Spectral Bloom
jellyfish revision. Older generic schooling, food and aquarium modules remain
isolated in source with their tests. The local visual revision has not been
deployed to the hosted link.
