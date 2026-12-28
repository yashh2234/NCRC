/**
 * Wide tables on the computer: the side-scroll bar sits on top of the table, not at the bottom.
 * Every table's nearest side-scrolling box gets a thin bar just above it that scrolls with it; the box's own bar is
 * hidden. Boxes that also scroll up and down keep their own bars. Not in the phone app (tables are swiped there), nor
 * in the lab test results (their bar stays at the bottom).
 */
const BAR = 'top-scroll'
const bars = new Map<HTMLElement, { bar: HTMLDivElement; inner: HTMLDivElement; size: ResizeObserver }>()

function scrollBox(table: HTMLTableElement): HTMLElement | null {
  let el = table.parentElement
  for (let depth = 0; el && depth < 4; depth += 1, el = el.parentElement) {
    const x = getComputedStyle(el).overflowX
    if (x === 'auto' || x === 'scroll') return el
  }
  return null
}

function update(box: HTMLElement): void {
  const entry = bars.get(box)
  if (!entry) return
  const wide = box.scrollWidth > box.clientWidth + 1
  const upDown = /(auto|scroll)/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight + 1
  const show = wide && !upDown
  entry.bar.style.display = show ? '' : 'none'
  box.classList.toggle('top-scrolled', show)
  box.classList.toggle('top-scrolled--joined', show && entry.bar.classList.contains('top-scroll--joined'))
  entry.inner.style.width = `${box.scrollWidth}px`
  entry.bar.scrollLeft = box.scrollLeft
}

function attach(box: HTMLElement): void {
  if (bars.has(box) || !box.parentElement) return
  const bar = document.createElement('div')
  bar.className = BAR
  bar.setAttribute('aria-hidden', 'true')
  const inner = document.createElement('div')
  bar.appendChild(inner)
  box.parentElement.insertBefore(bar, box)
  // The scroll area is the box itself (border, rounded corners): the bar becomes the box's top, so it sits inside it
  const cs = getComputedStyle(box)
  if (parseFloat(cs.borderTopWidth) > 0) {
    Object.assign(bar.style, {
      borderTop: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`,
      borderLeft: `${cs.borderLeftWidth} ${cs.borderLeftStyle} ${cs.borderLeftColor}`,
      borderRight: `${cs.borderRightWidth} ${cs.borderRightStyle} ${cs.borderRightColor}`,
      borderTopLeftRadius: cs.borderTopLeftRadius, borderTopRightRadius: cs.borderTopRightRadius,
      background: cs.backgroundColor, marginTop: cs.marginTop,
    })
    bar.classList.add('top-scroll--joined')
  }
  // Each side moves the other (only when they differ, so they never echo back and forth)
  bar.addEventListener('scroll', () => { if (box.scrollLeft !== bar.scrollLeft) box.scrollLeft = bar.scrollLeft })
  box.addEventListener('scroll', () => { if (bar.scrollLeft !== box.scrollLeft) bar.scrollLeft = box.scrollLeft })
  const size = new ResizeObserver(() => update(box))
  size.observe(box)
  const table = box.querySelector('table')
  if (table) size.observe(table)
  bars.set(box, { bar, inner, size })
  update(box)
}

function scan(): void {
  // Boxes React took away (or moved): drop their bars
  for (const [box, entry] of bars) {
    if (!box.isConnected || entry.bar.nextElementSibling !== box) {
      entry.size.disconnect()
      entry.bar.remove()
      box.classList.remove('top-scrolled', 'top-scrolled--joined')
      bars.delete(box)
    }
  }
  if (document.querySelector('.m-app')) return
  for (const table of document.querySelectorAll('table')) {
    // Lab test results (entering a lab / final report): their own bar, at the bottom
    if (table.closest('.m-app, .top-scroll, .lab-results')) continue
    const box = scrollBox(table)
    if (box) attach(box)
  }
  for (const box of bars.keys()) update(box)
}

export function installTopScrollbars(): void {
  let queued = false
  const later = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => { queued = false; scan() })
  }
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true })
  window.addEventListener('resize', later)
  later()
}
