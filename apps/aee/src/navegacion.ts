import type { Vista } from './App';

/*
 * Reglas de la navegación de la AEE por rol (ADR 0020), sin React para poder probarlas:
 *  - quien da clases (monitor, o administración + monitor) entra en «Inici», su inicio de monitor;
 *  - la administración que no da clases entra en la Consòla (su inicio es la Consòla);
 *  - quien es las dos cosas cambia de cara con un interruptor (abajo);
 *  - cada destino sale UNA vez en cada superficie del menú (barra inferior, cajón «Mès», barra lateral).
 */

export interface Roles { admin: boolean; imparte: boolean }

/** Pantalla de inicio: «Inici» (pantalla `ara`) para quien da clases; la Consòla para quien solo administra. */
export const inicioDe = (r: Roles): Vista => (r.imparte ? 'ara' : 'consola');

/**
 * Pantalla que se enseña para la pedida. Nombres antiguos: «mas» → Consòla; «inici» (el inicio de la
 * administración de antes) → el inicio de cada uno. Lo que el rol no tiene → su inicio.
 */
export function resolverVista(v: Vista, r: Roles): Vista {
  const pedida: Vista = v === 'mas' ? 'consola' : v === 'inici' ? inicioDe(r) : v;
  const deMonitor = pedida === 'ara' || pedida === 'mes';
  if (deMonitor) return r.imparte ? pedida : inicioDe(r);
  return r.admin ? pedida : inicioDe(r);
}

/** Pestaña de la barra inferior: una pantalla o, `cajon`, el cajón «Mès» con las secciones de la Consòla. */
export interface PestanaBarra { id: 'inici' | 'mies' | 'consola' | 'familhes' | 'sessions' | 'mas'; t: string; v?: Vista; consola?: boolean; cajon?: boolean }

/**
 * Barra inferior (móvil), con la acción del día en el centro, según la cara (roles de `rolesDeCara`):
 *  - monitor: Inici · [Passar lista] · Es mies classes
 *  - Consòla: Consòla · Familhes · [Crubar] · Sessions · Mès («Mès» solo lleva las secciones de la Consòla)
 */
export function barraInferior(r: Roles): { izquierda: PestanaBarra[]; derecha: PestanaBarra[] } {
  if (!r.admin) return { izquierda: [{ id: 'inici', t: 'Inici', v: 'ara' }], derecha: [{ id: 'mies', t: 'Es mies classes', v: 'mes' }] };
  return {
    izquierda: [{ id: 'consola', t: 'Consòla', v: 'consola', consola: true }, { id: 'familhes', t: 'Familhes', v: 'familhes' }],
    derecha: [{ id: 'sessions', t: 'Sessions', v: 'sessions' }, { id: 'mas', t: 'Mès', cajon: true }],
  };
}

/** Entradas de monitor de la barra lateral (encima de la línea): solo para quien da clases. */
export function entradasMonitor(r: Roles): { t: string; v: Vista }[] {
  return r.imparte ? [{ t: 'Inici', v: 'ara' }, { t: 'Es mies classes', v: 'mes' }] : [];
}

/*
 * Interruptor de cara (pedido del usuario, ADR 0020): quien es administración Y monitor ve la app con UNA cara
 * cada vez, «Monitor» o «Consòla», y cambia con el interruptor de la barra superior. Cada cara tiene los menús del
 * rol correspondiente (monitor: Inici, Es mies classes, Passar lista; Consòla: la Consòla y sus secciones, Crubar).
 */
export type Cara = 'monitor' | 'consola';

/** ¿Ve el interruptor? Solo quien es administración y además da clases. */
export const tieneInterruptor = (r: Roles) => r.admin && r.imparte;

/** Roles con los que se pinta la cara: con interruptor, los de la cara elegida; sin él, los suyos. */
export function rolesDeCara(r: Roles, cara: Cara): Roles {
  if (!tieneInterruptor(r)) return r;
  return cara === 'monitor' ? { admin: false, imparte: true } : { admin: true, imparte: false };
}

/** Cara a la que pertenece una pantalla («inici» y «mas» son alias: ninguna en concreto). */
export const caraDeVista = (v: Vista): Cara | null =>
  v === 'ara' || v === 'mes' ? 'monitor' : v === 'inici' ? null : 'consola';

/** Última cara elegida en este aparato (por defecto, la de monitor). Nada personal. */
const CLAU_CARA = 'aee-cara';
export function caraGuardada(): Cara {
  try { return localStorage.getItem(CLAU_CARA) === 'consola' ? 'consola' : 'monitor'; } catch { return 'monitor'; }
}
export function guardarCara(c: Cara) {
  try { localStorage.setItem(CLAU_CARA, c); } catch { /* sin almacenamiento: no se recuerda */ }
}
