# Hướng dẫn Hệ thống Tương tác Tất định (`InteractionSystem` — v4.0)

## 1. Nguyên tắc hoạt động
- Mọi tương tác giữa **nhân vật ↔ cảnh**, **nhân vật ↔ vật thể**, và **nhân vật ↔ nhân vật** được khai báo bằng dữ liệu trong trường tùy chọn `actions` của Script JSON (v3.2+).
- Đánh giá hoàn toàn **tất định (deterministic)** theo mốc thời gian khung hình (`evaluateInteractionsAtTime(context, timeSec)`): hai lần render cho kết quả giống hệt nhau.
- Nếu hành động gặp vật cản hoặc điểm neo (anchor) đã có người chiếm, hệ thống tự động chọn đường vòng A* trên `WalkableMap` hoặc chuyển sang anchor trống gần nhất và ghi cảnh báo (không crash, không xuyên tường/nội thất).
- Nếu shot không khai báo `actions`, `inferActionsFromDialogue()` sẽ tự suy luận hướng nhìn (`look_at`) và nói chuyện (`talk_to`) giữa người nói và người nghe.

## 2. Danh sách Hành động Chuẩn (`ScriptAction.do`)

| Nhóm | Hành động (`do`) | Tham số chính | Mô tả |
| :--- | :--- | :--- | :--- |
| **Cảnh & di chuyển** | `walk_to`, `run_to` | `target: "anchor:<id>"` hoặc `actorId` | Di chuyển vòng vật cản bằng A* trên `WalkableMap`, quay mặt theo hướng đi |
| **Tư thế & điểm neo** | `stand_at`, `sit_on`, `stand_up`, `lie_on`, `lean_on` | `target: "anchor:<id>"` | Neo nhân vật vào điểm ngồi/đứng/nằm có `surfaceHeightM` chuẩn mét |
| **Trạng thái cảnh** | `enter`, `exit`, `open`, `close`, `turn_on`, `turn_off` | `target: "prop:<id>"` hoặc `"portal:<id>"` | Chuyển state machine cho cửa (`closed→opening→open`), đèn (`off/on`), hoặc đi qua portal |
| **Vật thể** | `pick_up`, `hold`, `put_down` | `target: "prop:<id>"`, `item` | Gắn vật vào socket tay nhân vật (`hand_right`) và trả về mặt bàn (`anchor:<id>`) |
| **Trao đổi & ném** | `give`, `receive`, `throw`, `use`, `point_at`, `show` | `target`, `item`, `from`, `sync` | Đưa–nhận đồng bộ qua `sync`, ném quỹ đạo parabol tất định, dùng/chỉ vào vật thể |
| **Giữa nhân vật** | `face_each_other`, `look_at`, `talk_to`, `wave`, `handshake`, `hug`, `high_five`, `follow`, `walk_together`, `push`, `pull`, `react_to` | `target: "<actorId>"`, `sync`, `reaction` | Tương tác xã hội, điều khiển góc cổ/mắt (`GazeController` giới hạn ±58° yaw, ±32° pitch), tự gợi ý góc máy `two_shot` |
| **Thế giới liên kết** | `travel_to` | `target: "landmark:<id>"`, `mode` | Điều hướng 2 tầng liên vùng (đồ thị region + A* cục bộ) |

## 3. Các loại Anchor Chuẩn (`SceneAnchor.kind`)
- `stand`: điểm đứng nói chuyện / chờ (`spawn_center`, `spawn_left`, `spawn_right`, `rug_center`)
- `sit`: điểm ngồi có chiều cao mặt ghế `surfaceHeightM` (`sofa_left`, `sofa_right`, `table_left`, `bench_seat`)
- `lie`: điểm nằm (`lie_down`)
- `use`: điểm thao tác (`desk_seat`, `cook_spot`, `cashier_spot`)
- `place_on`: bề mặt đặt đồ vật (`coffee_table_top`, `counter_top`, `desk_top`)
- `enter` / `exit`: cửa vào/ra liên kết `Portal` (`door_entry`, `door_exit`)
- `look_at`: điểm ngắm / trưng bày (`view_center`, `inspect`)

## 4. Ví dụ Script JSON có đồng bộ `sync`
```json
{
  "actions": [
    { "t": 0.0, "actor": "kid", "do": "walk_to", "target": "anchor:rug_center" },
    { "t": 0.0, "actor": "mom", "do": "look_at", "target": "kid" },
    { "t": 2.0, "actor": "kid", "do": "pick_up", "target": "prop:book_01" },
    { "t": 3.5, "actor": "kid", "do": "give", "target": "mom", "item": "prop:book_01", "sync": "g1" },
    { "t": 3.5, "actor": "mom", "do": "receive", "from": "kid", "sync": "g1" },
    { "t": 5.0, "actor": "mom", "do": "sit_on", "target": "anchor:sofa_left" }
  ]
}
```
