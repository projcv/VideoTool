# Danh mục Thế giới Liên kết (`WORLD_CATALOG`)

Tổng số thế giới đã đăng ký trong `WorldRegistry`: **1**

## `coastal_valley_01` — Thung lũng Duyên hải (Làng – Biển – Rừng – Núi – Thành phố)

- **Chế độ**: `continuous` | **Seed**: `2026` | **Giờ bắt đầu**: `9:00`
- **Ngân sách**: tối đa 90000 tam giác, 180 draw calls, 600 instances

### Các vùng (`Regions`)
| Region ID | Tên | Biome | Tọa độ tâm (m) | Kích thước (m) | Landmarks |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `village` | Làng quê ven biển | `village` | (0, 0) | 50×44 | `village_gate` (Cổng làng), `house_01` (Nhà gia đình số 1), `village_square` (Sân đình làng) |
| `beach` | Bãi biển cát vàng | `beach` | (0, 48) | 58×36 | `beach_pier` (Cầu gỗ ra biển), `lighthouse_point` (Mũi hải đăng) |
| `forest` | Rừng thông sườn đồi | `forest` | (-56, -12) | 52×48 | `forest_camp` (Bãi cắm trại rừng thông) |
| `mountain` | Đèo núi sương mù | `mountain` | (-52, -66) | 56×48 | `mountain_pass` (Đỉnh đèo ngắm biển) |
| `city` | Thành phố nhỏ ven vịnh | `city` | (62, -10) | 58×50 | `city_square` (Quảng trường trung tâm), `city_cafe` (Quán cà phê góc phố) |

### Tuyến kết nối (`Edges`) & Cổng trong–ngoài (`Portals`)
- **Edge**: `village` ↔ `beach` (`walk`, transition: `camera_fly`)
- **Edge**: `village` ↔ `forest` (`trail`, transition: `fade`)
- **Edge**: `forest` ↔ `mountain` (`trail`, transition: `camera_fly`)
- **Edge**: `village` ↔ `city` (`road`, transition: `wipe`)
- **Portal `house_01_door`**: `village:house_01_front_door` ↔ `living-room:door_entry` (`door`, `door_open`)
- **Portal `city_cafe_door`**: `city:cafe_entrance` ↔ `cafe:door_entry` (`door`, `door_open`)

