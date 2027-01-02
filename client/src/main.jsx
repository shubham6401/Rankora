import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/theme.css'
import './utils/androidDownloadHook'
import './utils/mobileTableObserver'
import { getValidActiveSession, persistSession, restoreSessionIfNeeded } from './utils/authSession'
import App from './App.jsx'
import { BrowserRouter } from 'react-router-dom'

// Recover persisted APK / WebView session before first route guard executes,
// and mirror any existing valid localStorage session into native & cookie backups.
restoreSessionIfNeeded();
const existingSession = getValidActiveSession();
if (existingSession) {
  persistSession({ token: existingSession.token, user: existingSession.user });
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
