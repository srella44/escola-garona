import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Nunito servida desde el propio sitio (/assets): ni la IP de nadie va a Google ni la CSP abre otro origen.
// Solo latín y latín ampliado (el aranés y el castellano no necesitan más), en los pesos que se usan.
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-ext-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-ext-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-ext-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-ext-800.css';
import '@fontsource/nunito/latin-900.css';
import '@fontsource/nunito/latin-ext-900.css';
import './index.css';
import App from './App';
import { iniciarPwa } from './pwa';
import { actualizador } from './version';

iniciarPwa();
// Versión nueva publicada → pantalla «Ia ua version naua» (ADR 0011). Inactivo en la demo.
actualizador.iniciar();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
