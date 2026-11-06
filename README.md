# Mysore Dasara: An Interactive Cultural Experience

A browser based 3D cultural exploration built with React 19, Vite, TypeScript, Three.js and React Three Fiber. Most models and all surface textures are generated procedurally in code, the elephant is an original model built by a Blender script, and the human figures are built in Blender from CC0 base models and animation clips (see [Credits](#credits)). The scenes are rendered with a physically based pipeline: soft shadow maps, image-based lighting, ambient occlusion, HDR bloom and filmic tone mapping.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Use `npm run build` to produce the static site in `dist/`, or `npm run preview` to preview that build.

## Explore

- **Royal Palace:** architectural facade, clickable arcades, customizable accent lighting, day/night change and aerial view.
- **Jamboo Savari:** walking-leg elephant animation, moving route, animated performers, start/pause/replay controls and a clickable cultural note.
- **Cultural Heritage Village:** clickable Yakshagana, instruments and folk arts pavilions.
- **Dasara Exhibition:** seven clickable simulated stalls, a rotating amusement ride and a discovery trail.
- **Torchlight Parade:** animated light formation and point-based fireworks with start/pause/replay and a cultural field note.

Drag to orbit, scroll to zoom, and use WASD for basic movement. Press `V` for aerial exploration, `E` to collect the open field note, and `Esc` to open settings. Sound is a quiet, original Web Audio drone and short melodic sequence. It uses no recordings and starts only after the user turns sound on and interacts with the page. Graphics quality changes pixel density and turns shadows off at Low quality. Keyboard movement is bounded and checks simple collision regions around major structures.

In a scene, use the camera icon in the top bar to save a 1920×1080 PNG of the current 3D view. Example captures for all five environments are in `screenshots/`.

## Architecture

```text
src/
  App.tsx                      Landing, scene selection, HUD, controls and settings
  scenes/World.tsx             Canvas, sky, sun/moon, IBL, fog, post-processing, camera rig, WASD walk
  scenes/Palace.tsx            Indo-Saracenic palace: arcades, onion domes, chhatris, bulb illumination
  scenes/Environments.tsx      Jamboo Savari, heritage village, exhibition grounds, torchlight parade
  scenes/Figures.tsx           Loads the glTF elephant, performers and instanced crowds; howdah and props
  scenes/Nature.tsx            Trees (foliage cards), coconut palms, hedges
  scenes/geometry.ts           Geometry builders: cusped arches, onion-dome lathe, hip roof, tapered tubes
  scenes/shared.tsx            Clickable landmarks, aimed spot lights, instancing helper
  systems/TextureSystem.ts     Procedural fBm textures: masonry, plaster, grass, earth, tiles, hide, cloth
  systems/AudioSystem.ts       User initiated generated ambience
  systems/CollisionSystem.ts   Scene footprints for keyboard movement
  styles.css                   Responsive cultural-exhibition design system
public/models/                 glTF models: elephant, person, crowd_male, crowd_female
tools/blender/                 Python scripts that build the models in Blender
screenshots/                   1920×1080 captures of the five 3D environments
```

### Rebuilding the models

`public/models/` is already built, so this is only needed to change a model. With Blender 5.2 installed:

```bash
blender --background --factory-startup --python tools/blender/build_elephant.py -- public/models
```

`build_people.py` also needs the free Quaternius packs listed under Credits:

```bash
blender --background --factory-startup --python tools/blender/build_people.py -- <Superhero_Male_FullBody.gltf> <Superhero_Female_FullBody.gltf> <UAL1_Standard.glb> public/models
```

## Three I's mapping

| VR principle | Implemented features |
| --- | --- |
| Immersion | Real-time 3D environments, orbit camera, atmospheric fog, day/night lighting, palace illumination, optional ambient audio |
| Interaction | Trackpad camera controls, WASD movement, clickable landmarks, cultural notes, discovery trail, event controls and lighting settings |
| Imagination | Aerial exploration, festival scene switching, controllable procession/parade states and customizable palace colours |

## Computer graphics concepts

| Concept | Where it is used |
| --- | --- |
| Procedural modelling | Cusped (multifoil) arch openings cut into extruded wall shapes; onion domes and finials from lathe profiles; hipped tile roofs built vertex by vertex; trunks, tusks and the elephant's trunk as tapered tubes along Catmull–Rom curves |
| Procedural texturing | Seeded fractal value noise (fBm) paints colour and height maps for ashlar masonry, plaster, grass, earth, paving, clay tiles, elephant hide and a zari-bordered caparison; height maps drive bump mapping; UVs are scaled to world units |
| Lighting | Directional sun/moon with PCF soft shadow maps, hemisphere sky light, image-based lighting from a procedural light-panel environment, point and spot lights for lamps, torches and palace floodlights |
| Post-processing | Screen-space ambient occlusion (N8AO), HDR bloom on emissive bulbs and flames, ACES filmic tone mapping, vignette and SMAA anti-aliasing |
| Atmosphere | Exponential distance fog and a gradient sky shader (sun glow by day; moon and star field by night) |
| Instancing | Thousands of palace bulbs, balusters, merlons, foliage cards, palm fronds, bunting and stall goods are instanced, as are crowds of low-poly posed figures tinted per instance |
| Digital content pipeline | Blender scripts fuse primitives with a voxel remesh, decimate to a game-ready mesh, bake a procedural hide shader from the dense mesh to colour and normal maps, weight the skin to a skeleton and export glTF |
| Skeletal animation | Rigged glTF characters played through an animation mixer with crossfades; per-bone clip blending lets a figure walk with its legs while its arms hold a torch or drum; an original elephant walk and idle keyframed by script (lateral-sequence gait, knee flexion, trunk, ears, tail) |
| Other animation | Ping-pong procession route; rotating giant wheel and torch ring; flickering flames; particle fireworks with gravity and fade |
| Interaction | Ray-cast object picking for field notes, orbit/zoom camera, WASD walking that moves camera and orbit target together, collision footprints |

Graphics quality: **Low** disables shadows and post-processing; **Medium** uses half-resolution ambient occlusion and 2048² shadows; **High** uses full-resolution ambient occlusion, 4096² shadows and up to 2× pixel density.

## Credits

| Asset | Source | Licence |
| --- | --- | --- |
| Human base meshes (Superhero Male and Female) | [Universal Base Characters](https://quaternius.itch.io/universal-base-characters) by Quaternius | CC0 1.0 |
| Walk, idle, torch, sitting, dance and driving clips | [Universal Animation Library](https://quaternius.itch.io/universal-animation-library) by Quaternius | CC0 1.0 |
| Coats, dhotis, turbans and crowd figures | Derived from the above by `tools/blender/build_people.py` | Project work |
| Elephant model, textures and animation | Generated by `tools/blender/build_elephant.py` | Project work |
| Palace, other scenes and all other textures | Generated in `src/` | Project work |

## Project notes

All scenes are original interpretations for an academic demonstration, not surveyed or photogrammetric replicas; the palace is inspired by the composition of Mysore Palace rather than measured from it. Audio is generated, not recorded. Performance has not been benchmarked on the target MacBook Air. The heaviest view, Jamboo Savari, draws about 1 million triangles per frame including the shadow pass; if the frame rate is low, choose **Low** or **Medium** in Settings.
