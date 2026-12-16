---
name: cartoon-studio-production
description: Reusable production standard for story and explainer cartoon videos (Shorts 9:16 and long-form 16:9) made from many different scripts, series and channels. Covers script-to-shot-plan, camera and scale logic, quality gates, voice/SFX/caption rules, QA, and batch production across episodes, on any engine (RenderVideoTool / PixiJS + Three.js 3D, Remotion + Three.js 3D). Use this skill whenever the user wants to plan, storyboard, build, review, render or batch-produce animated episodes, or mentions kịch bản, storyboard, shot plan, bảng cảnh, dựng video hoạt hình, Shorts, tập mới, nhiều video cùng lúc, hồ sơ kênh hoặc series, góc máy, tỷ lệ cảnh, kiểm tra trước khi render, boong-3d-studio, even if the skill is not named.
---

# Cartoon Studio Production (dùng chung nhiều video, nhiều kịch bản)

Tiêu chuẩn sản xuất video hoạt hình kể chuyện và giải thích được gắn trực tiếp vào dự án Cartoon Studio (RenderVideoTool). Skill tách thành 4 lớp để dùng lại cho mọi tập mà không phải viết lại:

| Lớp | Nội dung | Nơi đặt | Đổi khi nào |
|---|---|---|---|
| **Core** | Quy trình, 4 Luật Đạo diễn, cổng chất lượng, kiểm tra bắt buộc (mục 1–12 của file này) | Phần đầu file & `src/shared/productionStandard.ts` | Hiếm |
| **Profile** | Bản sắc kênh/series: giọng điệu, nhân vật, giọng đọc, bản đồ phát âm, SFX/nhạc, định dạng | Phụ lục A–B & `PRODUCTION_PROFILES` | Mỗi kênh/series |
| **Adapter** | Cách thực hiện trên một engine cụ thể (lệnh, API, trường JSON) | Phụ lục C–D | Mỗi engine |
| **Episode** | Kịch bản, shot plan, nhật ký review của một video | `episodes/<slug>/` hoặc xuất trực tiếp từ tab Tạo video / Xuất video | Mỗi video |

**Quy tắc vàng:** không viết cứng tên kênh, đường dẫn, nhân vật, giọng đọc hay lệnh engine vào Core. Thứ riêng của kênh → Profile. Thứ riêng của engine → Adapter. Thứ riêng của một video → Episode.

## 0. Đọc gì khi nào

| Việc | Xem |
|---|---|
| Bắt đầu một kênh/series mới | Phụ lục A (sao chép thành hồ sơ mới rồi điền) |
| Làm video cho kênh Boong Kể Chuyện | Phụ lục B |
| Làm trên RenderVideoTool (PixiJS + Three.js 3D, Script JSON) | Phụ lục C |
| Làm trên Remotion + Three.js (3D toon) | Phụ lục D |
| Lập bảng shot, bảng review, bảng theo dõi nhiều tập | Phụ lục E |

Chỉ đọc phụ lục cần cho việc đang làm. Phần Core (mục 1–12) luôn áp dụng.

## 1. Quy trình chuẩn cho mỗi tập

1. **Intake.** Xác định: (a) profile, (b) adapter/engine, (c) định dạng (Shorts 9:16, long-form 16:9…) và thời lượng, (d) nguồn kịch bản. Chỉ tự suy ra từ dự án khi chắc chắn; chỉ hỏi người dùng khi một lựa chọn chưa rõ về cốt truyện/phong cách **thật sự** làm đổi cảnh quay. Chưa có profile → tạo từ Phụ lục A với giả định ghi rõ để người dùng duyệt.
2. **Tạo hoặc cập nhật Episode workspace** (mục 2). Không tạo bản sao khi đã có.
3. **Từ kịch bản đến Shot Plan** (mục 3), kèm Hợp đồng hình ảnh (Luật 1).
4. **Cổng tiền sản xuất.** Trình người dùng duyệt storyboard theo từng shot và bảng xem trước (contact sheet / board) cho bối cảnh/vật thể mới trước khi render đầy đủ. Board phải thể hiện chi tiết, bố cục, bảng màu, tỷ lệ thật định làm, không phải khối giữ chỗ.
5. **Dựng theo adapter.** Ưu tiên **tái sử dụng** tài sản đã duyệt trong thư viện chung; chỉ làm mới khi chưa có.
6. **Kiểm tra bắt buộc** (mục 6) trên bản xem trước ngắn ở kích thước giao hàng. Sửa tại nguồn shot rồi xem lại đoạn đó.
7. **Render đầy đủ** và QA tự động; ghi nhật ký. Output render thường quy trình để ở mức im lặng; chỉ báo hoàn thành hoặc lỗi có thể xử lý.
8. **Kết thúc tập:** cập nhật thư viện tài sản, bảng shot, bảng theo dõi; báo cáo ngắn (mục 10).

