import { describe, expect, it } from 'vitest';
import {
  abierta, acabarSustitucion, ajustar, alternarAbsencia, avisosDe, cargasDe, cerrarParticipacion, clasesTutor, crearSustitucion, esResponsable,
  estaDeBaja, estadoSustitucion, esTutorDe, fechaLocal, finExclusivo, guardarTexto, momentoDocente, motivoNoBaja, nombreAutor, ponerNotas,
  puedeAsignar, puedeEvaluar, puedeVerAlumno, registrarEleccion, responsablesEfectivos, resumenCargas, seSolapan, sustituidosPor, sustitutoDe,
  vigenteEn, type EstadoEscenaris, type Resultado, type Sustitucion,
} from '../src';
import { INSTANTE_DEMO, estadoInicial } from '../src/semilla';

const T = INSTANTE_DEMO;
const base = (): EstadoEscenaris => ({ ...estadoInicial(), hoy: '2027-02-15' });
const s0 = base();
const doc = (id: string) => s0.docentes.find(d => d.id === id)!;
const admin = doc('d-admin');
const aura = doc('d-t4a'); // tutora de 4au A y responsable de «Talhèr d’art»
const elna = doc('d-m2');
const ok = <X extends object>(r: Resultado<X>): { estado: EstadoEscenaris } & X => {
  if (!r.ok) throw new Error(r.mensaje);
  return r;
};
const est = (r: Resultado<object>) => { if (!r.ok) throw new Error(r.mensaje); return r.estado; };
const msg = (r: Resultado<object>) => (r.ok ? '' : r.mensaje);
const baja = (s: EstadoEscenaris, d: Partial<{ titularId: string; sustitutoId: string; inicio: string; finPrevista: string | null }> = {}, id = 'b1') =>
  crearSustitucion(s, admin, { titularId: 'd-t4a', sustitutoId: 'd-m2', inicio: '2027-02-15', finPrevista: null, ...d }, id, T);
const conBaja = (d = {}) => est(baja(s0, d));
const deArtAbierta = (s: EstadoEscenaris) => s.participaciones.find(p => p.responsables.includes('d-t4a') && abierta(p) && s.trimestres.find(t => t.id === p.trimestreId)?.modo === 'rubrica')!;

describe('bajas temporales · fechas', () => {
  const x: Sustitucion = { id: 'x', titularId: 'a', sustitutoId: 'b', inicio: '2027-02-10', finPrevista: '2027-02-20', fin: null };
  it('vigente de inicio a la fecha prevista (incluida); «fin» es el día en que el titular vuelve', () => {
    expect(vigenteEn(x, '2027-02-09')).toBe(false);
    expect(vigenteEn(x, '2027-02-10')).toBe(true);
    expect(vigenteEn(x, '2027-02-20')).toBe(true);
    expect(vigenteEn(x, '2027-02-21')).toBe(false);
    expect(vigenteEn({ ...x, fin: '2027-02-15' }, '2027-02-14')).toBe(true);
    expect(vigenteEn({ ...x, fin: '2027-02-15' }, '2027-02-15')).toBe(false);
    expect(vigenteEn(x, undefined)).toBe(false);
    expect(finExclusivo(x)).toBe('2027-02-21');
    expect(finExclusivo({ ...x, finPrevista: null })).toBeNull();
    expect(estadoSustitucion(x, '2027-02-01')).toBe('programada');
    expect(estadoSustitucion(x, '2027-02-12')).toBe('vigente');
    expect(estadoSustitucion(x, '2027-03-01')).toBe('acabada');
  });
  it('solapes: sin fin se solapa con todo lo posterior; una baja anulada no ocupa días', () => {
    const y = { ...x, id: 'y', inicio: '2027-02-21', finPrevista: null };
    expect(seSolapan(x, y)).toBe(false);
    expect(seSolapan(x, { ...y, inicio: '2027-02-20' })).toBe(true);
    expect(seSolapan({ ...x, fin: '2027-02-10' }, { ...y, inicio: '2027-02-12' })).toBe(false);
  });
  it('el día del centro es el de Europe/Madrid', () => {
    expect(fechaLocal('2027-02-14T23:30:00.000Z')).toBe('2027-02-15');
    expect(fechaLocal('2027-07-01T21:59:00.000Z')).toBe('2027-07-01');
  });
});

