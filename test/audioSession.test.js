import { describe, test, expect, vi, afterEach } from 'vitest'

// How the game shares the speaker on iOS/iPadOS (issue 50).
//
// `playback` plays through the silent switch but stops the player's music or
// podcast; `ambient` mixes with it but the switch mutes the game. It was always
// `playback`, even muted. Now `ambient` unless the player opts in and the game
// can be heard. The type has to be set before the AudioContext exists, so both
// events land in one log and their order is really compared.

async function load({ stored = {}, session = 'ok' } = {}) {
  const log = []
  const store = new Map(Object.entries(stored))
  vi.resetModules()
  vi.doMock('howler', () => ({
    Howl: class { constructor(opts) { this.opts = opts } volume() {} play() {} },
    // Howler.mute() is what first creates the AudioContext.
    Howler: { mute: () => log.push('context') },
  }))
  vi.stubGlobal('localStorage', { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) })
  vi.stubGlobal('navigator', session === 'none' ? {} : {
    audioSession: Object.defineProperty({}, 'type', {
      set(v) { if (session === 'hostile') throw new TypeError('nope'); log.push(`session:${v}`) },
      get() { return 'auto' },
    }),
  })
  const { audio } = await import('../src/games/scoundrel/audio.js')
  const type = () => log.filter(e => e.startsWith('session:')).at(-1)
  return { audio, log, type, store }
}

const OPTED_IN = { 'scoundrel:playInSilentMode': 'true' }

afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock('howler') })

describe('audio session', () => {
  test('a default launch mixes with other audio, and never asks for the focus', async () => {
    const { log, type } = await load()
    expect(type()).toBe('session:ambient')
    expect(log).not.toContain('session:playback')
  })

  test.each([['default', {}], ['opted in', OPTED_IN]])('asks before the AudioContext exists (%s)', async (_, stored) => {
    const { log } = await load({ stored })
    expect(log.findIndex(e => e.startsWith('session:'))).toBe(0)
    expect(log.indexOf('context')).toBeGreaterThan(0)
  })

  test('opted in and audible plays through silent mode', async () => {
    expect((await load({ stored: OPTED_IN })).type()).toBe('session:playback')
  })

  test.each([
    ['muted', { 'scoundrel:muted': 'true' }],
    ['both volumes at zero', { 'scoundrel:musicVolume': '0', 'scoundrel:sfxVolume': '0' }],
  ])('opted in but %s leaves other audio alone', async (_, stored) => {
    const { log } = await load({ stored: { ...OPTED_IN, ...stored } })
    expect(log).not.toContain('session:playback')
  })

  test('one channel still audible counts as audible', async () => {
    expect((await load({ stored: { ...OPTED_IN, 'scoundrel:musicVolume': '0' } })).type()).toBe('session:playback')
  })

  test('the setting applies at once and persists', async () => {
    const { audio, type, store } = await load()
    audio.setPlayInSilentMode(true)
    expect(type()).toBe('session:playback')
    expect(store.get('scoundrel:playInSilentMode')).toBe('true')
    audio.setPlayInSilentMode(false)
    expect(type()).toBe('session:ambient')
    expect(store.get('scoundrel:playInSilentMode')).toBe('false')
  })

  test('mute and the volume sliders re-apply it', async () => {
    const { audio, type } = await load({ stored: OPTED_IN })
    audio.setMuted(true)
    expect(type()).toBe('session:ambient')
    audio.setMuted(false)
    expect(type()).toBe('session:playback')
    audio.setMusicVolume(0)
    expect(type()).toBe('session:playback')
    audio.setSfxVolume(0)
    expect(type()).toBe('session:ambient')
    audio.setMusicVolume(0.5)
    expect(type()).toBe('session:playback')
  })

  test.each(['none', 'hostile'])('a browser whose audioSession is %s still loads and toggles', async session => {
    const { audio, log } = await load({ session })
    expect(log).toContain('context')
    expect(() => audio.setPlayInSilentMode(true)).not.toThrow()
    expect(audio.playsInSilentMode).toBe(true)
  })
})
