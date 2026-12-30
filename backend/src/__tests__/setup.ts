import dotenv from 'dotenv';
import { backgroundDone } from '../utils/background.js';
dotenv.config({ path: '.env.test', quiet: true });

// Set test environment
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key';

// Work a test left running must end before Jest closes the file under it.
afterAll(backgroundDone);
