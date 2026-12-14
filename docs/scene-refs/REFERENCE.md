# Hồ sơ tham chiếu bối cảnh (Scene References) — Cartoon Studio

> Tài liệu này tổng hợp bộ giả định kiến trúc, tỷ lệ không gian, đường chân trời, ánh sáng và bảng màu cho toàn bộ **16 bối cảnh dựng sẵn** và **7 phong cách tùy biến** trong `src/scene/refs/index.ts`.
> Khi người dùng bổ sung ảnh tham chiếu thực tế vào `docs/scene-refs/<id>/`, chỉ lấy cấu trúc bố cục, tỷ lệ, ánh sáng và bảng màu làm cảm hứng (không sao chép tài sản hay thương hiệu có bản quyền) và ghi rõ nguồn/giấy phép tại đây.

---

## 1. Quy chuẩn tỷ lệ thế giới áp dụng chung
- **Đơn vị chuẩn:** `PX_PER_M_REF = 300 px/m` tại mặt đất tham chiếu `yRef = 1410` (khung dọc `1080×1920`).
- **Người trưởng thành (`adult`):** `1,70 m` (`510 px` chiều cao tổng, tầm mắt ở `437 px` trên bàn chân).
- **Đường chân trời chuẩn ngang tầm mắt (`eye-level`, độ cao máy `1,50 m`):** `horizonY = 973 px` (~50,7% khung hình). Theo công thức `scale(y) = scaleRef * (y - horizonY) / (yRef - horizonY)`, mắt của mọi nhân vật trưởng thành đứng ở bất kỳ độ sâu nào đều nằm chính xác trên `y = 973 px`.
- **Góc thấp (`low-angle`, `0,55 m`):** `horizonY ≈ 1240 px` (tôn cao công trình và nhân vật).
- **Góc cao (`high-angle`, `3,40 m`):** `horizonY ≈ 640 px` (mở rộng mặt sàn/đường phố nhìn từ trên xuống).

---

## 2. Giả định kiến trúc Việt Nam cho các bối cảnh chủ lực

### 2.1. `street` — Phố phường Sài Gòn
- **Bố cục 5 lớp:** Trời gradient + mây → cao ốc xa mờ khí quyển → dãy nhà ống 3–4 tầng mặt phố → cột điện, dây điện võng, cây xanh vỉa hè, xe máy đỗ → vỉa hè gạch con sâu có bó vỉa & lòng đường nhựa có vạch kẻ.
- **Neo tỷ lệ:** Cửa cuốn/cửa chính tầng trệt `2,6 m`, mỗi tầng `3,2 m`, nhà ống `10–13 m`, cây phố `6,5 m`, xe máy `1,1 m`.
- **Vùng đứng an toàn (`standZones`):** Vỉa hè `y = 1290..1510 px`, tách biệt khỏi lòng đường.
- **Ánh sáng:** Ngày nắng xanh trong (bóng đổ chéo từ trái), hoàng hôn cam tím ấm, đêm xanh đậm kèm cửa sổ vàng & đèn đường tỏa hào quang.

### 2.2. `apartment` — Khu chung cư cao tầng (Cảnh `SH001`)
- **Bố cục 5 lớp:** Trời rộng → đường chân trời thành phố xa → 3 khối tháp chung cư 12–18 tầng (khối đế thương mại, ban công xen kẽ, cửa sổ sáng/tắt ngẫu nhiên theo PRNG, mái kỹ thuật) → hàng cây công viên nội khu & đèn đường → sân gạch lát lối đi bộ phối cảnh.
- **Xử lý đạo cụ biểu tượng:** `house-model` tự chuyển sang chế độ `overlay` có khung thẻ nổi bật tinh tế, chấm dứt cảm giác sticker lơ lửng.

### 2.3. `nha-cap-4` — Nhà cấp 4 mái ngói đỏ
- **Neo tỷ lệ:** Cửa gỗ chính 2 cánh cao **`2,2 m`** (cao hơn hẳn nhân vật `1,7 m`), đỉnh mái ngói `4,3 m`, lũy tre & hàng cau hậu cảnh `7,5 m`.
- **Chi tiết đời sống:** Hàng ngói xếp lớp, bóng đổ mái hiên, bậc tam cấp, cửa sổ chớp xanh, chậu hoa giấy, sân gạch tàu đỏ lát lưới phối cảnh.

### 2.4. `pho-co` — Phố cổ mái ngói rêu
- **Mặc định thời điểm:** `sunset` (hoàng hôn ấm), vẫn hỗ trợ đầy đủ `day` và `night`.
- **Chi tiết:** Tường vàng nghệ có vân thời gian, mái ngói âm dương phủ rêu, cửa gỗ chớp, giàn hoa giấy và dây đèn lồng đỏ/vàng có hào quang phát sáng.

### 2.5. Nội thất (`living-room`, `office`, `bank`, `cafe`, `bedroom`, `phong-tro`)
- Trần chuẩn `2,8–3,6 m`; bàn học/bàn làm việc `0,75 m`; quầy giao dịch/bar `1,0–1,05 m`; cửa sổ bệ cao `0,85–0,95 m`.
- Sàn lát gỗ/gạch/thảm theo phối cảnh hội tụ về `vanishingPoint`, có vệt sáng cửa sổ hoặc đèn trần/đèn thả và ambient occlusion chân tường.
- Cấm/cảnh báo phương tiện giao thông (`vehicle`) xuất hiện trái logic trong phòng.

---

## 3. Nguồn & Giấy phép
- **Nguồn:** Tự soạn từ kiến thức phổ thông về kích thước nhân trắc học & kiến trúc dân dụng Việt Nam (TCVN), không sử dụng ảnh có bản quyền.
- **Giấy phép:** `INTERNAL / CC0` (dữ liệu tham số thuần TypeScript trong `src/scene/refs/index.ts`).
