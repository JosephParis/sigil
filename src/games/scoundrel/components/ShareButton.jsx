// A Share button: the phone's share sheet where there is one, the clipboard
// and a notice on screen where there is not (see utils/share.js).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { shareLink } from '../../../utils/share.js'

// The look every share button starts from; a panel can pass its own border
// and colours. The ::after box stretches the touch target to 44px without
// making the button taller than the ones beside it; it reaches 7px past a
// 30px button, so whatever holds one leaves at least that much room around
// it (gap-y-3.5 between wrapped rows). On a phone under 600px tall the end
// screen is already scaled down to fit and has no height to spare, so there
// the button is just itself, without the icon or the extra reach.
export const shareBtnBase =
  "relative inline-flex items-center justify-center gap-1.5 rounded-md border transition after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 after:content-[''] [@media(max-height:600px)]:max-md:after:hidden"

const defaultLook = 'px-3 py-1.5 text-[12px] border-rune/60 text-rune hover:border-rune hover:bg-rune/10'

export function ShareIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
      <path d="M16 6l-4-4-4 4" />
      <path d="M12 2v13" />
    </svg>
  )
}

// The notice after a copy. Drawn on <body> so a scaled stage does not shrink
// or clip it. A failed copy stays up, with the link to copy by hand.
//
// The live region is always there, empty until a copy: screen readers only
// announce a change inside a region they already know about.
function ShareToast({ toast, onDismiss }) {
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 bottom-6 z-[100] -translate-x-1/2 w-max max-w-[calc(100vw-2rem)]"
    >
      {toast && (
        <div
          data-testid="share-toast"
          className="panel panel-warm px-4 py-3 text-[13px] text-parchment shadow-lg flex items-center gap-3"
        >
          <span>
            {toast.message}
            {toast.url && <span className="block mt-1 font-mono text-[12px] text-rune break-all select-all">{toast.url}</span>}
          </span>
          {toast.sticky && (
            <button
              type="button"
              onClick={onDismiss}
              className="shrink-0 min-h-11 px-3 rounded-md border border-stone-700 text-[12px] text-slate-300 hover:text-parchment hover:border-rune/60 transition"
            >
              Close
            </button>
          )}
        </div>
      )}
    </div>,
    document.body,
  )
}

// `getShare` builds { title, text, url, copy? } at the moment of the click.
// `copiedMessage` is the notice after the clipboard fallback.
export function ShareButton({ getShare, label = 'Share', ariaLabel, copiedMessage = 'Link copied', className = defaultLook }) {
  const [toast, setToast] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const show = (next) => {
    clearTimeout(timer.current)
    setToast(next)
    if (!next.sticky) timer.current = setTimeout(() => setToast(null), 2500)
  }

  const share = () => {
    const payload = getShare()
    shareLink({
      ...payload,
      onCopied: () => show({ message: copiedMessage }),
      onFailed: () => show({ message: 'Could not copy. Share this link:', url: payload.url, sticky: true }),
    })
  }

  return (
    <>
      <button type="button" onClick={share} aria-label={ariaLabel} className={`${shareBtnBase} ${className}`}>
        <ShareIcon className="w-3.5 h-3.5 [@media(max-height:600px)]:max-md:hidden" />
        <span>{label}</span>
      </button>
      <ShareToast toast={toast} onDismiss={() => setToast(null)} />
    </>
  )
}
