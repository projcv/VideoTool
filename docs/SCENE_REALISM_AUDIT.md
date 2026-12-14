# R0 Audit — Hiện trạng Bối cảnh, Tỷ lệ Thế giới, Góc máy & Kiến trúc Nâng cấp `Enhanced`

> **Dự án:** Cartoon Studio (`RenderVideoTool`) · **Giai đoạn:** R0 (Audit — chỉ khảo sát và đề xuất, chưa sửa code bối cảnh/camera)
> **Mục tiêu phần cứng tham chiếu:** Acer Nitro 5 (GTX 1650 4GB VRAM) · Preview ≥ 24 fps ở 50% (`540×960`), Render 1 phút video ≤ 1,5× mức `classic` (trần 15 phút).

---

## 1. Tái tạo cảnh preview `SH001` & Phân tích nguyên nhân gốc

### 1.1. Cấu hình thực tế của `SH001` trong mã nguồn
Đọc trực tiếp từ `src/shared/assets.ts` (`STARTER_SCRIPT.shots[0]`, dòng 516–543) và `src/scene/composer.ts`:

| Thuộc tính | Giá trị thực tế trong code | Nguồn |
| :--- | :--- | :--- |
| **Mã cảnh & Look** | `SH001`, `primaryLook = "classic"` (Tầng 0, không filter, không bóng đổ tầng, không parallax) | `src/shared/schemas.ts:189` |
| **Bối cảnh** | `backgroundId: "apartment"` (Khu chung cư cao tầng) | `src/scene/backgrounds.ts:252–273` |
| **Nhân vật 1** | `minh-nv` (`adult`, `heightScale: 1.02`, `slot: "left"` → `x=300, y=1410`) → cao **533 px** (`y = 877..1410`) | `src/character/rig.ts`, `composer.ts:26–31` |
| **Nhân vật 2** | `lan-nv` (`adult`, `heightScale: 0.96`, `slot: "right"` → `x=780, y=1410`) → cao **502 px** (`y = 908..1410`) | `src/character/rig.ts`, `composer.ts:26–31` |
| **Đạo cụ** | `house-model` tại `x=540, y=820, scale=1.15, motion="float"` → **175 px × 184 px** lơ lửng ngay giữa tòa chung cư | `src/scene/props.ts:781–787` |
| **Camera** | `camera: "zoom-in"` (`camScale = 1 → 1.08` toàn cục lên `world`, không parallax, không góc máy) | `src/styles/cameras.ts:45–47` |
| **Nhãn `SH001`** | `showShotCodeHud: true` mặc định — vẽ pill `SH001` tại `(42, 254)` | `src/shared/assets.ts:438`, `composer.ts:797–817` |

### 1.2. 8 Nguyên nhân gốc giải thích chính xác các lỗi thị giác

1. **Trời, nguồn sáng và mặt đất là mảng màu phẳng 1 lớp (`Graphics.rect`):** `backgrounds.ts` chỉ vẽ 1–2 hình chữ nhật đặc (vd `apartment`: `g.rect(0,0,1080,1320).fill(0xbae6fd)` + 1 vòng tròn đặc `g.circle(860,290,74)`), hoàn toàn không có gradient bầu trời, mây nhiều lớp, quầng sáng mặt trời hay kết cấu mặt đường/vỉa hè.
2. **Kiến trúc lặp vòng `for` máy móc, thiếu đời sống:** `apartment` vẽ 3 khối chữ nhật bằng vòng lặp lưới cửa sổ `38×46` đồng nhất 100%; `custom.outdoor` vẽ 5 khối hộp `bw=185` với lưới cửa sổ giống hệt nhau; `street` vẽ 4 khối chữ nhật mỗi nhà chỉ có đúng 1 ô kính `90px`. Không có ban công, mái, biển hiệu, cục nóng máy lạnh, dây điện, cột đèn hay bóng đổ giữa các khối.
3. **Không có phối cảnh khí quyển (atmospheric perspective):** Các tòa nhà hậu cảnh (cách xa hàng chục mét) dùng cùng nét viền đậm `4.5–5px` màu `0x1e293b` và cùng độ bão hòa màu với nhân vật ở tiền cảnh.
4. **Đạo cụ `house-model` bị đặt làm sticker lơ lửng:** Trong `STARTER_SCRIPT.shots[0]`, `house-model` (`y=820, motion="float"`) không có khung thẻ biểu tượng (overlay card) nhưng lại bay giữa trời trước tòa nhà, nên trông như sticker dán lạc phong cách.
5. **Không có hệ đơn vị thế giới → sai tỷ lệ nghiêm trọng:** Nhân vật đứng cao **507–533 px**, trong khi `house-model` chỉ **175 px** (người cao gấp **3,05×** nhà), `tree` chỉ **170 px** (người cao gấp **3×** cây), `car` chỉ **130 px** (nhỏ như xe đồ chơi), và trong `custom.outdoor` / `custom.nature`, tòa nhà/cây hậu cảnh cao `308–420 px` — **thấp hơn cả nhân vật!**
6. **Nhân vật đứng "dán" lên nền:** Trong `rig.ts:234–236` có sẵn 1 hình elip bóng tĩnh (`alpha 0.22`), nhưng nó không biến thiên theo hướng nguồn sáng `day/sunset/night`, không co giãn theo tư thế nhảy/bước, không có ambient tint màu môi trường và không có lớp tiền cảnh che khuất.
7. **Tại sao `painted-depth` và 7 bối cảnh Việt Nam v3.2 đã có mà cảnh vẫn phẳng?**
   - Thứ nhất: Dự án mặc định dùng `primaryLook: "classic"`, không bật `painted-depth`.
   - Thứ hai (quan trọng hơn): Ngay cả khi bật `painted-depth` (`src/styles/looks/paintedDepth.ts:122–189`), look này **không vẽ lại bối cảnh** mà chỉ phủ thêm 1 lớp lưới sàn bán trong suốt (`horizonY = 0.64 * 1920 = 1229`, thậm chí **lệch 91 px** so với đường sàn `y = 1320` của `backgrounds.ts`!), 18 hạt bụi sáng và 1 shader blur/glow toàn màn hình. Vì `buildBackgroundLayer()` chỉ trả về **1 `Container` phẳng duy nhất**, `painted-depth` dịch cả mảng nền như tấm bìa cứng (`bgLayer.x = -camX * 0.45`), không tách được lớp trời / xa / giữa / gần.
   - Thứ ba: 7 bối cảnh Việt Nam v3.2 (`nha-cap-4`, `cho-que`, `tra-da-via-he`, `cong-truong`, `canh-dong-lua`, `pho-co`, `phong-tro`) vẫn vẽ bằng 10–25 lệnh `Graphics` phẳng trong `backgrounds.ts`, không hỗ trợ đổi ánh sáng `day/sunset/night`, và vẫn mắc lỗi tỷ lệ (vd: cửa `nha-cap-4` chỉ cao `460 px`, **thấp hơn nhân vật 507 px!**).
