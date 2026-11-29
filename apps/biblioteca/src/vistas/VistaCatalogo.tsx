import { TEMA_CLARO, variablesTema } from '../temas';
import { Catalogo } from './Catalogo';

/** Catálogo público de las dos bibliotecas (web, móvil). Mismo componente que el del quiosco, en tema claro. */
export function VistaCatalogo() {
  return <div style={variablesTema(TEMA_CLARO)}><Catalogo variante="public" /></div>;
}
