import { Router } from 'express';
import { resolve } from '../controllers/addressController.js';
import { optionalAuth } from '../middleware/auth.js';

const router = Router();

// Public: what a viewer may open is decided in services/addresses/resolve.ts.
router.get('/resolve', optionalAuth, resolve);

export default router;
