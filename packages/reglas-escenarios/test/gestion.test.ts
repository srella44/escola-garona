import { describe, expect, it } from 'vitest';
import {
  alternarBajaAlumno, anyoNacimiento, asignarResponsables, asignarTutor, candidatosUsuario, cambiarCaratula, claseDeTexto, entradasConMapeo,
  fijarFormaCaratula, guardarAlumno, guardarEscenario, importarAlumnos, limpiarDocente, motivoNoBaja, motivoNoCambioRol, nombreCorto,
  pareceCabecera, parsearCsv, previaImportacion, resumenPrevia, resumenUsuarios, sugerirMapeo, sugerirUsuario, tipoImagen, validarCaratula, vistaAlumno,
  type DatosEscenario, type EstadoEscenaris, type Resultado,
} from '../src';
import { INSTANTE_DEMO, estadoInicial } from '../src/semilla';

const T = INSTANTE_DEMO;
const s0 = estadoInicial();
const yo = (id: string) => s0.docentes.find(d => d.id === id)!;
const admin = yo('d-admin');
const mestre = yo('d-t4a');
const ok = <X extends object>(r: Resultado<X>): EstadoEscenaris => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
const msg = (r: Resultado<object>) => (r.ok ? '' : r.mensaje);

describe('usuario escolar sugerido', () => {
  it('como los del correo: inicial + primer apellido + año, sin acentos', () => {
    expect(anyoNacimiento('4au', '2026–2027')).toBe(2017);
    expect(anyoNacimiento('I3', '2026–2027')).toBe(2023);
    expect(anyoNacimiento('4au', 'cors')).toBeNull();
    expect(candidatosUsuario('Àlex', 'Sèrra Bòsc', 2017)[0]).toBe('a.serra2017');
    expect(sugerirUsuario('Àlex', 'Sèrra', 2017, u => u === 'a.serra2017')).toBe('al.serra2017');
    expect(sugerirUsuario('Àlex', 'Sèrra', 2017, u => ['a.serra2017', 'al.serra2017'].includes(u))).toBe('a.serra2017b');
    expect(candidatosUsuario('', 'Sèrra', 2017)).toEqual([]);
  });
});

describe('alumnado', () => {
  const datos = { nombrePila: 'Nora', apellidos: 'Pradèr Lana', claseId: 'c-4a', usuario: 'n.prader2017' };
  it('alta: solo la dirección, con registro; el usuario es único', () => {
    expect(msg(guardarAlumno(s0, mestre, null, datos, 'a-nou', T))).toMatch(/direccion/);
    const r = guardarAlumno(s0, admin, null, datos, 'a-nou', T);
    const s = ok(r);
    const a = s.alumnos.find(x => x.id === 'a-nou')!;
    expect(a).toMatchObject({ nombre: 'Nora Pradèr Lana', nombrePila: 'Nora', apellidos: 'Pradèr Lana', usuario: 'n.prader2017', claseId: 'c-4a' });
    expect(s.registro[0].accion).toBe('Alumne creat');
    expect(nombreCorto(a)).toBe('Nora P.');
    const otro = s0.alumnos[0].usuario!;
    expect(msg(guardarAlumno(s0, admin, null, { ...datos, usuario: otro.toUpperCase() }, 'a-x', T))).toMatch(/ja l’a un aute alumne/);
    expect(msg(guardarAlumno(s0, admin, null, { ...datos, nombrePila: ' ' }, 'a-x', T))).toMatch(/Manque eth nòm/);
    expect(msg(guardarAlumno(s0, admin, null, { ...datos, claseId: 'c-zz' }, 'a-x', T))).toMatch(/Classa/);
    expect(msg(guardarAlumno(s0, admin, null, { ...datos, usuario: 'n prader' }, 'a-x', T))).toMatch(/Usatgèr non valid/);
  });
  it('cambio de clase (traslado) con registro; la elección guarda la clase de entonces', () => {
    const a = s0.alumnos.find(x => s0.elecciones.some(e => e.alumnoId === x.id))!;
    const r = guardarAlumno(s0, admin, a.id, { nombrePila: a.nombre, apellidos: '', claseId: 'c-4b', usuario: a.usuario! }, 'x', T);
    const s = ok(r);
    expect(s.alumnos.find(x => x.id === a.id)!.claseId).toBe('c-4b');
    expect(s.registro[0].accion).toBe('Alumne cambiat de classa');
    expect(s.elecciones.filter(e => e.alumnoId === a.id).every(e => e.claseId === a.claseId)).toBe(true);
  });
  it('baja y vuelta: sale de la lista activa y se conserva', () => {
    const a = s0.alumnos[0];
    const s = ok(alternarBajaAlumno(s0, admin, a.id, false, T));
    expect(s.alumnos.some(x => x.id === a.id)).toBe(false);
    expect(s.bajas!.map(x => x.id)).toEqual([a.id]);
    // Su usuario sigue ocupado.
    expect(msg(guardarAlumno(s, admin, null, { nombrePila: 'X', apellidos: '', claseId: 'c-4a', usuario: a.usuario! }, 'y', T))).toMatch(/ja l’a/);
    const s2 = ok(alternarBajaAlumno(s, admin, a.id, true, T));
    expect(s2.alumnos.some(x => x.id === a.id)).toBe(true);
    expect(s2.bajas).toEqual([]);
    expect(msg(alternarBajaAlumno(s0, mestre, a.id, false, T))).toMatch(/direccion/);
  });
});