## 2. Episode workspace và thư viện dùng chung

Tuân theo cấu trúc dự án sẵn có; chỉ tạo mới khi chưa có. Mặc định:

```text
<dự án>/episodes/<slug>/
  episode.md        # nguồn kịch bản/lời dẫn, profile, adapter, định dạng, trạng thái
  shot-plan.md      # bảng shot duy nhất của tập (mẫu: Phụ lục E)
  review-log.md     # Pass/Fix theo mốc thời gian
  assets-used.md    # ID tài sản tái dùng và tài sản mới
<dự án>/library/    # DÙNG CHUNG nhiều tập
  characters/  sets/  props/  sfx/  music/  manifest.md
```

- Mỗi tài sản trong thư viện có **ID ổn định**, mô tả, tỷ lệ thật, trạng thái duyệt, profile áp dụng. **Tái sử dụng trước khi làm mới.**
- Phản hồi theo mốc thời gian: tìm đúng shot trong bảng, chỉ kiểm tra nguồn shot, tài sản liên quan và các shot kề (khi liên tục yêu cầu), cập nhật dòng đó, render lại đúng đoạn để duyệt.

## 3. Từ kịch bản đến Shot Plan

- Nhận kịch bản/lời dẫn ngắn mô tả điều gì xảy ra, nhân vật làm gì, kết quả nhìn thấy được hoặc phản ứng mong muốn. Từ đó **tự suy ra** shot plan chi tiết, dựa trên cốt truyện và thời lượng giọng đọc: chọn cỡ cảnh, bố trí, cắt, chuyển động. Tôn trọng mọi chỉ đạo rõ ràng của người dùng.
- Mỗi shot ghi: **ID ổn định**, khoảng thời gian/frame, **câu thoại**, **hình ảnh bắt buộc** (hành động/kết quả thấy được), tài sản dùng, ý đồ máy, trạng thái duyệt/mốc review.
- Với mọi chuyển động máy, ghi **nó dẫn sự chú ý tới đâu**, bắt đầu và dừng ở đâu, khi nào. Khung hình đã rõ hành động/phản ứng thì **giữ khung**, đừng thêm chuyển động.
- Khi tổng thời lượng render lệch đáng kể so với storyboard sau khi có giọng đọc/mốc thời gian, **chỉnh nhịp hoặc sửa lời dẫn** rồi kiểm tra lại độ phủ shot; không kéo dài một hành động tĩnh để lấp thời gian dư.

## 4. Bốn Luật Đạo diễn (mặc định; Profile hoặc định dạng được ghi đè)

