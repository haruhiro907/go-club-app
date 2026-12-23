import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import KataGoExperiment from './experiment/KataGoExperiment.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {new URLSearchParams(location.search).has('katago') ? <KataGoExperiment /> : <App />}
  </StrictMode>,
)
