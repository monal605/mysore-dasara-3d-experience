# Mysore Dasara: An Interactive Cultural Experience

A first-person 3D cultural experience for the browser, built with React 19, Vite, TypeScript, Three.js and React Three Fiber. Most models and all surface textures are generated procedurally in code, the elephant is an original model built by a Blender script, and the human figures are built in Blender from CC0 base models and animation clips (see [Credits](#credits)). The scenes are rendered with a physically based pipeline: soft shadow maps, image-based lighting, ambient occlusion, HDR bloom and filmic tone mapping.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Use `npm run build` to produce the static site in `dist/`, or `npm run preview` to preview that build.

## How it plays

You walk through the festival in first person. Click to capture the mouse, then:

| Input | Action |
| --- | --- |
| Mouse | Look around (dragging also works) |
| `W` `A` `S` `D` | Walk, hold `Shift` to run, `Space` to jump |
| `E` or click | Use whatever the crosshair is on |
| `Q` | Throw marigold petals |
| `G` | Set down what you are carrying |
| `F` | Fly like Garuda (`Space` up, `C` down) |
| `T` | Change the hour: dawn, midday, dusk, night |
| `V` | Aerial view |
| `X` | Close a field note |
| `Esc` | Release the mouse and show the menu |

## Places and what you can do

- **The Royal Palace:** throw the switchboard's levers to light the arcades, domes and floodlights, each running along its outline; change the lighting colour; ring the bell; open the fountain valve; climb the steps and walk through the great arch.
- **The Durbar Hall:** a walk-in hall with wall switches for each chandelier, the skylight shutters and a throne spotlight. Sit on the throne.
- **Jamboo Savari:** signal the drummers to march, offer the elephant sugarcane, climb into the howdah and ride the road past shops and crowds to the clock tower. Each street lamp has its own switch.
- **Cultural Heritage Village:** light each veranda's oil lamp, play three drums, draw water from the well and cue a Yakshagana performer.
- **Dasara Exhibition:** start and stop the giant wheel and its lights, ride a gondola, work each stall's pull cord and carry a lantern through the fair.
- **Torchlight Parade:** take a torch from the rack, carry it to the cauldron to begin the parade, and fire the mortars yourself.
- **Chamundi Hill:** light the nine lamps of Navaratri above the city. Each tells part of the Mahishasura legend; the ninth brings on the night, a mandala across the sky and rising lanterns.

Stone gateways walk you from one place to the next. Reading a field note adds it to your stories. Sound is generated live with positioned sources, so headphones let you hear where a drum or firework is.

In the aerial view, the camera icon saves a PNG of the current view. Captures of all seven environments are in `screenshots/`.

## Architecture

```text
src/
  App.tsx                      Landing, scene selection, HUD, controls and settings
  scenes/World.tsx             Canvas, time of day, sky, lights, fog, post-processing, scene switching
  scenes/Player.tsx            First-person controller, riding, flight, carried objects, petals
  scenes/Interaction.tsx       Crosshair targeting, interactable objects, switches and levers
  scenes/Backdrop.tsx          Distant hills, instanced city, gateways between scenes
  scenes/Durbar.tsx            Walk-in hall with working switches and the throne
  scenes/Chamundi.tsx          Hilltop, temple gateway, nine lamps, sky mandala and lanterns
  scenes/Palace.tsx            Indo-Saracenic palace: arcades, onion domes, chhatris, bulb illumination
  scenes/Environments.tsx      Jamboo Savari, heritage village, exhibition grounds, torchlight parade
  scenes/Figures.tsx           Loads the glTF elephant, performers and instanced crowds; howdah and props
  scenes/Nature.tsx            Trees (foliage cards), coconut palms, hedges
  scenes/geometry.ts           Geometry builders: cusped arches, onion-dome lathe, hip roof, tapered tubes
  scenes/shared.tsx            Shared types, aimed spot lights, instancing helper
  systems/TextureSystem.ts     Procedural fBm textures: masonry, plaster, grass, earth, tiles, hide, cloth
  systems/GameState.ts         State shared by the 3D world and the HUD
  systems/AudioSystem.ts       Generated soundscape with spatial one-shots and rhythm loops
  systems/CollisionSystem.ts   Bounds, solid shapes, platforms, ramps and moving obstacles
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
| Immersion | Eye-level first-person view with mouse-look, head bob and footsteps that vary by surface; climbable steps and collision; riding the howdah, giant wheel and throne from their own point of view; carrying a torch or lantern that lights the world; spatial generated sound; chrome-free HUD while exploring |
| Interaction | Crosshair targeting of about 70 operable objects: wall switches, levers, street lamps, oil lamps, drums, a bell, a well, a fountain, mortars, a torch-and-cauldron chain and the procession itself; objects animate, sound and change the world in response |
| Imagination | Flying like Garuda; changing the hour; walking into a palace hall; connected places with a city and hills beyond them; lighting the nine lamps of a legend, which answers with a mandala in the sky |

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
| Interaction | Per-frame ray casting from the view centre against invisible proxy boxes, per-axis collision sliding, step-height climbing, moving-obstacle push-out, and attaching the camera to moving anchors for rides |
| Audio | Web Audio synthesis (no recordings) with HRTF panning, distance roll-off and a listener that follows the player |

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

All scenes are original interpretations for an academic demonstration, not surveyed or photogrammetric replicas; the palace, hall and temple gateway are inspired by the real places rather than measured from them, and the legend is retold in brief. Audio is generated, not recorded. Performance has not been benchmarked on the target MacBook Air. The heaviest view, Jamboo Savari, draws about 1.2 million triangles in about 1,200 draw calls per frame, including the shadow pass; if the frame rate is low, choose **Low** or **Medium** in Settings.
