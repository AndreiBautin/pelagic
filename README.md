# PELAGIC

A fullscreen, interactive encounter with a bioluminescent jellyfish. No account, data collection, or backend.

Double-click `start-app.bat` (Node 22+). It installs dependencies, checks port 4392, starts the app, waits for readiness, and opens http://127.0.0.1:4392.

`npm run verify` runs typecheck, lint, formatting, tests, and production build. The same gate runs before push and release. The simulation receives elapsed time rather than reading a clock: the tentacles can be verified without a browser.
