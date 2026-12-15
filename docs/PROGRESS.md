# Tiến độ triển khai nâng cấp Bối cảnh, Tỷ lệ Thế giới & Góc máy (v3.3)

| Mốc | Nội dung | Trạng thái | Tệp chính |
| :--- | :--- | :--- | :--- |
| **R0** | Kiểm toán hiện trạng 16 bối cảnh, tỷ lệ đạo cụ, rò rỉ HUD `SH001`, định nghĩa PA1 | Hoàn thành | `docs/SCENE_REALISM_AUDIT.md` |
| **R1** | Hệ tỷ lệ thế giới (`worldScale`), mô hình phối cảnh (`cameraModel`), đạo diễn tự động (`autoDirect`), kiểm lỗi logic (`sceneValidator`), mở rộng Zod schema & nhãn tiếng Việt | Hoàn thành | `src/scene/worldScale.ts`, `src/scene/cameraModel.ts`, `src/scene/autoDirect.ts`, `src/scene/sceneValidator.ts`, `src/shared/schemas.ts`, `src/shared/assets.ts`, `src/shared/scriptSpec.ts` |
| **R2** | Bộ hồ sơ tham chiếu vật lý (`SceneReference`) cho 16 bối cảnh dựng sẵn + 7 custom styles & tài liệu `REFERENCE.md` | Hoàn thành | `src/scene/refs/types.ts`, `src/scene/refs/index.ts`, `docs/scene-refs/REFERENCE.md` |
| **R3** | Tiếp đất, bóng đổ hướng nắng, thẻ khung cho `overlay` props, tỷ lệ chiều sâu và lọc cảnh báo | Hoàn thành | `src/scene/composer.ts` |
| **R4** | Dựng lại toàn bộ 16 bối cảnh đa lớp 6 tầng (`sky/far/mid/nearGround/dynamic/fgOverlay`), 3 thời điểm `day/sunset/night`, 4 góc máy & LRU `RenderTexture` baking (tối đa 16 texture cho GPU 4GB) | Hoàn thành | `src/scene/enhancedBackgrounds.ts`, `src/styles/cache.ts`, `src/styles/looks/paintedDepth.ts` |
| **R5** | Phối cảnh camera, `shotSize`, `pull-out`/`follow`, thị sai đa lớp thật (`0.08/0.24/0.54/1.0/1.26`), tích hợp `autoDirect` | Hoàn thành | `src/styles/cameras.ts`, `src/scene/composer.ts`, `src/render/frameRenderer.ts` |
| **R6** | Tối ưu cache bộ đệm `StyleResourceCache`, tách Preview HUD (`showShotCodeHud`) vs Export HUD (`exportShowShotCodeHud: false`) | Hoàn thành | `src/styles/cache.ts`, `src/renderer/services/exporter.ts`, `src/server/ffmpegService.ts` |
| **R7** | Tải ảnh nền ngoài (PNG/JPG/WEBP ≤ 10MB, kiểm tra magic bytes & path confinement) + `horizonY`, `pxPerMeter`, `parallaxStrength`, `licenseNote` | Hoàn thành | `src/server/projectStore.ts`, `server.ts`, `src/renderer/services/apiClient.ts`, `src/renderer/services/externalBgLoader.ts`, `src/renderer/features/script/ShotDetailEditor.tsx` |
| **R8** | Giao diện điều khiển (`StyleStudioSection`, `ShotDetailEditor`, `PreviewView`, `ExportView`), **Thư viện bối cảnh 16 mẫu** (`SceneGalleryDialog`) xuất ảnh PNG so sánh, bộ kiểm thử `sceneRealism.test.ts`, đồng bộ `SCRIPT_JSON_GUIDE.md` & tài liệu kiến trúc | Hoàn thành | `src/renderer/features/preview/SceneGalleryDialog.tsx`, `src/scene/__tests__/sceneRealism.test.ts`, `SCRIPT_JSON_GUIDE.md`, `docs/DECISIONS.md`, `PROJECT_ARCHITECTURE.md`, `THIRD_PARTY_NOTICES.md` |

