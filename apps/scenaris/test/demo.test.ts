import { describe, expect, it } from 'vitest';
import { CUPO } from '@garona/reglas-escenarios';
import { ALUMNOS, DOCENTES, estadoInicial, HISTORICO, INDICADORES, type EstadoDemo } from '../src/demo/datos';
import {
  alternarAbsencia, atribuirAutoria, barrarTorn, cerrarParticipacion, diffPalabras, documentoDe,
  edicionSimulada, guardarTexto, guardarTextoFamilias, informe, plazasCurso, reabrirInforme, reabrirTorn,
  registrarEleccion, suprimirEleccion, versionesDe,
} from '../src/demo/logica';

const yo = (id: string) => DOCENTES.find(d => d.id === id)!;
const admin = yo('d-admin');

describe('datos de la demo respetan las reglas', () => {
  const s = estadoInicial();
  it('usuarios ficticios únicos con el formato inicial.apellidoAño', () => {
    expect(new Set(ALUMNOS.map(a => a.usuario)).size).toBe(ALUMNOS.length);
    for (const a of ALUMNOS) expect(a.usuario).toMatch(/^\p{Ll}\.\p{Ll}+20\d\d$/u);
  });
  it('ningún turno abierto al alumnado por defecto', () => {
    expect(s.turnos.some(t => t.abierto)).toBe(false);
  });
  it('nadie repite escenario', () => {
    const vistos = new Map<string, string>();
    for (const h of HISTORICO) vistos.set(`${h.alumnoId}|${h.escenarioId}`, 'historico');
    for (const e of s.elecciones.filter(e => e.escenarioId)) {
      const k = `${e.alumnoId}|${e.escenarioId}`;
      expect(vistos.get(k), k).toBeUndefined();
      vistos.set(k, e.id);
    }
  });
  it('máximo 3 por clase, escenario y turno salvo la 4.ª marcada', () => {
    const cuenta = new Map<string, Set<string>>();
    for (const p of plazasCurso(s)) {
      const k = `${p.claseId}|${p.escenarioId}|${p.trimestreId}|${p.turno}`;
      cuenta.set(k, (cuenta.get(k) ?? new Set()).add(p.alumnoId));
    }
    const excesos = [...cuenta].filter(([, v]) => v.size > CUPO).map(([k, v]) => `${k}:${v.size}`);
    expect(excesos).toEqual(['c-4b|e-radio|t1|3:4']);
  });
  it('2.º trimestre sembrado: elecciones, evaluaciones y textos coherentes', () => {
    expect(s.elecciones.filter(e => e.trimestreId === 't2').length).toBeGreaterThan(40);
    for (const v of s.versiones) {
      const p = s.participaciones.find(p => p.alumnoId === v.alumnoId && p.trimestreId === v.trimestreId && p.turno === v.turno)!;
      expect(p.responsables).toContain(v.autorId);
    }
    for (const d of s.documentos) expect(d.texto).toBe(versionesDe(s, d.alumnoId, d.trimestreId).at(-1)!.texto);
    expect(s.documentos.filter(d => d.estado === 'Entà revisar')).toHaveLength(3);
  });
});

describe('flujo', () => {
  it('el alumno no puede repetir ni pasar del cupo', () => {
    const s = estadoInicial();
    const a = 'a-c-4a-1';
    const repetido = s.elecciones.find(e => e.alumnoId === a && e.turno === 1)!.escenarioId!;
    const r = registrarEleccion(s, { rol: 'alumno', actor: 'x', alumnoId: a, escenarioId: repetido, trimestreId: 't1', turno: 3 }, false);
    expect(r.ok).toBe(false);
  });
  it('cerrar rúbrica marca Non avalorat y el informe solo cuenta acabadas', () => {
    let s = estadoInicial();
    const p = s.participaciones.find(x => x.estado === 'En cors' && x.trimestreId === 't1' && Object.keys(x.notas).length)!;
    const r = cerrarParticipacion(s, p.id);
    expect(r.ok).toBe(true);
    if (r.ok) s = r.estado;
    const cerrada = s.participaciones.find(x => x.id === p.id)!;
    expect(Object.keys(cerrada.notas)).toHaveLength(INDICADORES.length);
    const inf = informe(s, p.alumnoId, 't1', 'medias');
    expect(inf.partes.length).toBeGreaterThan(0);
  });
  it('suprimir: evaluación con datos protegida; sin datos libera la plaza', () => {
    const s = estadoInicial();
    expect(suprimirEleccion(s, 'x', 'a-c-4a-1', 't1', 1).ok).toBe(false);
    const r = suprimirEleccion(s, 'x', 'a-c-4a-3', 't1', 3);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.estado.elecciones.some(e => e.alumnoId === 'a-c-4a-3' && e.trimestreId === 't1' && e.turno === 3)).toBe(false);
  });
  it('abséncia: solo responsable/tutor/admin y se puede deshacer', () => {
    const s = estadoInicial();
    const p = s.participaciones.find(x => x.trimestreId === 't1' && !x.responsables.includes('d-m2'))!;
    expect(alternarAbsencia(s, yo('d-m2'), p.id).ok).toBe(false);
    const r1 = alternarAbsencia(s, admin, p.id);
    if (!r1.ok) throw new Error(r1.mensaje);
    expect(r1.estado.participaciones.find(x => x.id === p.id)!.estado).toBe('ABSENT');
    const r2 = alternarAbsencia(r1.estado, admin, p.id);
    if (!r2.ok) throw new Error(r2.mensaje);
    expect(r2.estado.participaciones.find(x => x.id === p.id)!.estado).toBe(p.estado);
  });
});

