# Performance

Contents: costs, budgets, queries, memory, measuring. All numbers are illustrative targets unless stated as measured; the shipped tests measure correctness, not speed.

## Where camera cost goes

| Item | Cost driver | Guidance |
|---|---|---|
| Obstruction sweep | One sphere cast per camera per frame, plus optional whiskers | Cheap on a physics engine with a broad phase. Limit to the camera collision layer; avoid mesh colliders on dense render meshes. |
| Ray fans in engines without sphere cast | N rays per query | 5 to 9 rays against simplified proxies. Against raw render meshes in Three.js, cost grows linearly with triangles; use a BVH or proxies. |
| Springs and damping | A few dozen flops | Negligible. Do not optimise. |
| Blend stack | One pose evaluation per live layer | Cap layers (6 here); each is a full behaviour evaluation, including its obstruction sweep. |
| Group framing | O(members) per frame | Negligible for tens of members; cache the member list. |
| Shake | Six noise samples | Negligible. |
| Projection rebuild | Matrix update | Only on field of view or aspect change, not each frame. |
| Post effects tied to camera (depth of field, motion blur) | Fill rate | The real cost: budget them separately; do not drive them from a camera system that runs every frame without need. |
| Cinemachine | One brain update, per-camera evaluation of live and blending cameras | Disable cameras not in use; priority ties and many live cameras evaluate each frame. |

## Budgets (illustrative targets)

- Camera update under 0.1 ms on a mid-range PC at 60 fps, excluding the sweep; the sweep under 0.1 ms with a broad phase.
- Zero heap allocation per frame in managed engines: reuse hit buffers (`SphereCastNonAlloc`, a preallocated `RaycastHit[]`), vectors and query parameter objects. The TypeScript core allocates small objects per frame for clarity; in a hot loop with many cameras, pool or use a typed-array variant.
- Query rate: the sweep every frame is fine; a whisker fan can run every second frame and still feel instant if pull-in is done by the centre sweep.

## Queries and memory

- Use a dedicated collision layer for camera blockers; make props opt out. This is both faster and more correct than filtering by tag after the hit.
- Static geometry: build the camera query structure once (BVH over simplified proxies), refit on streaming. Dynamic objects: let the physics engine own them.
- Streaming worlds: a camera that moves into a chunk before its collision loads clips through walls. Delay camera entry or fade the screen until blockers are loaded around the pivot.
- Memory is trivial. Blend stack and cameras are tens of bytes each; assets for authored rigs (Cinemachine, Unreal camera assets) are the larger part.

## Measuring

1. Frame-time capture with and without the camera system enabled, at the target frame rate and at a deliberately low one (30 fps, 10 fps) with a high `dt`.
2. Profiler markers around: sweep, blend evaluation, framing. In Unity use `ProfilerMarker`; in Unreal `SCOPE_CYCLE_COUNTER` or Unreal Insights scopes; in Godot the monitors and `Time.get_ticks_usec()`; in Three.js `performance.now()` around the update.
3. Allocation check: run 60 seconds and confirm zero managed allocations per frame from the camera path (Unity Profiler GC Alloc, .NET counters, the browser Memory tab).
4. Stress: 6 interrupted blends in one second, 8 group members, the pivot inside geometry, a sweep that always hits. Frame time must stay flat.
