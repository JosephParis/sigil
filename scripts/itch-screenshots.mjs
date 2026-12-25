/**
 * Capture the itch.io screenshots and gameplay GIF into docs/itch/.
 *
 *   npm run itch:shots            (needs ffmpeg on PATH for the GIF)
 *
 * Nothing on screen is staged. Seeded runs are played with the game's own rules
 * by the simulator's careful policy, positions are picked from those runs, and
 * the real standalone build draws them. No card, number or score is edited.
 * The GIF clicks through two rooms of one such run in the real interface.
 */
import { spawnSync } from 'node:child_process'
import { createServer as createHttp } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join, extname, normalize, sep } from 'node:path'
import { chromium } from 'playwright'
import { createServer as createVite } from 'vite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'docs', 'itch')
const distDir = join(root, 'dist-itch')
const HOST = '127.0.0.1'
const PORT = 5183
const MOUNT = '/html/12345'
const BASE = `http://${HOST}:${PORT}${MOUNT}/`
const VIEWPORT = { width: 1280, height: 800 }
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
}

// -- Real positions ----------------------------------------------------

const vite = await createVite({
  configFile: false, root, logLevel: 'error',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
})
const logic = await vite.ssrLoadModule('/src/games/scoundrel/logic')
const { carefulPolicy } = await vite.ssrLoadModule('/sim/careful.js')
const { legalActions } = await vite.ssrLoadModule('/sim/policies.js')
const { seededRng, REFERENCE_POPULATION } = await vite.ssrLoadModule('/sim/run.js')

const monsters = s => s.room.filter(c => c && logic.isMonster(c))
const full = s => s.phase === 'descent' && s.room.filter(Boolean).length === 4
const holding = (s, id) => s.weapon?.inscribed === id
const offers = (s, ids) => s.phase === 'sanctuary' && s.boonChosen && s.forgeOpen
  && s.forgeGrants[s.forgeGrantIndex] === 'inscribe'
  && s.forgeChoices.filter(c => ids.includes(c.inscribed)).length

// A room is worth showing when the cards put a real choice on screen: some
// fights cost HP, others can be had for free.
const tension = s => monsters(s).reduce((n, c) => {
  const p = logic.previewMonsterDamage(s, c)
  const swing = logic.isWeaponUsableFor(s, c) ? p.weapon?.value : null
  const costs = [swing, p.bare?.value, p.thrown?.value].filter(v => typeof v === 'number')
  return n + (Math.max(...costs) > 0 ? 1 : 0) + (Math.min(...costs) === 0 ? 0.3 : 0) + (Math.min(...costs) > 0 ? 0.5 : 0)
}, 0)
// Kept to early and middle runs: the sidebar lists every Boon, so a late run
// is taller than the frame and gets scaled down.
const room = s => full(s) && s.boons.length <= 4 && s.sigilsEarned >= 1
  && s.room.every(c => !c.faceDown && !c.shrouded)
  && !(s.themeChildren?.length) ? tension(s) + (s.hp < s.maxHp ? 0.5 : 0) : 0

// name -> how good a picture of that thing a position makes (0 = not one).
const WANTED = {
  forge: s => (s.sigilsEarned <= 4 && offers(s, ['bow', 'axe', 'gravebane', 'houndsbane'])) || 0,
  bow: s => (holding(s, 'bow') && s.quiver?.length && monsters(s).length >= 3 ? room(s) : 0),
  axe: s => (holding(s, 'axe') && monsters(s).length >= 3 ? room(s) : 0),
  bane: s => {
    const suit = holding(s, 'gravebane') ? 'S' : holding(s, 'houndsbane') ? 'C' : null
    return suit && monsters(s).some(c => c.suit === suit) ? room(s) : 0
  },
  bound: s => (s.weapon?.lastSlain && monsters(s).length >= 3
    && monsters(s).some(c => c.rank > s.weapon.lastSlain.rank)
    && monsters(s).some(c => c.rank <= s.weapon.lastSlain.rank)
    ? room(s) : 0),
  boon: s => (s.phase === 'sanctuary' && !s.boonChosen && s.boonOffers.length === 3 && s.sigilsEarned === 3 ? 1 : 0),
  sanctuary: s => (s.phase === 'sanctuary' && s.boonChosen && !logic.forgeActive(s)
    && s.sigilsEarned >= 3 && s.sigilsEarned <= 4 ? s.kit.length : 0),
  trial: s => (full(s) && s.theme && s.sigilsEarned >= 4 && s.roomsEntered <= 1 ? 1 : 0),
}

function findPositions(seeds) {
  const found = {}
  for (let seed = 1; seed <= seeds; seed++) {
    let state = logic.createRun(seededRng(seed), { ...REFERENCE_POPULATION })
    for (let step = 0; step < 5000; step++) {
      for (const [name, rate] of Object.entries(WANTED)) {
        const score = rate(state)
        if (score > (found[name]?.score || 0)) found[name] = { score, seed, step, state: structuredCloneState(state) }
      }
      if (state.phase === 'victory' || state.phase === 'gameover') break
      state = carefulPolicy(state)
    }
  }
  return found
}
// The rng is a function and does not survive a save; the game reattaches its own.
function structuredCloneState(s) { return JSON.parse(JSON.stringify(s)) }

const found = findPositions(Number(process.env.SHOT_SEEDS || 300))
for (const name of Object.keys(WANTED)) {
  const f = found[name]
  console.log(f ? `position ${name}: seed ${f.seed}, step ${f.step}` : `position ${name}: NOT FOUND`)
}

