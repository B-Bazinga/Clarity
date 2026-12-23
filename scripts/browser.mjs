// Uses Playwright's own browser when it is installed, else the newest one of an
// earlier Playwright that is already on this computer, so nothing is downloaded.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
export function browserPath() {
  if (fs.existsSync(chromium.executablePath())) return undefined
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? path.join(os.homedir(), { win32: 'AppData/Local/ms-playwright', darwin: 'Library/Caches/ms-playwright' }[process.platform] ?? '.cache/ms-playwright')
  if (!fs.existsSync(root)) return undefined
  for (const d of fs.readdirSync(root).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) for (const f of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing']) if (fs.existsSync(path.join(root, d, f))) return path.join(root, d, f)
  return undefined
}
