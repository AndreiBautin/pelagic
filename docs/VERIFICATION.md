# Current acceptance: swimming sandbox, November 28

The integrated swim implementation and native-control corrections passed the full
`npm run verify`: 153 tests in 24 files, enforced import boundaries, strict type
checking, lint, formatting, client/API builds and packaged Worker request checks.
The separate release gate requires clean committed source and serves its exact
verified commit and artifact hashes at `/verification.json`.

Actual fullscreen Chrome on local port 4392 showed all three spectral animals,
60 fps at 100% resolution and a live swim connection in settings. Keys 2 and 3
changed the action label and chase view to manta and hammerhead. Reset returned
to the overview without picking an animal underneath; Escape announced release
and restored the overview. The footer hint and connection status no longer overlap.
The scene remained fullscreen. The subsequent publication receipt records public
deployment and live API evidence separately; these local observations alone do
not establish deployment.

CPU tests cover bounded swimming, actions, avoidance, release blend, browser
snapshot retention, streamed trust boundaries and stale-response rejection.
This native pass did not measure sustained key-held movement, every possible
collision, audible sound, mobile input or cross-device save behavior. Browser
storage is local to each origin, without an account or cross-device sync.

# Previous acceptance: enlarged spectral companions, November 27

The latest request supersedes the initial opaque companion materials below.
The manta is approximately 81% larger and the hammerhead 86% larger than that
initial pass, with respective world scales 1.05 and 1.45. Main dimensions now
match/exceed the actual jellyfish rest height; depth and pose affect their
screen size. Wider paths and aspect-aware framing accompany the enlargement.
The previous version is preserved on
`preserve/open-water-before-spectral-companions`.

Claude's verified `a34ce7c` supplies 36,000 manta particles through the actual
disc/tail/head surfaces and volume, with shared GPU deformation and faint
translucent tissue. Grok's verified `4631065` supplies 32,000 hammerhead
particles replaying the actual articulated triangles. Root integrated both,
fixed a GLSL normal-attribute shadowing bug confirmed by Grok's frozen review,
and calibrated shark tissue and particle density in native Chrome. Reducing
unattenuated skin emission removed bright overlapping fin plates; shifting
sampling and light toward the body balanced its silhouette.

Integrated `npm run verify` passed: strict typecheck, zero-warning lint,
formatting, seven planted architecture probes, 139 tests across 22 files and
the production Vite build. No dependencies were added.

The existing fullscreen Chrome tab was refreshed. Actual WebGL showed all
three animals in the same particulate/translucent language, enlarged shark
silhouette, manta wing motion and shark tail motion. Settings reported
60 fps at 100% resolution with both dense clouds active. This is one desktop
observation, not a device benchmark. The portfolio preview is unchanged.
Native camera-reset behavior, mobile/touch, other GPUs, physical audio and
downloads remain unchecked in this revision. Transparent tissue sorting is
approximate; these are authored artistic creatures, not a marine simulator.

# Historical acceptance: initial companions in open water, November 27

The user explicitly chose one manta ray and one hammerhead to accompany the
approved Spectral Bloom jellyfish in the same scene. The new composition has
exactly those three animals, with no aquarium, walls, floor, food, population
picker, Add life controls or automatic camera orbit. The solo version remains
on `preserve/spectral-bloom-before-companions`. Other apps and the portfolio
preview are unchanged; this is a local revision, not a hosted deployment.

Claude's manta commit `7a51446` and Grok's hammerhead commit `0fad841` were
verified and integrated. The manta has a closed curved airfoil disc, domed body,
cephalic lobes, eyes, whip tail and restrained dorsal specks. Its wing and tail
waves run in the shaders. The hammerhead has a thick scalloped cephalofoil,
tapered body, eyes, five gill grooves, swept fins and a lateral caudal stroke.
Both are opaque, analytically lit models with local +Z forward and +Y up.

Root added two explicit deterministic paths and a composition adapter. It
applies one scale and an upright tangent basis before banking; all articulation
and paths use the same simulation clock as the jellyfish. Reset framing does
not replace that clock. The wider camera and aspect-based fit preserve room
for companions; camera changes never start an automatic orbit.

## Findings that changed the implementation

The first native WebGL check showed the shark too bright and several fins
reading as square plates. Root aligned its lighting with the manta's world
light, anchored its paint to local anatomy and quieted the belly, rim and sheen.
Grok's verified correction `2d617cd` replaced the straight blade lofts with
curved leading/trailing edges converging at pointed tips and closed airfoil
thickness along each blade's normal. The later native view showed the swept
pectoral/dorsal fins and forked tail rather than the earlier flag-like ends.

