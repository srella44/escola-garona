import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInContext, createContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { generar } from '../scripts/construir';

/*
 * El servidor de Apps Script (Codi.js) con dobles de Google (Drive, Gmail, sesión, caché, bloqueo). Se carga como lo
 * carga Apps Script: Regles.js y Codi.js en el mismo ámbito global. Datos ficticios.
 */

const DIR = join(__dirname, '../apps-script');
const HOY = new Date(2026, 11, 6, 10, 0, 0);

interface Fichero { id: string; nombre: string; mime: string; bytes: Uint8Array; padres: Carpeta[]; compartir: string }
class Carpeta {
  static n = 0;
  readonly id = `c${++Carpeta.n}`;
  descripcion = '';
  readonly hijas: Carpeta[] = [];
  readonly ficheros: Fichero[] = [];
  readonly nombre: string;
  constructor(nombre: string) { this.nombre = nombre; }
  getId() { return this.id; }
  getUrl() { return `https://drive.google.com/drive/folders/${this.id}`; }
  getDescription() { return this.descripcion; }
  setDescription(d: string) { this.descripcion = d; return this; }
  getFolders() { return iter(this.hijas); }
  getFoldersByName(n: string) { return iter(this.hijas.filter((c) => c.nombre === n)); }
  createFolder(n: string) { const c = new Carpeta(n); this.hijas.push(c); return c; }
  createFile(b: { nombre: string; mime: string; bytes: Uint8Array }) {
    const f: Fichero = { id: `f${++Carpeta.n}`, nombre: b.nombre, mime: b.mime, bytes: b.bytes, padres: [this], compartir: 'privado' };
    this.ficheros.push(f);
    return envolver(f);
  }
}
const iter = <T,>(xs: T[]) => { let i = 0; return { hasNext: () => i < xs.length, next: () => xs[i++] }; };
const envolver = (f: Fichero) => ({
  getId: () => f.id,
  getUrl: () => `https://drive.google.com/file/d/${f.id}/view`,
  getBlob: () => ({ nombre: f.nombre }),
  getParents: () => iter(f.padres),
  setSharing: (acceso: string) => { if (acceso === 'ANYONE_WITH_LINK' && entorno.prohibirPublico) throw new Error('Sharing prohibited'); f.compartir = acceso; },
});

let entorno: { usuario: string; prohibirPublico: boolean; cuota: number; correos: Record<string, unknown>[]; raiz: Carpeta | null; props: Record<string, string>; cache: Record<string, string>; todas: Map<string, Fichero> };
let ctx: Record<string, (...a: unknown[]) => unknown>;