describe('importación', () => {
  it('CSV con cabecera, mapeo sugerido y clases escritas de muchas maneras', () => {
    const t = parsearCsv('﻿Nom;Cognoms;Classe;Usuari\nNora;Pradèr;4au A;\nPau;Tuca;4B;p.tuca2017\n');
    expect(pareceCabecera(t[0])).toBe(true);
    expect(sugerirMapeo(t[0])).toEqual({ nombre: 0, apellidos: 1, clase: 2, usuario: 3 });
    const cl = s0.clases;
    expect(claseDeTexto(cl, '4au A')?.id).toBe('c-4a');
    expect(claseDeTexto(cl, '4t b')?.id).toBe('c-4b');
    expect(claseDeTexto(cl, '5º-A')?.id).toBe('c-5a');
    expect(claseDeTexto(cl, 'P3 B')?.nivel).toBe('I3');
    expect(claseDeTexto(cl, '1r C')?.nombre).toBe('1èr C');
    expect(claseDeTexto(cl, '9au A')).toBeUndefined();
  });
  it('vista previa: crear, ya existe, repetida en el fichero y errores; usuario propuesto libre', () => {
    const ya = s0.alumnos.find(a => a.claseId === 'c-4a')!;
    const entradas = entradasConMapeo([
      ['Nora Pradèr Lana', '4au A', ''],
      [ya.nombre, '4au A', ''],
      ['Nora Pradèr Lana', '4au A', ''],
      ['', '4au A', ''],
      ['Pau Tuca', '9au Z', ''],
      ['Pau Tuca', '4au B', s0.alumnos[3].usuario!],
      ['Ona Sèrra', '4au B', 'o sèrra'],
    ], { nombre: 0, clase: 1, usuario: 2 });
    const p = previaImportacion(s0, entradas, u => u === 'n.prader2017');
    expect(p.map(f => f.estado)).toEqual(['crear', 'existent', 'repetit', 'error', 'error', 'error', 'error']);
    expect(p[0]).toMatchObject({ nombrePila: 'Nora', apellidos: 'Pradèr Lana', usuario: 'no.prader2017', usuarioSugerido: true, claseId: 'c-4a' });
    expect(p[4].mensaje).toMatch(/desconeishuda/);
    expect(p[5].mensaje).toMatch(/ja l’a un aute alumne/);
    expect(resumenPrevia(p)).toEqual({ crear: 1, existent: 1, repetit: 1, error: 4 });
    const r = importarAlumnos(s0, admin, p, (() => { let n = 0; return () => `imp-${++n}`; })(), T);
    const s = ok(r);
    expect(s.alumnos.length).toBe(s0.alumnos.length + 1);
    expect(s.registro[0]).toMatchObject({ accion: 'Alumnat importat', detalle: '1 alumnes naui · 6 files sautades' });
    expect(msg(importarAlumnos(s0, mestre, p, () => 'x', T))).toMatch(/direccion/);
    expect(msg(importarAlumnos(s0, admin, p.filter(f => f.estado === 'error'), () => 'x', T))).toMatch(/cap de fila/);
  });
  it('cabeceras habituales: nombre de usuario, dos apellidos, nivel y grupo aparte, correo', () => {
    expect(sugerirMapeo(['Nom de l’alumne', 'Primer cognom', 'Segon cognom', 'Grup classe', 'Nom d’usuari'])).toEqual({ nombre: 0, apellidos: 1, apellidos2: 2, clase: 3, usuario: 4 });
    expect(sugerirMapeo(['Nombre', 'Apellido 1', 'Apellido 2', 'Curso', 'Grupo', 'Nombre de usuario'])).toEqual({ nombre: 0, apellidos: 1, apellidos2: 2, clase: 3, grupo: 4, usuario: 5 });
    expect(sugerirMapeo(['First name', 'Last name', 'Class', 'Username'])).toEqual({ nombre: 0, apellidos: 1, clase: 2, usuario: 3 });
    expect(sugerirMapeo(['user_name', 'Nòm', 'Cognòms', 'Classa'])).toEqual({ usuario: 0, nombre: 1, apellidos: 2, clase: 3 });
    expect(sugerirMapeo(['Alumne', 'Grup', 'Correu electrònic'])).toEqual({ nombre: 0, clase: 1, usuario: 2 });
    // Con usuario y correo, manda el usuario.
    expect(sugerirMapeo(['Nom', 'Classe', 'Correu', 'Usuari']).usuario).toBe(3);
    expect(pareceCabecera(['Nora', 'Pradèr', '4au A'])).toBe(false);
    const e = entradasConMapeo([['Nora', 'Pradèr', 'Lana', '4t', 'A', 'N.Prader2017@escola.exemple']], { nombre: 0, apellidos: 1, apellidos2: 2, clase: 3, grupo: 4, usuario: 5 });
    expect(e).toEqual([{ nombre: 'Nora', apellidos: 'Pradèr Lana', clase: '4t A', usuario: 'N.Prader2017@escola.exemple' }]);
    expect(entradasConMapeo([['Nil', '4au A', 'A']], { nombre: 0, clase: 1, grupo: 2 })[0].clase).toBe('4au A');
    const p = previaImportacion(s0, e);
    expect(p[0]).toMatchObject({ estado: 'crear', usuario: 'n.prader2017', usuarioSugerido: false, claseId: 'c-4a', apellidos: 'Pradèr Lana' });
  });
  it('usuario del fichero: se usa tal cual (validado); repetido en el fichero o en la base → error; vacío → propuesto', () => {
    const ya = s0.alumnos[3].usuario!;
    const p = previaImportacion(s0, entradasConMapeo([
      ['Nil', 'Sola', '4au A', ''], // la propuesta sería «n.sola2017», pero la fila 4 la trae escrita
      ['Pau', 'Tuca', '4au A', 'P.Tuca2017'],
      ['Pol', 'Tuca', '4au B', 'p.tuca2017'],
      ['Nadia', 'Sola', '4au B', 'n.sola2017'],
      ['Ona', 'Sèrra', '4au B', ya],
      ['Iu', 'Vidal', '4au B', 'i vidal'],
    ], { nombre: 0, apellidos: 1, clase: 2, usuario: 3 }));
    expect(p.map(f => f.estado)).toEqual(['crear', 'crear', 'error', 'crear', 'error', 'error']);
    expect(p[0]).toMatchObject({ usuario: 'ni.sola2017', usuarioSugerido: true });
    expect(p[1]).toMatchObject({ usuario: 'p.tuca2017', usuarioSugerido: false, mensaje: '' });
    expect(p[2].mensaje).toBe('Er usatgèr «p.tuca2017» ja ei ena fila 2.');
    expect(p[3]).toMatchObject({ usuario: 'n.sola2017', usuarioSugerido: false });
    expect(p[4].mensaje).toMatch(/ja l’a un aute alumne/);
    expect(p[5].mensaje).toMatch(/Usatgèr non valid/);
    expect(resumenUsuarios(p)).toEqual({ fichero: 2, sugeridos: 1 });
  });
  it('dos filas nuevas sin usuario no reciben el mismo', () => {
    const p = previaImportacion(s0, entradasConMapeo([['Nil', 'Sola', '4au A'], ['Nina', 'Sola', '4au B']], { nombre: 0, apellidos: 1, clase: 2 }));
    expect(p.map(f => f.usuario)).toEqual(['n.sola2017', 'ni.sola2017']);
  });
});

