/*
 * Reglas de acceso con PIN compartidas por las apps (copiadas de `packages/reglas-aee/src/acceso.ts`,
 * ADR 0005 y 0008; la AEE pasará a usar este paquete, ver docs/pendientes.md). Solo DECIDE (intentos,
 * bloqueos temporales crecientes, validez del código, PIN débil); no calcula hashes ni lee el reloj:
 * el servidor deriva el verificador (PBKDF2 con WebCrypto) y pasa `instante`.
 */

export const ERROR_ACCESO = 'Usuari o PIN incorrècte.';
export const ERROR_ACTIVACION = 'Usuari o còdi d’activacion incorrèctes.';
export const ERROR_PIN_ACTUAL = 'Eth PIN actuau non ei corrècte.';
export const MENSAJE_BLOQUEO = 'Massa intents. Compde blocat temporauments: torna-i a ensajar mès tard o demana ajuda ara administracion.';
export const MENSAJE_PAUSA = 'Massa intents. Torna-i a ensajar en quauqui minuts.';

export function sumarMinutos(instante: string, minutos: number): string {
  return new Date(Date.parse(instante) + minutos * 60000).toISOString();
}

/** Escalón de bloqueo temporal: al llegar a `fallos` fallos seguidos, `minutos` sin poder intentar. */
export interface EscalonBloqueo { fallos: number; minutos: number }

export interface PoliticaAcceso {
  /** Bloqueos TEMPORALES crecientes (nunca permanentes); desde el último escalón, cada fallo dobla el bloqueo hasta `maxMinutos`. */
  bloqueos: EscalonBloqueo[];
  maxMinutos: number;
  /** Horas de validez del código de activación. */
  horasCodigo: number;
  /** Límites por IP (IPv6 por prefijo /64): fallos en la ventana y peticiones de acceso por minuto. */
  ip: { ventanaMin: number; maxFallos: number; maxPeticionesMinuto: number };
}

/** Política de la demo: bloqueo de 1 h al 5.º fallo (y doble en cada fallo más, hasta 24 h). */
export const POLITICA_ACCESO: PoliticaAcceso = {
  bloqueos: [{ fallos: 5, minutos: 60 }], maxMinutos: 24 * 60, horasCodigo: 72, ip: { ventanaMin: 15, maxFallos: 20, maxPeticionesMinuto: 120 },
};
/** Producción (ADR 0008): 1 min al 3.er fallo, 5 al 6.º, 15 al 8.º, 60 al 10.º y el doble después hasta 24 h. */
export const POLITICA_ACCESO_PRODUCCION: PoliticaAcceso = {
  ...POLITICA_ACCESO,
  bloqueos: [{ fallos: 3, minutos: 1 }, { fallos: 6, minutos: 5 }, { fallos: 8, minutos: 15 }, { fallos: 10, minutos: 60 }],
};
/**
 * Alumnado (ADR 0004): sin PIN, solo el usuario escolar. Tras 5 fallos seguidos con un mismo usuario,
 * pausa de 5 minutos y el doble en cada fallo más (hasta 24 h); por IP, 20 fallos en 15 minutos.
 */
export const POLITICA_ACCESO_ALUMNAT: PoliticaAcceso = {
  ...POLITICA_ACCESO,
  bloqueos: [{ fallos: 5, minutos: 5 }],
};

/** Tabla completa de bloqueos: escalones y, después del último, los dobles hasta el tope. */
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
  return pinDebil(pin) ?? (pin !== pin2 ? 'Es dus PIN non coincidissen.' : null);
}

export const normalizarUsuario = (usuario: string) => usuario.trim().toLowerCase();
/** Usuario escolar del alumnado: «N.Sèrra2016@escola…» → «n.serra2016» (sin mayúsculas, acentos ni dominio). */
export const normalizarUsuarioEscolar = (t: string) =>
  t.trim().split('@')[0].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export interface ContadoresAcceso { intentos: number; bloqueado: boolean; bloqueadoHasta: string | null }

export type Bloqueo = { bloqueado: false } | { bloqueado: true; mensaje: string; hasta: string | null };

/**
 * ¿Se puede intentar ahora? (Antes de mirar el PIN: un bloqueo no revela si el PIN era correcto.)
 * Mensaje: «pausa» si quedan 15 minutos o menos; si no, «bloqueo temporal».
 */
export function estadoBloqueo(c: Pick<ContadoresAcceso, 'bloqueado' | 'bloqueadoHasta'>, instante: string): Bloqueo {
  if (c.bloqueado) return { bloqueado: true, mensaje: MENSAJE_BLOQUEO, hasta: null };
  if (c.bloqueadoHasta && instante < c.bloqueadoHasta) {
    const largo = Date.parse(c.bloqueadoHasta) - Date.parse(instante) > 15 * 60_000;
    return { bloqueado: true, mensaje: largo ? MENSAJE_BLOQUEO : MENSAJE_PAUSA, hasta: c.bloqueadoHasta };
  }
  return { bloqueado: false };
}

/** Resultado de un intento ya verificado: acierto → contadores a cero; fallo → suma uno y, si toca, bloqueo temporal. */
export function aplicarIntento(c: ContadoresAcceso, correcto: boolean, instante: string, politica: PoliticaAcceso = POLITICA_ACCESO): ContadoresAcceso {
  if (correcto) return { intentos: 0, bloqueado: false, bloqueadoHasta: null };
  const intentos = c.intentos + 1;
  const m = minutosBloqueo(intentos, politica);
  return { intentos, bloqueado: false, bloqueadoHasta: m === null ? c.bloqueadoHasta : sumarMinutos(instante, m) };
}

/** El código existe y no ha caducado (null = sin caducidad, solo en la demo). */
export const codigoVigente = (c: { codigoActivacion: string | null; codigoCaduca: string | null }, instante: string) =>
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