1. **Luật 1: Hợp đồng hình ảnh theo nhịp.** Một câu = một hình ảnh cụ thể, mỗi shot 3–6 giây (Shorts có thể ngắn hơn theo profile). Trước khi dựng, lập bảng `[Giây] | [Câu thoại] | [Hình ảnh bắt buộc] | [Đám đông & Máy]`. **Không bao giờ** kể ra một hình ảnh cụ thể (dân làng đói, con chó gầy, trẻ con reo hò…) mà không cho thấy nó trên màn hình.
2. **Luật 2: Thế giới sống.** Mọi cảnh ngoại cảnh/chợ/đông người phải có lớp sống ở hậu cảnh và trung cảnh phù hợp bối cảnh (người đi lại, phương tiện, động vật, khói bụi, lá bay…). Không để sân khấu trống với hai nhân vật đứng yên. Danh mục thành phần cụ thể nằm ở Profile/Adapter.
3. **Luật 3: Chiều sâu ba lớp thật.** Tiền cảnh / trung cảnh / hậu cảnh. Không xếp nhà cửa thành một hàng ngang phẳng; so le theo nhiều độ sâu, đường lùi xa, vật khung tiền cảnh, để máy chuyển động tạo parallax rõ rệt.
4. **Luật 4: Nhịp cắt đa góc.** Luân phiên toàn cảnh thiết lập, cận phản ứng/vật thể, qua vai, cảnh đám đông; kết hợp pull-back reveal, cross-dissolve đồng hướng, và chuyển bảng màu mạnh khi đổi tâm trạng/không gian. **Đổi máy khi nhịp hình ảnh đổi**, không đổi theo đồng hồ.

## 5. Cổng chất lượng triển khai (bắt buộc)

- **Storyboard là hợp đồng, không phải bằng chứng đã dựng xong.** Dịch từng hành động trong lời dẫn thành shot, vật thể nhìn thấy, chuyển động nhân vật và hậu quả. Không để lời dẫn chạy trên một bối cảnh chung chung trong khi máy chỉ trôi nhẹ.
- **Dựng thế giới nhận diện được, không phải khối giữ chỗ.** Hình khối nguyên thủy chỉ dùng cho bố trí hoặc đạo cụ phụ đơn giản có chủ đích. Vật thể/bối cảnh đặc trưng của câu chuyện (tàu, xe, cung điện, phố, chiến trường, cửa hàng…) phải có hình bóng rõ, nhiều lớp hình, biến thể chất liệu/màu và chi tiết nhận diện để **đọc được trên điện thoại**. Giữ đúng phong cách đã duyệt của profile; không bắt buộc quang thực.
- **Mọi cảnh ngoại cảnh** có tiền cảnh, trung cảnh, hậu cảnh rõ ràng, có chi tiết trang trí và sự sống nền phù hợp; không đổ đầy chi tiết cạnh tranh với hành động.
- **Mỗi phần truyện** có ít nhất ba bố cục khác nhau: (1) thiết lập địa điểm, (2) hành động dễ đọc, (3) phản ứng/chèn/tiết lộ. Chọn độ cao máy, góc phương vị, khoảng cách, điểm nhìn, FOV theo từng nhịp. Dịch X/Y/Z nhỏ trong cùng một bố cục chính diện **không tính** là đổi máy. Dùng theo dõi, đẩy/kéo, quay quanh, POV, qua vai, góc thấp/cao, hoặc cắt có chủ đích; tránh đung đưa ngẫu nhiên.
- **Mỗi câu chuyện có bảng màu và ánh sáng riêng:** key/fill/rim, tương phản chủ thể–nền, bóng đổ, chiều sâu khí quyển, nguồn sáng môi trường. Không dùng lại cùng một bầu trời/mặt đất phẳng cho mọi bối cảnh.
- **Cấm mặc định phòng thí nghiệm & cấm tự chèn bảng giải thích:** Không bao giờ để bối cảnh tự rơi về `science-lab`, `inventor-workshop` hoặc `studio-board` khi kịch bản không diễn ra ở đó (fallback mặc định phải là phòng trung tính `living-room` và phát cảnh báo `UNKNOWN_SCENE_FALLBACK`). Các gói kể chuyện (`allowExplainerBoard: false`) tuyệt đối không chèn bảng giải thích / whiteboard / biểu đồ nổi; chỉ gói `motion-diagram` (hoặc `riso-editorial` khi tác giả chủ động khai báo) mới hiển thị `explainer`.
- **Trước khi render đầy đủ:** render keyframe hoặc contact sheet ở cỡ điện thoại và so với storyboard: nhận ra được địa điểm, hành động chính, vật thể quan trọng, phản ứng nhân vật **không cần lời dẫn**? Ba lớp có tách bạch? Các nhịp liên tiếp có đổi bố cục? Nếu shot then chốt vẫn là sân khấu trống, khối giữ chỗ, vật thể quá nhỏ hoặc máy gần như không đổi thì cải thiện bối cảnh/tài sản/máy trước khi đi tiếp.

