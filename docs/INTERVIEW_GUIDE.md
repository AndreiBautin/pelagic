# Explaining PELAGIC

“I built an interactive jellyfish that opens directly into a living scene. Its bell contracts procedurally, and forty appendages trail behind using constrained particle chains. Move a light and it follows; click and a ripple triggers light that travels through its tissue. The interesting engineering problem was keeping the movement coherent while rendering transparent, glowing surfaces in real time.”

Lead with three decisions: simulation is independent of rendering; fixed steps give stable constraints across different display rates; the demo adapts resolution rather than slowing simulated time. Trace a click from `src/ui/controls.ts` through `Creature.pulse` and the runtime frame loop to the pulse-age uniforms in `src/render/shaders.ts`.

Why Three.js? It handles WebGL resources, camera controls and bloom well, leaving time for the creature and interaction. Direct WebGL would make the low-level infrastructure larger without improving the encounter. Why no backend? There is no state to share or private data to secure. Why CPU chains? This creature's bounded size is small enough for a straightforward, independently testable simulation; a large swarm would motivate GPU compute.

What is physically simulated? Damped tentacle centerlines and length constraints. The fluid current is an analytic artistic force; the swimming bell is parametric animation; oral-arm frills are a rendering embellishment. It is not computational fluid dynamics, physically exact transmission, volumetric ray tracing or a scientifically accurate species.

The weakest rendering trade-off is transparent surface compositing: overlapping tissue uses alpha/additive materials with deliberate render ordering. It does not solve full multiple scattering or general order-independent transparency. Thin tentacles can alias at lower resolutions. A next visual investment would be better tissue scattering and antialiasing, with measured GPU cost.

Testing targets what might look plausible while being wrong: frame-rate-dependent movement, detached roots, stretching constraints, prematurely arriving pulses, and a quality controller stuck at the wrong resolution. A desktop visual check is separate evidence. Do not turn a local 60 fps observation into an all-device claim or describe a CI file as a completed remote run.

The optional aquarium adds a second simulation: fixed-step schooling, food seeking and obstacle avoidance in a browser-free module, rendered with instanced fish. It is bounded at 72 fish, four rays and four secondary jellyfish. Explain the simple quadratic neighbor scan at this scale, and distinguish the original constrained tentacles from secondary shader-animated filaments. No creature care, fluid dynamics or saved tank is claimed.
