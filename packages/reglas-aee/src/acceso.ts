import { anotar, bien, fallo, monitor, SOLO_ADMIN } from './base';
import { sumarMinutos } from './formato';
import type { Actor, Credencial, EstadoAee, Monitor, Resultado } from './tipos';

/*
 * Acceso: usuario + PIN de 4 cifras, sin lista pública de usuarios, primer acceso
 * con código de un solo uso. Este módulo solo DECIDE (intentos, bloqueos, validez
 * del código, PIN débil); no calcula hashes. El servidor deriva el verificador
 * (PBKDF2 con WebCrypto) y llama a estas mismas decisiones; la demo usa el valor
 * en claro como verificador. Ningún instante sale del reloj: se pasa `instante`.
 */

export const ERROR_ACCESO = 'Usuari o PIN incorrècte.';
export const ERROR_ACTIVACION = 'Usuari o còdi d’activacion incorrèctes.';
export const MENSAJE_BLOQUEO = 'Massa intents. Compde blocat temporauments: torna-i a ensajar mès tard o demana ajuda ara administracion.';
export const MENSAJE_PAUSA = 'Massa intents. Torna-i a ensajar en quauqui minuts.';

/** Escalón de bloqueo temporal: al llegar a `fallos` fallos seguidos, `minutos` sin poder intentar. */
export interface EscalonBloqueo { fallos: number; minutos: number }

export interface PoliticaAcceso {
  /**
   * Bloqueos TEMPORALES crecientes (nunca permanentes, ADR 0008). Al llegar a cada `fallos`, la cuenta
   * queda `minutos` sin poder intentar; desde el último escalón, cada fallo más dobla el bloqueo
   * hasta `maxMinutos`. Solo un acierto, un código nuevo o el desbloqueo de la administración ponen
   * los contadores a cero.
   */
  bloqueos: EscalonBloqueo[];
  /** Tope de un bloqueo (minutos). */
  maxMinutos: number;
  /** Horas de validez del código de activación. */
  horasCodigo: number;
  /**
   * Límites por IP (IPv6 por prefijo /64): fallos (de cualquier usuario) en la ventana antes de
   * rechazar sin mirar el PIN, y peticiones por minuto a cualquier `/api/acceso/*`.
   */
  ip: { ventanaMin: number; maxFallos: number; maxPeticionesMinuto: number };
}

/** Política de la demo: bloqueo de 1 h al 5.º fallo (y doble en cada fallo más, hasta 24 h). */
export const POLITICA_ACCESO: PoliticaAcceso = {
  bloqueos: [{ fallos: 5, minutos: 60 }], maxMinutos: 24 * 60, horasCodigo: 72, ip: { ventanaMin: 15, maxFallos: 20, maxPeticionesMinuto: 120 },
};
/**
 * Política de producción (ADR 0005, cambiada en el ADR 0008: sin bloqueo permanente): 1 min al 3.er
 * fallo, 5 min al 6.º, 15 min al 8.º, 60 min al 10.º y el doble en cada fallo más (2 h, 4 h, 8 h,
 * 16 h) hasta 24 h; 20 fallos por IP en 15 minutos; 120 peticiones de acceso por IP y minuto.
 */
export const POLITICA_ACCESO_PRODUCCION: PoliticaAcceso = {
  ...POLITICA_ACCESO,
  bloqueos: [{ fallos: 3, minutos: 1 }, { fallos: 6, minutos: 5 }, { fallos: 8, minutos: 15 }, { fallos: 10, minutos: 60 }],
};

/**
 * Tabla completa de bloqueos: los escalones y, después del último, los dobles hasta el tope. La última
 * fila vale para ese número de fallos y para todos los siguientes. (El servidor la convierte en un
 * `CASE` de SQL para reservar el intento y fijar el bloqueo en una sola sentencia atómica.)
 */
export function tablaBloqueos(p: PoliticaAcceso = POLITICA_ACCESO): EscalonBloqueo[] {
  const t = [...p.bloqueos].sort((a, b) => a.fallos - b.fallos).map(x => ({ fallos: x.fallos, minutos: Math.min(x.minutos, p.maxMinutos) }));
  if (!t.length) return [];
  let ult = t[t.length - 1];
  while (ult.minutos < p.maxMinutos) {
    ult = { fallos: ult.fallos + 1, minutos: Math.min(ult.minutos * 2, p.maxMinutos) };
    t.push(ult);
  }
  return t;
}