## 6. Các kiểm tra bắt buộc (ghi Pass/Fix kèm mốc thời gian vào `review-log.md`)

- **Thiết lập không gian & theo dõi chủ thể.** Khi nhịp phụ thuộc nhân vật đi đâu, cho thấy không gian dùng được và đích đến ở góc rộng hoặc đầu một chuyển động liên tục. Bố trí diễn viên và cột mốc trước, sau đó máy mới bắt đầu theo ở khoảng cách dễ đọc; chừa khoảng trống phía trước chủ thể, giữ hướng màn hình, dừng ở đích/tiết lộ/phản ứng.
- **Chuyển giao máy & tiết lộ.** Khi chuyển sự chú ý từ môi trường sang nhân vật/vật thể, định ba điểm kiểm tra: chủ thể bắt đầu, cột mốc dẫn mắt, khung đáp nơi thông tin đọc được. Khi đổi độ cao/góc máy, dựng thật tiền cảnh/hậu cảnh tham chiếu. Chèn cận cho vật nhỏ cần xem rõ.
- **Xem hành động tắt tiếng.** Phát từng nhịp hành động chính ở cỡ giao hàng, tắt tiếng. Người xem phải biết điều gì xảy ra, hướng chuyển động/lực khi cần, và nhân vật phản ứng ra sao; tiếp xúc luôn chạm đất; vật thể che trước/sau đúng.
- **Lời thoại → hình ảnh.** Trong shot plan ghi: câu/khoảng thời gian, chủ thể hay vật thể then chốt, hành động hoặc hậu quả thấy được, shot hiển thị. Trên bản xem trước, đánh dấu Pass/Fix theo từng nhịp cụ thể.
- **Hòa nhập nền.** Với mỗi bối cảnh mới hoặc đổi nhiều và mỗi thiết lập máy mới, xem một khung ghép ở cỡ giao hàng có nhân vật và vật thể chính.
- **Che khuất & tiếp xúc.** Phát và tua qua lúc tiến tới, lúc giao nhau/chạm, lúc rời đi để phát hiện chi xuyên hình khối, sai thứ tự trước-sau, vật rời khỏi tay.
- **Lực & phản ứng cơ thể.** Dựng tư thế khởi đầu đọc được, khoảnh khắc mất thăng bằng, rồi hệ quả (trượt, bám, hồi phục).
- **Tỷ lệ, góc máy, liên tục** (mục 7).

## 7. Tỷ lệ, góc máy và liên tục

- **Neo tỷ lệ (đơn vị thế giới WU, mặc định 1 WU = 1 mét):** người lớn ≈ 1,7; cửa đi ≈ 2,1; mỗi tầng nhà ≈ 3,0–3,3; xe máy cao ≈ 1,1; ô tô cao ≈ 1,5. Mọi vật thể thế giới tuân neo này theo độ sâu; **biểu tượng đồ họa (overlay) tách riêng**, vẽ có khung/bóng để không lẫn vào cảnh.
- **Đường chân trời = mức mắt của máy.** Máy ngang tầm mắt: mắt người đứng ở mọi độ sâu cùng nằm trên đường chân trời; xa thì nhỏ hơn và chân cao dần về phía chân trời. Góc thấp: chân trời thấp, chủ thể/công trình hùng vĩ. Góc cao: chân trời cao hoặc ra ngoài khung, thấy mặt sàn.
- **Liên tục:** giữ hướng màn hình và vị trí trái/phải của nhân vật qua các shot cùng bối cảnh (quy tắc 180°); hai nhân vật đối thoại phải hướng về nhau; giữ trang phục, đạo cụ cầm, ánh sáng, thời điểm trong ngày giữa các shot kề nhau.
- **Cổng Pass/Fix về tỷ lệ:** không nhân vật nào cao hơn cửa/nhà/cây ở cùng độ sâu; vật thể không lơ lửng khi không có chuyển động đã định; nhân vật đứng trên mặt phẳng có thể đứng được.