---

# Tiến độ nâng cấp Bối cảnh 3D, Khung hình Nhân vật & Thế giới Liên kết (v4.0 — AGENT_TASKS_3D_SCENES)

## Bảng theo dõi các Phase (P0 → P7)

| Phase | Nội dung | Trạng thái | Ghi chú / Tệp chính |
| :--- | :--- | :--- | :--- |
| **P0** | Audit codebase, tái hiện lỗi hiển thị nhân vật/phòng khách (`fixtures/bug-character-visibility.json`), chẩn đoán nguyên nhân gốc | Hoàn thành | `fixtures/bug-character-visibility.json`, `docs/PROGRESS.md` |
| **P1** | Sửa triệt để hiển thị nhân vật & phòng khách 3D, Safe Zones dùng chung 9:16 & 16:9, sửa lỗi tỉ lệ 16:9 trong `ThreeStageRenderer`, chuẩn hóa tỉ lệ mét + `validateSceneScale()`, nâng cấp hình học phòng khách + ánh sáng + tắt bụi mặc định | Hoàn thành | `src/layout/safeZones.ts`, `src/scene/threeStageRenderer.ts`, `src/scene/threeScenes.ts`, `src/scene/composer.ts`, `src/scene/worldScale.ts`, `src/remotion/RemotionCaptionOverlay.tsx`, `src/styles/captions.ts`, `src/scene/__tests__/scene3dFramingAndScale.test.ts` |
| **P2** | Kiến trúc lõi `src/scene3d/` (`SceneRegistry`, `SceneDefinition`, `Anchors`, `WalkableMap` A*, `CameraRigs`, `LightingPresets`, `ScaleValidator`, `Quality`), migrator 2D → 3D tự động định tuyến trong `buildThreeScene` & giữ tương thích ngược | Hoàn thành | `src/scene3d/core/*`, `src/scene3d/index.ts`, `src/scene3d/__tests__/scene3dCore.test.ts` |
| **P3** | `MaterialLibrary`, `RoomShellGenerator` tham số hóa, `PropKit` (13 props tái sử dụng + `scatterPropsInArea`), `SceneBuilder`, mở rộng lên **40 bối cảnh 3D** phủ đủ **10 thể loại (≥ 3 cảnh/thể loại)**, CLI `scene:validate` / `scene:catalog` / `scene:new` | Hoàn thành | `src/scene3d/kits/*`, `src/scene3d/scenes/expandedScenes.ts`, `scripts/sceneTools.ts`, `docs/SCENE_CATALOG.md` |
| **P4** | Hệ thống nhân vật 3D modular `CharacterSpec` + `PartRegistry` + `ProceduralRig` (13 clips & viseme lip-sync) + 10 `ROLE_PRESETS` Việt Nam + `CharacterFactory` (`fromSeed`, `fromPreset`, `buildThreeCharacter`, `toLegacyStudioCharacter`) + UI `ModularCharacterCreator` tích hợp trong `CharactersView` | Hoàn thành | `src/characters/*`, `src/renderer/features/characters/ModularCharacterCreator.tsx`, `src/characters/__tests__/characters.test.ts` |
| **P5** | Hệ thống tương tác tất định (`InteractionSystem`, A* pathing, Anchor occupancy + fallback, 2-bone IK, capsule-vs-AABB, `GazeController`, `PropStateMachine`, `sync` group handoff, suy diễn hội thoại, validator) + tài liệu hướng dẫn | Hoàn thành | `src/interaction/*`, `docs/INTERACTION_GUIDE.md`, `src/interaction/__tests__/interactionSystem.test.ts` |
| **P6** | Hệ thống Thế giới liên kết (`src/world/`: `WorldDefinition`, `Biomes`, `WorldHeightmap`, `InstancedMesh` scatter, bidirectional `Portal`, `Route` Dijkstra planner, `Transitions`, `WorldState` continuity checker, `coastal_valley_01` 5 vùng, `WorldBuilder`, CLI `world:*`) | Hoàn thành | `src/world/*`, `scripts/worldTools.ts`, `docs/WORLD_CATALOG.md`, `src/world/__tests__/worldSystem.test.ts` |
| **P7** | Đồng bộ schema (`ShotSchema.actions/location/worldTransition`, `ScriptSchema.world`), cập nhật `geminiService.ts` nhận diện 40 cảnh 3D & thế giới, xuất catalog tự động, kiểm thử đầy đủ & xác minh build/lint | Hoàn thành | `src/shared/schemas.ts`, `src/server/geminiService.ts`, `PROJECT_ARCHITECTURE.md`, `docs/PROGRESS.md` |

