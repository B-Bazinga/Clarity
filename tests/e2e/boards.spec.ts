import fs from 'node:fs'
import { expect, test } from '@playwright/test'
import { drag, newBoard, photo, rows, settled, stored, things, until, watch } from './helpers'

let bad: string[]
test.beforeEach(({ page }) => { bad = watch(page) })
test.afterEach(() => { expect(bad).toEqual([]) })

test('front page leads to a new board', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Put your year')
  await page.getByRole('link', { name: 'Create your vision board' }).first().click()
  await page.waitForURL(/\/new/)
  await expect(page.getByRole('heading', { name: 'New board' })).toBeVisible()
})

test('the front page shows the app at work, and lets people try it', async ({ page }) => {
  await page.goto('/')
  const demo = page.getByRole('group', { name: 'A short tour of Clarity' }).locator('visible=true')
  await demo.getByRole('button', { name: 'Print it' }).click()
  await expect(demo.getByText('Year poster.pdf is in your downloads')).toHaveCSS('opacity', '1', { timeout: 8000 })
  await demo.getByRole('button', { name: 'Pause the tour' }).click()
  await expect(demo.getByRole('button', { name: 'Go on with the tour' })).toBeVisible()
  // a loose photo can be picked up and stays where it is put
  const photo = page.locator('[data-loose]').first()
  await photo.scrollIntoViewIfNeeded(); await page.waitForTimeout(1200)
  const a = (await photo.boundingBox())!
  await drag(page, { x: a.x + 90, y: a.y + 90 }, { x: a.x - 110, y: a.y + 130 })
  await page.waitForTimeout(400)
  expect((await photo.boundingBox())!.x).toBeLessThan(a.x - 150)
  await page.getByRole('button', { name: 'Circle' }).click()
  await expect(page.getByRole('button', { name: 'Circle' })).toHaveAttribute('aria-pressed', 'true')
})

test('with less motion the front page is complete at once and nothing plays', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/'); await page.waitForTimeout(800)
  expect(await page.locator('[data-in], [data-tour]').count()).toBe(0)
})

test('storing files for offline use never holds up a page', async ({ page, context }) => {
  // the printing fonts are only fetched for later; here they take very long
  await context.route('**/fonts/*.ttf', async (r) => { await new Promise((ok) => setTimeout(ok, 9000)); await r.continue().catch(() => {}) })
  await page.goto('/'); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(600)
  const t = Date.now()
  await page.goto('/boards')
  expect(Date.now() - t).toBeLessThan(4000)
})

test('all nine templates open with their pictures', async ({ page }) => {
  test.setTimeout(120_000)
  for (const t of ['annual', 'travel', 'career', 'money', 'fitness', 'home', 'growth', 'lifestyle', 'bucket']) {
    const id = await newBoard(page, `From ${t}`, t)
    expect(things(await stored(page, id)).length, t).toBeGreaterThan(3)
  }
  await page.goto('/boards')
  await expect(page.getByText('From annual').first()).toBeVisible()
})

test('renames, duplicates, searches, sorts, deletes and brings back', async ({ page }) => {
  await newBoard(page, 'Alpha'); await settled(page)
  await newBoard(page, 'Beta', 'travel'); await settled(page)
  await page.goto('/boards')
  const menu = (n: string) => page.getByRole('button', { name: new RegExp(`(menu|more).*${n}|${n}.*(menu|more)`, 'i') }).first()
  await menu('Alpha').click(); await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByRole('dialog').getByRole('textbox').fill('Gamma'); await page.keyboard.press('Enter')
  await expect(page.getByText('Gamma').first()).toBeVisible()
  await menu('Beta').click(); await page.getByRole('menuitem', { name: 'Duplicate' }).click()
  await expect.poll(() => rows(page, 'boards')).toBe(3)
  await page.getByLabel('Find a board').locator('visible=true').fill('gam')
  await expect(page.getByText('Gamma').first()).toBeVisible(); await expect(page.getByText('Beta')).toHaveCount(0)
  await page.getByLabel('Find a board').locator('visible=true').fill('')
  await menu('Gamma').click(); await page.getByRole('menuitem', { name: /Delete/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Delete/ }).click()
  await expect(page.locator('main').getByText('Gamma', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: /Recently deleted/ }).click()
  await page.getByRole('button', { name: 'Bring back' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('main').getByText('Gamma', { exact: true }).first()).toBeVisible()
})

test('a board file brings everything back on another device', async ({ page, browser }) => {
  const id = await newBoard(page, 'Carry me')
  await page.getByRole('button', { name: 'Photos', exact: true }).click()
  await page.getByTestId('photo-input').first().setInputFiles(await photo(page, 'sea.jpg', 1600, 1200))
  await until(page, id, (p) => things(p).length === 1); await settled(page)
  await page.goto(`/export?id=${id}`)
  await page.getByRole('button', { name: /Board\s*Backup/ }).click()
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup file' }).locator('visible=true').click()])
  expect(d.suggestedFilename()).toBe('Carry me.vboard')
  const buffer = fs.readFileSync(await d.path())
  const other = await browser.newContext(), there = await other.newPage()
  await there.goto('/boards')
  await there.getByTestId('board-input').setInputFiles({ name: 'Carry me.vboard', mimeType: 'application/zip', buffer })
  await expect(there.getByText('Carry me').first()).toBeVisible()
  expect(await rows(there, 'assets')).toBe(1)
  // the photo is the original, byte for byte
  const size = (q: typeof page) => q.evaluate(() => new Promise<number>((ok) => { const r = indexedDB.open('clarity'); r.onsuccess = () => { const g = r.result.transaction('assets').objectStore('assets').getAll(); g.onsuccess = () => { r.result.close(); ok(g.result[0].blob.size) } } }))
  expect(await size(there)).toBe(await size(page))
  await other.close()
})

test('refuses a broken file and says why', async ({ page }) => {
  await page.goto('/boards')
  await page.getByTestId('board-input').setInputFiles({ name: 'holiday.vboard', mimeType: 'application/zip', buffer: Buffer.from('PK nothing here') })
  await expect(page.getByText(/holiday\.vboard|not a Clarity|could not/i).first()).toBeVisible()
  expect(await rows(page, 'boards')).toBe(0)
})

test('settings are kept, and the dark look reaches the tools', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('group', { name: 'Light or dark' }).or(page.getByRole('radiogroup', { name: 'Light or dark' })).getByText('Dark', { exact: true }).click()
  const paper = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-paper'))
  await page.waitForTimeout(300)
  const dark = await paper()
  await page.reload()
  expect(await paper()).toBe(dark)
  await page.getByText('Light', { exact: true }).first().click(); await page.waitForTimeout(300)
  expect(await paper()).not.toBe(dark)
})

test('opens and works with no connection', async ({ page, context }) => {
  await page.goto('/boards')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).length), { timeout: 30_000 }).toBeGreaterThan(170)
  await context.setOffline(true)
  const id = await newBoard(page, 'On the train', 'travel')
  await page.locator('.canvas').focus(); await page.keyboard.press('n'); await page.keyboard.type('No signal'); await page.keyboard.press('Escape')
  await until(page, id, (p) => JSON.stringify(p.elements).includes('No signal'))
  await page.reload(); await page.waitForSelector('.canvas[data-view]')
  await page.goto(`/export?id=${id}`)
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save PDF' }).locator('visible=true').click()])
  expect(fs.statSync(await d.path()).size).toBeGreaterThan(20_000)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Put your year')
})