## 8. Nhân vật và diễn xuất

- Thiết kế nhân vật (hình dạng, màu, bộ phận, rig) nằm ở **Profile/Adapter**, phải được duyệt và nhất quán giữa các tập.
- **Không có manơcanh đứng cứng và không nhảy bật liên tục.** Chân luôn bám đất khi nói, cười, giật mình, vẫy, chỉ. Khi nhân vật đang nói, miệng/cử động gắn **đúng câu của người nói** theo mốc thời gian; hành động biểu cảm theo ngữ cảnh.
- **Không vật cầm lơ lửng.** Vật cầm/mang phải có tư thế cầm/mang hoặc gắn trực tiếp vào tay/mặt bàn, không lơ lửng giữa không trung.
- **Diễn xuất tiết chế** ở nhịp nhân văn/bi kịch: vi biểu cảm đúng mực, nghiêng người nhẹ; không dùng `bounce`/`hop`/`spin` ở nhịp buồn/bi kịch. Chớp mắt theo chu kỳ tự nhiên (~2,5 giây).

## 9. Âm thanh và phụ đề

- **Giọng đọc, bộ giọng nhân vật, thông số TTS, bản đồ phát âm, thẻ cảm xúc, thư viện SFX/nhạc, mức mix** lấy từ Profile. Áp **bản đồ phát âm chỉ cho chuỗi đưa vào TTS** (`viNormalizer.ts` + `settings.ttsPronunciationMap`); giữ nguyên chính tả gốc trong phụ đề, tiêu đề, caption, SRT.
- **SFX/Foley theo nhịp truyện:** đặt SFX khớp cảnh tại đúng nhịp (mặc định 0,35–0,55 âm lượng tương đối). Nhạc nền tự giảm âm lượng (`auto-ducking`) khi có lời thoại.
- Đối chiếu thời lượng giọng đọc/mốc thời gian với shot đã duyệt trước khi dựng cuối. Phụ đề nằm trong vùng an toàn của nền tảng.

## 10. Làm nhiều tập/kịch bản cùng lúc (batch)

1. Đọc **profile một lần**. Với mỗi kịch bản tạo workspace riêng (mục 2).
2. **Lập shot plan cho tất cả tập trước**, gom danh sách tài sản cần làm mới, loại trùng với thư viện, trình duyệt một lần.
3. Làm **tài sản dùng chung trước**, rồi dựng từng tập; chạy các kiểm tra ở mục 6 **riêng cho từng tập**.
4. Giữ một **bảng theo dõi** (mẫu ở Phụ lục E).
5. Một tập lỗi không chặn các tập khác; báo rõ tập nào dừng và vì sao.
6. Khi kết thúc: báo cáo gọn cho từng tập.

## 11. Định nghĩa "xong" của một tập

- [ ] Shot plan đầy đủ, mỗi câu thoại then chốt có hình ảnh tương ứng đã Pass (Lời thoại → hình ảnh).
- [ ] Các kiểm tra mục 6 & cổng kiểm định tự động (`auditProductionStandards`) đều Pass hoặc có ghi chú chấp nhận.
- [ ] Contact sheet ở cỡ điện thoại đã duyệt trước khi render đầy đủ.
- [ ] Thời lượng khớp storyboard; âm thanh, bản đồ phát âm TTS, phụ đề đúng Profile.
- [ ] Tài sản mới đã vào thư viện kèm ID; `assets-used.md`, `review-log.md` cập nhật.
- [ ] Tệp xuất nằm đúng thư mục; không còn cảnh báo QA chưa xử lý.

## 12. Lỗi thường gặp (tránh)

