import { test, expect } from '@playwright/test'
import { DESCENT, SAVE_KEY, TUTORIAL_KEY, LAYOUT_KEY } from './fixtures/descent.js'

/**
 * The bare-hands button must not cover the card's action preview.
 *
 * The preview line at the foot of a monster card ("take 7" with the weapon
 * icon) is the *other* half of the choice the bare-hands button offers: the
 * button says what happens if you punch it, the preview says what happens if
 * you swing. The button is absolutely positioned over the card face, so it sat
 * directly on top of the line it is asking the player to compare against.
 *
 * Both card layouts are covered ('classic' and 'modern'), because they build
 * the lower half of the face differently and only the reserve is shared.
 */

const MOBILE_VIEWPORT = { width: 375, height: 667 }
const DESKTOP_VIEWPORT = { width: 1920, height: 1080 }

/**
 * Load straight into the seeded descent and dismiss the theme intro.
 *
 * The intro is a full-screen overlay that auto-dismisses after ~4s; Space skips
 * it. Not Escape -- Escape also opens the pause menu over the descent
 * (index.jsx), which would leave every measurement taken through an overlay.
 * Waiting for `.card-face` is not enough on its own, since the cards render
 * behind the intro, so the bare-hands button is awaited too.
 */
async function seededDescent(page, { viewport = MOBILE_VIEWPORT, layout = 'classic' } = {}) {
  await page.setViewportSize(viewport)
  await page.addInitScript(({ saveKey, tutorialKey, layoutKey, state, layoutValue }) => {
    localStorage.setItem(tutorialKey, 'true')
    localStorage.setItem(layoutKey, layoutValue)
    localStorage.setItem(saveKey, JSON.stringify({ version: 1, state }))
  }, { saveKey: SAVE_KEY, tutorialKey: TUTORIAL_KEY, layoutKey: LAYOUT_KEY, state: DESCENT, layoutValue: layout })

  await page.goto('/')
  await page.locator('.card-face').first().waitFor({ timeout: 15000 })
  await page.keyboard.press('Space')
  await bareButtons(page).first().waitFor({ timeout: 15000 })
  // Every assertion here is a bounding box, and the preview line's height comes
  // from font metrics -- so measuring before the display face has loaded reads
  // the fallback's line height and the numbers move under you. This is what made
  // an earlier run report a 0.78px overlap that two previous runs did not.
  await page.evaluate(() => document.fonts.ready)
  // Nothing should be sitting over the room: the measurements below are
  // bounding boxes, which an overlay would not perturb, so it has to be
  // asserted rather than assumed.
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toHaveCount(0)
}

const bareButtons = page => page.getByRole('button', { name: /Bare hands/i })

/** The action preview inside card slot `i` ("take 7"), whichever face drew it. */
const previewLine = (page, i) =>
  page.locator('.card-face').nth(i).getByText(/take \d+/).first()

/** Fails if `a` and `b` overlap by more than a hairline. */
function expectNoOverlap(a, b, label) {
  expect(a, `${label}: preview box`).not.toBeNull()
  expect(b, `${label}: button box`).not.toBeNull()
  const overlap = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  expect(overlap, `${label}: preview and bare-hands button overlap by ${overlap}px`)
    .toBeLessThanOrEqual(0)
}

for (const layout of ['classic', 'modern']) {
  test.describe(`bare-hands button (${layout} face)`, () => {
    test('does not cover the weapon preview on mobile', async ({ page }) => {
      await seededDescent(page, { viewport: MOBILE_VIEWPORT, layout })

      const count = await bareButtons(page).count()
      expect(count, 'every monster in the seeded room should offer bare hands').toBe(4)

      for (let i = 0; i < count; i++) {
        const preview = previewLine(page, i)
        await expect(preview, `slot ${i} preview should be visible`).toBeVisible()
        expectNoOverlap(
          await preview.boundingBox(),
          await bareButtons(page).nth(i).boundingBox(),
          `${layout} slot ${i}`,
        )
      }
    })

    test('does not cover the weapon preview on desktop', async ({ page }) => {
      await seededDescent(page, { viewport: DESKTOP_VIEWPORT, layout })

      for (let i = 0; i < 4; i++) {
        const preview = previewLine(page, i)
        await expect(preview).toBeVisible()
        expectNoOverlap(
          await preview.boundingBox(),
          await bareButtons(page).nth(i).boundingBox(),
          `${layout} slot ${i}`,
        )
      }
    })

    test('both numbers of the choice are readable at once', async ({ page }) => {
      // The point of the layout: the player can compare "swing for N" against
      // "punch for M" without moving anything. Assert the two figures are on
      // screen together and actually differ, so a regression that collapses
      // them onto one line is caught too.
      await seededDescent(page, { viewport: MOBILE_VIEWPORT, layout })

      const withWeapon = await previewLine(page, 0).innerText()
      const bare = await bareButtons(page).first().innerText()

      expect(withWeapon).toMatch(/take \d+/)
      expect(bare).toMatch(/take \d+/)
      expect(Number(withWeapon.match(/take (\d+)/)[1]))
        .toBeLessThan(Number(bare.match(/take (\d+)/)[1]))
    })
  })
}