## Báo cáo Kiểm toán P0 (Audit & Root-Cause Diagnosis)

### 1. Hiện trạng Kiến trúc & Thống kê Baseline
- **Stack**: React 19 + TypeScript (strict) + Vite 8 + Tailwind CSS v4 + PixiJS v8 (`autoStart: false`) + Three.js (`0.187.0`) + Remotion 4 + Zod v4 + Express (`server.ts`) + FFmpeg RGBA pipe.
- **Số bối cảnh 3D hiện có trong `src/scene/threeScenes.ts`**: 26 bối cảnh dựng sẵn + 7 kiểu `customBackground` (đã có nền tảng Three.js trong `ThreeStageRenderer` nhưng vẫn còn fallback 2D `backgrounds.ts` và 2.5D `enhancedBackgrounds.ts`).
- **Tồn đọng 2D thuần cần loại bỏ ở P2**:
  - `src/scene/backgrounds.ts` (vẽ nền 2D PixiJS thuần)
  - `src/scene/enhancedBackgrounds.ts` (vẽ nền đa lớp 2D PixiJS fallback)
  - `src/styles/looks/paintedDepth.ts` (lớp lưới sàn 2D & hạt bụi cưỡng bức)
- **Baseline Test (`npx vitest run` trước chỉnh sửa)**: 112/115 passed, 3 failed sẵn có (2 test trong `src/styles/__tests__/styles.test.ts` còn kiểm tra cứng số `18` bối cảnh sau khi kho bối cảnh tăng lên `26`; 1 test trong `src/server/__tests__/exportPipeline.test.ts` kỳ vọng chuỗi lỗi FFmpeg cũ).

### 2. Chẩn đoán Nguyên nhân gốc các lỗi hiển thị (Task 1.2)
1. **Lỗi tỷ lệ khung hình 16:9 bị méo & nhân vật tụt khỏi đáy khung hình (Triệu chứng A & F)**:
   - `src/scene/threeStageRenderer.ts:138-139`: `init()` kẹp cứng `targetW ∈ [270..540]` và `targetH ∈ [480..960]`. Khi render khung ngang 16:9 (`1920×1080` hoặc `960×540`), `targetW` bị ép về `540` còn `targetH` là `540` hoặc `960` → `camera.aspect` sai lệch nghiêm trọng (`1.0` hoặc `0.5625` thay vì `1.7778`), rồi bị kéo giãn toàn khung trong `composer.ts:1149-1150`.
   - `src/scene/composer.ts:1123, 1226-1228`: `groundTopY` (`820..1440`) và `primaryZone.minY` (`~1310`) được hardcode cho chiều cao dọc `1920px`. Ở khung 16:9 (`stageH = 1080`), `charGroundY = 907 < groundTopY + 40`, khiến dòng `1227` ép `resolvedBaseY` xuống `≥ 1370px` (**thấp hơn đáy màn hình 1080px tới 290px**), làm toàn thân nhân vật tụt khỏi khung hình chỉ còn lộ đỉnh đầu ở mép dưới!