/** Minutos de bloqueo que fija el fallo número `intentos` (null = ninguno). */
export function minutosBloqueo(intentos: number, p: PoliticaAcceso = POLITICA_ACCESO): number | null {
  const t = tablaBloqueos(p);
  if (!t.length) return null;
  const ult = t[t.length - 1];
  if (intentos >= ult.fallos) return ult.minutos;
  return t.find(x => x.fallos === intentos)?.minutos ?? null;
}

export const RE_PIN = /^\d{4}$/;
export const RE_CODIGO = /^\d{6}$/;

export function pinDebil(pin: string): string | null {
  if (!RE_PIN.test(pin)) return 'Eth PIN a d’auer 4 chifres.';
  if (/^(\d)\1{3}$/.test(pin) || ['1234', '4321', '0123', '9876'].includes(pin)) return 'Eth PIN ei massa aisit de devinar.';
  return null;
}
/** PIN nuevo (dos veces): no trivial y repetido igual. */
export function validarPinNuevo(pin: string, pin2: string): string | null {
  return pinDebil(pin) ?? (pin !== pin2 ? 'Es dus PIN non coïncidissen.' : null);
}

export const normalizarUsuario = (usuario: string) => usuario.trim().toLowerCase();
/** Solo monitores activos pueden entrar. */
export function monitorPorUsuario(monitores: Monitor[], usuario: string): Monitor | undefined {
  const u = normalizarUsuario(usuario);
  return monitores.find(m => m.usuario === u && m.activo);
}

/* ---------- Decisiones puras sobre una credencial ---------- */

export type Bloqueo = { bloqueado: false } | { bloqueado: true; mensaje: string; hasta: string | null };

/**
 * ¿Se puede intentar ahora? (Antes de mirar el PIN: un bloqueo no revela si el PIN era correcto.)
 * `bloqueado` (bloqueo permanente) ya no lo pone ningún fallo (ADR 0008); se respeta por si queda alguno.
 * Mensaje: «pausa» si quedan 15 minutos o menos; si no, «bloqueo temporal».
 */
export function estadoBloqueo(c: Pick<Credencial, 'bloqueado' | 'bloqueadoHasta'>, instante: string): Bloqueo {
  if (c.bloqueado) return { bloqueado: true, mensaje: MENSAJE_BLOQUEO, hasta: null };
  if (c.bloqueadoHasta && instante < c.bloqueadoHasta) {
    const largo = Date.parse(c.bloqueadoHasta) - Date.parse(instante) > 15 * 60_000;
    return { bloqueado: true, mensaje: largo ? MENSAJE_BLOQUEO : MENSAJE_PAUSA, hasta: c.bloqueadoHasta };
  }
  return { bloqueado: false };
}

export type ContadoresAcceso = Pick<Credencial, 'intentos' | 'bloqueado' | 'bloqueadoHasta'>;

/**
 * Resultado de un intento ya verificado (`correcto` lo decide quien compara el
 * verificador). Acierto: contadores a cero. Fallo: suma uno y, si toca, bloqueo
 * temporal (`minutosBloqueo`). Nunca deja la cuenta bloqueada para siempre.
 */
export function aplicarIntento(c: ContadoresAcceso, correcto: boolean, instante: string, politica: PoliticaAcceso = POLITICA_ACCESO): ContadoresAcceso {
  if (correcto) return { intentos: 0, bloqueado: false, bloqueadoHasta: null };
  const intentos = c.intentos + 1;
  const m = minutosBloqueo(intentos, politica);
  return { intentos, bloqueado: false, bloqueadoHasta: m === null ? c.bloqueadoHasta : sumarMinutos(instante, m) };
}

/** La administración desbloquea antes de tiempo (queda en el registro). */
export function desbloquearCuenta(s: EstadoAee, monitorId: string, actor: Actor): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  const m = monitor(s, monitorId);
  if (!m) return fallo('Monitor non trobat.');
  return bien(anotar(conCredencial(s, monitorId, { intentos: 0, bloqueado: false, bloqueadoHasta: null }), actor.nombre, 'Compde desblocat', m.nombre));
}

