// A failed table setup must not outlive the request that hit it.
//
// api/_lib/runsTable.js and api/feedback.js cache their setup as a promise built
// with .then(), which settles once. Caching a rejected one made every later
// request on that warm instance fail until it was recycled. (The other ensure*
// helpers cache a bare Neon query, which is lazy and re-runs on each await.)

import { describe, it, expect, vi, beforeEach } from 'vitest'

process.env.DATABASE_URL = 'postgres://fake/unit-test'

// Text of the statement to reject, or null for a healthy database.
const db = { failOn: null }
const queries = []

function sqlTag(strings) {
  const text = strings.join('?')
  queries.push(text)
  if (db.failOn && text.includes(db.failOn)) return Promise.reject(new Error('db down'))
  return Promise.resolve(text.includes('returning hits') ? [{ hits: 1 }] : [])
}

vi.mock('@neondatabase/serverless', () => ({ neon: () => sqlTag }))

const ran = text => queries.filter(q => q.includes(text)).length

beforeEach(() => {
  // A fresh module is a cold instance: nothing cached.
  vi.resetModules()
  db.failOn = null
  queries.length = 0
})

describe('ensureRunsTable', () => {
  // First statement, a chained one, and one of the parallel indexes.
  it.each([
    'create table if not exists runs',
    'add column if not exists dev',
    'runs_seed_idx',
  ])('retries on the next call after "%s" fails', async statement => {
    const { ensureRunsTable } = await import('../api/_lib/runsTable.js')
    db.failOn = statement
    await expect(ensureRunsTable(sqlTag)).rejects.toThrow('db down')

    db.failOn = null
    await ensureRunsTable(sqlTag)
    expect(ran('create table if not exists runs')).toBe(2)
  })

  it('shares one setup between concurrent callers, and fails them all', async () => {
    const { ensureRunsTable } = await import('../api/_lib/runsTable.js')
    db.failOn = 'create table if not exists runs'
    const results = await Promise.allSettled([ensureRunsTable(sqlTag), ensureRunsTable(sqlTag)])
    expect(results.map(r => r.status)).toEqual(['rejected', 'rejected'])
    expect(ran('create table if not exists runs')).toBe(1)
  })

  it('runs the setup once when it succeeds', async () => {
    const { ensureRunsTable } = await import('../api/_lib/runsTable.js')
    await ensureRunsTable(sqlTag)
    await ensureRunsTable(sqlTag)
    expect(ran('create table if not exists runs')).toBe(1)
  })
})

describe('POST /api/feedback', () => {
  async function post(handler) {
    const res = { setHeader() {} }
    res.status = code => { res.statusCode = code; return res }
    res.json = () => res
    await handler({ method: 'POST', headers: {}, body: { message: 'hi' } }, res)
    return res.statusCode
  }

  it.each([
    'create table if not exists feedback',
    'feedback_created_idx',
  ])('takes the next note after "%s" fails', async statement => {
    const { default: handler } = await import('../api/feedback.js')
    db.failOn = statement
    expect(await post(handler)).toBe(500)

    db.failOn = null
    expect(await post(handler)).toBe(202)
  })

  it('runs the setup once when it succeeds', async () => {
    const { default: handler } = await import('../api/feedback.js')
    await post(handler)
    await post(handler)
    expect(ran('create table if not exists feedback')).toBe(1)
  })
})
