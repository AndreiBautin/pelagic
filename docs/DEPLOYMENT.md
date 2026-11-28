# Deployment

Public URL: https://pelagic.andreibautin94.chatgpt.site/

The existing Sites account hosts this static Vite output. `dist-server/` is the stateless swim Worker bundle (`worker.js`) for the parent to package. This repo does not publish, create accounts or call paid APIs. Dev serves `GET /api/health` and `POST /api/swim` on port 4392 through Vite middleware. No new account, paid infrastructure, server, database, credentials in the build, or migration is needed. The tracked `.openai/hosting.json` retains the Site identity and names `dist`. Relative Vite asset paths also support static subdirectory hosting. No client routes require fallbacks.

Release process: `npm run verify`, then use the Sites source workflow helper to synchronize the source and package the matching `dist` archive. Save the pushed full commit SHA and matching artifact, then deploy that version. Publication is performed only after the verification command succeeds. Native deployment success and an anonymous live request must be checked before calling the app published.

The versioned pre-push hook runs verify. CI uses npm ci and the same gate, and uploads the verified dist artifact. Sites source hosting does not execute GitHub Actions, so the workflow is provided for a GitHub mirror; actual releases run the gate locally through the source helper. Do not describe remote CI as executed when it has not been.

The launcher pins port 4392, refuses a collision, installs from the frozen lockfile if needed, launches the server hidden, waits for HTTP 200 and opens the app. `start-app.bat --no-open` performs the same checks and startup without launching a browser, for verification and terminal workflows. Closing a browser does not stop the local server; stop the process listening on 4392 when finished. `npm run dev` is the diagnostic foreground alternative.

Troubleshooting: an unavailable WebGL 2 context shows recovery guidance; invalid shaders terminate the frame loop into that same boundary; context restoration reloads; long tab inactivity advances at most 100 ms on return. If deployment returns a pending result, retain its identifier and resume it rather than submitting another deployment. No provider quota or universal free-tier capacity claim is made beyond the existing account's supported static hosting.
