import { Router } from 'express';
import { answerByLink, getLinkPage } from '../controllers/attendanceController.js';

const router = Router();

// The player's side of a personal attendance link: no account, the link's token
// is the credential and it opens that one player's answers. The manager's side
// is in teamEvents.ts.
router.get('/:token', getLinkPage);
router.put('/:token/events/:eventId', answerByLink);

export default router;
