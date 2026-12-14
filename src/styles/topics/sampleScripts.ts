import { ScriptSchema, type Script } from '../../shared/schemas';

export interface SampleScriptPreset {
  id: string;
  title: string;
  subtitle: string;
  comboId: string;
  topicPack: string;
  storyFormula: string;
  script: Script;
}

/**
 * 3 kịch bản mẫu tiếng Việt chuẩn v3.2 có tổng thời lượng ≥ 60 giây,
 * minh họa 3 Combo phong cách, 3 chủ đề, 3 công thức kể chuyện, đa Look theo cảnh và claims[].
 */
export const SAMPLE_SCRIPTS_V32: readonly SampleScriptPreset[] = [
  {
    id: 'sample-paper-life',
    title: 'Mẹo 3 phút dọn tủ lạnh tiết kiệm điện',
    subtitle: 'Giấy cắt lớp (paper-cut) + Bảng sơ đồ · Mẹo vặt cuộc sống · Trước → Sau → Cầu nối',
    comboId: 'combo-paper-craft',
    topicPack: 'life-hacks',
    storyFormula: 'before-after-bridge',
    script: ScriptSchema.parse({
      version: '3.2',
      meta: {
        topic: 'Mẹo sắp xếp tủ lạnh giúp giảm tiền điện hằng tháng',
        language: 'vi',
        targetDurationMs: 65000,
        seed: 202601,
      },
      style: {
        primaryLook: 'paper-cut',
        allowedLooks: ['paper-cut', 'diagram-math'],
        maxLooks: 3,
        topicPack: 'life-hacks',
        storyFormula: 'before-after-bridge',
        camera: 'camera-dynamic-basic',
        caption: 'caption-paper-tag',
        music: { pack: 'music-upbeat-story', volume: 0.16, seed: 202601 },
        sfx: true,
        paletteHarmony: 'inherit-primary',
      },
      claims: [
        {
          text: 'Nhồi nhét kín 100% khoang tủ lạnh có thể làm máy nén chạy lâu hơn 15% đến 20%.',
          source: 'Khuyến nghị tiết kiệm điện gia dụng EVN',
          verified: false,
        },
        {
          text: 'Duy trì ngăn mát ở mức 4 độ C giúp bảo quản thực phẩm an toàn mà không tốn điện thừa.',
          source: 'Hướng dẫn sử dụng tủ lạnh gia đình',
          verified: true,
        },
      ],
      shots: [
        {
          id: 'SH001',
          title: 'Mở đầu hóa đơn điện tăng vọt',
          sceneType: 'story',
          look: 'paper-cut',
          backgroundId: 'living-room',
          characters: [
            { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'shrug', initialEmotion: 'worried' },
            { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'talk', initialEmotion: 'thinking' },
          ],
          props: [{ propId: 'money-stack', x: 540, y: 1120, scale: 1.05, motion: 'shake' }],
          lines: [
            {
              speaker: 'minh-nv',
              text: 'Ủa Lan ơi, tháng này nhà mình ít bật điều hòa mà sao tiền điện vẫn tăng thêm gần ba trăm nghìn vậy?',
              emotion: 'worried',
              pose: 'shrug',
            },
            {
              speaker: 'lan-nv',
              text: 'Anh mở cái tủ lạnh ra xem thử đi, hôm qua em thấy anh nhét đồ ăn kín mít không còn kẽ hở luôn đó!',
              emotion: 'thinking',
              pose: 'point',
            },
          ],
          camera: 'push-in',
          transition: 'cut',
        },
        {
          id: 'SH002',
          title: 'Nguyên lý luồng khí lạnh bị nghẽn',
          sceneType: 'data',
          look: 'diagram-math',
          backgroundId: 'studio-board',
          characters: [],
          props: [],
          explainer: {
            type: 'bar-chart',
            title: 'Mức độ đầy khoang & tiêu thụ điện tương đối',
            unit: '%',
            items: [
              { label: 'Chứa 70% (tối ưu)', value: 100, color: '#83C167' },
              { label: 'Nhét kín 100%', value: 120, color: '#FC6255' },
              { label: 'Cửa hở ron yếu', value: 132, color: '#FACC15' },
            ],
          },
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Tủ lạnh làm mát nhờ luồng khí lạnh tuần hoàn đều quanh từng ngăn. Khi nhét kín mít, cảm biến nhiệt báo sai khiến máy nén phải chạy liên tục.',
              emotion: 'neutral',
            },
            {
              speaker: 'lan-nv',
              text: 'Chỉ cần chừa khoảng ba mươi phần trăm không gian trống cho gió lưu thông, máy nén sẽ nghỉ sớm hơn rõ rệt.',
              emotion: 'happy',
            },
          ],
          camera: 'static',
          transition: 'color-flash',
        },
        {
          id: 'SH003',
          title: 'Cảnh sống thực tế sau khi sắp lại',
          sceneType: 'story',
          look: 'paper-cut',
          backgroundId: 'living-room',
          characters: [
            { characterId: 'minh-nv', slot: 'center', facing: 'right', initialPose: 'talk', initialEmotion: 'surprised' },
          ],
          props: [{ propId: 'coin-stack', x: 820, y: 1180, scale: 1.0, motion: 'bounce' }],
          lines: [
            {
              speaker: 'minh-nv',
              text: 'Ra là vậy! Thảo nào mấy hộp cơm để sát cửa gió bị đóng đá, còn đồ ở cánh cửa thì lại nhanh hỏng.',
              emotion: 'surprised',
              pose: 'point',
            },
            {
              speaker: 'minh-nv',
              text: 'Thế còn cái núm vặn nhiệt độ bên trong tủ lạnh thì nên để ở số mấy cho chuẩn nhất hả em?',
              emotion: 'thinking',
              pose: 'think',
            },
          ],
          camera: 'drift',
          transition: 'paper-wipe',
        },
        {
          id: 'SH004',
          title: 'Quy trình 3 bước tối ưu 3 phút',
          sceneType: 'explainer',
          look: 'diagram-math',
          backgroundId: 'studio-board',
          characters: [],
          props: [],
          explainer: {
            type: 'flow-steps',
            title: '3 bước chỉnh tủ lạnh trong 3 phút',
            unit: '',
            items: [
              { label: 'Chừa trống 30% khe gió', value: 1, color: '#58C4DD' },
              { label: 'Ngăn mát 4°C / Đông -18°C', value: 2, color: '#83C167' },
              { label: 'Để nguội đồ ăn trước khi cất', value: 3, color: '#FACC15' },
            ],
          },
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Bước một, luôn chừa khoảng trống trước khe gió phía sau. Bước hai, giữ ngăn mát khoảng bốn độ C và ngăn đông âm mười tám độ.',
              emotion: 'neutral',
            },
            {
              speaker: 'lan-nv',
              text: 'Bước ba, tuyệt đối chờ thức ăn nguội hẳn rồi mới đậy kín cất vào tủ để tránh hơi nước làm đóng tuyết dàn lạnh.',
              emotion: 'happy',
            },
          ],
          camera: 'static',
          transition: 'color-flash',
        },
        {
          id: 'SH005',
          title: 'Thử kiểm tra ron cao su bằng tờ giấy',
          sceneType: 'story',
          look: 'paper-cut',
          backgroundId: 'living-room',
          characters: [
            { characterId: 'lan-nv', slot: 'left', facing: 'right', initialPose: 'point', initialEmotion: 'happy' },
            { characterId: 'minh-nv', slot: 'right', facing: 'left', initialPose: 'talk', initialEmotion: 'happy' },
          ],
          props: [{ propId: 'check-badge', x: 540, y: 1120, scale: 1.0, motion: 'float' }],
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Mẹo cuối cực dễ kiểm tra: anh kẹp một tờ tiền giấy vào mép cửa tủ lạnh rồi kéo nhẹ ra.',
              emotion: 'happy',
              pose: 'point',
            },
            {
              speaker: 'minh-nv',
              text: 'Nếu tờ giấy trượt ra quá dễ nghĩa là ron cao su đã hở và cần vệ sinh hoặc thay mới ngay, đúng không nào?',
              emotion: 'happy',
              pose: 'talk',
            },
          ],
          camera: 'zoom-in',
          transition: 'paper-wipe',
        },
        {
          id: 'SH006',
          title: 'Lời kết gọn nhẹ',
          sceneType: 'story',
          look: 'paper-cut',
          backgroundId: 'living-room',
          characters: [
            { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'talk', initialEmotion: 'happy' },
            { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'talk', initialEmotion: 'happy' },
          ],
          props: [{ propId: 'coin-stack', x: 540, y: 1200, scale: 1.1, motion: 'bounce' }],
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Chính xác luôn! Tối nay bạn thử dành đúng ba phút kiểm tra lại chiếc tủ lạnh nhà mình xem sao nhé.',
              emotion: 'happy',
              pose: 'talk',
            },
            {
              speaker: 'minh-nv',
              text: 'Sắp gọn lại vừa dễ tìm đồ ăn, vừa giúp máy chạy êm và đỡ tốn điện hẳn đi đó các bạn ạ.',
              emotion: 'happy',
              pose: 'talk',
            },
            {
              speaker: 'minh-nv',
              text: 'Lưu lại mẹo nhỏ này và chia sẻ cho người thân để cùng giảm nhẹ hóa đơn tiền điện mỗi tháng!',
              emotion: 'happy',
              pose: 'point',
            },
          ],
          camera: 'zoom-out',
          transition: 'fade',
        },
      ],
    }),
  },
  {
    id: 'sample-knowledge-myth',
    title: 'Hiểu lầm phổ biến về giấc ngủ bù cuối tuần',
    subtitle: 'Bảng sơ đồ & Toán học + Hoạt hình cổ điển · Kiến thức ngắn · Lầm tưởng vs Sự thật',
    comboId: 'combo-knowledge-explainer',
    topicPack: 'bite-knowledge',
    storyFormula: 'myth-vs-fact',
    script: ScriptSchema.parse({
      version: '3.2',
      meta: {
        topic: 'Ngủ bù cuối tuần có thực sự xóa được nợ giấc ngủ?',
        language: 'vi',
        targetDurationMs: 64000,
        seed: 202602,
      },
      style: {
        primaryLook: 'diagram-math',
        allowedLooks: ['diagram-math', 'classic'],
        maxLooks: 3,
        topicPack: 'bite-knowledge',
        storyFormula: 'myth-vs-fact',
        camera: 'camera-documentary-drift',
        caption: 'caption-math-plate',
        music: { pack: 'music-warm-ambient', volume: 0.16, seed: 202602 },
        sfx: true,
        paletteHarmony: 'inherit-primary',
      },
      claims: [
        {
          text: 'Người trưởng thành thường cần trung bình 7 đến 9 giờ ngủ mỗi đêm để duy trì nhịp sinh học ổn định.',
          source: 'Khuyến nghị sức khỏe giấc ngủ phổ thông (không thay thế tư vấn y khoa)',
          verified: true,
        },
        {
          text: 'Thức khuya 5 ngày liên tiếp rồi ngủ bù 12 tiếng cuối tuần vẫn có thể gây lệch nhịp sinh học đầu tuần.',
          source: 'Tổng hợp kiến thức khoa học giấc ngủ phổ thông',
          verified: false,
        },
      ],
      shots: [
        {
          id: 'SH001',
          title: 'Lầm tưởng ngủ bù cuối tuần',
          sceneType: 'story',
          look: 'classic',
          backgroundId: 'office-desk',
          characters: [
            { characterId: 'minh-nv', slot: 'center', facing: 'right', initialPose: 'think', initialEmotion: 'worried' },
          ],
          props: [{ propId: 'coffee-cup', x: 800, y: 1220, scale: 1.0, motion: 'float' }],
          lines: [
            {
              speaker: 'minh-nv',
              text: 'Trong tuần mình toàn ngủ có năm tiếng một đêm, nhưng yên tâm, chủ nhật mình ngủ bù tận mười hai tiếng là hòa vốn ngay!',
              emotion: 'happy',
              pose: 'talk',
            },
            {
              speaker: 'minh-nv',
              text: 'Khoan đã, tại sao sáng thứ hai thức dậy người vẫn cứ lờ đờ và khó tập trung hơn bình thường nhỉ?',
              emotion: 'worried',
              pose: 'think',
            },
          ],
          camera: 'drift',
          transition: 'cut',
        },
        {
          id: 'SH002',
          title: 'Biểu đồ nhịp sinh học bị lệch pha',
          sceneType: 'data',
          look: 'diagram-math',
          backgroundId: 'studio-board',
          characters: [],
          props: [],
          explainer: {
            type: 'bar-chart',
            title: 'Số giờ ngủ trung bình theo ngày trong tuần',
            unit: ' giờ',
            items: [
              { label: 'Thứ 2 → Thứ 6', value: 5.5, color: '#FC6255' },
              { label: 'Mức khuyến nghị', value: 7.5, color: '#58C4DD' },
              { label: 'Ngủ bù Chủ nhật', value: 11.5, color: '#FACC15' },
            ],
          },
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Não bộ không hoạt động giống tài khoản ngân hàng để ta vay ngủ năm ngày rồi trả dồn một cục vào chủ nhật.',
              emotion: 'neutral',
            },
            {
              speaker: 'lan-nv',
              text: 'Ngủ dậy muộn hơn ba bốn tiếng vào cuối tuần khiến đồng hồ sinh học bị dịch chuyển giống như vừa bay qua nhiều múi giờ.',
              emotion: 'thinking',
            },
          ],
          camera: 'static',
          transition: 'color-flash',
        },
        {
          id: 'SH003',
          title: 'So sánh Lầm tưởng vs Sự thật',
          sceneType: 'data',
          look: 'diagram-math',
          backgroundId: 'studio-board',
          characters: [],
          props: [],
          explainer: {
            type: 'compare',
            title: 'So sánh mức tỉnh táo sáng thứ Hai',
            unit: '%',
            items: [
              { label: 'Ngủ bù dồn 12 giờ', value: 58, color: '#FC6255' },
              { label: 'Ngủ đều + Chợp mắt 20p', value: 92, color: '#83C167' },
            ],
          },
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Khi bạn ngủ quá trễ vào trưa chủ nhật, tối hôm đó cơ thể lại khó buồn ngủ sớm, tạo ra vòng lặp mệt mỏi sang tận thứ ba.',
              emotion: 'neutral',
            },
            {
              speaker: 'lan-nv',
              text: 'Đó là lý do các nhà khoa học gọi hiện tượng này là lệch múi giờ xã hội.',
              emotion: 'thinking',
            },
          ],
          camera: 'static',
          transition: 'fade',
        },
        {
          id: 'SH004',
          title: 'Cách hồi phục đúng khoa học',
          sceneType: 'explainer',
          look: 'diagram-math',
          backgroundId: 'studio-board',
          characters: [],
          props: [],
          explainer: {
            type: 'flow-steps',
            title: '3 nguyên tắc giữ nhịp ngủ dễ làm',
            unit: '',
            items: [
              { label: 'Dậy trễ tối đa 60 phút', value: 1, color: '#58C4DD' },
              { label: 'Chợp mắt trưa 20 phút', value: 2, color: '#83C167' },
              { label: 'Đón nắng nhẹ buổi sáng', value: 3, color: '#FACC15' },
            ],
          },
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Thay vì ngủ nướng tới trưa, bạn chỉ nên dậy muộn hơn ngày thường tối đa một tiếng và chợp mắt thêm hai mươi phút buổi trưa.',
              emotion: 'happy',
            },
            {
              speaker: 'lan-nv',
              text: 'Cách này giúp giảm cơn buồn ngủ mà vẫn giữ đồng hồ sinh học ổn định cho sáng thứ hai.',
              emotion: 'happy',
            },
          ],
          camera: 'static',
          transition: 'slide',
        },
        {
          id: 'SH005',
          title: 'Lưu ý đời sống & Kết thúc',
          sceneType: 'story',
          look: 'classic',
          backgroundId: 'living-room',
          characters: [
            { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'talk', initialEmotion: 'happy' },
            { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'point', initialEmotion: 'happy' },
          ],
          props: [],
          lines: [
            {
              speaker: 'minh-nv',
              text: 'Hiểu rồi! Tuần này mình sẽ đi ngủ sớm hơn ba mươi phút mỗi tối thay vì dồn hết sang chủ nhật.',
              emotion: 'happy',
              pose: 'talk',
            },
            {
              speaker: 'lan-nv',
              text: 'Giữ nhịp ngủ ổn định suốt bảy ngày trong tuần còn giúp trí nhớ và tâm trạng buổi sáng tích cực hơn rất nhiều nữa.',
              emotion: 'happy',
              pose: 'talk',
            },
            {
              speaker: 'lan-nv',
              text: 'Lưu ý đây là chia sẻ kiến thức đời sống, nếu mất ngủ kéo dài bạn vẫn nên trao đổi với bác sĩ chuyên khoa nhé!',
              emotion: 'happy',
              pose: 'point',
            },
          ],
          camera: 'zoom-out',
          transition: 'color-flash',
        },
      ],
    }),
  },
  {
    id: 'sample-tech-riso',
    title: '3 thói quen giúp pin điện thoại bền thêm 2 năm',
    subtitle: 'Hoạt hình cổ điển + In Risograph + Bảng sơ đồ · Công nghệ đời thường · 3 Điểm chính',
    comboId: 'combo-classic-riso',
    topicPack: 'everyday-tech',
    storyFormula: 'listicle-3-points',
    script: ScriptSchema.parse({
      version: '3.2',
      meta: {
        topic: '3 thói quen sạc pin giúp kéo dài tuổi thọ pin điện thoại',
        language: 'vi',
        targetDurationMs: 63000,
        seed: 202603,
      },
      style: {
        primaryLook: 'classic',
        allowedLooks: ['classic', 'riso', 'diagram-math'],
        maxLooks: 3,
        topicPack: 'everyday-tech',
        storyFormula: 'listicle-3-points',
        camera: 'camera-punchy-shorts',
        caption: 'caption-karaoke',
        music: { pack: 'music-minimal-pulse', volume: 0.16, seed: 202603 },
        sfx: true,
        paletteHarmony: 'per-look',
      },
      claims: [
        {
          text: 'Nhiệt độ cao trên 35 độ C trong lúc sạc nhanh làm pin lithium-ion chai nhanh hơn bình thường.',
          source: 'Tài liệu kỹ thuật pin Lithium-ion phổ thông',
          verified: true,
        },
      ],
      shots: [
        {
          id: 'SH001',
          title: 'Tiêu đề ấn tượng Risograph',
          sceneType: 'title',
          look: 'riso',
          backgroundId: 'street-cafe',
          characters: [
            { characterId: 'minh-nv', slot: 'center', facing: 'right', initialPose: 'point', initialEmotion: 'surprised' },
          ],
          props: [{ propId: 'phone', x: 800, y: 1180, scale: 1.15, motion: 'shake' }],
          lines: [
            {
              speaker: 'minh-nv',
              text: 'Điện thoại mới mua chưa đầy một năm mà pin đã tụt vèo vèo? Coi chừng bạn đang mắc đúng ba thói quen sạc pin cực hại này!',
              emotion: 'surprised',
              pose: 'point',
            },
            {
              speaker: 'minh-nv',
              text: 'Cùng mình điểm nhanh từng lỗi phổ biến và cách chỉnh lại cực dễ chỉ trong một phút nhé.',
              emotion: 'happy',
              pose: 'talk',
            },
          ],
          camera: 'push-in',
          transition: 'cut',
        },
        {
          id: 'SH002',
          title: 'Điểm 1: Không vừa sạc vừa chơi game nặng',
          sceneType: 'story',
          look: 'classic',
          backgroundId: 'living-room',
          characters: [
            { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'talk', initialEmotion: 'worried' },
            { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'point', initialEmotion: 'thinking' },
          ],
          props: [{ propId: 'phone', x: 540, y: 1160, scale: 1.0, motion: 'pulse' }],
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Thứ nhất là vừa cắm sạc nhanh vừa chơi game hay xem video độ sáng tối đa. Kẻ thù số một của pin không phải là số lần sạc, mà chính là nhiệt độ cao.',
              emotion: 'thinking',
              pose: 'point',
            },
            {
              speaker: 'minh-nv',
              text: 'Nếu máy nóng ran lên trên ba lăm độ, bạn nên tháo tạm ốp lưng dày ra trong lúc sạc để máy thoát nhiệt nhanh hơn.',
              emotion: 'neutral',
              pose: 'talk',
            },
          ],
          camera: 'whip-pan',
          transition: 'whip-pan',
        },
        {
          id: 'SH003',
          title: 'Điểm 2: Quy tắc vùng pin 20% đến 80%',
          sceneType: 'data',
          look: 'diagram-math',
          backgroundId: 'studio-board',
          characters: [],
          props: [],
          explainer: {
            type: 'bar-chart',
            title: 'Vùng phần trăm pin tối ưu cho tuổi thọ',
            unit: '%',
            items: [
              { label: 'Cạn kiệt dưới 10%', value: 10, color: '#FC6255' },
              { label: 'Vùng an toàn 20-80%', value: 80, color: '#83C167' },
              { label: 'Ép đầy 100% suốt đêm', value: 100, color: '#FACC15' },
            ],
          },
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Thứ hai, hãy giữ mức pin thường xuyên trong khoảng từ hai mươi đến tám mươi phần trăm thay vì chờ sập nguồn mới cắm sạc.',
              emotion: 'neutral',
            },
            {
              speaker: 'lan-nv',
              text: 'Hầu hết điện thoại đời mới đều có sẵn tính năng tối ưu hóa sạc pin trong phần Cài đặt, bạn chỉ cần bật lên là máy tự lo.',
              emotion: 'happy',
            },
          ],
          camera: 'static',
          transition: 'color-flash',
        },
        {
          id: 'SH004',
          title: 'Điểm 3: Dùng củ cáp đạt chuẩn an toàn',
          sceneType: 'story',
          look: 'classic',
          backgroundId: 'office-desk',
          characters: [
            { characterId: 'minh-nv', slot: 'center', facing: 'right', initialPose: 'talk', initialEmotion: 'happy' },
          ],
          props: [{ propId: 'laptop', x: 800, y: 1200, scale: 0.95, motion: 'float' }],
          lines: [
            {
              speaker: 'minh-nv',
              text: 'Thứ ba, đừng tiếc vài chục nghìn mua củ sạc trôi nổi không rõ nguồn gốc. Dòng điện chập chờn vừa hại mạch nguồn vừa làm pin chai cực nhanh.',
              emotion: 'thinking',
              pose: 'point',
            },
            {
              speaker: 'minh-nv',
              text: 'Chỉ cần chọn củ sạc có chứng nhận an toàn phổ biến là dùng yên tâm suốt mấy năm trời.',
              emotion: 'happy',
              pose: 'talk',
            },
          ],
          camera: 'drift',
          transition: 'slide',
        },
        {
          id: 'SH005',
          title: 'Chốt hạ Risograph',
          sceneType: 'title',
          look: 'riso',
          backgroundId: 'street-cafe',
          characters: [
            { characterId: 'minh-nv', slot: 'left', facing: 'right', initialPose: 'point', initialEmotion: 'happy' },
            { characterId: 'lan-nv', slot: 'right', facing: 'left', initialPose: 'talk', initialEmotion: 'happy' },
          ],
          props: [{ propId: 'check-badge', x: 540, y: 1140, scale: 1.0, motion: 'bounce' }],
          lines: [
            {
              speaker: 'lan-nv',
              text: 'Nhớ nhanh ba điều: tránh nóng máy, sạc trong vùng hai mươi đến tám mươi phần trăm và dùng sạc chuẩn an toàn.',
              emotion: 'happy',
              pose: 'talk',
            },
            {
              speaker: 'minh-nv',
              text: 'Chỉ cần duy trì đều đặn vài tuần, bạn sẽ thấy thời lượng dùng máy mỗi ngày ổn định hơn hẳn.',
              emotion: 'happy',
              pose: 'talk',
            },
            {
              speaker: 'minh-nv',
              text: 'Áp dụng ngay từ hôm nay để chiếc điện thoại đồng hành bền bỉ cùng bạn thêm hai năm nữa nhé!',
              emotion: 'happy',
              pose: 'point',
            },
          ],
          camera: 'zoom-out',
          transition: 'color-flash',
        },
      ],
    }),
  },
];
