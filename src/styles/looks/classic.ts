import { StylePackManifestSchema } from '../../shared/schemas';
import type { LookAdapter } from '../types';

export const CLASSIC_LOOK_MANIFEST = StylePackManifestSchema.parse({
  id: 'classic',
  kind: 'look',
  name: 'Cổ điển (Cartoon Studio)',
  description:
    'Phong cách hoạt hình 2D vector mặc định của Cartoon Studio — giữ nguyên 100% hình ảnh, màu sắc và hiệu năng bản v3.1.',
  slot: 'exclusive',
  sceneTypes: ['story', 'explainer', 'data', 'title', 'transition'],
  conflictsWith: [],
  pairsWellWith: ['camera-static-clean', 'caption-bold-outline', 'music-lofi-daily'],
  requires: [],
  limitations: [],
  params: {
    postFilterPasses: 0,
  },
  preview: {
    accentHex: '#38BDF8',
    sampleBackgroundId: 'living-room',
    badge: 'Mặc định',
  },
  license: {
    spdx: 'INTERNAL',
    attribution: 'Cartoon Studio (RenderVideoTool) built-in default look',
  },
});

/**
 * Gói Look mặc định bất biến:
 * - Không áp filter (0 pass), không can thiệp hàm vẽ.
 * - Đảm bảo mọi kịch bản v3.1 ra đúng 100% khung hình gốc.
 */
export const CLASSIC_LOOK_ADAPTER: LookAdapter = {
  manifest: CLASSIC_LOOK_MANIFEST,
  tier: 0,
  defaultCaptionStyle: 'bold-outline',
  defaultInterLookTransition: 'fade',
};
