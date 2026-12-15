import type { CustomBackground, CustomBackgroundStyle } from '../../shared/schemas';
import { SceneReferenceSchema, type LightingProfile, type SceneReference, type TimeOfDay } from './types';

export * from './types';

function makeOutdoorLighting(overrides?: {
  day?: Partial<LightingProfile>;
  sunset?: Partial<LightingProfile>;
  night?: Partial<LightingProfile>;
}): SceneReference['lighting'] {
  return {
    day: {
      sunAzimuthDeg: -32,
      sunElevationDeg: 58,
      skyTop: '#2563EB',
      skyMid: '#60A5FA',
      skyHorizon: '#DBEAFE',
      sunColor: '#FEF9C3',
      hazeColor: '#DBEAFE',
      hazeAlpha: 0.34,
      ambientTint: '#EFF6FF',
      ambientStrength: 0.08,
      shadowColor: '#0F172A',
      shadowAlpha: 0.28,
      windowLitRatio: 0.12,
      ...overrides?.day,
    },
    sunset: {
      sunAzimuthDeg: -52,
      sunElevationDeg: 18,
      skyTop: '#312E81',
      skyMid: '#EA580C',
      skyHorizon: '#FDE68A',
      sunColor: '#FDBA74',
      hazeColor: '#FED7AA',
      hazeAlpha: 0.42,
      ambientTint: '#FB923C',
      ambientStrength: 0.18,
      shadowColor: '#2E1065',
      shadowAlpha: 0.34,
      windowLitRatio: 0.48,
      ...overrides?.sunset,
    },
    night: {
      sunAzimuthDeg: 28,
      sunElevationDeg: 42,
      skyTop: '#020617',
      skyMid: '#0F172A',
      skyHorizon: '#1E293B',
      sunColor: '#FEF08A',
      hazeColor: '#1E293B',
      hazeAlpha: 0.38,
      ambientTint: '#1D4ED8',
      ambientStrength: 0.24,
      shadowColor: '#020617',
      shadowAlpha: 0.44,
      windowLitRatio: 0.72,
      ...overrides?.night,
    },
  };
}

function makeIndoorLighting(overrides?: {
  day?: Partial<LightingProfile>;
  sunset?: Partial<LightingProfile>;
  night?: Partial<LightingProfile>;
}): SceneReference['lighting'] {
  return {
    day: {
      sunAzimuthDeg: -38,
      sunElevationDeg: 44,
      skyTop: '#60A5FA',
      skyMid: '#BAE6FD',
      skyHorizon: '#FEF9C3',
      sunColor: '#FEF9C3',
      hazeColor: '#F8FAFC',
      hazeAlpha: 0.14,
      ambientTint: '#FEF3C7',
      ambientStrength: 0.07,
      shadowColor: '#1E293B',
      shadowAlpha: 0.24,
      windowLitRatio: 0.2,
      ...overrides?.day,
    },
    sunset: {
      sunAzimuthDeg: -56,
      sunElevationDeg: 20,
      skyTop: '#7C2D12',
      skyMid: '#F97316',
      skyHorizon: '#FDE68A',
      sunColor: '#FDBA74',
      hazeColor: '#FFEDD5',
      hazeAlpha: 0.2,
      ambientTint: '#F59E0B',
      ambientStrength: 0.16,
      shadowColor: '#3B1D14',
      shadowAlpha: 0.3,
      windowLitRatio: 0.55,
      ...overrides?.sunset,
    },
    night: {
      sunAzimuthDeg: 10,
      sunElevationDeg: 72,
      skyTop: '#020617',
      skyMid: '#0F172A',
      skyHorizon: '#1E293B',
      sunColor: '#FDE047',
      hazeColor: '#1E1B4B',
      hazeAlpha: 0.24,
      ambientTint: '#F59E0B',
      ambientStrength: 0.14,
      shadowColor: '#090D16',
      shadowAlpha: 0.38,
      windowLitRatio: 0.85,
      ...overrides?.night,
    },
  };
}

