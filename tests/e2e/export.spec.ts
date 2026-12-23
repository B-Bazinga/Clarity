import fs from 'node:fs'
import { inflateSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { newBoard, photo, settled, things, until, watch } from './helpers'

let bad: string[]
test.beforeEach(({ page }) => { bad = watch(page) })
test.afterEach(() => { expect(bad).toEqual([]) })

async function example(page: Page) {
  await page.goto('/boards'); await page.getByRole('button', { name: 'Look at an example' }).click()
  await page.waitForURL(/\/board\?id=/); await page.waitForSelector('.canvas[data-view]'); await settled(page)
  return new URL(page.url()).searchParams.get('id')!
}
async function save(page: Page, name: RegExp | string) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 50_000 }), page.getByRole('button', { name }).locator('visible=true').click()])
  const b = fs.readFileSync(await d.path()); await page.keyboard.press('Escape'); return { name: d.suggestedFilename(), b }
}
const page = async (p: Page, id: string, name: string) => { await p.goto(`/export?id=${id}`); await p.locator('label', { hasText: name }).locator('visible=true').click(); await p.locator('label', { hasText: 'The whole board' }).locator('visible=true').click() }

test('PDF: true paper size, bleed, crop marks, real letters', async ({ page: p }) => {
  const id = await example(p); await page(p, id, 'Year poster')
  const plain = (await save(p, 'Save PDF')).b.toString('latin1')
  expect(plain.slice(0, 5)).toBe('%PDF-'); expect(plain.trimEnd().endsWith('%%EOF')).toBe(true)
  const media = plain.match(/\/MediaBox\s*\[([^\]]+)\]/)![1].trim().split(/\s+/).map(Number)
  expect(media[2] - media[0]).toBeCloseTo((297 / 25.4) * 72, 0); expect(media[3] - media[1]).toBeCloseTo((420 / 25.4) * 72, 0)
  expect(plain).toContain('/FontFile2'); expect(plain).toContain('/ToUnicode')
  await p.getByRole('switch', { name: /bleed/ }).locator('visible=true').click(); await p.getByRole('switch', { name: 'Crop marks' }).locator('visible=true').click()
  const shop = (await save(p, 'Save PDF')).b.toString('latin1'), box = (n: string) => { const v = shop.match(new RegExp(`/${n}\\s*\\[([^\\]]+)\\]`))![1].trim().split(/\s+/).map(Number); return [v[2] - v[0], v[3] - v[1]] }
  expect(box('TrimBox')[0]).toBeCloseTo((297 / 25.4) * 72, 0); expect(box('BleedBox')[0]).toBeCloseTo((303 / 25.4) * 72, 0); expect(box('MediaBox')[0]).toBeGreaterThan(box('BleedBox')[0] + 20)
})

test('every page in one PDF', async ({ page: p }) => {
  const id = await example(p); await page(p, id, 'Year poster')
  for (const n of ['Postcard', 'Hallway', 'The whole board']) await p.locator('label', { hasText: n }).locator('visible=true').click()
  const t = (await save(p, 'Save PDF')).b.toString('latin1')
  expect(t.match(/\/Type\s*\/Page\b(?!s)/g)).toHaveLength(4)
})

test('PNG and JPEG: 300 DPI at full size', async ({ page: p }) => {
  const id = await example(p); await page(p, id, 'Year poster')
  await p.getByRole('button', { name: /PNG/ }).locator('visible=true').first().click()
  const png = (await save(p, 'Save PNG')).b
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([3508, 4961])
  const phys = png.indexOf('pHYs'); expect(png.readUInt32BE(phys + 4)).toBe(11811)
  // the picture data is whole
  const parts: Buffer[] = []; for (let i = 8; i < png.length;) { const n = png.readUInt32BE(i); if (png.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(png.subarray(i + 8, i + 8 + n)); i += n + 12 }
  expect(inflateSync(Buffer.concat(parts)).length % 4961).toBe(0)
  await p.getByRole('button', { name: /JPEG/ }).locator('visible=true').first().click()
  const jpg = (await save(p, 'Save JPEG')).b
  expect(jpg.readUInt16BE(0)).toBe(0xffd8); expect(jpg.toString('latin1', 6, 10)).toBe('JFIF'); expect(jpg.readUInt16BE(14)).toBe(300)
})

test('warns about a photo that is too small, and photos keep their place in the PDF', async ({ page: p }) => {
  const id = await newBoard(p, 'Soft')
  await p.getByRole('button', { name: 'Photos', exact: true }).click()
  await p.getByTestId('photo-input').first().setInputFiles([await photo(p, 'tiny.jpg', 240, 180), await photo(p, 'leaf.png', 2400, 2400, { type: 'image/png', clear: true })])
  await until(p, id, (q) => things(q).length === 2)
  await p.getByRole('button', { name: 'New print frame' }).first().click()
  await p.getByRole('dialog').getByRole('button', { name: /^Make/ }).click()
  const q = await until(p, id, (q) => q.frames.length === 1); await settled(p)
  await p.goto(`/export?id=${id}&page=${q.frames[0].id}`)
  await expect(p.locator('.warn', { hasText: 'will print soft' }).locator('visible=true')).toContainText('tiny.jpg')
  const t = (await save(p, 'Save PDF')).b
  if (process.env.KEEP) fs.writeFileSync(process.env.KEEP, t)
  expect(t.toString('latin1').match(/\/Subtype\s*\/Image/g)!.length).toBeGreaterThanOrEqual(3)
})
