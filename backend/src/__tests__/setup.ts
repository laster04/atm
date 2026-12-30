import dotenv from 'dotenv';
dotenv.config({ path: '.env.test', quiet: true });

// Set test environment
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key';
