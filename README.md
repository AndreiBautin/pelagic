# PELAGIC

Interactive ocean life. A fullscreen jellyfish encounter with an optional living aquarium. No account, data collection, or backend.

[Meet PELAGIC](https://pelagic.andreibautin94.chatgpt.site/)

Move to attract, click to pulse, drag to orbit. Forty simulated appendages, procedural translucent anatomy, traveling light, adaptive resolution, optional synthesized sound, and clean PNG captures. Space pulses; F, M and H control fullscreen, sound and interface visibility.

Double-click `start-app.bat` (Node 22+). It installs dependencies, checks port 4392, starts the app, waits for readiness, and opens http://127.0.0.1:4392.

`npm run verify` runs typecheck, lint, formatting, tests, and production build. The same gate runs before push and release. The simulation receives elapsed time rather than reading a clock: the tentacles can be verified without a browser.

Strict TypeScript + Three.js/WebGL 2 + Vite. Three.js manages GPU resources and bloom; authored parametric geometry, shaders and constrained chains create the creature. This is an artistic simulation, not a scientific reconstruction.

[Architecture](docs/ARCHITECTURE.md) · [Tests and limits](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Interview guide](docs/INTERVIEW_GUIDE.md)

Choose **Ocean** to explore a small aquarium. Add schooling fish, rays, jellyfish, rocks and seagrass. Click the water or press Space to drop food. Fish flock, avoid obstacles and pursue pellets. Return to **Jellyfish** for the original encounter. The tank exists only for the current session; Reset ocean restores its starter population.
