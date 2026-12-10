import { defineConfig, devices } from '@playwright/test';

const baseURL = `http://127.0.0.1:4173${process.env.PAGES_BASE_PATH ?? ''}/`;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL, launchOptions: { executablePath } },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
  webServer: {
    command:
      'pnpm --filter @nobles-and-knaves/web... build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
  },
});