// The moves the policy makes from a position, as clicks: slot and control.
function planClicks(start, rooms) {
  let state = { ...start, rng: seededRng(1) }
  const clicks = []
  const first = state.roomsEntered
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  while (state.phase === 'descent' && state.roomsEntered < first + rooms && clicks.length < 12) {
    const next = carefulPolicy(state)
    const action = legalActions(state).find(a => same(a.apply(state), next))
    if (!action) break
    clicks.push({ kind: action.kind, index: action.index })
    state = next
  }
  return clicks
}

// The position for the GIF: the bow or axe room whose next moves show the most.
const gif = ['bow', 'axe', 'bound'].map(n => found[n]).filter(Boolean)
  .map(f => ({ ...f, clicks: planClicks(f.state, 2) }))
  .sort((a, b) => b.clicks.length - a.clicks.length)[0]
await vite.close()

// -- The real build ----------------------------------------------------

const built = spawnSync('node', [join(root, 'scripts', 'build-itch.mjs')], { cwd: root, stdio: 'inherit' })
if (built.status !== 0) process.exit(built.status ?? 1)

const server = createHttp(async (req, res) => {
  let pathname = decodeURIComponent(new URL(req.url, BASE).pathname)
  if (!pathname.startsWith(MOUNT)) return void res.writeHead(404).end()
  pathname = pathname.slice(MOUNT.length) || '/'
  if (pathname.endsWith('/')) pathname += 'index.html'
  const filePath = normalize(join(distDir, pathname))
  if (!filePath.startsWith(distDir + sep)) return void res.writeHead(403).end()
  try {
    const body = await readFile(filePath)
    res.writeHead(200, { 'content-type': TYPES[extname(filePath)] || 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(PORT, HOST, resolve) })

async function open(page, state) {
  await page.addInitScript(({ state }) => {
    localStorage.setItem('scoundrel:tutorialCompleted', 'true')
    if (state) localStorage.setItem('scoundrel:save', JSON.stringify({ version: 1, state }))
  }, { state })
  await page.goto(BASE)
  await page.getByRole('button', { name: 'Home menu' }).waitFor({ timeout: 20_000 })
}

const intro = page => page.getByRole('button', { name: 'Dismiss trial intro' })
async function skipIntro(page) {
  if (await intro(page).count()) await page.keyboard.press('Space')
  await intro(page).waitFor({ state: 'detached', timeout: 10_000 })
}

const shots = [
  { name: '01-bow.png', from: 'bow' },
  { name: '02-forge.png', from: 'forge' },
  { name: '03-axe.png', from: 'axe' },
  { name: '04-boon.png', from: 'boon' },
  { name: '05-trial.png', from: 'trial', keepIntro: true },
  { name: '06-bane.png', from: 'bane' },
  { name: '07-binding.png', from: 'bound' },
  { name: '08-sanctuary.png', from: 'sanctuary' },
  { name: '09-phone.png', from: 'axe', viewport: { width: 390, height: 754 }, scale: 3 },
]

mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch()
try {
  for (const shot of shots) {
    if (!found[shot.from]) { console.warn(`skipped ${shot.name}: no position`); continue }
    const page = await browser.newPage({ viewport: shot.viewport || VIEWPORT, deviceScaleFactor: shot.scale || 1.5 })
    await open(page, found[shot.from].state)
    if (shot.keepIntro) await intro(page).waitFor()
    else await skipIntro(page)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1200)
    const spill = await page.evaluate(() => {
      const el = document.querySelector('.stage')
      return { content: el?.scrollHeight, frame: innerHeight }
    })
    if (spill.content > spill.frame) console.log(`  ${shot.name}: scaled to fit (${spill.content}px into ${spill.frame}px)`)
    await page.screenshot({ path: join(outDir, shot.name) })
    console.log(`wrote docs/itch/${shot.name}`)
    await page.close()
  }

  // -- GIF: real clicks on the real build -------------------------------
  const videoDir = mkdtempSync(join(tmpdir(), 'sigil-gif-'))
  const context = await browser.newContext({ viewport: VIEWPORT, recordVideo: { dir: videoDir, size: VIEWPORT } })
  const page = await context.newPage()
  const born = Date.now()
  await open(page, gif.state)
  await skipIntro(page)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(1200)
  const lead = (Date.now() - born) / 1000
  const slots = page.locator('div.grid.relative.z-10 > *')
  for (const click of gif.clicks) {
    const target = click.kind === 'flee' ? page.getByRole('button', { name: 'Flee the room' })
      : click.kind === 'play' ? slots.nth(click.index).locator('.card-face').first()
        : slots.nth(click.index).getByRole('button', { name: click.kind === 'throw' ? /Throw/ : /Bare hands/ })
    await target.hover()
    await page.waitForTimeout(500)
    await target.click()
    await page.mouse.move(5, 795)
    await page.waitForTimeout(900)
  }
  await page.waitForTimeout(800)
  const video = page.video()
  await context.close()
  const out = join(outDir, 'gameplay.gif')
  const ff = spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', lead.toFixed(2), '-i', await video.path(), '-vf',
    'fps=10,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    out], { stdio: 'inherit' })
  rmSync(videoDir, { recursive: true, force: true })
  if (ff.status !== 0) throw new Error('ffmpeg failed; no GIF written')
  console.log(`wrote docs/itch/gameplay.gif (${(statSync(out).size / 1048576).toFixed(2)} MB, ${gif.clicks.length} moves)`)
} finally {
  await browser.close()
  await new Promise(resolve => server.close(resolve))
}
