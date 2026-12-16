# Hướng dẫn tạo file Kịch bản JSON trọn gói — Cartoon Studio (v3.2)

> **Nguồn chuẩn đồng bộ tự động (cập nhật 40 bối cảnh 3D + Hợp đồng Vị trí & Tương tác tất định):** Tệp này được sinh trực tiếp từ schema, hệ Style Pack, `SceneRegistry` (40 bối cảnh 3D), `PlacementContract` và thư viện tài nguyên hiện hành của ứng dụng. Tương thích ngược **100%** với mọi kịch bản **v3.1 / v3.2** cũ; toàn bộ các trường mở rộng (`style`, `look`, `sceneType`, `weather`, `sfx`, `actions[]`, `world`, `location`, `worldTransition`, `claims[]`) đều là **tùy chọn** và có mặc định an toàn.

> **Chuẩn sản xuất bắt buộc (`cartoon-studio-production`):** Xem đầy đủ tại `.agents/skills/cartoon-studio-production/SKILL.md`. Mọi kịch bản mới cần tuân thủ **4 Luật Đạo diễn**:
> 1. **Luật 1 (Hợp đồng hình ảnh theo nhịp):** Mỗi câu thoại đi kèm hình ảnh/đạo cụ/sơ đồ minh họa cụ thể trên màn hình (nhịp 2.5–6 giây/cảnh); không nhắc vật thể hoặc hành động mà không dựng.
> 2. **Luật 2 (Thế giới sống):** Ưu tiên `sceneQuality: "enhanced"` (3D Stylized Realism sắc nét với ánh sáng vật lý, bóng tiếp xúc, mặt nước shader động) hoặc bổ sung đạo cụ/thời tiết cho cảnh ngoại cảnh; cấm sân khấu trống tĩnh.
> 3. **Luật 3 (Chiều sâu ba lớp thật):** Tách tiền cảnh (`layer: "foreground"` / khung biên 3D), trung cảnh (nhân vật) và hậu cảnh (kiến trúc, vòm trời).
> 4. **Luật 4 (Nhịp cắt đa góc):** Luân phiên `shotSize` (`establishing/wide/medium/close-up`), `cameraAngle` (`eye-level/low-angle/high-angle/top-down`) và `camera`; không lặp ≥ 3 cảnh tĩnh cùng bố cục.
> 5. **Diễn xuất, Tiếp đất & Hợp đồng Vị trí (`PlacementContract`):** Nhân vật theo chuẩn chiều cao thực `1.70m`, chân luôn bám trên sàn khô đi lại được (cấm đứng trên mặt nước ở `lake-shore`, `beach-coast`, `river-bank`), không dùng `wave` vô nghĩa khi đứng yên/lắng nghe, không dùng `bounce/hop/spin` ở nhịp buồn/bi kịch, giữ quy tắc 180°; giữ nguyên chính tả gốc trong `lines[].text` (bản đồ phát âm TTS như `Boong → Bong` chỉ áp dụng tự động khi đọc giọng, không sửa phụ đề).
> 6. **Tốc độ lời thoại chuẩn (85–220 từ/phút):** Thiết kế tổng số từ theo thời lượng mục tiêu nằm trọn trong **85–220 từ/phút** (vùng vàng **120–165 từ/phút**), viết câu ngắn ~8–18 từ có dấu phẩy/chấm ngắt nghỉ để giọng đọc chậm rãi, rõ chữ.
> 7. **Cấu trúc Mở đầu & Kết thúc bắt buộc:** Cảnh đầu tiên (`SH001`) luôn có **phần mở đầu giới thiệu** ngắn gọn, chào người xem và dẫn nhập vào chủ đề; cảnh cuối cùng kết thúc bằng câu chốt và lời kêu gọi **"đăng ký kênh để đón xem tập mới nhất"**.

---

## 1. Cấu trúc tổng thể của file JSON

Một file kịch bản JSON trọn gói gồm các khối cấp cao nhất sau:

| Trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `version` | Tùy chọn | `"3.2"` (hoặc `"3.1"` / bỏ trống cho kịch bản cũ — giữ nguyên 100% tương thích ngược). |
| `meta` | Có | Thông tin chủ đề (`topic`), ngôn ngữ (`"vi"`), thời lượng mục tiêu (`targetDurationMs`), `seed`. |
| `style` | Tùy chọn | Cấu hình phong cách cấp dự án: `primaryLook`, `allowedLooks`, `topicPack`, `storyFormula`, `camera`, `caption`, `music: { pack, volume, seed }`, `sfx`, `sceneQuality` (`"enhanced"` khuyên dùng cho 3D), `autoDirect`. |
| `world` | Tùy chọn | Liên kết các cảnh trong một thế giới thống nhất (vd `"coastal_valley_01"`) để giữ mạch không gian & chuyển cảnh giữa các vùng. |
| `claims` | Tùy chọn | Danh sách dữ kiện/số liệu cần kiểm chứng: `[{ text, source, verified }]`. Không tự bịa nguồn; nếu chưa xác minh thì để `verified: false`. |
| `characters` | Khuyến nghị | Khai báo dàn nhân vật cần dùng (tự tạo mới theo lứa tuổi, râu ria, quần áo, giày dép Việt Nam + tự gắn giọng TTS theo `gender`). Nếu bỏ qua, hệ thống vẫn tự sinh nhân vật mới khi gặp ID lạ trong `shots`. |
| `backgrounds` | Tùy chọn | Danh sách bối cảnh tùy biến theo màu sắc, phong cách (`room`, `outdoor`, `studio`, `minimal`, `tech`, `nature`, `space`) và tiêu đề bảng nền (`subtitle`). |
| `objects` | Tùy chọn | **Bộ tạo đồ vật, động vật, hành tinh, phương tiện tùy biến không giới hạn** bằng mẫu có sẵn (`animal`, `planet`, `vehicle`) hoặc lắp ghép tự do nhiều hình khối vector (`parts[]`) có chuyển động riêng cho từng bộ phận (`partMotion`)! |
| `shots` | Có | Mảng từ **1 đến 40 cảnh** (khuyến nghị **5–30 cảnh**), mã cảnh dạng `SH001`, `SH002`... |

