# Mysore Dasara: Interactive 3D Cultural Experience

## 1. Introduction

Mysore Dasara is a desktop browser experience for exploring procedural, physically based 3D interpretations of festival landmarks and activities. The application combines a cinematic introduction, a scene selector and five interactive 3D environments. It is designed as a Computer Graphics and Virtual Reality coursework prototype using the three I's as an organizing framework.

## 2. Problem statement

A static description or image gallery provides limited opportunity to inspect a cultural environment from different viewpoints or to control a festival scenario. This project explores how a browser based 3D environment can let a visitor move through simple scenes, select interpretive notes and control selected events.

## 3. Objectives

- Build a responsive desktop browser experience with a clear landing and scene selection flow.
- Represent the palace, procession, heritage village, exhibition and torchlight parade using original lightweight geometry.
- Demonstrate perspective viewing, object transforms, material differences, lighting and animation.
- Make scenes discoverable through trackpad friendly orbit controls, keyboard movement, clickable objects and event controls.
- Keep setup local and avoid a required backend or remote 3D asset dependency.

## 4. Background

The experience uses real-time rasterized 3D graphics. A perspective camera projects scene geometry onto the browser canvas. Object transforms position, orient and scale the procedural models. Standard and metallic materials distinguish architectural surfaces, fabric, ground and metal accents. Ambient and directional illumination provide base lighting, while point lights and emissive materials add palace and parade lighting. Animation is produced by updating group transforms over time.

The cultural information is intentionally introductory. The palace is described through its recognizable arcade, domes and Indo-Saracenic architectural vocabulary. Jamboo Savari is presented as a decorated-elephant procession. Yakshagana is identified as a performance tradition of coastal Karnataka combining dance, music, dialogue and costume. The prototype should not be treated as a surveyed historical reconstruction.

## 5. System requirements

- Current desktop browser with WebGL support.
- Node.js and npm for development.
- React 19, Vite, TypeScript, Three.js, React Three Fiber and Drei.
- Keyboard and trackpad input; no headset, controller, backend or database is required.

## 6. System architecture

`App.tsx` owns the landing/selection/world flow, scene choice, settings, discovery progress and event state. `scenes/World.tsx` owns the Canvas and rendering pipeline: gradient sky, sun or moon with soft shadows, hemisphere fill, image-based lighting, fog, the post-processing chain, the camera rig and keyboard walking. Scene content is split by subject: `Palace.tsx` (architecture and night illumination), `Environments.tsx` (procession, village, exhibition and parade), `Figures.tsx` (loads the glTF elephant, performers and crowds) and `Nature.tsx` (trees and palms). `geometry.ts` holds reusable geometry builders, and `systems/TextureSystem.ts` paints every surface texture from seeded fractal noise at start-up. `tools/blender/` holds the Python scripts that build the glTF models in `public/models/`. `systems/CollisionSystem.ts` provides footprints for movement, and `systems/AudioSystem.ts` creates user initiated Web Audio tones.

## 7. The three I's of VR

| Principle | Current implementation |
| --- | --- |
| Immersion | Interactive 3D scenes, orbit camera, atmospheric fog, palace day/night lighting, point lights, animated procession and optional generated ambient tones. |
| Interaction | Trackpad orbit and zoom, WASD movement with simple scene collision regions, clickable scene objects, field notes, story collection, event start/pause/replay, scene navigation and lighting controls. |
| Imagination | Aerial view, user selected festival scenes, customizable palace accent colour, controllable parade lights and a simulated procession route. |

## 8. Computer Graphics concepts

