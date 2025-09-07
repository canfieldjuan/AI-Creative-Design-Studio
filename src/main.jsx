import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// Polyfills for streaming APIs
import 'abortcontroller-polyfill/dist/abortcontroller-polyfill-only'
import { ReadableStream } from 'web-streams-polyfill'
import 'whatwg-fetch'

// Apply polyfills globally if needed
if (!globalThis.ReadableStream) {
  globalThis.ReadableStream = ReadableStream
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