- Viết cứng tên kênh, đường dẫn, giọng đọc vào quy tắc chung thay vì Profile.
- Tạo thêm một bảng shot mới thay vì cập nhật bảng hiện có; làm lại tài sản đã có trong thư viện.
- Render đầy đủ khi chưa duyệt contact sheet/preview.
- Đổi máy chỉ bằng dịch nhẹ X/Y/Z trong cùng bố cục; lặp ≥ 3 cảnh tĩnh cùng cỡ cảnh & góc máy.
- Bối cảnh một mặt phẳng + hai nhân vật đứng yên; vật cầm lơ lửng; nhân vật nhảy lặp ở nhịp buồn.
- Quên rằng bản đồ phát âm chỉ dành cho TTS, làm sai chính tả trong phụ đề.

---

# Phụ lục

## Phụ lục A: Mẫu hồ sơ kênh/series (Profile)

Sao chép mẫu này cho mỗi kênh hoặc series mới, rồi điền (đánh dấu `(cần duyệt)` với giả định). Core luôn áp dụng; Profile chỉ ghi đè hoặc bổ sung.

- **Nhận diện:** `id`, tên kênh/series, nền tảng, ngôn ngữ, đối tượng, engine mặc định.
- **Giọng điệu & chuẩn nội dung:** giọng điệu, mức hài hước ở nhịp bi kịch, nguyên tắc trung thành nguyên tác, cấu trúc kể chuyện.
- **Định dạng & nhịp:** Shorts 9:16 (35–65s, 2.5–5s/shot) hoặc Long-form 16:9 (5–8 phút, 3–6s/shot).
- **Nhân vật (Character Bible):** `id`, vai trò, rigStyle, màu, giọng, tính cách diễn xuất, trạng thái duyệt.
- **Bối cảnh & thế giới sống:** phong cách Look, chế độ 3D (`enhanced`), thành phần thế giới sống ưu tiên cho Luật 2.
- **Giọng đọc & âm thanh:** dàn giọng nhân vật, **Bản đồ phát âm TTS** (ví dụ `Boong -> Bong`), mức SFX & nhạc nền.
- **Phụ đề & kiểm tra bổ sung / điều cấm.**

## Phụ lục B: Hồ sơ kênh Boong Kể Chuyện (`boong-storytelling`)

- **Giọng điệu:** pha hài duyên dáng, dí dỏm, ngôn từ hiện đại gần gũi kiểu `@RicksClips3000`, nhưng **giữ trọn giá trị nhân văn và bối cảnh lịch sử nguyên tác** (có "Góc nhìn văn học" lắng đọng ở cuối tập).
- **Diễn xuất tiết chế:** ở nhịp xúc động dùng cảm xúc kiềm chế (`sad`/`neutral`), không dùng `bounce`/`hop`/`spin` gây phản cảm.
- **Định dạng:** Long-form FULL 5–8 phút hoặc Highlight Shorts 45–65s (hook trong 2 giây đầu + câu hỏi kéo bình luận cuối video). Top 5 / Top 10 tuân thủ trung thực hình ảnh từng mệnh đề.
- **Bản đồ phát âm bắt buộc:** `Boong -> Bong` chỉ áp dụng cho chuỗi đưa vào TTS, giữ nguyên `Boong` trên phụ đề & tiêu đề.
- **Thế giới sống:** ngoại cảnh làng/chợ/phố luôn có người đi lại ở hậu cảnh, đàn chim bay, lá/bụi bay, phương tiện qua lại.

## Phụ lục C: Adapter RenderVideoTool (PixiJS v8 + Three.js 3D, Script JSON v3.2/v3.3)

Ứng dụng web Cartoon Studio cục bộ (React 19 + TypeScript + PixiJS v8 + Three.js WebGL 3D + Express + FFmpeg), xuất MP4 1080×1920 30fps, dữ liệu một video là **Script JSON**.

