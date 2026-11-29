import { describe, expect, it } from 'vitest';
import { ADMIN as ADMIN_SEMILLA } from '@garona/reglas-aee/semilla';
import { ADMIN, estadoInicial, fijarAdministrador } from '../src/demo/semilla';

/*
 * Solo lo propio de la demo. Las reglas y la semilla se prueban en
 * packages/reglas-aee/test.
 */
describe('demo', () => {
  it('la consola actúa en nombre de quien entra sin tocar el actor de la semilla', () => {
    const antes = { ...ADMIN };
    fijarAdministrador('m-pau', 'Pau Arjò');
    expect(ADMIN).toMatchObject({ id: 'm-pau', nombre: 'Pau Arjò', admin: true });
    expect(ADMIN_SEMILLA.id).toBe('m-admin');
    fijarAdministrador(antes.id, antes.nombre);
  });
  it('el registro de la semilla llega sellado (la vista de registro nunca muestra instantes vacíos)', () => {
    const s = estadoInicial();
    expect(s.registro.length).toBeGreaterThan(0);
    expect(s.registro.every(r => /^\d{4}-\d{2}-\d{2}T/.test(r.at))).toBe(true);
  });
});
