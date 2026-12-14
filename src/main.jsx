import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Apply saved theme before first paint (default: dark)
try {
  document.documentElement.dataset.theme = localStorage.getItem('theme') || 'baby-pink'
} catch {
  document.documentElement.dataset.theme = 'baby-pink'
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