describe('tutorías y responsables', () => {
  it('tutor de una clase: solo la dirección, docente activo', () => {
    const s = ok(asignarTutor(s0, admin, 'c-4a', 'd-m1', T));
    expect(s.clases.find(c => c.id === 'c-4a')!.tutorId).toBe('d-m1');
    expect(s.registro[0]).toMatchObject({ accion: 'Tutor assignat', detalle: '4au A · Mèstre Dàrius' });
    expect(ok(asignarTutor(s0, admin, 'c-4a', null, T)).clases.find(c => c.id === 'c-4a')!.tutorId).toBeNull();
    expect(msg(asignarTutor(s0, mestre, 'c-4a', 'd-m1', T))).toMatch(/direccion/);
    expect(msg(asignarTutor(s0, admin, 'c-4a', 'd-no', T))).toMatch(/Docent/);
  });
  it('responsables por etapa: máximo 2; null = no disponible; «abiertas» pasa a las evaluaciones abiertas', () => {
    expect(msg(asignarResponsables(s0, admin, 'e-labo', 'Cicle superior', ['d-m1', 'd-m2', 'd-t4a'], T))).toMatch(/dus/);
    const s = ok(asignarResponsables(s0, admin, 'e-labo', 'Infantila', null, T));
    expect(s.escenarios.find(e => e.id === 'e-labo')!.responsables.Infantila).toBeUndefined();
    const abiertas = s0.participaciones.filter(p => p.escenarioId === 'e-labo' && (p.estado === 'Pendent' || p.estado === 'En cors')
      && !s0.trimestres.find(t => t.id === p.trimestreId)!.cerrado);
    const acabadas = s0.participaciones.filter(p => p.escenarioId === 'e-labo' && p.estado === 'Acabada');
    const r = asignarResponsables(s0, admin, 'e-labo', 'Cicle superior', ['d-m2'], T, { abiertas: true });
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.actualizadas).toBe(abiertas.length);
    for (const p of r.estado.participaciones.filter(x => abiertas.some(y => y.id === x.id))) expect(p.responsables).toEqual(['d-m2']);
    for (const p of r.estado.participaciones.filter(x => acabadas.some(y => y.id === x.id))) expect(p.responsables).not.toEqual(['d-m2']);
    const sin = ok(asignarResponsables(s0, admin, 'e-labo', 'Cicle superior', ['d-m2'], T));
    expect(sin.participaciones).toBe(s0.participaciones);
  });
});

