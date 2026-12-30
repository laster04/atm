import dotenv from 'dotenv';
import app from './app.js';
import { startVatCheckRetry } from './jobs/vatCheckRetry.js';
import { startFileSweep } from './jobs/fileSweep.js';
import { startClaimDeadline } from './jobs/claimDeadline.js';
import { startAddressSync } from './jobs/addressSync.js';

dotenv.config({ quiet: true });

const PORT = process.env.PORT || 3001;

app.listen(PORT, (error) => {
  // Express 5 reports a taken port here instead of stopping.
  if (error) throw error;
  console.log(`Server running on port ${PORT}`);
  startVatCheckRetry();
});

startFileSweep();
startClaimDeadline();
startAddressSync();
