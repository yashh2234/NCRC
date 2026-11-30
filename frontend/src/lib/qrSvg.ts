import qrcode from 'qrcode-generator'

/** QR code as crisp inline SVG (one path), sized in mm for print */
export function qrSvg(textValue: string, sizeMm: number): string {
  const qr = qrcode(0, 'M')
  qr.addData(textValue)
  qr.make()
  const n = qr.getModuleCount(), m = 2, total = n + m * 2
  let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizeMm}mm" height="${sizeMm}mm" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`
}

/** upi://pay link: any UPI app opens it with the payee, and the amount and note when given */
export function upiLink(upi: { id: string; name: string }, amount?: number, note?: string): string {
  const q = new URLSearchParams({ pa: upi.id, pn: upi.name, cu: 'INR' })
  if (amount && amount > 0) q.set('am', amount.toFixed(2))
  if (note) q.set('tn', note.slice(0, 50))
  // UPI apps expect %20 for spaces, not +
  return `upi://pay?${q.toString().replace(/\+/g, '%20')}`
}
