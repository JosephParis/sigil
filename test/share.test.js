// shareLink: the phone's share sheet where there is one, the clipboard and a
// notice where there is not, and nothing at all when the player closes the
// sheet.

import { describe, it, expect, vi } from 'vitest'
import { shareLink } from '../src/utils/share.js'

const PAYLOAD = { title: 'Sigil', text: 'Play my Sigil dungeon K7Q2-M9XD', url: 'https://sigildeck.com/?seed=K7Q2-M9XD' }

function fakeNav({ share, canShare, write = vi.fn(async () => {}) } = {}) {
  return { share, canShare, clipboard: { writeText: write } }
}

describe('shareLink', () => {
  it('opens the share sheet with the title, text and link', async () => {
    const share = vi.fn(async () => {})
    const nav = fakeNav({ share })
    const onCopied = vi.fn()
    expect(await shareLink({ ...PAYLOAD, onCopied }, nav)).toBe('shared')
    expect(share).toHaveBeenCalledWith(PAYLOAD)
    expect(nav.clipboard.writeText).not.toHaveBeenCalled()
    expect(onCopied).not.toHaveBeenCalled()
  })

  it('does nothing more when the player closes the sheet', async () => {
    const share = vi.fn(async () => { throw new DOMException('closed', 'AbortError') })
    const nav = fakeNav({ share })
    const onCopied = vi.fn()
    expect(await shareLink({ ...PAYLOAD, onCopied }, nav)).toBe('cancelled')
    expect(nav.clipboard.writeText).not.toHaveBeenCalled()
    expect(onCopied).not.toHaveBeenCalled()
  })

  it('copies the link and says so where there is no share sheet', async () => {
    const nav = fakeNav()
    const onCopied = vi.fn()
    expect(await shareLink({ ...PAYLOAD, onCopied }, nav)).toBe('copied')
    expect(nav.clipboard.writeText).toHaveBeenCalledWith(PAYLOAD.url)
    expect(onCopied).toHaveBeenCalledOnce()
  })

  it('copies what it is told to, when a line goes with the link', async () => {
    const nav = fakeNav()
    await shareLink({ ...PAYLOAD, copy: `${PAYLOAD.text} ${PAYLOAD.url}` }, nav)
    expect(nav.clipboard.writeText).toHaveBeenCalledWith(`${PAYLOAD.text} ${PAYLOAD.url}`)
  })

  it('falls back to the clipboard when the sheet fails for another reason', async () => {
    const share = vi.fn(async () => { throw new DOMException('denied', 'NotAllowedError') })
    const nav = fakeNav({ share })
    const onCopied = vi.fn()
    expect(await shareLink({ ...PAYLOAD, onCopied }, nav)).toBe('copied')
    expect(onCopied).toHaveBeenCalledOnce()
  })

  it('skips a sheet that says it cannot take the link', async () => {
    const share = vi.fn(async () => {})
    const nav = fakeNav({ share, canShare: () => false })
    expect(await shareLink(PAYLOAD, nav)).toBe('copied')
    expect(share).not.toHaveBeenCalled()
  })

  it('reports a clipboard that refuses the write', async () => {
    const nav = fakeNav({ write: vi.fn(async () => { throw new Error('denied') }) })
    const onCopied = vi.fn()
    const onFailed = vi.fn()
    expect(await shareLink({ ...PAYLOAD, onCopied, onFailed }, nav)).toBe('failed')
    expect(onCopied).not.toHaveBeenCalled()
    expect(onFailed).toHaveBeenCalledOnce()
  })
})
