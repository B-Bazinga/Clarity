import fs from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { newBoard, photo, rows, settled, stored, things, until, watch } from './helpers'

/** How long frames take while something happens. */
const frames = (page: Page) => page.evaluate(() => { const w = window as unknown as { __f: number[]; __on: boolean }; w.__f = []; w.__on = true; let l = performance.now(); const t = (n: number) => { w.__f.push(n - l); l = n; if (w.__on) requestAnimationFrame(t) }; requestAnimationFrame(t) })
const result = async (page: Page, what: string) => { const f = await page.evaluate(() => { const w = window as unknown as { __f: number[]; __on: boolean }; w.__on = false; return w.__f.slice(2) }); f.sort((a, b) => a - b); const mid = f[f.length >> 1], slow = f[Math.floor(f.length * 0.95)]; console.log(`${what}: ${f.length} frames, middle ${mid.toFixed(1)} ms, slowest twentieth ${slow.toFixed(1)} ms`); return { mid, slow } }

test('120 photos and 400 things stay quick', async ({ page }) => {
  test.setTimeout(240_000)
  const bad = watch(page), id = await newBoard(page, 'Heavy')
  await page.getByRole('button', { name: 'Photos', exact: true }).click()
  const t0 = Date.now()
  for (let k = 0; k < 6; k++) { const l = []; for (let i = 0; i < 20; i++) l.push(await photo(page, `p${k}-${i}.jpg`, 2400, 1600, { hue: k * 60 + i * 3 })); await page.getByTestId('photo-input').first().setInputFiles(l); await until(page, id, (p) => things(p).length === (k + 1) * 20) }
  console.log(`120 photos of 4 megapixels taken in: ${Date.now() - t0} ms`)
  expect(await rows(page, 'assets')).toBe(120)
  await page.locator('.canvas').focus(); await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
  await page.keyboard.press('Control+a'); await page.keyboard.press('Control+d'); await page.keyboard.press('Control+a')
  for (let i = 0; i < 160; i++) { await page.keyboard.press('Escape'); await page.keyboard.press('n'); await page.keyboard.type('Goal'); await page.keyboard.press('Escape'); if (i === 0) await page.waitForTimeout(100) }
  await until(page, id, (p) => things(p).length === 400)
  await page.keyboard.press('1'); await page.waitForTimeout(1500)
  await page.mouse.move(700, 450)
  await frames(page); for (let i = 0; i < 60; i++) await page.mouse.wheel(i % 2 ? 14 : 9, 6)
  const pan = await result(page, 'Moving the board')
  await page.keyboard.down('Control'); await frames(page); for (let i = 0; i < 60; i++) await page.mouse.wheel(0, i < 30 ? -20 : 20); const zoom = await result(page, 'Zooming'); await page.keyboard.up('Control')
  await page.mouse.move(700, 450); await page.mouse.down(); await frames(page); for (let i = 0; i < 90; i++) await page.mouse.move(700 + i * 2, 450 + Math.sin(i / 8) * 60); const move = await result(page, 'Dragging one thing'); await page.mouse.up()
  await settled(page)
  const t1 = Date.now(); await page.reload(); await page.waitForSelector('.canvas[data-view]'); console.log(`Opening it again: ${Date.now() - t1} ms`)
  expect(things(await stored(page, id))).toHaveLength(400)
  await page.goto(`/export?id=${id}`)
  const t2 = Date.now(), [d] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), page.getByRole('button', { name: 'Save PDF' }).locator('visible=true').click()])
  console.log(`PDF of everything: ${Date.now() - t2} ms, ${Math.round(fs.statSync(await d.path()).size / 1e6)} MB`)
  for (const r of [pan, zoom, move]) { expect(r.mid).toBeLessThan(34); expect(r.slow).toBeLessThan(80) }
  expect(bad).toEqual([])
})
