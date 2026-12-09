import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3000', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  webServer: process.env.PCFLIP_RUNNING === 'true' ? undefined : {
    command: 'npm run start',
    url: 'http://localhost:3000/connexion',
    reuseExistingServer: !process.env.CI,
    env: { ALLOW_SIGNUP: 'true', PCFLIP_INSECURE_LOCAL: 'true' },
  },
});
