/*
 * Plugin de Vite: da a cada build un id único (`idDeBuild`), lo mete en el cliente (`__BUILD_ID__`)
 * y escribe `version.json` junto a la página (la API lo lee del despliegue; ver servidor.ts).
 * El commit viene de Cloudflare Pages (`CF_PAGES_COMMIT_SHA`) o de GitHub Actions (`GITHUB_SHA`), si está.
 * Tipos mínimos a propósito: el paquete no depende de Vite ni de Node.
 */
import { idDeBuild, type FicheroVersion } from './index.ts';

interface ContextoBundle { emitFile(f: { type: 'asset'; fileName: string; source: string }): unknown }

export interface PluginVersion {
  name: string;
  config(): { define: Record<string, string> };
  generateBundle(this: ContextoBundle): void;
}

const entorno = (k: string): string | undefined => (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[k];

/** `emitir: false` (p. ej. la demo de un solo HTML, sin servidor) no escribe `version.json`. */
export function versionDeBuild(op: { emitir?: boolean; id?: string } = {}): PluginVersion & { id: string } {
  const id = op.id ?? idDeBuild(new Date(), entorno('CF_PAGES_COMMIT_SHA') ?? entorno('GITHUB_SHA'));
  return {
    name: 'garona-version-de-build',
    id,
    config: () => ({ define: { __BUILD_ID__: JSON.stringify(id) } }),
    generateBundle() {
      if (op.emitir === false) return;
      const f: FicheroVersion = { versio: id };
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify(f)}\n` });
    },
  };
}
