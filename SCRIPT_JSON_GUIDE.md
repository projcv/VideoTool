# Hướng dẫn tạo file Kịch bản JSON trọn gói — Cartoon Studio (v3.2)

> **Nguồn chuẩn đồng bộ tự động:** Tệp này được sinh trực tiếp từ schema, hệ Style Pack và thư viện tài nguyên hiện hành của ứng dụng. Tương thích ngược **100%** với mọi kịch bản **v3.1** cũ; các trường **v3.2** (phong cách `style`, ghi đè `look`/`sceneType`/`weather`/`sfx` theo cảnh, kiểm chứng dữ kiện `claims[]`) đều là **tùy chọn** và có mặc định an toàn (`classic`).

---

## 1. Cấu trúc tổng thể của file JSON

Một file kịch bản JSON trọn gói gồm các khối cấp cao nhất sau:

| Trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `version` | Tùy chọn | `"3.2"` (hoặc `"3.1"` / bỏ trống cho kịch bản cũ — giữ nguyên 100% gói `classic`). |
| `meta` | Có | Thông tin chủ đề (`topic`), ngôn ngữ (`"vi"`), thời lượng mục tiêu (`targetDurationMs`), `seed`. |
| `style` | Tùy chọn (v3.2) | Cấu hình phong cách cấp dự án: `primaryLook`, `allowedLooks`, `topicPack`, `storyFormula`, `camera`, `caption`, `music: { pack, volume, seed }`, `sfx`. |
| `claims` | Tùy chọn (v3.2) | Danh sách dữ kiện/số liệu cần kiểm chứng: `[{ text, source, verified }]`. Không tự bịa nguồn; nếu chưa xác minh thì để `verified: false`. |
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

- **`topicPack`**: `"personal-finance"` (Tài chính cá nhân & Chi tiêu), `"housing-living"` (Nhà ở, thuê trọ & Không gian sống), `"career-skills"` (Việc làm, nghề nghiệp & Kỹ năng), `"relationships"` (Quan hệ gia đình, bạn bè & Giao tiếp), `"life-hacks"` (Mẹo vặt cuộc sống hàng ngày), `"bite-knowledge"` (Kiến thức ngắn (Lịch sử & Khoa học vui)), `"everyday-tech"` (Công nghệ đời thường & An toàn số), `"budget-travel"` (Du lịch tiết kiệm & Trải nghiệm Việt Nam), `"mental-wellness"` (Sức khỏe tinh thần đời sống)
- **`storyFormula`**: `"problem-agitate-solve"` (Vấn đề → Xoáy sâu → Giải pháp), `"weird-choice-right"` (Lựa chọn ngược đời → Hóa ra đúng), `"evolution-ladder"` (Thang tiến hóa từng nấc), `"true-process-beats"` (Tiến trình thật → Biến cố → Kết nối), `"myth-vs-fact"` (Lầm tưởng phổ biến vs Sự thật)
- **`camera`**: `"camera-static-clean"` (Máy quay tiêu chuẩn), `"camera-dynamic-basic"` (Máy quay linh hoạt), `"camera-documentary-drift"` (Trôi máy phim tài liệu), `"camera-punchy-shorts"` (Cắt nhịp mạnh (Punchy Shorts))
- **`caption`**: `"caption-bold-outline"` (Chữ vàng viền đậm), `"caption-classic-box"` (Hộp nền tối bo tròn), `"caption-minimal-bar"` (Dải chữ tối giản), `"caption-karaoke"` (Karaoke từng từ (Tiếng Việt)), `"caption-paper-tag"` (Nhãn giấy thủ công), `"caption-math-plate"` (Bảng chữ giải thích)
- **`music.pack`**: `"music-none"` (Không dùng nhạc nền), `"music-lofi-daily"` (Nhịp đời sống nhẹ (Lo-fi)), `"music-upbeat-story"` (Năng lượng tươi sáng), `"music-warm-ambient"` (Trầm ấm phân tích), `"music-dramatic-tension"` (Kịch tính & Bí ẩn)