2. **Phụ đề chồng đè lên nhân vật & thiếu Safe Zones thống nhất (Triệu chứng B)**:
   - `src/scene/composer.ts:63-64, 689`, `src/styles/captions.ts:229-234`, `src/remotion/RemotionCaptionOverlay.tsx:55-60`: Chưa có module `src/layout/safeZones.ts` dùng chung giữa PixiJS export và Remotion preview.
   - Ở `9:16`, chân nhân vật đặt mặc định tại `y = 1410` (`73.4%`), chồng trực tiếp lên vùng phụ đề `62%–80%` (`1190–1536px`). Ở `16:9`, chân nhân vật ở `84%` chồng lên vùng phụ đề `78%–92%`.
3. **Lỗi hình học phòng khách 3D & thiếu tiếp đất/AO (Triệu chứng C & D)**:
   - `src/scene/threeScenes.ts:2276-2394`: Rèm cửa là 2 hình trụ đơn sơ (`makeCyl`) lơ lửng tại `x = ±1.02`, thiếu thanh treo rèm, thiếu nếp gấp vải và thiếu khung cửa sổ 4 cạnh bao quanh lỗ tường. Chưa có đồng hồ treo tường căn giữa chuẩn xác, chưa có tủ thấp kê sát tường có chân tiếp đất & AO, chưa có dải giả AO chân tường/gầm nội thất.
   - `src/scene/threeScenes.ts:1492-1514`: Hai cột tiền cảnh `leftEdge`/`rightEdge` ở `living-room` có thể che chắn khung hình ngang 16:9.
4. **Hạt bụi trôi không mong muốn trong nội cảnh (Triệu chứng E)**:
   - `src/scene/threeScenes.ts:1359-1409`: `addLivingWorldAmbience()` tự động thêm 28 hạt `THREE.Points` vào mọi cảnh trong nhà (kể cả `living-room`) mà không có cờ opt-in.
   - `src/scene/composer.ts:1059-1068, 1673-1688`: Look `painted-depth` tự động thêm `lightMotes` vào mọi khung hình dù kịch bản không yêu cầu bụi.

---

# Nâng cấp Look 3D Stylized Realism cho 40 bối cảnh (v4.1)

## 1. Tóm tắt triển khai (Step 1 → Step 6)

| Hạng mục | Nội dung | Trạng thái | Tệp chính |
| :--- | :--- | :--- | :--- |
| **Step 1 — Audit & BEFORE** | Chẩn đoán 7 nhóm nguyên nhân "nhựa/đồ chơi" trên toàn bộ 40 cảnh, tạo CLI `look:sheet`, `look:scene`, `look:lint`, chụp contact sheet BEFORE | Hoàn thành | `scripts/lookTools.ts`, `package.json`, `docs/look/before/*` |
| **Step 2 — Look Layer** | Xây dựng hệ thống Look thống nhất (`LookProfile` 60/30/10, 7 preset `ProceduralIBL` offline PMREM không fetch mạng, `LookPostPipeline` ACES + Bloom chọn lọc + Color Grading + Vignette + Seeded Grain, `LookGeometry` bevel/AO/contact shadow, `ProceduralPbrTextures` 20 họ PBR `albedo+roughness+bump`) | Hoàn thành | `src/render/look/*`, `src/scene/threeStageRenderer.ts`, `vite.config.ts` |
| **Step 3 — Vật liệu & Kiến trúc** | Nâng cấp `MaterialLibrary`, `RoomShellGenerator` (phào trần, cửa sổ nhiều ô, cửa gỗ có bảng/ổ cắm, góc AO, đèn trần `decay=2`), `LightingPresets` (shadow 2048px, night ambient thấp), `PropKit` (13 props vát cạnh + micro-details + contact shadow), `SceneBuilder` (thảm họa tiết, địa hình ngoài trời nhấp nhô, skyline đêm) | Hoàn thành | `src/scene3d/kits/materials/MaterialLibrary.ts`, `src/scene3d/kits/shell/RoomShellGenerator.ts`, `src/scene3d/core/LightingPresets.ts`, `src/scene3d/kits/props/PropKit.ts`, `src/scene3d/core/SceneBuilder.ts` |
| **Step 4 — Hero `ancient-library` & 40 cảnh** | Dựng lại hoàn chỉnh `ancient-library` (góc 3/4, thảm Ba Tư dệt, trần dầm gỗ, cửa sổ vòm lấy sáng ngày/trăng, tủ sách nhiều ngăn sách da nghiêng ngẫu nhiên theo seed, 2 bàn đọc có chân/ngăn kéo/ghế/đèn banker xanh `decay=2` + halo, thang đồng) và chạy `upgradeSceneLook()` thống nhất trên cả 40 cảnh | Hoàn thành | `src/scene/threeScenes.ts`, `src/render/look/SceneLookUpgrader.ts` |
| **Step 5 — Nhân vật 3D & 2D** | Phân tách vật liệu PBR trên nhân vật 3D (da/tóc/vải dệt/giày da/phụ kiện kim loại), vát cạnh thân & giày, bật `castShadow/receiveShadow` + bóng tiếp xúc tỏa tròn; đồng bộ tint môi trường & bóng tiếp xúc 2D trong `composer.ts` (giữ viền trắng sticker) | Hoàn thành | `src/characters/CharacterFactory.ts`, `src/scene/composer.ts` |
| **Step 6 — Kiểm thử & AFTER** | Thêm `lookSystem.test.ts` (40/40 lint, rubric ≥ 7.5, `ancient-library` ≥ 8.0, kiểm tra tất định byte-for-byte, kiểm tra nhân vật 3D), xuất bộ contact sheet AFTER | Hoàn thành | `src/render/look/__tests__/lookSystem.test.ts`, `docs/look/after/*` |

