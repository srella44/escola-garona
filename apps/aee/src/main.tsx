import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Lato servida desde el propio sitio (/assets): ni la IP de nadie va a Google ni la CSP abre otro origen.
import '@fontsource/lato/400.css';
import '@fontsource/lato/700.css';
import '@fontsource/lato/900.css';
import './index.css';
import App from './App';
import { iniciarPwa } from './pwa';
import { actualizador } from './version';

iniciarPwa();
// Versión nueva publicada → pantalla «Ia ua version naua» (ADR 0011). Inactivo en la demo.
actualizador.iniciar();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