/** El código existe y no ha caducado (null = sin caducidad, solo en la demo). */
export const codigoVigente = (c: Pick<Credencial, 'codigoActivacion' | 'codigoCaduca'>, instante: string) =>
  !!c.codigoActivacion && (c.codigoCaduca === null || instante < c.codigoCaduca);

/** Caducidad de un código emitido en `instante`. */
export const caducidadCodigo = (instante: string, politica: PoliticaAcceso = POLITICA_ACCESO) => sumarMinutos(instante, politica.horasCodigo * 60);

/** Instante desde el que se cuentan los fallos de una IP. */
export const inicioVentanaIp = (instante: string, politica: PoliticaAcceso = POLITICA_ACCESO) => sumarMinutos(instante, -politica.ip.ventanaMin);
/** ¿La IP ha superado el límite? `fallos` = instantes de los fallos registrados para esa IP. */
export function ipBloqueada(fallos: string[], instante: string, politica: PoliticaAcceso = POLITICA_ACCESO): boolean {
  const desde = inicioVentanaIp(instante, politica);
  return fallos.filter(f => f > desde && f <= instante).length >= politica.ip.maxFallos;
}

/* ---------- Reglas sobre el estado (demo y pruebas) ---------- */

type ResultadoAcceso = { ok: true; estado: EstadoAee; monitorId: string } | { ok: false; estado: EstadoAee; mensaje: string };

export const ERROR_PIN_ACTUAL = 'Eth PIN actuau non ei corrècte.';
const CERO: ContadoresAcceso = { intentos: 0, bloqueado: false, bloqueadoHasta: null };

function conCredencial(s: EstadoAee, monitorId: string, n: Partial<Credencial>): EstadoAee {
  return { ...s, credenciales: s.credenciales.map(x => (x.monitorId === monitorId ? { ...x, ...n } : x)) };
}

/**
 * Contadores que cuentan un intento con `usuario`: los de su credencial si existe; si no
 * (usuario inexistente, inactivo o sin credencial), unos «fantasma» por usuario normalizado.
 * Así la pausa y el bloqueo llegan igual exista o no el usuario: no se puede enumerar.
 */
export function contadoresDeUsuario(s: EstadoAee, usuario: string): { clave: { monitorId: string } | { usuario: string }; c: ContadoresAcceso } {
  const m = monitorPorUsuario(s.monitores, usuario);
  const cred = m && s.credenciales.find(x => x.monitorId === m.id);
  if (m && cred) return { clave: { monitorId: m.id }, c: cred };
  const u = normalizarUsuario(usuario);
  return { clave: { usuario: u }, c: s.intentosUsuarios?.[u] ?? CERO };
}

function contar(s: EstadoAee, usuario: string, correcto: boolean, instante: string, politica: PoliticaAcceso): EstadoAee {
  const { clave, c } = contadoresDeUsuario(s, usuario);
  const n = aplicarIntento(c, correcto, instante, politica);
  if ('monitorId' in clave) return conCredencial(s, clave.monitorId, n);
  return { ...s, intentosUsuarios: { ...(s.intentosUsuarios ?? {}), [clave.usuario]: n } };
}

/**
 * Mismo mensaje para usuario inexistente, inactivo, sin PIN o PIN erróneo (sin
 * enumeración), y los fallos cuentan siempre, también con un usuario que no existe:
 * la pausa y el bloqueo dicen lo mismo en los dos casos. `verificador` es lo que se
 * compara con `Credencial.pin`. Devuelve siempre el estado: un fallo también cuenta.
 */
export function iniciarSesion(s: EstadoAee, usuario: string, verificador: string, instante: string, politica: PoliticaAcceso = POLITICA_ACCESO): ResultadoAcceso {
  const { c } = contadoresDeUsuario(s, usuario);
  const b = estadoBloqueo(c, instante);
  if (b.bloqueado) return { ok: false, estado: s, mensaje: b.mensaje };
  const m = monitorPorUsuario(s.monitores, usuario);
  const cred = m && s.credenciales.find(x => x.monitorId === m.id);
  const correcto = !!(m && cred?.pin && cred.pin === verificador);
  const estado = contar(s, usuario, correcto, instante, politica);
  if (!correcto || !m) return { ok: false, estado, mensaje: ERROR_ACCESO };
  return { ok: true, estado: anotar(estado, m.nombre, 'Accès', m.usuario), monitorId: m.id };
}

