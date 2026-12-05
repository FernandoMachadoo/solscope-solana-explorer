import { defineConfig, devices } from '@playwright/test';

const FRONTEND = 'http://localhost:4201';

export default defineConfig({
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  expect: { timeout: 10_000 },
  use: {
    ...devices['Desktop Chrome'],
    baseURL: FRONTEND,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    colorScheme: 'dark',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'e2e', testDir: 'tests' },
    // Fora do `npm test` de propósito: reescreve as imagens versionadas em docs/
    { name: 'capturas', testDir: 'capturas', testMatch: '**/*.spec.ts', fullyParallel: false },
  ],
  webServer: [
    {
      command: 'npm run api',
      url: 'http://localhost:3101/health',
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: 'node node_modules/@angular/cli/bin/ng.js serve --port 4201',
      cwd: '../frontend',
      url: FRONTEND,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
