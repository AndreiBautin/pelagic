# Testing

`npm run verify` runs strict typecheck, ESLint, formatting, tests and the Vite
production build. Seven deliberate lint violations prove module boundaries,
browser-free simulation and restrictions on ambient services actually fail.

## Silent failures protected

- `open-water.test.ts` checks the selected pair's separation over a complete
  loop, finite retained pose records, unit tangent headings, smooth forward
  travel, frame-history independence and ignored malformed samples.
  `open-water-view.test.ts` checks exactly one world scale, local +Z alignment,
  full-loop upright orientation, a margin beyond the manta's actual maximum
  wingspan, and horizontal camera coverage at wide/square/portrait aspect ratios.
  The upright test protects a roll-flip bug missed by forward alignment alone.
  `random.test.ts` protects reproducible mixed model seeds and isolation from
  how many random samples another model consumes.
- `manta.test.ts` protects the closed mirrored disc, wing thickness/smooth
  normals, outward winding, cephalic-lobe/eye/tail landmarks, bounded travelling
  wing-wave gradients, resource/seed determinism and shared uniform identities.
  `hammerhead.test.ts` protects head/body/fin landmarks, finite indexed buffers,
  stable head versus sweeping tail, curved/tapered fin tips and noncoplanar
  fin thickness, and reused GPU buffers. Model tests establish
  structural invariants; they do not establish recognition or beauty.
  `manta-spectral.test.ts` additionally checks the 36,000-point layer budgets,
  actual skin/interior attachment, bounds, normals, seeded individuality,
  shared deformation chunks, uniform identity and retained buffers. The shark
  checks cover its 32,000 sampled points and stable animated replay. The
  composition test compares both enlarged main dimensions with the actual
  jellyfish rest height, alongside full-loop clearance and camera coverage.

- `simulation.test.ts` checks fixed-step equivalence, contraction, literal bell
  landmarks, exact roots, finite state, bounded stretch, pulse timing and
  expiration, malformed input and catch-up limits. A dedicated 68-chain test
  exercises the actual hero population through sustained current. The wider
  Spectral Bloom hero is also checked through a complete contraction cycle:
  world roots stay attached while x/z breadth changes both physics and rendering.
- `jellyfish-bell.test.ts` checks deterministic geometry, the 64 marginal and
  four oral attachment coordinates against the real Creature, inner/outer
  tissue ordering, valid finite buffers and unit normals. Construction stays
  below 100,000 vertices, 150,000 triangles and 15 meshes. Uniform objects are
  shared with the owner; injected randomness is used only at construction.
- `jellyfish-filaments.test.ts` uses a real Creature to check finite indexed
  geometry, bounded topology, chain attachment and buffer reuse through
  updates. The 64+4 model stays below 120,000 vertices and 15 draw objects.
  These checks do not establish shader compilation or visual quality.
  The update reuses two distinct frame/orientation scratch records as well as
  the typed buffers; the claim is source-reviewed, not a measured GC guarantee.
- `jellyfish-bloom.test.ts` protects the exact 20,000-point budget, deterministic
  surface/interior sampling, finite normals, margin concentration, physical
  surface agreement, owner-uniform sharing (including viewport height), bounded
  draw count and the unchanged downstream seed sequence. Appendage tests also
  protect chain-local particle positions, malformed-segment hiding/recovery and
  avoiding gain uploads during ordinary motion. Pixel coverage and shader output
  still require a GPU observation.
- `entry.test.ts` keeps the portfolio color and stylesheet in the document
  head, retains the return link and prevents the removed creature-add controls
  or mode toggle from returning.
- `settings.test.ts` exercises the active settings controller: focus returns
  from hidden content, hidden chrome becomes inert, Show controls recovers the
  interface, and closing settings never steals canvas focus.
- `input.test.ts` and `controls.test.ts` protect pointer ownership and keyboard
  semantics with EventTargets. Drags, chords, repeat presses, edits and a
  second pointer do not accidentally pulse; blur/cancel/hiding release the
  guide. Space on a button remains native. Older ocean and two-panel branches
  remain tested as legacy seams, not evidence of controls in the current page.
- `backdrop.test.ts` checks the inverse Three.js ACES fit. The native trial
  caught a compositor clear mismatch that this pure math test cannot detect;
  the scene now also sets its background in the active HDR target.
- Audio fakes protect one gesture-created context, bounded pulse voices,
  rejected/late resume handling, interruption, visibility, BFCache and final
  disposal. No audio context is created by page visibility alone.
- Capture fakes protect PNG validation, retryable failures, released links,
  honest requested-download messaging, no image data in logs and unchanged
  camera/simulation. Config/logger/portfolio tests protect their boundaries.

The older ocean simulation and secondary-geometry tests remain in the suite
because those modules are preserved in source. They are not rendered in the
single-organism presentation. `footer-hit.test.ts` applies the real stylesheet, in order, to the footer buttons. Reset, hide, and the pulse button must receive hits. The footer box itself stays transparent. `swim.test.ts` checks world containment, instant species switching, per-animal actions, release blend, bump separation, rejected batches, the worker's health and swim responses, stale or failed link handling, hidden-tab prediction, snapshot retention and keyboard ownership. It also checks a streamed body cap, foreign origins, short-frame batches, one signature action per press, backlog sealing, hide or dispose ignoring a late response, and the response size cap. `scripts/check-worker-artifact.mjs` runs after the production build. It calls the packaged `dist/server/index.js` and the standalone `dist-server/worker.js` with ordinary Request and Response objects: page MIME and cache headers, hashed script and stylesheet, favicon, HEAD, 304, missing asset 404, POST 405, health, and a real swim POST. These checks do not establish rendered picking, camera framing or beauty.

## Deliberately not tested automatically

The tests do not launch a browser or GPU. They cannot establish GLSL compilation,
transparency ordering, beauty, tone-mapped compositor output, physical audio,
actual downloads, assistive-technology behavior or cross-device performance.
Native Chrome acceptance checks the real renderer separately. The desktop frame
rate shown by the application is an observation, not a benchmark guarantee.
Mobile/touch, other GPUs and OS preference changes need separate acceptance.
See [verification](VERIFICATION.md) for the observed checks and limitations.