### 1.2. Loại cảnh (`shots[].sceneType`) & Thời tiết (`shots[].weather`) (tùy chọn v3.2)
- **`sceneType`**: "story" (Kể chuyện / Hội thoại), "explainer" (Giải thích nguyên lý), "data" (Biểu đồ / Số liệu), "title" (Mở đầu / Chuyển chương), "transition" (Chuyển nhịp ngắn) (nếu bỏ trống, hệ thống tự suy luận từ `explainer` và số nhân vật).
- **`weather`**: "none" (Không hiệu ứng thời tiết), "rain" (Mưa rơi), "snow" (Tuyết rơi nhẹ), "leaves" (Lá bay theo gió), "sunbeams" (Tia nắng ấm), "fireworks" (Pháo hoa lễ hội), "night-vignette" (Bóng đêm & ánh đèn ấm)
- **`sfx[]`** *(tùy chọn, tối đa 8 cue/cảnh)*: `[{ "cue": "swoosh", "atMs": 0, "volume": 0.8 }]`.
- **`showSpeechBubble`** *(tùy chọn)*: `true` / `false` để bật/tắt bong bóng thoại riêng từng cảnh.

---

## 2. Khai báo Nhân vật (`characters[]`) — Lứa tuổi, Râu ria, Trang phục Việt Nam & Giọng TTS

Mỗi nhân vật chỉ cần viết gọn các trường quan trọng ngay ở cấp gốc (hoặc bọc trong `parts: { ... }`); phần còn lại hệ thống tự sinh nhất quán theo `seed`:

| Trường | Bắt buộc | Giá trị hợp lệ / Ghi chú |
| :--- | :---: | :--- |
| `id` | Có | Chữ thường `kebab-case` (vd: `chu-bay`, `ong-noi`, `be-bo`, `chi-linh`). |
| `name` | Có | Tên hiển thị tiếng Việt (1–60 ký tự). |
| `gender` | Khuyến nghị | `"male"` (Nam) hoặc `"female"` (Nữ) — **dùng để tự gắn giọng VieNeu-TTS / Gemini TTS đúng giới tính**. |
| `ageGroup` | Tùy chọn | 1 trong **5 lứa tuổi** bên dưới (tự đổi vóc dáng, tỷ lệ đầu trẻ em, nếp nhăn trung niên/cao tuổi & màu tóc bạc). |
| `voiceId` | Tùy chọn | Để `"auto"` (mặc định) để tự động khớp giọng Nam/Nữ, hoặc điền đúng tên giọng cụ thể của VieNeu-TTS local. |
| `hairStyle` | Tùy chọn | 1 trong **10 kiểu tóc** bên dưới (cũng nhận trong `parts.hairStyle`). |
| `facialHair` | Tùy chọn | 1 trong **6 kiểu râu ria** bên dưới (cũng nhận trong `parts.facialHair`). |
| `accessory` | Tùy chọn | 1 trong **10 phụ kiện** bên dưới — gồm **nón lá, khăn quàng đỏ, mũ tai bèo...** (cũng nhận trong `parts.accessory`). |
| `topStyle` | Tùy chọn | 1 trong **7 kiểu áo** bên dưới — gồm **áo ba lỗ, áo cộc, áo bà ba, áo dài...** (cũng nhận trong `parts.topStyle`). |
| `bottomStyle` | Tùy chọn | 1 trong **5 kiểu quần/váy** bên dưới — gồm **quần đùi, quần sọt túi hộp, quần dài...** (cũng nhận trong `parts.bottomStyle`). |
| `footwearStyle` | Tùy chọn | 1 trong **6 kiểu giày/dép** bên dưới — gồm **dép tổ ong, dép tông, dép quai hậu...** (cũng nhận trong `parts.footwearStyle`). |
| `skin`, `hair`, `shirt`, `pants`, `shoes`, `accent` | Tùy chọn | Mã màu HEX 6 ký tự (vd: `"#FEF08A"` cho dép tổ ong vàng kem, `"#CBD5E1"` cho tóc & râu bạc). Cũng hỗ trợ `palette: { ... }` và `proportions: { heightScale, headScale, shoulderScale }`. |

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

