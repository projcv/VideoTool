# Pack Skill: Classic Flat 2D Cartoon (`classic-2d-cartoon`)

> Baseline production specification migrated from `.agents/skills/cartoon-studio-production/SKILL.md` — default fallback pack for legacy JSON scripts and classic Vietnamese 2D storytelling.

## 1. Bốn Luật Đạo Diễn Bắt Buộc (4 Director Laws)
1. **Luật 1 — Hợp đồng Hình ảnh theo nhịp (Visual Contract):** Mỗi câu thoại bắt buộc có hành động nhân vật, đạo cụ (`prop`) hoặc sơ đồ (`explainer`) hiển thị đúng nghĩa đen điều đang nói; cấm cảnh sân khấu trống đứng nói suông.
2. **Luật 2 — Thế giới Sống (Living World):** Cảnh ngoại cảnh phải có lớp đạo cụ, thời tiết (`leaves`, `sunbeams`, `rain`...) hoặc hoạt động nền để khung hình luôn có sự sống.
3. **Luật 3 — Chiều sâu 3 Lớp (3-Layer Depth):** Tách bạch hậu cảnh (bầu trời/kiến trúc), trung cảnh (nhân vật chính) và tiền cảnh (`foreground` prop / khung viền) để tạo parallax rõ khi máy di chuyển.
4. **Luật 4 — Nhịp cắt Đa góc (Multi-Angle Rhythm):** Luân phiên cỡ cảnh (`establishing` / `wide` / `medium` / `close-up`), góc máy và chuyển động camera; tuyệt đối không lặp **≥ 3 cảnh liên tiếp** cùng cỡ cảnh và máy đứng yên.

## 2. Diễn xuất, Tỷ lệ & Liên tục 180°
- Chân nhân vật luôn bám mặt sàn khô đi lại được; tuyệt đối không để vật cầm tay lơ lửng không gắn vào nhân vật.
- Giữ nhất quán vị trí trái/phải của nhân vật trong cùng bối cảnh (quy tắc 180°); hai nhân vật hội thoại quay mặt vào nhau.
- Diễn xuất tiết chế ở nhịp buồn/lo lắng (`sad` / `worried`): chỉ dùng dáng chạm đất (`idle`, `think`, `talk`), **cấm** dùng `bounce` / `hop` / `spin`.
- **Quy tắc chính tả & phát âm TTS:** Giữ nguyên chính tả tiếng Việt chuẩn trong thoại và phụ đề; mọi bản đồ đọc riêng (vd `Boong → Bong`) chỉ áp dụng tự động khi tổng hợp giọng nói.

## 3. Cấu trúc Kịch bản, Nhịp đọc & Độ dài
- **Tỷ lệ khung hình:** Hỗ trợ `9:16` (`1080x1920`) và `16:9` (`1920x1080`), `30fps` CFR.
- **Nhịp cảnh:** Trung bình **2.5–5.5 giây/cảnh** (tối đa `8.5s`).
- **Tốc độ lời thoại:** Bắt buộc **85–220 từ/phút** (vùng vàng **120–165 từ/phút**); mỗi câu `8–20` từ, có dấu phẩy/chấm ngắt nhịp rõ ràng.
- **Mở đầu (`SH001`):** Lời chào ngắn gọn + giới thiệu ngay chủ đề/câu hỏi trong 2–3 giây đầu.
- **Kết thúc (cảnh cuối):** Tóm gọn 1 câu đọng lại + lời kêu gọi **đăng ký kênh để đón xem tập mới nhất**.

## 4. Phụ đề & Âm thanh Chuẩn Phát Sóng
- **Phụ đề (`bold-outline`):** Tối đa `6` từ/nhịp, nằm trên vùng an toàn dưới `22%` và tránh cột phải `14%` ở khung `9:16`; các cue tuyệt đối không chồng thời gian (`start < end`) và không vắt qua vết cắt cảnh.
- **Âm thanh:** Chuẩn hóa độ lớn `-14 LUFS`, cắt khoảng lặng thừa `trimSilenceMs: 140`, tự giảm nhạc nền khi có lời thoại (auto-ducking ≤ -6 dB).

## 5. Cú pháp `.vscript.md`
```markdown
---
pack: classic-2d-cartoon
title: Mẹo tiết kiệm dễ làm mỗi ngày
ratio: 9:16
cast:
  - minh: Anh Minh (male)
  - lan: Chị Lan (female)
---

## SH001 | scene: living-room | cam: zoom-in | light: day | duration: 4.5s
- minh [left]: pose=talk, mood=happy
- lan [right]: pose=idle, mood=thinking
- prop: piggy-bank [center] state=float
- transition: fade
> Chào các bạn! Hôm nay Minh và Lan chia sẻ một thói quen tiết kiệm nhỏ mà cực kỳ hiệu quả nhé!
```
