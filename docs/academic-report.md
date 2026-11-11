# Mysore Dasara: Interactive 3D Cultural Experience

## 1. Introduction

Mysore Dasara is a desktop browser experience for exploring procedural, physically based 3D interpretations of festival landmarks and activities. The application combines a cinematic introduction, a scene selector and four connected 3D environments, plus a walk-in palace hall, explored in first person. It is designed as a Computer Graphics and Virtual Reality coursework prototype using the three I's as an organizing framework.

## 2. Problem statement

A static description or image gallery provides limited opportunity to inspect a cultural environment from different viewpoints or to control a festival scenario. This project explores how a browser based 3D environment can let a visitor move through simple scenes, select interpretive notes and control selected events.

## 3. Objectives

- Build a responsive desktop browser experience with a clear landing and scene selection flow.
- Represent the palace and its durbar hall, the Jamboo Savari procession, the torchlight parade and Chamundi Hill, favouring depth in a few places over breadth.
- Run comfortably on a laptop without overheating it.
- Put the visitor inside the festival in first person, and make objects in the world operable rather than decorative.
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

`App.tsx` owns the landing/selection/world flow, scene choice, settings, discovery progress and event state. `scenes/World.tsx` owns the Canvas and rendering pipeline: gradient sky, sun or moon with soft shadows, hemisphere fill, image-based lighting, fog, the post-processing chain, the camera rig and keyboard walking. Scene content is split by subject: `Palace.tsx` (architecture and night illumination), `Environments.tsx` (procession, village, exhibition and parade), `Figures.tsx` (loads the glTF elephant, performers and crowds) and `Nature.tsx` (trees and palms). `geometry.ts` holds reusable geometry builders, and `systems/TextureSystem.ts` paints every surface texture from seeded fractal noise at start-up. `tools/blender/` holds the Python scripts that build the glTF models in `public/models/`. `Player.tsx` is the first-person controller, `Interaction.tsx` is the crosshair targeting system, and `Backdrop.tsx` provides the distant hills, city and gateways. `systems/GameState.ts` holds state shared by the 3D world and the HUD, `systems/CollisionSystem.ts` provides walkable space (bounds, solids, platforms, ramps and moving obstacles), and `systems/AudioSystem.ts` synthesises a spatial soundscape.

## 7. The three I's of VR

| Principle | Current implementation |
| --- | --- |
| Immersion | A visible, animated body under a first-person view at eye height: your feet and stride when you look down, a hand that reaches out when you use something, and flames held in your hands. First-person view with pointer-lock mouse-look, head bob and surface-dependent footsteps; collision and climbable steps; riding the howdah and giant wheel and sitting on the throne from their own point of view; a carried torch or lantern that lights the surroundings; generated spatial audio; a HUD that disappears while exploring. |
| Interaction | Crosshair targeting and `E` or click to use operable objects: wall switches, levers and street lamps, drums, a bell, a fountain, firework mortars, two flame-carrying chains (torch to cauldron, temple lamp to the nine lamps), and the procession itself. The user starts these events, so nothing runs on its own pace by default. |
| Imagination | Flying like Garuda; changing the hour across dawn, midday, dusk and night; walking into a palace hall; gateways joining the places under one skyline; and the Nine Nights, where lighting each lamp tells part of the legend and the ninth brings on the night, a sky mandala and rising lanterns. |

## 8. Computer Graphics concepts

