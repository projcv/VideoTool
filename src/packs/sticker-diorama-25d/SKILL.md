# Pack Skill: 2.5D Sticker Diorama (`sticker-diorama-25d`)

## 1. Bản sắc hình ảnh & Sân khấu
- **Sân khấu (`three-25d`):** Không gian diorama 3D có chiều sâu 3 lớp (tiền cảnh khung biên, trung cảnh nhân vật, hậu cảnh kiến trúc) kết hợp nhân vật 2D cắt viền sticker trắng dày (`stick-sticker`, `stickerOutlinePx: 10`).
- **Ánh sáng động theo đạo cụ (`dynamicPropLight: true`):** Khi đạo cụ có trạng thái phát sáng (`glow` / `state=glow`, vd `lightbulb`, `leyden-jar`, `amber-spark`, `lantern`), nguồn sáng phản xạ nhẹ lên bối cảnh diorama.
- **Tỷ lệ khung hình:** Mặc định dọc `9:16` (`1080x1920`, `30fps`), hỗ trợ ngang `16:9` (`1920x1080`).

## 2. Nhịp kể chuyện & Cấu trúc (Shorts / Long-form)
- **0–3 giây đầu (`SH001`):** Lời chào ngắn gọn + câu hook phá vỡ khuôn mẫu, nêu ngay câu hỏi/nghịch lý chính.
- **Nhịp cảnh:** Trung bình **2.2–4.5 giây/cảnh** (tối đa `6.5s`). Đổi góc máy hoặc cỡ cảnh (`wide` → `medium` → `close-up`) sau tối đa **2 cảnh liên tiếp** (snappy pattern interrupt).
- **Tốc độ lời thoại:** Bắt buộc **85–220 từ/phút** (vùng vàng **130–175 từ/phút**). Mỗi câu ngắn gọn dưới `22` từ, có dấu phẩy/chấm ngắt nhịp rõ chữ.
- **Kết thúc (cảnh cuối):** 1 câu chốt đọng lại + lời kêu gọi **đăng ký kênh để đón xem tập mới nhất**.

## 3. Quy tắc Diễn xuất & Đạo cụ
- Mỗi câu thoại bắt buộc có ít nhất 1 hành động nhân vật hoặc 1 đạo cụ/biểu đồ khớp nghĩa đen (Luật Hợp đồng Hình ảnh).
- Chuyển tư thế dứt khoát (`snappyTransitions: true`), chân bám sàn diorama khô ráo, không đứng trên mặt nước.
- Ở nhịp cảm xúc buồn/lo lắng (`sad`/`worried`), cấm dùng chuyển động `bounce`/`hop`/`spin`.
- Giữ nguyên chính tả tiếng Việt chuẩn trong thoại và phụ đề; mọi quy tắc đọc riêng chỉ áp dụng cho TTS.

## 4. Phụ đề & Âm thanh (Safe Zone & Broadcast)
- **Phụ đề:** `bold-outline`, tối đa `5` từ/nhịp, không vượt vùng an toàn dưới `22%` và lề phải `14%` trên `9:16`; không bao giờ chồng thời gian giữa các cue và không vắt qua vết cắt cảnh.
- **Âm thanh:** Chuẩn hóa độ lớn `-14 LUFS`, cắt khoảng lặng thừa đầu/cuối (`trimSilenceMs: 120`), tự giảm nhạc nền khi có lời thoại (auto-ducking).

## 5. Cú pháp `.vscript.md` chuẩn
```markdown
---
pack: sticker-diorama-25d
title: Tiêu đề ngắn gọn
ratio: 9:16
cast:
  - host: Anh Minh (male)
---

## SH001 | scene: inventor-workshop | cam: push-in | light: candlelight | duration: 3.5s
- host [center]: pose=point, mood=surprised
- prop: lightbulb [right] state=glow
- sfx: pop
> Chào các bạn! Hôm nay cùng khám phá vì sao một tia lửa nhỏ lại làm thay đổi cả thế giới nhé!
```
