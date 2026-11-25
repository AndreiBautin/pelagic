# Security and privacy

This is a public static visual demo. No login, cookies, app storage, analytics, uploaded user files, APIs, remote fonts, remote models, or downloaded textures. Every creature and particle is generated from code. The only exported data is a user-triggered PNG of the canvas. Audio is opt-in synthesized audio; no microphone access exists.

Configuration is read as unknown and parsed totally. Pointer values must be finite, targets and deltas are clamped, and the ripple queue is bounded at eight. Text is written with textContent, never HTML injection. No secrets are used in the application. Sites source credentials are transient publishing credentials supplied to its helper through stdin; they are never application configuration or tracked files.

The sole runtime dependency is Three.js. The development server binds only to 127.0.0.1:4392 with strict-port behavior. Only built static assets are deployed. Development tooling was updated after audit findings; the resulting npm audit reported zero vulnerabilities at implementation time. Recheck before each release; audits are time-specific.

WebGL driver defects, rendering expense, and different browser capabilities remain possible. Adaptive resolution and recovery guidance reduce their impact. No cross-origin security headers are claimed here: only settings actually observed on the hosted response should be described as deployed.