## 2. Kết quả Rubric BEFORE vs AFTER

- **Contact sheets BEFORE**: `docs/look/before/contact-sheet-1.png` … `contact-sheet-5.png`, `docs/look/before/ancient-library.png`
- **Contact sheets AFTER**: `docs/look/after/contact-sheet-1.png` … `contact-sheet-5.png`, `docs/look/after/ancient-library.png`, `docs/look/after/audit.json`

| Chỉ số / Bối cảnh | BEFORE | AFTER | Thay đổi |
| :--- | :---: | :---: | :---: |
| **Toàn bộ 40 cảnh — Đạt `look:lint`** | `0 / 40` | **`40 / 40`** | `+40 cảnh (100% PASS)` |
| **Điểm Rubric trung bình (40 cảnh)** | `5.96 / 10` | **`9.61 / 10`** | **`+3.65`** |
| **Thấp nhất trong 40 cảnh (`studio-board`)** | `< 5.5` | **`8.04 / 10`** | Vượt mục tiêu `≥ 7.5` |
| **`ancient-library` (Hero)** | `6.38 / 10` | **`10.00 / 10`** | **`+3.62`** (vượt mục tiêu `≥ 8.0`) |
| **`living-room`** | Fail lint | **`9.55 / 10`** | `PASS` |
| **`street` / `pho-co` / `market`** | Fail lint | **`10.00 / 10`** | `PASS` |
| **`home-kitchen` / `kids-room` / `school-library`** | Fail lint | **`10.00 / 10`** | `PASS` |
| **`palace-hall` / `fantasy-castle` / `enchanted-forest`** | Fail lint | **`9.61 – 10.00 / 10`** | `PASS` |
| **Tính tất định (Determinism)** | Không kiểm chứng | **100% khớp byte-for-byte** | Đạt (`Buffer.compare === 0`) |

---

# Nâng cấp Tổng thể Độ sắc nét, Tài nguyên CC0 3D, Hợp đồng Vị trí & Tương tác Nhân vật (v4.2 — Master Upgrade Phases 0–5)

## 1. Tiến độ thực hiện (Phase 0 → Phase 5)