function cargar() {
  const carpetas = new Map<string, Carpeta>();
  const g = {
    Session: { getActiveUser: () => ({ getEmail: () => entorno.usuario }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => entorno.props[k] ?? null, setProperty: (k: string, v: string) => { entorno.props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: (k: string) => entorno.cache[k] ?? null, put: (k: string, v: string) => { entorno.cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock: () => undefined, releaseLock: () => undefined }) },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', DOMAIN_WITH_LINK: 'DOMAIN_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      createFolder: (n: string) => { const c = new Carpeta(n); entorno.raiz = c; carpetas.set(c.id, c); return c; },
      getFolderById: (id: string) => { const c = entorno.raiz?.id === id ? entorno.raiz : carpetas.get(id); if (!c) throw new Error('no'); return c; },
      getFileById: (id: string) => {
        const todos = (c: Carpeta): Fichero[] => [...c.ficheros, ...c.hijas.flatMap(todos)];
        const f = entorno.raiz && todos(entorno.raiz).find((x) => x.id === id);
        if (!f) throw new Error('No item with the given ID');
        return envolver(f);
      },
    },
    Utilities: {
      base64Decode: (s: string) => Array.from(Buffer.from(s, 'base64')).map((b) => (b > 127 ? b - 256 : b)),
      newBlob: (bytes: number[], mime: string, nombre: string) => ({ nombre, mime, bytes: Uint8Array.from(bytes.map((b) => b & 255)) }),
      formatDate: (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    },
    MailApp: { getRemainingDailyQuota: () => entorno.cuota, sendEmail: (m: Record<string, unknown>) => { entorno.correos.push(m); entorno.cuota--; } },
    HtmlService: {},
    Date: class extends Date { constructor(...a: []) { super(...(a.length ? a : [HOY.getTime()]) as []); } static now() { return HOY.getTime(); } },
    JSON, Object, Array, String, Error,
  };
  const c = createContext(g);
  runInContext(readFileSync(join(DIR, 'Regles.js'), 'utf8'), c);
  runInContext(readFileSync(join(DIR, 'Codi.js'), 'utf8'), c);
  return c as unknown as Record<string, (...a: unknown[]) => unknown>;
}

const FICHA = {
  tipo: 'scenaris', nom: 'Aina Serra Bonet', curs: '5au', data: '2026-12-06', prof: 'tutor.5au@escolagarona.com', foto: true, audio: false,
  v: { sc: 'Marie Curie', act: 'Un volcan', q1: 'Un dessenh', q2: 'Era pasta', q3: 'Barrejar', q4: 'Òc, fòrça', stars: '4' },
};
const EXPERTS = { ...FICHA, tipo: 'experts', foto: false, audio: true, v: { lang: 'Anglés', area: 'Expression orau', tit: 'My animal', fet: 'Un àudio', voc: 'wolf', cost: 'Howl', milh: 'Mès lent', stars: '4' } };
const PDF = Buffer.from('%PDF-1.4 ficticio').toString('base64');
const AUDIO = { mime: 'audio/x-m4a', b64: Buffer.from('audio ficticio').toString('base64') };

beforeEach(() => {
  entorno = { usuario: 'aina.serra@escolagarona.com', prohibirPublico: false, cuota: 100, correos: [], raiz: null, props: {}, cache: {}, todas: new Map() };
  ctx = cargar();
});

describe('identidad y validación en el servidor', () => {
  it('solo cuentas del centro', () => {
    entorno.usuario = 'algu@gmail.com';
    expect(() => ctx.enviarFitxa(FICHA, PDF, null)).toThrow(/compde dera escòla/);
    entorno.usuario = '';
    expect(() => ctx.enviarFitxa(FICHA, PDF, null)).toThrow(/compde dera escòla/);
  });
  it('rechaza una ficha que no cumple las reglas, aunque la página la deje pasar', () => {
    expect(() => ctx.enviarFitxa({ ...FICHA, v: { ...FICHA.v, sc: 'Inventat' } }, PDF, null)).toThrow(/Revisa era ficha/);
    expect(() => ctx.enviarFitxa({ ...FICHA, foto: false }, PDF, null)).toThrow(/fòto/);
    expect(() => ctx.enviarFitxa({ ...FICHA, prof: 'algu@gmail.com' }, PDF, null)).toThrow(/mèstre/);
  });
  it('rechaza lo que no es un PDF', () => {
    expect(() => ctx.enviarFitxa(FICHA, Buffer.from('<html>').toString('base64'), null)).toThrow(/PDF/);
  });
  it('límite de envíos por hora', () => {
    for (let i = 0; i < 20; i++) ctx.enviarFitxa(FICHA, PDF, null);
    expect(() => ctx.enviarFitxa(FICHA, PDF, null)).toThrow(/massa fiches/);
  });
});

describe('Drive y correo', () => {
  it('crea raíz › curso escolar › curso › alumno, guarda el PDF y lo envía al alumno y al maestro', () => {
    const r = ctx.enviarFitxa(FICHA, PDF, null) as { enviat: boolean; correus: string[] };
    const raiz = entorno.raiz!;
    expect(raiz.nombre).toBe('Evidéncies d’aprenentatge');
    expect(entorno.props.CARPETA_ARREL).toBe(raiz.id);
    const alumno = raiz.hijas[0].hijas[0].hijas[0];
    expect([raiz.hijas[0].nombre, raiz.hijas[0].hijas[0].nombre, alumno.nombre]).toEqual(['2026-27', '5au', 'Aina Serra Bonet']);
    expect(alumno.descripcion).toBe('aina.serra@escolagarona.com');
    expect(alumno.ficheros.map((f) => [f.nombre, f.mime])).toEqual([['Scenaris-Aina-Serra-Bonet-2026-12-06.pdf', 'application/pdf']]);
    expect(r.enviat).toBe(true);
    expect(r.correus).toEqual(['aina.serra@escolagarona.com', 'tutor.5au@escolagarona.com']);
    expect(entorno.correos[0]).toMatchObject({ to: 'aina.serra@escolagarona.com', cc: 'tutor.5au@escolagarona.com', name: 'Escòla Garona' });
  });
  it('la carpeta del alumno se reconoce por su correo aunque escriba el nombre distinto', () => {
    ctx.enviarFitxa(FICHA, PDF, null);
    ctx.enviarFitxa({ ...FICHA, nom: 'Aina Serra' }, PDF, null);
    const curso = entorno.raiz!.hijas[0].hijas[0];
    expect(curso.hijas).toHaveLength(1);
    expect(curso.hijas[0].ficheros).toHaveLength(2);
    entorno.usuario = 'nil.riu@escolagarona.com';
    ctx.enviarFitxa({ ...FICHA, nom: 'Nil Riu Pons', prof: '' }, PDF, null);
    expect(curso.hijas.map((c) => c.nombre)).toEqual(['Aina Serra Bonet', 'Nil Riu Pons']);
  });
  it('sin cuota de correo: guarda igualmente y lo dice', () => {
    entorno.cuota = 0;
    const r = ctx.enviarFitxa(FICHA, PDF, null) as { enviat: boolean };
    expect(r.enviat).toBe(false);
    expect(entorno.correos).toHaveLength(0);
    expect(entorno.raiz!.hijas[0].hijas[0].hijas[0].ficheros).toHaveLength(1);
  });
});

describe('audio con QR', () => {
  it('se guarda en la carpeta del alumno, con enlace para cualquiera, y el correo lo enlaza', () => {
    const a = ctx.pujarAudio(EXPERTS, AUDIO) as { id: string; url: string; public: boolean };
    expect(a.public).toBe(true);
    expect(a.url).toBe(`https://drive.google.com/file/d/${a.id}/view`);
    const alumno = entorno.raiz!.hijas[0].hijas[0].hijas[0];
    expect(alumno.ficheros[0]).toMatchObject({ nombre: 'Experts-en-lengues-Aina-Serra-Bonet-2026-12-06.m4a', compartir: 'ANYONE_WITH_LINK' });
    ctx.enviarFitxa(EXPERTS, PDF, a.id);
    expect(String(entorno.correos[0].htmlBody)).toContain(a.url);
  });
  it('si el centro no deja compartir fuera, queda para el dominio', () => {
    entorno.prohibirPublico = true;
    const a = ctx.pujarAudio(EXPERTS, AUDIO) as { public: boolean };
    expect(a.public).toBe(false);
    expect(entorno.raiz!.hijas[0].hijas[0].hijas[0].ficheros[0].compartir).toBe('DOMAIN_WITH_LINK');
  });
  it('rechaza audio en tipos sin audio, formatos raros y audios de otra carpeta', () => {
    expect(() => ctx.pujarAudio(FICHA, AUDIO)).toThrow(/non admet àudio/);
    expect(() => ctx.pujarAudio(EXPERTS, { mime: 'application/zip', b64: AUDIO.b64 })).toThrow(/àudio/);
    const a = ctx.pujarAudio(EXPERTS, AUDIO) as { id: string };
    entorno.usuario = 'nil.riu@escolagarona.com';
    expect(() => ctx.enviarFitxa({ ...EXPERTS, nom: 'Nil Riu Pons' }, PDF, a.id)).toThrow(/dossièr/);
  });
});

describe('ficheros generados', () => {
  it('Regles.js, ReglesPagina.html y Logo.html están al día (npm run build -w @garona/evidencias)', () => {
    for (const [nombre, contenido] of Object.entries(generar())) expect(readFileSync(join(DIR, nombre), 'utf8'), nombre).toBe(contenido);
  });
});