8. **LỖI LỌT NHÃN `SH001` VÀO VIDEO XUẤT (Xác nhận từ code):**
   - `DEFAULT_SETTINGS.showShotCodeHud` đang là **`true`** (`src/shared/assets.ts:438`, `src/shared/schemas.ts:499`).
   - `exportProjectVideo()` (`src/renderer/services/exporter.ts:80`) truyền thẳng `showShotCodeHud: project.settings.showShotCodeHud` sang `DeterministicFrameRenderer`.
   - **Hậu quả:** Nếu người dùng không vào mục Nâng cao để tắt thủ công, nhãn debug `SH001` ở góc trên-trái **sẽ bị ghi cứng vào file MP4/WebM xuất ra!** (Cần tách rõ: Preview có nút bật/tắt HUD, còn Export mặc định **tắt `showShotCodeHud = false`** trừ khi người dùng chủ động bật "Nhúng mã cảnh kiểm duyệt").

---

## 2. Đo đạc bảng tỷ lệ thực tế hiện tại (Pixel & Quy đổi Mét)

### 2.1. Chuẩn chiều cao nhân vật (`src/character/rig.ts`)
Gốc tọa độ `root (0, 0)` nằm tại bàn chân (`shadow` ở `y = 0`). Hông tại `bodyPivot.y = -175`, cổ/đầu tại `headPivot.y = -170` (tổng `-345 px`), đỉnh đầu `headG` tại `-162 * headScale`, tầm mắt `eyeY = -92 * headScale`.

Chọn chuẩn tham chiếu tại mặt đất đứng chuẩn (`yRef = 1410`):
- Người trưởng thành (`adult`, `heightScale = 1.0`, `headScale = 1.0`) cao **507 px** (đỉnh sọ) / **523 px** (đỉnh tóc) ≈ **1,70 m**.
- ⇒ Hệ số quy đổi cơ sở: **`PX_PER_M = 300 px/m`** tại độ sâu tham chiếu (`1,70 m = 510 px`, sai lệch < 0,6% so với rig hiện có).
- Cao độ mắt chuẩn trên rig trưởng thành: `175 + 170 + 92 = 437 px` (**86,2%** chiều cao sọ — đặc trưng tỷ lệ đầu hoạt hình 1:3,5).

| Nhóm tuổi (`ageGroup`) | Hệ số hiện tại (`height / head`) | Cao thực tế hiện tại (px) | Tương đương ở 300 px/m | Chiều cao thực đề xuất (m) | Nhận xét |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `kid` | `0.78 / 1.14` | **413 px** | 1,38 m | **1,20 m** (360 px) | Hơi cao so với trẻ em 1,1–1,3 m |
| `young` | `0.96 / 1.03` | **491 px** | 1,64 m | **1,65 m** (495 px) | Khớp rất tốt |
| `adult` | `1.00 / 1.00` | **507 px** | 1,69 m | **1,70 m** (510 px) | Chuẩn tham chiếu |
| `middle-aged` | `1.02 / 0.98` | **514 px** | 1,71 m | **1,66 m** (498 px) | Khớp tốt |
| `senior` | `0.93 / 1.00` | **472 px** | 1,57 m | **1,56 m** (468 px) | Khớp tốt |

### 2.2. Tỷ lệ Đạo cụ (`src/scene/props.ts`) so với Nhân vật trưởng thành (507 px = 1,70 m)