describe('bajas temporales · crear y acabar', () => {
  it('solo la dirección; el sustituto recibe tutoría y escenarios; registro con lo que pasa', () => {
    expect(msg(crearSustitucion(s0, aura, { titularId: 'd-t4a', sustitutoId: 'd-m2', inicio: '2027-02-15', finPrevista: null }, 'b', T))).toMatch(/direccion/);
    const r = ok(baja(s0, { finPrevista: '2027-03-01' }));
    expect(r.sustitucion).toMatchObject({ titularId: 'd-t4a', sustitutoId: 'd-m2', inicio: '2027-02-15', finPrevista: '2027-03-01', fin: null });
    expect(r.estado.registro[0].accion).toBe('Baixa temporau');
    expect(r.estado.registro[0].detalle).toContain('Mèstra Aura · substitut: Mèstra Elna · dempús 15/02/2027 enquia 01/03/2027 · tutoria de 4au A');
    expect(resumenCargas(s0, 'd-t4a')).toContain('Talhèr d’art');
    expect(cargasDe(s0, 'd-t4a').clases.map(c => c.id)).toEqual(['c-4a']);
    const s = r.estado;
    expect(estaDeBaja(s, 'd-t4a')).toBe(true);
    expect(sustitutoDe(s, 'd-t4a')).toBe('d-m2');
    expect(sustituidosPor(s, 'd-m2')).toEqual(['d-t4a']);
    expect(esTutorDe(s, elna, 'c-4a')).toBe(true);
    expect(esTutorDe(s, aura, 'c-4a')).toBe(false);
    expect(clasesTutor(s, elna).map(c => c.id)).toEqual(['c-4a']);
    expect(responsablesEfectivos(s, ['d-t4a', 'd-m2'])).toEqual(['d-m2']);
    // Nada guardado cambia de dueño.
    expect(s.clases.find(c => c.id === 'c-4a')!.tutorId).toBe('d-t4a');
  });
  it('validación: fechas, misma persona, solapes del titular y del sustituto, cadenas', () => {
    expect(msg(baja(s0, { sustitutoId: 'd-t4a' }))).toMatch(/auta persona/);
    expect(msg(baja(s0, { sustitutoId: 'd-no' }))).toMatch(/substitut/);
    expect(msg(baja(s0, { inicio: '2027-02-30' }))).toMatch(/començament/);
    expect(msg(baja(s0, { finPrevista: '2027-02-01' }))).toMatch(/abans/);
    const s = conBaja({ finPrevista: '2027-02-20' });
    expect(msg(baja(s, { inicio: '2027-02-18' }, 'b2'))).toMatch(/ja a ua baixa/);
    expect(baja(s, { inicio: '2027-02-21' }, 'b2').ok).toBe(true); // bajas seguidas
    expect(msg(baja(s, { titularId: 'd-m2', sustitutoId: 'd-m1', inicio: '2027-02-16' }, 'b2'))).toMatch(/substitut d’ua auta persona/);
    expect(msg(baja(s, { titularId: 'd-m1', sustitutoId: 'd-t4a', inicio: '2027-02-16' }, 'b2'))).toMatch(/ei de baixa/);
    // Un sustituto puede cubrir a más de una persona.
    const dos = est(baja(s, { titularId: 'd-t4b', sustitutoId: 'd-m2' }, 'b2'));
    expect(sustituidosPor(dos, 'd-m2').sort()).toEqual(['d-t4a', 'd-t4b']);
    expect(clasesTutor(dos, elna).map(c => c.id).sort()).toEqual(['c-4a', 'c-4b']);
  });
  it('«Fin dera baixa»: todo vuelve hoy; una programada se anula; no dos veces; registro', () => {
    const s = conBaja();
    const r = ok(acabarSustitucion(s, admin, 'b1', T));
    expect(r.sustitucion.fin).toBe('2027-02-15');
    expect(r.estado.registro[0]).toMatchObject({ accion: 'Fin dera baixa', detalle: 'Mèstra Aura · substitut: Mèstra Elna' });
    expect(esTutorDe(r.estado, aura, 'c-4a')).toBe(true);
    expect(esTutorDe(r.estado, elna, 'c-4a')).toBe(false);
    expect(msg(acabarSustitucion(r.estado, admin, 'b1', T))).toMatch(/ja ei acabada/);
    expect(msg(acabarSustitucion(s, aura, 'b1', T))).toMatch(/direccion/);
    const prog = est(baja(s0, { inicio: '2027-03-01' }));
    expect(estaDeBaja(prog, 'd-t4a')).toBe(false);
    const an = ok(acabarSustitucion(prog, admin, 'b1', T));
    expect([an.sustitucion.fin, an.estado.registro[0].accion]).toEqual(['2027-03-01', 'Baixa anullada']);
    // La fecha prevista acaba la baja sola: el día siguiente el titular vuelve.
    const auto = { ...conBaja({ finPrevista: '2027-02-16' }), hoy: '2027-02-17' };
    expect(esTutorDe(auto, aura, 'c-4a')).toBe(true);
  });
  it('no se da de baja la cuenta de quien está en una baja abierta (titular o sustituto)', () => {
    const s = { ...conBaja(), clases: s0.clases.map(c => ({ ...c, tutorId: null })), escenarios: s0.escenarios.map(e => ({ ...e, responsables: {} })) };
    expect(motivoNoBaja(s, admin, 'd-m2', 2, false)).toMatch(/substitut de Mèstra Aura/);
    expect(motivoNoBaja(s, admin, 'd-t4a', 2, false)).toMatch(/baixa temporau/);
  });
});

