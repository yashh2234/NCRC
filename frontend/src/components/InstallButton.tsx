import { useEffect, useState } from 'react'
import { ArrowDown, Download, Share, SquarePlus, X } from 'lucide-react'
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
      <button type="button" className={className} title="Install the NCRC app on this device" aria-label={label}
        onClick={() => { if (kind === 'prompt') void promptInstall(); else setGuide(true) }}>
        <Download size={17} /> <span>{label}</span>
      </button>
      {guide ? <IosGuide onClose={() => setGuide(false)} /> : null}
    </>
  )
}

/**
 * iPhone / iPad in Safari, signed in, app not installed: a small banner at the top a few seconds after the app opens.
 * Closing it hides it for this visit only; it comes back on the next visit until the app is installed.
 * Tapping it opens the steps.
 */
export function IosInstallBanner() {
  const kind = useInstallState()
  const [shown, setShown] = useState(false)
  const [guide, setGuide] = useState(false)
  useEffect(() => {
    if (kind !== 'ios' || sessionStorage.getItem('hide_ios_install') === '1') return
    const timer = window.setTimeout(() => setShown(true), 3000)
    return () => window.clearTimeout(timer)
  }, [kind])
  if (kind !== 'ios' || (!shown && !guide)) return guide ? <IosGuide onClose={() => setGuide(false)} /> : null
  const close = () => { sessionStorage.setItem('hide_ios_install', '1'); setShown(false) }
  return (
    <>
      {shown ? (
        <div className="ios-banner" role="status">
          <img src="/icons/apple-touch-icon.png" alt="" width={36} height={36} />
          <button type="button" className="ios-banner__text" onClick={() => { setGuide(true); close() }}>
            <strong>Install the NCRC app</strong>
            <span>Tap <Share size={13} /> Share, then <SquarePlus size={13} /> Add to Home Screen</span>
          </button>
          <button type="button" className="ios-banner__close" aria-label="Close" onClick={close}><X size={18} /></button>
        </div>
      ) : null}
      {guide ? <IosGuide onClose={() => setGuide(false)} /> : null}
    </>
  )
}

const isIpad = () => /ipad/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** The three taps on iPhone / iPad, with an arrow at the Share button (bottom on iPhone, top right on iPad) */
function IosGuide({ onClose }: { onClose: () => void }) {
  const ipad = isIpad()
  return (
    <div className="ios-guide" role="dialog" aria-modal="true" aria-label="Install on iPhone" onClick={onClose}>
      <div className={`ios-guide__card${ipad ? ' ios-guide__card--top' : ''}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ios-guide__close" aria-label="Close" onClick={onClose}><X size={18} /></button>
        <strong>Install the NCRC app</strong>
        <ol>
          <li><span className="ios-guide__num">1</span> Tap <b><Share size={15} /> Share</b> {ipad ? 'at the top right' : 'at the bottom of Safari'}</li>
          <li><span className="ios-guide__num">2</span> Scroll and tap <b><SquarePlus size={15} /> Add to Home Screen</b></li>
          <li><span className="ios-guide__num">3</span> Tap <b>Add</b>. The app is on your home screen.</li>
        </ol>
        <small>Apple allows this only from the Share menu. Open this page in Safari if you do not see it.</small>
      </div>
      {ipad ? null : <ArrowDown className="ios-guide__arrow" size={40} />}
    </div>
  )
}