### 1. Kiến trúc dựng hình & tính tất định
- **Chế độ 3D Chiều sâu (`sceneQuality: 'enhanced'`):** 18 bối cảnh 3D thật dựng bằng Three.js (`src/scene/threeScenes.ts`, `src/scene/threeStageRenderer.ts`) với vòm trời khí quyển, kiến trúc Việt Nam & cung điện/xưởng phát minh, **Thế giới sống động 3D (Luật 2: người đi bộ hậu cảnh, đàn chim bay, bụi/lá/đèn bay)** và **Vật khung tiền cảnh 3 lớp parallax (Luật 3)**, kết hợp rig nhân vật 2D/Stick-Sticker/Chibi đặt đúng mặt đất & phối cảnh `worldScale`.
- **Tất định 100%:** cấm `Math.random`, `Date.now`, `performance.now` trong `src/render`, `src/scene`, `src/character`, `src/styles`, `src/shared/audio`; mọi ngẫu nhiên đi qua `prng.ts` với `seed`.
- **Tương thích ngược:** look `classic` & `sceneQuality: 'standard'` được giữ nguyên cho dự án cũ.

### 2. Ánh xạ Core → RenderVideoTool

| Khái niệm Core | Hiện thực trong RenderVideoTool |
|---|---|
| Hồ sơ kênh (Profile) | Chọn ngay ở tab *Tạo video* (`settings.productionProfileId` & `src/shared/productionStandard.ts`) → tự động bơm luật vào file prompt `.txt` và bộ kiểm định. |
| Hợp đồng hình ảnh (Luật 1) | Mỗi shot khai báo nhân vật, `props`/`customObjects`, `explainer`, camera; xuất `shot-plan.md` & `episode.md` 1 chạm. |
| Thế giới sống (Luật 2) | Bật `sceneQuality: 'enhanced'` để kích hoạt 3D Living World (người đi lại, đàn chim bay, hạt bụi/lá bay tất định) + `weather` & đạo cụ động. |
| Ba lớp thật (Luật 3) | Không gian 3D phân tầng hậu cảnh / trung cảnh / vật khung tiền cảnh parallax + `layer: 'foreground'` trong `props[]`. |
| Nhịp cắt đa góc (Luật 4) | Kết hợp `shotSize` (`establishing/wide/medium/close-up`), `cameraAngle` (`eye-level/low-angle/high-angle/top-down`), `camera` (`static/zoom-in/zoom-out/pan-left/pan-right/drift/push-in/pull-out/follow`) & `autoDirect`. |
| Tỷ lệ & liên tục (Mục 7) | `worldScale.ts`, `cameraModel.ts`, `sceneValidator.ts` + `auditProductionStandards()` kiểm tự động trước khi xuất. |
| Bản đồ phát âm TTS (Mục 9) | `settings.ttsPronunciationMap` (mặc định `Boong → Bong`) chỉ áp dụng trong `normalizeVietnameseForTts()` gửi TTS, không sửa phụ đề/SRT. |
| Contact Sheet tiền sản xuất (Mục 5 & E.6) | Hộp thoại **Kiểm tra Contact Sheet** ngay trong tab *Xuất video*: render lưới khung hình cỡ điện thoại cho toàn bộ cảnh, đánh dấu Pass/Fix từng shot, tải PNG Contact Sheet & `review-log.md`. |

## Phụ lục D: Adapter Remotion + Three.js (3D toon)

Giữ làm tham chiếu chuẩn cho pipeline Remotion 4 + `@remotion/three` + R3F (`Actor3D` V3/V4.1, `ToonMesh`, `WordPopCaptions`, `CrowdAndProps3D`, `--gl=angle`).

## Phụ lục E: Mẫu bảng shot, nhật ký review, contact sheet

- `episode.md`, `shot-plan.md`, `review-log.md` được sinh tự động đúng định dạng bảng chuẩn bởi `src/shared/productionStandard.ts` và tải trực tiếp trong giao diện *Tạo video* & *Xuất video*.
- **Danh sách kiểm tra Contact Sheet (E.6):**
  - [ ] Nhận ra địa điểm, hành động chính, vật thể quan trọng, phản ứng nhân vật **không cần lời dẫn**.
  - [ ] Tiền cảnh / trung cảnh / hậu cảnh tách bạch.
  - [ ] Các nhịp liên tiếp đổi bố cục thật sự (không chỉ dịch nhẹ).
  - [ ] Tỷ lệ nhân vật–nhà–cây–cửa hợp lý; chân trời nhất quán.
  - [ ] Bảng màu và ánh sáng riêng cho câu chuyện này.
