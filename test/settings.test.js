// The settings singleton: how a player is credited on the board, and the card
// layout. The name rules (assigned / custom / anonymous, and which one a record
// carries) were only exercised indirectly, through cloudSync's view of storage.
// These drive the store itself, a fresh instance per test, against the real
// Storage contract.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { installLocalStorage, uninstallLocalStorage } from './support/localStorage'

const LAYOUT = 'scoundrel:cardLayout'
const HANDLE = 'scoundrel:leaderboardHandle'
const ANON = 'scoundrel:leaderboardAnonymous'
const SET_AT = 'scoundrel:leaderboardNameSetAt'
const DEVICE = 'scoundrel:deviceId'
const SYNCED = 'sigil:profile-synced'

/** A fresh singleton over the given storage; the module reads it at import. */
async function load(initial = {}) {
  const store = installLocalStorage({ [DEVICE]: 'device-a', ...initial })
  vi.resetModules()
  const mod = await import('../src/games/scoundrel/settings.js')
  return { settings: mod.settings, store, mod }
}

beforeEach(() => {
  globalThis.window = new EventTarget()
})

afterEach(() => {
  uninstallLocalStorage()
  delete globalThis.window
  vi.useRealTimers()
})

describe('loading from storage', () => {
  it('starts a new player on modern, unnamed choice, assigned name, not anonymous', async () => {
    const { settings } = await load()
    expect(settings.layout).toBe('modern')
    expect(settings.handle).toBe('')
    expect(settings.anonymous).toBe(false)
    expect(settings.nameSetAt).toBe(0)
    expect(settings.assignedName).toBeTruthy()
    expect(settings.effectiveName).toBe(settings.assignedName)
  })

  it('reads back saved choices', async () => {
    const { settings } = await load({ [LAYOUT]: 'classic', [HANDLE]: 'Mira', [ANON]: '1', [SET_AT]: '1234' })
    expect(settings.layout).toBe('classic')
    expect(settings.handle).toBe('Mira')
    expect(settings.anonymous).toBe(true)
    expect(settings.nameSetAt).toBe(1234)
  })

  it('falls back on an unknown layout and a garbage stamp', async () => {
    const { settings } = await load({ [LAYOUT]: 'fancy', [SET_AT]: 'soon' })
    expect(settings.layout).toBe('modern')
    expect(settings.nameSetAt).toBe(0)
  })

  it('sanitizes a stored handle that was written by hand', async () => {
    const { settings } = await load({ [HANDLE]: '  <b>Mira</b>!' })
    expect(settings.handle).toBe('bMirab')
  })

  it('survives storage that throws', async () => {
    vi.resetModules()
    globalThis.localStorage = {
      getItem() { throw new Error('denied') },
      setItem() { throw new Error('denied') },
      removeItem() { throw new Error('denied') },
    }
    const { settings } = await import('../src/games/scoundrel/settings.js')
    expect(settings.layout).toBe('modern')
    expect(settings.handle).toBe('')
    expect(settings.anonymous).toBe(false)
    settings.setHandle('Mira')
    settings.setCardLayout('classic')
    expect(settings.effectiveName).toBe('Mira')
    expect(settings.layout).toBe('classic')
  })
})

describe('effectiveName', () => {
  it('prefers a typed handle over the assigned name, trimmed', async () => {
    const { settings } = await load({ [HANDLE]: 'Mira ' })
    expect(settings.effectiveName).toBe('Mira')
  })

  it('is empty when the player opted out, even with a handle', async () => {
    const { settings } = await load({ [HANDLE]: 'Mira', [ANON]: '1' })
    expect(settings.effectiveName).toBe('')
  })

  it('keeps the same assigned name for the device across instances', async () => {
    const first = (await load()).settings.assignedName
    const second = (await load()).settings.assignedName
    expect(second).toBe(first)
  })
})

