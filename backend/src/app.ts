import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';

import authRoutes from './routes/auth.js';
import leagueRoutes from './routes/leagues.js';
import seasonRoutes from './routes/seasons.js';
import teamRoutes from './routes/teams.js';
import playerRoutes from './routes/players.js';
import gameRoutes from './routes/games.js';
import gameStatisticRoutes from './routes/gameStatistics.js';
import teamEventRoutes from './routes/teamEvents.js';
import tournamentRoutes from './routes/tournaments.js';
import searchRoutes from './routes/search.js';
import contactRoutes from './routes/contact.js';
import inviteRoutes from './routes/invites.js';
import registrationRoutes from './routes/registrations.js';
import adminRoutes from './routes/admin.js';
import billingRoutes from './routes/billing.js';
import fileRoutes from './routes/files.js';
import embedRoutes from './routes/embed.js';
import scorerRoutes from './routes/scorer.js';
import attendanceRoutes from './routes/attendance.js';
import addressRoutes from './routes/addresses.js';
import { refreshAddresses } from './jobs/addressSync.js';
import { serveLocalUploads } from './controllers/fileController.js';
import { getSitemap } from './controllers/sitemapController.js';

/**
 * The whole HTTP app: middleware, every route, the error handler. index.ts only
 * starts it listening, so the server and the tests run the same app. They used
 * to mount routes separately, and the server silently lost /api/events.
 */
const app = express();

// What runs here is nobody's business, the answers are read only as the type
// they carry, and browsers come back over HTTPS only.
app.disable('x-powered-by');
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  next();
});

// Behind a reverse proxy, req.ip is the proxy's address unless Express is told
// to trust it - and the contact form's rate limit would then lump every visitor
// together. On Railway leave it unset: utils/clientIp reads X-Real-IP there.
// TRUST_PROXY takes Express's own values: "true", a hop count, or a
// list of addresses.
if (process.env.TRUST_PROXY) {
  const value = process.env.TRUST_PROXY;
  app.set('trust proxy', value === 'true' ? true : /^\d+$/.test(value) ? Number(value) : value);
}

// CORS configuration - set CORS_ORIGIN to a comma-separated list of allowed origins
// e.g. CORS_ORIGIN=http://www.example.com,https://www.example.com
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(o => o.trim())
  : null;

app.use(cors({
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Allow requests with no origin (server-to-server, curl, etc.)
    if (!origin) {
      callback(null, true);
      return;
    }
    // If no allowed origins configured, allow all
    if (!allowedOrigins) {
      callback(null, true);
      return;
    }
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn(`CORS blocked origin: ${origin}`);
      callback(null, false);
    }
  },
  credentials: true,
}));
app.use(express.json());
// A request without a body has none at all since Express 5; the controllers
// read their fields from it and answer what is missing.
app.use((req: Request, _res: Response, next: NextFunction) => {
  req.body ??= {};
  next();
});

// Whatever these change may change who has which public address.
app.use(['leagues', 'seasons', 'teams', 'tournaments', 'registrations', 'billing', 'admin'].map((name) => `/api/${name}`), refreshAddresses);

app.use('/api/auth', authRoutes);
app.use('/api/leagues', leagueRoutes);
app.use('/api/seasons', seasonRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/players', playerRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/game-statistics', gameStatisticRoutes);
app.use('/api/events', teamEventRoutes);
app.use('/api/tournaments', tournamentRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/invites', inviteRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/embed', embedRoutes);
app.use('/api/scorer', scorerRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/addresses', addressRoutes);
// The local storage driver's public files; R2 serves its own in production.
app.use('/api/uploads', serveLocalUploads);

// Proxied by the frontend server as /sitemap-data.xml on the public domain.
app.get('/api/sitemap.xml', getSitemap);

app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

export default app;
