# borealis-rink-curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/1289959658wang-hue/borealis-rink-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/1289959658wang-hue/borealis-rink-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Borealis Rink** is an original offline 3D Nordic curling game built with Three.js WebGL2, custom GLSL planar ice reflections, volumetric light shafts, animated Aurora Borealis skylights, articulated 3D curling athletes with procedural lunge and sweeping animations, pinpoint inverse-curl aiming, authentic 5-Rock Free Guard Zone rules, tactical AI Skip, procedural Web Audio soundscape, and a chiseled crystalline ice-block winter-sport UI.

## Features

- **Authentic Curling Physics & Rules**: 120 Hz fixed-timestep simulation with asymmetric curl friction, sweeping drag reduction and curl straightening, elastic granite collisions with spin transfer, 5-Rock Free Guard Zone restoration, hog/back line enforcement, multi-end scoring, and hammer alternation.
- **Custom GLSL Shaders (100% Offline)**: Real-time planar mirror ice reflections with Schlick Fresnel pebbled-ice normals (`game/src/shaders/iceSurfaceShader.js`), animated Northern Lights skylight, overhead volumetric spotlight shafts, and chilled rink mist (`game/src/shaders/atmosphereShaders.js`).
- **3D Articulated Athletes & Camera Choreography**: Delivery crouch-and-lunge animation, synchronized dual-sweeper scrubbing with luminous frosted brush trails, Team Skip planting the target broom, macro House close-up cameras for Title and End scoring with smooth quintic pull-back swoop transitions, and `[V]` 2.5D/Overhead camera toggle.
- **Controls**: Move mouse to aim · Hold Left-Click or `Space` to charge weight, release to deliver · Hold Left-Click or `Space` while sliding to sweep · `Q` / `E` flip Out-Turn / In-Turn spin · `V` toggle 2.5D/Overhead camera · `Tab` / `Esc` scoreboard · `M` mute · `H` rules.

## Run it

```sh
node serve.ts --port 8080
```

Then open `http://127.0.0.1:8080/` in a desktop browser (Node 22+ standard library only, zero install, zero network requests). To package the submission dossier locally:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=4t91x55k&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
