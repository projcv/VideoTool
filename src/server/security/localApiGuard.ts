import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface LocalApiGuardOptions {
  sessionToken?: string;
  enforceToken?: boolean;
  enforceOrigin?: boolean;
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

function isLoopbackHostname(hostOrOrigin: string): boolean {
  try {
    const parsed = hostOrOrigin.includes('://')
      ? new URL(hostOrOrigin)
      : new URL(`http://${hostOrOrigin}`);
    return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function safeTokenEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Token phiên ngẫu nhiên sinh một lần mỗi lần khởi động server (không lưu localStorage).
 */
export const SERVER_SESSION_TOKEN =
  process.env.LOCAL_API_SESSION_TOKEN?.trim() || randomBytes(32).toString('hex');

export function isLocalTokenEnforcementEnabled(): boolean {
  if (process.env.LOCAL_API_ENFORCE_TOKEN === '1') return true;
  if (process.env.LOCAL_API_ENFORCE_TOKEN === '0') return false;
  // Tự động bật bảo vệ token ở bản chạy cục bộ thương mại (production không chạy trên Cloud Run)
  return (
    process.env.NODE_ENV === 'production' &&
    !process.env.K_SERVICE &&
    !process.env.CLOUD_RUN_JOB
  );
}

/**
 * Middleware khóa backend local:
 * - Chống DNS rebinding bằng cách kiểm tra Host & Origin khi chạy loopback thương mại
 * - Xác thực token phiên ngẫu nhiên (`X-Session-Token`, `Authorization: Bearer`, hoặc `?st=` cho thẻ <audio>/<img>)
 */
export function createLocalApiGuard(options: LocalApiGuardOptions = {}) {
  const expectedToken = options.sessionToken ?? SERVER_SESSION_TOKEN;

  return function localApiGuard(req: Request, res: Response, next: NextFunction): void {
    const enforceToken = options.enforceToken ?? isLocalTokenEnforcementEnabled();
    const enforceOrigin = options.enforceOrigin ?? enforceToken;

    const fullPath = `${req.baseUrl || ''}${req.path || ''}`;
    if (fullPath === '/api/health') {
      next();
      return;
    }

    if (enforceOrigin) {
      const hostHeader = req.headers.host;
      if (hostHeader && !isLoopbackHostname(hostHeader)) {
        res.status(403).json({
          code: 'INVALID_HOST',
          message: 'Yêu cầu tới API cục bộ bị từ chối do Host không hợp lệ.',
        });
        return;
      }

      const originHeader = req.headers.origin;
      if (originHeader && !isLoopbackHostname(originHeader)) {
        res.status(403).json({
          code: 'INVALID_ORIGIN',
          message: 'Yêu cầu tới API cục bộ bị từ chối do Origin không được phép.',
        });
        return;
      }
    }

    if (!enforceToken) {
      next();
      return;
    }

    const headerToken =
      typeof req.headers['x-session-token'] === 'string'
        ? req.headers['x-session-token'].trim()
        : '';
    const authHeader =
      typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const queryToken = typeof req.query.st === 'string' ? req.query.st.trim() : '';

    const candidate = headerToken || bearerToken || queryToken;
    if (!candidate || !safeTokenEquals(candidate, expectedToken)) {
      res.status(401).json({
        code: 'SESSION_TOKEN_REQUIRED',
        message: 'Thiếu hoặc sai mã phiên làm việc cục bộ.',
      });
      return;
    }

    next();
  };
}
