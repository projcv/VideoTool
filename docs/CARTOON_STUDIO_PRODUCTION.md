# Chuẩn Sản Xuất Video Hoạt Hình — Cartoon Studio Production

Tài liệu này liên kết và triển khai bộ kỹ năng sản xuất chuẩn **[`cartoon-studio-production`](../.agents/skills/cartoon-studio-production/SKILL.md)** trực tiếp vào ứng dụng **Cartoon Studio (RenderVideoTool)**.

Mọi video được khởi tạo, viết kịch bản JSON, xem trước và kết xuất đều tuân thủ **4 lớp kiến trúc** và **4 Luật Đạo diễn** bắt buộc:

1. **Luật 1 — Hợp đồng hình ảnh theo nhịp:** Mỗi câu thoại có hình ảnh, đạo cụ, hành động nhân vật hoặc sơ đồ minh họa tương ứng trên màn hình. Hỗ trợ xuất trực tiếp `episode.md` và `shot-plan.md` chuẩn Phụ lục E.
2. **Luật 2 — Thế giới sống:** Mọi cảnh ngoại cảnh/đông người ở chế độ 3D Chiều sâu (`enhanced`) đều có chuyển động nền tất định (người đi bộ hậu cảnh, đàn chim bay, bụi nắng/lá bay/đom đóm đêm) — không để sân khấu trống tĩnh.
3. **Luật 3 — Chiều sâu ba lớp thật:** Tách bạch Tiền cảnh (vật khung biên tạo parallax) / Trung cảnh (nhân vật & hành động chính) / Hậu cảnh (kiến trúc, đường lùi xa, chân trời & vòm trời 3D).
4. **Luật 4 — Nhịp cắt đa góc:** Luân phiên cỡ cảnh (`establishing`, `wide`, `medium`, `close-up`), góc máy (`eye-level`, `low-angle`, `high-angle`, `top-down`) và chuyển động máy theo nhịp truyện; cấm lặp 3+ cảnh tĩnh giống hệt nhau.
5. **Diễn xuất chạm đất & tiết chế:** Cấm vật cầm lơ lửng; cấm lặp nhảy bật (`bounce`/`hop`/`spin`) ở nhịp buồn/bi kịch; tuân thủ quy tắc 180° và hướng nhìn đối thoại.
6. **Bản đồ phát âm TTS tách biệt phụ đề:** `settings.ttsPronunciationMap` (ví dụ `Boong → Bong`) chỉ áp dụng cho văn bản gửi sang bộ đọc TTS, giữ nguyên 100% chính tả gốc ở phụ đề, bóng thoại và file `.srt`.
7. **Cổng Contact Sheet trước khi render:** Công cụ kiểm tra khung hình toàn tập cỡ điện thoại ngay tại tab *Xuất video*, kèm chấm Pass/Fix từng cảnh, xuất ảnh PNG Contact Sheet và nhật ký `review-log.md`.

## Ánh xạ mã nguồn triển khai

- Bộ skill gốc gắn vào dự án: `/.agents/skills/cartoon-studio-production/SKILL.md`
- Hồ sơ chuẩn, bộ kiểm định 4 Luật & trình xuất `episode.md` / `shot-plan.md` / `review-log.md`: `/src/shared/productionStandard.ts`
- Bản đồ phát âm TTS không làm lệch phụ đề: `/src/shared/viNormalizer.ts`, `/src/renderer/services/ttsClient.ts`, `/server.ts`
- Thế giới sống 3D & vật khung tiền cảnh 3 lớp parallax tất định: `/src/scene/threeScenes.ts`
- Bơm chuẩn vào file yêu cầu `.txt` & `SCRIPT_JSON_GUIDE.md`: `/src/shared/scriptSpec.ts`
- Giao diện chọn Profile, chỉnh Bản đồ phát âm, xuất Shot Plan & duyệt Contact Sheet: `/src/renderer/features/create/CreateView.tsx`, `/src/renderer/features/export/ExportView.tsx`, `/src/renderer/features/export/ContactSheetDialog.tsx`
