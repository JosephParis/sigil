// Sharing a link the way a phone shares anything: the system share sheet,
// where the player picks Messages, WhatsApp or whatever else they have.
// Where there is no sheet (most desktop browsers), or it fails for a reason
// other than the player closing it, the link goes to the clipboard instead
// and `onCopied` says so on screen.
//
// Call it straight from a click handler: browsers only open the sheet, and
// only allow a clipboard write, during the click that asked for it.
//
// `copy` is what the clipboard gets on the fallback: the bare link by
// default, which is what "Link copied" promises.
//
// Resolves to 'shared', 'cancelled', 'copied' or 'failed'.
export async function shareLink({ title, text, url, copy = url, onCopied, onFailed }, nav = globalThis.navigator) {
  const payload = { title, text, url }
  if (typeof nav?.share === 'function' && nav.canShare?.(payload) !== false) {
    try {
      await nav.share(payload)
      return 'shared'
    } catch (err) {
      // The player closed the sheet: that is an answer, not a failure.
      if (err?.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await nav.clipboard.writeText(copy)
    onCopied?.()
    return 'copied'
  } catch {
    if (copyBySelection(copy)) {
      onCopied?.()
      return 'copied'
    }
    onFailed?.()
    return 'failed'
  }
}

// The old way: select the text in a throwaway field and copy the selection.
// itch.io's frame does not grant clipboard-write, so the call above always
// throws there, but this needs only the click. Focus goes back where it was, so
// a keyboard player does not lose their place.
function copyBySelection(text, doc = globalThis.document) {
  if (typeof doc?.execCommand !== 'function') return false
  const back = doc.activeElement
  const field = doc.createElement('textarea')
  field.value = text
  field.readOnly = true
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'
  doc.body.appendChild(field)
  try {
    field.select()
    return doc.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
    back?.focus?.({ preventScroll: true })
  }
}
