import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { api } from '../lib/api'
import type { Tender } from '../lib/tenders'
import { TenderSummaryBody } from '../components/TenderSummaryModal'
import { TenderAnalysesProvider } from '../components/TenderAnalyses'

/** One tender's summary, full size, in its own browser tab */
export function TenderSummaryTab({ id }: { id: number }) {
  const [tender, setTender] = useState<Tender | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.tenders()
      .then(({ data }) => {
        const found = data.find((t) => t.id === id)
        if (found) setTender(found)
        else setError('This tender was not found. It may have been deleted.')
      })
      .catch((e: Error) => setError(e.message || 'Could not load the tender'))
  }, [id])

  useEffect(() => {
    document.title = tender ? `${tender.srNo} · Tender summary` : 'Tender summary'
  }, [tender])

  return (
    <TenderAnalysesProvider enabled onOpen={() => undefined}>
      <div className="ts-page">
        <header className="ts-page__head">
          <div>
            <p className="ts-page__sub">{tender ? `${tender.srNo} · ${tender.tenderId || ''}` : ' '}</p>
            <h1>Tender summary</h1>
          </div>
          <button type="button" className="btn btn-outline" onClick={() => window.close()} title="Close this tab"><X size={16} /> Close tab</button>
        </header>
        <main className="ts-page__body">
          {error ? <p className="ts-error">{error}</p> : null}
          {!tender && !error ? <p className="ts-muted">Loading…</p> : null}
          {tender ? <TenderSummaryBody tender={tender} onChanged={setTender} wide /> : null}
        </main>
      </div>
    </TenderAnalysesProvider>
  )
}
