import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerServiceWorker } from './lib/pwa'
import { installTopScrollbars } from './lib/topScrollbars'
import { installTextAssist } from './lib/textAssist'

registerServiceWorker()
installTopScrollbars()
installTextAssist()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

