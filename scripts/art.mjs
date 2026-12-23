// Pictures that need a browser: the app icons, and the editor shown on the front page.
// Start the app first, then: node scripts/art.mjs http://localhost:3000
import fs from 'node:fs'
import { chromium } from '@playwright/test'
import { browserPath } from './browser.mjs'
const base = process.argv[2] ?? 'http://localhost:3000'
const browser = await chromium.launch({ executablePath: browserPath() })
const icon = async (svg, size, out, pad = 0) => { const p = await browser.newPage({ viewport: { width: size, height: size } }); await p.setContent(`<style>*{margin:0}body{background:${pad ? '#CBE6EE' : 'transparent'}}img{display:block;width:${size - pad * 2}px;margin:${pad}px}</style><img src="data:image/svg+xml;base64,${fs.readFileSync(`public/icons/${svg}`).toString('base64')}">`); await p.screenshot({ path: `public/icons/${out}`, omitBackground: true }); await p.close() }
await icon('icon.svg', 192, 'icon-192.png'); await icon('icon.svg', 512, 'icon-512.png'); await icon('icon-square.svg', 512, 'icon-maskable.png', 40); await icon('icon-square.svg', 180, 'apple-touch-icon.png')
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5, colorScheme: 'light' })
await page.goto(`${base}/boards`); await page.getByRole('button', { name: 'Look at an example' }).click(); await page.waitForSelector('[data-save="saved"]'); await page.waitForTimeout(2500)
const png = (await page.screenshot()).toString('base64')
const webp = await page.evaluate(async (b) => { const i = new Image(); i.src = `data:image/png;base64,${b}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', 0.88).split(',')[1] }, png)
fs.writeFileSync('public/previews/editor.webp', Buffer.from(webp, 'base64')); console.log('editor', Math.round(webp.length * 0.75 / 1024), 'KB')
await browser.close()
