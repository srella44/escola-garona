import { describe, expect, it } from 'vitest';
import {
  anotarEnvio, asuntoCorreo, audioAceptado, camposActivos, correoValido, cuerpoCorreo, cursoEscolar, extensionAudio, idsDelPaso,
  LIMITES, nombreArchivo, nombreCarpetaAlumno, normalizarFicha, rutaCarpeta, tipoDe, TIPOS, validarFicha, type Ficha,
} from '../src';

// Datos ficticios.
const HOY = '2026-12-06';
const base = (tipo: string, v: Record<string, string>, extra: Partial<Ficha> = {}): Ficha =>
  normalizarFicha({ tipo, nom: 'Aina Serra Bonet', curs: '5au', data: HOY, prof: '', v, foto: true, audio: false, ...extra });

const SCENARIS = { sc: 'Marie Curie', act: 'Un volcan', q1: 'Un dessenh', q2: 'Era pasta', q3: 'Barrejar', q4: 'Òc, fòrça', stars: '4' };
const PROJECTE = { tit: "Projècte dera Val d'Aran", n: '3', mode: 'En grop', comp: 'Nil e Jana', saber: 'Per on passe', fet: 'Mapes', apres: 'Vielha', coop: 'Cada un ua part', ara: 'Mès pòbles', stars: '5' };
const PREPAUSES = { ci: 'Er aigua', prob: 'Era hònt pèrd aigua', abans: 'Litres', fet: 'Mesurar', apres: 'Cent litres', servis: 'Estauviar', stars: '5' };
const EXPERTS = { lang: 'Anglés', area: 'Expression orau|Comprenença orau', tit: 'My animal', fet: 'Un àudio', voc: 'wolf, pack', cost: 'Howl', milh: 'Mès lent', stars: '4' };

describe('fichas válidas de los 4 tipos', () => {
  it('cada ejemplo pasa la validación', () => {
    expect(validarFicha(base('scenaris', SCENARIS), { hoy: HOY })).toEqual({});
    expect(validarFicha(base('projecte', PROJECTE), { hoy: HOY })).toEqual({});
    expect(validarFicha(base('prepauses', PREPAUSES), { hoy: HOY })).toEqual({});
    expect(validarFicha(base('experts', EXPERTS, { foto: false, audio: true }), { hoy: HOY })).toEqual({});
  });
  it('los cuatro tipos tienen tipo de documento y estrellas', () => {
    expect(TIPOS.map((t) => t.id)).toEqual(['projecte', 'scenaris', 'prepauses', 'experts']);
    expect(TIPOS.filter((t) => t.documento === 'Carpeta d’aprenentatge').map((t) => t.id)).toEqual(['projecte', 'prepauses']);
    for (const t of TIPOS) expect(t.reflexiones.some((c) => c.k === 'estrellas')).toBe(true);
  });
});

