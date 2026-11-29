import { test, expect } from '@playwright/test'
import { SCREENS } from './fixtures/devices.js'

// Installed on iOS the page draws under the status bar and the home indicator
// (viewport-fit=cover + black-translucent), so the top bar was behind the clock
// and Settings could not be reached (issue 47). Insets are Chromium's own
// emulation of env(safe-area-inset-*), so what is tested is the real CSS.

const DEVICES = [
  { name: 'iPhone 15 installed', width: 393, height: 852, top: 59, bottom: 34 },
  { name: 'iPhone SE installed', width: 375, height: 667, top: 20, bottom: 0 },
  { name: 'iPad installed, portrait', width: 820, height: 1180, top: 24, bottom: 20 },
  { name: 'iPad installed, landscape', width: 1180, height: 820, top: 24, bottom: 20 },
]
const PRIMARY = /^(DESCEND|ASCEND|BEGIN AGAIN)$|Flee the room/
const byId = id => SCREENS.find(s => s.id === id)
const CHECKED = ['sanctuary-pre', 'sanctuary-mid', 'descent', 'victory-full', 'death-full', 'opening-challenge'].map(byId)

async function open(page, screen, d) {
  await page.setViewportSize({ width: d.width, height: d.height })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: d.top, bottom: d.bottom, left: 0, right: 0 } })
  await page.addInitScript(store => {
    localStorage.clear()
    for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v)
  }, screen.storage)
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: PRIMARY }).first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)
  // The emulation is what the whole file rests on: prove it is in force.
  const seen = await page.evaluate(() => {
    const el = document.createElement('div')
    el.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top)'
    document.body.append(el)
    const v = parseFloat(getComputedStyle(el).paddingTop)
    el.remove()
    return v
  })
  expect(seen, 'safe-area emulation is not active').toBe(d.top)
}

for (const d of DEVICES) {
  test.describe(d.name, () => {
    test.use({ hasTouch: true })
    for (const screen of CHECKED) {
      test(`${screen.name}: bars and controls clear the insets, nothing scrolls`, async ({ page }) => {
        await open(page, screen, d)
        for (const name of ['Home menu', 'More options']) {
          const box = await page.getByRole('button', { name }).boundingBox()
          expect(box.y, `${name} is under the status bar`).toBeGreaterThanOrEqual(d.top)
        }
        const main = await page.getByRole('button', { name: PRIMARY }).first().boundingBox()
        expect(main.y + main.height).toBeLessThanOrEqual(d.height - d.bottom + 1)
        const over = await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight)
        expect(over).toBeLessThanOrEqual(1)
        // Not scrolling is not enough: a locked stage could be cut off.
        const painted = await page.locator('.mobile-stage').evaluate(el => el.getBoundingClientRect().bottom)
        expect(painted).toBeLessThanOrEqual(d.height - d.bottom + 1)
      })
    }

    test('the menu opens by tap and Settings clears the status bar', async ({ page }) => {
      await open(page, byId('sanctuary-pre'), d)
      await page.getByRole('button', { name: 'More options' }).tap()
      await page.getByRole('menuitem', { name: 'Settings' }).tap()
      const close = await page.getByRole('button', { name: 'Close settings' }).boundingBox()
      expect(close.y).toBeGreaterThanOrEqual(d.top)
      await page.getByRole('button', { name: 'Close settings' }).tap()
      await expect(page.getByRole('heading', { name: 'Settings' })).toHaveCount(0)
    })

    test('a modal portaled out of the stage clears the status bar', async ({ page }) => {
      await open(page, byId('sanctuary-mid'), d)
      await page.getByRole('button', { name: 'More options' }).tap()
      await page.getByRole('menuitem', { name: 'Send feedback' }).tap()
      const close = await page.getByRole('button', { name: /Close/ }).last().boundingBox()
      expect(close.y).toBeGreaterThanOrEqual(d.top)
    })

    test('the How to play panel clears the status bar', async ({ page }) => {
      await open(page, byId('sanctuary-pre'), d)
      await page.getByRole('button', { name: /How to play/ }).last().tap()
      const close = page.getByRole('button', { name: /Close/ }).first()
      expect((await close.boundingBox()).y).toBeGreaterThanOrEqual(d.top)
    })

    test('the home menu can be reached top to bottom', async ({ page }) => {
      await open(page, byId('sanctuary-mid'), d)
      await page.getByRole('button', { name: 'Home menu' }).tap()
      const title = await page.getByRole('heading', { name: 'SIGIL' }).boundingBox()
      expect(title.y).toBeGreaterThanOrEqual(d.top)
      const last = page.getByTestId('run-seed').or(page.getByRole('button', { name: /Credits/ })).last()
      await last.scrollIntoViewIfNeeded()
      const box = await last.boundingBox()
      expect(box.y + box.height).toBeLessThanOrEqual(d.height - d.bottom + 1)
    })
  })
}

test('with no insets the top bar sits flush at the top, as before', async ({ page }) => {
  await open(page, byId('sanctuary-mid'), { width: 1280, height: 900, top: 0, bottom: 0 })
  const bar = await page.locator('header').boundingBox()
  expect(bar.y).toBe(0)
  expect(Math.round(bar.height)).toBe(57)
})
