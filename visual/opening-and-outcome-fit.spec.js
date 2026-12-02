import { test, expect } from '@playwright/test'
import { VIEWPORTS, SCREENS } from './fixtures/devices.js'

// What the no-scroll guard cannot see from a page load (issues 48, 49): the
// seed form opened, every share button on screen, the folded lists, and a
// laptop window, which no scale-to-fit stage rescues.

const byId = id => SCREENS.find(s => s.id === id)

async function open(page, id, vp) {
  await page.setViewportSize({ width: vp.width, height: vp.height })
  await page.addInitScript(store => {
    localStorage.clear()
    for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v)
  }, byId(id).storage)
  await page.goto('/', { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /^(DESCEND|ASCEND|BEGIN AGAIN)$/ }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700)
}

async function expectWhole(page, locator, vp) {
  const box = await locator.boundingBox()
  expect(box).not.toBeNull()
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1)
  const over = await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight)
  expect(over).toBeLessThanOrEqual(1)
}

const SHARES = {
  'victory-full': ['Challenge a friend', 'Play this seed again', 'Seed board'],
  'victory-challenge': ['Challenge a friend', 'Play this seed again', 'Seed board'],
  'death-full': ['Play this seed again', 'Seed board'],
  'daily-victory': ['Try the Daily again', 'Daily board', 'Copy Daily link'],
  'daily-death': ['Try the Daily again', 'Daily board', 'Copy Daily link'],
}

for (const vp of VIEWPORTS) {
  test.describe(vp.name, () => {
    test.use({ hasTouch: true })

    for (const id of ['opening-seed', 'opening-tutorial-done']) {
      test(`${id}: DESCEND stays on screen with the seed form open`, async ({ page }) => {
        await open(page, id, vp)
        await page.getByRole('button', { name: "Play a friend's seed" }).click()
        await page.getByLabel('Seed to play').waitFor()
        await page.getByLabel('Seed to play').fill('nope')
        await page.getByRole('button', { name: 'Play it' }).click()
        await expect(page.getByTestId('seed-panel').getByRole('alert')).toBeVisible()
        await page.waitForTimeout(300)
        await expectWhole(page, page.getByRole('button', { name: 'DESCEND' }), vp)
      })
    }

    for (const [id, names] of Object.entries(SHARES)) {
      test(`${id}: every share button is on screen`, async ({ page }) => {
        await open(page, id, vp)
        for (const name of names) await expectWhole(page, page.getByRole('button', { name }), vp)
      })
    }
  })
}

for (const vp of [{ width: 1440, height: 780 }, { width: 1366, height: 650 }, { width: 1280, height: 1000 }]) {
  for (const id of ['opening-seed', 'opening-challenge', 'opening-daily']) {
    test(`${id} fits a ${vp.width}x${vp.height} desktop window`, async ({ page }) => {
      await open(page, id, vp)
      await expectWhole(page, page.getByRole('button', { name: 'DESCEND' }), vp)
      await page.getByTestId('daily-panel').waitFor()
    })
  }
}

test('a tall desktop window still prints the rules in full', async ({ page }) => {
  await open(page, 'opening-seed', { width: 1440, height: 1200 })
  await expect(page.getByRole('heading', { name: 'How to play' })).toBeVisible()
})

test('a folded list on the outcome screen opens on a tap', async ({ page }) => {
  await open(page, 'victory-full', { width: 390, height: 754 })
  const row = page.getByRole('button', { name: /Trials faced/ })
  await expect(row).toContainText('10')
  await row.click()
  await expect(row).toHaveCount(0)
  await expect(page.getByText('Trials faced')).toBeVisible()
})

test('a desktop outcome shows its lists open', async ({ page }) => {
  await open(page, 'victory-full', { width: 1440, height: 900 })
  await expect(page.getByText('Trials faced')).toBeVisible()
  await expect(page.getByRole('button', { name: /Trials faced/ })).toHaveCount(0)
})
