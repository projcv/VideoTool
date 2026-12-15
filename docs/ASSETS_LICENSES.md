# External & Starter 3D Asset License Registry

All 3D models, textures, and procedural kits bundled in this repository are **CC0 1.0 Universal (Public Domain)** or original project CC0 procedural exports, stored locally with **zero runtime network fetches**.

| Asset Pack / Asset | Author / Source | Source URL | License | Date Verified | Local Files Used |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Kenney-Compatible City & Roads Starter Kit** (procedural glTF 2.0 export normalized via `scripts/import-asset.ts`) | VideoTool CC0 Kit (compatible with Kenney City Kit Roads / Commercial sidecar schema) | https://kenney.nl/assets/city-kit-roads | CC0 1.0 | 2026-12-14 | `assets/models/city-roads/bus_shelter.glb`, `assets/models/city-roads/bus_stop_sign.glb`, `assets/models/city-roads/city_bus.glb`, `assets/models/city-roads/street_lamp.glb`, `assets/models/city-roads/bench_urban.glb`, `assets/models/city-roads/trash_bin.glb` |
| **Kenney-Compatible Furniture Starter Kit** (procedural glTF 2.0 export normalized via `scripts/import-asset.ts`) | VideoTool CC0 Kit (compatible with Kenney Furniture Kit sidecar schema) | https://kenney.nl/assets/furniture-kit | CC0 1.0 | 2026-12-14 | `assets/models/furniture/sofa_3seat.glb`, `assets/models/furniture/coffee_table.glb`, `assets/models/furniture/tea_cup.glb`, `assets/models/furniture/reading_desk.glb`, `assets/models/furniture/bookshelf_tall.glb`, `assets/models/furniture/chair_wood.glb` |
| **Kenney-Compatible Nature Starter Kit** (procedural glTF 2.0 export normalized via `scripts/import-asset.ts`) | VideoTool CC0 Kit (compatible with Kenney Nature Kit / Quaternius Stylized Nature sidecar schema) | https://kenney.nl/assets/nature-kit | CC0 1.0 | 2026-12-14 | `assets/models/nature/oak_tree.glb`, `assets/models/nature/pine_tree.glb`, `assets/models/nature/mossy_rock.glb`, `assets/models/nature/wooden_pier.glb`, `assets/models/nature/rowboat.glb` |
| **Procedural PBR Textures & PMREM IBL** | VideoTool Procedural Look Engine (`src/render/look/`) | Local repo (`src/render/look/ProceduralPbrTextures.ts`, `ProceduralIBL.ts`) | CC0 / MIT (Repo) | 2026-12-14 | Generated deterministically offline at runtime; zero external downloads |

## Importing Additional Kenney / Quaternius CC0 Packs
When importing official `.glb` / `.gltf` files from Kenney (`kenney.nl`, CC0) or Quaternius (`quaternius.com`, CC0):
1. Confirm the CC0 license on the pack's download page.
2. Run:
   ```bash
   npm run asset:import -- <path-to-model.glb> --pack <pack-name> --category <category> --license-url <url>
   ```
3. The CLI normalizes scale to meters, shifts pivot to bottom-center (`y = 0`), validates metric bounds, writes `assets/models/<pack>/<name>.glb` and sidecar `assets/models/<pack>/<name>.json`, and appends the verified license row to this file.