### 2.4. 7 Kiểu áo (`topStyle`)
| Mã `topStyle` | Mô tả |
| :--- | :--- |
| `t-shirt` | Áo phông / Áo cộc tay |
| `tank-top` | Áo ba lỗ (áo may-ô) |
| `polo` | Áo polo có cổ bẻ |
| `dress-shirt` | Áo sơ mi dài tay |
| `jacket` | Áo khoác ngoài / Áo gió |
| `ao-ba-ba` | Áo bà ba Nam Bộ |
| `ao-dai` | Áo dài truyền thống Việt Nam |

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

### 2.7. 10 Phụ kiện (`accessory`)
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

---

## 3. Bối cảnh dựng sẵn & Bối cảnh tùy biến (`backgrounds[]` / `shot.customBackground`)

### 3.1. 9 bối cảnh có sẵn (`backgroundId`)
| Mã `backgroundId` | Mô tả |
| :--- | :--- |
| `living-room` | Phòng khách chung cư |
| `office` | Văn phòng làm việc |
| `street` | Phố phường Sài Gòn |
| `bank` | Quầy giao dịch ngân hàng |
| `apartment` | Khu chung cư cao tầng |
| `cafe` | Quán cà phê góc phố |
| `bedroom` | Phòng trọ buổi tối |
| `market` | Chợ dân sinh |
| `studio-board` | Bảng giải thích nguyên lý |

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

Ngoài **44 vật thể dựng sẵn**, bạn có thể tự thiết kế **mọi đồ vật, con vật, hành tinh, cỗ máy mới** trong mảng `objects[]` ở đầu file JSON (rồi gọi lại bằng `propId` trong `shots[].props[]`), hoặc viết trực tiếp trong `shot.props[].customObject`:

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
- Tùy biến vị trí, kích thước & tốc độ: `x` (`60..1020`), `y` (`700..1760`), `scale` (`0.55..1.6`), `speed` (`0.2..4`).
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

### 5.2. Tư thế (`pose`), Cảm xúc (`emotion`), Máy quay (`camera`), Chuyển cảnh (`transition`)
- **`pose`**: "idle" (Đứng tự nhiên), "talk" (Đang nói chuyện), "point" (Chỉ tay nhấn mạnh), "shrug" (Nhún vai bất lực), "walk-1" (Bước đi trái), "walk-2" (Bước đi phải), "sit" (Ngồi thư giãn), "think" (Chống cằm suy nghĩ)
- **`emotion`**: "neutral" (Bình thường), "happy" (Vui vẻ), "sad" (Buồn bã), "worried" (Lo lắng), "surprised" (Ngạc nhiên), "angry" (Bức xúc), "thinking" (Suy ngẫm)
- **`camera`**: "static" (Cố định), "zoom-in" (Phóng to chậm), "zoom-out" (Thu nhỏ dần), "pan-left" (Lia sang trái), "pan-right" (Lia sang phải), "shake" (Rung nhấn mạnh), "drift" (Trôi nhẹ liên tục (Drift)), "push-in" (Đẩy cận nhấn nhịp (Push-in)), "whip-pan" (Lia nhanh chuyển góc (Whip-pan))
- **`transition`**: "cut" (Cắt trực tiếp), "fade" (Mờ dần (Fade)), "slide" (Trượt ngang (Slide)), "wipe" (Quét màn (Wipe)), "paper-wipe" (Quét mép giấy (Paper Wipe)), "color-flash" (Chớp chuyển tông (Color Flash)), "whip-pan" (Lia nhanh chuyển cảnh (Whip Pan))

