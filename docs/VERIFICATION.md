# Local acceptance, November 27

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
