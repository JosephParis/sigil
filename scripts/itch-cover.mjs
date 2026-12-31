/**
 * The itch.io cover (630x500), drawn from the game's own card art and font.
 *   node scripts/itch-cover.mjs
 * Icons are from game-icons.net (CC BY 3.0); any page showing this needs the credit.
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const src = await readFile(new URL('../src/games/scoundrel/components/SuitIcon.jsx', import.meta.url), 'utf8')
const icon = key => {
  const m = src.match(new RegExp(`^\\s*${key.replace(/[[\]]/g, '\\$&')}: '([^']+)'`, 'm'))
  if (!m) throw new Error(`no icon path for ${key}`)
  return m[1]
}
const font = (await readFile(new URL('../src/fonts/Cinzel-700-latin.woff2', import.meta.url))).toString('base64')
const GREEN = '#0b5d34', RED = '#a3161b', INK = '#1c1713'
const card = (d, color, w, x, y, rot, z) => `<div class="card" style="width:${w}px;height:${w * 1.42}px;left:${x}px;top:${y}px;transform:translate(-50%,-50%) rotate(${rot}deg);z-index:${z}">
  <svg viewBox="0 0 512 512" style="width:80%"><path fill="${color}" fill-rule="${d === icon('[SPADE]') ? 'evenodd' : 'nonzero'}" d="${d}"/></svg></div>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 630, height: 500 } })
await page.setContent(`<style>
  @font-face{font-family:C;src:url(data:font/woff2;base64,${font})}
  *{box-sizing:border-box}body{margin:0;width:630px;height:500px;overflow:hidden;position:relative;
    background:radial-gradient(circle at 50% 38%,#ffb938 0,#b4500f 24%,#4a1513 52%,#120a10 88%)}
  .rays{position:absolute;inset:-50%;background:repeating-conic-gradient(from 0deg at 50% 44%,rgba(255,214,120,.13) 0 6deg,transparent 6deg 15deg)}
  .card{position:absolute;display:flex;align-items:center;justify-content:center;border-radius:7%/5%;
    background:linear-gradient(160deg,#fbeccb,#e2c48e);box-shadow:0 10px 26px rgba(0,0,0,.65)}
  .fade{position:absolute;left:0;right:0;bottom:0;height:46%;background:linear-gradient(transparent,rgba(10,5,8,.94) 72%);z-index:8}
  h1{position:absolute;z-index:9;margin:0;left:0;right:0;top:408px;transform:translateY(-50%);text-align:center;
    font:700 150px/1 C;letter-spacing:.05em;text-indent:.05em;color:#ffd25a;
    text-shadow:0 .03em 0 #8a4a08,0 .06em .18em #000,0 0 .5em rgba(255,150,30,.55)}
</style><div class="rays"></div>
${card(icon('gravebane'), RED, 138, 66, 232, -19, 1)}${card(icon('[HEART]'), RED, 138, 564, 232, 19, 1)}
${card(icon('[CLUB]'), GREEN, 156, 188, 200, -10, 2)}${card(icon('[DIAMOND]'), RED, 156, 442, 200, 10, 2)}
${card(icon('[SPADE]'), INK, 184, 315, 182, 0, 3)}
<div class="fade"></div><h1>SIGIL</h1>`)
await page.evaluate(() => document.fonts.load('700 100px C'))
await page.screenshot({ path: fileURLToPath(new URL('../docs/itch/cover.png', import.meta.url)) })
await browser.close()
