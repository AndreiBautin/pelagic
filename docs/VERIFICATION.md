# Current acceptance: single jellyfish, November 27

The user rejected the multi-creature trial below. The active scene now renders
only one new authored jellyfish: layered outer/inner tissue, branching canals,
four horseshoe organs, a scalloped marginal skirt, four folded/frilled oral
arms and 64 marginal chains with luminous beads. The older scene is preserved
in source and history, with no fish, rays or Add life controls in the active UI.

Claude's verified bell commit and Grok's verified filament commit were reviewed
and integrated. Root replaced the scene composition, removed the old meshes,
kept the real constrained centerlines, added display-space FXAA, calibrated
premultiplied tissue light and HDR bloom, and selected a closer angled view.
A deterministic 120-step physical warm-up starts the organism in flow. The
portfolio preview geometry remains unchanged.

## Native rendering and controls

The actual WebGL shaders compiled and rendered in the existing fullscreen
Chrome window. The initial native check found the lower appendages too dark;
changing the lace to premultiplied emission with explicit membrane/tip coverage
made the folds readable while preserving absorption and transparent depth.
Exposure and restrained bloom were adjusted together with the correct HDR clear.

Default framing, close zoom and angled orbit showed layered internal tissue,
the canal tree and four internal organs. Cyan and violet spectrum choices both
rendered; clicking Light pulse visibly brightened the anatomy, and Reset view
returned the camera without resetting the organism. The settings panel opened
and closed. Two native observations reported `60 fps · 100% resolution` during
the inspection. This is the app's local report, not a cross-device benchmark.
Only the new jellyfish occupied the stage; there was no enclosure or companion
scene. The portfolio handoff still uses the same dark first paint and early CSS.

Independent reviews found no blocking integration errors. Shader dot-product
falloffs now clamp the base before fractional powers; reverse-edge smoothsteps
on active shaders use explicit complements. The appendage update originally
created roughly ten thousand temporary frame/orientation records per frame by
source inspection. A verified follow-up reuses two distinct scratch records,
preserving geometry and buffer identities. GC behavior was not profiled.

The integrated gate passed 92 tests in 15 files, including real-chain attachment,
finite topology, bounded geometry and uniform identity tests. These CPU tests
do not claim to compile GLSL or establish beauty; native rendering is separate
evidence. The production bundle is about 631kB minified, below the existing
650kB advisory. No threshold, dependency or verification gate was relaxed.

## Current limits

The organism is artistic rather than species-accurate. Transparency is layered
surface rendering, not volumetric fluid simulation. Subjective preference still
belongs to the user. Mobile, touch, other GPUs, assistive technology, device loss,
OS reduced-motion, audible sound and a new downloaded capture were not exercised.
Native held-right-button drag was not exercised by the available drag API;
ordinary drag and wheel were. Provider monitor placement remains unverified.
The work is committed locally; no public push or deployment was performed.

# Earlier multi-creature trial (rejected)

The integrated gate passed 79 tests in 12 files, including seven planted
architecture violations, strict typecheck, lint, formatting and the Vite build.
No public push or deployment was performed. Vite reports a roughly 652kB
minified-chunk advisory against the existing 650kB threshold; the build succeeds.
No limit or gate was raised to hide it.

## Native Chrome

The existing browser window remained fullscreen. The opening shows a large
translucent jellyfish with fine luminous bell and tentacle detail, six fish,
one ray and one supporting jellyfish. The former floor, box, glass, water plane
and wire edges are absent. This is a bounded open-water composition, not an
unbounded world or a claim of biological realism. Fish and rays still use
simple stylized meshes; only the main jellyfish has constrained appendages.

The independent integration review found one visual composition mismatch:
the shared filament shader expects additive light, while secondary oral arms
still used normal blending. Those arms now use the same additive composition
as the marginal threads and main creature. No blocking review findings remained.

Add life showed `6 fish · 1 ray · 2 jellyfish` (including the main creature).
Adding a jellyfish changed that to three without resetting the camera.
Dragging on the canvas changed the viewing angle, scrolling changed the
framing and closing the nonmodal controls preserved the creatures and view.
The return chevron opened `http://127.0.0.1:4357/#pelagic` in the same window;
Open PELAGIC returned directly to this ocean rather than a separate solo scene.

The first integrated screenshot exposed a bright gray-green background. The
pure inverse-tone test passed, but RenderPass had cleared using color state
from the screen before rendering in its linear HDR target. Setting the same
pre-tone color as `scene.background` makes Three.js re-clear in the active
target. The next native screenshot showed the intended dark portfolio field.
Bloom near the creatures remains intentional; no compositor pixel measurement
or colorimeter check was performed.

A later entry observation caught a transient scrollbar before JavaScript
injected CSS. Styles now load through a head link and the boot style sets
height and overflow immediately. Native refresh after that change showed the
styled fullscreen scene without that scrollbar. The canvas reveals after its
first rendered frame; this was a visual check, not a frame-timing benchmark.

## Limits

Mobile wrapping, touch, assistive technology, device loss, OS reduced-motion,
audible sound and a newly downloaded capture were not exercised in this pass.
The pure event/geometry/audio tests remain separate evidence. Native provider
CLIs performed the assigned source work; their monitor placement was not
visually verified. Session additions are not saved across fresh page loads.