- **Procedural modelling:** palace arcades are 2D shapes with cusped (multifoil) arch holes extruded into walls; onion domes, finials, balusters and columns are lathe (surface-of-revolution) profiles; village roofs are hipped meshes built vertex by vertex; trunks, tusks, tails and the elephant's trunk are tubes swept along Catmull–Rom splines with a variable radius.
- **Transformations and hierarchy:** jointed limbs are nested groups (hip → knee, shoulder → elbow) so a child rotation composes with its parent; the procession is one parent group translated along the route and rotated at each end.
- **Camera and projection:** a perspective camera with orbit, pan and zoom; WASD movement translates the camera and the orbit target together; an aerial viewpoint is available.
- **Lighting and shading:** physically based (metal/roughness) materials; a directional sun or moon with PCF soft shadow maps; hemisphere sky light; image-based lighting from a procedurally rendered light-panel environment for reflections on gilded metal; point and spot lights for lamps, torches and floodlights.
- **Texture mapping:** colour and height maps generated from seeded fractal Brownian motion noise (masonry, plaster, grass, earth, paving, clay tiles, elephant hide and a zari-bordered caparison); height maps are used as bump maps; UVs are rescaled to world units so textures keep a constant physical size; foliage uses alpha-tested leaf-cluster cards.
- **Post-processing:** screen-space ambient occlusion (N8AO), HDR bloom applied only to emissive values above 1.0 (palace bulbs, string lights, torch flames, fireworks), ACES filmic tone mapping, vignette and SMAA anti-aliasing.
- **Instancing:** thousands of repeated objects (palace bulbs, balusters, foliage cards, palm fronds, bunting, stall goods and crowd figures) are drawn with instanced meshes to keep draw calls low.
- **Digital content pipeline:** Blender scripts build the elephant by fusing primitives with a voxel remesh, decimating to about 26,000 triangles, baking a procedural hide shader from the dense mesh into colour and normal maps, weighting the skin to a skeleton by bone distance, keyframing its clips and exporting glTF. Performers begin as CC0 rigged human bases; their clothes are cut from the body mesh by bone weight so they inherit its skinning.
- **Skeletal animation:** skinned meshes are driven by an animation mixer with crossfades. Clips are blended per bone so a figure can walk with its legs while its arms hold a torch or drum, and props follow the hand bones each frame.
- **Animation and particles:** an elephant lateral-sequence gait with knee flexion; a rotating giant wheel and torch formation; flickering flames; fireworks as a point-sprite particle system with ballistic motion, drag and fading.
- **Atmosphere:** exponential fog and a gradient sky shader with a sun glow by day, and a moon and star field by night.
- **Collision:** keyboard movement is bounded by the scene area and blocked by rectangular footprints of the palace, houses, stalls, giant wheel and parade dais.

## 9. Design and implementation

The visual system uses a dark navy base, warm gold accents, ivory text, restrained borders and serif display typography. The landing screen keeps the title and call to action in the foreground while the palace remains visible behind it. Scene selection offers five direct entry points. In a scene, a top navigation bar changes environments without returning to the landing page. Field notes are selected by clicking scene objects and can be added to the cultural trail.

## 10. Results and verification

The production build completes with `npm run build`, and TypeScript checks pass. All five environments were checked in the browser by day and by night (the parade is night only), including the procession and parade start/pause/replay controls. Five 1920×1080 captures are included in `screenshots/`. At 1920×1080 on High, triangles per frame including shadow passes were about 0.97 million in Jamboo Savari, 0.68 million in the parade, 0.58 million in the palace and under 0.1 million in the village and exhibition. The bundle is split into separate vendor chunks (Three.js, React Three Fiber, Drei and the post-processing library). No measured frame-rate or device benchmark is claimed.

## 11. Limitations

- Scenes are interpretations, not photogrammetry; the palace follows the overall composition of Mysore Palace but is not measured from it.
- Human figures use third-party CC0 base meshes and clips (credited in the README), adapted with simple costumes. Their proportions are heroic rather than typical, and there are small gaps at the garment seams when viewed up close.
- Crowds are static instanced figures, low in detail when viewed up close.
- The elephant's skin weights are distance-based rather than hand painted, and its clips are hand-authored by script rather than motion captured.
- Audio is generated ambient tone, not recorded festival music or crowd audio.
- Movement collision uses rectangular footprints, not detailed collision meshes.
- Textures are generated at 512×512 at start-up, which adds a short delay on first load.
- Performance has not been measured across devices. Ambient occlusion and soft shadows are the most expensive features, and the Low setting turns both off.

## 12. Future enhancements

Add culturally reviewed interpretive content; licensed/original festival recordings; explicit collision geometry; low-poly instancing for repeated props; and target-device frame-time measurements. Add a report appendix with selected scene captures if a submission format requires embedded images.

## 13. Conclusion

The prototype demonstrates a complete browser navigation flow and five selectable interactive scenes while exposing core graphics techniques in source code. It provides a working foundation for a semester project and makes its procedural scope and unmeasured performance limits explicit.
