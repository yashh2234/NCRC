/** A tender summary in its own browser tab: the same app, opened at /tender-summary?id=12 (older links: #tender-summary?id=12) */

const appUrl = () => `${window.location.origin}${import.meta.env.BASE_URL}`

/** The tender whose summary this tab shows, or null when this is not such a tab */
export const TENDER_SUMMARY_TAB: number | null = (() => {
  const legacy = window.location.hash.startsWith('#tender-summary')
  if (!legacy && window.location.pathname.replace(/\/+$/, '') !== '/tender-summary') return null
  const id = Number(new URLSearchParams(legacy ? window.location.hash.split('?')[1] ?? '' : window.location.search).get('id'))
  return id > 0 ? id : null
})()

/** Call it straight from the click (pop-up blockers) */
export function openTenderSummaryTab(id: number): void {
  const w = window.open(`${appUrl()}tender-summary?id=${id}`, `ncrc_tender_${id}`)
  if (w) w.focus()
  else window.alert('Allow pop-ups for this site to open the summary in a new tab.')
}
