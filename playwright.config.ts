import { defineConfig } from '@playwright/test';

// Eine Planung startet selbst mehrere Worker. Auf dem Windows-Runner konkurrieren
// sonst mehrere Browser mit den Planern um die wenigen verfügbaren Kerne.
const windowsCI = !!process.env.CI && process.platform === 'win32';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 50000,
  fullyParallel: true,
  workers: windowsCI ? 1 : 3,
  use: { actionTimeout: windowsCI ? 15000 : 6000, viewport: { width: 1366, height: 768 } },
});
