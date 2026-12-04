import { describe, expect, it } from 'vitest';
import {
  aplicarNuevoPrecio, ajustarConcepto, baixaInscripcion, cambiarSocio, guardarConfigTemporada, guardarTarifa, inscribir, objetivosTemporada, PACK_ID,
  preverNuevoPrecio, registrarCobro, saldarConcepto, type EstadoAee, type ObjetivoPrecio, type Resultado,
} from '../src/index';
import { ADMIN, estadoVacio } from '../src/semilla';

const ok = (r: Resultado): EstadoAee => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
const ESCACS_CORS: ObjetivoPrecio = { tipo: 'tarifa', actividadId: 'a-escacs', frecuencia: 'Annau' };
const ESCACS_MES: ObjetivoPrecio = { tipo: 'tarifa', actividadId: 'a-escacs', frecuencia: 'Mensuau' };

/** Inscripciones de escacs «per cors» (100 €) en todos los casos: normal, pagos, adaptada, exenta, saldada, de baja. */
function escenario() {
  let s = estadoVacio();
  const ins = (alumnoId: string, op: { importe?: number; exento?: boolean; motivo?: string; frecuencia?: 'Annau' | 'Mensuau'; actividadId?: string } = {}) => {
    s = ok(inscribir(s, { alumnoId, actividadId: op.actividadId ?? 'a-escacs', frecuencia: op.frecuencia ?? (op.actividadId === PACK_ID ? 'Pack' : 'Annau'), inicio: '2026-10-01', importe: op.importe, exento: !!op.exento, motivo: op.motivo ?? '' }, ADMIN));
    return s.inscripciones.at(-1)!;
  };
  const cargo = (inscripcionId: string) => s.conceptos.find(c => c.inscripcionId === inscripcionId && !c.anulado)!;
  const pagar = (conceptoId: string, importe: number, n: string) => { s = ok(registrarCobro(s, { requestId: n, conceptoId, importe, fecha: '2026-10-06', metodo: 'Efectiu' }, ADMIN)); };
  const normal = ins('al-01');
  const parcial = ins('al-02'); pagar(cargo(parcial.id).id, 5000, 'p1');
  const pagada = ins('al-03'); pagar(cargo(pagada.id).id, 10000, 'p2');
  const adaptada = ins('al-04', { importe: 8000, motivo: 'Germans (demo)' });
  const exenta = ins('al-05', { exento: true, motivo: 'Ajuda (demo)' });
  const saldada = ins('al-06'); s = ok(saldarConcepto(s, cargo(saldada.id).id, true, 'Acòrd damb era familha (demo)', ADMIN));
  const ajustada = ins('al-09'); s = ok(ajustarConcepto(s, cargo(ajustada.id).id, { importe: 9000, exento: false }, 'Ajust (demo)', ADMIN));
  const deBaixa = ins('al-08'); s = ok(baixaInscripcion(s, deBaixa.id, '2026-11-15', 'Cambi (demo)', ADMIN));
  const mensual = ins('al-07', { frecuencia: 'Mensuau' });
  const pack = ins('al-10', { actividadId: PACK_ID });
  s = ok(cambiarSocio(s, 'al-11', true, {}, ADMIN));
  s = ok(cambiarSocio(s, 'al-12', true, {}, ADMIN));
  pagar(s.conceptos.find(c => c.clave.endsWith('|al-12|member'))!.id, 3000, 'p3');
  s = { ...s, registro: [] };
  return { s, normal, parcial, pagada, adaptada, exenta, saldada, ajustada, deBaixa, mensual, pack, cargo: (st: EstadoAee, id: string) => st.conceptos.find(c => c.inscripcionId === id && !c.anulado)! };
}

