import { isStandalone } from './pwa'

/** On the phone app a print window has no browser bar: nothing to tap to get back */
const onPhone = (): boolean =>
  isStandalone() || window.matchMedia('(max-width: 900px)').matches || window.matchMedia('(pointer: coarse)').matches

/**
 * Puts a "Back" bar at the top of a print window (phone / installed app only; it does not print).
 * Back closes the window; if the phone will not close it, it goes to the app.
 */
export function addPrintBackBar(w: Window | null): void {
  if (!w || w.closed || !onPhone()) return
  const doc = w.document
  if (!doc.body || doc.getElementById('ncrc-back-bar')) return
  const appUrl = window.location.href
  const style = doc.createElement('style')
  style.textContent = `
    #ncrc-back-bar { position: sticky; top: 0; z-index: 2147483647; display: flex; align-items: center; gap: 10px; padding: 10px 12px;
      background: #fff; border-bottom: 1px solid #e2e8f0; box-shadow: 0 1px 4px rgba(15,23,42,.08); font: 600 15px system-ui, sans-serif; }
    #ncrc-back-bar button { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 8px; font: inherit; cursor: pointer;
      border: 1px solid #cbd5e1; background: #fff; color: #0f172a; }
    #ncrc-back-bar button.print { margin-left: auto; background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
    @media print { #ncrc-back-bar { display: none !important; } }`
  doc.head?.appendChild(style)
  const bar = doc.createElement('div')
  bar.id = 'ncrc-back-bar'
  bar.innerHTML = '<button type="button" class="back">&#8592; Back</button><button type="button" class="print">Print / PDF</button>'
  bar.querySelector<HTMLButtonElement>('.back')!.onclick = () => {
    w.close()
    // Still open: the phone did not let it close
    w.setTimeout(() => { if (!w.closed) w.location.href = appUrl }, 300)
  }
  bar.querySelector<HTMLButtonElement>('.print')!.onclick = () => w.print()
  doc.body.insertBefore(bar, doc.body.firstChild)
}

/**
 * What a print / file tab shows while it is being made: the logo in a blue ring drawing itself round (as the app's
 * loading screen), with the text under it
 */
export function waitingHtml(text: string): string {
  const safe = text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe}</title><style>
html,body{margin:0;height:100%;background:#f8fafc}
body{display:grid;place-items:center;font:500 15px system-ui,-apple-system,"Segoe UI",sans-serif;color:#64748b}
.l{display:flex;flex-direction:column;align-items:center;gap:14px}
.r{position:relative;width:120px;height:120px;display:grid;place-items:center}
.r svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.r circle{fill:none;stroke-width:5}
.t{stroke:#dbeafe}.f{stroke:#2563eb;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100;animation:f 1.6s ease-in-out infinite}
.r img{width:72px;height:auto}
@keyframes f{0%{stroke-dashoffset:100;opacity:1}75%{stroke-dashoffset:0;opacity:1}90%{stroke-dashoffset:0;opacity:1}100%{stroke-dashoffset:0;opacity:0}}
</style></head><body><div class="l" role="status"><div class="r"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="t" cx="60" cy="60" r="54"/><circle class="f" cx="60" cy="60" r="54" pathLength="100"/></svg>
<img src="${window.location.origin}/namotech-logo.png" alt=""></div><p style="margin:0">${safe}</p></div></body></html>`
}
