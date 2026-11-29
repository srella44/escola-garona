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
});