describe('validación', () => {
  it('tipo desconocido', () => {
    expect(validarFicha(base('altre', {}), { hoy: HOY })).toEqual({ tipo: 'Tria un tipe de trabalh.' });
  });
  it('nombre con apellido, curso de 4au a 6au, fecha de hoy o del último año', () => {
    const e = validarFicha(base('scenaris', SCENARIS, { nom: 'Aina', curs: '3au', data: '2026-12-09' }), { hoy: HOY });
    expect(Object.keys(e).sort()).toEqual(['curs', 'data', 'nom']);
    expect(validarFicha(base('scenaris', SCENARIS, { data: '2026-02-30' }), { hoy: HOY }).data).toBeTruthy();
    expect(validarFicha(base('scenaris', SCENARIS, { data: '2025-11-01' }), { hoy: HOY }).data).toBeTruthy();
    expect(validarFicha(base('scenaris', SCENARIS, { data: '2026-09-10' }), { hoy: HOY })).toEqual({});
  });
  it('el correo del maestro solo del dominio del centro', () => {
    expect(validarFicha(base('scenaris', SCENARIS, { prof: 'tutor@gmail.com' }), { hoy: HOY }).prof).toBeTruthy();
    expect(validarFicha(base('scenaris', SCENARIS, { prof: 'Tutor.5au@EscolaGarona.com' }), { hoy: HOY })).toEqual({});
  });
  it('foto obligatoria salvo en Expèrts en lengües', () => {
    expect(validarFicha(base('scenaris', SCENARIS, { foto: false }), { hoy: HOY }).foto).toBeTruthy();
    expect(validarFicha(base('projecte', PROJECTE, { foto: false }), { hoy: HOY }).foto).toBeTruthy();
    expect(validarFicha(base('prepauses', PREPAUSES, { foto: false }), { hoy: HOY }).foto).toBeTruthy();
    expect(validarFicha(base('experts', EXPERTS, { foto: false }), { hoy: HOY })).toEqual({});
  });
  it('opciones fuera de la lista, estrellas fuera de 1–5, multi repetido', () => {
    const e = validarFicha(base('experts', { ...EXPERTS, lang: 'Alemany', area: 'Ortografia|Ortografia', stars: '6' }), { hoy: HOY });
    expect(Object.keys(e).sort()).toEqual(['area', 'lang', 'stars']);
    expect(validarFicha(base('scenaris', { ...SCENARIS, sc: 'Escenari inventat' }), { hoy: HOY }).sc).toBeTruthy();
  });
  it('textos demasiado largos y respuestas vacías', () => {
    const e = validarFicha(base('scenaris', { ...SCENARIS, act: 'x'.repeat(91), q1: '', q2: 'ok' }), { hoy: HOY });
    expect(e).toEqual({ act: 'Eth tèxte ei massa long.', q1: 'Respon ad aguesta pregunta.', q2: 'Respon ad aguesta pregunta.' });
    expect(validarFicha(base('scenaris', { ...SCENARIS, q3: 'x'.repeat(381) }), { hoy: HOY }).q3).toBe('Eth tèxte ei massa long.');
  });
  it('número de ficha del proyecto: 1 a 999', () => {
    expect(validarFicha(base('projecte', { ...PROJECTE, n: '0' }), { hoy: HOY }).n).toBeTruthy();
    expect(validarFicha(base('projecte', { ...PROJECTE, n: '12a' }), { hoy: HOY }).n).toBeTruthy();
    expect(validarFicha(base('projecte', { ...PROJECTE, n: '12' }), { hoy: HOY })).toEqual({});
  });
});

describe('campos que dependen de otros', () => {
  it('individual: no pide compañeros ni «trabajar juntos», y los quita al normalizar', () => {
    const f = base('projecte', { ...PROJECTE, mode: 'Individuau' });
    expect(validarFicha(f, { hoy: HOY })).toEqual({});
    expect(f.v.comp).toBeUndefined();
    expect(f.v.coop).toBeUndefined();
    const t = tipoDe('projecte')!;
    expect(camposActivos(t, 2, f.v).map((c) => c.id)).toEqual(['tit', 'n', 'mode', 'foto']);
  });
  it('en grupo: compañeros y «trabajar juntos» obligatorios', () => {
    const e = validarFicha(base('projecte', { ...PROJECTE, comp: '', coop: '' }), { hoy: HOY });
    expect(Object.keys(e).sort()).toEqual(['comp', 'coop']);
  });
  it('idsDelPaso separa los errores por pantalla', () => {
    const f = base('projecte', PROJECTE);
    expect(idsDelPaso(f, 1)).toEqual(['nom', 'curs', 'data', 'prof']);
    expect(idsDelPaso(f, 3)).toContain('coop');
  });
});

