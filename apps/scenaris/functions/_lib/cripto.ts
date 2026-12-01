/*
 * Criptografía con WebCrypto (Workers y Node ≥ 20 la tienen igual):
 * PBKDF2-SHA256 para PIN y códigos, SHA-256 de los tokens de sesión y HMAC de las IP y usuarios
 */

const te = new TextEncoder();
/** Máximo que admite PBKDF2 en Workers. */
export const ITERACIONES = 100_000;

export const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const deHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], x => parseInt(x, 16));
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const aleatorio = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export const salNueva = () => hex(aleatorio(16));
/** Token de sesión: 32 bytes aleatorios. En D1 solo se guarda su SHA-256. */
export const tokenNuevo = () => b64url(aleatorio(32));

export async function sha256(t: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', te.encode(t)));
}

export async function hmac(clave: string, t: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', te.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, te.encode(t)));
}

/** PBKDF2-SHA256 de un PIN o código, con sal propia y el «pebre» (secreto fuera de D1). */
export async function derivar(valor: string, salHex: string, pebre: string, iteraciones = ITERACIONES): Promise<string> {
  // B1: sin pebre (secreto ausente) nunca se deriva: si no, valdría la cadena «undefined».
  if (typeof pebre !== 'string' || !pebre.trim()) throw new Error('Manque eth secret PIN_PEBRE.');
  const k = await crypto.subtle.importKey('raw', te.encode(`${valor}\u0000${pebre}`), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deHex(salHex), iterations: iteraciones }, k, 256);
  return hex(bits);
}

/** Comparación en tiempo constante (misma longitud siempre: hashes hex de 64). */
export function igualConstante(a: string, b: string): boolean {
  const n = Math.max(a.length, b.length);
  let d = a.length ^ b.length;
  for (let i = 0; i < n; i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

/** Código de activación de 6 cifras, uniforme (rechazo de los valores que sesgarían el módulo). */
export function codigoNuevo(): string {
  for (;;) {
    const [v] = crypto.getRandomValues(new Uint32Array(1));
    if (v < 4_294_000_000) return String(v % 1_000_000).padStart(6, '0');
  }
}