describe('«Aplicar eth prètz nau as inscripcions existentes»', () => {
  it('previsión: solo cambian los cargos al precio estándar sin pagos; los demás, excluidos con su motivo', () => {
    const e = escenario();
    const s = ok(guardarTarifa(e.s, 'a-escacs', 'Annau', 15000, ADMIN));
    const r = preverNuevoPrecio(s, [ESCACS_CORS]);
    if (!r.ok) throw new Error(r.mensaje);
    const [p] = r.planes;
    expect(p).toMatchObject({ nombre: 'Escacs · per cors', precio: 15000, inscripciones: 1, diferencia: 5000, alDia: 0 });
    expect(p.cargos.map(c => [c.conceptoId, c.antes, c.despues])).toEqual([[e.cargo(s, e.normal.id).id, 10000, 15000]]);
    const motivos = Object.fromEntries(p.excluidos.map(x => [x.alumnoId, x.motivo]));
    expect(motivos).toEqual({ 'al-02': 'parciau', 'al-03': 'pagat', 'al-04': 'adaptat', 'al-05': 'exempt', 'al-06': 'saldat', 'al-09': 'adaptat' });
    // La inscripción de baja (y su cargo) no entra en ningún lado.
    expect([...p.cargos, ...p.excluidos].some(x => x.alumnoId === 'al-08')).toBe(false);
    expect(p.excluidos.find(x => x.alumnoId === 'al-02')).toMatchObject({ importe: 10000, pagado: 5000 });
  });

  it('aplicar: cargo e inscripción como si se crearan con el precio nuevo; una entrada de registro; idempotente', () => {
    const e = escenario();
    const s = ok(guardarTarifa(e.s, 'a-escacs', 'Annau', 15000, ADMIN));
    const r = aplicarNuevoPrecio(s, [ESCACS_CORS], ADMIN);
    const s1 = ok(r);
    expect(r.ok && r.aviso).toBe('Prètz nau aplicat a 1 crubament(s). 6 exclús(i): revisa-les un per un.');
    expect(e.cargo(s1, e.normal.id)).toMatchObject({ original: 15000, importe: 15000, exento: false, saldat: false });
    expect(s1.inscripciones.find(i => i.id === e.normal.id)!.importe).toBe(15000);
    // Excluidos intactos (cargo e inscripción).
    for (const x of [e.parcial, e.pagada, e.adaptada, e.exenta, e.saldada, e.ajustada]) {
      expect(e.cargo(s1, x.id)).toEqual(e.cargo(s, x.id));
      expect(s1.inscripciones.find(i => i.id === x.id)).toEqual(s.inscripciones.find(i => i.id === x.id));
    }
    expect(s1.cobros).toBe(s.cobros);
    expect(s1.registro).toHaveLength(s.registro.length + 1);
    expect(s1.registro[0]).toMatchObject({ accion: 'Prètz nau aplicat', detalle: 'Escacs · per cors · 150,00 € · 1 inscripcion(s), 1 crubament(s) · diferéncia +50,00 € · 6 exclús(i)' });
    // Otra vez: nada que hacer, mismo estado (no escribe nada).
    const r2 = aplicarNuevoPrecio(s1, [ESCACS_CORS], ADMIN);
    expect(r2.ok && r2.estado).toBe(s1);
    expect(r2.ok && r2.aviso).toMatch(/Sense cambis/);
    const p2 = preverNuevoPrecio(s1, [ESCACS_CORS]);
    expect(p2.ok && p2.planes[0]).toMatchObject({ cargos: [], alDia: 1 });
  });

  it('bajar el precio también; sigue valiendo tras un segundo cambio (compara con el precio nuevo, no con el anterior)', () => {
    const e = escenario();
    let s = ok(guardarTarifa(e.s, 'a-escacs', 'Annau', 12000, ADMIN));
    s = ok(aplicarNuevoPrecio(s, [ESCACS_CORS], ADMIN));
    s = ok(guardarTarifa(s, 'a-escacs', 'Annau', 9000, ADMIN));
    const p = preverNuevoPrecio(s, [ESCACS_CORS]);
    expect(p.ok && p.planes[0]).toMatchObject({ diferencia: -3000, inscripciones: 1 });
    // El cargo ajustado a 90 € ya tiene el precio nuevo: cuenta como al día.
    expect(p.ok && p.planes[0].alDia).toBe(1);
    s = ok(aplicarNuevoPrecio(s, [ESCACS_CORS], ADMIN));
    expect(e.cargo(s, e.normal.id)).toMatchObject({ original: 9000, importe: 9000 });
    expect(s.inscripciones.find(i => i.id === e.normal.id)!.importe).toBe(9000);
  });

  it('mensual: cada mes sin pagar toma el precio nuevo (también los pasados); los meses pagados, excluidos', () => {
    const e = escenario();
    let s = e.s;
    const oct = s.conceptos.find(c => c.inscripcionId === e.mensual.id && c.periodo === '2026-10')!;
    s = ok(registrarCobro(s, { requestId: 'm1', conceptoId: oct.id, importe: 1250, fecha: '2026-10-06', metodo: 'Efectiu' }, ADMIN));
    s = ok(guardarTarifa(s, 'a-escacs', 'Mensuau', 1400, ADMIN));
    const meses = s.conceptos.filter(c => c.inscripcionId === e.mensual.id && !c.anulado);
    const p = preverNuevoPrecio(s, [ESCACS_MES]);
    if (!p.ok) throw new Error(p.mensaje);
    expect(p.planes[0]).toMatchObject({ inscripciones: 1, diferencia: 150 * (meses.length - 1) });
    expect(p.planes[0].cargos).toHaveLength(meses.length - 1);
    expect(p.planes[0].excluidos.map(x => [x.conceptoId, x.motivo])).toEqual([[oct.id, 'pagat']]);
    const s1 = ok(aplicarNuevoPrecio(s, [ESCACS_MES], ADMIN));
    expect(s1.conceptos.filter(c => c.inscripcionId === e.mensual.id && c.id !== oct.id).every(c => c.importe === 1400 && c.original === 1400)).toBe(true);
    expect(s1.conceptos.find(c => c.id === oct.id)).toMatchObject({ importe: 1250, original: 1250 });
    expect(s1.inscripciones.find(i => i.id === e.mensual.id)!.importe).toBe(1400);
    // La tarifa «per cors» no se ha tocado.
    expect(e.cargo(s1, e.normal.id).importe).toBe(10000);
  });

  it('pack y cuota de socio: el mismo patrón con el precio de la configuración', () => {
    const e = escenario();
    const s = ok(guardarConfigTemporada(e.s, { ...e.s.temporada.config, precioPack: 20000, cuotaSocio: 3500 }, ADMIN));
    const p = preverNuevoPrecio(s, [{ tipo: 'pack' }, { tipo: 'quota' }]);
    if (!p.ok) throw new Error(p.mensaje);
    expect(p.planes[0]).toMatchObject({ precio: 20000, inscripciones: 1, diferencia: 2000 });
    expect(p.planes[1]).toMatchObject({ nombre: 'Quòta de sòci', precio: 3500, inscripciones: 1, diferencia: 500 });
    expect(p.planes[1].excluidos.map(x => [x.alumnoId, x.motivo])).toEqual([['al-12', 'pagat']]);
    const s1 = ok(aplicarNuevoPrecio(s, [{ tipo: 'pack' }, { tipo: 'quota' }], ADMIN));
    expect(e.cargo(s1, e.pack.id)).toMatchObject({ original: 20000, importe: 20000 });
    expect(s1.inscripciones.find(i => i.id === e.pack.id)!.importe).toBe(20000);
    expect(s1.conceptos.find(c => c.clave.endsWith('|al-11|member'))).toMatchObject({ original: 3500, importe: 3500 });
    expect(s1.socios.find(x => x.alumnoId === 'al-11')!.importe).toBe(3500);
    expect(s1.socios.find(x => x.alumnoId === 'al-12')!.importe).toBe(3000);
    expect(s1.registro.slice(0, 3).map(r => r.accion)).toEqual(['Prètz nau aplicat', 'Prètz nau aplicat', 'Configuracion dera temporada']);
  });

  it('validación: solo administración, objetivos existentes y sin repetir', () => {
    const e = escenario();
    expect(aplicarNuevoPrecio(e.s, [ESCACS_CORS], { id: 'm-aina', nombre: 'Aina Portet', admin: false })).toMatchObject({ ok: false });
    expect(preverNuevoPrecio(e.s, [])).toMatchObject({ ok: false });
    expect(preverNuevoPrecio(e.s, [ESCACS_CORS, ESCACS_CORS])).toMatchObject({ ok: false, mensaje: 'Prètz repetit.' });
    expect(preverNuevoPrecio(e.s, [{ tipo: 'tarifa', actividadId: 'no-hi-es', frecuencia: 'Annau' }])).toMatchObject({ ok: false });
    expect(preverNuevoPrecio(e.s, [{ tipo: 'tarifa', actividadId: 'a-robotica', frecuencia: 'Annau' }])).toMatchObject({ ok: false, mensaje: expect.stringMatching(/tarifa non configurada/) });
    // Todos los de la temporada: cada tarifa + pack + cuota.
    expect(objetivosTemporada(e.s)).toHaveLength(e.s.tarifas.length + 2);
  });
});
