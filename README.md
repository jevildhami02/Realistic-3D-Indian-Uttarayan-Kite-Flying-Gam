# KITE BATTLE

A browser-based 3D Indian Uttarayan kite flying game set above sunlit Ahmedabad rooftops, built with **React**, **TypeScript**, **Vite**, and **Babylon.js** (WebGPU when supported, reliable WebGL 2 fallback).

This repository implements **Phase 1**: the complete 3D environment, detailed deformable Patang kite model, wind & string tension physics, camera modes, desktop and mobile controls, procedural Web Audio soundscape, and full gaming HUD.

---

## Tech Stack

- **Engine**: `@babylonjs/core` (WebGPU + WebGL 2 fallback, PBR materials, custom sky shader, shadow mapping, particle confetti)
- **UI**: React 19 + TypeScript + Tailwind CSS v4 + Lucide icons
- **Build Tool**: Vite 8
- **Audio**: Zero-dependency procedural Web Audio synthesizer (rooftop wind, paper flutter, singing manjha tension hum, wooden firki reel clicks, khech whoosh, and kite-cut chime)

---

## Project Architecture

The Babylon.js simulation is strictly decoupled from React UI state so the 3D render loop never triggers per-frame React re-renders:

```text
src/
├── game/
│   ├── types.ts        # Shared types, kite themes, HUD snapshot contract
│   ├── textures.ts     # Procedural PBR DynamicTexture generators (paper, plaster, concrete, tanks, bamboo, clouds)
│   ├── audio.ts        # Procedural Web Audio synthesizer
│   ├── physics.ts      # Wind gust model, kite aerodynamics, tether constraint, tension & snap logic
│   ├── patang.ts       # Multi-part curved diamond Patang builder with live vertex deformation
│   ├── environment.ts  # Rayleigh/Mie sky shader, hero Ahmedabad rooftop terrace, skyline, wooden firki spool
│   └── engine.ts       # Main KiteBattleEngine (WebGPU/WebGL2 init, input, cameras, rivals, rings, loop)
├── components/
│   ├── TitleOverlay.tsx    # Full-viewport Title Screen with SVG lockup & live kite colorway selector
│   ├── HudOverlay.tsx      # Low-occlusion wind compass, status, score & string tension gauge
│   ├── MobileControls.tsx  # Virtual joystick + Reel / Release / Tug touch controls
│   └── PauseModal.tsx      # Pause / Manjha Snapped modal, Graphics Quality, Camera & Sensitivity settings
└── App.tsx                 # Isolated <canvas> lifecycle and throttled HUD state host
```

---

## Installation & Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Open the local URL shown by Vite (default `http://localhost:3000`).

---

## Production Build

```bash
npm run lint
npm run build
npm run preview
```

---

## Controls

### Desktop
- **Steer Kite**: `W` / `A` / `S` / `D` or Arrow keys
- **Reel In String**: `E` / `R` or Mouse Wheel Up
- **Release String (*Dheel*)**: `Q` / `Z` or Mouse Wheel Down
- **Sharp Tug (*Khech*)**: `Space` or `Shift` (boosts climb & widens rival cut radius)
- **Look Around**: Click & drag anywhere on the canvas
- **Cycle Camera**: `C` (`Terrace` / `Chase` / `Wide Sky`)
- **Mute Audio**: `M`
- **Pause / Settings**: `Esc` or `P`

### Mobile / Touch
- **Left Virtual Joystick**: Steer & climb/dive
- **Right Controls**: `Tug`, `Release`, and `Reel` buttons
- Touch controls auto-enable on coarse-pointer devices and can also be toggled in **Pause → Touch Pad**.

---

## Gameplay Features (Phase 1)

- Dynamic shifting Ahmedabad winter winds (`Calm` / `Steady` / `Breezy` / `Gusting`).
- Live catenary **manjha** string connecting the spinning rooftop **firki** spool directly to the kite's bridle (*kanna*) knot, sagging when slack and glowing amber/crimson under heavy tension.
- **String snap physics**: redlining tension above 96% for too long snaps your manjha.
- **Rival kites (*Pench*)**: weave close or tug past colorful neighboring kites to cut them (*Kai Po Che!*), triggering confetti bursts, subtle camera shake, brief hitstop, and score bonuses.
- **Golden thermal breeze rings**: glide through rings for lift, tension relief, and bonus points.
- **Graphics Quality**: `Auto` (detects hardware capabilities & software WebGL), `Low`, `Medium`, and `High`.
- **6 Patang Themes**: selectable live on the Title Screen or inside the Pause menu.

---

## Temporary Procedural Assets & Replacement Plan

Because this standalone web build avoids fragile external URLs and paid asset subscriptions, all 3D geometry and PBR textures are currently generated **procedurally in code** so the game loads offline with zero 404s. These are high-detail procedural assets, **not** photorealistic scanned meshes or real photography.

To upgrade visual realism further in future phases, replace each procedural system with CC0 / openly licensed assets dropped into `public/assets/` and loaded via `@babylonjs/loaders/glTF`:

| Current Procedural Asset | Source File | Recommended Upgrade Path |
| --- | --- | --- |
| Curved Indian diamond **Patang** mesh & bamboo frame | `src/game/patang.ts` | Author a high-poly Blender `.glb` with sculpted bamboo nodes, knotted cotton *kanna* bridle, paper thickness normal map, and cloth-sim morph targets. |
| **Patang** tissue paper graphics | `src/game/textures.ts` | Replace canvas patterns with 2K scanned translucent kite-paper albedo + translucency/roughness/normal PBR maps. |
| **Hero Rooftop & Cityscape** buildings | `src/game/environment.ts` | Load modular CC0 Indian architectural `.glb` kits (concrete facades, weathered parapet cornices, realistic Sintex tanks, solar heaters, wrought-iron railings) with baked ambient occlusion and LODs. |
| **Sky Dome & Clouds** | `src/game/environment.ts` | Replace the procedural GLSL sky shader + cloud cards with a daylight 4K `.env`/`.hdr` equirectangular skybox (e.g., Poly Haven clear winter sky) for real IBL reflections and clouds. |
| **Audio** (wind, crowd, Uttarayan rooftop ambience) | `src/game/audio.ts` | Layer CC0 field recordings of daytime wind, distant Ahmedabad terrace chatter, and crisp firki spool foley alongside the Web Audio synthesis. |

---

## Scope Notice

Per Phase 1 requirements, this build intentionally does **not** include multiplayer networking, user accounts/database persistence, AR features, or secondary games. Best scores are stored locally in `localStorage`.
