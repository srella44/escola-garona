import { describe, expect, it } from 'vitest';
import {
  aplicarIntento, caducidadCodigo, codigoVigente, estadoBloqueo, ipBloqueada, MENSAJE_BLOQUEO, MENSAJE_PAUSA, minutosBloqueo, normalizarUsuario,
  normalizarUsuarioEscolar, pinDebil, POLITICA_ACCESO, POLITICA_ACCESO_ALUMNAT, POLITICA_ACCESO_PRODUCCION, sumarMinutos, tablaBloqueos, validarPinNuevo,
  type ContadoresAcceso,
} from '../src';

const T = '2027-02-15T09:00:00.000Z';
const cero: ContadoresAcceso = { intentos: 0, bloqueado: false, bloqueadoHasta: null };

describe('acceso compartido (copia de las reglas de la AEE)', () => {
  it('demo: bloqueo temporal de 1 h al 5.º fallo; el acierto pone a cero', () => {
    let c = cero;
    for (let i = 1; i <= 4; i++) c = aplicarIntento(c, false, T);
    expect(c).toEqual({ intentos: 4, bloqueado: false, bloqueadoHasta: null });
    expect(aplicarIntento(c, true, T)).toEqual(cero);
    const b = aplicarIntento(c, false, T);
    expect(b.bloqueadoHasta).toBe(sumarMinutos(T, 60));
    expect(estadoBloqueo(b, sumarMinutos(T, 1))).toMatchObject({ bloqueado: true, mensaje: MENSAJE_BLOQUEO });
    expect(estadoBloqueo(b, sumarMinutos(T, 59))).toMatchObject({ bloqueado: true, mensaje: MENSAJE_PAUSA });
    expect(estadoBloqueo(b, sumarMinutos(T, 60)).bloqueado).toBe(false);
  });
  it('producción: 1, 5, 15, 60 min y el doble hasta 24 h; nunca permanente', () => {
    expect(tablaBloqueos(POLITICA_ACCESO_PRODUCCION)).toEqual([
      { fallos: 3, minutos: 1 }, { fallos: 6, minutos: 5 }, { fallos: 8, minutos: 15 }, { fallos: 10, minutos: 60 },
      { fallos: 11, minutos: 120 }, { fallos: 12, minutos: 240 }, { fallos: 13, minutos: 480 }, { fallos: 14, minutos: 960 }, { fallos: 15, minutos: 1440 },
    ]);
    expect(minutosBloqueo(2, POLITICA_ACCESO_PRODUCCION)).toBeNull();
    expect(minutosBloqueo(4, POLITICA_ACCESO_PRODUCCION)).toBeNull();
    expect(minutosBloqueo(99, POLITICA_ACCESO_PRODUCCION)).toBe(1440);
    let c = cero;
    for (let i = 0; i < 40; i++) c = aplicarIntento(c, false, T, POLITICA_ACCESO_PRODUCCION);
    expect(c.bloqueado).toBe(false);
    expect(estadoBloqueo(c, sumarMinutos(T, 24 * 60)).bloqueado).toBe(false);
  });
  it('pausa corta vs bloqueo largo en el mensaje', () => {
    const c = aplicarIntento({ ...cero, intentos: 2 }, false, T, POLITICA_ACCESO_PRODUCCION);
    expect(estadoBloqueo(c, T)).toMatchObject({ bloqueado: true, mensaje: MENSAJE_PAUSA });
  });
  it('alumnado: 5 min al 5.º fallo', () => {
    expect(minutosBloqueo(5, POLITICA_ACCESO_ALUMNAT)).toBe(5);
    expect(minutosBloqueo(6, POLITICA_ACCESO_ALUMNAT)).toBe(10);
    expect(minutosBloqueo(4, POLITICA_ACCESO_ALUMNAT)).toBeNull();
  });
  it('PIN: 4 cifras, sin triviales, repetido igual', () => {
    expect(pinDebil('12a4')).not.toBeNull();
    expect(pinDebil('1111')).not.toBeNull();
    expect(pinDebil('1234')).not.toBeNull();
    expect(pinDebil('2580')).toBeNull();
    expect(validarPinNuevo('2580', '2581')).not.toBeNull();
    expect(validarPinNuevo('2580', '2580')).toBeNull();
  });
  it('código de activación: vigente hasta su caducidad', () => {
    const caduca = caducidadCodigo(T);
    expect(caduca).toBe(sumarMinutos(T, 72 * 60));
    expect(codigoVigente({ codigoActivacion: 'x', codigoCaduca: caduca }, T)).toBe(true);
    expect(codigoVigente({ codigoActivacion: 'x', codigoCaduca: caduca }, caduca)).toBe(false);
    expect(codigoVigente({ codigoActivacion: null, codigoCaduca: null }, T)).toBe(false);
  });
  it('IP: 20 fallos en 15 minutos', () => {
    const fallos = Array.from({ length: 20 }, (_, i) => sumarMinutos(T, -i / 2));
    expect(ipBloqueada(fallos, T, POLITICA_ACCESO)).toBe(true);
    expect(ipBloqueada(fallos.slice(1), T, POLITICA_ACCESO)).toBe(false);
    expect(ipBloqueada(fallos, sumarMinutos(T, 16), POLITICA_ACCESO)).toBe(false);
  });
  it('usuarios normalizados', () => {
    expect(normalizarUsuario('  Aura.Demo ')).toBe('aura.demo');
    expect(normalizarUsuarioEscolar(' N.Sèrra2016@escola.example ')).toBe('n.serra2016');
  });
});