describe('normalización', () => {
  it('quita campos desconocidos, espacios y caracteres de control; el audio solo donde se puede', () => {
    const f = normalizarFicha({ tipo: 'scenaris', nom: '  Aina\u0000  Serra  ', curs: '5au', data: HOY, prof: ' A@EscolaGarona.com ', v: { sc: 'Arzak', q1: ' a\r\n\r\n\r\n\r\nb ', inventat: 'x' } as Record<string, string>, foto: true, audio: true });
    expect(f.nom).toBe('Aina Serra');
    expect(f.prof).toBe('a@escolagarona.com');
    expect(f.v.q1).toBe('a\n\nb');
    expect('inventat' in f.v).toBe(false);
    expect(f.audio).toBe(false);
    expect(normalizarFicha({ tipo: 'experts', audio: true }).audio).toBe(true);
  });
  it('valores que no son texto no rompen nada', () => {
    const f = normalizarFicha({ tipo: 'scenaris', v: { sc: 3 as unknown as string, act: null as unknown as string } });
    expect(f.v.sc).toBe('3');
    expect(f.v.act).toBe('');
  });
});

describe('Drive, nombres y correo', () => {
  it('curso escolar de agosto a julio', () => {
    expect(cursoEscolar('2026-12-06')).toBe('2026-27');
    expect(cursoEscolar('2027-07-31')).toBe('2026-27');
    expect(cursoEscolar('2027-08-01')).toBe('2027-28');
    expect(cursoEscolar('mal')).toBe('');
  });
  it('ruta: curso escolar › curso › alumno', () => {
    expect(rutaCarpeta(base('scenaris', SCENARIS))).toEqual(['2026-27', '5au', 'Aina Serra Bonet']);
    expect(nombreCarpetaAlumno('Aina / Serra: "Bonet"')).toBe('Aina Serra Bonet');
  });
  it('nombre del PDF sin acentos; el del proyecto lleva el nombre y el número de ficha', () => {
    expect(nombreArchivo(base('scenaris', SCENARIS))).toBe('Scenaris-Aina-Serra-Bonet-2026-12-06.pdf');
    expect(nombreArchivo(base('projecte', PROJECTE))).toBe('Projecte-Projecte-dera-Val-d-Aran-3-Aina-Serra-Bonet-2026-12-06.pdf');
    expect(nombreArchivo(base('experts', EXPERTS), 'm4a')).toBe('Experts-en-lengues-Aina-Serra-Bonet-2026-12-06.m4a');
  });
  it('correos del centro', () => {
    expect(correoValido('aina.serra@escolagarona.com')).toBe(true);
    expect(correoValido('aina.serra@escolagarona.com.evil.cat')).toBe(false);
    expect(correoValido('aina@gmail.com')).toBe(false);
    expect(correoValido('')).toBe(false);
  });
  it('asunto y cuerpo del correo escapan lo que escribe el alumno', () => {
    const f = base('scenaris', SCENARIS, { nom: 'Aina <b>Serra</b>' });
    expect(asuntoCorreo(f)).toBe('Evidéncia d’aprenentatge · Scenaris · Aina <b>Serra</b>');
    const html = cuerpoCorreo(f, { audio: 'https://drive.google.com/file/d/y/view' });
    expect(html).toContain('Bon dia, Aina,');
    expect(html).toContain('06/12/2026');
    expect(html).toContain('Escota er àudio');
    expect(html).not.toContain('<b>Serra');
    expect(cuerpoCorreo(f)).not.toContain('Escota er àudio');
  });
});

describe('límites', () => {
  it('como mucho N envíos por hora y persona', () => {
    let m: number[] = [];
    for (let i = 0; i < LIMITES.enviosPorHora; i++) m = anotarEnvio(m, 1000 + i)!;
    expect(anotarEnvio(m, 2000)).toBeNull();
    expect(anotarEnvio(m, 1000 + 3_600_000)).toHaveLength(LIMITES.enviosPorHora);
  });
  it('audio: tipos de grabadora y tamaño máximo', () => {
    expect(audioAceptado('audio/x-m4a', 1000)).toBe(true);
    expect(audioAceptado('audio/webm', 1000)).toBe(true);
    expect(audioAceptado('video/mp4', 1000)).toBe(false);
    expect(audioAceptado('audio/mpeg', LIMITES.audio + 1)).toBe(false);
    expect(extensionAudio('audio/x-m4a')).toBe('m4a');
    expect(extensionAudio('audio/mpeg')).toBe('mp3');
  });
});
