# Quyết định Kiến trúc — Nâng cấp Bối cảnh, Tỷ lệ & Góc máy (v3.3)

## 1. Chế độ kép `sceneQuality: 'standard' | 'enhanced'` (PA1)
- **Quyết định**: Bổ sung trường tùy chọn `style.sceneQuality` (mặc định `'standard'`).
- **Lý do**: Bảo toàn tương thích ngược 100% cho toàn bộ dự án v3.1/v3.2 và 3 Golden Frames WebGL của `classic` (không thay đổi dù chỉ 1 pixel khi ở chế độ `standard`), đồng thời cho phép người dùng bật `'enhanced'` trên mọi Look Pack (`classic`, `paper-cut`, `riso`, `crosshatch`, `painted-depth`, `diagram-math`).

## 2. Bất biến tầm mắt ngang đường chân trời ở góc `eye-level`
- **Quyết định**: Đặt `REF_GROUND_Y = 1410`, `RIG_ADULT_EYE_PX = 437`, và `DEFAULT_HORIZON_BY_ANGLE['eye-level'] = 973`.
- **Lý do**: Với công thức `scale(y) = (y - horizonY) / (yRef - horizonY)`, chiều cao mắt của người trưởng thành tại mọi độ sâu `yFeet > horizonY` đều cho `yEye = yFeet - 437 * scale(yFeet) = 973 === horizonY`. Nhờ đó nhân vật đứng gần hay xa đều khớp định luật phối cảnh tự nhiên.

## 3. Phân tách chế độ tỷ lệ đạo cụ (`world`, `handheld`, `tabletop`, `overlay`, `legacy`)
- **Quyết định**: Các đạo cụ minh họa như `house-model` ở `SH001` mặc định dùng `scaleMode: 'overlay'` và được bọc trong thẻ khung mờ (`wrapOverlayPropInCard`) để phân tách rõ khỏi thế giới thực; khi người dùng đặt `scaleMode: 'world'`, đạo cụ tính trực tiếp từ kích thước thực (`realSizeM × 300 px/m × perspectiveScale`) và đặt sát mặt đất.
- **Lý do**: Chấm dứt hiện tượng "người cao hơn nhà" hoặc đạo cụ minh họa bị lẫn thành sticker trôi lơ lửng trong bối cảnh.

## 4. Tối ưu ngân sách GPU 4GB VRAM (GTX 1650) bằng LRU `RenderTexture` (tối đa 16 texture)
- **Quyết định**: Các lớp tĩnh (`sky`, `far`, `mid`, `nearGround`, `fgOverlay`) của bối cảnh `enhanced` được vẽ với vùng đệm overscan `PAD = 160 px` và bake sang `RenderTexture` trong `StyleResourceCache` với giới hạn LRU `maxTextures = 16`, tự hủy texture cũ khi vượt ngưỡng. Lớp `dynamicLayer` (mây trôi, lá rung, đèn nhấp nháy) vẽ tách biệt mỗi khung.
- **Lý do**: Đảm bảo tốc độ xem trước mượt `≥ 24 fps` tại `540×960` mà không phình VRAM hoặc cắt mép khi camera xoay/pan/thị sai.

## 5. Tách biệt Preview HUD (`showShotCodeHud`) và Export HUD (`exportShowShotCodeHud`)
- **Quyết định**: Tách cờ hiển thị mã cảnh `SH001` thành hai cài đặt độc lập: `showShotCodeHud` (mặc định `true` khi xem trước để duyệt cảnh) và `exportShowShotCodeHud` (mặc định `false` khi xuất video).
- **Lý do**: Ngăn rò rỉ mã debug `SH001` vào video thành phẩm MP4/WebM trong khi vẫn giữ trải nghiệm duyệt cảnh thuận tiện ở tab Xem trước và bảo toàn Golden Frames.

## 6. Bảo mật tải ảnh nền ngoài (R7)
- **Quyết định**: Endpoint `POST /api/projects/:id/backgrounds/upload` kiểm tra đồng thời khai báo MIME (`image/png`, `image/jpeg`, `image/webp`), kích thước `≤ 10 MB`, chữ ký magic bytes thực của tệp nhị phân, băm tên tệp an toàn và cô lập đường dẫn bằng `resolveInside(bgDir, fileName)`, kèm header `X-Content-Type-Options: nosniff` khi phục vụ ảnh.
- **Lý do**: Loại bỏ nguy cơ giả mạo MIME, path traversal và thực thi tệp không hợp lệ trên máy chủ cục bộ.

## 7. Đạo diễn tự động tất định (`autoDirect`) & Quy tắc chống lặp
- **Quyết định**: `resolveAutoDirectForScript` chạy hoàn toàn thuần túy (0 gọi `Math.random`/`Date.now`), chọn `establishing`/`wide` cho bối cảnh mới, `close-up` cho cao trào cảm xúc (`angry`, `surprised`, `sad`), giới hạn tối đa 3 cảnh liên tiếp cùng `shotSize`, và luôn ưu tiên 100% giá trị người dùng ghi đè (`shot.cameraAngle`, `shot.shotSize`).
