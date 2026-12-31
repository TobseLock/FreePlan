import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 50000,
  fullyParallel: true,
  workers: 3,
  use: { actionTimeout: 6000, viewport: { width: 1366, height: 768 } },
});
