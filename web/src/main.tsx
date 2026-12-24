import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// NOTE: rendered without <React.StrictMode> on purpose — its double-mount
// behaviour in dev is a known source of issues with WebGL/map libraries
// (MapLibre GL). The map initialises once, cleanly.
const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error("Élément #root introuvable — vérifiez index.html");
}

ReactDOM.createRoot(rootEl).render(<App />);