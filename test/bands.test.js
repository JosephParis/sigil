// The admin dashboard's survival bands (src/admin/bands.js).
//
// The Trials table tints each theme "punishing", "soft" or "ok" against its
// tier's target band. Those tints are what balance decisions get read off, and
// nothing checked them: a band typed wrong, an off-by-one at the tolerance
// edge, or a verdict drawn from a five-run sample would all look plausible on
// the dashboard. These tests pin the bands to WINRATE_TARGETS.md, where they
// are written down, and pin the verdict rule to that doc's decision rule.

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  bandForTheme, bandVerdict, BAND_TOLERANCE, VERDICT_MIN_DECISIVE,
} from '../src/admin/bands'
import { THEMES } from '../src/games/scoundrel/themes'

const TARGETS = readFileSync(
  fileURLToPath(new URL('../WINRATE_TARGETS.md', import.meta.url)), 'utf8',
)

// The "Per-tier survival bands" table, read as { Quiet: [96, 98], 'Tier 1': [94, 96], ... }.
function docBands() {
  const section = TARGETS.split('## Per-tier survival bands')[1].split('\n## ')[0]
  const rows = {}
  for (const m of section.matchAll(/^\|\s*(Quiet|Tier \d)\s*\|[^|]*\|\s*(\d+)-(\d+)%\s*\|/gm)) {
    rows[m[1]] = [Number(m[2]), Number(m[3])]
  }
  return rows
}

const themeOfTier = n => Object.values(THEMES).find(t => t.tier === n).id

describe('bandForTheme', () => {
  it('matches every row of the WINRATE_TARGETS band table', () => {
    const doc = docBands()
    expect(Object.keys(doc).sort()).toEqual(['Quiet', 'Tier 1', 'Tier 2', 'Tier 3', 'Tier 4', 'Tier 5'])

    const quiet = bandForTheme('the_quiet')
    expect([quiet.low, quiet.high]).toEqual(doc.Quiet)
    for (let n = 1; n <= 5; n++) {
      const band = bandForTheme(themeOfTier(n))
      expect([band.low, band.high], `Tier ${n}`).toEqual(doc[`Tier ${n}`])
    }
  })

  it('gives every tiered theme the band of its own tier', () => {
    for (const theme of Object.values(THEMES).filter(t => t.tier != null)) {
      expect(bandForTheme(theme.id), theme.id).toBe(bandForTheme(themeOfTier(theme.tier)))
    }
  })

  it('labels the bands the way the table column shows them', () => {
    expect(bandForTheme('the_quiet').label).toBe('Quiet')
    expect(bandForTheme(themeOfTier(3)).label).toBe('T3')
  })

  it('has no band for a theme it cannot place', () => {
    expect(bandForTheme('tutorial')).toBeNull() // real theme, no tier
    expect(bandForTheme('no_such_theme')).toBeNull() // id from an older record
    expect(bandForTheme(undefined)).toBeNull()
    expect(bandForTheme(null)).toBeNull()
  })
})

describe('bandVerdict', () => {
  const band = { low: 87, high: 90 }
  const enough = VERDICT_MIN_DECISIVE

  it('uses the ~3 point slack from the decision rule', () => {
    expect(BAND_TOLERANCE).toBe(3)
  })

  it('calls a rate inside the band ok', () => {
    expect(bandVerdict(band, 87, enough)).toBe('ok')
    expect(bandVerdict(band, 88.5, enough)).toBe('ok')
    expect(bandVerdict(band, 90, enough)).toBe('ok')
  })

  it('leaves a rate within the tolerance of either edge ok, inclusive', () => {
    expect(bandVerdict(band, 84, enough)).toBe('ok')
    expect(bandVerdict(band, 93, enough)).toBe('ok')
  })

  it('calls a rate past the tolerance below the band punishing', () => {
    expect(bandVerdict(band, 83.9, enough)).toBe('punishing')
    expect(bandVerdict(band, 0, enough)).toBe('punishing')
  })

  it('calls a rate past the tolerance above the band soft', () => {
    expect(bandVerdict(band, 93.1, enough)).toBe('soft')
    expect(bandVerdict(band, 100, enough)).toBe('soft')
  })

  it('stays silent below the sample floor, and speaks at it', () => {
    expect(bandVerdict(band, 50, enough - 1)).toBeNull()
    expect(bandVerdict(band, 50, 0)).toBeNull()
    expect(bandVerdict(band, 50, enough)).toBe('punishing')
  })

  it('judges when no sample size is given', () => {
    expect(bandVerdict(band, 50, undefined)).toBe('punishing')
    expect(bandVerdict(band, 50, null)).toBe('punishing')
  })

  it('returns null with no band or no rate', () => {
    expect(bandVerdict(null, 50, enough)).toBeNull()
    expect(bandVerdict(band, null, enough)).toBeNull()
    expect(bandVerdict(band, undefined, enough)).toBeNull()
  })

  it('reads a rate of zero as a rate, not as missing', () => {
    expect(bandVerdict(band, 0, enough)).toBe('punishing')
  })

  it('reproduces the doc example: a Tier 4 theme clearing at 70% is off-band', () => {
    expect(bandVerdict(bandForTheme(themeOfTier(4)), 70, enough)).toBe('punishing')
  })
})
