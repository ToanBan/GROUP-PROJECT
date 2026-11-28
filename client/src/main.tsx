import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import { AppEntry } from './AppEntry.tsx'
import './theme.css'
import './admin-theme.css'
import './home.css'
import './auth.css'
import { installScrollMotionGuard } from './motion'

installScrollMotionGuard()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppEntry />
    </BrowserRouter>
  </StrictMode>,
)