### 5.3. Đạo cụ, Động vật, Hành tinh & Chuyển động nâng cao (`shots[].props[]`, tối đa 16 vật thể/cảnh)
Mỗi phần tử trong `props[]` hỗ trợ đầy đủ:
- `propId`: 1 trong **44 mã có sẵn** bên dưới, HOẶC mã tự tạo trong `objects[]`, HOẶC bất kỳ mã kebab-case nào.
- `layer`: `"mid"` (sau nhân vật) hoặc `"foreground"` (trước nhân vật).
- `x` (`-200..1280`), `y` (`-200..2120`), `scale` (`0.25..3.5`), `facing` (`"left"` | `"right"`), `rotationDeg` (`-360..360`).
- `label` *(tùy chọn)*: Nhãn chú thích tiếng Việt gắn gọn dưới vật thể.
- `color` *(tùy chọn)*: Ghi đè màu chính (`#RRGGBB`, vd đổi màu mèo, ô tô, hành tinh!).
- **Tùy chỉnh chuyển động nâng cao**:
  - `motion`: chọn 1 trong **13 chế độ chuyển động**:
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
| `swing` | Đung đưa con lắc |
| `shake` | Rung lắc mạnh |
| `bounce` | Nảy tại chỗ |
| `pulse` | Phóng thu nhịp nhấn |
| `move-to` | Di chuyển mượt A → B |
  - `speed` (`0.1..6`, mặc định `1`): chỉnh tốc độ quay, chạy, bay, nhún.
  - `selfSpin` (`true/false`): vừa bay/quay quỹ đạo vừa **tự xoay quanh trục**!
  - `loop` (`true/false`): lặp lại liên tục hành trình `run`, `fly`, `move-to`, `arc-jump` suốt cảnh.
  - Khi dùng `"orbit"` (quay quỹ đạo): truyền `orbitCenterX`, `orbitCenterY`, `orbitRadiusX`, `orbitRadiusY`, `orbitStartDeg`.
  - Khi dùng `"run"`, `"fly"`, `"move-to"`, `"arc-jump"`: truyền `toX`, `toY`, `startAtMs`, `durationMs`, và `arcHeight` (độ cao vòng cung nhảy).

### 5.4. Danh sách 44 Vật thể, Động vật, Hành tinh & Phương tiện dựng sẵn (`propId`)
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

### 5.5. Khối đồ họa giải thích nguyên lý (`shots[].explainer`, tùy chọn)
- `type`: "counter" (Số liệu tự chạy), "bar-chart" (Biểu đồ cột động), "flow-steps" (Sơ đồ quy trình từng bước), "compare" (Bảng so sánh 2 vế)
- `title`: Tiêu đề khối biểu đồ (tối đa 100 ký tự), `unit`: Đơn vị (vd `"%"`, `"km/h"`, `"tr"`).
- `items`: Mảng **1–5 mục**, mỗi mục `{ "label": "...", "value": <số>, "color": "#38BDF8" }`.

### 5.6. Lời thoại (`shots[].lines[]`, bắt buộc 1–10 câu/cảnh)
- `speaker`: Mã `id` nhân vật nói (hệ thống tự dùng giọng Nam/Nữ tương ứng của nhân vật đó).
- `text`: Nội dung tiếng Việt tự nhiên (1–400 ký tự).
- `emotion`, `pose` *(tùy chọn)*.

---

## 6. Quy tắc vàng để nạp file JSON không bao giờ lỗi

1. Xuất **duy nhất 1 đối tượng JSON hợp lệ** (UTF-8). Hệ thống tự gỡ cặp dấu ```json ... ``` nếu bạn dán trực tiếp từ AI.
2. Mọi `id` nhân vật, bối cảnh, vật thể (`objects[].id`, `propId`) phải viết **chữ thường không dấu dạng `kebab-case`**.
3. Mã cảnh `shots[].id` đúng dạng `SH001`, `SH002`... không trùng lặp.
4. Luôn ghi rõ `gender: "male"` hoặc `"female"` cho từng nhân vật để TTS tự gán giọng chuẩn giới tính.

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
          "text": "Chú Bảy mặc áo ba lỗ dép tổ ong mà vẫn dẫn mọi người đi ngắm Trái Đất và Mặt Trăng quay quỹ đạo nhé!",
          "emotion": "happy",
          "pose": "point"
        },
        {
          "speaker": "chi-linh",
          "text": "Tuyệt vời quá! Mình còn tùy biến được lứa tuổi, râu ria, áo dài, nón lá và cho động vật chạy nhảy luôn đúng không chú?",
          "emotion": "surprised",
          "pose": "talk"
        }
      ]
    },
    {
      "id": "SH002",
      "title": "Động vật chạy, chim bay & giải thích nguyên lý",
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
          "text": "Nhờ hệ thống mới, mọi nhân vật người Việt, đồ vật, động vật và hành tinh đều tùy biến trọn gói từ một file JSON.",
          "emotion": "happy",
          "pose": "talk"
        }
      ]
    }
  ]
}
```
