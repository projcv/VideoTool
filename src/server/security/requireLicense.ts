import type { NextFunction, Request, Response } from 'express';
import { licenseManager, type LicenseManager } from '../license/licenseManager';

const PUBLIC_API_PATHS: readonly RegExp[] = [
  /^\/api\/health$/,
  /^\/api\/system\/capabilities$/,
  /^\/api\/license(\/|$)/,
];

interface FeatureRule {
  pattern: RegExp;
  feature: string;
}

const FEATURE_RULES: readonly FeatureRule[] = [
  { pattern: /^\/api\/ai(\/|$)/, feature: 'ai-script' },
  { pattern: /^\/api\/script(\/|$)/, feature: 'ai-script' },
  { pattern: /^\/api\/local-tts(\/|$)/, feature: 'tts' },
  { pattern: /^\/api\/projects\/[^/]+\/tts(\/|$)/, feature: 'tts' },
  { pattern: /^\/api\/projects\/[^/]+\/export\/remotion(\/|$)/, feature: 'video-render' },
  { pattern: /^\/api\/projects\/[^/]+\/export(\/|$)/, feature: 'export-mp4' },
  { pattern: /^\/api\/render(\/|$)/, feature: 'video-render' },
  { pattern: /^\/api\/export(\/|$)/, feature: 'export-mp4' },
];

export function resolveRequiredFeatureForPath(fullPath: string): string | null {
  for (const rule of FEATURE_RULES) {
    if (rule.pattern.test(fullPath)) {
      return rule.feature;
    }
  }
  return null;
}

/**
 * Middleware cổng kiểm tra bản quyền theo nguyên tắc DENY-BY-DEFAULT:
 * - Chỉ các đường dẫn trong PUBLIC_API_PATHS được bỏ qua.
 * - Mọi route còn lại (kể cả route mới thêm chưa liệt kê trong FEATURE_RULES) đều bắt buộc có lease hợp lệ khi enforcement = 'required'.
 * - Nếu route thuộc tính năng cụ thể, lease phải chứa feature tương ứng trong `feat`.
 */
export function createRequireLicenseMiddleware(manager: LicenseManager = licenseManager) {
  return async function requireLicense(req: Request, res: Response, next: NextFunction): Promise<void> {
    const fullPath = `${req.baseUrl || ''}${req.path || ''}`;

    if (PUBLIC_API_PATHS.some((rx) => rx.test(fullPath))) {
      next();
      return;
    }

    if (manager.getEnforcementMode() !== 'required') {
      next();
      return;
    }

    const lease = await manager.getVerifiedLease();
    if (!lease) {
      const snapshot = await manager.getStatusSnapshot();
      res.status(403).json({
        code: snapshot.clockRollbackDetected ? 'CLOCK_ROLLBACK' : 'LICENSE_REQUIRED',
        message:
          snapshot.lastMessage ||
          'Vui lòng kích hoạt bản quyền Cartoon Studio để sử dụng tính năng này.',
      });
      return;
    }

    const requiredFeature = resolveRequiredFeatureForPath(fullPath);
    if (requiredFeature && !lease.feat.includes(requiredFeature)) {
      res.status(403).json({
        code: 'FEATURE_NOT_LICENSED',
        feature: requiredFeature,
        message: `Gói bản quyền hiện tại chưa bao gồm tính năng "${requiredFeature}".`,
      });
      return;
    }

    next();
  };
}

/**
 * Hàm bọc deny-by-default dùng chung cho service nội bộ hoặc IPC handler khi đóng gói Electron:
 * `ipcMain.handle('render:start', guardAction('video-render', startRender))`
 */
export function guardAction<TArgs extends unknown[], TResult>(
  feature: string | null,
  fn: (...args: TArgs) => Promise<TResult> | TResult,
  manager: LicenseManager = licenseManager,
): (...args: TArgs) => Promise<TResult> {
  return async (...args: TArgs): Promise<TResult> => {
    if (manager.getEnforcementMode() === 'required') {
      const lease = await manager.getVerifiedLease();
      if (!lease) {
        throw new Error('LICENSE_REQUIRED: Chưa có bản quyền hợp lệ cho thao tác này.');
      }
      if (feature && !lease.feat.includes(feature)) {
        throw new Error(`FEATURE_NOT_LICENSED: Gói bản quyền không bao gồm tính năng "${feature}".`);
      }
    }
    return fn(...args);
  };
}