describe('setHandle', () => {
  it('persists, stamps and notifies', async () => {
    vi.useFakeTimers({ now: 5000 })
    const { settings, store } = await load()
    const fn = vi.fn()
    settings.subscribe(fn)
    settings.setHandle('Mira')
    expect(settings.handle).toBe('Mira')
    expect(store.getItem(HANDLE)).toBe('Mira')
    expect(settings.nameSetAt).toBe(5000)
    expect(store.getItem(SET_AT)).toBe('5000')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('does nothing for the same value', async () => {
    const { settings, store } = await load({ [HANDLE]: 'Mira' })
    const fn = vi.fn()
    settings.subscribe(fn)
    settings.setHandle('Mira')
    expect(fn).not.toHaveBeenCalled()
    expect(store.getItem(SET_AT)).toBeNull()
  })

  it('typing a name lifts the opt-out', async () => {
    const { settings, store } = await load({ [ANON]: '1' })
    settings.setHandle('Mira')
    expect(settings.anonymous).toBe(false)
    expect(store.getItem(ANON)).toBeNull()
    expect(settings.effectiveName).toBe('Mira')
  })

  it('clearing the field removes the key and does not re-apply the opt-out', async () => {
    const { settings, store } = await load({ [HANDLE]: 'Mira' })
    settings.setHandle('')
    expect(store.getItem(HANDLE)).toBeNull()
    expect(settings.anonymous).toBe(false)
    expect(settings.effectiveName).toBe(settings.assignedName)
  })

  it('whitespace alone is not a request to be named', async () => {
    const { settings } = await load({ [ANON]: '1' })
    settings.setHandle('   ')
    expect(settings.anonymous).toBe(true)
  })
})

describe('setAnonymous', () => {
  it('persists as "1", removes on false, and stamps each change', async () => {
    vi.useFakeTimers({ now: 100 })
    const { settings, store } = await load()
    settings.setAnonymous(true)
    expect(store.getItem(ANON)).toBe('1')
    expect(store.getItem(SET_AT)).toBe('100')
    vi.setSystemTime(200)
    settings.setAnonymous(false)
    expect(store.getItem(ANON)).toBeNull()
    expect(store.getItem(SET_AT)).toBe('200')
  })

  it('does nothing when unchanged', async () => {
    const { settings, store } = await load()
    const fn = vi.fn()
    settings.subscribe(fn)
    settings.setAnonymous(false)
    expect(fn).not.toHaveBeenCalled()
    expect(store.getItem(SET_AT)).toBeNull()
  })
})

describe('setCardLayout', () => {
  it('persists a known layout and notifies', async () => {
    const { settings, store } = await load()
    const fn = vi.fn()
    settings.subscribe(fn)
    settings.setCardLayout('classic')
    expect(settings.layout).toBe('classic')
    expect(store.getItem(LAYOUT)).toBe('classic')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('maps an unknown layout to the default', async () => {
    const { settings } = await load({ [LAYOUT]: 'classic' })
    settings.setCardLayout('fancy')
    expect(settings.layout).toBe('modern')
  })

  it('is not a name choice, so it leaves the stamp alone', async () => {
    const { settings, store } = await load()
    settings.setCardLayout('classic')
    expect(store.getItem(SET_AT)).toBeNull()
  })
})

describe('subscribe', () => {
  it('returns an unsubscribe', async () => {
    const { settings } = await load()
    const fn = vi.fn()
    const off = settings.subscribe(fn)
    off()
    settings.setCardLayout('classic')
    expect(fn).not.toHaveBeenCalled()
  })
})

describe('a sync writing the name back', () => {
  it('reloads the name choice and notifies', async () => {
    const { settings, store } = await load()
    const fn = vi.fn()
    settings.subscribe(fn)
    store.setItem(HANDLE, 'FromOtherDevice')
    store.setItem(SET_AT, '999')
    window.dispatchEvent(new Event(SYNCED))
    expect(settings.handle).toBe('FromOtherDevice')
    expect(settings.nameSetAt).toBe(999)
    expect(settings.effectiveName).toBe('FromOtherDevice')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('stays quiet when nothing changed', async () => {
    const { settings } = await load({ [HANDLE]: 'Mira' })
    const fn = vi.fn()
    settings.subscribe(fn)
    window.dispatchEvent(new Event(SYNCED))
    expect(fn).not.toHaveBeenCalled()
  })

  it('keeps the assigned name for a player still on it', async () => {
    const { settings, store } = await load()
    const before = settings.assignedName
    store.setItem(ANON, '1')
    window.dispatchEvent(new Event(SYNCED))
    expect(settings.anonymous).toBe(true)
    store.removeItem(ANON)
    window.dispatchEvent(new Event(SYNCED))
    expect(settings.assignedName).toBe(before)
    expect(settings.effectiveName).toBe(before)
  })
})
