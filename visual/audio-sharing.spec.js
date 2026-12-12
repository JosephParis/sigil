import { test, expect } from '@playwright/test'
import { TUTORIAL_KEY } from './fixtures/descent.js'

// The setting behind issue 50. Chromium has no audioSession, so the Safari case
// is stubbed; whether iOS really mixes is a check on a device.

async function openSettings(page) {
  await page.getByRole('button', { name: 'More options' }).click()
  await page.getByRole('menuitem', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
}

async function start(page, withSession) {
  await page.addInitScript(on => {
    Object.defineProperty(navigator, 'audioSession', { value: on ? { type: 'auto' } : undefined, configurable: true })
  }, withSession)
  await page.goto('/')
  await page.evaluate(k => { localStorage.clear(); localStorage.setItem(k, 'true') }, TUTORIAL_KEY)
  await page.reload()
}
const type = page => page.evaluate(() => navigator.audioSession.type)

test('mixes by default; the setting claims the speaker, and survives a reload', async ({ page }) => {
  await start(page, true)
  await page.getByRole('button', { name: 'More options' }).waitFor()
  expect(await type(page)).toBe('ambient')
  await openSettings(page)
  const box = page.getByRole('checkbox', { name: /Play in silent mode/ })
  await expect(box).not.toBeChecked()
  await box.check()
  expect(await type(page)).toBe('playback')
  await page.reload()
  await openSettings(page)
  await expect(box).toBeChecked()
  expect(await type(page)).toBe('playback')
  await page.getByRole('button', { name: 'Close settings' }).click()
  await page.getByRole('button', { name: 'Mute sound' }).click()
  expect(await type(page)).toBe('ambient')
})

test('the setting is not offered where there is no audio session', async ({ page }) => {
  await start(page, false)
  await openSettings(page)
  await expect(page.getByRole('checkbox', { name: /Play in silent mode/ })).toHaveCount(0)
})
