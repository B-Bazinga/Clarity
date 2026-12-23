import { defineConfig, devices } from '@playwright/test'
import { browserPath } from './scripts/browser.mjs'

// Runs against the finished build, served the way Vercel serves it: npm run build, then npm run test:e2e
const executablePath = browserPath()
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 3,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4300', launchOptions: { executablePath }, permissions: ['clipboard-read', 'clipboard-write'], colorScheme: 'light' },
  webServer: { command: 'node scripts/serve.mjs', url: 'http://localhost:4300/boards', reuseExistingServer: true },
  projects: [
    { name: 'desktop', testIgnore: /phone/, use: { viewport: { width: 1440, height: 900 } } },
    { name: 'phone', testMatch: /phone/, use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
})
