import { describe, expect, it } from 'vitest';
import {
  candidatosUsuarioDocente, entradasDocentesConMapeo, etapaDeTexto, importarDocentes, mapeoDocentesSinCabecera, pareceCabeceraDocentes, parsearCsv,
  previaImportacionDocentes, resumenPreviaDocentes, responsabilidadesDeTexto, rolDeTexto, sugerirMapeoDocentes, usuarioDocenteDe,
  type EntradaDocente,
} from '../src';
import { INSTANTE_DEMO, estadoInicial } from '../src/semilla';

const T = INSTANTE_DEMO;
const s0 = estadoInicial();
const yo = (id: string) => s0.docentes.find(d => d.id === id)!;
const admin = yo('d-admin');
const e = (x: Partial<EntradaDocente>): EntradaDocente => ({ nombre: '', apellidos: '', usuario: '', rol: '', tutoria: '', escenarios: '', ...x });

describe('importación del profesorado · columnas', () => {
  it('reconoce cabeceras en aranés, catalán, castellano e inglés', () => {
    expect(sugerirMapeoDocentes(['Nòm', 'Cognòms', 'Usatgèr', 'Ròtle', 'Tutoria', 'Scenaris'])).toEqual({ nombre: 0, apellidos: 1, usuario: 2, rol: 3, tutoria: 4, escenarios: 5 });
    expect(sugerirMapeoDocentes(['Nom', 'Primer cognom', 'Segon cognom', 'Nom d’usuari', 'Càrrec', 'Tutor/a de', 'Responsable de'])).toEqual({
      nombre: 0, apellidos: 1, apellidos2: 2, usuario: 3, rol: 4, tutoria: 5, escenarios: 6,
    });
    expect(sugerirMapeoDocentes(['Nombre', 'Apellidos', 'Correo electrónico', 'Rol', 'Clase', 'Escenarios'])).toEqual({ nombre: 0, apellidos: 1, usuario: 2, rol: 3, tutoria: 4, escenarios: 5 });
    expect(sugerirMapeoDocentes(['First name', 'Last name', 'Username', 'Role', 'Class', 'Scenarios'])).toEqual({ nombre: 0, apellidos: 1, usuario: 2, rol: 3, tutoria: 4, escenarios: 5 });
    expect(sugerirMapeoDocentes(['Docent', 'Email'])).toEqual({ nombre: 0, usuario: 1 });
    expect(pareceCabeceraDocentes(['Aura', 'Sèrra', '4au A'])).toBe(false);
    expect(mapeoDocentesSinCabecera(3)).toEqual({ nombre: 0, apellidos: 1, usuario: 2 });
    const filas = parsearCsv('Nom;Cognom 1;Cognom 2;Usuari\nAura;Sèrra;Pont;AURA.SERRA@escola.cat\n');
    expect(entradasDocentesConMapeo(filas.slice(1), sugerirMapeoDocentes(filas[0]))).toEqual([e({ nombre: 'Aura', apellidos: 'Sèrra Pont', usuario: 'AURA.SERRA@escola.cat' })]);
  });

  it('rol, etapa y escenarios escritos a mano', () => {
    expect(['', 'Mestra', 'maestro', 'Profesora', 'docent'].map(rolDeTexto)).toEqual(['mestre', 'mestre', 'mestre', 'mestre', 'mestre']);
    expect(['Direcció', 'dirección', 'Director', 'Cap d’estudis', 'Jefa de estudios'].map(rolDeTexto)).toEqual(Array(5).fill('direccio'));
    expect(['Administrador', 'administració', 'ADMIN'].map(rolDeTexto)).toEqual(['admin', 'admin', 'admin']);
    expect(rolDeTexto('conserge')).toBeNull();
    expect(['Cicle superior', 'CS', '4au–6au', '4t-6è', '5au', 'Ciclo superior'].map(etapaDeTexto)).toEqual(Array(6).fill('Cicle superior'));
    expect(['Infantil', 'Infantila', 'I3-I5', 'P4'].map(etapaDeTexto)).toEqual(Array(4).fill('Infantila'));
    expect(['Cicle iniciau', 'cicle inicial', 'CI', '1r-3r'].map(etapaDeTexto)).toEqual(Array(4).fill('Cicle iniciau'));
    expect(etapaDeTexto('secundària')).toBeUndefined();
    expect(responsabilidadesDeTexto(s0, 'Codina (Cicle superior); teatre · infantila')).toEqual({
      ok: true, lista: [{ escenarioId: 'e-cuina', escenario: 'Codina', etapa: 'Cicle superior' }, { escenarioId: 'e-teatre', escenario: 'Teatre', etapa: 'Infantila' }],
    });
    // En la semilla todo está disponible en todas las etapas: sin etapa, hay que escribirla.
    expect(responsabilidadesDeTexto(s0, 'Codina')).toMatchObject({ ok: false, mensaje: expect.stringMatching(/cau indicar era etapa/) });
    expect(responsabilidadesDeTexto(s0, 'Piscina (CS)')).toMatchObject({ ok: false, mensaje: 'Scenari «Piscina (CS)» desconeishut.' });
    const soloCs = { ...s0, escenarios: s0.escenarios.map(x => (x.id === 'e-cuina' ? { ...x, responsables: { 'Cicle superior': ['d-m2'] } } : x)) };
    expect(responsabilidadesDeTexto(soloCs, 'Codina')).toMatchObject({ ok: true, lista: [{ etapa: 'Cicle superior' }] });
  });

  it('usuario propuesto como «Nau docent», con alternativas', () => {
    expect(usuarioDocenteDe('Mèstra Aura Sèrra')).toBe('aura.serra');
    expect(candidatosUsuarioDocente('Aura Sèrra Pont').slice(0, 3)).toEqual(['aura.serra', 'aura.serrapont', 'aura.serra2']);
    expect(candidatosUsuarioDocente('')).toEqual([]);
  });
});