const RAW_SCENE_REFERENCES: SceneReference[] = [
  // ======================== 1. PHỐ PHƯỜNG SÀI GÒN (STREET) ========================
  SceneReferenceSchema.parse({
    id: 'street',
    name: 'Phố phường Sài Gòn',
    description: 'Đường phố đô thị Việt Nam với dãy nhà ống 3–4 tầng, biển hiệu, dây điện, cây bóng mát, vỉa hè lát gạch và lòng đường có vạch phân làn.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 14, depthM: 45, heightM: 14 },
    scaleAnchors: [
      { label: 'Cửa cuốn / cửa chính tầng trệt', realHeightM: 2.6, note: 'Cao hơn người trưởng thành 1,7 m rõ rệt' },
      { label: 'Chiều cao mỗi tầng nhà ống', realHeightM: 3.2 },
      { label: 'Nhà ống 3–4 tầng mặt phố', realHeightM: 11.5 },
      { label: 'Cây xanh vỉa hè', realHeightM: 6.5 },
      { label: 'Xe máy đỗ vỉa hè', realHeightM: 1.1 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1240, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'sidewalk', label: 'Vỉa hè lát gạch an toàn', minX: 110, maxX: 970, minY: 1290, maxY: 1510 },
    ],
    layerPlan: {
      sky: 'Gradient trời 3 dải, mây nhiều tầng, mặt trời/trăng có quầng sáng mềm',
      far: 'Khối cao ốc thành phố xa giảm bão hòa + lớp sương khí quyển xanh/cam',
      mid: 'Dãy nhà ống 3–4 tầng đa dạng độ cao, mái tôn/mái bằng, bồn nước inox, ban công, cục nóng điều hòa, biển hiệu',
      near: 'Cột điện bê tông, dây điện chùng, tán cây xanh vỉa hè, xe máy đỗ đúng tỷ lệ, thùng rác/biển báo',
      ground: 'Bó vỉa hè bê tông, gạch con sâu lát vỉa hè, mặt đường nhựa có vạch phân làn & bóng đổ cây',
      foregroundOptional: 'Cành lá / góc cột biển báo mờ nhẹ ở rìa khung',
    },
    lighting: makeOutdoorLighting(),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: [
      'Nhà ống Việt Nam mặt tiền 4–5 m, cao 3–4 tầng (3,2 m/tầng), cửa tầng trệt cao 2,6 m.',
      'Nhân vật đứng trên vỉa hè (y = 1290..1510), tách biệt khỏi lòng đường xe chạy ở phía dưới/xa.',
    ],
  }),

  // ======================== 2. KHU CHUNG CƯ CAO TẦNG (APARTMENT — SH001) ========================
  SceneReferenceSchema.parse({
    id: 'apartment',
    name: 'Khu chung cư cao tầng',
    description: 'Quảng trường & lối đi bộ nội khu chung cư đô thị Việt Nam nhìn lên các khối tháp 12–18 tầng có ban công, logia và hàng cây công viên.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 18, depthM: 60, heightM: 48 },
    scaleAnchors: [
      { label: 'Sảnh tầng trệt chung cư', realHeightM: 4.0 },
      { label: 'Khối tháp chung cư 14 tầng ở hậu cảnh', realHeightM: 44.0 },
      { label: 'Cây bóng mát công viên nội khu', realHeightM: 6.0 },
      { label: 'Đèn đường công viên', realHeightM: 4.5 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1245, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'courtyard', label: 'Lối đi bộ nội khu chung cư', minX: 110, maxX: 970, minY: 1300, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Bầu trời đô thị có gradient 3 dải, mây mỏng trôi, quầng sáng mặt trời/trăng',
      far: 'Đường chân trời thành phố xa mờ khí quyển',
      mid: '3 tòa chung cư cao tầng khác chiều cao/mặt đứng, có khối đế thương mại, ban công xen kẽ, cửa sổ sáng/tắt biến thể PRNG, mái kỹ thuật',
      near: 'Hàng cây xanh nội khu, cột đèn công viên, bồn hoa đá, ghế băng và xe máy/ô tô đỗ xa đúng tỷ lệ',
      ground: 'Sân lát gạch công viên phối cảnh hội tụ, bó vỉa, bóng cây đổ mềm và AO sát chân bồn hoa',
    },
    lighting: makeOutdoorLighting(),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: [
      'Tháp chung cư đặt ở trung-hậu cảnh cách người đứng 25–45 m nên nhỏ theo phối cảnh và nhạt màu khí quyển.',
      'Đạo cụ biểu tượng như house-model được hiển thị dạng thẻ overlay tách biệt, không dán như sticker lên tòa nhà.',
    ],
  }),

  // ======================== 3. PHÒNG KHÁCH CHUNG CƯ (LIVING-ROOM) ========================
  SceneReferenceSchema.parse({
    id: 'living-room',
    name: 'Phòng khách chung cư',
    description: 'Phòng khách căn hộ hiện đại ấm cúng có cửa sổ lớn nhìn ra trời, rèm vải, tranh treo tường, sofa, bàn trà và sàn gỗ có ánh sáng hắt.',
    category: 'indoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 5.5, depthM: 6.0, heightM: 2.9 },
    scaleAnchors: [
      { label: 'Trần phòng khách', realHeightM: 2.9 },
      { label: 'Cửa sổ / ban công (bệ cao 0,85 m)', realHeightM: 1.5 },
      { label: 'Ghế sofa (lưng cao 0,85 m)', realHeightM: 0.85 },
      { label: 'Chậu cây trong nhà', realHeightM: 1.2 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1220, 'high-angle': 680 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'living-floor', label: 'Sàn gỗ phòng khách', minX: 130, maxX: 950, minY: 1310, maxY: 1500 },
    ],
    layerPlan: {
      sky: 'Khung trời & thành phố nhìn qua cửa sổ thay đổi theo ngày/hoàng hôn/đêm',
      far: 'Tường sau có phào chỉ, gradient ánh sáng hắt từ cửa sổ và đèn trần',
      mid: 'Cửa sổ lớn có rèm hai bên, tranh khung gỗ, kệ sách/cây xanh nhỏ',
      near: 'Sofa có đệm/gối tựa, đèn cây góc phòng tỏa sáng ấm, thảm trải sàn',
      ground: 'Sàn gỗ lát nan theo phối cảnh tụ về điểm biến mất + vệt nắng hắt từ cửa sổ + AO chân tường',
    },
    lighting: makeIndoorLighting(),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: [
      'Cửa sổ đặt đúng cao độ kiến trúc (bệ cửa cách sàn ~0,85–0,95 m), không treo sát trần.',
      'Xe cộ (car, motorbike, airplane) bị cảnh báo nếu xuất hiện trong phòng khách.',
    ],
  }),

  // ======================== 4. VĂN PHÒNG LÀM VIỆC (OFFICE) ========================
  SceneReferenceSchema.parse({
    id: 'office',
    name: 'Văn phòng làm việc',
    description: 'Văn phòng mở tầng cao có vách kính nhìn ra đường chân trời thành phố, bảng kế hoạch, bàn làm việc, cây xanh và đèn thả trần.',
    category: 'indoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 8.0, depthM: 8.5, heightM: 3.1 },
    scaleAnchors: [
      { label: 'Trần thả văn phòng', realHeightM: 3.1 },
      { label: 'Bàn làm việc chuẩn', realHeightM: 0.75 },
      { label: 'Bảng trắng treo tường', realHeightM: 1.2 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1220, 'high-angle': 680 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'office-floor', label: 'Sàn thảm văn phòng', minX: 120, maxX: 960, minY: 1310, maxY: 1500 },
    ],
    layerPlan: {
      sky: 'Trời và dãy cao ốc ngoài vách kính có ánh sáng đổi theo thời điểm',
      far: 'Khung vách kính nhôm + rèm sáo + mảng tường bê tông/sơn sáng',
      mid: 'Bảng trắng biểu đồ, kệ hồ sơ, cây trầu bà cột, đèn máng LED trên trần',
      near: 'Bàn làm việc gỗ sáng, màn hình máy tính, ghế xoay công thái học',
      ground: 'Sàn thảm gạch ô phối cảnh + phản chiếu ánh sáng dịu từ vách kính',
    },
    lighting: makeIndoorLighting({ day: { ambientTint: '#EFF6FF', ambientStrength: 0.06 } }),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Bàn làm việc chuẩn 0,75 m; đèn máng bật sáng rõ hơn vào buổi tối.'],
  }),

  // ======================== 5. QUẦY GIAO DỊCH NGÂN HÀNG (BANK) ========================
  SceneReferenceSchema.parse({
    id: 'bank',
    name: 'Quầy giao dịch ngân hàng',
    description: 'Sảnh ngân hàng sáng sủa với quầy ốp đá, vách kính giao dịch, bảng tỷ giá/số thứ tự điện tử và sàn gạch bóng.',
    category: 'indoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 10.0, depthM: 9.0, heightM: 3.6 },
    scaleAnchors: [
      { label: 'Quầy giao dịch đứng', realHeightM: 1.05 },
      { label: 'Cột đá sảnh ngân hàng', realHeightM: 3.6 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1230, 'high-angle': 670 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'bank-lobby', label: 'Sảnh chờ ngân hàng', minX: 120, maxX: 960, minY: 1330, maxY: 1515 },
    ],
    layerPlan: {
      sky: 'Trần sảnh cao có hệ đèn hắt khe và đèn downlight',
      far: 'Tường ốp đá sáng, biển hiệu màu xanh ngọc nổi bật có đèn nền',
      mid: 'Các cột ốp đá, bảng LED số thứ tự, chậu cây đại sảnh',
      near: 'Quầy giao dịch có kính ngăn trong suốt, dây phân luồng khách',
      ground: 'Sàn đá granite lát caro phối cảnh có phản xạ ánh sáng nhẹ',
    },
    lighting: makeIndoorLighting({ day: { ambientTint: '#ECFDF5', ambientStrength: 0.06 } }),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Chiều cao quầy giao dịch ~1,05 m (ngang hông/ngực dưới nhân vật trưởng thành).'],
  }),

  // ======================== 6. QUÁN CÀ PHÊ GÓC PHỐ (CAFE) ========================
  SceneReferenceSchema.parse({
    id: 'cafe',
    name: 'Quán cà phê góc phố',
    description: 'Quán cà phê ấm cúng với mái hiên, đèn thả vàng có quầng sáng, kệ gỗ trưng bày phin/lọ hạt, bảng menu phấn và sàn gạch bông.',
    category: 'indoor',
    defaultTimeOfDay: 'sunset',
    spaceDimsM: { widthM: 6.5, depthM: 7.0, heightM: 3.2 },
    scaleAnchors: [
      { label: 'Quầy bar pha chế', realHeightM: 1.0 },
      { label: 'Bàn cà phê', realHeightM: 0.72 },
      { label: 'Cửa kính nhìn ra phố', realHeightM: 2.3 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1220, 'high-angle': 670 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'cafe-floor', label: 'Sàn quán cà phê', minX: 120, maxX: 960, minY: 1315, maxY: 1510 },
    ],
    layerPlan: {
      sky: 'Cửa kính mở ra bầu trời & bóng phố ngoài trời theo thời điểm',
      far: 'Tường gạch sơn kem ấm + bảng menu đen viết phấn',
      mid: 'Mái hiên sọc, kệ gỗ có bình cà phê/cốc/cây rủ, máy pha chế',
      near: 'Dãy đèn thả tỏa hào quang vàng ấm, bàn gỗ nhỏ cạnh cửa sổ',
      ground: 'Sàn gỗ/gạch bông phối cảnh + bóng đèn thả ấm áp',
    },
    lighting: makeIndoorLighting({
      day: { ambientTint: '#FEF3C7', ambientStrength: 0.1 },
      sunset: { ambientTint: '#F59E0B', ambientStrength: 0.18 },
      night: { ambientTint: '#F59E0B', ambientStrength: 0.22 },
    }),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Đèn thả vàng luôn tỏa quầng sáng mềm, rõ nhất ở hoàng hôn và buổi tối.'],
  }),

  // ======================== 7. PHÒNG TRỌ BUỔI TỐI (BEDROOM) ========================
  SceneReferenceSchema.parse({
    id: 'bedroom',
    name: 'Phòng trọ buổi tối',
    description: 'Không gian phòng ngủ/phòng trọ yên tĩnh có cửa sổ nhìn ra phố đêm, đèn bàn tỏa quầng sáng ấm, giường đơn và bàn làm việc nhỏ.',
    category: 'indoor',
    defaultTimeOfDay: 'night',
    spaceDimsM: { widthM: 4.2, depthM: 4.8, heightM: 2.8 },
    scaleAnchors: [
      { label: 'Bàn học / làm việc', realHeightM: 0.75 },
      { label: 'Giường ngủ', realHeightM: 0.5 },
      { label: 'Cửa sổ phòng', realHeightM: 1.3 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1210, 'high-angle': 680 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'bedroom-floor', label: 'Sàn phòng ngủ', minX: 130, maxX: 950, minY: 1315, maxY: 1500 },
    ],
    layerPlan: {
      sky: 'Cửa sổ nhìn ra bầu trời đêm có trăng, sao và bóng nhà xa',
      far: 'Tường trầm có ánh sáng lan tỏa hình nón từ đèn bàn và ánh trăng hắt chéo',
      mid: 'Cửa sổ khung gỗ + rèm kéo hé, kệ sách treo tường, đồng hồ',
      near: 'Giường đơn có chăn gối, bàn nhỏ đặt đèn ngủ tỏa hào quang ấm',
      ground: 'Sàn gạch/gỗ tối màu có vệt sáng ấm từ đèn bàn + bóng đổ mềm',
    },
    lighting: makeIndoorLighting({
      night: { ambientTint: '#312E81', ambientStrength: 0.2, shadowAlpha: 0.42 },
    }),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Mặc định timeOfDay = "night", vẫn đổi sáng đẹp nếu người dùng chọn day/sunset.'],
  }),

  // ======================== 8. CHỢ DÂN SINH (MARKET) ========================
  SceneReferenceSchema.parse({
    id: 'market',
    name: 'Chợ dân sinh',
    description: 'Con hẻm chợ dân sinh nhộn nhịp với mái bạt căng nhiều màu, bóng đèn dây tóc vàng, sạp rau củ quả đa dạng và mặt nền ẩm nhẹ.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 9.0, depthM: 24.0, heightM: 6.5 },
    scaleAnchors: [
      { label: 'Quầy sạp chợ', realHeightM: 0.85 },
      { label: 'Mái bạt che nắng', realHeightM: 3.1 },
      { label: 'Nhà phố hai bên chợ', realHeightM: 8.5 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1230, 'high-angle': 650 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'market-aisle', label: 'Lối đi giữa chợ', minX: 130, maxX: 950, minY: 1310, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Khe trời phía trên mái bạt và ánh nắng xuyên kẽ bạt',
      far: 'Dãy nhà và mái bạt sâu hun hút theo trục lối đi chợ',
      mid: 'Mái bạt căng xiên cam/xanh + dây đèn chợ + biển giá tay',
      near: 'Sạp hàng rau củ trái cây biến thể PRNG, rổ rá, cân đồng hồ',
      ground: 'Nền xi măng chợ có khe thoát nước, vệt nắng lọt và bóng đổ mái bạt',
    },
    lighting: makeOutdoorLighting({ day: { ambientTint: '#FEF3C7', ambientStrength: 0.1 } }),
    recommendedAngles: ['eye-level', 'high-angle', 'low-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Sạp hàng cao ~0,85 m ngang hông nhân vật, mỗi sạp có rau quả khác nhau theo PRNG.'],
  }),

  // ======================== 9. BẢNG GIẢI THÍCH NGUYÊN LÝ (STUDIO-BOARD) ========================
  SceneReferenceSchema.parse({
    id: 'studio-board',
    name: 'Bảng giải thích nguyên lý',
    description: 'Không gian trường quay đồ họa tối tinh gọn với lưới tọa độ kỹ thuật, hào quang trung tâm dịu và mặt sàn phản chiếu nhẹ.',
    category: 'studio',
    defaultTimeOfDay: 'night',
    spaceDimsM: { widthM: 8.0, depthM: 10.0, heightM: 4.0 },
    scaleAnchors: [{ label: 'Sân khấu trình chiếu', realHeightM: 3.2 }],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1210, 'high-angle': 660 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'studio-stage', label: 'Mặt sân khấu giải thích', minX: 100, maxX: 980, minY: 1300, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Nền gradient xanh đen sâu có vầng sáng trung tâm mềm',
      far: 'Lưới tọa độ kỹ thuật với điểm nhấn trục X/Y mờ',
      mid: 'Khung biên kỹ thuật trong vùng an toàn và hạt sáng tĩnh',
      near: 'Vệt sáng viền sàn tách nền và tiền cảnh',
      ground: 'Mặt sàn tối có lưới phối cảnh mảnh hội tụ về điểm biến mất',
    },
    lighting: makeIndoorLighting({
      day: { ambientTint: '#0EA5E9', ambientStrength: 0.08, shadowAlpha: 0.3 },
      sunset: { ambientTint: '#38BDF8', ambientStrength: 0.1, shadowAlpha: 0.34 },
      night: { ambientTint: '#38BDF8', ambientStrength: 0.1, shadowAlpha: 0.38 },
    }),
    recommendedAngles: ['eye-level', 'top-down'],
    recommendedShotSizes: ['wide', 'medium'],
    forbiddenPropCategories: [],
    assumptions: ['Là nền studio/đồ họa nên không áp mây trời thực; giữ độ tương phản cao cho explainer.'],
  }),

  // ======================== 10. NHÀ CẤP 4 MÁI NGÓI ĐỎ (NHA-CAP-4) ========================
  SceneReferenceSchema.parse({
    id: 'nha-cap-4',
    name: 'Nhà cấp 4 mái ngói đỏ',
    description: 'Ngôi nhà cấp 4 nông thôn Việt Nam tường vàng kem, mái ngói đỏ có hàng ngói xếp lớp, hiên tam cấp, cửa gỗ 2 cánh cao 2,2 m, sân gạch tàu và lũy tre/cau sau nhà.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 12.0, depthM: 28.0, heightM: 9.0 },
    scaleAnchors: [
      { label: 'Cửa gỗ chính 2 cánh', realHeightM: 2.2, note: 'Cao hơn nhân vật 1,7 m ít nhất 0,5 m' },
      { label: 'Đỉnh mái ngói đỏ nhà cấp 4', realHeightM: 4.3 },
      { label: 'Hàng cau / lũy tre sau nhà', realHeightM: 7.5 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1240, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'brick-yard', label: 'Sân gạch tàu trước hiên nhà', minX: 110, maxX: 970, minY: 1320, maxY: 1530 },
    ],
    layerPlan: {
      sky: 'Trời quê xanh rộng, mây bông, nắng ấm hoặc hoàng hôn cam',
      far: 'Lũy tre xanh và dãy cây vườn xa mờ khí quyển',
      mid: 'Nhà cấp 4 mái ngói đỏ xếp hàng có bóng đổ dưới mái hiên, cột hiên, cửa gỗ 2 cánh cao 2,2 m, cửa sổ chớp xanh',
      near: 'Bụi hoa giấy/chậu cây cảnh trước hiên, bậc tam cấp, lu nước/ghế tre',
      ground: 'Sân gạch tàu đỏ lát ô phối cảnh có rêu nhẹ ở mép và bóng đổ mái hiên',
    },
    lighting: makeOutdoorLighting(),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Cửa chính cao đúng 2,2 m (~660 px tại mặt phẳng cửa ~2,1 m) nên nhân vật không bao giờ cao hơn cửa.'],
  }),

  // ======================== 11. CHỢ QUÊ BUỔI SÁNG (CHO-QUE) ========================
  SceneReferenceSchema.parse({
    id: 'cho-que',
    name: 'Chợ quê buổi sáng',
    description: 'Chợ quê Việt Nam dưới nắng sớm có mái lá/bạt xanh đỏ căng trên cột tre, thúng mủng rau quả tươi, cây đa/cây bàng đầu chợ.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 12.0, depthM: 30.0, heightM: 8.0 },
    scaleAnchors: [
      { label: 'Mái che cột tre', realHeightM: 2.9 },
      { label: 'Thúng rau đặt trên mẹt/ghế', realHeightM: 0.55 },
      { label: 'Cây cổ thụ đầu chợ', realHeightM: 8.5 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1235, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'village-market-path', label: 'Lối đi chợ quê', minX: 120, maxX: 960, minY: 1310, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Nắng sớm vàng dịu, mây mỏng tan sương',
      far: 'Tán cây đa/làng quê phía sau mờ sương sáng',
      mid: 'Dãy mái bạt/mái lá nối tiếp có cột tre chống và dây phơi',
      near: 'Thúng mủng rau xanh, cà chua, cam, quang gánh đa dạng',
      ground: 'Nền đất nện & gạch cũ có vệt nắng xiên xuyên qua mái lá',
    },
    lighting: makeOutdoorLighting({ day: { skyTop: '#38BDF8', skyHorizon: '#FEF3C7', ambientTint: '#FEF3C7', ambientStrength: 0.12 } }),
    recommendedAngles: ['eye-level', 'high-angle', 'low-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Sáng sớm tông nắng vàng mật nhẹ; thúng mủng biến thể ngẫu nhiên theo PRNG.'],
  }),

  // ======================== 12. QUÁN TRÀ ĐÁ VỈA HÈ (TRA-DA-VIA-HE) ========================
  SceneReferenceSchema.parse({
    id: 'tra-da-via-he',
    name: 'Quán trà đá vỉa hè',
    description: 'Góc vỉa hè phố Việt Nam dưới tán cây bàng có gốc rễ vững chắc, tường phố cũ sơn vàng/xám, biển Trà Đá, ghế nhựa xanh đỏ và tủ kính nhỏ.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 9.0, depthM: 18.0, heightM: 9.0 },
    scaleAnchors: [
      { label: 'Ghế nhựa thấp vỉa hè', realHeightM: 0.3 },
      { label: 'Bàn nhựa/ghế làm bàn', realHeightM: 0.45 },
      { label: 'Thân & tán cây bàng phố', realHeightM: 6.5 },
      { label: 'Cửa nhà mặt phố sau lưng', realHeightM: 2.5 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1235, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'tea-sidewalk', label: 'Vỉa hè quán trà đá', minX: 110, maxX: 970, minY: 1300, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Khe trời xanh phía trên mái nhà và tán cây',
      far: 'Tầng trên nhà phố đối diện và dây điện mờ',
      mid: 'Mặt tường phố cũ có vết thời gian, cửa sắt kéo, biển TRÀ ĐÁ treo rõ, thân cây bàng to mọc từ bồn đất',
      near: 'Tán cây bàng rợp bóng phía trên, cụm ghế nhựa xanh/đỏ, phích nước & khay cốc',
      ground: 'Gạch vỉa hè terrazzo lát lưới phối cảnh + đốm nắng lọt qua tán lá (dappled light)',
    },
    lighting: makeOutdoorLighting(),
    recommendedAngles: ['eye-level', 'high-angle', 'low-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Thân cây bàng mọc từ bồn gạch trên vỉa hè, sửa lỗi tán cây lơ lửng cũ.'],
  }),

  // ======================== 13. CỔNG TRƯỜNG HỌC VIỆT NAM (CONG-TRUONG) ========================
  SceneReferenceSchema.parse({
    id: 'cong-truong',
    name: 'Cổng trường học Việt Nam',
    description: 'Cổng trường sơn vàng kem có biển vòm xanh, hai trụ cổng gạch, sân trường cùng dãy nhà lớp học 3 tầng mái ngói đỏ và hàng phượng vĩ rực hoa.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 16.0, depthM: 36.0, heightM: 12.0 },
    scaleAnchors: [
      { label: 'Trụ cổng trường', realHeightM: 3.6 },
      { label: 'Dãy lớp học 3 tầng phía trong', realHeightM: 10.5 },
      { label: 'Cây phượng vĩ có thân & tán hoa đỏ', realHeightM: 7.5 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1240, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'school-gate-front', label: 'Sân trước cổng trường', minX: 120, maxX: 960, minY: 1310, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Trời xanh hè trong trẻo có mây trắng cuộn',
      far: 'Dãy lớp học 3 tầng sơn vàng mái ngói đỏ cao vươn trên cổng trường',
      mid: 'Hàng cây phượng vĩ có thân nâu & tán hoa đỏ rực, tường rào sắt trường học',
      near: 'Hai trụ cổng trường bề thế, vòm biển hiệu xanh chữ vàng, cánh cổng sắt mở rộng',
      ground: 'Sân trước lát bê tông/gạch có vạch qua đường trước cổng & cánh hoa phượng rơi',
    },
    lighting: makeOutdoorLighting(),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Dãy lớp học 3 tầng đặt đúng chiều cao vượt lên trên vòm cổng trường; cây phượng có thân rõ ràng.'],
  }),

  // ======================== 14. CÁNH ĐỒNG LÚA CHÍN (CANH-DONG-LUA) ========================
  SceneReferenceSchema.parse({
    id: 'canh-dong-lua',
    name: 'Cánh đồng lúa chín',
    description: 'Không gian đồng quê thoáng đãng với dãy núi xanh lam mờ xa, làng tre ở đường chân trời, cánh đồng lúa vàng gợn sóng và con đường bờ đê xanh cỏ.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 40.0, depthM: 120.0, heightM: 25.0 },
    scaleAnchors: [
      { label: 'Khóm lúa chín cao ngang đầu gối/hông', realHeightM: 0.9 },
      { label: 'Lũy tre làng ở chân trời', realHeightM: 8.0 },
      { label: 'Bờ đê đất rộng', realHeightM: 2.2 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1210, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'levee-path', label: 'Con đường bờ đê ven ruộng', minX: 100, maxX: 980, minY: 1310, maxY: 1530 },
    ],
    layerPlan: {
      sky: 'Bầu trời đồng quê rộng lớn, mây tầng, mặt trời có quầng sáng rực rỡ',
      far: '2 lớp dãy núi xanh lam nhạt dần theo khí quyển',
      mid: 'Dải làng quê & lũy tre thấp dọc đường chân trời + đàn cò bay xa',
      near: 'Các thửa ruộng lúa chín vàng chia ô phối cảnh có gợn bông lúa',
      ground: 'Đường bờ đê đất nện uốn nhẹ viền cỏ xanh & bóng cây/cỏ',
    },
    lighting: makeOutdoorLighting({ day: { skyHorizon: '#FEF3C7', ambientTint: '#FEF08A', ambientStrength: 0.1 } }),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Đường chân trời trùng đường ranh giữa lũy tre/núi và cánh đồng lúa.'],
  }),

  // ======================== 15. PHỐ CỔ MÁI NGÓI RÊU (PHO-CO) ========================
  SceneReferenceSchema.parse({
    id: 'pho-co',
    name: 'Phố cổ mái ngói rêu',
    description: 'Dãy nhà cổ tường vàng nghệ 2 tầng mái ngói âm dương phủ rêu, cửa gỗ chớp nâu, giàn hoa giấy và dây đèn lồng đỏ tỏa ánh sáng ấm lúc hoàng hôn.',
    category: 'outdoor',
    defaultTimeOfDay: 'sunset',
    spaceDimsM: { widthM: 10.0, depthM: 32.0, heightM: 9.0 },
    scaleAnchors: [
      { label: 'Cửa gỗ nhà cổ', realHeightM: 2.3 },
      { label: 'Nhà cổ 2 tầng mái ngói', realHeightM: 6.8 },
      { label: 'Dây đèn lồng treo cao', realHeightM: 3.4 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1235, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'old-town-street', label: 'Đường lát đá phố cổ', minX: 110, maxX: 970, minY: 1300, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Hoàng hôn vàng cam tím hoặc đêm dịu với sao nhẹ',
      far: 'Mái ngói lô xô sâu vào trong phố cổ mờ khí quyển ấm',
      mid: '3 mặt tiền nhà cổ 2 tầng tường vàng nghệ có vết rêu, mái ngói âm dương, ban công gỗ, cửa chớp',
      near: 'Giàn hoa giấy hồng rủ mái hiên, dây đèn lồng đỏ/vàng có hào quang phát sáng thật',
      ground: 'Đường lát đá phiến cổ có mạch gạch phối cảnh và ánh đèn lồng phản chiếu nhẹ',
    },
    lighting: makeOutdoorLighting({
      sunset: { skyTop: '#431407', skyMid: '#EA580C', skyHorizon: '#FDE047', ambientTint: '#F97316', ambientStrength: 0.2 },
    }),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Mặc định timeOfDay = "sunset" (hoàng hôn phố cổ); đèn lồng tỏa hào quang mềm rõ ở sunset và night.'],
  }),

  // ======================== 16. PHÒNG TRỌ SINH VIÊN / CÔNG NHÂN (PHONG-TRO) ========================
  SceneReferenceSchema.parse({
    id: 'phong-tro',
    name: 'Phòng trọ sinh viên / công nhân',
    description: 'Phòng trọ gọn gàng Việt Nam tường xanh pastel, gác xép gỗ có lan can và cầu thang, cửa sổ song sắt, bàn học cao 0,75 m, quạt treo tường và lịch bloc đỏ.',
    category: 'indoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 3.8, depthM: 4.5, heightM: 3.4 },
    scaleAnchors: [
      { label: 'Bàn học gỗ', realHeightM: 0.75, note: 'Đã sửa thấp đúng 0,75 m thay vì 1,13 m trước đây' },
      { label: 'Gác xép gỗ (cao độ sàn gác)', realHeightM: 2.15 },
      { label: 'Cửa sổ song sắt', realHeightM: 1.2 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1210, 'high-angle': 680 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'rental-floor', label: 'Sàn gạch men phòng trọ', minX: 130, maxX: 950, minY: 1315, maxY: 1500 },
    ],
    layerPlan: {
      sky: 'Ánh sáng ngoài cửa sổ song sắt theo ngày/hoàng hôn/đêm',
      far: 'Tường sơn xanh nhạt có đường ốp gạch chân tường (len gạch 1,2 m)',
      mid: 'Gác xép gỗ có thanh lan can + thang leo, cửa sổ song sắt, quạt treo tường & lịch bloc đỏ',
      near: 'Bàn học gỗ cao đúng 0,75 m, ghế nhựa/ghế gấp, đèn học nhỏ',
      ground: 'Sàn gạch men ô vuông 40×40 phối cảnh + bóng nắng/đèn dịu',
    },
    lighting: makeIndoorLighting(),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Bàn học cao đúng 0,75 m (~225 px ở mặt phẳng bàn); gác xép ở cao độ 2,15 m đủ đứng dưới.'],
  }),

  // ======================== 17. ĐẠI SẢNH CUNG ĐIỆN THẢM ĐỎ (PALACE-HALL) ========================
  SceneReferenceSchema.parse({
    id: 'palace-hall',
    name: 'Đại sảnh cung điện thảm đỏ',
    description: 'Đại sảnh hoàng gia cổ điển tường đỏ thẫm, cột gỗ viền vàng, khung tranh mạ vàng, đèn nến tường ấm áp, sàn ca-rô phối cảnh và thảm đỏ viền vàng.',
    category: 'indoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 9.0, depthM: 14.0, heightM: 5.5 },
    scaleAnchors: [
      { label: 'Cột đại sảnh cung điện', realHeightM: 5.0 },
      { label: 'Bục trưng bày cổ điển', realHeightM: 0.95 },
      { label: 'Khung tranh tường hoàng gia', realHeightM: 1.8 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1230, 'high-angle': 660 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'palace-carpet', label: 'Thảm đỏ đại sảnh', minX: 120, maxX: 960, minY: 1300, maxY: 1540 },
    ],
    layerPlan: {
      sky: 'Tường đỏ hoàng gia chuyển sắc sâu theo ánh đèn chùm',
      far: 'Cột kiến trúc cung điện và phào chỉ cổ điển đối xứng',
      mid: 'Khung tranh sơn dầu mạ vàng & cửa rèm xanh cung điện',
      near: 'Đèn nến tường lung linh tỏa vầng sáng vàng ấm',
      ground: 'Sàn ca-rô gỗ-đá phối cảnh và thảm đỏ viền vàng trung tâm',
    },
    lighting: makeIndoorLighting({
      day: { ambientTint: '#FEF3C7', ambientStrength: 0.14, shadowAlpha: 0.28 },
      night: { ambientTint: '#F59E0B', ambientStrength: 0.22, shadowAlpha: 0.34 },
    }),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Thảm đỏ trải dọc trung tâm phù hợp bố cục nhân vật & bục trưng bày phát minh.'],
  }),

  // ======================== 18. PHÒNG THÍ NGHIỆM NHÀ PHÁT MINH (INVENTOR-WORKSHOP) ========================
  SceneReferenceSchema.parse({
    id: 'inventor-workshop',
    name: 'Phòng thí nghiệm nhà phát minh',
    description: 'Xưởng nghiên cứu cổ điển tường sọc xanh rêu ấm, cửa sổ rèm xanh, đồng hồ tường tròn, bóng đèn Edison treo trần phát sáng ấm và sàn gỗ/bàn thí nghiệm.',
    category: 'indoor',
    defaultTimeOfDay: 'night',
    spaceDimsM: { widthM: 6.5, depthM: 7.5, heightM: 3.6 },
    scaleAnchors: [
      { label: 'Cửa sổ rèm xưởng', realHeightM: 1.8 },
      { label: 'Bàn thí nghiệm gỗ', realHeightM: 0.85 },
      { label: 'Bóng đèn treo trần', realHeightM: 2.8 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1215, 'high-angle': 680 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'workshop-floor', label: 'Sàn gỗ xưởng thí nghiệm', minX: 120, maxX: 960, minY: 1300, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Bầu trời ngoài cửa sổ kính theo thời điểm trong ngày',
      far: 'Giấy dán tường sọc vintage và khung gỗ kiến trúc cổ',
      mid: 'Cửa sổ rèm xanh, kệ dụng cụ thí nghiệm và đồng hồ tròn cổ điển',
      near: 'Bóng đèn sợi đốt treo trần tỏa hào quang ấm động',
      ground: 'Sàn gỗ xưởng phối cảnh với vệt phản quang đèn ấm',
    },
    lighting: makeIndoorLighting({
      day: { ambientTint: '#FEF3C7', ambientStrength: 0.12, shadowAlpha: 0.26 },
      night: { ambientTint: '#F59E0B', ambientStrength: 0.2, shadowAlpha: 0.34 },
    }),
    recommendedAngles: ['eye-level', 'high-angle', 'low-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Mặc định buổi tối ánh đèn Edison vàng ấm để nổi bật các đạo cụ điện phát sáng.'],
  }),

  // ======================== 19. BỜ HỒ YÊN BÌNH (LAKE-SHORE) ========================
  SceneReferenceSchema.parse({
    id: 'lake-shore',
    name: 'Bờ hồ yên bình',
    description: 'Bờ hồ nước trong xanh gợn sóng nhẹ với cầu tàu gỗ, bãi đá cuội ven bờ, khóm lau sậy đung đưa và dãy núi mờ sương ở đường chân trời.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 32.0, depthM: 90.0, heightM: 22.0 },
    scaleAnchors: [
      { label: 'Bãi đá cuội & mép nước bờ hồ', realHeightM: 0.45 },
      { label: 'Cầu tàu gỗ ven hồ', realHeightM: 0.9 },
      { label: 'Cây liễu / thông ven bờ', realHeightM: 6.5 },
    ],
    horizonByAngle: { 'eye-level': 940, 'low-angle': 1210, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.52 },
    standZones: [
      { id: 'lake-bank', label: 'Bờ cỏ & bãi đá cuội ven hồ', minX: 90, maxX: 990, minY: 1320, maxY: 1550 },
    ],
    layerPlan: {
      sky: 'Bầu trời thoáng rộng có mây trôi và ánh nắng/trăng phản chiếu xuống mặt hồ',
      far: 'Dãy núi xanh nhiều lớp mờ sương và rừng cây bờ đối diện',
      mid: 'Mặt hồ rộng chuyển sắc xanh ngọc có sóng gợn lăn tăn & bóng phản chiếu',
      near: 'Cầu tàu gỗ, bãi đá cuội phẳng ven bờ và khóm lau sậy đung đưa theo gió',
      ground: 'Bờ cỏ xanh lẫn lối đá cuội tự nhiên, lý tưởng để nhân vật đứng lia đá hoặc câu cá',
    },
    lighting: makeOutdoorLighting({
      day: { skyTop: '#0284C7', skyMid: '#38BDF8', skyHorizon: '#E0F2FE', ambientTint: '#E0F2FE', ambientStrength: 0.09 },
      sunset: { skyTop: '#312E81', skyMid: '#F97316', skyHorizon: '#FDE68A', ambientTint: '#FB923C', ambientStrength: 0.2 },
    }),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Mặt hồ nằm ngay trung cảnh (y ≈ 940..1330), nhân vật đứng trên bờ cỏ/đá phía dưới có thể tương tác lia đá trực tiếp xuống nước.'],
  }),

  // ======================== 20. BÃI BIỂN NHIỆT ĐỚI (BEACH-COAST) ========================
  SceneReferenceSchema.parse({
    id: 'beach-coast',
    name: 'Bãi biển nhiệt đới',
    description: 'Bãi biển cát vàng mịn trải dài với làn nước xanh ngọc nhiều tầng, bọt sóng trắng vỗ bờ, hàng dừa nghiêng đung đưa theo gió biển và cánh buồm xa.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 36.0, depthM: 120.0, heightM: 24.0 },
    scaleAnchors: [
      { label: 'Cây dừa biển nghiêng', realHeightM: 7.5 },
      { label: 'Ghế tắm nắng / ô bãi biển', realHeightM: 2.1 },
    ],
    horizonByAngle: { 'eye-level': 940, 'low-angle': 1210, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'sandy-beach', label: 'Bãi cát vàng ven biển', minX: 100, maxX: 980, minY: 1320, maxY: 1550 },
    ],
    layerPlan: {
      sky: 'Trời biển trong xanh, mây trắng bồng bềnh và đàn hải âu',
      far: 'Đảo xa mờ sương và đường chân trời đại dương',
      mid: 'Mặt biển xanh chuyển sắc với các đợt sóng vỗ liên hồi và thuyền buồm',
      near: 'Hàng dừa nghiêng hai bên khung đung đưa trong gió biển + dải bọt sóng trắng',
      ground: 'Bãi cát vàng ấm có vỏ sò nhỏ và ánh nắng lấp lánh',
    },
    lighting: makeOutdoorLighting({
      day: { skyTop: '#0284C7', skyMid: '#38BDF8', skyHorizon: '#BAE6FD', ambientTint: '#FEF9C3', ambientStrength: 0.1 },
    }),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Hàng dừa được neo ở hai mép khung để giữa màn hình thoáng cho nhân vật và sóng biển.'],
  }),

  // ======================== 21. RỪNG THÔNG & KHU CẮM TRẠI (FOREST-CAMP) ========================
  SceneReferenceSchema.parse({
    id: 'forest-camp',
    name: 'Rừng thông & khu cắm trại',
    description: 'Khu cắm trại giữa rừng thông cao vút với lều vải dã ngoại, đống lửa trại rực sáng ấm áp, khúc gỗ ngồi và núi mờ phía sau.',
    category: 'outdoor',
    defaultTimeOfDay: 'sunset',
    spaceDimsM: { widthM: 24.0, depthM: 70.0, heightM: 20.0 },
    scaleAnchors: [
      { label: 'Lều cắm trại hình chữ A', realHeightM: 1.75 },
      { label: 'Cây thông rừng cao', realHeightM: 10.5 },
      { label: 'Đống lửa trại xếp đá', realHeightM: 0.65 },
    ],
    horizonByAngle: { 'eye-level': 965, 'low-angle': 1225, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'camp-clearing', label: 'Khoảng đất cắm trại', minX: 110, maxX: 970, minY: 1310, maxY: 1530 },
    ],
    layerPlan: {
      sky: 'Bầu trời núi rừng chuyển sắc hoàng hôn/đêm sao lung linh',
      far: 'Rặng núi trùng điệp và rừng thông xa mờ khí quyển',
      mid: 'Hàng thông xanh nhiều tầng, lều vải tam giác có đèn ấm bên trong',
      near: 'Đống lửa trại lập lòe với tia lửa bay lên, khúc gỗ ngồi và dây đèn dã ngoại',
      ground: 'Thảm cỏ rừng xen lối đất nện và ánh cam ấm hắt từ lửa trại',
    },
    lighting: makeOutdoorLighting({
      sunset: { skyTop: '#1E1B4B', skyMid: '#C2410C', skyHorizon: '#FDE68A', ambientTint: '#FB923C', ambientStrength: 0.18 },
      night: { skyTop: '#020617', skyMid: '#0F172A', skyHorizon: '#1E293B', ambientTint: '#F97316', ambientStrength: 0.18 },
    }),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Lửa trại tỏa ánh sáng ấm nổi bật nhất vào hoàng hôn và ban đêm.'],
  }),

  // ======================== 22. LỚP HỌC HIỆN ĐẠI (CLASSROOM) ========================
  SceneReferenceSchema.parse({
    id: 'classroom',
    name: 'Lớp học hiện đại',
    description: 'Lớp học sáng sủa thoáng đãng với bảng xanh treo tường, bàn ghế gỗ học sinh, cửa sổ kính tràn nắng, đồng hồ treo tường và kệ sách.',
    category: 'indoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 8.0, depthM: 9.0, heightM: 3.3 },
    scaleAnchors: [
      { label: 'Bảng xanh lớp học', realHeightM: 1.35 },
      { label: 'Bàn học gỗ', realHeightM: 0.74 },
      { label: 'Cửa sổ lớp học', realHeightM: 1.6 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1220, 'high-angle': 680 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'classroom-front', label: 'Bục giảng & sàn lớp học', minX: 110, maxX: 970, minY: 1310, maxY: 1515 },
    ],
    layerPlan: {
      sky: 'Nắng ấm chiếu qua dãy cửa sổ lớp học',
      far: 'Tường kem sáng có bảng xanh lớn, đồng hồ tròn và áp phích học tập',
      mid: 'Kệ sách, bàn giáo viên có lọ hoa/sách vở và cửa sổ rộng',
      near: 'Dãy bàn ghế học sinh gỗ sáng đặt gọn hai bên tạo chiều sâu',
      ground: 'Sàn gỗ/gạch lớp học phối cảnh có vệt nắng xiên ấm áp',
    },
    lighting: makeIndoorLighting({ day: { ambientTint: '#FEF9C3', ambientStrength: 0.08 } }),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Bảng xanh ở trung tâm hậu cảnh làm nền rõ nét cho nhân vật giảng bài hoặc biểu đồ kiến thức.'],
  }),

  // ======================== 23. PHÒNG KHÁM & Y TẾ (HOSPITAL-CLINIC) ========================
  SceneReferenceSchema.parse({
    id: 'hospital-clinic',
    name: 'Phòng khám & Y tế',
    description: 'Phòng khám y tế hiện đại sạch sẽ với bảng chữ thập xanh, màn hình theo dõi nhịp tim động, tủ thuốc kính, giường khám và ánh sáng trắng dịu.',
    category: 'indoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 7.5, depthM: 8.0, heightM: 3.1 },
    scaleAnchors: [
      { label: 'Giường khám y tế', realHeightM: 0.78 },
      { label: 'Tủ thuốc kính y tế', realHeightM: 2.0 },
      { label: 'Màn hình theo dõi sinh hiệu', realHeightM: 0.55 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1220, 'high-angle': 680 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'clinic-floor', label: 'Sàn phòng khám sạch sẽ', minX: 120, maxX: 960, minY: 1315, maxY: 1510 },
    ],
    layerPlan: {
      sky: 'Đèn trần y tế sáng đều dịu mắt',
      far: 'Tường trắng xanh y tế, biểu tượng chữ thập xanh và bảng giải phẫu/thị lực',
      mid: 'Màn hình nhịp tim ECG chuyển động, tủ thuốc kính và rèm ngăn xanh nhạt',
      near: 'Giường khám bọc đệm xanh dương và bàn bác sĩ gọn gàng',
      ground: 'Sàn vinyl y tế sáng bóng phối cảnh phản quang nhẹ',
    },
    lighting: makeIndoorLighting({ day: { ambientTint: '#E0F2FE', ambientStrength: 0.06 } }),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Ánh sáng sạch, trung tính giúp các chủ đề sức khỏe, y khoa, dinh dưỡng đáng tin cậy.'],
  }),

  // ======================== 24. PHÒNG THÍ NGHIỆM CÔNG NGHỆ CAO (SCIENCE-LAB) ========================
  SceneReferenceSchema.parse({
    id: 'science-lab',
    name: 'Phòng thí nghiệm công nghệ cao',
    description: 'Phòng lab khoa học tương lai với bàn kính thí nghiệm, bình hóa chất phát sáng neon xanh/tím, màn hình holographic 3D và ánh đèn LED kỹ thuật.',
    category: 'indoor',
    defaultTimeOfDay: 'night',
    spaceDimsM: { widthM: 9.0, depthM: 10.0, heightM: 3.8 },
    scaleAnchors: [
      { label: 'Bàn thí nghiệm kính cường lực', realHeightM: 0.9 },
      { label: 'Cột kính mẫu sinh học', realHeightM: 2.6 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1220, 'high-angle': 670 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'lab-floor', label: 'Sàn phòng thí nghiệm', minX: 110, maxX: 970, minY: 1310, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Trần kỹ thuật với dải đèn LED xanh lam',
      far: 'Vách phòng lab tối hiện đại, trụ kính mẫu vật phát sáng nhẹ',
      mid: 'Màn hình dữ liệu holographic 3D xoay chậm, kệ ống nghiệm phát sáng',
      near: 'Bàn kính đặt bình cầu phản ứng sủi bọt nhẹ và kính hiển vi',
      ground: 'Sàn kim loại-gạch phản xạ ánh sáng cyan/indigo',
    },
    lighting: makeIndoorLighting({
      day: { ambientTint: '#CFFAFE', ambientStrength: 0.09 },
      night: { ambientTint: '#06B6D4', ambientStrength: 0.16 },
    }),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Hiệu ứng phát sáng cyan/tím tinh tế không lấn át khuôn mặt nhân vật.'],
  }),

  // ======================== 25. TRẠM VŨ TRỤ NGOÀI KHÔNG GIAN (SPACE-STATION) ========================
  SceneReferenceSchema.parse({
    id: 'space-station',
    name: 'Trạm vũ trụ ngoài không gian',
    description: 'Khoang quan sát của trạm không gian với khung cửa kính cong toàn cảnh nhìn thẳng ra Trái Đất xanh, dải sao lấp lánh và bảng điều khiển phát sáng.',
    category: 'indoor',
    defaultTimeOfDay: 'night',
    spaceDimsM: { widthM: 10.0, depthM: 12.0, heightM: 4.2 },
    scaleAnchors: [
      { label: 'Cửa kính quan sát vũ trụ', realHeightM: 3.0 },
      { label: 'Bàn điều khiển tàu vũ trụ', realHeightM: 0.95 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1220, 'high-angle': 670 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'station-deck', label: 'Sàn boong quan sát trạm vũ trụ', minX: 110, maxX: 970, minY: 1310, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Không gian vũ trụ sâu thẳm với hàng trăm ngôi sao & tinh vân dịu',
      far: 'Hành tinh Trái Đất xanh có lớp khí quyển sáng cong dọc chân trời vũ trụ',
      mid: 'Khung sườn hợp kim khoang quan sát có đèn viền xanh dương & cam',
      near: 'Bảng điều khiển cảm ứng hai bên và đường dẫn đèn sàn tàu',
      ground: 'Sàn boong hợp kim có rãnh kỹ thuật phối cảnh và phản quang ánh sáng xanh',
    },
    lighting: makeIndoorLighting({
      day: { ambientTint: '#38BDF8', ambientStrength: 0.12 },
      night: { ambientTint: '#38BDF8', ambientStrength: 0.16 },
    }),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Phù hợp mọi chủ đề thiên văn, tương lai, khoa học vũ trụ và công nghệ.'],
  }),

  // ======================== 26. THƯ VIỆN CỔ ĐIỂN & TRI THỨC (ANCIENT-LIBRARY) ========================
  SceneReferenceSchema.parse({
    id: 'ancient-library',
    name: 'Thư viện cổ điển & tri thức',
    description: 'Thư viện gỗ cổ điển sang trọng với dãy kệ sách cao kịch trần, thang gỗ trượt, đèn bàn chụp xanh lá tỏa ánh vàng ấm và quả địa cầu cổ.',
    category: 'indoor',
    defaultTimeOfDay: 'sunset',
    spaceDimsM: { widthM: 9.0, depthM: 11.0, heightM: 5.0 },
    scaleAnchors: [
      { label: 'Kệ sách gỗ cao tầng', realHeightM: 4.2 },
      { label: 'Bàn đọc sách gỗ lớn', realHeightM: 0.78 },
      { label: 'Đèn bàn chụp xanh cổ điển', realHeightM: 0.48 },
    ],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1230, 'high-angle': 660 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [
      { id: 'library-floor', label: 'Sàn gỗ thư viện', minX: 110, maxX: 970, minY: 1310, maxY: 1520 },
    ],
    layerPlan: {
      sky: 'Cửa vòm kính cao phía sau với ánh nắng xiên hoặc đèn chùm ấm',
      far: 'Tường kệ sách gỗ gụ nhiều tầng lấp đầy gáy sách đa sắc trầm',
      mid: 'Thang gỗ trượt, khung vòm cổ điển và đèn chùm đồng tỏa sáng dịu',
      near: 'Bàn đọc sách gỗ lớn có đèn chụp xanh lá, chồng sách và quả địa cầu',
      ground: 'Sàn gỗ xương cá phối cảnh kết hợp thảm dệt cổ điển ấm áp',
    },
    lighting: makeIndoorLighting({
      day: { ambientTint: '#FEF3C7', ambientStrength: 0.12 },
      sunset: { ambientTint: '#F59E0B', ambientStrength: 0.18 },
      night: { ambientTint: '#F59E0B', ambientStrength: 0.22 },
    }),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Rất hợp cho video kể chuyện triết lý, tóm tắt sách, lịch sử và tài chính cá nhân.'],
  }),
];

/** Hồ sơ cảnh mặc định cho 7 phong cách CustomBackground (`style`) */
const CUSTOM_STYLE_REFERENCES: Record<CustomBackgroundStyle, SceneReference> = {
  room: SceneReferenceSchema.parse({
    id: 'custom-room',
    name: 'Phòng trong nhà tùy biến',
    description: 'Không gian nội thất tùy biến màu sắc với cửa sổ, tường có phào chỉ, nội thất hậu cảnh và sàn phối cảnh.',
    category: 'indoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 5.5, depthM: 6.0, heightM: 3.0 },
    scaleAnchors: [{ label: 'Cửa sổ nội thất', realHeightM: 1.4 }, { label: 'Bàn / sofa hậu cảnh', realHeightM: 0.8 }],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1220, 'high-angle': 680 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [{ id: 'room-floor', label: 'Sàn phòng', minX: 120, maxX: 960, minY: 1310, maxY: 1510 }],
    layerPlan: { sky: 'Cửa sổ nhìn ra trời', far: 'Tường chính & ánh sáng hắt', mid: 'Cửa sổ, khung tranh, kệ', near: 'Ghế/bàn đúng tỷ lệ', ground: 'Sàn gỗ/gạch phối cảnh' },
    lighting: makeIndoorLighting(),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: ['vehicle'],
    assumptions: ['Áp dụng bảng màu tùy biến từ CustomBackground.'],
  }),
  outdoor: SceneReferenceSchema.parse({
    id: 'custom-outdoor',
    name: 'Đô thị ngoài trời tùy biến',
    description: 'Không gian đô thị ngoài trời 5 lớp với dãy tòa nhà đa dạng chiều cao > 10 m, khí quyển và vỉa hè.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 16.0, depthM: 50.0, heightM: 18.0 },
    scaleAnchors: [{ label: 'Tòa nhà phố 3–5 tầng', realHeightM: 12.0 }, { label: 'Cây xanh phố', realHeightM: 6.0 }],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1240, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [{ id: 'outdoor-sidewalk', label: 'Vỉa hè', minX: 110, maxX: 970, minY: 1290, maxY: 1510 }],
    layerPlan: { sky: 'Trời gradient + mây + mặt trời/trăng', far: 'Đường chân trời cao ốc xa mờ', mid: 'Dãy tòa nhà nhiều tầng đa dạng PRNG', near: 'Cây xanh, cột đèn, biển hiệu', ground: 'Vỉa hè lát gạch & đường có vạch' },
    lighting: makeOutdoorLighting(),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Các tòa nhà hậu cảnh luôn cao hơn nhân vật theo đúng phối cảnh.'],
  }),
  nature: SceneReferenceSchema.parse({
    id: 'custom-nature',
    name: 'Thiên nhiên đồi núi tùy biến',
    description: 'Phong cảnh đồi núi nhiều tầng khí quyển, hàng cây trưởng thành cao 6–8 m và lối đi cỏ.',
    category: 'outdoor',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 30.0, depthM: 100.0, heightM: 25.0 },
    scaleAnchors: [{ label: 'Cây trưởng thành', realHeightM: 7.0 }, { label: 'Bụi cỏ ven đường', realHeightM: 0.6 }],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1220, 'high-angle': 640 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [{ id: 'nature-trail', label: 'Lối mòn cỏ xanh', minX: 100, maxX: 980, minY: 1300, maxY: 1520 }],
    layerPlan: { sky: 'Bầu trời rộng, mây tầng, quầng sáng', far: '2–3 lớp núi nhạt dần theo khí quyển', mid: 'Rừng cây thông/cây tán rộng trung cảnh', near: 'Cây lớn có thân gốc đúng tỷ lệ (cao hơn hẳn người)', ground: 'Thảm cỏ & lối mòn đất phối cảnh' },
    lighting: makeOutdoorLighting(),
    recommendedAngles: ['eye-level', 'low-angle', 'high-angle'],
    recommendedShotSizes: ['establishing', 'wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Cây xanh gần cao tối thiểu 5–7 m (vượt hẳn nhân vật 1,7 m).'],
  }),
  studio: SceneReferenceSchema.parse({
    id: 'custom-studio',
    name: 'Trường quay / Studio tùy biến',
    description: 'Phông trường quay có đèn nền mềm, lưới nhẹ và mặt sàn phẳng có bóng tiếp đất.',
    category: 'studio',
    defaultTimeOfDay: 'night',
    spaceDimsM: { widthM: 8.0, depthM: 10.0, heightM: 4.5 },
    scaleAnchors: [{ label: 'Phông trường quay', realHeightM: 3.5 }],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1210, 'high-angle': 660 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [{ id: 'studio-floor', label: 'Sàn studio', minX: 100, maxX: 980, minY: 1300, maxY: 1520 }],
    layerPlan: { sky: 'Phông gradient đèn hậu trường', far: 'Lưới mờ & vầng sáng spotlight', mid: 'Khung trang trí vùng an toàn', near: 'Vệt phản quang mép sàn', ground: 'Sàn studio phối cảnh' },
    lighting: makeIndoorLighting(),
    recommendedAngles: ['eye-level', 'top-down'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Phù hợp giải thích & thuyết trình.'],
  }),
  tech: SceneReferenceSchema.parse({
    id: 'custom-tech',
    name: 'Công nghệ / Khoa học tùy biến',
    description: 'Không gian kỹ thuật số có lưới tọa độ, đường mạch phát sáng nhẹ và mặt sàn công nghệ.',
    category: 'studio',
    defaultTimeOfDay: 'night',
    spaceDimsM: { widthM: 10.0, depthM: 12.0, heightM: 4.5 },
    scaleAnchors: [{ label: 'Bảng kỹ thuật số', realHeightM: 3.5 }],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1210, 'high-angle': 660 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [{ id: 'tech-floor', label: 'Sàn kỹ thuật', minX: 100, maxX: 980, minY: 1300, maxY: 1520 }],
    layerPlan: { sky: 'Nền công nghệ sâu', far: 'Mạch điện và hào quang trung tâm', mid: 'Lưới tọa độ & khung HUD kỹ thuật', near: 'Tia sáng mép sàn', ground: 'Sàn lưới phối cảnh' },
    lighting: makeIndoorLighting({ night: { ambientTint: '#38BDF8', ambientStrength: 0.12 } }),
    recommendedAngles: ['eye-level', 'top-down'],
    recommendedShotSizes: ['wide', 'medium'],
    forbiddenPropCategories: [],
    assumptions: ['Giữ không gian trung tâm thoáng cho sơ đồ & số liệu.'],
  }),
  space: SceneReferenceSchema.parse({
    id: 'custom-space',
    name: 'Vũ trụ sâu thẳm',
    description: 'Không gian vũ trụ có tinh vân nhiều lớp, sao lấp lánh đa tầng chiều sâu và đường quỹ đạo thiên văn.',
    category: 'abstract',
    defaultTimeOfDay: 'night',
    spaceDimsM: { widthM: 100, depthM: 1000, heightM: 100 },
    scaleAnchors: [{ label: 'Khung thiên văn phi tỷ lệ', realHeightM: 10 }],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1100, 'high-angle': 750 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [{ id: 'space-plane', label: 'Vùng thuyết minh vũ trụ', minX: 100, maxX: 980, minY: 1180, maxY: 1520 }],
    layerPlan: { sky: 'Nền sâu vũ trụ gradient 3 tầng', far: 'Tinh vân đa sắc + dải Ngân Hà mờ', mid: 'Sao xa + quỹ đạo hành tinh', near: 'Sao gần sáng rõ + bụi sao chuyển động', ground: 'Không có mặt đất cứng (trừu tượng)' },
    lighting: makeOutdoorLighting({ night: { ambientTint: '#38BDF8', ambientStrength: 0.14, shadowAlpha: 0.12 } }),
    recommendedAngles: ['eye-level', 'top-down'],
    recommendedShotSizes: ['establishing', 'wide'],
    forbiddenPropCategories: [],
    assumptions: ['Cảnh vũ trụ thuộc nhóm abstract nên không áp ràng buộc đứng trên mặt đất cho hành tinh.'],
  }),
  minimal: SceneReferenceSchema.parse({
    id: 'custom-minimal',
    name: 'Tối giản hiện đại',
    description: 'Phông tối giản gradient mềm, điểm nhấn hình học nhẹ nhàng và sàn phối cảnh thoáng.',
    category: 'abstract',
    defaultTimeOfDay: 'day',
    spaceDimsM: { widthM: 8.0, depthM: 10.0, heightM: 4.0 },
    scaleAnchors: [{ label: 'Phông tối giản', realHeightM: 3.2 }],
    horizonByAngle: { 'eye-level': 973, 'low-angle': 1210, 'high-angle': 660 },
    vanishingPoint: { xRatio: 0.5 },
    standZones: [{ id: 'minimal-floor', label: 'Sàn tối giản', minX: 100, maxX: 980, minY: 1300, maxY: 1520 }],
    layerPlan: { sky: 'Gradient mềm 3 dải', far: 'Vòng tròn ánh sáng dịu hậu cảnh', mid: 'Khung tối giản mảnh', near: 'Ánh sáng viền tinh tế', ground: 'Mặt phẳng sàn nhẹ có bóng đổ tiếp đất' },
    lighting: makeIndoorLighting(),
    recommendedAngles: ['eye-level', 'high-angle'],
    recommendedShotSizes: ['wide', 'medium', 'close-up'],
    forbiddenPropCategories: [],
    assumptions: ['Phù hợp thuyết trình & minh họa tối giản.'],
  }),
};

export const SCENE_REFERENCE_MAP: ReadonlyMap<string, SceneReference> = new Map(
  RAW_SCENE_REFERENCES.map((ref) => [ref.id, ref]),
);

export const ALL_SCENE_REFERENCES: readonly SceneReference[] = RAW_SCENE_REFERENCES;

/**
 * Tra hồ sơ cảnh (SceneReference) cho bất kỳ backgroundId / CustomBackground nào.
 * Luôn trả về hồ sơ hợp lệ (tất định 100%).
 */
export function getSceneReference(backgroundId: string, customBg?: CustomBackground): SceneReference {
  if (customBg) {
    const base = CUSTOM_STYLE_REFERENCES[customBg.style] ?? CUSTOM_STYLE_REFERENCES.room;
    return {
      ...base,
      id: customBg.id ?? backgroundId,
      name: customBg.label ?? base.name,
      defaultTimeOfDay: customBg.timeOfDay ?? base.defaultTimeOfDay,
    };
  }
  const exact = SCENE_REFERENCE_MAP.get(backgroundId);
  if (exact) return exact;
  return CUSTOM_STYLE_REFERENCES.outdoor;
}

/** Lấy hồ sơ ánh sáng theo thời điểm cho một cảnh */
export function getSceneLightingProfile(
  ref: SceneReference,
  timeOfDay?: TimeOfDay,
): { timeOfDay: TimeOfDay; profile: LightingProfile } {
  const effectiveTime: TimeOfDay = timeOfDay ?? ref.defaultTimeOfDay;
  return {
    timeOfDay: effectiveTime,
    profile: ref.lighting[effectiveTime],
  };
}
