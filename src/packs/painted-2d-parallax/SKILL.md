# Pack Skill: Painted 2D Parallax (`painted-2d-parallax`)

## 1. Bản sắc hình ảnh & Chiều sâu
- **Look (`painted-depth`) + Sân khấu (`three-25d`):** Sử dụng ánh sáng ấm, độ sâu parallax đa lớp và thời tiết hữu cơ (`sunbeams`, `leaves`, `rain`, `snow`, `night-vignette`).
- **Máy quay mặc định:** `drift` và `pan-right` / `zoom-in` chậm, tránh giật mạnh (`whip-pan` / `shake`) để giữ cảm giác tranh vẽ sống động.

## 2. Nhịp kể chuyện & Diễn xuất
- **Nhịp cảnh:** Trung bình **3.0–6.0 giây/cảnh** (tối đa `8.5s`); mở đầu có cảnh toàn cảnh thiết lập không khí trước khi đẩy vào trung cảnh/cận cảnh.
- **Tốc độ lời thoại:** **85–205 từ/phút** (vùng vàng **115–155 từ/phút**), có khoảng thở tự nhiên giữa các câu.
- **Diễn xuất tiết chế:** Nhân vật chạm đất, cử chỉ mềm mại (`idle`, `talk`, `sit`, `think`, `hold`); tuyệt đối không dùng `bounce`/`hop` ở cảnh trầm lắng.
- **Cấu trúc bắt buộc:** Mở đầu giới thiệu ngắn gọn ở `SH001`, kết thúc đọng lại + lời kêu gọi **đăng ký kênh để đón xem tập mới nhất**.

## 3. Phụ đề & Âm thanh
- **Phụ đề (`classic-box`):** Tối đa `6` từ/nhịp, vùng an toàn dưới `22%`, không chồng cue và không cắt ngang ranh giới cảnh.
- **Âm thanh:** `-14 LUFS`, cắt khoảng lặng `160ms`, nhạc nền trầm ấm tự giảm âm khi thoại.
