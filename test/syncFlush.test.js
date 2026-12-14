// The tab-hide flush has to fit a keepalive request (issue 53).
//
// flushSync posts with `keepalive: true` so the last moves of a session
// survive the tab closing, and browsers refuse a keepalive body over 64 KB.
// A signed-in player's snapshot carries their whole history, about 2.2 KB a
// run, so past ~30 runs every flush threw before it left the page and
// syncNow swallowed the error. These tests hold the body to the cap, and
// check that sending fewer runs never costs the server one.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mergeProfiles, runKey } from '../api/_lib/merge'
import {
  buildSyncBody, flushSync, scheduleSync, hasPendingSync, KEEPALIVE_BODY_BUDGET,
} from '../src/utils/cloudSync'
import { installLocalStorage, uninstallLocalStorage } from './support/localStorage'

const ACCOUNT = 'sub-heavy-player'
const HISTORY_KEY = `scoundrel:history:${ACCOUNT}`
const SAVE_KEY = 'scoundrel:save'
const BROWSER_KEEPALIVE_CAP = 64 * 1024

const bytes = text => new TextEncoder().encode(text).length

/** A run record at the size buildRunRecord produces (2.1 to 3.3 KB measured). */
function run(i) {
  return {
    id: `rec-${i}`,
    accountId: ACCOUNT,
    startedAt: 1_700_000_000_000 + i * 60_000,
    runSeed: `seed-${i}`,
    outcome: i % 7 === 0 ? 'victory' : 'death',
    // Padding stands in for the per-room log and boon picks a real record holds.
    rooms: Array.from({ length: 12 }, (_, r) => ({ room: r, cards: 'x'.repeat(180) })),
  }
}

function heavyHistory(n) {
  return Array.from({ length: n }, (_, i) => run(i))
}

function stubFetch() {
  const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: {} }) }))
  globalThis.fetch = fetchMock
  return fetchMock
}

let storage
beforeEach(() => {
  storage = installLocalStorage({ 'scoundrel:session': 'token-1' })
})
afterEach(async () => {
  // Leave no debounce timer behind for the next test.
  await flushSync(ACCOUNT)
  vi.useRealTimers()
  delete globalThis.fetch
  uninstallLocalStorage()
})

describe('buildSyncBody', () => {
  it('measures a 200-run snapshot well past the keepalive cap, so the bound is doing work', () => {
    storage.setItem(HISTORY_KEY, JSON.stringify(heavyHistory(200)))
    const { body, keepalive } = buildSyncBody(ACCOUNT)
    expect(keepalive).toBe(false)
    expect(bytes(body)).toBeGreaterThan(BROWSER_KEEPALIVE_CAP * 4)
    expect(JSON.parse(body).data.history).toHaveLength(200)
  })

  it('keeps a keepalive body with 200 stored runs under the cap', () => {
    storage.setItem(HISTORY_KEY, JSON.stringify(heavyHistory(200)))
    const { body, keepalive } = buildSyncBody(ACCOUNT, { keepalive: true })
    expect(keepalive).toBe(true)
    expect(bytes(body)).toBeLessThanOrEqual(KEEPALIVE_BODY_BUDGET)
    expect(KEEPALIVE_BODY_BUDGET).toBeLessThan(BROWSER_KEEPALIVE_CAP)
  })

  it('sends the newest runs that fit, and as many as fit', () => {
    // Stored out of order, to show it sorts rather than trusting the order.
    const history = heavyHistory(200)
    storage.setItem(HISTORY_KEY, JSON.stringify([...history].reverse()))
    const sent = JSON.parse(buildSyncBody(ACCOUNT, { keepalive: true }).body).data.history
    expect(sent.length).toBeGreaterThan(5)
    expect(sent.map(r => r.id)).toEqual(history.slice(-sent.length).map(r => r.id))
    // One more run would not have fit.
    const oneMore = JSON.stringify({ data: { ...JSON.parse(buildSyncBody(ACCOUNT).body).data, history: history.slice(-(sent.length + 1)) } })
    expect(bytes(oneMore)).toBeGreaterThan(KEEPALIVE_BODY_BUDGET)
  })

  it('leaves a small snapshot whole', () => {
    storage.setItem(HISTORY_KEY, JSON.stringify(heavyHistory(5)))
    const { body, keepalive } = buildSyncBody(ACCOUNT, { keepalive: true })
    expect(keepalive).toBe(true)
    expect(JSON.parse(body).data.history).toHaveLength(5)
  })

  it('drops keepalive rather than sending a body the browser would refuse', () => {
    storage.setItem(SAVE_KEY, JSON.stringify({ version: 1, savedAt: 5, state: { pad: 'y'.repeat(70_000) } }))
    const { body, keepalive } = buildSyncBody(ACCOUNT, { keepalive: true })
    expect(keepalive).toBe(false)
    expect(JSON.parse(body).data.save.savedAt).toBe(5)
  })

  it('never costs the server a stored run', () => {
    const history = heavyHistory(200)
    const stored = { history }
    storage.setItem(HISTORY_KEY, JSON.stringify(history))
    const trimmed = JSON.parse(buildSyncBody(ACCOUNT, { keepalive: true }).body).data
    expect(trimmed.history.length).toBeLessThan(200)
    const merged = mergeProfiles(stored, trimmed)
    expect(merged.history.map(runKey)).toEqual(history.map(runKey))
  })
})

describe('flushSync', () => {
  it('sends nothing when no sync is pending', async () => {
    const fetchMock = stubFetch()
    expect(hasPendingSync()).toBe(false)
    await flushSync(ACCOUNT)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends one bounded keepalive request for a pending sync, then nothing', async () => {
    vi.useFakeTimers()
    const fetchMock = stubFetch()
    storage.setItem(HISTORY_KEY, JSON.stringify(heavyHistory(200)))
    scheduleSync(ACCOUNT)
    expect(hasPendingSync()).toBe(true)
    // visibilitychange and pagehide both fire on close.
    await flushSync(ACCOUNT)
    await flushSync(ACCOUNT)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, init] = fetchMock.mock.calls[0]
    expect(init.keepalive).toBe(true)
    expect(bytes(init.body)).toBeLessThanOrEqual(KEEPALIVE_BODY_BUDGET)
    // The debounce it replaced never fires a second request.
    await vi.advanceTimersByTimeAsync(10_000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('resends a debounced sync still in flight, since an unload would cancel it', async () => {
    vi.useFakeTimers()
    let release
    const fetchMock = vi.fn(init => (init && fetchMock.mock.calls.length === 1
      ? new Promise(r => { release = r })
      : Promise.resolve({ ok: true, status: 200, json: async () => ({ data: {} }) })))
    globalThis.fetch = (url, init) => fetchMock(init)
    scheduleSync(ACCOUNT)
    await vi.advanceTimersByTimeAsync(3_000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0].keepalive).toBe(false)
    expect(hasPendingSync()).toBe(true)
    await flushSync(ACCOUNT)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0].keepalive).toBe(true)
    release({ ok: true, status: 200, json: async () => ({ data: {} }) })
    await vi.advanceTimersByTimeAsync(0)
    expect(hasPendingSync()).toBe(false)
  })

  it('is settled once the debounced sync lands', async () => {
    vi.useFakeTimers()
    const fetchMock = stubFetch()
    scheduleSync(ACCOUNT)
    await vi.advanceTimersByTimeAsync(3_000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(hasPendingSync()).toBe(false)
    await flushSync(ACCOUNT)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
