import { describe, expect, it } from 'vitest';
import {
  anadirNoLectivo, aplicarNoLectivos, detectarFechas, generarSesiones, laborablesEntre, MAX_DOCUMENTO, preverNoLectivos, quitarNoLectivo,
  tipoPorContenido, validarDocumento, type EstadoAee, type Resultado,
} from '../src/index';
import { ADMIN, AHORA_DEMO, estadoInicial } from '../src/semilla';

const ok = (r: Resultado): EstadoAee => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
const del = (s: EstadoAee, f: string) => s.sesiones.filter(x => x.fecha === f && x.automatica);

describe('días no lectivos en bloque', () => {
  const s = estadoInicial();

  it('previsión: anula las automáticas intactas de meses abiertos; no toca meses cerrados ni sesiones a mano', () => {
    const p = preverNoLectivos(s, [{ fecha: '2026-11-05', motivo: 'Vaga (proves)' }, { fecha: '2026-10-15', motivo: 'Vaga (proves)' }]);
    if (!p.ok) throw new Error(p.mensaje);
    // 11-05: 4 automáticas, una tocada a mano; 10-15: 4 en el mes cerrado de octubre.
    expect(p.efecto).toMatchObject({ anadidos: ['2026-11-05', '2026-10-15'], anuladas: 3, sinTocar: 5, restauradas: 0 });
  });

  it('aplicar: mismo resultado que la previsión, una entrada de registro, e idempotente', () => {
    const cambios = [{ fecha: '2026-11-05', motivo: 'Vaga (proves)' }, { fecha: '2026-10-15', motivo: 'Vaga (proves)' }];
    const r = aplicarNoLectivos(s, cambios, ADMIN);
    const s2 = ok(r);
    expect(del(s2, '2026-11-05').filter(x => x.tipo === 'Cancelada')).toHaveLength(3);
    expect(del(s2, '2026-11-05').find(x => x.manual)!.tipo).not.toBe('Cancelada');
    expect(del(s2, '2026-10-15')).toEqual(del(s, '2026-10-15'));
    expect(s2.registro.filter(e => !e.at)).toHaveLength(1);
    expect(s2.registro[0]).toMatchObject({ accion: 'Dies non lectius' });
    // Repetir lo mismo: nada cambia, sin registro nuevo.
    const r2 = aplicarNoLectivos(s2, cambios, ADMIN);
    expect(ok(r2)).toBe(s2);
    expect(r2.ok && r2.aviso).toBe('Sense cambis.');
    // El generador no resucita lo anulado.
    expect(generarSesiones(s2, AHORA_DEMO)).toBe(s2);
  });

  it('cambia el motivo si el día ya era no lectivo; el resultado coincide con anadirNoLectivo uno a uno', () => {
    const a = ok(aplicarNoLectivos(s, [{ fecha: '2026-11-12', motivo: 'Hèsta (proves)' }], ADMIN));
    const b = ok(anadirNoLectivo(s, '2026-11-12', 'Hèsta (proves)', ADMIN));
    expect(a.sesiones).toEqual(b.sesiones);
    expect(a.noLectivos).toEqual(b.noLectivos);
    const r = aplicarNoLectivos(a, [{ fecha: '2026-11-12', motivo: 'Auta causa' }], ADMIN);
    expect(r.ok && r.efecto).toMatchObject({ renombrados: ['2026-11-12'], anuladas: 0 });
  });

  it('quitar: las sesiones anuladas por el día vuelven tal cual estaban', () => {
    const con = ok(aplicarNoLectivos(s, [{ fecha: '2026-11-05', motivo: 'Vaga (proves)' }], ADMIN));
    const p = preverNoLectivos(con, [{ fecha: '2026-11-05', motivo: null }]);
    expect(p.ok && p.efecto).toMatchObject({ quitados: ['2026-11-05'], restauradas: 3 });
    const sin = ok(quitarNoLectivo(con, '2026-11-05', ADMIN));
    expect(del(sin, '2026-11-05')).toEqual(del(s, '2026-11-05'));
    expect(sin.noLectivos.some(n => n.fecha === '2026-11-05')).toBe(false);
    expect(sin.registro[0].accion).toBe('Dia non lectiu tirat');
    expect(quitarNoLectivo(sin, '2026-11-05', ADMIN).ok).toBe(false);
  });

  it('quitar un día no lectivo de la semilla deja que el generador cree sus sesiones', () => {
    const sin = ok(quitarNoLectivo(s, '2026-11-20', ADMIN));
    expect(del(sin, '2026-11-20')).toHaveLength(0);
    expect(del(generarSesiones(sin, AHORA_DEMO), '2026-11-20').length).toBeGreaterThan(0);
  });

  it('rechaza fines de semana, fechas repetidas o inválidas, demasiados cambios y a quien no es de la administración', () => {
    expect(aplicarNoLectivos(s, [{ fecha: '2026-11-07', motivo: 'x' }], ADMIN).ok).toBe(false);
    expect(aplicarNoLectivos(s, [{ fecha: '2026-11-09', motivo: 'x' }, { fecha: '2026-11-09', motivo: null }], ADMIN).ok).toBe(false);
    expect(aplicarNoLectivos(s, [{ fecha: '2026-02-30', motivo: 'x' }], ADMIN).ok).toBe(false);
    expect(aplicarNoLectivos(s, [], ADMIN).ok).toBe(false);
    expect(aplicarNoLectivos(s, [...laborablesEntre('2026-01-01', '2027-12-31'), '2028-01-03'].map(fecha => ({ fecha, motivo: 'x' })), ADMIN).ok).toBe(false);
    expect(aplicarNoLectivos(s, [{ fecha: '2026-11-09', motivo: 'x' }], { id: 'm-aina', nombre: 'Aina', admin: false }).ok).toBe(false);
    // Quitar un sábado o un día que no lo era: sin error y sin cambios.
    expect(ok(aplicarNoLectivos(s, [{ fecha: '2026-11-07', motivo: null }], ADMIN))).toBe(s);
  });

  it('laborablesEntre: de lunes a viernes, en cualquier orden', () => {
    expect(laborablesEntre('2026-12-25', '2026-12-21')).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']);
    expect(laborablesEntre('2026-12-26', '2026-12-27')).toEqual([]);
  });
});

