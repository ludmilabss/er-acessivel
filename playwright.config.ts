import { defineConfig, devices } from '@playwright/test';

/**
 * Testes em navegador de verdade (camada 2): roda o build de produção nos três motores.
 * WebKit é o motor do Safari. Os testes em jsdom continuam no Vitest (npm test).
 */
const PORT = 4173;
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'tests/navegador',
  fullyParallel: true,
  forbidOnly: CI,
  // Sem novas tentativas: um teste de foco que falha às vezes é um problema a investigar.
  retries: 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'pt-BR',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
});
