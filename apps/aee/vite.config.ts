import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build:demo` genera dist-demo/index.html: una sola página con datos
// ficticios en memoria, para enseñar la app sin servidor.
export default defineConfig(({ mode }) => ({
  // Versión que enseña el pie (fecha del build).
  define: { __VERSION__: JSON.stringify(new Date().toISOString().slice(0, 10).replaceAll('-', '.')) },
  plugins: [react(), tailwindcss(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
  // App conectada: ningún fichero (letras incluidas) como `data:` en el CSS: la CSP solo deja `font-src 'self'`.
  // La demo (un solo HTML, sin CSP) sí lo mete todo dentro.
  build: { outDir: mode === 'demo' ? 'dist-demo' : 'dist', ...(mode === 'demo' ? {} : { assetsInlineLimit: 0 }) },
}))
