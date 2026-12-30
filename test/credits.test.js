// Issue 58: the shipped art and sound must be owed only to people the Credits
// screen names, and the spade must never go back to a borrowed character
// design. Read as text, because a licence breach breaks no build.

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = name => readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), 'utf8')
const ICONS = read('src/games/scoundrel/components/SuitIcon.jsx')
const CREDITS = read('src/games/scoundrel/components/modals.jsx').split('export function CreditsModal')[1]

describe('icon credits', () => {
  it('no source file carries the old spade drawing', () => {
    for (const file of ['src/games/scoundrel/components/SuitIcon.jsx', 'scripts/itch-banner.svg']) {
      expect(read(file), file).not.toContain('M256.16 15.822c-74.685')
      expect(read(file), file).not.toMatch(/harry|dark mark/i)
    }
  })

  it('the Credits screen names every game-icons author the icon file uses', () => {
    for (const author of ['Lorc', 'Delapouite', 'Sbed']) {
      expect(ICONS, `${author} in SuitIcon.jsx`).toContain(author)
      expect(CREDITS, `${author} in Credits`).toContain(author)
    }
    expect(CREDITS).toMatch(/CC-BY 3\.0, some modified/)
  })

  it('and the sound authors whose licences ask for it', () => {
    expect(CREDITS).toMatch(/Philippe Groarke, CC-BY-SA 3\.0/)
    expect(CREDITS).toMatch(/hjm, CC-BY 3\.0/)
  })
})

describe('music credit', () => {
  it('says only what is true of the music, not of the icons', () => {
    const music = CREDITS.split('Music by Kevin MacLeod')[1].split('</p>')[0]
    expect(music).toContain('CC-BY 3.0')
    expect(music).not.toMatch(/modified|skulls/i)
  })
})
