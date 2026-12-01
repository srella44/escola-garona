import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
// Ruta relativa (no el nombre del paquete): así Vite mete el plugin en el bundle de la configuración.
import { versionDeBuild } from '../../packages/actualizacion/src/vite.ts'
import { versionVisible } from '../../packages/actualizacion/src/index.ts'

// `npm run build:demo` genera dist-demo/index.html: una sola página con datos
// ficticios en memoria, para enseñar la app sin servidor.
// Cada build tiene un id único (ADR 0011): va en el cliente (`__BUILD_ID__`, cabecera X-Version) y en
// dist/version.json (lo mira el cliente y lo lee la API). La demo, sin servidor, no escribe version.json.
export default defineConfig(({ mode }) => {
  const version = versionDeBuild({ emitir: mode !== 'demo' })
  return {
    // Versión que enseña el pie (fecha del build).
    define: { __VERSION__: JSON.stringify(versionVisible(version.id)) },
    plugins: [react(), tailwindcss(), version, ...(mode === 'demo' ? [viteSingleFile()] : [])],
    // App conectada: ningún fichero (letras incluidas) como `data:` en el CSS: la CSP solo deja `font-src 'self'`.
    // La demo (un solo HTML, sin CSP) sí lo mete todo dentro.
    build: { outDir: mode === 'demo' ? 'dist-demo' : 'dist', ...(mode === 'demo' ? {} : { assetsInlineLimit: 0 }) },
  }
})
