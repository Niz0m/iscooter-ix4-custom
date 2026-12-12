// Tests de bout en bout (e2e/) : l'appli dans un vrai Chrome, en mode démo (aucune trottinette, aucun Bluetooth).
import { defineConfig, devices } from '@playwright/test';

const PORT = 8090;
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    // En local : le Chrome déjà installé (pas de téléchargement) ; en CI : le Chromium de Playwright.
    channel: process.env.CI ? undefined : 'chrome',
    locale: 'fr-FR',
    serviceWorkers: 'allow',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: process.env.CI ? undefined : 'chrome' } },
    { name: 'paysage', use: { ...devices['Pixel 7 landscape'], channel: process.env.CI ? undefined : 'chrome' } },
  ],
  webServer: {
    command: `${process.platform === 'win32' ? 'python' : 'python3'} outils/serveur.py ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore', stderr: 'pipe',
  },
});
