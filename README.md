# PELAGIC

Interactive ocean life. One fullscreen open-water scene with luminous jellyfish,
a small school of fish and a ray. No account, data collection, or backend.

[Meet PELAGIC](https://pelagic.andreibautin94.chatgpt.site/)

Drag to orbit, scroll to zoom, click to feed fish and use Add life to grow the
scene. Forty simulated appendages, translucent anatomy, traveling light,
adaptive resolution, optional synthesized sound and PNG captures. Light pulse
or Space sends a ripple; F, M and H control fullscreen, sound and interface visibility.

Double-click `start-app.bat` (Node 22+). It installs dependencies, checks port 4392, starts the app, waits for readiness, and opens http://127.0.0.1:4392.

`npm run verify` runs typecheck, lint, formatting, tests, and production build. The same gate runs before push and release. The simulation receives elapsed time rather than reading a clock: the tentacles can be verified without a browser.

Strict TypeScript + Three.js/WebGL 2 + Vite. Three.js manages GPU resources and bloom; authored parametric geometry, shaders and constrained chains create the creature. This is an artistic simulation, not a scientific reconstruction.

[Architecture](docs/ARCHITECTURE.md) · [Tests and limits](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Interview guide](docs/INTERVIEW_GUIDE.md)

The scene opens with the main jellyfish, six fish, one ray and a supporting
jellyfish. Add life changes that same scene without changing the camera.
There is no aquarium enclosure or mode switch. Additions last for this session;
Reset ocean restores the starter population. This is a bounded artistic scene,
not an unbounded ocean simulation. The local design correction is not deployed.
