import { defineConfig } from '@playwright/test';

// Runs against the Compose application (nginx → Fastify → PostgreSQL).
// Start it first: docker compose up --build --wait
export default defineConfig({
  testDir: './tests/live',
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: process.env.BASE_URL || 'http://127.0.0.1:8083/', trace: 'retain-on-failure' },
  projects: [{ name: 'desktop', use: { viewport: { width: 1440, height: 900 } } }],
});