- **Procedural modelling:** palace arcades are 2D shapes with cusped (multifoil) arch holes extruded into walls; onion domes, finials, balusters and columns are lathe (surface-of-revolution) profiles; village roofs are hipped meshes built vertex by vertex; trunks, tusks, tails and the elephant's trunk are tubes swept along Catmull–Rom splines with a variable radius.
- **Transformations and hierarchy:** jointed limbs are nested groups (hip → knee, shoulder → elbow) so a child rotation composes with its parent; the procession is one parent group translated along the route and rotated at each end.
- **Camera and projection:** a perspective camera with a yaw and pitch controller at 72° field of view; rides attach the camera to moving anchors and carry the carrier's rotation into the view; an orbiting aerial view remains available at 45°.
- **Picking:** each frame a ray from the view centre is tested against invisible proxy boxes, with actions ranked above notes, so targeting is independent of mesh complexity.
- **Lighting and shading:** physically based (metal/roughness) materials; a directional sun or moon with PCF soft shadow maps; hemisphere sky light; image-based lighting from a procedurally rendered light-panel environment for reflections on gilded metal; point and spot lights for lamps, torches and floodlights.
- **Texture mapping:** colour and height maps generated from seeded fractal Brownian motion noise (masonry, plaster, grass, earth, paving, clay tiles, elephant hide and a zari-bordered caparison); height maps are used as bump maps; UVs are rescaled to world units so textures keep a constant physical size; foliage uses alpha-tested leaf-cluster cards.
- **Post-processing:** screen-space ambient occlusion (N8AO), HDR bloom applied only to emissive values above 1.0 (palace bulbs, string lights, torch flames, fireworks), ACES filmic tone mapping, vignette and SMAA anti-aliasing.
- **Instancing:** thousands of repeated objects (palace bulbs, balusters, foliage cards, palm fronds, bunting, stall goods and crowd figures) are drawn with instanced meshes to keep draw calls low.
- **Architectural modelling:** the Chamundi gopuram is assembled by a script from parametric parts in the Dravidian vocabulary: an adhishthana moulded base, pilasters and sculpture niches, seven tapering tiers each crowned by a parapet of kuta, shala and panjara shrines with horseshoe-arched gables, and a wagon-vault crown with seven kalashas. About 150 low-poly deity figures fill the niches. Colour and ambient occlusion are baked into a single 2048 px texture, so the detail costs no extra lighting at runtime (about 89,000 triangles).
- **Digital content pipeline:** Blender scripts build the elephant by fusing primitives with a voxel remesh, decimating to about 26,000 triangles, baking a procedural hide shader from the dense mesh into colour and normal maps, weighting the skin to a skeleton by bone distance, keyframing its clips and exporting glTF. Performers begin as CC0 rigged human bases; their clothes are cut from the body mesh by bone weight so they inherit its skinning.
- **Skeletal animation:** skinned meshes are driven by an animation mixer with crossfades. Clips are blended per bone so a figure can walk with its legs while its arms hold a torch or drum, and props follow the hand bones each frame.
- **Animation and particles:** an elephant lateral-sequence gait with knee flexion; a rotating giant wheel and torch formation; flickering flames; fireworks as a point-sprite particle system with ballistic motion, drag and fading.
- **Atmosphere:** exponential fog and a gradient sky shader with a sun glow by day, and a moon and star field by night.
- **Collision:** per-axis tests let the player slide along solids; a height function with platforms and ramps supports stairs, with a step limit that stops the player at high ledges; moving obstacles such as the elephant push the player aside.
- **First-person body:** the player is the same rigged figure as the performers, standing under the camera with its head collapsed and the near clipping plane trimming the collar. Its animation is chosen from movement each frame (idle, walk, jog played forwards or backwards, sit, fly), with an upper-body clip blended in per bone for reaching and for holding flames between both hands.
- **Power use:** rendering runs on demand and is paced by a frame driver (60 fps in play, 30 with the battery saver, 24 behind menus); resolution is capped at one pixel per CSS pixel on Medium and lowered automatically by a performance monitor; shadows are refreshed every other frame on Medium; crowd motion runs in the vertex shader.
- **Lighting efficiency:** the sun's shadow frustum follows the player in fixed steps to avoid shimmer, and switchable lights stay allocated at zero intensity, because changing the number of lights would force shader recompilation and a visible stutter.
- **Sound:** all audio is synthesised with Web Audio, using HRTF panners for positioned sources and a listener updated from the camera.

## 9. Design and implementation

The visual system uses a dark navy base, warm gold accents, ivory text, restrained borders and serif display typography. The landing screen keeps the title and call to action in the foreground while the palace remains visible behind it. Scene selection offers five direct entry points. In a scene, a top navigation bar changes environments without returning to the landing page. Field notes are selected by clicking scene objects and can be added to the cultural trail.

## 10. Results and verification

The production build completes with `npm run build`, and TypeScript checks pass. All four places and the hall were checked in the browser. Interactions in every scene were exercised through the same input path as a user's key presses and the results checked, including the light circuits, stairs, rides, the torch-and-cauldron chain and all nine lamps. Five 1920×1080 captures are included in `screenshots/`. At 1920×1080 on Medium, triangles per frame including shadow passes were about 0.93 million in Jamboo Savari, 0.70 million in the parade and the palace forecourt, and under 0.1 million in the hall and on the hilltop.17 million in Jamboo Savari (1,181 draw calls), 0.69 million in the parade, 0.59 million in the palace, and under 0.1 million in the village, exhibition, hall and hilltop. The bundle is split into separate vendor chunks (Three.js, React Three Fiber, Drei and the post-processing library). No measured frame-rate or device benchmark is claimed.

## 11. Limitations

- Scenes are interpretations, not photogrammetry; the palace follows the overall composition of Mysore Palace but is not measured from it.
- Human figures use third-party CC0 base meshes and clips (credited in the README), adapted with simple costumes. Their proportions are heroic rather than typical, and there are small gaps at the garment seams when viewed up close.
- Crowds are static instanced figures, low in detail when viewed up close, and they do not react to the player.
- Buildings beyond the walkable areas are simple shapes, and the palace wings cannot be entered; only the central arch leads inside.
- Flight ignores collision. Mouse capture depends on the browser's pointer-lock support; dragging to look is the fallback.
- Automated checks exercised the logic with stepped frames, so real-time feel and actual device temperature should be judged by a person using the application.
- The player's body uses the performers' heroic proportions, and its stride can slide slightly when strafing because the walk clip is played forwards or backwards only.
- The temple and Nandi are interpretations in the style of the originals, not measured reconstructions; niche figures are generic, not identifiable deities.
- The elephant's skin weights are distance-based rather than hand painted, and its clips are hand-authored by script rather than motion captured.
- Audio is generated ambient tone, not recorded festival music or crowd audio.
- Movement collision uses rectangular footprints, not detailed collision meshes.
- Textures are generated at 512×512 at start-up, which adds a short delay on first load.
- Performance has not been measured across devices. Ambient occlusion and soft shadows are the most expensive features, and the Low setting turns both off.

## 12. Future enhancements

Add culturally reviewed interpretive content; licensed or original festival recordings; a crowd that reacts to the procession; WebXR headset support; and target-device frame-time measurements. Add a report appendix with selected scene captures if a submission format requires embedded images.

## 13. Conclusion

The prototype places the visitor inside four connected environments in first person and makes the festival respond to them, while exposing core graphics techniques in source code. It provides a working foundation for a semester project and makes its procedural scope and unmeasured performance limits explicit.
