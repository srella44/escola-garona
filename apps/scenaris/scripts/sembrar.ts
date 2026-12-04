import { normalizarUsuarioEscolar } from '@garona/acceso';
import { ETAPAS, type EstadoEscenaris } from '@garona/reglas-escenarios';
import { estadoInicial, PIN_DEMO, USUARIOS_DOCENTES } from '@garona/reglas-escenarios/semilla';
import { derivar, ITERACIONES, salNueva } from '../functions/_lib/cripto';

/*
 * Semilla FICTICIA de la base «escola» (desarrollo local y pruebas; nunca producción): la misma que la
 * demo (@garona/reglas-escenarios/semilla) en sentencias SQL, más un curso anterior archivado con el
 * histórico («JA REALIZAT»). Todas las cuentas del profesorado con el PIN de demostración, derivado con
 * el PIN_PEBRE que se pase (el de .dev.vars en local).
 */

const q = (v: unknown): string => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const ins = (tabla: string, fila: Record<string, unknown>) => `INSERT INTO ${tabla} (${Object.keys(fila).join(', ')}) VALUES (${Object.values(fila).map(q).join(', ')});`;
const PLAZA = { normal: 'normal', cuarta: 'quarta', administracion: 'direccio' } as const;

export async function sqlSemilla(pebre: string, s: EstadoEscenaris = estadoInicial()): Promise<string[]> {
  const out: string[] = [];
  const curso = s.curso.id;
  out.push(ins('cursos', { id: curso, nom: s.curso.nombre, estat: 'Actiu' }));
  out.push(ins('cursos', { id: 'curs-2025', nom: '2025–2026', estat: 'Archivat' }));
  for (const t of s.trimestres) out.push(ins('trimestres', { id: t.id, curs_id: curso, numero: t.numero, nom: t.nombre, mode: t.modo }));
  out.push(ins('trimestres', { id: 'h25-t1', curs_id: 'curs-2025', numero: 1, nom: '1èr trimèstre', mode: 'rubrica' }));
  for (const d of s.docentes) out.push(ins('docents', { id: d.id, nom: d.nombre, usuari: USUARIOS_DOCENTES[d.id], rol: d.rol }));
  for (const c of s.clases) out.push(ins('classes', { id: c.id, curs_id: curso, nivell: c.nivel, grup: c.grupo, nom: c.nombre, tutor_id: c.tutorId }));
  s.alumnos.forEach((a, i) => {
    out.push(ins('alumnes', { id: a.id, nom: a.nombre, usuari: a.usuario ? normalizarUsuarioEscolar(a.usuario) : null }));
    out.push(ins('matricules', { alumne_id: a.id, curs_id: curso, classe_id: a.claseId, ordre: i }));
  });
  for (const e of s.escenarios) {
    out.push(ins('escenaris', { id: e.id, nom: e.nombre, color: e.color, icona: e.icono, emoji: e.emoji, descripcio: e.descripcion, espai: e.espacio, actiu: e.activo ? 1 : 0 }));
    for (const et of ETAPAS) if (e.responsables[et]) out.push(ins('escenaris_etapa', { escenari_id: e.id, etapa: et, responsables: JSON.stringify(e.responsables[et]) }));
  }
  for (const r of s.rubricas) {
    out.push(ins('rubriques', { id: r.id, etapa: r.etapa, versio: r.version, nom: r.nombre, activa: r.activa ? 1 : 0 }));
    r.indicadores.forEach((i, n) => out.push(ins('indicadors', {
      id: i.id, rubrica_id: r.id, ordre: n + 1, codi: i.codigo, texte: i.texto, bloc: i.bloque, bloc_titol: i.bloqueTitulo, area: i.area, area_titol: i.areaTitulo, descriptors: i.descriptores ? JSON.stringify(i.descriptores) : null,
    })));
  }
  for (const t of s.turnos) {
    out.push(ins('torns', { id: t.id, trimestre_id: t.trimestreId, numero: t.numero, nom: t.nombre, obert_alumnat: t.abierto ? 1 : 0, estat: t.abierto ? 'Dubèrt' : t.estado === 'Acabat' ? 'Acabat' : 'Pròxim', nivells: JSON.stringify(t.niveles), escenaris: JSON.stringify(t.escenarios) }));
  }
  // Curso anterior: una clase por clase actual y cada escenario del histórico en su propio turno (cupo).
  const viejas = new Map<string, string>();
  for (const c of s.clases.filter(c => s.alumnos.some(a => a.claseId === c.id))) {
    const id = `h25-${c.id}`;
    viejas.set(c.id, id);
    const nivel = c.nivel === '4au' ? '3au' : c.nivel === '5au' ? '4au' : '5au';
    out.push(ins('classes', { id, curs_id: 'curs-2025', nivell: nivel, grup: c.grupo, nom: `${nivel} ${c.grupo}` }));
  }
  const turnoHist = new Map<string, number>();
  for (const h of s.historico) {
    const claseVieja = viejas.get(s.alumnos.find(a => a.id === h.alumnoId)!.claseId)!;
    const n = (turnoHist.get(claseVieja) ?? 0) + 1;
    turnoHist.set(claseVieja, n);
    out.push(ins('eleccions', {
      id: `h-${h.alumnoId}-${h.escenarioId}`, alumne_id: h.alumnoId, classe_id: claseVieja, trimestre_id: 'h25-t1', torn: n, escenari_id: h.escenarioId,
      origen: 'Mèstre', estat: 'Enlaçada', placa: 'normal', creat: '2025-10-01T08:00:00.000Z', modificat: '2025-10-01T08:00:00.000Z',
    }));
  }
  out.push(`UPDATE trimestres SET estat = 'Barrat' WHERE id = 'h25-t1';`);
  for (const e of s.elecciones) {
    out.push(ins('eleccions', {
      id: e.id, alumne_id: e.alumnoId, classe_id: e.claseId, trimestre_id: e.trimestreId, torn: e.turno, escenari_id: e.escenarioId, origen: e.origen,
      estat: e.estado, placa: PLAZA[e.plaza], motiu: e.motivo ?? null, autor_id: e.autorId ?? null, creat: e.at ?? '2026-10-05T08:30:00.000Z', modificat: e.at ?? '2026-10-05T08:30:00.000Z',
    }));
  }
  for (const p of s.participaciones) {
    out.push(ins('participacions', {
      id: p.id, eleccio_id: p.eleccionId, alumne_id: p.alumnoId, trimestre_id: p.trimestreId, torn: p.turno, escenari_id: p.escenarioId,
      rubrica_id: p.rubricaId, responsables: JSON.stringify(p.responsables), estat: 'Pendent',
    }));
    for (const [ind, v] of Object.entries(p.notas)) out.push(ins('notes', { participacio_id: p.id, indicador_id: ind, valor: v === 'NO' ? 0 : v }));
    if (p.estado !== 'Pendent') out.push(`UPDATE participacions SET estat = ${q(p.estado)} WHERE id = ${q(p.id)};`);
  }
  for (const v of s.versiones) {
    out.push(ins('versions_text', { id: v.id, alumne_id: v.alumnoId, trimestre_id: v.trimestreId, torn: v.turno, autor_id: v.autorId, texte: v.texto, revisio: v.revision, at: v.at }));
  }
  for (const d of s.documentos) {
    out.push(ins('informes', { alumne_id: d.alumnoId, trimestre_id: d.trimestreId, texte: d.texto, revisio: d.revision, estat: d.estado, texte_families: d.textoFamilias, validat_per: d.validadoPor ?? null }));
  }
  for (const r of [...s.registro].reverse()) out.push(ins('registre', { at: r.at, actor_nom: r.quien, accio: r.accion, detall: r.detalle }));
  for (const d of s.docentes) {
    const sal = salNueva();
    out.push(ins('credencials', { docent_id: d.id, pin_hash: await derivar(PIN_DEMO, sal, pebre), pin_salt: sal, pin_iteracions: ITERACIONES }));
  }
  return out;
}
