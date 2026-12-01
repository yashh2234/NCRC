import { useState } from 'react'
import { Download, Share, SquarePlus, X } from 'lucide-react'
import { promptInstall, useInstallState } from '../lib/pwa'

/**
 * "Install app": one click on Android and on the computer (Chrome / Edge). Apple lets no website install itself,
 * so on iPhone / iPad the same button opens the Share › Add to Home Screen steps instead.
 * Hidden once the app is installed (or where the browser cannot install it).
 */
export function InstallButton({ className = 'topbar-mail', label = 'Install app' }: { className?: string; label?: string }) {
  const kind = useInstallState()
  const [guide, setGuide] = useState(false)
  if (!kind) return null
  return (
    <>
      <button type="button" className={className} title="Install the Namotech App on this device" aria-label={label}
        onClick={() => { if (kind === 'prompt') void promptInstall(); else setGuide(true) }}>
        <Download size={17} /> <span>{label}</span>
      </button>
      {guide ? <IosGuide onClose={() => setGuide(false)} /> : null}
    </>
  )
}

const isIpad = () => /ipad/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** The three taps on iPhone / iPad, as a sheet from the bottom (Safari's Share button is in its own bar, below the page) */
function IosGuide({ onClose }: { onClose: () => void }) {
  const ipad = isIpad()
  return (
    <div className="ios-sheet" role="dialog" aria-modal="true" aria-label="Install on iPhone" onClick={onClose}>
      <div className="ios-sheet__card" onClick={(e) => e.stopPropagation()}>
        <div className="ios-sheet__head">
          <img src="/icons/apple-touch-icon.png" alt="" width={40} height={40} />
          <strong>Install the NCRC app</strong>
          <button type="button" className="ios-sheet__close" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </div>
        <ol className="ios-sheet__steps">
          <li><span className="ios-sheet__num">1</span><span>Tap <span className="ios-sheet__key"><Share size={16} /></span> <b>Share</b></span></li>
          <li><span className="ios-sheet__num">2</span><span>Tap <span className="ios-sheet__key"><SquarePlus size={16} /></span> <b>Add to Home Screen</b></span></li>
          <li><span className="ios-sheet__num">3</span><span>Tap <b>Add</b></span></li>
        </ol>
        <p className="ios-sheet__hint">{ipad ? 'Share is at the top right of Safari.' : 'Share is in Safari\u2019s bar below \u2193'} Not there? Open this page in Safari.</p>
        <button type="button" className="ios-sheet__ok" onClick={onClose}>Got it</button>
      </div>
    </div>
  )
}
