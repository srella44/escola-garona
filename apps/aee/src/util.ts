/** Copia un texto al portapapeles (con una alternativa para navegadores sin la API o sin permiso). */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(texto); return true; }
  } catch { /* sin permiso: alternativa */ }
  const t = document.createElement('textarea');
  t.value = texto;
  t.setAttribute('readonly', '');
  t.style.position = 'fixed';
  t.style.opacity = '0';
  document.body.append(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  t.remove();
  return ok;
}

/**
 * Color de una actividad para la interfaz (las actividades no guardan color): uno fijo de una paleta
 * con contraste suficiente sobre blanco, elegido por el id. Nunca el naranja (reservado a la acción del día).
 */
const COLORES_ACTIVIDAD = ['#18654c', '#2f5fb3', '#5b43a8', '#0f7c86', '#9a5a00', '#b0386a', '#4d7a1f', '#3d4a87'];
export function colorActividad(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORES_ACTIVIDAD[h % COLORES_ACTIVIDAD.length];
}
/** Variable CSS para `style` (la CSP permite estilos por CSSOM). */
export const varCss = (nombre: string, valor: string) => ({ [nombre]: valor }) as Record<string, string>;
