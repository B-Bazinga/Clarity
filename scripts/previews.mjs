// Makes public/previews/*.webp. Run after changing a template or the renderer: npm run previews
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'vite'
import { chromium } from '@playwright/test'
import { browserPath } from './browser.mjs'
import { serve } from './serve.mjs'
const [js] = [await build({ configFile: false, logLevel: 'error', publicDir: false, define: { 'process.env.NODE_ENV': '"production"' }, resolve: { alias: { '@': path.resolve('src') } }, build: { write: false, lib: { entry: 'scripts/previews-entry.ts', formats: ['iife'], name: 'previews' } } })].flat()
const css = fs.readFileSync('src/app/globals.css', 'utf8').match(/@font-face \{[^}]+\}/g).join('\n')
const server = await serve('public', 4391, { '/make': { type: 'text/html', body: `<style>${css}</style><script src="/make.js"></script>` }, '/make.js': { type: 'text/javascript; charset=utf-8', body: js.output[0].code } })
const browser = await chromium.launch({ executablePath: browserPath() }), page = await browser.newPage()
page.on('pageerror', (e) => console.error(e))
await page.goto('http://127.0.0.1:4391/make')
const out = await page.evaluate(() => window.make())
fs.mkdirSync('public/previews', { recursive: true })
for (const [n, d] of Object.entries(out)) { const b = Buffer.from(d.split(',')[1], 'base64'); fs.writeFileSync(`public/previews/${n}.webp`, b); console.log(n, Math.round(b.length / 1024), 'KB') }
await browser.close(); server.close()
