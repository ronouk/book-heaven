import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'

if ('serviceWorker' in navigator) {
  registerSW({ immediate: true })
}

// Pointer clicks leave :focus-visible matched (glow would stay on after the
// cursor leaves). Blur on pointer activation only — keyboard clicks report
// detail 0 and keep their focus glow. Menu toggles are excluded: blurring
// them fires the account menu's onBlur-close in the same click that opens it.
document.addEventListener('click', (event) => {
  if (event.detail === 0) return
  const target = event.target
  if (!(target instanceof Element)) return
  const glowEl = target.closest<HTMLElement>('.menu-glow, .theme-toggle')
  if (!glowEl || glowEl.hasAttribute('aria-haspopup')) return
  glowEl.blur()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
