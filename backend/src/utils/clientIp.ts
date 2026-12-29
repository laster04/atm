import { isIP } from 'node:net';
import type { Request } from 'express';

/**
 * The visitor's address, for limits counted per visitor.
 *
 * On Railway the connection comes from Railway's own proxy, so `req.ip` would
 * lump visitors together. Its edge writes the real address into X-Real-IP and
 * drops one the caller sends. Anywhere else that header is whatever the caller
 * typed, so it is read only there; RAILWAY_PROJECT_ID is set by Railway itself.
 */
export const clientIp = (req: Pick<Request, 'headers' | 'ip'>): string => {
  if (process.env.RAILWAY_PROJECT_ID) {
    const real = req.headers['x-real-ip'];
    if (typeof real === 'string' && isIP(real.trim())) return real.trim();
  }
  return req.ip ?? 'unknown';
};
