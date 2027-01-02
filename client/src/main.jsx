import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/theme.css'
import './utils/androidDownloadHook'
import './utils/mobileTableObserver'
import App from './App.jsx'
import { BrowserRouter } from 'react-router-dom'

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