describe('diff por palabras', () => {
  it('detecta palabras nuevas, borradas e iguales', () => {
    const ops = diffPalabras('era mainada ei contenta', 'era mainada ei fòrça contenta');
    expect(ops.filter(o => o.tipo === 'nuevo').map(o => o.token.trim()).filter(Boolean)).toEqual(['fòrça']);
    expect(ops.filter(o => o.tipo === 'borrado')).toHaveLength(0);
    const b = diffPalabras('un dus tres', 'un tres');
    expect(b.filter(o => o.tipo === 'borrado').map(o => o.token.trim()).filter(Boolean)).toEqual(['dus']);
  });
  it('textos vacíos', () => {
    expect(diffPalabras('', '')).toEqual([]);
    expect(diffPalabras('', 'òla').map(o => o.tipo)).toEqual(['nuevo']);
  });
  it('atribuye cada parte al turno que la escribió', () => {
    const tramos = atribuirAutoria([
      { texto: 'Arnau observe ben.', turno: 1 },
      { texto: 'Arnau, en Òrt, observe ben.\n\nTanben coopère.', turno: 2 },
    ]);
    expect(tramos.map(t => t.texto).join('')).toBe('Arnau, en Òrt, observe ben.\n\nTanben coopère.');
    expect(tramos.filter(t => t.turno === 2).map(t => t.texto).join('')).toContain('Tanben coopère.');
    expect(tramos.filter(t => t.turno === 1).map(t => t.texto).join('')).toContain('observe ben.');
    expect(tramos[0]).toEqual({ texto: 'Arnau, en Òrt, ', turno: 2 });
    // Lo que se borra desaparece y no deja autoría.
    expect(atribuirAutoria([{ texto: 'a b c', turno: 1 }, { texto: 'a c', turno: 2 }]).map(t => t.texto).join('')).toBe('a c');
  });
});

