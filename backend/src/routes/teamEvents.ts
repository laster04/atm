import { Router } from 'express';
import {
  getEventsByTeam,
  createEvent,
  updateEvent,
  deleteEvent,
  setAttendance,
  getMyEvents
} from '../controllers/teamEventController.js';
import {
  getEvent,
  getEventByGame,
  getTeamLinks,
  getTeamOverview,
  resetPlayerLink,
  setPaid,
  setPlayerPaymentType
} from '../controllers/attendanceController.js';
import { authenticate } from '../middleware/auth.js';
import { requirePlayerAccess, requireTeamAccess, requireTeamEventAccess } from '../middleware/access.js';

const router = Router();

// Registered before '/:id' so it is not swallowed as an event id.
router.get('/mine', authenticate, getMyEvents);

// Not public: the controller lets a manager see every answer and a player on
// the team see only their own.
router.get('/team/:teamId', authenticate, getEventsByTeam);
router.post('/team/:teamId', authenticate, requireTeamAccess('teamId'), createEvent);
router.get('/team/:teamId/game/:gameId', authenticate, requireTeamAccess('teamId'), getEventByGame);
router.get('/team/:teamId/overview', authenticate, requireTeamAccess('teamId'), getTeamOverview);
// A POST because the first call makes the links.
router.post('/team/:teamId/links', authenticate, requireTeamAccess('teamId'), getTeamLinks);

router.post('/players/:playerId/link', authenticate, requirePlayerAccess('playerId'), resetPlayerLink);
// Payments are for the team's own manager; the controller checks that.
router.put('/players/:playerId/payment-type', authenticate, setPlayerPaymentType);
router.put('/:id/payments/:playerId', authenticate, setPaid);

router.get('/:id', authenticate, requireTeamEventAccess(), getEvent);
router.put('/:id', authenticate, requireTeamEventAccess(), updateEvent);
router.delete('/:id', authenticate, requireTeamEventAccess(), deleteEvent);

// Answering is checked inside the controller: a manager may answer for anyone on
// the team, a linked player only for themselves.
router.put('/:id/attendance/:playerId', authenticate, setAttendance);

export default router;
