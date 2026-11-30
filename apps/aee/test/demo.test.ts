import { describe, expect, it } from 'vitest';
import { ERROR_ACCESO, MENSAJE_BLOQUEO } from '@garona/reglas-aee';
import { CODIGO_DEMO, PIN_DEMO } from '@garona/reglas-aee/semilla';
import { crearFuenteDemo } from '../src/fuente/demo';
import { ErrorFuente } from '../src/fuente/tipos';

/*
 * La fuente «demo» (datos ficticios en memoria) cumple el mismo contrato que la API: acceso,
 * lecturas por pantalla y acciones que pasan por las reglas (rechazo → ErrorFuente 422).
 * Las reglas y la semilla se prueban en packages/reglas-aee/test.
 */
const falla = async (p: Promise<unknown>) => {
  try { await p; } catch (e) { return e as ErrorFuente; }
  throw new Error('no ha fallado');
};

describe('fuente demo', () => {
  it('entrar, leer y actuar con el perfil de quien entra; el registro llega sellado', async () => {
    const f = crearFuenteDemo();
    expect(await f.jo()).toBeNull();
    const yo = await f.entrar(' Admin.Demo ', PIN_DEMO);
    expect(yo).toMatchObject({ admin: true });
    const d = f.leerYa!({ p: 'inici' });
    expect(d.estado.registro.every(r => /^\d{4}-\d{2}-\d{2}T/.test(r.at))).toBe(true);
    const pendientes = d.estado.sesiones.filter(x => x.validacion === 'Pendenta').map(x => x.id);
    expect(pendientes.length).toBeGreaterThan(0);
    await f.hacer({ t: 'validar', ids: pendientes });
    const s = f.leerYa!({ p: 'inici' }).estado;
    expect(s.sesiones.filter(x => pendientes.includes(x.id)).every(x => x.validacion === 'Validada')).toBe(true);
    expect(s.registro[0].quien).toBe(yo.nombre);
  });

  it('una regla que rechaza → ErrorFuente 422 con el mensaje de la regla; sin sesión → 401', async () => {
    const f = crearFuenteDemo();
    expect((await falla(f.hacer({ t: 'validar', ids: ['x'] }))).estado).toBe(401);
    await f.entrar('pau.arjo', PIN_DEMO);
    const e = await falla(f.hacer({ t: 'eliminarAjuste', id: 'no-existeix' }));
    expect(e).toBeInstanceOf(ErrorFuente);
    expect(e.estado).toBe(422);
  });

  it('cobrar con la misma petición dos veces: un solo pago', async () => {
    const f = crearFuenteDemo();
    await f.entrar('admin.demo', PIN_DEMO);
    const s = f.leerYa!({ p: 'familhes' }).estado;
    const k = s.conceptos.find(c => !c.anulado && !c.exento && !c.saldat)!;
    const a = { t: 'crubar' as const, conceptos: [k.id], fecha: '2026-11-26', metodo: 'Efectiu' as const, peticio: 'peticio-demo-1' };
    const r1 = await f.hacer(a);
    const r2 = await f.hacer(a);
    expect(r2.datos.cobraments).toEqual(r1.datos.cobraments);
    expect(f.leerYa!({ p: 'familhes' }).estado.cobros.filter(c => c.clave.includes('peticio-demo-1'))).toHaveLength(1);
  });

  it('cambiar el PIN propio y activar con código', async () => {
    const f = crearFuenteDemo();
    await f.entrar('marta.sola', PIN_DEMO);
    expect((await falla(f.cambiarPin('0000', '3691', '3691'))).estado).toBe(422);
    await f.cambiarPin(PIN_DEMO, '3691', '3691');
    await f.sortir();
    expect((await falla(f.entrar('marta.sola', PIN_DEMO))).message).toBe(ERROR_ACCESO);
    expect(await f.entrar('marta.sola', '3691')).toMatchObject({ usuario: 'marta.sola' });
    await f.sortir();
    expect(await f.activar('quim.rius', CODIGO_DEMO, '3691', '3691')).toMatchObject({ usuario: 'quim.rius' });
  });

  it('usuario inexistente: mismos mensajes que uno real hasta el bloqueo', async () => {
    const f = crearFuenteDemo();
    const msgs: string[] = [];
    for (let i = 0; i < 6; i++) msgs.push((await falla(f.entrar('ningun.usuari', '1357'))).message);
    expect(msgs.slice(0, 5)).toEqual(Array(5).fill(ERROR_ACCESO));
    expect(msgs[5]).toBe(MENSAJE_BLOQUEO);
  });

  it('calendari escolar: el fichero solo en memoria, uno actual; días no lectivos en bloque con previsión', async () => {
    const f = crearFuenteDemo();
    await f.entrar('admin.demo', PIN_DEMO);
    expect(f.leerYa!({ p: 'inici' }).extra.calendariPendent).toBe(true);
    const pdf = new File([new TextEncoder().encode('%PDF-1.4\n08/12/26 Hesta (ficticia)\n')], 'calendari.pdf', { type: 'application/pdf' });
    const d1 = await f.subirCalendario('t-2627', pdf);
    const d2 = await f.subirCalendario('t-2627', pdf);
    const c = f.leerYa!({ p: 'calendari' }).extra;
    expect((c.documento as { id: string }).id).toBe(d2.id);
    expect((c.anteriores as { id: string }[]).map(x => x.id)).toEqual([d1.id]);
    expect(new TextDecoder().decode(await f.bytesDocumento(d2.id))).toContain('%PDF');
    expect(f.leerYa!({ p: 'inici' }).extra.calendariPendent).toBe(false);
    const html = new File(['<html>'], 'x.html', { type: 'text/html' });
    expect((await falla(f.subirCalendario('t-2627', html))).estado).toBe(422);
    const cambios = [{ fecha: '2026-11-05', motivo: 'Vaga (proves)' }];
    expect(await f.preverNoLectivos(cambios)).toMatchObject({ anadits: 1, anullades: 3, senseTocar: 1 });
    await f.hacer({ t: 'noLectivos', cambios });
    expect((f.leerYa!({ p: 'calendari' }).extra.noLectivosSel as { fecha: string }[]).map(n => n.fecha)).toContain('2026-11-05');
    await f.hacer({ t: 'quitarNoLectivo', fecha: '2026-11-05' });
    expect(f.leerYa!({ p: 'calendari' }).estado.sesiones.filter(x => x.fecha === '2026-11-05').every(x => x.tipo !== 'Cancelada')).toBe(true);
  });

  it('calendari escolar: un monitor no puede subir ni prever', async () => {
    const f = crearFuenteDemo();
    await f.entrar('aina.portet', PIN_DEMO);
    const pdf = new File(['%PDF-1.4'], 'c.pdf', { type: 'application/pdf' });
    expect((await falla(f.subirCalendario('t-2627', pdf))).estado).toBe(403);
    expect((await falla(f.preverNoLectivos([{ fecha: '2026-11-05', motivo: 'x' }]))).estado).toBe(403);
  });

  it('funciones nuevas en la demo: ficha, IBAN, importación y «Nau cors» (calendario de la nueva y activar)', async () => {
    const f = crearFuenteDemo();
    await f.entrar('admin.demo', PIN_DEMO);
    await f.hacer({ t: 'editarAlumno', id: 'al-01', datos: { nombre: 'Arnau Exemple', clase: '1èr C', nivel: '1èr', estado: 'Actiu' } });
    expect(f.leerYa!({ p: 'familha', id: 'al-01' }).estado.alumnos.find(a => a.id === 'al-01')!.clase).toBe('1èr C');
    await f.ibanCopiado('m-aina');
    const ibanes = await f.ibanesMes('2026-10');
    expect(ibanes['m-aina']).toBe('ES0000000000000000000001');
    const prev = await f.preverImportacion([{ nombre: 'Nina Provatèra', clase: '3au B', nivel: '3au', actividad: '' }], null);
    expect(prev[0].estado).toBe('crear');
    await f.hacer({ t: 'importar', filas: [{ nombre: 'Nina Provatèra', clase: '3au B', nivel: '3au', actividad: '' }], inscribirDesde: null, peticio: 'demo-imp-1' });
    const reg = f.leerYa!({ p: 'inici' }).estado.registro.map(r => r.accion);
    expect(reg).toEqual(expect.arrayContaining(['Fiche d’alumne modificada', 'IBAN copiat', 'IBAN consultat (resum de transferéncies)', 'Importacion d’alumnes']));
    // «Nau cors»
    await f.hacer({ t: 'nauCorsCrear', datos: { nombre: 'Curs 2027/28', inicio: '2027-09-13', fin: '2028-06-20' } });
    const p = f.leerYa!({ p: 'nauCors' }).extra.preparada as { temporada: { id: string }; error: string | null };
    expect(p.error).toBeNull();
    const cal = f.leerYa!({ p: 'calendari', temporadaId: p.temporada.id }).extra;
    expect((cal.temporadaSel as { id: string }).id).toBe(p.temporada.id);
    await f.hacer({ t: 'noLectivos', cambios: [{ fecha: '2027-10-12', motivo: 'Hèsta (demo)' }] });
    await f.hacer({ t: 'nauCorsActivar', id: p.temporada.id });
    const s = f.leerYa!({ p: 'inici' }).estado;
    expect(s.temporada.nombre).toBe('Curs 2027/28');
    expect(s.inscripciones).toEqual([]);
    expect(f.leerYa!({ p: 'nauCors' }).extra.preparada).toBeNull();
  });
});
