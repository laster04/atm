import request from 'supertest';
import app from '../app.js';

describe('Health Check', () => {
  it('GET /api/health should return status ok', async () => {
    const response = await request(app)
      .get('/api/health')
      .expect('Content-Type', /json/)
      .expect(200);

    expect(response.body).toHaveProperty('status', 'ok');
    expect(response.body).toHaveProperty('timestamp');
  });
});

describe('Security headers', () => {
  it('are on every answer, errors included', async () => {
    for (const path of ['/api/health', '/api/unknown-route']) {
      const { headers } = await request(app).get(path);
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['strict-transport-security']).toBe('max-age=31536000');
      expect(headers).not.toHaveProperty('x-powered-by');
    }
  });
});

describe('404 Handling', () => {
  it('should return 404 for unknown routes', async () => {
    const response = await request(app)
      .get('/api/unknown-route')
      .expect(404);
  });
});
