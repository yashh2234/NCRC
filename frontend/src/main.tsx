import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerServiceWorker } from './lib/pwa'
import { installTopScrollbars } from './lib/topScrollbars'
import { installTextAssist } from './lib/textAssist'
import { sweepOldDrafts } from './lib/formDraft'
import { installNilCells } from './lib/nilCells'
import { installTableFormat } from './lib/tableFormat'
import { installDateDisplay } from './lib/dateDisplay'

registerServiceWorker()
installTopScrollbars()
installTextAssist()
sweepOldDrafts()
installNilCells()
installTableFormat()
installDateDisplay()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