test('rendering a room logs no console errors', async ({ page }) => {
  // The card faces are drawn by spreading one big props bag, and a `key` in a
  // spread is consumed by React as the element key rather than passed through --
  // silently, apart from a console error per card per render. It sat there for a
  // while because nothing failed: the value was also carried as `isKeyCard`, so
  // the face still drew correctly.
  //
  // This asserts on console errors generally rather than that one message. The
  // crash reporting added with the error boundary reads the console, so noise
  // here is not free, and a room render is the busiest thing the app does.
  const errors = []
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('pageerror', err => errors.push(String(err)))

  await seededDescent(page, { viewport: MOBILE_VIEWPORT, layout: 'modern' })

  expect(errors, `console errors while rendering a room:\n${errors.join('\n')}`).toEqual([])
})

test('the bare-hands label stays on one line', async ({ page }) => {
  // The reserve above the button is a fixed height, so a wrapped label would
  // grow the button back over the preview. Narrowest supported viewport, where
  // the room is two columns and each card is at its smallest.
  await seededDescent(page, { viewport: { width: 320, height: 568 }, layout: 'classic' })

  const box = await bareButtons(page).first().boundingBox()
  expect(box.height, 'bare-hands button should be a single line').toBeLessThan(44)
})

// Cards run from 106px (a short window just past `md`) to 240px, and every one
// has to hold its own text. At 768px the label used to hang out of both sides of
// the card, and rules were cut off mid-sentence on anything under about 170px.
const SIZES = [
  [320, 568], [375, 553], [360, 650], [393, 762], [640, 900], [744, 1059],
  [768, 640], [768, 1024], [820, 1106], [900, 700], [897, 680], [940, 680], [1024, 768], [1133, 670], [1180, 746], [1280, 900], [1920, 1080],
]
for (const [width, height] of SIZES) {
  test(`cards hold their own text at ${width}x${height}`, async ({ page }) => {
    await seededDescent(page, { viewport: { width, height }, layout: 'modern' })
    // Bounding boxes, so wait out the deal animation.
    await page.waitForTimeout(700)
    const problems = await page.evaluate(() => {
      const found = []
      const textBoxes = el => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return [...range.getClientRects()].filter(r => r.width > 1 && r.height > 1)
      }
      for (const face of document.querySelectorAll('.card-face')) {
        const button = [...face.parentElement.querySelectorAll(':scope > button')].find(b => b !== face)
        const box = button.getBoundingClientRect()
        for (const r of textBoxes(button)) {
          if (r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom) found.push(`label outside "${button.textContent}"`)
        }
        for (const r of textBoxes(face)) {
          if (r.bottom > box.top + 1) found.push(`"${button.textContent}" covers the face`)
        }
        const rules = face.querySelector('p')
        if (rules && rules.scrollHeight > rules.clientHeight + 1) found.push(`rules cut off: "${rules.textContent}"`)
      }
      return [...new Set(found)]
    })
    expect(problems).toEqual([])
  })
}

// The longest name and the longest text on offer, at the widths where the
// picker is tightest.
for (const [width, height] of [[320, 568], [768, 1024], [820, 1106], [1024, 768], [1280, 900]]) {
  test(`Boon cards hold their own text at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript(({ saveKey, tutorialKey }) => {
      localStorage.setItem(tutorialKey, 'true')
      localStorage.setItem(saveKey, JSON.stringify({ version: 1, state: {
        phase: 'sanctuary', tutorial: false, sigilsEarned: 1, sigilTarget: 10, hp: 20, maxHp: 20,
        mode: 'default', ascension: 0, boons: [], boonOffers: ['quartermaster', 'cartographer', 'vanguard'],
        boonChosen: false, forgeOpen: false, forgeGrants: [], forgeGrantIndex: 0, forgeChoices: [],
        forgeInscribedIds: [], kit: [], log: [],
      } }))
    }, { saveKey: SAVE_KEY, tutorialKey: TUTORIAL_KEY })
    await page.goto('/')
    const cards = page.locator('section', { hasText: 'Pick one Boon' }).locator('button.group')
    await expect(cards).toHaveCount(3, { timeout: 15000 })
    await page.evaluate(() => document.fonts.ready)
    const spills = await cards.evaluateAll(list => list.filter(card => {
      const box = card.getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(card)
      return [...range.getClientRects()].some(r => r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5)
    }).map(card => card.textContent))
    expect(spills).toEqual([])
  })
}