describe('catálogo de escenarios', () => {
  const nuevo: DatosEscenario = {
    nombre: 'Astronomia', descripcion: 'Mirar es estèles e hèr un planetari.', espacio: 'Sala gran', color: '#3567a8', icono: 'mon', activo: true,
    responsables: { 'Cicle superior': ['d-m1'] },
  };
  it('alta y cambio con validación (nombre único, color, icono, frase corta)', () => {
    const r = guardarEscenario(s0, admin, null, nuevo, 'e-astro', T);
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.escenario).toMatchObject({ id: 'e-astro', color: '#3567A8', caratula: null, responsables: { 'Cicle superior': ['d-m1'] } });
    expect(r.estado.registro[0].accion).toBe('Scenari creat');
    expect(msg(guardarEscenario(s0, admin, null, { ...nuevo, nombre: 'laboratòri' }, 'x', T))).toMatch(/Ja i a/);
    expect(msg(guardarEscenario(s0, admin, null, { ...nuevo, color: 'blau' }, 'x', T))).toMatch(/Color/);
    expect(msg(guardarEscenario(s0, admin, null, { ...nuevo, icono: 'drac' as never }, 'x', T))).toMatch(/Icòna/);
    expect(msg(guardarEscenario(s0, admin, null, { ...nuevo, descripcion: 'x'.repeat(141) }, 'x', T))).toMatch(/massa longa/);
    expect(msg(guardarEscenario(s0, mestre, null, nuevo, 'x', T))).toMatch(/direccion/);
    const e = s0.escenarios[0];
    const s = ok(guardarEscenario(r.estado, admin, e.id, { ...nuevo, nombre: e.nombre, responsables: e.responsables, activo: false }, 'x', T));
    expect(s.escenarios.find(x => x.id === e.id)).toMatchObject({ activo: false, icono: 'mon', emoji: e.emoji });
  });
  it('carátula y forma', () => {
    const s = ok(cambiarCaratula(s0, admin, 'e-labo', 'abc12345', T));
    expect(s.escenarios.find(e => e.id === 'e-labo')!.caratula).toBe('abc12345');
    expect(s.registro[0].accion).toBe('Caratula pujada');
    const s2 = ok(fijarFormaCaratula(s, admin, 'arc', T));
    expect(s2.config.formaCaratula).toBe('arc');
    expect(msg(fijarFormaCaratula(s, admin, 'cercle' as never, T))).toMatch(/Forma/);
    // La web del alumnado recibe la carátula y la forma (y nada más del escenario).
    const turno = s2.turnos[0];
    const abierto = { ...s2, turnos: s2.turnos.map(t => (t.id === turno.id ? { ...t, abierto: true } : t)) };
    const a = abierto.alumnos.find(x => x.claseId === 'c-4a')!;
    const v = vistaAlumno(abierto, a.id)!;
    expect(v.forma).toBe('arc');
    expect(v.escenaris.find(e => e.escenarioId === 'e-labo')!.caratula).toBe('abc12345');
  });
  it('la imagen se reconoce por sus bytes y tiene un máximo', () => {
    const webp = new Uint8Array([...'RIFF'].map(c => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBPVP8 '].map(c => c.charCodeAt(0))));
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
    expect(tipoImagen(webp)).toBe('image/webp');
    expect(tipoImagen(png)).toBe('image/png');
    expect(validarCaratula(png, 'image/png')).toBeNull();
    expect(validarCaratula(png, 'image/webp')).toMatch(/tipe/);
    expect(validarCaratula(Uint8Array.from('<svg onload=alert(1)>', c => c.charCodeAt(0)), 'image/png')).toMatch(/Format/);
    expect(validarCaratula(new Uint8Array(600_001), 'image/png')).toMatch(/massa gran/);
  });
});

describe('cuentas del profesorado', () => {
  it('datos limpios y bajas protegidas', () => {
    expect(limpiarDocente({ nombre: ' Mèstra  Nòva ', usuario: 'Nova.Demo', rol: 'mestre' })).toEqual({ ok: true, datos: { nombre: 'Mèstra Nòva', usuario: 'nova.demo', rol: 'mestre' } });
    expect(limpiarDocente({ nombre: 'X', usuario: 'a b', rol: 'mestre' }).ok).toBe(false);
    expect(motivoNoBaja(s0, admin, 'd-admin', 1, true)).toMatch(/tu madeish/);
    expect(motivoNoBaja(s0, admin, 'd-t4a', 1, false)).toMatch(/tutor de 4au A/);
    expect(motivoNoBaja(s0, admin, 'd-m1', 1, false)).toMatch(/responsable/);
    const libre = ok(asignarTutor(s0, admin, 'c-4a', null, T));
    expect(motivoNoBaja(libre, admin, 'd-t4a', 1, false)).toMatch(/responsable de Talhèr d’art/);
    expect(motivoNoBaja(s0, admin, 'd-admin', 2, true)).toMatch(/tu madeish/);
    expect(motivoNoBaja(s0, yo('d-t4a'), 'd-admin', 1, true)).toMatch(/ath mens/);
    expect(motivoNoCambioRol(admin, 'd-admin', 'admin', 'mestre', 2)).toMatch(/tu madeish/);
    expect(motivoNoCambioRol(admin, 'd-x', 'admin', 'mestre', 1)).toMatch(/ath mens/);
    expect(motivoNoCambioRol(admin, 'd-x', 'admin', 'mestre', 2)).toBeNull();
  });
});
