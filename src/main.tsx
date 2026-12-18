import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

registerSW({immediate: true});

const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
if (!document.querySelector('link[rel="canonical"]')) {
  const link = document.createElement('link');
  link.setAttribute('rel', 'canonical');
  link.setAttribute('href', canonicalUrl);
  document.head.appendChild(link);
}
if (!document.querySelector('meta[property="og:url"]')) {
  const meta = document.createElement('meta');
  meta.setAttribute('property', 'og:url');
  meta.setAttribute('content', canonicalUrl);
  document.head.appendChild(meta);
}

createRoot(document.getElementById('root')!).render(<App />);