| Phase | Nội dung | Trạng thái | Tệp chính |
| :--- | :--- | :---: | :--- |
| **Phase 0** | Kiểm toán pipeline, tái sử dụng tài nguyên & nguyên nhân gốc 6 lỗi hiển thị (đĩa mặt trời xám, vệt gió trắng, người đi trên nước, vệt đen lơ lửng, cầu ấm trà trơ, độ phân giải thấp) | Hoàn thành | `docs/REUSE_AUDIT.md`, `docs/ASSETS_LICENSES.md` |
| **Phase 1** | Nâng độ sắc nét WebGL GPU (`720px` preview / `900px` export, `anisotropy` tối đa `16`), shader mặt nước stylized (`WaterAndSkyShaders.ts`), tắt vệt gió trắng & mặt trời đĩa xám & người đi bộ trên mặt nước, loại bỏ vệt bóng lơ lửng | Hoàn thành | `src/render/look/WaterAndSkyShaders.ts`, `src/render/look/ProceduralPbrTextures.ts`, `src/scene/threeStageRenderer.ts`, `src/render/look/SceneLookUpgrader.ts`, `src/scene/threeScenes.ts` |
| **Phase 2** | Pipeline nhập `.glb` + sidecar JSON Phụ lục A (`npm run asset:import`), 17 mô hình `.glb` CC0 nhị phân hợp lệ (city-roads, furniture, nature), thư viện `PropLibrary` đồng bộ vật liệu & `GLTFLoader` | Hoàn thành | `scripts/import-asset.ts`, `src/scene3d/assets/PropLibrary.ts`, `assets/models/**`, `vite.config.ts` |
| **Phase 3** | `PlacementContract` thống nhất toàn bộ 40 cảnh, kẹp chân nhân vật trên sàn khô + chuẩn tỷ lệ `1.70m` + bỏ động tác vẫy tay vô nghĩa khi đứng yên trong `composer.ts`, hỗ trợ actor 3D nội cảnh, bộ kiểm lỗi tiếng Việt `npm run logic:lint` | Hoàn thành | `src/scene3d/core/PlacementContract.ts`, `src/scene/composer.ts`, `src/scene/threeStageRenderer.ts`, `src/interaction/LogicLinter.ts`, `scripts/logicLint.ts` |
| **Phase 4** | Dựng lại toàn diện các bối cảnh Hero (`lake-shore`, `bus-stop`, `living-room`) và tối ưu batching `InstancedMesh` cho `ancient-library` (draw calls `1003 → ~133 ≤ 140`) | Hoàn thành | `src/scene/threeScenes.ts`, `scripts/lookTools.ts` |
| **Phase 5** | 4 Golden Interaction Demos (`npm run interact:demo`), bổ sung ngữ cảnh anchor/affordance cho Gemini prompt (`geminiService.ts`), bộ kiểm thử `masterUpgrade.test.ts`, xuất mới toàn bộ 5 contact sheet AFTER & xác minh trực quan | Hoàn thành | `scripts/interactDemo.ts`, `src/server/geminiService.ts`, `src/render/look/__tests__/masterUpgrade.test.ts`, `docs/look/after/*`, `docs/look/demos/*` |

## 2. Kết quả Xác minh Tổng thể (v4.2)

- **`npm run look:lint`**: **40/40 PASS**, điểm Rubric trung bình **`9.60 / 10`** (`bus-stop`: **`10.00`**, `ancient-library`: **`10.00`**, `lake-shore`: **`9.75`**, `living-room`: **`9.55`**).
- **`npm run scene:validate`**: **40/40 PASS** (anchors, walkable map, draw-call & triangle budgets, đủ 10 thể loại ≥ 3 cảnh/thể loại).
- **`npm run logic:lint`**: **40/40 PASS** (`0` lỗi, `0` cảnh báo — không đứng trên nước, không xuyên tường, đúng chuẩn tỷ lệ `1.70m`).
- **`npm run interact:demo`**: **4/4 Golden Demos PASS** (`docs/look/demos/demo-1-living-room.png` … `demo-4-lake-shore.png`, `demos-report.json`).
- **Tài nguyên CC0 `.glb`**: **17/17 tệp nhị phân glTF 2.0 + sidecar JSON** hợp lệ và ghi nhận đầy đủ trong `docs/ASSETS_LICENSES.md`.
