import { test, expect } from '@playwright/test'
import { VIEWPORTS, SCREENS, HANDLE_KEY, SAVE_KEY, TUTORIAL_KEY } from './fixtures/devices.js'
import { DESCENT } from './fixtures/descent.js'

// No screen may scroll the page on a phone.
//
// Sigil is a game, not a document: the ASCEND button, the room cards and the
// DESCEND button are all things you reach for mid-run, and a page that scrolls
// puts them under your thumb only after a swipe. Every screen here has to fit
// the viewport outright.
//
// This exists because the outcome screen had been overflowing by ~230px on a
// modern iPhone and ~410px on an SE for long enough that nobody could say which
// change did it -- the answer turned out to be none of them, it had simply never
// fitted. Height is the easiest thing in the world to give away one padding
// class at a time, and nothing else in the suite would notice.
//
// The device and screen list lives in fixtures/devices.js because the device
// lab (`npm run lab`) renders the very same one. What you check by eye and what
// CI enforces have to be the same set, or the lab quietly stops covering the
// case that breaks.

// How to tell each screen has finished arriving -- and, for most of them, the
// control the player is actually reaching for, which the last assertion below
// requires to be on screen whole. Keyed by screen id.
const READY = {
  tutorial: p => p.getByRole('heading', { name: 'Tutorial' }),
  'sanctuary-pre': p => p.getByRole('button', { name: 'DESCEND' }),
  'opening-died-invite': p => p.getByRole('button', { name: 'DESCEND' }),
  'sanctuary-mid': p => p.getByRole('button', { name: 'DESCEND' }),
  descent: p => p.getByRole('button', { name: /Flee the room/i }),
  'victory-anon': p => p.getByRole('button', { name: 'ASCEND' }),
  'victory-named': p => p.getByRole('button', { name: 'ASCEND' }),
  ...Object.fromEntries(
    ['opening-seed', 'opening-entered', 'opening-challenge', 'opening-daily', 'opening-tutorial-done', 'opening-ascension']
      .map(id => [id, p => p.getByRole('button', { name: 'DESCEND' })])),
  ...Object.fromEntries(
    ['victory-full', 'victory-challenge', 'daily-victory'].map(id => [id, p => p.getByRole('button', { name: 'ASCEND' })])),
  ...Object.fromEntries(
    ['death-full', 'daily-death'].map(id => [id, p => p.getByRole('button', { name: 'BEGIN AGAIN' })])),
  death: p => p.getByRole('button', { name: 'BEGIN AGAIN' }),
}

// The opening visit shows boards in miniature (today's Daily, and the board a
// friend's challenge is on). The dev server has no /api, so without this they
// would hide themselves and the tallest opening would go unmeasured. Each board
// is served in its tallest shape: the top three, then the inviter (the
// fixtures' challenge is from Rookwarden) and the player pinned below.
// `inviterOff` leaves the inviter off every board, so a board's teaser says
// so.
async function serveBoards(page, { inviterOff = null } = {}) {
  const names = ['Mirelle', 'Ashgrave', 'Dawnrunner', 'Pellwick', 'Orrin', 'Tamsin', 'Vesper', 'Brannoc', 'Rookwarden', 'Ilse']
    .filter(n => n !== inviterOff)
  const row = (rank, playerName, extra = {}) => ({
    rank, playerName, ascension: 0, sigilsEarned: 10 - Math.floor(rank / 3), durationMs: 600000 + rank * 7000,
    endedAt: Date.now(), mode: 'default', gameVersion: '0.6', score: 9000 - rank * 310, outcome: 'death', you: false, ...extra,
  })
  await page.route('**/api/leaderboard**', route => route.fulfill({
    json: {
      limit: 25, selfInPage: false,
      entries: names.map((n, i) => row(i + 1, n)),
      self: row(14, 'Cinderwick', { you: true }),
    },
  }))
}

// The tallest opening the mini boards make, measured on the shortest phones
// only: a friend who is not on the seed's board (so its teaser says so), with the player pinned on both boards.
const SHORTEST = [...VIEWPORTS].filter(vp => vp.width < 700).sort((a, b) => a.height - b.height).slice(0, 2).map(vp => vp.id)
const LOCAL_SCREENS = [{
  id: 'opening-died-invite',
  name: 'Opening (friend died on the seed)',
  viewports: SHORTEST,
  boards: { inviterOff: 'Rookwarden' },
  storage: {
    [TUTORIAL_KEY]: 'true',
    [HANDLE_KEY]: '',
    [SAVE_KEY]: JSON.stringify({ version: 1, state: {
      ...DESCENT, phase: 'sanctuary', sigilsEarned: 0, room: [], deck: [], descents: [], roomsEntered: 0,
      weapon: null, carriedWeapon: null, kit: [], log: [], seed: 'K7Q2M9XD', seedChosen: true,
      challenge: { seed: 'K7Q2M9XD', durationMs: 300000, sigils: 4, by: 'Rookwarden' },
    } }),
  },
}]