### 1.1. Danh sách gói Look & Style Pack đã đăng ký (`style.*`, `shots[].look`)
| Mã `look` | Mô tả |
| :--- | :--- |
| `classic` | Cổ điển (Cartoon Studio) — Phong cách hoạt hình 2D vector mặc định của Cartoon Studio — giữ nguyên 100% hình ảnh, màu sắc và hiệu năng bản v3.1. |
| `paper-cut` | Giấy cắt lớp (Paper-cut) — Chất liệu giấy thủ công cắt lớp ấm áp với hạt sợi giấy, ánh sáng mép nổi nhẹ và nhịp rung 2 khung hình tất định. |
| `diagram-math` | Bảng sơ đồ & Toán học — Nền bảng tối sắc nét với lưới tọa độ xanh Manim (#29ABCA), lý tưởng cho cảnh giải thích nguyên lý, biểu đồ và số liệu. |
| `riso` | In Risograph 3 bản mực — Hiệu ứng in ấn Risograph gồm 3 bản mực lệch register nhẹ, chấm lưới halftone 45° và hạt giấy mỹ thuật. |
| `painted-depth` | Tranh vẽ chiều sâu 2.5D — Nhân vật 2D nổi khối trong không gian tranh vẽ 2.5D nhiều lớp: sàn phối cảnh, parallax theo máy quay, ánh sáng đèn ấm và bóng đổ dưới chân. |
| `crosshatch` | Phác thảo bút mực (Crosshatch) — Nét vẽ bút mực gạch chéo trên giấy sổ tay ngà kem kết hợp màu nước nhẹ, mang phong vị minh họa sách báo. |

- **`topicPack`**: `"personal-finance"` (Tài chính cá nhân & Chi tiêu), `"housing-living"` (Nhà ở, thuê trọ & Không gian sống), `"career-skills"` (Việc làm, nghề nghiệp & Kỹ năng), `"relationships"` (Quan hệ gia đình, bạn bè & Giao tiếp), `"life-hacks"` (Mẹo vặt cuộc sống hàng ngày), `"bite-knowledge"` (Kiến thức ngắn (Lịch sử & Khoa học vui)), `"everyday-tech"` (Công nghệ đời thường & An toàn số), `"budget-travel"` (Du lịch tiết kiệm & Trải nghiệm Việt Nam), `"mental-wellness"` (Sức khỏe tinh thần đời sống)
- **`storyFormula`**: `"problem-agitate-solve"` (Vấn đề → Xoáy sâu → Giải pháp), `"weird-choice-right"` (Lựa chọn ngược đời → Hóa ra đúng), `"evolution-ladder"` (Thang tiến hóa từng nấc), `"true-process-beats"` (Tiến trình thật → Biến cố → Kết nối), `"myth-vs-fact"` (Lầm tưởng phổ biến vs Sự thật)
- **`camera`**: `"camera-static-clean"` (Máy quay tiêu chuẩn), `"camera-dynamic-basic"` (Máy quay linh hoạt), `"camera-documentary-drift"` (Trôi máy phim tài liệu), `"camera-punchy-shorts"` (Cắt nhịp mạnh (Punchy Shorts))
- **`caption`**: `"caption-bold-outline"` (Chữ vàng viền đậm), `"caption-classic-box"` (Hộp nền tối bo tròn), `"caption-minimal-bar"` (Dải chữ tối giản), `"caption-karaoke"` (Karaoke từng từ (Tiếng Việt)), `"caption-paper-tag"` (Nhãn giấy thủ công), `"caption-math-plate"` (Bảng chữ giải thích)
- **`music.pack`**: `"music-none"` (Không dùng nhạc nền), `"music-lofi-daily"` (Nhịp đời sống nhẹ (Lo-fi)), `"music-upbeat-story"` (Năng lượng tươi sáng), `"music-warm-ambient"` (Trầm ấm phân tích), `"music-minimal-pulse"` (Nhịp tối giản công nghệ (Pulse)), `"music-dramatic-tension"` (Kịch tính & Bí ẩn)

### 1.2. Loại cảnh (`shots[].sceneType`), Thời tiết (`shots[].weather`) & Hệ bối cảnh 3D nâng cao
- **`style.sceneQuality`**: "standard" (2D Tiêu chuẩn (tương thích dự án cũ)), "enhanced" (Không gian 3D chiều sâu (Ánh sáng & Phối cảnh thực)) (mặc định `"standard"` giữ nguyên 100% khung hình cũ; chọn `"enhanced"` để bật động cơ 3D Stylized Realism 40 bối cảnh, ánh sáng ngày/hoàng hôn/đêm, bóng tiếp xúc, mặt nước shader động và tự động tiếp đất theo `PlacementContract`).
- **`style.autoDirect`**: `true` / `false` — tự động chọn góc máy & cỡ cảnh theo nội dung hội thoại/cảm xúc (luôn tôn trọng ghi đè thủ công từng cảnh).
- **`sceneType`**: "story" (Kể chuyện / Hội thoại), "explainer" (Giải thích nguyên lý), "data" (Biểu đồ / Số liệu), "title" (Mở đầu / Chuyển chương), "transition" (Chuyển nhịp ngắn) (nếu bỏ trống, hệ thống tự suy luận từ `explainer` và số nhân vật).
- **`weather`**: "none" (Không hiệu ứng thời tiết), "rain" (Mưa rơi), "snow" (Tuyết rơi nhẹ), "leaves" (Lá bay theo gió), "sunbeams" (Tia nắng ấm), "fireworks" (Pháo hoa lễ hội), "night-vignette" (Bóng đêm & ánh đèn ấm)
- **`timeOfDay`** *(tùy chọn theo từng cảnh)*: "day" (Ban ngày (ánh sáng trong)), "sunset" (Hoàng hôn (nắng vàng ấm)), "night" (Buổi tối (đèn phố & ánh đèn ấm))
- **`cameraAngle`** *(tùy chọn)*: "eye-level" (Ngang tầm mắt (Eye-level)), "low-angle" (Góc thấp hất lên (Low-angle)), "high-angle" (Góc cao nhìn xuống (High-angle)), "top-down" (Nhìn thẳng từ trên xuống (Top-down))
- **`shotSize`** *(tùy chọn)*: "establishing" (Toàn cảnh rộng thiết lập (Establishing)), "wide" (Toàn cảnh (Wide)), "medium" (Trung cảnh đối thoại (Medium)), "close-up" (Cận cảnh biểu cảm (Close-up))
- **`cameraPreset`** *(tùy chọn)*: `"wide"`, `"medium"`, `"closeup"`, `"two_shot"`, `"over_shoulder"`, `"low_angle"`, `"high_angle"`, `"dutch"`.
- **`cameraHeightM`** *(tùy chọn, `0.3..12` mét)*: Chiều cao máy quay thực tế (mặc định ~1.55m ở góc ngang tầm mắt).
- **`fx`** *(tùy chọn)*: `{ "dust": false, "fog": true, "sunbeams": false }` — kiểm soát bụi khí quyển (tắt mặc định trong nội cảnh), sương mù chiều sâu và tia nắng.
- **`sfx[]`** *(tùy chọn, tối đa 8 cue/cảnh)*: `[{ "cue": "swoosh", "atMs": 0, "volume": 0.8 }]`.
- **`showSpeechBubble`** *(tùy chọn)*: `true` / `false` để bật/tắt bong bóng thoại riêng từng cảnh.

### 1.3. Chuỗi hành động tương tác tất định (`shots[].actions[]`), Thế giới liên kết & Điểm neo (`PlacementContract`)
- **`shots[].actions[]`** *(tùy chọn, tối đa 40 hành động/cảnh)*: Mô tả nhịp tương tác tự nhiên giữa nhân vật, vật thể và điểm neo (anchor) trong bối cảnh 3D:
  `{ "t": 0.5, "durationSec": 1.8, "actor": "minh", "do": "walk_to" | "sit_on" | "stand_up" | "pick_up" | "put_down" | "give_to" | "open" | "close" | "use" | "look_at" | "gesture" | "react", "target": "sit_sofa_L", "item": "tea_cup_ceramic", "sync": "handoff_1", "mode": "walk" | "run" | "bus" | "boat", "reaction": "nod" | "laugh" | "surprise" | "shrug" }`.
- **`shots[].location`** *(tùy chọn)*: `{ "region": "downtown_bus_hub", "landmark": "bus-stop" }` khi kịch bản gắn với thế giới liên kết `world: "coastal_valley_01"`.
- **`shots[].worldTransition`** *(tùy chọn)*: `{ "from": "living-room", "to": "bus-stop", "mode": "walk" | "bus" | "boat" }`.
- **Điểm neo & vùng an toàn cho các bối cảnh 3D trọng điểm** (hệ thống tự kẹp nhân vật vào vùng khô hợp lệ và kiểm tra bằng lệnh `npm run logic:lint`):
- Scene "living-room" (indoor): anchors=[stand_default(stand), stand_left_rug(stand), stand_right_rug(stand), sofa_seat(sit), sit_sofa_L(sit), sit_sofa_R(sit), behind_coffee_table(behind_surface), coffee_table_top(prop_surface), use_coffee_table(use), door_entry(enter), look_at_window(look_at)]; affordances=[sit:sofa_3seat@sit_sofa_L, sit:sofa_3seat@sit_sofa_R, drink:tea_cup_ceramic@use_coffee_table, place_on:coffee_table_tray@use_coffee_table, give:tea_cup_ceramic@stand_left_rug, look_at:living_window@look_at_window]
- Scene "lake-shore" (outdoor): anchors=[stand_shore_center(stand), stand_shore_left(stand), stand_shore_right(stand), sit_bench_lake(sit), stand_pier_head(stand), look_at_lake(look_at)]; affordances=[look_at:lake_horizon@look_at_lake, sit:shore_bench@sit_bench_lake, use:flat_pebble@stand_shore_left]
- Scene "bus-stop" (outdoor): anchors=[stand_curb(stand), stand_shelter(stand), sit_bench_L(sit), sit_bench_R(sit), lean_pole(lean), read_timetable(read), board_bus(board), look_road(look_at)]; affordances=[read:bus_timetable_board@read_timetable, sit:bus_shelter_bench@sit_bench_L, sit:bus_shelter_bench@sit_bench_R, lean:bus_route_pole@lean_pole, board:city_bus_door@board_bus, look_at:bus_approach_lane@look_road]
- Scene "ancient-library" (indoor): anchors=[stand_default(stand), behind_reading_table(behind_surface), sit_reading_L(sit), sit_reading_R(sit), reading_table_top(prop_surface), look_at_globe(look_at)]; affordances=[read:open_leather_tome@sit_reading_L, look_at:antique_brass_globe@look_at_globe]
- Scene "beach-coast" (outdoor): anchors=[stand_beach_center(stand), look_at_ocean(look_at)]; affordances=[look_at:ocean_horizon@look_at_ocean]

---

## 2. Khai báo Nhân vật (`characters[]`) — Lứa tuổi, Râu ria, Trang phục Việt Nam & Giọng TTS

Mỗi nhân vật chỉ cần viết gọn các trường quan trọng ngay ở cấp gốc (hoặc bọc trong `parts: { ... }`); phần còn lại hệ thống tự sinh nhất quán theo `seed`:

| Trường | Bắt buộc | Giá trị hợp lệ / Ghi chú |
| :--- | :---: | :--- |
| `id` | Có | Chữ thường `kebab-case` (vd: `chu-bay`, `ong-noi`, `be-bo`, `chi-linh`). |
| `name` | Có | Tên hiển thị tiếng Việt (1–60 ký tự). |
| `gender` | Khuyến nghị | `"male"` (Nam) hoặc `"female"` (Nữ) — **dùng để tự gắn giọng đọc đúng giới tính**. |
| `ageGroup` | Tùy chọn | 1 trong **5 lứa tuổi** bên dưới (tự đổi vóc dáng, tỷ lệ đầu trẻ em, nếp nhăn trung niên/cao tuổi & màu tóc bạc). |
| `rigStyle` | Tùy chọn | 1 trong **4 phong cách hoạt hình** bên dưới (`"classic"`, `"stick-sticker"`, `"chibi"`, `"flat-minimal"`) để đổi diện mạo nhân vật theo từng chủ đề video. |
| `stickerOutline` | Tùy chọn | `true` / `false` — bật viền trắng cắt Sticker dày quanh nhân vật (tự bật mặc định với `"stick-sticker"`). |
| `voiceId` | Tùy chọn | Để `"auto"` (mặc định) để tự động khớp giọng Nam/Nữ, hoặc điền đúng mã giọng đọc cục bộ mong muốn. |
| `hairStyle` | Tùy chọn | 1 trong **10 kiểu tóc** bên dưới (cũng nhận trong `parts.hairStyle`). |
| `facialHair` | Tùy chọn | 1 trong **6 kiểu râu ria** bên dưới (cũng nhận trong `parts.facialHair`). |
| `accessory` | Tùy chọn | 1 trong **15 phụ kiện** bên dưới — gồm **nón lá, khăn quàng đỏ, mũ lông lính gác, vương miện, kính bảo hộ...** (cũng nhận trong `parts.accessory`). |
| `topStyle` | Tùy chọn | 1 trong **11 kiểu áo** bên dưới — gồm **áo ba lỗ, áo bà ba, áo dài, quân phục hoàng gia, áo gi-lê nhà phát minh, áo blouse...** (cũng nhận trong `parts.topStyle`). |
| `bottomStyle` | Tùy chọn | 1 trong **5 kiểu quần/váy** bên dưới — gồm **quần đùi, quần sọt túi hộp, quần dài...** (cũng nhận trong `parts.bottomStyle`). |
| `footwearStyle` | Tùy chọn | 1 trong **6 kiểu giày/dép** bên dưới — gồm **dép tổ ong, dép tông, dép quai hậu...** (cũng nhận trong `parts.footwearStyle`). |
| `skin`, `hair`, `shirt`, `pants`, `shoes`, `accent` | Tùy chọn | Mã màu HEX 6 ký tự (vd: `"#FEF08A"` cho dép tổ ong vàng kem, `"#CBD5E1"` cho tóc & râu bạc). Cũng hỗ trợ `palette: { ... }` và `proportions: { heightScale, headScale, shoulderScale }`. |

### 2.0. 4 Phong cách hoạt hình (`rigStyle`)
| Mã `rigStyle` | Mô tả |
| :--- | :--- |
| `classic` | Hoạt hình Việt 2D (Mặc định) |
| `stick-sticker` | Stick-Bean Sticker (Shorts Khoa học / Lịch sử) |
| `chibi` | Chibi dễ thương (Giải trí / Thiếu nhi) |
| `flat-minimal` | Minh họa phẳng tối giản (Infographic / Tài chính) |

### 2.1. 5 Lứa tuổi (`ageGroup`)
| Mã `ageGroup` | Mô tả & đặc điểm hiển thị |
| :--- | :--- |
| `kid` | Trẻ em / Học sinh nhỏ |
| `young` | Thanh niên / Sinh viên |
| `adult` | Trưởng thành |
| `middle-aged` | Trung niên (chú, cô, bác) |
| `senior` | Người lớn tuổi (ông, bà) |

### 2.2. 6 Kiểu râu ria (`facialHair`)
| Mã `facialHair` | Mô tả |
| :--- | :--- |
| `none` | Không râu |
| `stubble` | Râu lún phún |
| `mustache` | Ria mép (chú / bác) |
| `goatee` | Râu dê / Râu cằm gọn |
| `full-beard` | Râu quai nón rậm |
| `long-beard` | Râu dài (ông lão) |

### 2.3. 10 Kiểu tóc (`hairStyle`)
| Mã `hairStyle` | Mô tả |
| :--- | :--- |
| `short-neat` | Tóc ngắn gọn |
| `spiky` | Tóc dựng trẻ trung |
| `bob` | Tóc ngang vai (Bob) |
| `long-straight` | Tóc dài thẳng |
| `ponytail` | Buộc đuôi ngựa |
| `curly` | Tóc xoăn bồng |
| `bald-cap` | Trùm mũ / Đầu trọc gọn |
| `bun` | Tóc búi củ tỏi / Búi sau |
| `receding` | Tóc thưa / Hói trán trung niên |
| `pigtails` | Tóc buộc hai chùm (trẻ em) |

### 2.4. 11 Kiểu áo (`topStyle`)
| Mã `topStyle` | Mô tả |
| :--- | :--- |
| `t-shirt` | Áo phông / Áo cộc tay |
| `tank-top` | Áo ba lỗ (áo may-ô) |
| `polo` | Áo polo có cổ bẻ |
| `dress-shirt` | Áo sơ mi dài tay |
| `jacket` | Áo khoác ngoài / Áo gió |
| `ao-ba-ba` | Áo bà ba Nam Bộ |
| `ao-dai` | Áo dài truyền thống Việt Nam |
| `royal-guard` | Quân phục Lính gác (đai chéo chữ X) |
| `inventor-vest` | Áo ghi-lê nhà phát minh + khăn cổ |
| `lab-coat` | Áo blouse trắng khoa học / bác sĩ |
| `royal-cape` | Áo choàng quý tộc / hoàng gia |

### 2.5. 5 Kiểu quần / váy (`bottomStyle`)
| Mã `bottomStyle` | Mô tả |
| :--- | :--- |
| `long-pants` | Quần dài (quần âu / jean) |
| `shorts` | Quần đùi / Quần short |
| `cargo-shorts` | Quần lửng / Quần ngố túi hộp |
| `skirt` | Chân váy ngắn chữ A |
| `long-skirt` | Váy dài / Quần ống rộng |

### 2.6. 6 Kiểu giày / dép (`footwearStyle`)
| Mã `footwearStyle` | Mô tả |
| :--- | :--- |
| `sneakers` | Giày thể thao |
| `dep-to-ong` | Dép tổ ong Việt Nam |
| `flip-flops` | Dép tông / Dép kẹp |
| `sandals` | Dép quai hậu / Sandal |
| `leather-shoes` | Giày tây / Giày da |
| `barefoot` | Chân trần |

### 2.7. 15 Phụ kiện (`accessory`)
| Mã `accessory` | Mô tả |
| :--- | :--- |
| `none` | Không phụ kiện |
| `glasses` | Kính cận |
| `sunglasses` | Kính râm thời trang |
| `cap` | Mũ lưỡi trai |
| `non-la` | Nón lá Việt Nam |
| `bucket-hat` | Mũ tai bèo đi nắng |
| `headset` | Tai nghe chụp tai |
| `tie` | Cà vạt công sở |
| `scarf` | Khăn choàng cổ |
| `red-scarf` | Khăn quàng đỏ học sinh |
| `bearskin-hat` | Mũ lông cao Lính gác Hoàng gia |
| `crown` | Vương miện vàng hoàng gia |
| `top-hat` | Mũ chóp cao cổ điển (thế kỷ 19) |
| `goggles` | Kính bảo hộ nhà phát minh |
| `spark-hair` | Tóc dựng giật điện (Hài hước / Khoa học) |

---

## 3. Bối cảnh dựng sẵn & Bối cảnh tùy biến (`backgrounds[]` / `shot.customBackground`)

### 3.1. 40 bối cảnh 3D dựng sẵn (`backgroundId`)
> **Quy tắc chọn bối cảnh:** Luôn chọn `backgroundId` khớp đúng không gian câu chuyện (`living-room`, `cafe`, `office`, `street`, `park`, `classroom`, `forest-camp`...). **Không bao giờ** chọn mặc định `science-lab`, `inventor-workshop` hoặc `studio-board` trừ khi kịch bản thực sự diễn ra trong phòng thí nghiệm hoặc là bài giảng sơ đồ.

| Mã `backgroundId` | Mô tả | Nhóm |
| :--- | :--- | :--- |
| `living-room` | Phòng khách chung cư | Cơ bản & Việt Nam |
| `office` | Văn phòng làm việc | Cơ bản & Việt Nam |
| `street` | Phố phường Sài Gòn | Cơ bản & Việt Nam |
| `bank` | Quầy giao dịch ngân hàng | Cơ bản & Việt Nam |
| `apartment` | Khu chung cư cao tầng | Cơ bản & Việt Nam |
| `cafe` | Quán cà phê góc phố | Cơ bản & Việt Nam |
| `bedroom` | Phòng trọ buổi tối | Cơ bản & Việt Nam |
| `market` | Chợ dân sinh | Cơ bản & Việt Nam |
| `studio-board` | Bảng giải thích nguyên lý | Cơ bản & Việt Nam |
| `nha-cap-4` | Nhà cấp 4 mái ngói đỏ | Cơ bản & Việt Nam |
| `cho-que` | Chợ quê buổi sáng | Cơ bản & Việt Nam |
| `tra-da-via-he` | Quán trà đá vỉa hè | Cơ bản & Việt Nam |
| `cong-truong` | Cổng trường học Việt Nam | Cơ bản & Việt Nam |
| `canh-dong-lua` | Cánh đồng lúa chín | Cơ bản & Việt Nam |
| `pho-co` | Phố cổ mái ngói rêu | Cơ bản & Việt Nam |
| `phong-tro` | Phòng trọ sinh viên / công nhân | Cơ bản & Việt Nam |
| `palace-hall` | Đại sảnh cung điện thảm đỏ | Cơ bản & Việt Nam |
| `inventor-workshop` | Phòng thí nghiệm nhà phát minh | Cơ bản & Việt Nam |
| `lake-shore` | Bờ hồ yên bình | Cơ bản & Việt Nam |
| `beach-coast` | Bãi biển nhiệt đới | Cơ bản & Việt Nam |
| `forest-camp` | Rừng thông & khu cắm trại | Cơ bản & Việt Nam |
| `classroom` | Lớp học hiện đại | Cơ bản & Việt Nam |
| `hospital-clinic` | Phòng khám & Y tế | Cơ bản & Việt Nam |
| `science-lab` | Phòng thí nghiệm công nghệ cao | Cơ bản & Việt Nam |
| `space-station` | Trạm vũ trụ ngoài không gian | Cơ bản & Việt Nam |
| `ancient-library` | Thư viện cổ điển & tri thức | Cơ bản & Việt Nam |
| `home-kitchen` | Nhà bếp gia đình | Mở rộng 3D (10 thể loại) |
| `kids-room` | Phòng trẻ em sáng tạo | Mở rộng 3D (10 thể loại) |
| `school-library` | Thư viện trường học | Mở rộng 3D (10 thể loại) |
| `meeting-room` | Phòng họp công ty | Mở rộng 3D (10 thể loại) |
| `retail-shop` | Cửa hàng tiện lợi & bán lẻ | Mở rộng 3D (10 thể loại) |
| `bus-stop` | Trạm xe buýt đô thị | Mở rộng 3D (10 thể loại) |
| `city-park` | Công viên cây xanh | Mở rộng 3D (10 thể loại) |
| `family-restaurant` | Nhà hàng ấm cúng | Mở rộng 3D (10 thể loại) |
| `river-bank` | Bến sông quê yên bình | Mở rộng 3D (10 thể loại) |
| `police-station` | Trụ sở công an & dịch vụ công | Mở rộng 3D (10 thể loại) |
| `post-office` | Bưu điện & giao nhận | Mở rộng 3D (10 thể loại) |
| `science-museum` | Bảo tàng khoa học & lịch sử | Mở rộng 3D (10 thể loại) |
| `enchanted-forest` | Khu rừng thần tiên phát sáng | Mở rộng 3D (10 thể loại) |
| `fantasy-castle` | Sảnh lâu đài cổ tích | Mở rộng 3D (10 thể loại) |

### 3.2. Tự tạo bối cảnh tùy biến bất kỳ (hỗ trợ nền Vũ trụ `space`)
Bạn có thể khai báo trong mảng `backgrounds[]` ở đầu file (dùng lại cho nhiều cảnh) hoặc gắn trực tiếp `customBackground` trong từng cảnh:

- `id`: Mã `kebab-case` tự đặt (vd: `vu-tru-he-mat-troi`, `phong-kham-hien-dai`, `dai-duong-xanh`).
- `style`: Chọn 1 trong 7 phong cách dựng hình:
| Mã `style` | Mô tả |
| :--- | :--- |
| `room` | Phòng trong nhà (cửa sổ + nội thất) |
| `outdoor` | Ngoài trời (bầu trời + đường phố) |
| `studio` | Phòng thu / Bảng lưới kỹ thuật |
| `minimal` | Tối giản hiện đại (gradient mềm) |
| `tech` | Công nghệ / Khoa học (lưới + mạch) |
| `nature` | Thiên nhiên (đồi núi + cây xanh) |
| `space` | Vũ trụ sâu thẳm (sao lấp lánh + tinh vân) |
- Màu sắc HEX tùy biến: `skyTop`, `skyBottom`, `wall`, `floor`, `accent`.
- `timeOfDay`: `"day"`, `"sunset"`, hoặc `"night"`.
- `subtitle` *(tùy chọn)*: Dòng chữ tiêu đề treo trên nền cảnh (tối đa 80 ký tự).

---

## 4. Tự tạo Đồ vật, Động vật, Hành tinh, Phương tiện tùy biến (`objects[]`)

Ngoài **57 vật thể dựng sẵn**, bạn có thể tự thiết kế **mọi đồ vật, con vật, hành tinh, cỗ máy mới** trong mảng `objects[]` ở đầu file JSON (rồi gọi lại bằng `propId` trong `shots[].props[]`), hoặc viết trực tiếp trong `shot.props[].customObject`:

### 4.1. Loại vật thể (`kind`)
| Mã `kind` | Mô tả |
| :--- | :--- |
| `composite` | Tự lắp ghép đa hình khối (parts) |
| `animal` | Động vật tùy biến (tai, mắt, đuôi vẫy, 4 chân chạy) |
| `planet` | Hành tinh tùy biến (tự quay bề mặt + tùy chọn vành đai) |
| `vehicle` | Phương tiện tùy biến (thân xe + 2 bánh tự quay) |
| `badge` | Thẻ biểu tượng vector có nhãn |

- Các trường màu nhanh cho mẫu `animal`, `planet`, `vehicle`: `primaryColor`, `secondaryColor`, `accentColor` (HEX `#RRGGBB`), và `hasRings: true` (vành đai hành tinh như Sao Thổ).
- **Lắp ghép đa hình khối tự do (`parts[]`, tối đa 24 bộ phận/vật thể)**:
  - `shape`: `"circle"`, `"ellipse"`, `"rect"`, `"roundRect"`, `"polygon"`, `"line"`, `"star"`, `"ring"`, `"text"`.
  - Tọa độ tương đối tâm vật thể: `x`, `y` (`-400..400`), `rotationDeg` (`-360..360`).
  - Kích thước: `width`, `height`, `radius`, `radiusX`, `radiusY`, `cornerRadius`, `points` (mảng `[x1,y1,x2,y2,...]` cho `polygon`/`line`), `starPoints`, `innerRadius`, `text`, `fontSize`.
  - Màu & viền: `fill`, `alpha` (`0..1`), `stroke`, `strokeWidth`.
  - **Chuyển động riêng cho từng bộ phận (`partMotion` + `motionSpeed`)**:
| Mã `partMotion` | Hiệu ứng tự động trên bộ phận đó |
| :--- | :--- |
| `none` | Cố định theo vật thể |
| `spin` | Bộ phận tự quay thuận chiều (bánh xe, cánh quạt) |
| `spin-ccw` | Bộ phận tự quay ngược chiều |
| `wag` | Vẫy qua lại (đuôi động vật, ăng-ten) |
| `flap-left` | Vỗ cánh trái |
| `flap-right` | Vỗ cánh phải |
| `leg-left` | Bước/chạy chân trái |
| `leg-right` | Bước/chạy chân phải |
| `pulse` | Phập phồng nhịp sáng |
| `blink` | Nhấp nháy đèn / mắt |

---

## 5. Tùy biến Cảnh (`shots[]`) & Hệ chuyển động nâng cao

### 5.1. Nhân vật trong cảnh (`shots[].characters[]`, 0–3 nhân vật)
Để `"characters": []` nếu muốn làm cảnh vũ trụ, động vật, hoặc sơ đồ nguyên lý thuần thuyết minh.

- `characterId`, `slot` (`"left"` | `"center"` | `"right"`), `facing` (`"left"` | `"right"`), `initialPose`, `initialEmotion`.
- Tùy biến vị trí, kích thước & tốc độ: `x` (`60..1020`), `y` (`700..1760`), `scale` (`0.55..1.6`), `speed` (`0.2..4`), hoặc đặt chuẩn trên mặt đất phối cảnh bằng `standAt: { "x": 0.35, "depth": 0.72 }` (`0..1`).
- **Chuyển động nhân vật (`motion`)**:
| Mã `motion` | Hiệu ứng |
| :--- | :--- |
| `none` | Đứng tại chỗ |
| `walk-in-left` | Đi bộ vào từ trái |
| `walk-in-right` | Đi bộ vào từ phải |
| `run-in-left` | Chạy nhanh vào từ trái |
| `run-in-right` | Chạy nhanh vào từ phải |
| `move-to` | Đi bộ tới vị trí đích |
| `run-to` | Chạy nhanh tới vị trí đích |
| `bounce` | Nảy nhẹ nhấn mạnh |
| `float` | Lơ lửng nhẹ |
| `hop` | Nhảy bật vui vẻ |
| `spin` | Xoay tròn 360° |
- Khi dùng `"move-to"` hoặc `"run-to"`: truyền thêm `toSlot` hoặc `toX`, `toY`, kèm `startAtMs`, `durationMs`. Nhân vật tự chạy/bước chân và quay mặt theo hướng di chuyển.
- **Tương tác trực tiếp với bối cảnh & vật thể (`interaction`, `heldPropId`, `heldHand`)**:
  - `interaction`: chọn 1 trong **8 kịch bản tương tác** (vd `"skip-stone"` tự động cầm đá, lấy đà, ném lia xuống mặt hồ tạo nhiều lần nảy + sóng gợn nước; `"fish-cast"` vung cần câu + phao nổi; `"pick-up-prop"` cúi nhặt vật thể; `"drink-sip"` nhấp trà/cà phê; `"read-book"` mở sách đọc):
| Mã `interaction` | Hiệu ứng tương tác |
| :--- | :--- |
| `none` | Không tương tác đặc biệt |
| `skip-stone` | Cầm đá & lia nảy trên mặt hồ (kèm sóng nước) |
| `throw-prop` | Lấy đà & ném vật thể theo vòng cung |
| `pick-up-prop` | Cúi xuống nhặt vật thể lên tay |
| `drink-sip` | Cầm ly đưa lên uống nhẹ |
| `read-book` | Cầm sách mở & chăm chú đọc |
| `wave-greet` | Vẫy tay chào thân thiện |
| `fish-cast` | Vung cần câu thả phao xuống mặt nước |
  - `heldPropId` *(tùy chọn)*: mã vật thể cầm trên tay (mặc định tự chọn phù hợp theo `interaction`, vd `"skipping-stone"`, `"fishing-rod"`, `"open-book"`, `"coffee-cup"`).
  - `heldHand` (`"right"` | `"left"`), `interactionAtMs` (ms bắt đầu), `interactionTargetX`, `interactionTargetY` (tọa độ đích tùy chọn).

### 5.2. Tư thế (`pose`), Cảm xúc (`emotion`), Máy quay (`camera`), Chuyển cảnh (`transition`)
- **`pose`**: "idle" (Đứng tự nhiên), "talk" (Đang nói chuyện), "point" (Chỉ tay nhấn mạnh), "shrug" (Nhún vai bất lực), "walk-1" (Bước đi trái), "walk-2" (Bước đi phải), "sit" (Ngồi thư giãn), "think" (Chống cằm suy nghĩ), "hold" (Cầm vật trên tay), "throw-windup" (Lấy đà ném / lia), "throw" (Vung tay ném / lia), "crouch-pickup" (Cúi người nhặt vật), "wave" (Vẫy tay chào hỏi), "cheer" (Giơ tay ăn mừng)
- **`emotion`**: "neutral" (Bình thường), "happy" (Vui vẻ), "sad" (Buồn bã), "worried" (Lo lắng), "surprised" (Ngạc nhiên), "angry" (Bức xúc), "thinking" (Suy ngẫm)
- **`camera`**: "static" (Cố định), "zoom-in" (Phóng to chậm), "zoom-out" (Thu nhỏ dần), "pan-left" (Lia sang trái), "pan-right" (Lia sang phải), "shake" (Rung nhấn mạnh), "drift" (Trôi nhẹ liên tục (Drift)), "push-in" (Đẩy cận nhấn nhịp (Push-in)), "whip-pan" (Lia nhanh chuyển góc (Whip-pan)), "pull-out" (Lùi máy mở rộng cảnh (Pull-out)), "follow" (Bám theo nhân vật (Follow))
- **`transition`**: "cut" (Cắt trực tiếp), "fade" (Mờ dần (Fade)), "slide" (Trượt ngang (Slide)), "wipe" (Quét màn (Wipe)), "paper-wipe" (Quét mép giấy (Paper Wipe)), "color-flash" (Chớp chuyển tông (Color Flash)), "whip-pan" (Lia nhanh chuyển cảnh (Whip Pan))

### 5.3. Đạo cụ, Động vật, Hành tinh & Chuyển động nâng cao (`shots[].props[]`, tối đa 16 vật thể/cảnh)
Mỗi phần tử trong `props[]` hỗ trợ đầy đủ:
- `propId`: 1 trong **57 mã có sẵn** bên dưới, HOẶC mã tự tạo trong `objects[]`, HOẶC bất kỳ mã kebab-case nào.
- `layer`: `"mid"` (sau nhân vật) hoặc `"foreground"` (trước nhân vật).
- `x` (`-200..1280`), `y` (`-200..2120`), `scale` (`0.25..3.5`), `facing` (`"left"` | `"right"`), `rotationDeg` (`-360..360`).
- `scaleMode` *(tùy chọn)*: "world" (Tỷ lệ thế giới thực (mét + gắn đất)), "handheld" (Vật cầm tay (theo tỷ lệ người)), "tabletop" (Đồ đặt trên bàn), "overlay" (Thẻ minh họa nổi (không bị lỗi tỷ lệ)), "legacy" (Cũ (giữ nguyên pixel thủ công)) — kèm `realSizeM` (`0.05..50` mét) và `standAt: { x, depth }` khi muốn gắn đất theo tỷ lệ thực trong chế độ `enhanced`.
- `label` *(tùy chọn)*: Nhãn chú thích tiếng Việt gắn gọn dưới vật thể.
- `color` *(tùy chọn)*: Ghi đè màu chính (`#RRGGBB`, vd đổi màu mèo, ô tô, hành tinh!).
- `glow` *(tùy chọn)*: `true` để tạo hào quang năng lượng phát sáng nhịp nhàng quanh đạo cụ (rất hợp bình Leyden, tia sét, máy phát điện, bóng đèn); kết hợp `glowColor` (`#RRGGBB`).
- `stickerOutline` *(tùy chọn)*: `true` để bọc viền trắng cắt Sticker sắc nét quanh đạo cụ (đồng bộ phong cách nhân vật Stick-Sticker).
- **Tùy chỉnh chuyển động nâng cao**:
  - `motion`: chọn 1 trong **15 chế độ chuyển động**:
| Mã `motion` | Hiệu ứng chuyển động |
| :--- | :--- |
| `none` | Đứng yên |
| `float` | Lơ lửng nhẹ |
| `spin` | Quay tròn thuận chiều |
| `spin-ccw` | Quay tròn ngược chiều |
| `orbit` | Quay quỹ đạo (hành tinh / vệ tinh) |
| `run` | Chạy băng qua / Chạy tới đích |
| `fly` | Bay lượn sóng hình sin |
| `arc-jump` | Nhảy vòng cung parabol |
| `skip-water` | Lia nảy trên mặt nước (kèm gợn sóng) |
| `throw-arc` | Ném vòng cung có lực & xoay |
| `swing` | Đung đưa con lắc |
| `shake` | Rung lắc mạnh |
| `bounce` | Nảy tại chỗ |
| `pulse` | Phóng thu nhịp nhấn |
| `move-to` | Di chuyển mượt A → B |
  - `speed` (`0.1..6`, mặc định `1`): chỉnh tốc độ quay, chạy, bay, nhún.
  - `selfSpin` (`true/false`): vừa bay/quay quỹ đạo vừa **tự xoay quanh trục**!
  - `loop` (`true/false`): lặp lại liên tục hành trình `run`, `fly`, `move-to`, `arc-jump` suốt cảnh.
  - Khi dùng `"orbit"` (quay quỹ đạo): truyền `orbitCenterX`, `orbitCenterY`, `orbitRadiusX`, `orbitRadiusY`, `orbitStartDeg`.
  - Khi dùng `"run"`, `"fly"`, `"move-to"`, `"arc-jump"`, `"skip-water"`, `"throw-arc"`: truyền `toX`, `toY`, `startAtMs`, `durationMs`, `arcHeight` (độ cao vòng cung) và `bounceCount` (`1..8`, số lần nảy mặt nước với `"skip-water"`).
  - **Gắn đạo cụ trực tiếp vào tay nhân vật**: truyền `attachedCharacterId` (mã nhân vật trong cảnh), `attachedHand` (`"right"` | `"left"`) và tùy chọn `releaseAtMs` (thời điểm thả vật thể bay tiếp theo `motion`).

### 5.4. Danh sách 57 Vật thể, Động vật, Hành tinh & Phương tiện dựng sẵn (`propId`)
| Mã `propId` | Mô tả |
| :--- | :--- |
| `piggy-bank` | Heo đất tiết kiệm |
| `house-model` | Mô hình ngôi nhà |
| `coffee-cup` | Ly cà phê sữa đá |
| `laptop` | Máy tính xách tay |
| `wallet` | Ví tiền mỏng |
| `bank-card` | Thẻ ngân hàng |
| `gold-bar` | Thỏi vàng 9999 |
| `motorbike` | Xe máy |
| `calendar` | Tờ lịch tháng |
| `chart-up` | Biểu đồ tăng giá |
| `chart-down` | Biểu đồ giảm sút |
| `smartphone` | Điện thoại thông minh |
| `document` | Hợp đồng vay vốn |
| `keys` | Chùm chìa khóa nhà |
| `clock` | Đồng hồ treo tường |
| `shopping-bag` | Túi đi chợ |
| `bowl-pho` | Tô phở nóng |
| `calculator` | Máy tính cầm tay |
| `gear` | Bánh răng cơ chế |
| `lightbulb` | Bóng đèn ý tưởng |
| `arrow-right` | Mũi tên chuyển luồng |
| `coin-stack` | Chồng đồng xu |
| `atom` | Mô hình nguyên tử |
| `battery` | Pin năng lượng |
| `earth` | Trái Đất (tự quay lục địa) |
| `sun` | Mặt Trời tỏa nắng |
| `moon` | Mặt Trăng |
| `saturn` | Sao Thổ có vành đai |
| `rocket` | Tên lửa vũ trụ (phụt lửa) |
| `cloud` | Đám mây trắng |
| `tree` | Cây xanh |
| `water-drop` | Giọt nước |
| `cat` | Mèo con (chạy / vẫy đuôi) |
| `dog` | Chó con (chạy / vẫy đuôi) |
| `bird` | Chim bay (vỗ cánh) |
| `fish` | Cá bơi (vẫy đuôi) |
| `rabbit` | Thỏ trắng (nhảy bật) |
| `butterfly` | Bướm sắc màu (vỗ cánh) |
| `car` | Ô tô (bánh xe tự xoay) |
| `airplane` | Máy bay phản lực |
| `bicycle` | Xe đạp (bánh xe tự xoay) |
| `robot` | Rô-bốt mini thông minh |
| `magnet` | Nam châm chữ U (N-S) |
| `dna` | Chuỗi xoắn kép DNA |
| `amber-spark` | Khối hổ phách tĩnh điện phát sáng |
| `leyden-jar` | Bình tích điện Leyden (phát tia điện) |
| `volta-pile` | Pin cột Volta (đồng - kẽm) |
| `coil-generator` | Cuộn dây nam châm phát điện Faraday |
| `steam-engine` | Đầu máy hơi nước cổ điển |
| `transformer-box` | Máy biến áp lưới điện |
| `palace-pedestal` | Bục trưng bày gỗ cổ điển |
| `skipping-stone` | Viên đá dẹt lia mặt hồ |
| `open-book` | Quyển sách đang mở |
| `fishing-rod` | Cần câu cá bờ hồ |
| `magnifying-glass` | Kính lúp khám phá |
| `lantern` | Đèn lồng phát sáng |
| `soccer-ball` | Quả bóng thể thao |

### 5.5. Khối đồ họa giải thích nguyên lý (`shots[].explainer`, chỉ bật chủ động cho gói sơ đồ)
> **Lưu ý quan trọng:** Chỉ các gói cho phép bảng sơ đồ (`motion-diagram`, `riso-editorial`) mới hiển thị `explainer`. Năm gói kể chuyện (`sticker-diorama-25d`, `classic-2d-cartoon`, `painted-2d-parallax`, `papercut-25d`, `ink-crosshatch`) đặt `allowExplainerBoard: false` và tự động ẩn/gỡ bảng giải thích — không tự thêm `explainer` cho kịch bản kể chuyện.
- `type`: "counter" (Số liệu tự chạy), "bar-chart" (Biểu đồ cột động), "flow-steps" (Sơ đồ quy trình từng bước), "compare" (Bảng so sánh 2 vế)
- `title`: Tiêu đề khối biểu đồ (tối đa 100 ký tự), `unit`: Đơn vị (vd `"%"`, `"km/h"`, `"tr"`).
- `items`: Mảng **1–5 mục**, mỗi mục `{ "label": "...", "value": <số>, "color": "#38BDF8" }`.

### 5.6. Lời thoại (`shots[].lines[]`, bắt buộc 1–10 câu/cảnh)
- `speaker`: Mã `id` nhân vật nói (hệ thống tự dùng giọng Nam/Nữ tương ứng của nhân vật đó).
- `text`: Nội dung tiếng Việt tự nhiên (1–400 ký tự), câu ngắn gọn ~8–18 từ có dấu câu ngắt nghỉ rõ ràng để đảm bảo **tốc độ đọc 85–220 từ/phút** (tối ưu **120–165 từ/phút**).
- `emotion`, `pose` *(tùy chọn)*.
- **Cảnh `SH001` (Mở đầu giới thiệu):** Luôn mở bằng lời chào ngắn gọn và giới thiệu ngay chủ đề video trong 2–3 giây đầu.
- **Cảnh cuối cùng (Kết thúc):** Luôn kết lại bằng câu chốt súc tích kèm lời kêu gọi **"đăng ký kênh để đón xem tập mới nhất"**.

---

## 6. Quy tắc vàng để nạp file JSON không bao giờ lỗi

1. Xuất **duy nhất 1 đối tượng JSON hợp lệ** (UTF-8). Hệ thống tự gỡ cặp dấu ```json ... ``` nếu bạn dán trực tiếp từ AI.
2. Mọi `id` nhân vật, bối cảnh, vật thể (`objects[].id`, `propId`) phải viết **chữ thường không dấu dạng `kebab-case`**.
3. Mã cảnh `shots[].id` đúng dạng `SH001`, `SH002`... không trùng lặp.
4. Luôn ghi rõ `gender: "male"` hoặc `"female"` cho từng nhân vật để TTS tự gán giọng chuẩn giới tính.
5. Giữ tổng mật độ lời thoại trong chuẩn **85–220 từ/phút** (khuyên dùng **120–165 từ/phút**) để video có nhịp chậm rãi, nói rõ chữ.
6. Bắt buộc có **phần mở đầu giới thiệu** ở `SH001` và **lời kêu gọi đăng ký kênh để đón xem tập mới nhất** ở cảnh kết thúc.

---

## 7. Mẫu file JSON trọn gói hợp lệ 100% (Nhân vật người Việt + Trái Đất + Quỹ đạo + Vệ tinh + Động vật chạy/bay)

```json
{
  "meta": {
    "topic": "Khám phá Trái Đất, Động vật và Đời sống Việt Nam trong 60 giây",
    "language": "vi",
    "targetDurationMs": 62000,
    "seed": 2026
  },
  "characters": [
    {
      "id": "chu-bay",
      "name": "Chú Bảy",
      "gender": "male",
      "ageGroup": "middle-aged",
      "voiceId": "auto",
      "hairStyle": "short-neat",
      "facialHair": "mustache",
      "accessory": "none",
      "topStyle": "tank-top",
      "bottomStyle": "shorts",
      "footwearStyle": "dep-to-ong",
      "shirt": "#F8FAFC",
      "pants": "#334155",
      "shoes": "#FEF08A"
    },
    {
      "id": "chi-linh",
      "name": "Chị Linh",
      "gender": "female",
      "ageGroup": "young",
      "voiceId": "auto",
      "hairStyle": "ponytail",
      "facialHair": "none",
      "accessory": "non-la",
      "topStyle": "ao-dai",
      "bottomStyle": "long-pants",
      "footwearStyle": "sandals",
      "shirt": "#E11D48",
      "pants": "#F8FAFC",
      "shoes": "#78350F"
    }
  ],
  "backgrounds": [
    {
      "id": "vu-tru-he-mat-troi",
      "label": "Không gian Hệ Mặt Trời",
      "style": "space",
      "skyTop": "#020617",
      "skyBottom": "#0F172A",
      "wall": "#1E1B4B",
      "floor": "#020617",
      "accent": "#38BDF8",
      "timeOfDay": "night",
      "subtitle": "TRÁI ĐẤT & QUỸ ĐẠO VŨ TRỤ"
    }
  ],
  "objects": [
    {
      "id": "ve-tinh-ai",
      "label": "Vệ tinh",
      "kind": "composite",
      "primaryColor": "#38BDF8",
      "parts": [
        {
          "shape": "roundRect",
          "x": 0,
          "y": 0,
          "width": 34,
          "height": 24,
          "cornerRadius": 6,
          "fill": "#E2E8F0",
          "stroke": "#1E293B",
          "strokeWidth": 3
        },
        {
          "shape": "rect",
          "x": -34,
          "y": 0,
          "width": 28,
          "height": 14,
          "fill": "#2563EB",
          "stroke": "#1E293B",
          "strokeWidth": 2.5
        },
        {
          "shape": "rect",
          "x": 34,
          "y": 0,
          "width": 28,
          "height": 14,
          "fill": "#2563EB",
          "stroke": "#1E293B",
          "strokeWidth": 2.5
        },
        {
          "shape": "circle",
          "x": 0,
          "y": -18,
          "radius": 6,
          "fill": "#FACC15",
          "partMotion": "blink",
          "motionSpeed": 1.5
        }
      ]
    }
  ],
  "shots": [
    {
      "id": "SH001",
      "title": "Trái Đất tự quay & Mặt Trăng quay quỹ đạo quanh Trái Đất",
      "backgroundId": "vu-tru-he-mat-troi",
      "camera": "zoom-in",
      "transition": "fade",
      "characters": [
        {
          "characterId": "chu-bay",
          "slot": "left",
          "facing": "right",
          "initialPose": "point",
          "initialEmotion": "happy",
          "motion": "run-in-left",
          "durationMs": 900
        }
      ],
      "props": [
        {
          "propId": "earth",
          "label": "Trái Đất",
          "layer": "mid",
          "x": 540,
          "y": 860,
          "scale": 1.6,
          "motion": "float",
          "speed": 1.2,
          "startAtMs": 0
        },
        {
          "propId": "moon",
          "label": "Mặt Trăng",
          "layer": "foreground",
          "x": 540,
          "y": 860,
          "scale": 0.72,
          "motion": "orbit",
          "orbitCenterX": 540,
          "orbitCenterY": 860,
          "orbitRadiusX": 250,
          "orbitRadiusY": 135,
          "orbitStartDeg": 20,
          "speed": 1.1,
          "selfSpin": true,
          "startAtMs": 0
        },
        {
          "propId": "ve-tinh-ai",
          "layer": "foreground",
          "x": 540,
          "y": 860,
          "scale": 0.85,
          "motion": "orbit",
          "orbitCenterX": 540,
          "orbitCenterY": 860,
          "orbitRadiusX": 165,
          "orbitRadiusY": 95,
          "orbitStartDeg": 180,
          "speed": 1.9,
          "startAtMs": 0
        }
      ],
      "lines": [
        {
          "speaker": "chu-bay",
          "text": "Xin chào các bạn! Hôm nay chú Bảy sẽ cùng mọi người khám phá Trái Đất và Mặt Trăng quay quanh quỹ đạo nhé!",
          "emotion": "happy",
          "pose": "point"
        },
        {
          "speaker": "chi-linh",
          "text": "Tuyệt vời quá! Mình còn tùy biến được lứa tuổi, trang phục Việt Nam và cho động vật chuyển động sinh động nữa đúng không chú?",
          "emotion": "surprised",
          "pose": "talk"
        }
      ]
    },
    {
      "id": "SH002",
      "title": "Động vật chạy, chim bay & lời kết đăng ký kênh",
      "backgroundId": "studio-board",
      "camera": "static",
      "transition": "slide",
      "characters": [],
      "props": [
        {
          "propId": "cat",
          "label": "Mèo chạy",
          "layer": "foreground",
          "x": 120,
          "y": 1280,
          "toX": 960,
          "toY": 1280,
          "scale": 1,
          "motion": "run",
          "speed": 1.2,
          "loop": true,
          "durationMs": 2600,
          "startAtMs": 0
        },
        {
          "propId": "bird",
          "layer": "mid",
          "x": 960,
          "y": 1120,
          "toX": 120,
          "toY": 1120,
          "scale": 0.9,
          "motion": "fly",
          "speed": 1.1,
          "loop": true,
          "durationMs": 3000,
          "startAtMs": 0
        }
      ],
      "explainer": {
        "type": "compare",
        "title": "Tốc độ di chuyển trung bình",
        "unit": "km/h",
        "items": [
          {
            "label": "Mèo chạy nhanh",
            "value": 48,
            "color": "#F59E0B"
          },
          {
            "label": "Chim bay lượn",
            "value": 65,
            "color": "#38BDF8"
          }
        ]
      },
      "lines": [
        {
          "speaker": "chi-linh",
          "text": "Mọi nhân vật, đồ vật và hành tinh đều có thể tùy biến trọn gói từ một tệp JSON rất gọn gàng.",
          "emotion": "happy",
          "pose": "talk"
        },
        {
          "speaker": "chu-bay",
          "text": "Nếu thấy thú vị, các bạn hãy bấm đăng ký kênh để đón xem tập mới nhất nhé!",
          "emotion": "happy",
          "pose": "point"
        }
      ]
    }
  ]
}
```
