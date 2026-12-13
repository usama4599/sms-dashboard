import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Apply saved theme before first paint (default: dark)
try {
  const saved = localStorage.getItem('theme')
  const legacy = { dark: 'ocean-sapphire', light: 'baby-pink' }
  document.documentElement.dataset.theme = legacy[saved] || saved || 'baby-pink'
} catch {
  document.documentElement.dataset.theme = 'baby-pink'
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
