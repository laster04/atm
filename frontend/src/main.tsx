import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { languageReady } from './i18n';
import './index.css';
import App from './App';
import { captureInstallPrompt } from './utils/installPrompt';
import { reloadAfterRelease } from './utils/release';

captureInstallPrompt();
reloadAfterRelease();

const show = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Shown even when the texts would not load: a page without them can still say more than a blank one.
languageReady.then(show, show);