/**
 * Primer acceso o reinicio: código de un solo uso generado por la administración + PIN nuevo
 * (dos veces). Los códigos erróneos también cuentan para el bloqueo (ADR 0005), exista o no el usuario.
 */
export function activarCuenta(s: EstadoAee, usuario: string, codigo: string, pin: string, pin2: string, instante: string, politica: PoliticaAcceso = POLITICA_ACCESO): ResultadoAcceso {
  const { c } = contadoresDeUsuario(s, usuario);
  const b = estadoBloqueo(c, instante);
  if (b.bloqueado) return { ok: false, estado: s, mensaje: b.mensaje };
  const m = monitorPorUsuario(s.monitores, usuario);
  const cred = m && s.credenciales.find(x => x.monitorId === m.id);
  if (!m || !cred || !codigoVigente(cred, instante) || cred.codigoActivacion !== codigo.trim()) {
    return { ok: false, estado: contar(s, usuario, false, instante, politica), mensaje: ERROR_ACTIVACION };
  }
  const e = validarPinNuevo(pin, pin2);
  if (e) return { ok: false, estado: s, mensaje: e };
  const estado = conCredencial(s, m.id, { pin, codigoActivacion: null, codigoCaduca: null, intentos: 0, bloqueado: false, bloqueadoHasta: null });
  return { ok: true, estado: anotar(estado, m.nombre, 'Prumèr accès', m.usuario), monitorId: m.id };
}

/**
 * Cambio de PIN por la propia persona (con sesión): PIN actual + nuevo dos veces. Un PIN
 * actual erróneo cuenta como fallo de acceso (pausa y bloqueo como al entrar); en el
 * servidor `actual` y `nuevo` son verificadores calculados fuera del paquete.
 */
export function cambiarPin(s: EstadoAee, monitorId: string, actual: string, pin: string, pin2: string, instante: string, politica: PoliticaAcceso = POLITICA_ACCESO): ResultadoAcceso {
  const m = monitor(s, monitorId);
  const cred = s.credenciales.find(x => x.monitorId === monitorId);
  if (!m || !cred?.pin) return { ok: false, estado: s, mensaje: ERROR_PIN_ACTUAL };
  const b = estadoBloqueo(cred, instante);
  if (b.bloqueado) return { ok: false, estado: s, mensaje: b.mensaje };
  if (cred.pin !== actual) return { ok: false, estado: conCredencial(s, monitorId, aplicarIntento(cred, false, instante, politica)), mensaje: ERROR_PIN_ACTUAL };
  const e = validarPinNuevo(pin, pin2) ?? (pin === actual ? 'Eth PIN nau a d’èster diferent der actuau.' : null);
  if (e) return { ok: false, estado: s, mensaje: e };
  const estado = conCredencial(s, monitorId, { pin, intentos: 0, bloqueado: false, bloqueadoHasta: null });
  return { ok: true, estado: anotar(estado, m.nombre, 'PIN cambiat', m.usuario), monitorId };
}

/** La administración genera un código de un solo uso (caduca); el PIN anterior deja de valer. */
export function generarCodigoActivacion(s: EstadoAee, monitorId: string, codigo: string, actor: Actor, instante: string, politica: PoliticaAcceso = POLITICA_ACCESO): Resultado {
  if (!actor.admin) return fallo(SOLO_ADMIN);
  if (!RE_CODIGO.test(codigo)) return fallo('Còdi non valid.');
  const m = monitor(s, monitorId);
  if (!m) return fallo('Monitor non trobat.');
  const nueva: Credencial = { monitorId, pin: null, codigoActivacion: codigo, codigoCaduca: caducidadCodigo(instante, politica), intentos: 0, bloqueado: false, bloqueadoHasta: null };
  return bien(anotar({ ...s, credenciales: [...s.credenciales.filter(x => x.monitorId !== monitorId), nueva] }, actor.nombre, 'Còdi d’accès generat', m.nombre));
}
export const accesoPendiente = (s: EstadoAee, monitorId: string) => !s.credenciales.find(x => x.monitorId === monitorId)?.pin;
