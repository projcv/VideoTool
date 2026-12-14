# Hướng dẫn phát triển Giao diện (UI Guide) — Cartoon Studio

Tài liệu chuẩn cho lập trình viên khi bổ sung component mới, sửa microcopy hoặc thêm màn hình trong `src/renderer/`.

---

## 1. Quy tắc bất biến về Design Token & Chế độ Sáng/Tối

1. **Không viết màu hex cứng trong JSX** (`bg-[#...]`, `text-[#...]`). Mọi màu phải dùng token ngữ nghĩa khai báo trong `src/index.css`:
   - Bề mặt: `bg-canvas`, `bg-surface`, `bg-surface-raised`, `bg-surface-subtle`
   - Viền: `border-border`, `border-border-strong`
   - Chữ: `text-text`, `text-text-muted`, `text-text-subtle`
   - Trạng thái: `primary`, `success`, `warning`, `danger`, `info` (kèm nền nhẹ `*-soft`)
2. **Bề mặt đơn tầng (Single-elevation):** Thẻ chính dùng `<Card>` (`bg-surface border border-border`); các mục con bên trong dùng `divide-y divide-border` hoặc `bg-surface-subtle` thay vì lồng thẻ có bóng đổ.
3. **Font cục bộ, không CDN:** Toàn bộ font (`Be Vietnam Pro` và `JetBrains Mono`, giấy phép SIL OFL 1.1) nằm trong `/public/fonts/` và được nạp từ `/public/fonts/fonts.css`.
4. **Số liệu & Thời gian:** Luôn gắn lớp `font-mono tabular-nums` cho timecode, FPS, số khung hình, phần trăm và dung lượng tệp.

---

## 2. Cách dùng & mở rộng Bộ 26 Component (`src/renderer/ui/`)

Import thống nhất từ `src/renderer/ui`:
```tsx
import { Button, Card, FormField, Input, StatusPill, ConfirmDialog } from '../../ui';
```

### Quy tắc khi thêm component mới vào `src/renderer/ui/`
1. Hỗ trợ đầy đủ trạng thái: mặc định, hover, `focus-visible`, active, disabled và loading/error (nếu là nút/input).
2. Vùng chạm tối thiểu `44×44px` trên `<1024px` (`min-h-[44px] lg:min-h-[38px]`).
3. Mọi overlay (`Dialog`, `Drawer`, `BottomSheet`, `ConfirmDialog`) bắt buộc dùng `useFocusTrap()` để bẫy focus, đóng bằng `Esc` và trả focus về nút mở.
4. Mọi trường nhập phải bọc trong `<FormField>` để tự nối `id`, `htmlFor`, `aria-invalid` và `aria-describedby`.
5. Sau khi thêm component mới, bổ sung một ví dụ minh họa trên trang **`?ui-kit`** (`src/renderer/features/ui-kit/UiKitPage.tsx`) để kiểm tra trực quan cả Sáng và Tối.

---

## 3. Cách thêm màn hình mới trong `src/renderer/features/`

1. Tạo thư mục `src/renderer/features/<ten-man-hinh>/` và export component chính.
2. Tải lười màn hình trong `src/App.tsx` bằng `React.lazy(...)` để giữ gói tải ban đầu gọn nhẹ.
3. Không đặt logic suy luận trạng thái hoặc ánh xạ lỗi trực tiếp trong JSX — tách thành hàm thuần TS trong `src/renderer/lib/` và viết unit test tại `src/renderer/__tests__/uiLogic.test.ts`.
4. Mọi nhãn miền dữ liệu (bối cảnh, đạo cụ, trang phục, cảm xúc, camera, SFX...) lấy từ `src/shared/assets.ts` hoặc `src/styles/registry.ts`; chuỗi UI chung đặt trong `src/renderer/i18n/vi.ts`.
5. Mọi thông báo lỗi hiển thị cho người dùng phải theo công thức:
   > **"Không thể [hành động] vì [nguyên nhân cụ thể]. Hãy [cách sửa]."**

---

## 4. Quy tắc bảo toàn hiệu năng PixiJS Stage

1. **Không tạo lại PixiJS renderer khi đổi kích thước cửa sổ.** Giữ cố định bộ đệm nội bộ (`540×960` cho Xem trước ở chế độ 50%, `460×600` cho Nhân vật), bọc trong `.pixi-stage-host` có `aspect-ratio` và để CSS co giãn tự động.
2. **Không gọi React `setState` mỗi khung `requestAnimationFrame`.** Lưu `playheadMsRef` trong `useRef`, gọi `renderer.renderAtTime(...)` trực tiếp trong rAF, cập nhật scrubber/timecode qua DOM ref và chỉ đồng bộ React state tiết chế (~6Hz).
3. **Không để thời gian thực (`Date.now`, `performance.now`, `Math.random`) rò vào `src/shared/`, `src/render/`, `src/scene/`, `src/character/`, `src/server/`.**

---

## 5. Checklist kiểm thử trước khi bàn giao thay đổi UI

- [ ] `npm test` xanh toàn bộ (bao gồm `studio.test.ts`, `styles.test.ts`, `uiLogic.test.ts`).
- [ ] `npm run lint` (`tsc --noEmit`) và `npm run build` không lỗi.
- [ ] Mở `/?ui-kit` kiểm tra đủ 26 component ở cả Sáng và Tối.
- [ ] Kiểm tra thủ công 4 kích thước (`360×800`, `768×1024`, `1280×720`, `1920×1080`) ở cả Sáng và Tối: không cuộn ngang toàn trang, nút cảm ứng đủ lớn, dialog/drawer đóng bằng `Esc`.