| Đạo cụ (`propId`) | Kích thước vẽ gốc (`scale=1`) | Ở `defaultScale` (`assets.ts`) | Quy đổi hiện tại (m) | Kích thước thực (m) | Mức sai lệch hiện tại | Phân loại đề xuất (`scaleMode`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `house-model` | 160 × 152 px | 176 × 167 px | cao 0,56 m | 4,0 m (nhà) / 0,25 m (mô hình) | **Nhỏ hơn 7,1×** (người cao gấp 3× nhà!) | `overlay` (mặc định icon) hoặc `world` (4,0 m) |
| `tree` | 116 × 142 px | 139 × 170 px | cao 0,57 m | 4,5 m (cây phố) | **Nhỏ hơn 7,9×** (người cao gấp 3× cây!) | `world` (4,5 m, mọc trên đất) |
| `car` | 160 × 104 px | 200 × 130 px | cao 0,43 m | 1,50 m × 4,5 m | **Nhỏ hơn 3,5×** (xe đồ chơi) | `world` (1,50 m) |
| `motorbike` | 160 × 116 px | 192 × 139 px | cao 0,46 m | 1,10 m × 1,9 m | **Nhỏ hơn 2,4×** | `world` (1,10 m) |
| `bicycle` | 148 × 92 px | 163 × 101 px | cao 0,34 m | 1,05 m × 1,75 m | **Nhỏ hơn 3,1×** | `world` (1,05 m) |
| `dog` | 126 × 105 px | 132 × 110 px | cao 0,37 m | 0,50 m | Hơi nhỏ (-26%) | `world` (0,50 m) |
| `cat` | 126 × 122 px | 126 × 122 px | cao 0,41 m | 0,28 m | **To hơn 1,46×** (to hơn cả chó!) | `world` (0,28 m) |
| `rabbit` | 126 × 148 px | 120 × 141 px | cao 0,47 m | 0,30 m | **To hơn 1,57×** (to hơn cả mèo & chó!) | `world` (0,30 m) |
| `bird` | 134 × 74 px | 127 × 70 px | cao 0,23 m | 0,18 m | Hơi to (+28%) | `world` (0,18 m) |
| `butterfly` | 116 × 84 px | 104 × 76 px | cao 0,25 m | 0,08 m | **To hơn 3,1×** | `world` (0,08 m) |
| `coffee-cup` | 76 × 136 px | 68 × 122 px | cao 0,41 m | 0,14 m | **To hơn 2,9×** (to như xô nước) | `handheld` / `tabletop` (0,16 m) |
| `smartphone` | 68 × 124 px | 58 × 105 px | cao 0,35 m | 0,15 m | **To hơn 2,3×** | `handheld` (0,17 m) |
| `laptop` | 184 × 100 px | 184 × 100 px | rộng 0,61 m | 0,35 m × 0,24 m | **To hơn 1,7×** | `tabletop` (0,26 m) |
| `bowl-pho` | 124 × 108 px | 118 × 103 px | rộng 0,39 m | 0,20 m × 0,12 m | **To hơn 2,0×** | `tabletop` (0,15 m) |
| `keys` | 112 × 52 px | 101 × 47 px | dài 0,34 m | 0,09 m | **To hơn 3,7×** | `handheld` hoặc `overlay` |
| `piggy-bank`, `wallet`, `bank-card`, `gold-bar`, `calendar`, `document`, `shopping-bag`, `calculator`, `clock` | 90–148 px | 85–140 px | 0,30–0,47 m | 0,10–0,35 m | Đều quá khổ 1,5–3× nếu đặt cạnh người | `tabletop` / `handheld` (hoặc `overlay`) |
| `chart-up`, `chart-down`, `gear`, `lightbulb`, `arrow-right`, `coin-stack`, `atom`, `battery`, `magnet`, `dna`, `earth`, `sun`, `moon`, `saturn`, `rocket`, `cloud`, `water-drop`, `fish`, `airplane`, `robot` | 112–168 px | 100–210 px | phi tỷ lệ | Biểu tượng / thiên văn / phương tiện xa | Dùng minh họa đồ họa | `overlay` (trừ `robot`/`airplane`/`cloud`/`fish` có thể chọn `world` theo ngữ cảnh) |

### 2.3. Tỷ lệ Kiến trúc Bối cảnh (`src/scene/backgrounds.ts`) so với Nhân vật (507 px)
- `street`: Nhà ống cao `760–880 px` (chỉ gấp `1,5–1,7×` nhân vật → trông như nhà cao `2,7 m`!); nhân vật đứng ở `y=1410` (mặt đường có vạch kẻ ở `y=1540` ⇒ **đứng giữa lòng đường xe chạy**).
- `nha-cap-4`: Cửa chính cao **`460 px`** (`y=860..1320`) → **nhân vật 507 px cao hơn cả khung cửa đi!**
- `custom.outdoor`: Tòa nhà random cao `420–780 px` → nhiều tòa nhà **thấp hơn người đứng (`420 < 507 px`)**.
- `custom.nature`: Hàng cây hai bên cao **`308 px`** (`y=1012..1320`) → **nhân vật cao gấp 1,65× cây!**
- `phong-tro`: Bàn học cao **`340 px`** (`1,13 m`, cao tới ngực nhân vật thay vì `0,75 m = 225 px`).
- `living-room`: Cửa sổ đặt ở `y=340..680` (cách sàn `640 px ≈ 2,13 m` — treo sát trần nhà một cách bất thường).
- `cong-truong`: Tòa lớp học phía sau cao `740 px`, thấp hơn cả trụ cổng `980 px`.

---

## 3. Đánh giá hệ thống Camera hiện tại

Đọc `src/styles/cameras.ts` và `src/scene/composer.ts:629–644`:
- **Hiện có:** 9 chế độ chuyển động (`static`, `zoom-in`, `zoom-out`, `pan-left`, `pan-right`, `shake`, `drift`, `push-in`, `whip-pan`) + 4 gói `cameraPackId`.
- **Cơ chế áp dụng:** Tính 4 số `(camX, camY, camScale, camRotation)` và gán đồng loạt lên một `Container` gốc duy nhất `world` (`pivot = (540, 960)`).
- **Thiếu sót cốt lõi:**
  1. **Không có khái niệm góc máy (`cameraAngle`) và độ cao máy (`cameraHeightM`):** Mọi cảnh đều có đường sàn cứng `y = 1320` bất kể góc nhìn.
  2. **Không có cỡ cảnh (`shotSize`):** Muốn quay cận mặt hay toàn cảnh phải tự sửa tay `scale`/`y` của từng nhân vật và đạo cụ, làm vỡ hoàn toàn tính liên tục không gian.
  3. **Không có phối cảnh theo độ sâu (`y_feet` ↔ `horizonY`):** Nhân vật đặt ở `y=1150` hay `y=1650` đều giữ nguyên `scale = 1.0`, phá vỡ luật phối cảnh tuyến tính.
  4. **Zoom/Pan phẳng như phóng ảnh JPG:** Trừ 5 dòng hardcode cho `painted-depth` (`bgLayer.x = -camX * 0.45`), mọi look khác phóng/lia toàn bộ nền + nhân vật cùng 1 tốc độ, không có hệ số parallax theo từng lớp độ sâu (trời / xa / giữa / gần / tiền cảnh).
  5. **Không có `autoDirect`:** Kịch bản không ghi camera/cỡ cảnh sẽ rơi hết về `static` + toàn thân đều tăm tắp từ đầu đến cuối video.

---

## 4. Chấm điểm Rubric 12 tiêu chí (Tối đa 24 — Đạt ≥ 19 & không tiêu chí nào = 0)

> **12 tiêu chí:**
> **C1** Trời gradient/mây/nguồn sáng · **C2** ≥ 4 lớp độ sâu · **C3** Phối cảnh khí quyển · **C4** Chi tiết đời sống đa dạng · **C5** Mặt đất có kết cấu/vạch/phối cảnh · **C6** Ánh sáng & bóng nhất quán · **C7** Bóng tiếp đất nhân vật · **C8** Nhân vật ăn màu môi trường · **C9** Tỷ lệ thế giới đúng · **C10** Góc máy & đường chân trời nhất quán · **C11** Logic cảnh (đứng đúng vùng, không lơ lửng) · **C12** Không sticker lạc phong cách.

### 4.1. 9 Bối cảnh dựng sẵn gốc (`backgrounds.ts:217–366`)

| Bối cảnh (`id`) | C1 | C2 | C3 | C4 | C5 | C6 | C7 | C8 | C9 | C10 | C11 | C12 | **Tổng / 24** | Vấn đề nổi bật |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :---: | :--- |
| `living-room` | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | 1 | 1 | **5/24** | Tường phẳng, cửa sổ treo quá cao (2,1 m), sàn trơn |
| `office` | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | 1 | 1 | **7/24** | Kính thấy bóng tòa nhà mờ (điểm sáng nhỏ), nhưng sàn & bảng phẳng |
| `street` | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 1 | **3/24** | 4 hộp nhà cao 800 px (chỉ 1,6× người), người đứng giữa lòng đường |
| `bank` | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | 1 | 1 | **5/24** | Quầy & biển hiệu phẳng, không ánh đèn/kính quầy |
| `apartment` *(SH001)* | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 0 | **2/24** | Lưới cửa sổ lặp máy móc, không khí quyển, sticker `house-model` bay |
| `cafe` | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | 1 | 1 | **5/24** | Đèn thả không tỏa quầng sáng, kệ trống, tường trơn |
| `bedroom` | 1 | 0 | 0 | 1 | 0 | 1 | 1 | 0 | 1 | 0 | 1 | 1 | **7/24** | Có trăng sao & 1 vòng sáng đèn bàn, nhưng tường/giường phẳng |
| `market` | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | 1 | 1 | **5/24** | Mái bạt thang phẳng, sạp rau lặp 4 lần giống hệt nhau |
| `studio-board` *(abstract)* | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 2 | 1 | 2 | 2 | **14/24** | Tốt nhất nhóm gốc (nền đồ họa kỹ thuật), cần thêm chiều sâu nhẹ |

### 4.2. 7 Bối cảnh Việt Nam mở rộng v3.2 (`backgrounds.ts:368–504`)

| Bối cảnh (`id`) | C1 | C2 | C3 | C4 | C5 | C6 | C7 | C8 | C9 | C10 | C11 | C12 | **Tổng / 24** | Vấn đề nổi bật |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :---: | :--- |
| `nha-cap-4` | 0 | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 1 | **5/24** | Cửa nhà 460 px thấp hơn nhân vật 507 px, sân không vân gạch |
| `cho-que` | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | 1 | 1 | **5/24** | Thúng mủng lặp đều 4 lần, không chiều sâu lối đi chợ |
| `tra-da-via-he` | 0 | 1 | 0 | 1 | 1 | 0 | 1 | 0 | 1 | 0 | 1 | 1 | **7/24** | Ghế nhựa đúng tỷ lệ, có kẻ vỉa hè dọc nhưng tán cây lơ lửng |
| `cong-truong` | 0 | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 1 | **5/24** | Dãy lớp học thấp hơn trụ cổng, tán phượng tròn không có thân |
| `canh-dong-lua` | 0 | 1 | 1 | 1 | 1 | 0 | 1 | 0 | 1 | 1 | 1 | 1 | **9/24** | Có núi xa + ruộng + bờ đê (3 lớp), đường chân trời rõ nhất nhóm VN |
| `pho-co` | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 1 | **4/24** | 3 mặt tiền phẳng, đèn lồng không phát sáng, không chiều sâu ngõ |
| `phong-tro` | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 1 | **4/24** | Bàn học cao 340 px (1,13 m!), tường/sàn trơn không bóng đèn |

### 4.3. 7 Phong cách bối cảnh tùy biến (`customBackground.style`, `backgrounds.ts:41–145`)

| Phong cách (`style`) | C1 | C2 | C3 | C4 | C5 | C6 | C7 | C8 | C9 | C10 | C11 | C12 | **Tổng / 24** | Vấn đề nổi bật |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :---: | :--- |
| `room` | 0 | 0 | 0 | 1 | 0 | 1 | 1 | 0 | 1 | 0 | 1 | 1 | **6/24** | Có đổi trời cửa sổ theo `timeOfDay`, nhưng phòng vẫn phẳng |
| `outdoor` | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 1 | **3/24** | Tòa nhà 420 px thấp hơn nhân vật; lưới cửa sổ lặp 100% |
| `nature` | 0 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 1 | **4/24** | Cây cao 308 px (thấp hơn người 1,65×), núi tam giác phẳng |
| `tech` / `studio` | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 2 | 1 | 2 | 2 | **14/24** | Nền đồ họa tốt, chỉ thiếu chiều sâu ánh sáng & ambient tint |
| `space` | 2 | 1 | 1 | 1 | 2 | 1 | 0 | 0 | 2 | 2 | 2 | 2 | **16/24** | Có tinh vân + 90 sao lấp lánh PRNG; gần đạt chuẩn nhất |
| `minimal` | 1 | 0 | 1 | 0 | 0 | 1 | 1 | 0 | 2 | 1 | 2 | 2 | **11/24** | Nền trừu tượng gọn, cần gradient mềm & ánh sáng tinh tế hơn |

> **Kết luận chấm điểm:** 22/22 bối cảnh hiện tại **chưa đạt chuẩn ≥ 19/24**; đặc biệt nhóm đô thị & đời sống Việt Nam (`apartment` 2/24, `street` 3/24, `custom.outdoor` 3/24, `pho-co` 4/24, `nha-cap-4` 5/24) bị kéo điểm nặng nhất ở **C1–C6, C8–C11**.

---

## 5. Đo hiệu năng gốc & Ngân sách GPU (GTX 1650 4GB)

### 5.1. Đánh giá kiến trúc kết xuất hiện tại (`frameRenderer.ts` + `composer.ts`)
- Hiện tại mỗi frame ở `classic` gọi `stage.removeChildren()` + `destroy({ children: true })`, sau đó dựng lại toàn bộ `Graphics` nền + props + characters từ đầu trên CPU rồi `app.render()` đẩy geometry lên GPU.
- Trên CPU thuần (Vitest / Node): bộ test 55/55 (bao gồm audio 48kHz + timeline + style resolver + golden snapshots) chạy xong trong ~5,8s.
- Trên WebGL thực tế (`runLookPerformanceBenchmark` ở `540×960`, 36 frames/look — chạy trong tab Xuất video → Công cụ kỹ thuật):
  - `classic` (Tầng 0): ~2–5 ms/frame trên GTX 1650 (> 120 fps), 0 filter, 0 RenderTexture.
  - `painted-depth` (Tầng 3): 1 GLSL filter pass tái sử dụng qua `StyleResourceCache`, ngân sách ≤ 2,5× `classic`.

### 5.2. Ngân sách & Chiến lược cho chế độ `enhanced`
- **Vẽ bối cảnh nhiều chi tiết mỗi frame sẽ chậm** nếu vẽ hàng trăm cửa sổ, mái ngói, dây điện, cây, vân gạch lại 30 lần/giây!
- **Giải pháp bắt buộc (Mục 6.1):** **Nướng (bake) 4 lớp tĩnh của mỗi cảnh thành `RenderTexture` 1 lần duy nhất** theo khóa cache tất định:
  `bg-bake:{bgId}:{timeOfDay}:{cameraAngle}:{horizonY}:{seed}:{layerName}`
  - Các lớp tĩnh được bake: `sky` (0,08× parallax), `far` (0,22× parallax + blur nhẹ 1 lần lúc bake), `mid` (0,52× parallax), `nearGround` (1,0× parallax).
  - Mỗi frame chỉ cập nhật `x/y/scale` của 4 `Sprite` đã bake + vẽ lớp động nhẹ (`dynamicLayer`: mây trôi, lá rung, đèn nhấp nháy, chim bay — vài chục lệnh `Graphics`).
- **Tính toán VRAM (4GB GTX 1650):**
  - Mỗi lớp `RenderTexture` ở kích thước dư cho pan/zoom (`1280×2120` ở 1080p, hoặc `640×1060` ở preview 50%):
    - Ở 1080p: `1280 × 2120 × 4 bytes ≈ 10,85 MB` / lớp → 4 lớp/cảnh ≈ **43,4 MB**.
    - Với LRU cap **16 textures** (~2–4 cảnh gần nhất trong `StyleResourceCache`, tự `texture.destroy(true)` khi đẩy ra và giải phóng toàn bộ trong `renderer.destroy()`): tổng VRAM cho nền bake ≤ **175 MB** (< 4,5% VRAM 4GB).
  - **Tốc độ dự kiến:** Vì 95% hình học nền đã bake sẵn thành 4 quad GPU, chi phí mỗi frame `enhanced` sẽ **ngang hoặc thậm chí nhanh hơn ~1,1–1,35× `classic`** (vượt xa yêu cầu ≤ 1,5× và đạt 50–100+ fps ở 50% trên GTX 1650).
  - **Tính tất định:** Mọi lệnh bake dùng `prng.ts` cố định theo `seed` + `shotId`, và cùng 1 `app.renderer.generateTexture()` trên cùng GPU luôn cho kết quả RGBA khớp 100% giữa Preview và FFmpeg pipe export.

---

## 6. Đề xuất thiết kế kỹ thuật (Mục 2–6)

### 6.1. Phương án kích hoạt & Tương thích ngược (Mục 2 — Chọn 1 trong 3 phương án)

| Phương án | Cơ chế | Ưu điểm | Nhược điểm |
| :--- | :--- | :--- | :--- |
| **PA1 (Khuyến nghị):** Cờ `style.sceneQuality: "standard" \| "enhanced"` | Dự án cũ v3.1/v3.2 không có trường này mặc định `"standard"` (100% khớp Golden Frames `classic`). Dự án mới tạo (`createStarterProject`) hoặc chọn trong Style Studio đặt `"enhanced"`. | **Kết hợp được với mọi Look** (`classic`, `paper-cut`, `riso`, `painted-depth`, `crosshatch` đều hưởng lợi từ tỷ lệ đúng, góc máy, nền 5 lớp!). Schema sạch, không nhân bản look. | Cần quy tắc phối hợp rõ khi `enhanced` đi cùng `diagram-math` / `studio-board` (tự giữ nền đồ họa tối giản). |
| **PA2:** Thêm look mới `classic-plus` | Đăng ký Look thứ 7 `classic-plus` bên cạnh `classic`. | Tách biệt hoàn toàn bằng `primaryLook`, dễ hiểu ở UI chọn Look. | Các look khác (`paper-cut`, `painted-depth`, `riso`) sẽ **không được hưởng** nền chân thực 5 lớp và góc máy nếu không tách logic riêng. |
| **PA3:** Tự bật `enhanced` theo phiên bản JSON `"3.3"` | JSON `"3.1"`/`"3.2"` chạy cũ, `"3.3"` chạy mới. | Tự động hóa. | Khó cho người dùng bật/tắt nhanh trên dự án đang mở trong UI. |

> **Đề xuất:** Dùng **PA1** (`style.sceneQuality: "standard" | "enhanced"`, mặc định schema là `"standard"` để bảo toàn 100% dự án/JSON cũ & 3 Golden Fixtures `classic`; còn `createStarterProject()` cho dự án mới có thể bật `"enhanced"` sau khi hoàn thiện R4/R6). Đồng thời sửa `showShotCodeHud`: tách riêng thành cờ xem trước ở Preview, và mặc định `false` khi xuất video.

### 6.2. Hệ thống Tỷ lệ Thế giới (`src/scene/worldScale.ts`) — Mục 3
- **Hằng số chuẩn:** `PX_PER_M_REF = 300`, `REF_GROUND_Y = 1410`, `ADULT_HEIGHT_M = 1.70`, `RIG_ADULT_BASE_PX = 507`, `RIG_EYE_RATIO = 437 / 507 ≈ 0.862`.
- **Bảng thực thể (`WORLD_PROP_SPECS`):** Khai báo đầy đủ 44 `propId` với `{ scaleMode: 'world' | 'handheld' | 'tabletop' | 'overlay', realHeightM, realWidthM, rawDrawHeightPx, anchor: 'bottom' | 'center', allowedCategories, notes }`.
- **Công thức quy đổi `enhanced`:**
  - `world`: `worldScale = (realHeightM * PX_PER_M_REF / rawDrawHeightPx) * perspectiveScale(y_feet) * (userScale ?? 1)`. Anchor đặt tại đáy vật thể (`y_feet`) để vật thể đứng khít trên mặt đất, không bị lún hay bay.
  - `handheld` / `tabletop`: quy đổi theo `realHeightM` thực tế (có giới hạn tối thiểu dễ nhìn trên màn hình điện thoại 9:16, ví dụ `≥ 0.35×` gốc khi ở `wide`).
  - `overlay`: **không chịu tỷ lệ thế giới**, luôn vẽ kèm khung thẻ nhẹ (`badgeCard`: nền mờ bán trong suốt + viền tinh tế + bóng đổ riêng) ở chế độ `enhanced` để tách biệt hẳn với thế giới thật — giải quyết dứt điểm lỗi "sticker ngôi nhà mái đỏ lơ lửng" ở `SH001`!
  - `legacy` (`standard`): giữ nguyên công thức cũ 100%.

### 6.3. Hồ sơ cảnh (`SceneReference`) & Scene Logic Validator — Mục 4
- **Cấu trúc module:**
  - `src/scene/refs/types.ts`: Zod schema `SceneReferenceSchema` gồm `id`, `name`, `category ('outdoor' | 'indoor' | 'studio' | 'abstract')`, `spaceDimsM { width, depth, ceilingHeight }`, `scaleAnchors[]`, `horizonByAngle`, `vanishingPoint`, `standZones[]` (`{ minX, maxX, minDepth, maxDepth, label }`), `layers` (far/mid/near/ground elements), `lighting` (`day` / `sunset` / `night` với góc nắng, màu ánh sáng, màu bóng, ambient tint), `recommendedAngles`, `recommendedShotSizes`, `forbiddenPropTags`, `refImages[]`, `assumptions[]`.
  - `src/scene/refs/index.ts` & từng hồ sơ (`street.ts`, `apartment.ts`, `livingRoom.ts`…).
  - `src/scene/sceneValidator.ts`: Hàm thuần `validateSceneLogic(script, characters, options)` kiểm tra:
    1. Tỷ lệ (`worldScale`): người cao hơn cửa/nhà/cây cùng độ sâu; prop `world` lệch `> ±30%` kích thước thực; biến thiên chiều cao nhân vật bất hợp lý giữa các cảnh liên tiếp.
    2. Không gian (`standZones`): nhân vật đứng ngoài vùng mặt đất cho phép (lơ lửng trên trời, chìm trong tường, đứng giữa lòng đường xe chạy).
    3. Đối thoại & quy tắc 180°: 2 nhân vật nói chuyện quay lưng nhau (`facing` không hướng về nhau); đổi chỗ trái/phải đột ngột giữa 2 cảnh liên tiếp cùng bối cảnh.
    4. Đạo cụ trái bối cảnh / lơ lửng: xe hơi trong phòng khách, đạo cụ `world` đặt cao hơn đường chân trời mà không có `motion ∈ {float, fly, arc-jump, orbit}`.
    5. Vùng an toàn & phụ đề: mặt nhân vật nằm trong vùng 12% đỉnh hoặc 20% đáy (bị UI Shorts/phụ đề che).
    6. Thời tiết – ánh sáng – chuyển cảnh: `weather: "sunbeams"` khi `timeOfDay: "night"`, hoặc `weather: "rain"` kèm nắng gắt; đổi `backgroundId` bất ngờ bằng `cut` ở cảnh kể chuyện mà không có chuyển cảnh/establishing shot.
- **Giả định kiến trúc Việt Nam (nếu chưa có ảnh tham chiếu):**
  - **Phố phường (`street`)**: Nhà ống 3–4 tầng (3,2 m/tầng, tổng 10–13 m), chiều ngang mỗi căn 4–5 m, cửa cuốn/cửa kính tầng trệt 2,6 m, ban công sắt tầng 2–3, cục nóng điều hòa, biển hiệu ngang dọc màu nóng, dây điện chạy võng giữa 2 cột bê tông, vỉa hè rộng 2,5 m lát gạch con sâu/terrazzo cao hơn mặt đường 0,15 m, cây phố (xà cừ/bằng lăng) cao 6–8 m.
  - **Khu chung cư (`apartment`)**: 2–3 khối tháp cao 12–18 tầng ở hậu cảnh xa (áp khí quyển xanh nhạt, cửa sổ lệch pha sáng/tối + logia/ban công phơi đồ), trung cảnh có hàng cây xanh 5–7 m & đèn đường 5 m, tiền cảnh là lối đi bộ nội khu có ghế đá & vạch phân cách.
  - **Nhà cấp 4 (`nha-cap-4`)**: Cửa gỗ 2 cánh cao 2,2 m (cao hơn hẳn nhân vật 1,7 m), mái ngói đỏ dốc cao đỉnh 4,2 m, hiên nhà có bậc tam cấp, sân gạch tàu đỏ, hàng cau/tre 7–9 m ở hậu cảnh.

### 6.4. Mô hình Camera, Góc máy, Phối cảnh & `autoDirect` — Mục 5
- **Tách rõ 4 tham số độc lập** (`src/scene/cameraModel.ts`):
  - `camera` (giữ nguyên 9 giá trị chuyển động: `static`, `zoom-in`, `zoom-out`, `pan-left`, `pan-right`, `shake`, `drift`, `push-in`, `whip-pan`; cân nhắc bổ sung `pull-out`, `follow` ở R1/R5).
  - `cameraAngle`: `'eye-level'` (mặc định) | `'low-angle'` | `'high-angle'` | `'top-down'`.
  - `shotSize`: `'establishing'` | `'wide'` | `'medium'` | `'close-up'`.
  - `cameraHeightM`: số thực mét (mặc định `1.5`, phạm vi `0.3..12.0`).
- **Công thức phối cảnh đồng nhất cho Người + Vật thể `world`:**
  - Đường chân trời `horizonY` phụ thuộc `cameraAngle` & `cameraHeightM`:
    - `eye-level` (`1.5 m`): tại vị trí đứng chuẩn `yRef = 1410`, mắt người lớn ở `y_eye = 1410 - 437 = 973` ⇒ **`horizonY ≈ 973 px`** (~50,7% khung hình dọc — khớp quy tắc 1/3–1/2 và **đảm bảo mắt mọi người trưởng thành đứng ở mọi độ sâu luôn nằm đúng trên `horizonY`**!).
    - `low-angle` (`0.6 m`): `horizonY` hạ xuống khoảng **`1260 px`** (~65,6% khung) → mặt đất hẹp lại, công trình và nhân vật vươn cao hùng vĩ.
    - `high-angle` (`3.5 m`): `horizonY` nâng lên khoảng **`620 px`** (~32,3% khung) → mặt sàn/đường phố mở rộng, nhìn rõ bố cục không gian từ trên xuống.
    - `top-down`: chế độ phẳng (không dùng đường chân trời, tỷ lệ đồng nhất theo mặt phẳng).
  - **Hàm tỷ lệ theo vị trí chân `y_feet`** (với `y_feet > horizonY + minMargin`):
    $$\text{perspectiveScale}(y_{\text{feet}}) = \text{scaleRef} \times \frac{y_{\text{feet}} - \text{horizonY}}{y_{\text{Ref}} - \text{horizonY}}$$
    Độ sâu tương đối $z \propto \frac{1}{y_{\text{feet}} - \text{horizonY}}$.
    - Chứng minh toán học bất biến ở `eye-level`: với mọi độ sâu, cao độ mắt = $y_{\text{feet}} - H_{\text{eye}} \cdot \frac{y_{\text{feet}} - \text{horizonY}}{y_{\text{Ref}} - \text{horizonY}}$. Vì tại `yRef`, $H_{\text{eye}} = y_{\text{Ref}} - \text{horizonY} = 437\text{ px}$ ⇒ $y_{\text{eye}} = y_{\text{feet}} - (y_{\text{feet}} - \text{horizonY}) = \text{horizonY}$ **chính xác tuyệt đối ở mọi độ sâu!**
- **Cỡ cảnh (`shotSize`) & Khung hình an toàn 9:16:**
  - `establishing`: zoom `0.78×`, thấy rộng toàn bối cảnh, nhân vật nhỏ hơn, chiều sâu tối đa.
  - `wide`: zoom `1.0×`, thấy toàn thân nhân vật + môi trường xung quanh.
  - `medium`: zoom `1.42×`, lấy từ ngang eo/đầu gối lên đỉnh đầu, tự căn `headroom` trong vùng an toàn `[SAFE_TOP + 60 .. SAFE_BOTTOM - 220]` để **mặt nhân vật không bao giờ dính phụ đề hoặc UI Shorts**.
  - `close-up`: zoom `2.05×` tập trung vào mặt/vai của nhân vật đang nói (speaker focus), áp nhẹ độ sâu trường ảnh (DoF mờ lớp nền) khi ở `enhanced`.
- **Parallax đúng phối cảnh:** Khi `camera` zoom/pan/drift, mỗi lớp nhận hệ số dịch & co giãn riêng: `sky (0.08)` → `far (0.22)` → `mid (0.52)` → `ground & chars & worldProps (1.00)` → `foreground (1.28)`.
- **Bộ đạo diễn tự động (`autoDirect`, tất định — `src/scene/autoDirect.ts`):**
  - Bảng quy tắc thuần dữ liệu (chỉ áp khi cảnh không ghi tường minh `cameraAngle`/`shotSize` và đang ở chế độ `enhanced` hoặc bật `autoDirect`):
    1. Cảnh đầu tiên hoặc vừa đổi `backgroundId` → `establishing` (hoặc `wide` nếu có ngay 2 nhân vật đối thoại).
    2. Cảnh có `explainer` hoặc `characters.length === 0` → `camera: 'static'`, `shotSize: 'wide'`, `cameraAngle: 'eye-level'`.
    3. Cảm xúc mạnh (`surprised`, `angry`, `sad`) hoặc câu chốt ngắn nhấn mạnh → `close-up` (có thể `low-angle` nhẹ nếu `angry`/khẳng định).
    4. Hội thoại bình thường → `medium` (xen kẽ với `wide` để tránh lặp cùng `shotSize` quá **3** cảnh liên tiếp).

---

## 7. Kế hoạch Migration Schema (Tương thích ngược 100% v3.1 / v3.2)

### 7.1. Tên trường hiện có trong `src/shared/schemas.ts` (đã xác minh từ code)
- `ProjectStyleConfigSchema`: `primaryLook`, `allowedLooks`, `maxLooks`, `topicPack`, `storyFormula`, `camera`, `caption`, `music`, `sfx`, `paletteHarmony`.
- `ShotSchema`: `id`, `title`, `backgroundId`, `customBackground`, `characters`, `props`, `explainer`, `lines`, `camera`, `transition`, `durationHintMs`, `look`, `sceneType`, `weather`, `sfx`, `showSpeechBubble`.
- `ShotCharacterPlacementSchema`: `characterId`, `slot ('left'|'center'|'right')`, `facing ('left'|'right')`, `initialPose`, `initialEmotion`, `x (60..1020)`, `y (700..1760)`, `scale (0.55..1.6)`, `motion`, `toSlot`, `toX`, `toY`, `speed`, `startAtMs`, `durationMs`.
- `ShotPropPlacementSchema`: `propId`, `label`, `color`, `customObject`, `layer ('mid'|'foreground')`, `x (-200..1280)`, `y (-200..2120)`, `scale (0.25..3.5)`, `facing`, `rotationDeg`, `motion`, `speed`, `selfSpin`, `loop`, `toX`, `toY`, `orbit*`, `arcHeight`, `startAtMs`, `durationMs`.

### 7.2. Các trường MỚI đề xuất (100% tùy chọn, có mặc định an toàn)
- Trong `ProjectStyleConfigSchema`:
  - `sceneQuality?: 'standard' | 'enhanced'` (mặc định `'standard'` trong Zod để dự án cũ giữ nguyên 100%).
  - `autoDirect?: boolean` (mặc định `false` cho `standard`, `true` khi bật `enhanced`).
- Trong `ShotSchema`:
  - `timeOfDay?: 'day' | 'sunset' | 'night'` (mặc định lấy từ `SceneReference` của `backgroundId`, vd `bedroom` → `night`, `pho-co` → `sunset`, `street` → `day`).
  - `cameraAngle?: 'eye-level' | 'low-angle' | 'high-angle' | 'top-down'` (tùy chọn).
  - `shotSize?: 'establishing' | 'wide' | 'medium' | 'close-up'` (tùy chọn).
  - `cameraHeightM?: number` (`0.3..12`, tùy chọn, mặc định `1.5`).
- Trong `ShotCharacterPlacementSchema`:
  - `standAt?: { x: number; depth: number }` (`x ∈ [0..1]` ngang trong `standZone`, `depth ∈ [0..1]` từ gần `0` tới xa `1`; nếu có `standAt` thì tự tính `x`, `y_feet` và tỷ lệ phối cảnh; nếu không thì vẫn hỗ trợ `slot` / `x` / `y` cũ!).
- Trong `ShotPropPlacementSchema`:
  - `scaleMode?: 'legacy' | 'world' | 'handheld' | 'tabletop' | 'overlay'` (mặc định `'legacy'` ở `standard`, tự tra bảng `WORLD_PROP_SPECS` ở `enhanced`).
  - `realSizeM?: number` (cho phép ghi đè chiều cao thực tế tính bằng mét khi `scaleMode: 'world'`).
  - `standAt?: { x: number; depth: number }` (tùy chọn đặt đạo cụ `world` lên đúng mặt đất theo độ sâu).
- Trong `SettingsSchema`:
  - Giữ `showShotCodeHud` cho tương thích schema, bổ sung quy tắc: **Export mặc định tắt HUD (`exportShowShotCodeHud: false`)**, chỉ hiện ở Preview khi người dùng bật.
- **Đồng bộ tài liệu & AI ngoài:** Cập nhật `src/shared/scriptSpec.ts`, tự động tái tạo `SCRIPT_JSON_GUIDE.md` (giữ test khớp từng byte xanh), và nhúng từ vựng `cameraAngle`, `shotSize`, `timeOfDay`, `standAt`, `scaleMode` vào tệp yêu cầu `.txt`.

---

## 8. Rủi ro & Biện pháp kiểm soát

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
| :--- | :---: | :--- |
| **Rò rỉ VRAM 4GB** khi bake `RenderTexture` nhiều cảnh/góc máy | Cao | Giới hạn LRU tối đa 16 texture trong `StyleResourceCache`, tự `destroy(true)` khi đầy và giải phóng sạch khi hủy `DeterministicFrameRenderer`; bake ở đúng độ phân giải mục tiêu (50% ở Preview, 100% ở Export). |
| **Lệch Golden Frames `classic`** | Cao | Mọi nhánh nâng cấp chạy sau `sceneQuality === 'enhanced'`; giữ nguyên 100% đường chạy `standard` và chạy bộ test `styles.test.ts` + Golden WebGL sau mỗi giai đoạn. |
| **Xung đột với 5 Look mở rộng** (`paper-cut`, `riso`, `crosshatch`, `diagram-math`, `painted-depth`) | Trung bình | `diagram-math` giữ nền bảng tối kỹ thuật; `painted-depth` dùng chung `horizonY` từ `cameraModel` thay vì hardcode `0.64 * h`; `paper-cut`/`riso`/`crosshatch` áp filter hậu kỳ trên nền `enhanced` đã bake sẵn nên càng đẹp hơn. |
| **Tất định giữa Preview & FFmpeg** | Trung bình | Tuyệt đối không dùng `Math.random`/`Date.now`; mọi yếu tố kiến trúc/đời sống dùng `createPrng(hashStringToSeed(...))` ổn định theo `seed` + `backgroundId` + `shotId`. |
| **Nhân vật/chữ bị cắt ở `close-up` hoặc `low-angle`** | Trung bình | Khóa `headroom` theo `SAFE_TOP` & `SAFE_BOTTOM` trong `cameraModel.ts` và thêm cảnh báo tự động trong `sceneValidator.ts`. |

---

## 9. Lộ trình thực thi sau khi duyệt (R1 → R8)

- **R1:** Nền tảng logic thuần (`worldScale.ts`, `cameraModel.ts`, `autoDirect.ts`, `SceneReference` schema, `sceneValidator.ts`, mở rộng `schemas.ts` & `scriptSpec.ts` + `SCRIPT_JSON_GUIDE.md`, đầy đủ unit test, 0 đổi hình ảnh `classic`).
- **R2:** Hồ sơ cảnh (`src/scene/refs/`) và tài liệu `docs/scene-refs/` — bắt đầu với `street` / `apartment` rồi các bối cảnh theo thứ tự ưu tiên.
- **R3:** Gắn nhân vật & đạo cụ vào cảnh (`enhanced`): tỷ lệ theo độ sâu `y_feet`, bóng tiếp đất theo nguồn sáng, ambient tint theo `day/sunset/night`, `standZones`, phân loại 44 props (`world/handheld/tabletop/overlay`), vẽ khung gọn cho `overlay` (sửa triệt để sticker `house-model`), tắt mặc định HUD `SH001` khi xuất video.
- **R4:** Dựng lại bối cảnh `street` & `outdoor` (và `apartment` để so trực tiếp `SH001`) bằng kiến trúc 5+ lớp + bake `RenderTexture` ở đủ 3 thời điểm `day/sunset/night`, đạt rubric ≥ 19/24 → **dừng kiểm tra bằng mắt**.
- **R5:** Áp dụng đầy đủ `cameraAngle`, `shotSize`, parallax đa lớp, `autoDirect`, UI chọn trong `ScriptTab` (`ShotDetailEditor`) và kiểm tra tương thích 6 Looks.
- **R6:** Nâng cấp toàn bộ bối cảnh còn lại (9 dựng sẵn + 7 Việt Nam + 7 phong cách tùy biến) theo hồ sơ cảnh tương ứng.
- **R7 (tùy chọn):** Hỗ trợ nạp ảnh nền ngoài PNG/JPG kèm `horizonY` & neo tỷ lệ.
- **R8:** Thư viện duyệt bối cảnh × 3 thời điểm × góc máy + xuất PNG so sánh trước/sau, QA mở rộng hiển thị ở `ExportTab`, cập nhật `PROJECT_ARCHITECTURE.md`, `SCRIPT_JSON_GUIDE.md`, `THIRD_PARTY_NOTICES.md`.