async function seed(page, storage) {
  await page.addInitScript(store => {
    localStorage.clear()
    if (store) for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v)
  }, storage)
}

for (const vp of VIEWPORTS) {
  test.describe(vp.name, () => {
  // Touch, always: the 44px minimum tap target only applies to a coarse
  // pointer, so without it every phone here measured shorter than it is.
  test.use({ hasTouch: true })
  for (const screen of [...SCREENS, ...LOCAL_SCREENS.filter(s => s.viewports.includes(vp.id))]) {
    const label = `${vp.name} ${vp.width}x${vp.height}`
    test(`${screen.name} fits ${label}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await seed(page, screen.storage)
      await serveBoards(page, screen.boards)
      await page.goto('/', { waitUntil: 'networkidle' })
      const ready = READY[screen.id]
      await ready(page).first().waitFor()
      // The tallest shape is the point of this one: the boards must be up.
      if (screen.id === 'opening-died-invite') await page.getByText('Rookwarden isn’t in the top 25 on this seed').waitFor()
      await page.evaluate(() => document.fonts.ready)
      // Cards deal in on an animation; measuring mid-flight reads the wrong
      // height in both directions.
      await page.waitForTimeout(700)

      const m = await page.evaluate(() => {
        const de = document.documentElement
        const stage = document.querySelector('.mobile-stage')
        const scale = stage
          ? Number(getComputedStyle(stage).getPropertyValue('--stage-scale')) || 1
          : 1
        return {
          scrollHeight: de.scrollHeight,
          clientHeight: de.clientHeight,
          scrollWidth: de.scrollWidth,
          clientWidth: de.clientWidth,
          // Layout height of the stage; the transform does not affect this, so
          // multiplying by the scale gives what is actually painted.
          stageHeight: stage ? stage.scrollHeight : de.scrollHeight,
          scale,
        }
      })

      // Two assertions, because either alone can be satisfied by a bug.
      //
      // The document not scrolling is necessary but NOT sufficient: once the
      // stage locks the viewport it sets `overflow: hidden`, which makes
      // scrollHeight equal clientHeight whether or not anything fits. On its
      // own this check would pass a screen whose bottom half had been silently
      // cut off.
      expect(
        m.scrollHeight,
        `${screen.name} scrolls on ${label} (over by ${m.scrollHeight - m.clientHeight}px)`,
      ).toBeLessThanOrEqual(m.clientHeight + 1)

      // So also check the painted height really lands inside the viewport --
      // this is the one that catches content being clipped rather than fitted.
      const painted = Math.round(m.stageHeight * m.scale)
      expect(
        painted,
        `${screen.name} is clipped on ${label}: ${m.stageHeight}px of content at scale ${m.scale} paints ${painted}px into ${m.clientHeight}px`,
      ).toBeLessThanOrEqual(m.clientHeight + 1)

      // Nothing may hang off the side either. Height is what this file was
      // written for, but a screen wider than the viewport is worse on a phone:
      // it makes a sideways drag scroll the page, which reads to the player as
      // the game sliding out from under their thumb, and it drags the tap they
      // meant to make along with it.
      expect(
        m.scrollWidth,
        `${screen.name} scrolls sideways on ${label} (over by ${m.scrollWidth - m.clientWidth}px)`,
      ).toBeLessThanOrEqual(m.clientWidth + 1)

      // And the thing the player reaches for has to be on screen, whole. This
      // is the actual requirement; the heights above are how it is achieved.
      const box = await ready(page).first().boundingBox()
      expect(box, `${screen.name}: could not locate its primary control`).not.toBeNull()
      expect(
        Math.round(box.y + box.height),
        `${screen.name}: its primary control ends at ${Math.round(box.y + box.height)}px, past the ${m.clientHeight}px viewport on ${label}`,
      ).toBeLessThanOrEqual(m.clientHeight)
    })
  }
  })
}