const bytes = (t: string) => Uint8Array.from(t, c => c.charCodeAt(0));

describe('documento del calendario', () => {
  const pdf = bytes('%PDF-1.4\n%ficticiu\n');
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  it('acepta PDF e imágenes según su contenido real', () => {
    expect(tipoPorContenido(pdf)).toBe('application/pdf');
    expect(tipoPorContenido(png)).toBe('image/png');
    expect(tipoPorContenido(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(tipoPorContenido(bytes('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(validarDocumento({ nombre: 'calendari.pdf', mime: 'application/pdf', bytes: pdf })).toBeNull();
  });
  it('rechaza tipos no permitidos, contenido que no coincide, vacío y más de 1,9 MB', () => {
    expect(validarDocumento({ nombre: 'a.html', mime: 'text/html', bytes: bytes('<html>') })).toMatch(/PDF o imatge/);
    expect(validarDocumento({ nombre: 'a.pdf', mime: 'application/pdf', bytes: png })).toMatch(/non correspon/);
    expect(validarDocumento({ nombre: 'a.pdf', mime: 'application/pdf', bytes: new Uint8Array() })).toMatch(/vuet/);
    const gran = new Uint8Array(MAX_DOCUMENTO + 1);
    gran.set(pdf);
    expect(validarDocumento({ nombre: 'a.pdf', mime: 'application/pdf', bytes: gran })).toMatch(/massa gran/);
    expect(validarDocumento({ nombre: 'a.pdf', mime: 'application/pdf', bytes: gran.subarray(0, MAX_DOCUMENTO) })).toBeNull();
  });
});

describe('sugerencias de fechas', () => {
  const texto = [
    'Calendari escolar ficticiu 2026-27',
    'Inici de curs 14/09/26',
    '07/12/26 Pont (ficticiu)',
    'Hèsta: 08.12.2026',
    'Vacances de Nadal: del 21/12/26 al 07/01/27',
    'Setmana Santa 22/03 - 02/04/27',
    '31/02/27 data impossibla',
    'Hèsta fòra dera temporada 01/08/27',
  ].join('\n');
  const r = detectarFechas(texto, { desde: '2026-09-14', hasta: '2027-06-22' });
  it('detecta fechas sueltas e intervalos con su etiqueta', () => {
    expect(r.map(x => [x.desde, x.hasta, x.etiqueta])).toEqual([
      ['2026-09-14', '2026-09-14', 'Inici de curs'],
      ['2026-12-07', '2026-12-07', 'Pont (ficticiu)'],
      ['2026-12-08', '2026-12-08', 'Hèsta'],
      ['2026-12-21', '2027-01-07', 'Vacances de Nadal'],
      ['2027-03-22', '2027-04-02', 'Setmana Santa'],
    ]);
  });
  it('solo días laborables dentro de la temporada', () => {
    const nadal = r.find(x => x.etiqueta === 'Vacances de Nadal')!;
    expect(nadal.dias).toHaveLength(14);
    expect(nadal.dias.every(f => ![6, 0].includes(new Date(`${f}T00:00:00Z`).getUTCDay()))).toBe(true);
  });
  it('sin fechas no sugiere nada', () => {
    expect(detectarFechas('Calendari sense dates')).toEqual([]);
  });
});
