import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './ui/style.css';

// Depois de atualizar o programa, uma aba antiga pede arquivos que não existem mais: recarrega uma única vez.
window.addEventListener('vite:preloadError', (e) => {
  const last = Number(sessionStorage.getItem('recarregado') ?? 0);
  if (Date.now() - last < 60_000) return;
  e.preventDefault();
  sessionStorage.setItem('recarregado', String(Date.now()));
  location.reload();
});

createRoot(document.getElementById('root')!).render(<App />);
