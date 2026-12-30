import { Response } from 'express';
import { AuthRequest } from '../types/index.js';
import { resolveAddress } from '../services/addresses/resolve.js';

/**
 * GET /api/addresses/resolve?path=/teams/raketaci -> { kind, id, path }
 *
 * The code tells the web server a missing record from an API too old to know
 * this route.
 */
export const resolve = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { path } = req.query;
    const found = typeof path === 'string' && path.length <= 500 ? await resolveAddress(path, req.user) : null;
    if (!found) {
      res.status(404).json({ error: 'Nothing at this address', code: 'ADDRESS_NOT_FOUND' });
      return;
    }
    res.json(found);
  } catch (error) {
    console.error('Resolve address error:', error);
    res.status(500).json({ error: 'Failed to resolve the address' });
  }
};
