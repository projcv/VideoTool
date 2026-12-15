# Danh mục Bối cảnh 3D (`SCENE_CATALOG`)

Tổng số cảnh 3D/2.5D đã đăng ký trong `SceneRegistry`: **40 cảnh** phủ trọn **10/10 thể loại** (mỗi thể loại ≥ 3 cảnh).

## Phủ sóng theo Thể loại

| Thể loại (`SceneGenre`) | Số lượng cảnh |
| :--- | :---: |
| `residential` | 7 |
| `school` | 4 |
| `office_business` | 5 |
| `urban_street` | 6 |
| `nature_rural` | 9 |
| `food_leisure` | 7 |
| `medical_public` | 4 |
| `historical` | 7 |
| `science_education` | 7 |
| `scifi_fantasy` | 4 |

## Bảng Chi tiết Bối cảnh 3D

| ID | Tên tiếng Việt | Thể loại | Chế độ | Kích thước (m) | Anchors | Lighting | Tags |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `living-room` | Phòng khách chung cư | `residential` | `full3d` | 7.4×6.4×3.1 | 9 | `indoor_warm` | nhà, gia đình, trò chuyện, indoor |
| `office` | Văn phòng làm việc | `office_business` | `full3d` | 8×6.5×3.2 | 6 | `day` | công sở, lương, tài chính, indoor |
| `street` | Phố phường Sài Gòn | `urban_street` | `full3d` | 14×12×8 | 5 | `day` | ngoài trời, giao thông, đời sống, outdoor |
| `bank` | Quầy giao dịch ngân hàng | `medical_public`, `office_business` | `full3d` | 8.5×7×3.5 | 5 | `day` | tiền, vay vốn, lãi suất, indoor |
| `apartment` | Khu chung cư cao tầng | `urban_street`, `residential` | `full3d` | 14×12×12 | 5 | `day` | bất động sản, mua nhà, đô thị, outdoor |
| `cafe` | Quán cà phê góc phố | `food_leisure` | `full3d` | 7.6×6.8×3.2 | 7 | `indoor_warm` | tâm sự, bạn bè, thư giãn, indoor |
| `bedroom` | Phòng trọ buổi tối | `residential` | `full3d` | 6.4×5.8×2.9 | 5 | `night` | suy tư, tính toán, tiết kiệm, indoor |
| `market` | Chợ dân sinh | `urban_street`, `food_leisure` | `full3d` | 12×10×5.5 | 5 | `day` | chi tiêu, giá cả, sinh hoạt, outdoor |
| `studio-board` | Bảng giải thích nguyên lý | `science_education` | `2.5d_layered` | 8×6×3.4 | 5 | `studio` | nguyên lý, sơ đồ, khoa học, tài chính |
| `nha-cap-4` | Nhà cấp 4 mái ngói đỏ | `residential`, `nature_rural` | `full3d` | 12×10×6.5 | 5 | `day` | quê nhà, gia đình, nông thôn, việt nam |
| `cho-que` | Chợ quê buổi sáng | `nature_rural`, `historical` | `full3d` | 12×10×6 | 5 | `day` | chợ, nông thôn, mua bán, việt nam |
| `tra-da-via-he` | Quán trà đá vỉa hè | `food_leisure`, `urban_street` | `full3d` | 10×8×5 | 5 | `day` | vỉa hè, trà đá, tâm sự, đô thị |
| `cong-truong` | Cổng trường học Việt Nam | `school` | `full3d` | 13×10×7 | 5 | `day` | học sinh, giáo dục, tuổi trẻ, trường học |
| `canh-dong-lua` | Cánh đồng lúa chín | `nature_rural` | `full3d` | 20×18×10 | 5 | `day` | thiên nhiên, lúa, quê hương, yên bình |
| `pho-co` | Phố cổ mái ngói rêu | `historical`, `urban_street` | `full3d` | 12×10×7.5 | 5 | `dusk` | hà nội, hội an, phố cổ, hoài niệm |
| `phong-tro` | Phòng trọ sinh viên / công nhân | `residential` | `full3d` | 5.6×5.2×2.8 | 5 | `indoor_warm` | phòng trọ, tiết kiệm, sinh viên, đi làm |
| `palace-hall` | Đại sảnh cung điện thảm đỏ | `historical` | `full3d` | 11×12×5.2 | 5 | `candlelight` | lịch sử, cung điện, hoàng gia, kể chuyện |
| `inventor-workshop` | Phòng thí nghiệm nhà phát minh | `historical`, `science_education` | `full3d` | 8×6.8×3.4 | 5 | `candlelight` | khoa học, phát minh, điện, lịch sử |
| `lake-shore` | Bờ hồ yên bình | `nature_rural` | `full3d` | 18×16×10 | 5 | `day` | thiên nhiên, hồ nước, lia đá, câu cá |
| `beach-coast` | Bãi biển nhiệt đới | `nature_rural`, `food_leisure` | `full3d` | 20×18×10 | 5 | `day` | biển, du lịch, mùa hè, gió biển |
| `forest-camp` | Rừng thông & khu cắm trại | `nature_rural` | `full3d` | 18×16×11 | 5 | `dusk` | rừng, cắm trại, lửa trại, dã ngoại |
| `classroom` | Lớp học hiện đại | `school`, `science_education` | `full3d` | 8.6×7.4×3.3 | 5 | `day` | giáo dục, lớp học, bài giảng, kiến thức |
| `hospital-clinic` | Phòng khám & Y tế | `medical_public` | `full3d` | 7.6×6.4×3.1 | 5 | `day` | sức khỏe, y tế, bác sĩ, dinh dưỡng |
| `science-lab` | Phòng thí nghiệm công nghệ cao | `science_education`, `scifi_fantasy` | `full3d` | 8.4×7×3.4 | 5 | `studio` | khoa học, công nghệ, sinh học, nghiên cứu |
| `space-station` | Trạm vũ trụ ngoài không gian | `scifi_fantasy`, `science_education` | `full3d` | 9×8×3.6 | 5 | `neon` | vũ trụ, thiên văn, phi hành gia, trái đất |
| `ancient-library` | Thư viện cổ điển & tri thức | `historical`, `school` | `full3d` | 9.2×8×4.2 | 5 | `candlelight` | sách, tri thức, lịch sử, triết lý |
| `home-kitchen` | Nhà bếp gia đình | `residential` | `full3d` | 6.4×5.8×3 | 5 | `indoor_warm` | indoor, cooking, gia đình, bếp |
| `kids-room` | Phòng trẻ em sáng tạo | `residential` | `full3d` | 6×5.4×2.9 | 5 | `indoor_warm` | indoor, trẻ em, học bài, gia đình |
| `school-library` | Thư viện trường học | `school`, `science_education` | `full3d` | 8.2×7×3.3 | 5 | `day` | indoor, trường học, đọc sách, học sinh |
| `meeting-room` | Phòng họp công ty | `office_business` | `full3d` | 7.6×6.4×3.1 | 5 | `day` | indoor, công sở, họp, kinh doanh |
| `retail-shop` | Cửa hàng tiện lợi & bán lẻ | `office_business`, `food_leisure` | `full3d` | 7.4×6.4×3.1 | 5 | `day` | indoor, cửa hàng, mua sắm, kinh doanh |
| `bus-stop` | Trạm xe buýt đô thị | `urban_street` | `full3d` | 12×9×6 | 5 | `day` | outdoor, xe buýt, đô thị, giao thông |
| `city-park` | Công viên cây xanh | `food_leisure`, `nature_rural` | `full3d` | 14×12×8 | 5 | `day` | outdoor, công viên, thư giãn, tản bộ |
| `family-restaurant` | Nhà hàng ấm cúng | `food_leisure` | `full3d` | 8×6.8×3.2 | 5 | `indoor_warm` | indoor, nhà hàng, ẩm thực, gặp mặt |
| `river-bank` | Bến sông quê yên bình | `nature_rural` | `full3d` | 16×14×9 | 5 | `dusk` | outdoor, sông, thuyền, quê hương |
| `police-station` | Trụ sở công an & dịch vụ công | `medical_public` | `full3d` | 7.8×6.4×3.2 | 5 | `day` | indoor, dịch vụ công, công an, hành chính |
| `post-office` | Bưu điện & giao nhận | `medical_public`, `office_business` | `full3d` | 7.8×6.6×3.3 | 5 | `day` | indoor, bưu điện, gửi hàng, dịch vụ công |
| `science-museum` | Bảo tàng khoa học & lịch sử | `science_education`, `historical` | `full3d` | 9.2×8×4 | 5 | `studio` | indoor, bảo tàng, triển lãm, giáo dục |
| `enchanted-forest` | Khu rừng thần tiên phát sáng | `scifi_fantasy`, `nature_rural` | `full3d` | 16×14×10 | 5 | `neon` | outdoor, kỳ ảo, rừng, cổ tích |
| `fantasy-castle` | Sảnh lâu đài cổ tích | `scifi_fantasy`, `historical` | `full3d` | 10×9×4.8 | 5 | `candlelight` | indoor, lâu đài, cổ tích, kỳ ảo |
