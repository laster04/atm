import prisma, { connectionOptions } from '../config/database.js';

afterAll(() => prisma.$disconnect());

describe('the database connection', () => {
  const ssl = (address: string) => connectionOptions(address).ssl;

  it('is encrypted over the internet, whatever certificate the host has', () => {
    expect(ssl('postgresql://u:p@db.example.com:5432/app')).toEqual({ rejectUnauthorized: false });
    expect(ssl('postgresql://u:p@db.example.com:5432/app?sslmode=require')).toEqual({ rejectUnauthorized: false });
  });

  it('is plain on a private network, unless the address asks otherwise', () => {
    expect(ssl('postgresql://u:p@localhost:5432/app?schema=public')).toBe(false);
    expect(ssl('postgresql://u:p@db:5432/app')).toBe(false);
    expect(ssl('postgresql://u:p@postgres.railway.internal:5432/app')).toBe(false);
    expect(ssl('postgresql://u:p@postgres.railway.internal:5432/app?sslmode=require')).toEqual({ rejectUnauthorized: false });
    expect(ssl('postgresql://u:p@db.example.com:5432/app?sslmode=disable')).toBe(false);
  });

  it('keeps the password as it was written and takes sslmode out of the address', () => {
    expect(connectionOptions('postgresql://u:a%40b%2Fc@db.example.com:5432/app?sslmode=require').connectionString)
      .toBe('postgresql://u:a%40b%2Fc@db.example.com:5432/app');
  });
});
