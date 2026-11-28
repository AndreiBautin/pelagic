# Deployment

Public URL: https://pelagic.andreibautin94.chatgpt.site/

The existing Site keeps project id `appgprj_6b071b3e9eb4819193b3812db6f08626`. Source `.openai/hosting.json` no longer declares a static directory. `npm run build` still writes the API-only bundle `dist-server/worker.js`, then packages one Worker at `dist/server/index.js`. That file routes `/api` to the swim worker and serves the Vite files embedded in `dist/server/assets.js` (HTML is `no-cache`, hashed `/assets` are immutable, API responses are `no-store`). The same manifest is copied to `dist/.openai/hosting.json`. This repo does not publish, create accounts, or call paid APIs. Dev still serves the page and `/api` together on port 4392 through Vite middleware. The launcher waits for HTTP 200 and `/api/health` on that same port.

Release process: `npm run verify`, then use the Sites source workflow helper to synchronize the source and package the matching `dist` archive. Save the pushed full commit SHA and matching artifact, then deploy that version. Publication is performed only after the verification command succeeds. Native deployment success and an anonymous live request must be checked before calling the app published.

The versioned pre-push hook runs verify. CI uses npm ci and the same gate, and uploads the verified dist artifact. Sites source hosting does not execute GitHub Actions, so the workflow is provided for a GitHub mirror; actual releases run the gate locally through the source helper. Do not describe remote CI as executed when it has not been.

The launcher pins port 4392, refuses a collision, installs from the frozen lockfile if needed, launches the server hidden, waits for HTTP 200 and opens the app. `start-app.bat --no-open` performs the same checks and startup without launching a browser, for verification and terminal workflows. Closing a browser does not stop the local server; stop the process listening on 4392 when finished. `npm run dev` is the diagnostic foreground alternative.

Troubleshooting: an unavailable WebGL 2 context shows recovery guidance; invalid shaders terminate the frame loop into that same boundary; context restoration reloads; long tab inactivity advances at most 100 ms on return. If deployment returns a pending result, retain its identifier and resume it rather than submitting another deployment. No provider quota or universal free-tier capacity claim is made beyond the existing account's supported static hosting.
