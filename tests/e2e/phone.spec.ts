import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { newBoard, spot, stored, until, watch } from './helpers'

let bad: string[]
test.beforeEach(({ page }) => { bad = watch(page) })
test.afterEach(() => { expect(bad).toEqual([]) })

type P = { x: number; y: number }
/** Real touches, as many fingers as needed, along straight lines. */
async function touch(page: Page, fingers: [P, P][], o: { hold?: number; steps?: number } = {}) {
  const c: CDPSession = await page.context().newCDPSession(page), steps = o.steps ?? 8
  const at = (k: number) => fingers.map(([a, b], id) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, id }))
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) })
  if (o.hold) await page.waitForTimeout(o.hold)
  for (let i = 1; i <= steps; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / steps) }); await page.waitForTimeout(16) }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
const view = async (page: Page) => (await page.locator('.canvas').getAttribute('data-view'))!.split(',').map(Number)

test('two fingers zoom, one finger moves the board', async ({ page }) => {
  await newBoard(page, 'Zoom', 'travel')
  const a = await view(page)
  await touch(page, [[{ x: 170, y: 420 }, { x: 90, y: 340 }], [{ x: 220, y: 460 }, { x: 300, y: 540 }]])
  await expect.poll(async () => (await view(page))[0]).toBeGreaterThan(a[0] * 1.8)
  const b = await view(page)
  await touch(page, [[{ x: 60, y: 640 }, { x: 160, y: 600 }]])
  await expect.poll(async () => (await view(page))[1]).toBeGreaterThan(b[1] + 60)
  expect((await view(page))[0]).toBe(b[0])
})

test('tap chooses, dragging then moves it, and Undo takes it back', async ({ page }) => {
  const id = await newBoard(page, 'Touch', 'travel'), p = await stored(page, id)
  const item = p.board.items.find((i) => p.elements[i.el].type === 'image')!
  let s = await spot(page, item)
  await page.touchscreen.tap(s.x, s.y); await page.waitForTimeout(900)
  await expect(page.getByRole('button', { name: 'Crop', exact: true })).toBeVisible()
  s = await spot(page, item)
  await touch(page, [[s, { x: s.x + 40, y: s.y + 90 }]])
  await until(page, id, (q) => q.board.items.find((i) => i.id === item.id)!.y > item.y + 50)
  await page.getByRole('button', { name: 'Undo' }).click()
  await until(page, id, (q) => q.board.items.find((i) => i.id === item.id)!.y === item.y)
})

test('a long press starts choosing several', async ({ page }) => {
  const id = await newBoard(page, 'Several', 'travel'), p = await stored(page, id)
  const pics = p.board.items.filter((i) => p.elements[i.el].type === 'image'), a = await spot(page, pics[0])
  await touch(page, [[a, a]], { hold: 650, steps: 1 })
  await page.waitForTimeout(700)
  const b = await spot(page, pics[1])
  await page.touchscreen.tap(b.x, b.y)
  await expect(page.getByText(/2 (things|chosen|selected)/i).first()).toBeVisible()
})

test('writes a note and saves a PDF from the phone', async ({ page }) => {
  const id = await newBoard(page, 'On the go')
  await page.getByRole('button', { name: 'Note', exact: true }).click()
  await page.waitForTimeout(500)
  if (!(await page.locator('.edit-text').count())) await page.getByRole('dialog').getByRole('button').nth(1).click()
  await page.locator('.edit-text').waitFor(); await page.keyboard.type('Call home on Sunday')
  await until(page, id, (q) => JSON.stringify(q.elements).includes('Call home'))
  await page.goto(`/export?id=${id}`)
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save PDF' }).locator('visible=true').click()])
  expect(d.suggestedFilename()).toMatch(/\.pdf$/)
})

test('nothing is wider than the phone', async ({ page }) => {
  for (const u of ['/', '/boards', '/new', '/settings']) {
    await page.goto(u); await page.waitForTimeout(400)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), u).toBeLessThanOrEqual(390)
  }
})