describe('importación del profesorado · vista previa e importación', () => {
  const entradas = [
    e({ nombre: 'Nora', apellidos: 'Pradèr', tutoria: '6au A', escenarios: 'Codina (CS)' }),
    e({ nombre: 'Pau', apellidos: 'Tuca', rol: 'conserge' }),
    e({ nombre: 'Ona', apellidos: 'Sèrra', usuario: 'Ona.Serra@escola.cat', rol: 'Direcció', tutoria: '4au A', escenarios: 'Robòtica (CS)' }),
    e({ nombre: 'Gina', apellidos: 'Fontan', usuario: 'aura.demo' }),
    e({ nombre: 'Nora', apellidos: 'Pradèr' }),
    e({ nombre: 'Iu', apellidos: 'Vidal', tutoria: '6au A', escenarios: 'Codina (CS)' }),
    e({ nombre: 'Mèstra Aura' }),
    e({ nombre: 'Rita', apellidos: 'Pont', tutoria: '9au Z' }),
    e({ nombre: '', apellidos: '' }),
  ];
  const ocupados = new Set(['aura.demo', 'nora.prader']);
  const previa = previaImportacionDocentes(s0, entradas, { ocupado: u => ocupados.has(u) });

  it('estados, usuarios propuestos y avisos', () => {
    expect(previa.map(f => f.estado)).toEqual(['crear', 'error', 'crear', 'existent', 'repetit', 'crear', 'existent', 'error', 'error']);
    expect(resumenPreviaDocentes(previa)).toEqual({ crear: 3, existent: 2, repetit: 1, error: 3 });
    // «nora.prader» ya está en la base (solo lo sabe el servidor): se propone otro.
    expect(previa[0]).toMatchObject({ nombre: 'Nora Pradèr', usuario: 'nora.prader2', usuarioSugerido: true, rol: 'mestre', tutorias: [{ claseId: 'c-6au-a', clase: '6au A' }] });
    expect(previa[0].responsabilidades).toEqual([{ escenarioId: 'e-cuina', escenario: 'Codina', etapa: 'Cicle superior' }]);
    expect(previa[1].mensaje).toMatch(/Ròtle «conserge» desconeishut/);
    // Usuario del correo; rol de dirección; clase con tutor y escenario con dos responsables → avisos, no error.
    expect(previa[2]).toMatchObject({ usuario: 'ona.serra', usuarioSugerido: false, rol: 'direccio', tutorias: [], responsabilidades: [] });
    expect(previa[2].avisos).toEqual(['4au A ja a tutor (Mèstra Aura): non se cambie.', 'Robòtica (Cicle superior) ja a dus responsables: non s’i ajuste.']);
    expect(previa[3].mensaje).toMatch(/«aura.demo» ja existís/);
    expect(previa[4].mensaje).toBe('Madeish docent qu’ena fila 1.');
    // La tutoría ya pedida en la fila 1; Codina CS: 1 en la base + fila 1 = 2 → no cabe.
    expect(previa[5].avisos).toEqual(['6au A: ja ei tutoria dera fila 1; non se l’assigne.', 'Codina (Cicle superior) ja a dus responsables: non s’i ajuste.']);
    expect(previa[6].mensaje).toMatch(/Ja i a un docent damb aguest nòm/);
    expect(previa[7].mensaje).toBe('Classa «9au Z» desconeishuda.');
    expect(previa[8].mensaje).toBe('Manque eth nòm.');
    // Usuario no válido escrito en el fichero.
    expect(previaImportacionDocentes(s0, [e({ nombre: 'X Y', usuario: 'x y' })])[0]).toMatchObject({ estado: 'error', mensaje: expect.stringMatching(/Usatgèr non valid/) });
    // Un usuario del fichero no se propone a otra fila, aunque venga después.
    const p2 = previaImportacionDocentes(s0, [e({ nombre: 'Lia Bosc' }), e({ nombre: 'Altra', usuario: 'lia.bosc' })]);
    expect(p2.map(f => f.usuario)).toEqual(['lia.bosc2', 'lia.bosc']);
  });

  it('importa solo las filas buenas, con tutoría, responsable y registro; solo la administración', () => {
    let n = 0;
    expect(importarDocentes(s0, { ...admin, rol: 'direccio' }, previa, () => `d-imp-${++n}`, T)).toMatchObject({ ok: false, mensaje: expect.stringMatching(/administracion/) });
    const r = importarDocentes(s0, admin, previa, () => `d-imp-${++n}`, T);
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.creados.map(d => [d.nombre, d.usuario, d.rol])).toEqual([['Nora Pradèr', 'nora.prader2', 'mestre'], ['Ona Sèrra', 'ona.serra', 'direccio'], ['Iu Vidal', 'iu.vidal', 'mestre']]);
    const nora = r.creados[0].id;
    expect(r.estado.docentes).toHaveLength(s0.docentes.length + 3);
    expect(r.estado.clases.find(c => c.id === 'c-6au-a')!.tutorId).toBe(nora);
    expect(r.estado.clases.find(c => c.id === 'c-4a')!.tutorId).toBe('d-t4a');
    expect(r.estado.escenarios.find(x => x.id === 'e-cuina')!.responsables['Cicle superior']).toEqual(['d-m2', nora]);
    expect([r.tutorias, r.responsabilidades]).toEqual([1, 1]);
    const nuevas = r.estado.registro.slice(0, r.estado.registro.length - s0.registro.length).map(x => x.accion);
    expect(nuevas).toEqual(['Professorat importat', 'Responsables de scenari', 'Tutor assignat', 'Docent creat', 'Docent creat', 'Docent creat']);
    expect(r.estado.registro[0].detalle).toBe('3 docents naui · 1 tutories · 1 responsabilitats · 6 files sautades');
    expect(importarDocentes(s0, admin, previa.filter(f => f.estado !== 'crear'), () => 'x', T)).toMatchObject({ ok: false, mensaje: 'Non i a cap de fila entà importar.' });
  });
});
