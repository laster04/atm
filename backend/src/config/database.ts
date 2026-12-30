import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Read here as well as in index.ts: the address is needed as soon as this file
// is imported, which is before index.ts gets to run anything.
dotenv.config({ quiet: true });

/**
 * The connection as Prisma's own engine used to make it. The pg driver under
 * Prisma 7 differs in two ways that matter here:
 * - it only encrypts when told to, and then insists on a certificate it can
 *   verify, which a hosted database with its own certificate does not have;
 * - it waits for a free connection for ever and closes idle ones after 10 s.
 */
export const connectionOptions = (address: string) => {
  const url = new URL(address);
  const mode = url.searchParams.get('sslmode');
  // The driver would let sslmode in the address overrule `ssl` below.
  url.searchParams.delete('sslmode');
  const { hostname } = url;
  const privateNetwork = !hostname.includes('.') || hostname === '127.0.0.1' || hostname.endsWith('.internal');
  const encrypted = mode ? mode !== 'disable' : !privateNetwork;
  return {
    connectionString: url.toString(),
    ssl: encrypted ? { rejectUnauthorized: false } : false,
    max: 10,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 300_000,
    // An unused connection must not keep a finished script or test run alive.
    allowExitOnIdle: true,
  };
};

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

// A team's chat link lets whoever holds it join the group, and team rows are
// returned whole by many public endpoints. Omitting it here means it only
// leaves the database where a query asks for it by name.
const prisma = new PrismaClient({
  adapter: new PrismaPg(connectionOptions(process.env.DATABASE_URL)),
  omit: { team: { chatUrl: true } },
});

export default prisma;

/** The client or a transaction opened on it, for helpers that accept either. */
export type DbClient = Omit<typeof prisma, '$connect' | '$disconnect' | '$on' | '$transaction' | '$extends'>;