describe('texto compartido del 2.º trimestre', () => {
  /** Participación del 2.º trimestre sin texto, con un responsable que no es admin. */
  const libre = (s: EstadoDemo) => s.participaciones.find(p => p.trimestreId === 't2' && p.estado === 'Pendent' &&
    documentoDe(s, p.alumnoId, 't2').revision === 0)!;

  it('solo los responsables escriben', () => {
    const s = estadoInicial();
    const p = libre(s);
    const otro = DOCENTES.find(d => d.rol !== 'admin' && !p.responsables.includes(d.id))!;
    expect(guardarTexto(s, otro, p.id, 'Hola', 0).ok).toBe(false);
    expect(guardarTexto(s, yo(p.responsables[0]), p.id, 'Escriu ben.', 0).ok).toBe(true);
  });

  it('cada guardado crea una versión y el turno pasa a «En cors»', () => {
    let s = estadoInicial();
    const p = libre(s);
    const r = guardarTexto(s, yo(p.responsables[0]), p.id, 'Prumèr tèxte.', 0);
    if (!r.ok) throw new Error(r.mensaje);
    s = r.estado;
    const r2 = guardarTexto(s, yo(p.responsables[0]), p.id, 'Prumèr tèxte, corregit.', 1);
    if (!r2.ok) throw new Error(r2.mensaje);
    s = r2.estado;
    expect(versionesDe(s, p.alumnoId, 't2')).toHaveLength(2);
    expect(documentoDe(s, p.alumnoId, 't2')).toMatchObject({ revision: 2, estado: 'En cors' });
    expect(s.participaciones.find(x => x.id === p.id)!.estado).toBe('En cors');
  });

  it('concurrencia optimista: no pisa un documento cambiado', () => {
    const s0 = estadoInicial();
    const p = libre(s0);
    const s1 = edicionSimulada(s0, p.id); // otro docente guarda: revisión 1
    const r = guardarTexto(s1, yo(p.responsables[0]), p.id, 'Eth mèn tèxte', 0);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.conflicto?.revision).toBe(1);
    expect(r.conflicto?.texto).toBe(documentoDe(s1, p.alumnoId, 't2').texto);
    expect(documentoDe(s1, p.alumnoId, 't2').texto).not.toContain('Eth mèn tèxte');
  });

  it('cerrar mi turno exige que el documento sea mi última revisión', () => {
    let s = estadoInicial();
    const p = libre(s);
    const autor = yo(p.responsables[0]);
    expect(barrarTorn(s, autor, p.id).ok).toBe(false); // sin escribir
    const r = guardarTexto(s, autor, p.id, 'Tèxte deth torn.', 0);
    if (!r.ok) throw new Error(r.mensaje);
    s = edicionSimulada(r.estado, p.id); // otro escribe después (otra autoría)
    s = { ...s, versiones: s.versiones.map(v => v.revision === 2 && v.alumnoId === p.alumnoId ? { ...v, turno: 99 } : v) };
    expect(barrarTorn(s, autor, p.id).ok).toBe(false);
    const r2 = guardarTexto(s, autor, p.id, documentoDe(s, p.alumnoId, 't2').texto + ' Revisat.', 2);
    if (!r2.ok) throw new Error(r2.mensaje);
    expect(barrarTorn(r2.estado, autor, p.id).ok).toBe(true);
  });

  it('todos los turnos acabados o ABSENT → «Entà revisar»; el tutor valida; solo admin reabre', () => {
    let s = estadoInicial();
    // 2.º alumno de 4au A: torn 1 cerrado, torn 2 pendiente.
    const a = 'a-c-4a-2';
    const t2 = s.participaciones.find(p => p.alumnoId === a && p.trimestreId === 't2' && p.turno === 2)!;
    expect(documentoDe(s, a, 't2').estado).toBe('En cors');
    const doc = documentoDe(s, a, 't2');
    const r = guardarTexto(s, yo(t2.responsables[0]), t2.id, `${doc.texto}\n\nAfegit deth torn 2.`, doc.revision);
    if (!r.ok) throw new Error(r.mensaje);
    const b = barrarTorn(r.estado, yo(t2.responsables[0]), t2.id);
    if (!b.ok) throw new Error(b.mensaje);
    s = b.estado;
    expect(documentoDe(s, a, 't2').estado).toBe('Entà revisar');

    const tutor = yo('d-t4a');
    expect(guardarTextoFamilias(s, yo('d-m2'), a, 't2', 'x', true).ok).toBe(false);
    const v = guardarTextoFamilias(s, tutor, a, 't2', 'Tèxte unificat entàs families.', true);
    if (!v.ok) throw new Error(v.mensaje);
    s = v.estado;
    expect(documentoDe(s, a, 't2')).toMatchObject({ estado: 'Validat', textoFamilias: 'Tèxte unificat entàs families.' });
    expect(reabrirTorn(s, yo(t2.responsables[0]), t2.id).ok).toBe(false);
    expect(reabrirInforme(s, tutor, a, 't2').ok).toBe(false);
    const ra = reabrirInforme(s, admin, a, 't2');
    expect(ra.ok && documentoDe(ra.estado, a, 't2').estado).toBe('Entà revisar');
  });

  it('un turno ABSENT cuenta como hecho para «Entà revisar»', () => {
    const s = estadoInicial();
    const a = 'a-c-4a-2';
    const t2 = s.participaciones.find(p => p.alumnoId === a && p.trimestreId === 't2' && p.turno === 2)!;
    const r = alternarAbsencia(s, admin, t2.id);
    if (!r.ok) throw new Error(r.mensaje);
    expect(documentoDe(r.estado, a, 't2').estado).toBe('Entà revisar');
  });

  it('la rúbrica no se cierra en el trimestre de texto', () => {
    const s = estadoInicial();
    expect(cerrarParticipacion(s, libre(s).id).ok).toBe(false);
  });
});