Claude's frozen composition review caught a roll flip missed by the original
forward-direction test: minimal rotation from +Z does not preserve world up.
The adapter now constructs an orthonormal heading/world-up basis, then banks.
It also flagged manta wings passing too near the marginal light. Larger path
radii now leave clearance beyond the actual maximum seeded wingspan. New
full-loop tests catch both old implementations. Mixed fork seeds avoid adjacent
LCG samples and preserve construction-draw isolation. A follow-up independent
review accepted these fixes with no remaining concrete blocker.

Signed Gaussian arguments in active shaders now square by multiplication,
avoiding undefined GLSL `pow` inputs. Companion geometry and buffers stay
bounded, and existing traversal covers their shared materials and point clouds.
The build separates the cached Three.js vendor chunk instead of increasing
the bundle warning threshold.

## Observed native checks and limits

Native Chrome refreshed the existing fullscreen tab at port 4392. The actual
WebGL composition rendered all three animals, their depth ordering, manta
wing movement and hammerhead tail stroke. Orbiting to higher angles showed
the manta disc and hammerhead cephalofoil as three-dimensional shapes; the
corrected fin silhouette rendered after integration. The settings disclosure
opened and closed, and an app-local observation reported `60 fps / 100%
resolution` with all three present. This is not a benchmark or universal
device guarantee. The final committed version is refreshed again at delivery.

Camera-reset clicks through the native automation produced inconsistent
observations after orbiting, so this pass does not claim a verified native
reset result. The reset handler and aspect-aware camera function remain
source-reviewed; final presentation is restored by refresh. No mobile/touch,
physical portrait window, other GPU, OS reduced-motion change, physical audio
or actual download was checked. These are authored paths and artistic materials,
not scientific behavior, full fluid dynamics or rigid-body collision proofs.

The integrating `npm run verify` passes strict typecheck, lint, formatting,
seven planted architecture violations, 127 tests in 21 files and the production
build. Unit tests protect actual topology, coordinates, motion and resources;
native checks supply the separate evidence for shader compilation and rendering.

## Earlier acceptance: solo Spectral Bloom

The approved revision emphasizes a broader particulate silhouette over bright
anatomical lines. Claude's verified bell commit `3364ad4` and Grok's verified
appendage commit `2b08397` were integrated into the existing scene. The prior
version remains on `preserve/pre-spectral-bloom-20261127` for comparison.
The portfolio preview and all other apps are unchanged.

The bell adds one additive draw with 20,000 seeded points across its shell,
tissue depth, margin, skirt, canals and quiet organ haze. The appendages use
12,224 seeded points following the actual physical chains, with asymmetric
oral ribbons and finer marginal threads. The hero is 32% broader through its
shared simulation scale; there is no separate render-only stretch.

Root integration replaced the bell's assumed viewport height with a shared
resize uniform, clamped a fractional-power falloff, softened circular arm
splats, compensated minimum point size by area, balanced ribbon/particle light,
and removed gain uploads during ordinary motion. Claude and Grok separately
reviewed frozen integration trees. Their source reviews establish no GPU or
beauty guarantee; the subpixel and viewport findings were addressed by root.

## Native acceptance of this revision

The existing left-monitor fullscreen Chrome tab was refreshed through native
browser controls. The new WebGL bell and appendage shaders rendered, with the
particle dome, transparent tissue and four flowing arms visible on the same
dark field. Native observations exercised orbit, wheel zoom, Reset view,
settings open/close, cyan and violet spectra, the gentle-motion control and
Light pulse. The pulse visibly traveled to the lower arms. Two settings views
reported `60 fps / 100% resolution`; this is the application's local readout,
not a performance guarantee across hardware.

The native pass prompted a further balance adjustment: the first arm particles
were too faint against the bell. The final specks retain circular falloff and
area compensation rather than relying on harsh subpixel dots. The completed
frame is refreshed again after the final commit.

Automated checks protect the expanded geometry, real roots, seed continuity,
viewport uniform sharing, buffer reuse and malformed-chain visibility recovery.
The integrated full gate passes 106 tests in 16 files, seven planted architecture
violations and the production build. Actual rendering remains the evidence for
GPU compilation and compositing; shader-string tests alone cannot establish it.

Unperformed: mobile/touch, a physical portrait viewport, other GPUs, OS-level
reduced-motion changes, pixel color measurement, physical audio and screenshot
download. No public push or hosted deployment was performed. Native provider
CLIs were used for implementation and frozen reviews; terminal placement is
verified by DWM frame readback, not screenshots from the restricted UI inventory.

## Earlier acceptance: anatomical single jellyfish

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