describe('bajas temporales · permisos efectivos (lo que comprueba el servidor)', () => {
  it('evaluar: el sustituto puede y firma; el titular de baja no; al acabar, al revés', () => {
    const s = conBaja();
    const p = deArtAbierta(s);
    const ind = s.rubricas.find(r => r.id === p.rubricaId)!.indicadores[0].id;
    expect(puedeEvaluar(s, aura, p)).toBe(false);
    expect(puedeEvaluar(s, elna, p)).toBe(true);
    expect(esResponsable(s, 'd-m2', p)).toBe(true);
    expect(msg(ponerNotas(s, aura, p.id, { [ind]: 3 }))).toMatch(/responsables/);
    const s1 = est(ponerNotas(s, elna, p.id, { [ind]: 3 }));
    const p1 = s1.participaciones.find(x => x.id === p.id)!;
    expect(p1).toMatchObject({ autorId: 'd-m2', sustituyeA: 'd-t4a', responsables: p.responsables });
    expect(nombreAutor(s1, p1.autorId, p1.sustituyeA)).toBe('Mèstra Elna (substitucion de Mèstra Aura)');
    const s2 = est(cerrarParticipacion(s1, elna, p.id, T));
    expect(s2.registro[0]).toMatchObject({ quien: 'Mèstra Elna (substitucion de Mèstra Aura)', accion: 'Avaloracion barrada' });
    // Fin de la baja: el trabajo se queda (firmado por el sustituto); la titular vuelve a evaluar; el sustituto ya no.
    const fin = est(acabarSustitucion(s1, admin, 'b1', T));
    expect(fin.participaciones.find(x => x.id === p.id)!.notas[ind]).toBe(3);
    expect(puedeEvaluar(fin, aura, p)).toBe(true);
    expect(msg(ponerNotas(fin, elna, p.id, { [ind]: 4 }))).toMatch(/responsables/);
    const s3 = est(ponerNotas(fin, aura, p.id, { [ind]: 4 }));
    expect(s3.participaciones.find(x => x.id === p.id)).toMatchObject({ autorId: 'd-t4a', sustituyeA: null });
  });
  it('tutoría: elecciones, abséncia, ajustes e informes pasan al sustituto', () => {
    const s = { ...conBaja(), turnos: conBaja().turnos.map(t => ({ ...t, abierto: true })) };
    expect(puedeAsignar(s, aura, 'c-4a')).toBe(false);
    expect(puedeAsignar(s, elna, 'c-4a')).toBe(true);
    const t = s.turnos.find(x => x.trimestreId === 't3')!;
    const a = s.alumnos.find(x => x.claseId === 'c-4a' && !s.elecciones.some(e => e.alumnoId === x.id && e.trimestreId === 't3' && e.turno === t.numero))!;
    const esc = s.escenarios.find(e => !s.elecciones.some(x => x.alumnoId === a.id && x.escenarioId === e.id) && !s.historico.some(h => h.alumnoId === a.id && h.escenarioId === e.id)
      && e.activo && e.responsables['Cicle superior'])!;
    const pet = { alumnoId: a.id, escenarioId: esc.id, trimestreId: 't3', turno: t.numero };
    expect(msg(registrarEleccion(s, pet, aura, T))).toMatch(/tutor/);
    const r = est(registrarEleccion(s, pet, elna, T));
    expect(r.elecciones.find(e => e.alumnoId === a.id && e.trimestreId === 't3')).toMatchObject({ autorId: 'd-m2', sustituyeA: 'd-t4a' });
    const otra = s.participaciones.find(p => s.alumnos.find(x => x.id === p.alumnoId)?.claseId === 'c-4a' && abierta(p) && !p.responsables.includes('d-t4a'))!;
    expect(alternarAbsencia(s, elna, otra.id, T).ok).toBe(true);
    expect(msg(alternarAbsencia(s, aura, otra.id, T))).toMatch(/tutor/);
    const alumno4a = s.alumnos.find(x => x.claseId === 'c-4a')!;
    expect(msg(ajustar(s, aura, alumno4a.id, 't1', 'area:x', 3, 'motiu', T))).toMatch(/tutor/);
    expect(puedeVerAlumno(s, elna, alumno4a.id)).toBe(true);
    expect(avisosDe(s0, aura).length).toBeGreaterThan(0);
    expect(avisosDe(s, aura)).toEqual([]);
  });
  it('texto del 2.º trimestre: la versión del sustituto queda firmada', () => {
    const s = conBaja();
    const p = s.participaciones.find(x => x.trimestreId === 't2' && x.responsables.includes('d-t4a') && abierta(x))!;
    const d = s.documentos.find(x => x.alumnoId === p.alumnoId && x.trimestreId === 't2');
    expect(guardarTexto(s, aura, p.id, 'Tèxte de pròva.', d?.revision ?? 0, T).ok).toBe(false);
    const r = guardarTexto(s, elna, p.id, `${d?.texto ?? ''} Tèxte de pròva.`, d?.revision ?? 0, T);
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.estado.versiones.at(-1)).toMatchObject({ autorId: 'd-m2', sustituyeA: 'd-t4a' });
  });
  it('«Ara»: el sustituto ve el trabajo como suyo; la titular de baja, nada que hacer', () => {
    const s = conBaja();
    const m = momentoDocente(s, elna);
    expect(m.tipo).not.toBe('aldia');
    const mAura = momentoDocente(s, aura);
    if (mAura.tipo === 'avaluar' || mAura.tipo === 'texto') throw new Error('la titular de baja no evalúa');
  });
});
