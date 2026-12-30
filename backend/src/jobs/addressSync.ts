import { NextFunction, Request, Response } from 'express';
import { syncAddresses } from '../services/addresses/sync.js';
import { inBackground } from '../utils/background.js';

const INTERVAL_MS = 10 * 60 * 1000;

let started = false;
let running: Promise<void> | null = null;
let again = false;

/** One pass at a time; a change during a pass gets one more pass after it. */
const run = (): void => {
  if (running) {
    again = true;
    return;
  }
  running = syncAddresses().finally(() => {
    running = null;
    if (again) {
      again = false;
      run();
    }
  });
  inBackground(running, 'Address sync failed');
};

/**
 * For the routes that can rename, publish, hide or delete a record: brings the
 * addresses up to date once the change is answered.
 */
export function refreshAddresses(req: Request, res: Response, next: NextFunction): void {
  if (started && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    res.on('finish', () => { if (res.statusCode < 400) run(); });
  }
  next();
}

/** Fills in missing addresses now, then keeps them in step with the records. */
export function startAddressSync(): void {
  started = true;
  run();
  // A change made past the API, or missed by a restart.
  setInterval(run, INTERVAL_MS).unref();
}
