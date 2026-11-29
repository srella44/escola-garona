import { describe, expect, it } from 'vitest';
import {
  activarCuenta, aplicarIntento, cambiarPin, ERROR_ACCESO, ERROR_PIN_ACTUAL, MENSAJE_BLOQUEO, claveAlumno, codigoVigente, estadoBloqueo, generarCodigoActivacion, iniciarSesion, inicioVentanaIp, ipBloqueada,
  MENSAJE_PAUSA, POLITICA_ACCESO, POLITICA_ACCESO_PRODUCCION, revelarIban, sellarRegistro, sumarMinutos, validarPinNuevo,
  type ContadoresAcceso, type EstadoAee, type Resultado,
} from '../src/index';
import { ADMIN, INSTANTE_DEMO, PIN_DEMO, estadoInicial } from '../src/semilla';

const ok = (r: Resultado): EstadoAee => {
  if (!r.ok) throw new Error(r.mensaje);
  return r.estado;
};
const cero: ContadoresAcceso = { intentos: 0, bloqueado: false, bloqueadoHasta: null };

describe('decisiones de acceso (sin hash ni reloj)', () => {
  it('cada fallo suma; el acierto pone los contadores a cero; bloqueo al 5.º', () => {
    let c = cero;
    for (let i = 1; i <= 4; i++) {
      c = aplicarIntento(c, false, INSTANTE_DEMO);
      expect(c).toMatchObject({ intentos: i, bloqueado: false, bloqueadoHasta: null });
    }
    expect(aplicarIntento(c, true, INSTANTE_DEMO)).toEqual(cero);
    expect(aplicarIntento(c, false, INSTANTE_DEMO).bloqueado).toBe(true);
  });
  it('producción: pausa de un minuto cada 3 fallos y bloqueo al 10.º (ADR 0005)', () => {
    let c = cero;
    for (let i = 0; i < 3; i++) c = aplicarIntento(c, false, INSTANTE_DEMO, POLITICA_ACCESO_PRODUCCION);
    expect(c.bloqueadoHasta).toBe(sumarMinutos(INSTANTE_DEMO, 1));
    const b = estadoBloqueo({ bloqueado: false, bloqueadoHasta: c.bloqueadoHasta }, sumarMinutos(INSTANTE_DEMO, 0.5));
    expect(b).toMatchObject({ bloqueado: true, mensaje: MENSAJE_PAUSA });
    expect(estadoBloqueo({ bloqueado: false, bloqueadoHasta: c.bloqueadoHasta }, sumarMinutos(INSTANTE_DEMO, 1)).bloqueado).toBe(false);
    for (let i = 4; i <= 9; i++) {
      c = aplicarIntento(c, false, sumarMinutos(INSTANTE_DEMO, i), POLITICA_ACCESO_PRODUCCION);
      expect(c.bloqueado).toBe(false);
      if (i % 3 === 0) expect(c.bloqueadoHasta).toBe(sumarMinutos(INSTANTE_DEMO, i + 1));
    }
    c = aplicarIntento(c, false, INSTANTE_DEMO, POLITICA_ACCESO_PRODUCCION);
    expect(c.intentos).toBe(10);
    expect(c.bloqueado).toBe(true);
    expect(estadoBloqueo(c, '2030-01-01T00:00:00.000Z').bloqueado).toBe(true);
  });
  it('durante la pausa ni el PIN correcto entra, y no cuenta como fallo', () => {
    let s = estadoInicial();
    for (let i = 0; i < 3; i++) s = iniciarSesion(s, 'pau.arjo', '1111', INSTANTE_DEMO, POLITICA_ACCESO_PRODUCCION).estado;
    const r = iniciarSesion(s, 'pau.arjo', PIN_DEMO, sumarMinutos(INSTANTE_DEMO, 0.5), POLITICA_ACCESO_PRODUCCION);
    expect(r.ok).toBe(false);
    expect(r.estado).toBe(s);
    expect(iniciarSesion(s, 'pau.arjo', PIN_DEMO, sumarMinutos(INSTANTE_DEMO, 2), POLITICA_ACCESO_PRODUCCION).ok).toBe(true);
  });
  it('PIN nuevo: 4 cifras, no trivial y repetido igual', () => {
    expect(validarPinNuevo('2468', '2468')).toBeNull();
    expect(validarPinNuevo('246', '246')).not.toBeNull();
    expect(validarPinNuevo('7777', '7777')).not.toBeNull();
    expect(validarPinNuevo('9876', '9876')).not.toBeNull();
    expect(validarPinNuevo('2468', '2486')).not.toBeNull();
  });
  it('límite por IP dentro de la ventana', () => {
    const fallos = Array.from({ length: POLITICA_ACCESO.ip.maxFallos }, (_, i) => sumarMinutos(INSTANTE_DEMO, -i * 0.5));
    expect(ipBloqueada(fallos, INSTANTE_DEMO)).toBe(true);
    expect(ipBloqueada(fallos.slice(1), INSTANTE_DEMO)).toBe(false);
    expect(ipBloqueada(fallos, sumarMinutos(INSTANTE_DEMO, POLITICA_ACCESO.ip.ventanaMin + 1))).toBe(false);
    expect(inicioVentanaIp(INSTANTE_DEMO)).toBe(sumarMinutos(INSTANTE_DEMO, -15));
  });
});

describe('código de activación con caducidad', () => {
  it('el código generado caduca según la política y no sirve después', () => {
    const s = ok(generarCodigoActivacion(estadoInicial(), 'm-marta', '135790', ADMIN, INSTANTE_DEMO));
    const c = s.credenciales.find(x => x.monitorId === 'm-marta')!;
    expect(c.codigoCaduca).toBe(sumarMinutos(INSTANTE_DEMO, 72 * 60));
    expect(codigoVigente(c, sumarMinutos(INSTANTE_DEMO, 60))).toBe(true);
    expect(codigoVigente(c, c.codigoCaduca!)).toBe(false);
    expect(activarCuenta(s, 'marta.sola', '135790', '8642', '8642', c.codigoCaduca!).ok).toBe(false);
    const r = activarCuenta(s, 'marta.sola', '135790', '8642', '8642', sumarMinutos(INSTANTE_DEMO, 60));
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.estado.credenciales.find(x => x.monitorId === 'm-marta')).toMatchObject({ codigoActivacion: null, codigoCaduca: null, pin: '8642' });
  });
});

describe('registro de cambios sin reloj', () => {
  it('las reglas no sellan el instante; lo hace quien persiste', () => {
    const s = ok(revelarIban(estadoInicial(), 'm-marta', ADMIN));
    expect(s.registro[0].at).toBe('');
    const sellado = sellarRegistro(s, INSTANTE_DEMO);
    expect(sellado.registro[0].at).toBe(INSTANTE_DEMO);
    expect(sellado.registro.slice(1)).toEqual(s.registro.slice(1));
    expect(sellarRegistro(sellado, '2030-01-01T00:00:00.000Z')).toBe(sellado);
  });
});

describe('clave del censo', () => {
  it('el mismo nombre y grupo con otras mayúsculas o acentos es el mismo alumno', () => {
    expect(claveAlumno(' Arnau  Exemple', 'I3 A')).toBe(claveAlumno('arnau exemple', 'i3 a'));
    expect(claveAlumno('Cèlia Exemple', 'I3 A')).toBe(claveAlumno('Celia Exemple', 'I3 A'));
    expect(claveAlumno('Arnau Exemple', 'I3 A')).not.toBe(claveAlumno('Arnau Exemple', 'I4 A'));
  });
});

describe('sin enumeración: usuarios inexistentes cuentan igual (ADR 0005, fase 4)', () => {
  it('la misma secuencia de mensajes (error, pausa, bloqueo) exista o no el usuario', () => {
    const P = POLITICA_ACCESO_PRODUCCION;
    const secuencia = (usuario: string) => {
      let s = estadoInicial();
      const out: string[] = [];
      for (let i = 0; i < 12; i++) {
        // Un minuto y pico entre intentos: la pausa se acaba pero los fallos siguen sumando.
        const r = iniciarSesion(s, usuario, '1111', sumarMinutos(INSTANTE_DEMO, i * 1.5), P);
        s = r.estado;
        out.push(r.ok ? 'ok' : r.mensaje);
        // Reintento inmediato: durante la pausa responde la pausa (también para el inexistente).
        if ((i + 1) % 3 === 0 && i < 9) out.push((iniciarSesion(s, usuario, '1111', sumarMinutos(INSTANTE_DEMO, i * 1.5 + 0.1), P) as { mensaje: string }).mensaje);
      }
      return out;
    };
    const real = secuencia('pau.arjo');
    expect(secuencia('nadie.existeix')).toEqual(real);
    expect(secuencia('quim.rius')).toEqual(real); // existe pero sin PIN (código pendiente)
    expect(real).toContain(MENSAJE_PAUSA);
    expect(real.at(-1)).toBe(MENSAJE_BLOQUEO);
    expect(real[0]).toBe(ERROR_ACCESO);
  });
  it('los contadores del inexistente van por usuario normalizado y no tocan las credenciales', () => {
    const s = iniciarSesion(estadoInicial(), '  Nadie.Existeix ', '1111', INSTANTE_DEMO).estado;
    expect(s.intentosUsuarios?.['nadie.existeix']).toMatchObject({ intentos: 1 });
    expect(s.credenciales).toEqual(estadoInicial().credenciales);
  });
  it('códigos de activación erróneos también cuentan, exista o no el usuario', () => {
    let a = estadoInicial();
    let b = estadoInicial();
    const ma: string[] = [];
    const mb: string[] = [];
    for (let i = 0; i < 6; i++) {
      const ra = activarCuenta(a, 'quim.rius', '000000', '2468', '2468', INSTANTE_DEMO);
      const rb = activarCuenta(b, 'ningun.usuari', '000000', '2468', '2468', INSTANTE_DEMO);
      a = ra.estado; b = rb.estado;
      ma.push(ra.ok ? 'ok' : ra.mensaje); mb.push(rb.ok ? 'ok' : rb.mensaje);
    }
    expect(ma).toEqual(mb);
    expect(ma.at(-1)).toBe(MENSAJE_BLOQUEO);
  });
});

describe('cambiar el propio PIN', () => {
  it('PIN actual + nuevo dos veces; el nuevo vale y el viejo no', () => {
    const r = cambiarPin(estadoInicial(), 'm-pau', PIN_DEMO, '3691', '3691', INSTANTE_DEMO);
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.estado.registro[0]).toMatchObject({ accion: 'PIN cambiat' });
    expect(iniciarSesion(r.estado, 'pau.arjo', '3691', INSTANTE_DEMO).ok).toBe(true);
    expect(iniciarSesion(r.estado, 'pau.arjo', PIN_DEMO, INSTANTE_DEMO).ok).toBe(false);
  });
  it('PIN débil, distinto o igual al actual → rechazo sin cambiar nada', () => {
    const s = estadoInicial();
    for (const [p1, p2] of [['1234', '1234'], ['3691', '3692'], ['777', '777'], [PIN_DEMO, PIN_DEMO]]) {
      const r = cambiarPin(s, 'm-pau', PIN_DEMO, p1, p2, INSTANTE_DEMO);
      expect(r.ok).toBe(false);
      expect(r.estado).toBe(s);
    }
  });
  it('un PIN actual erróneo cuenta como fallo (pausa y bloqueo como al entrar)', () => {
    let s = estadoInicial();
    for (let i = 0; i < 3; i++) {
      const r = cambiarPin(s, 'm-pau', '0000', '3691', '3691', INSTANTE_DEMO, POLITICA_ACCESO_PRODUCCION);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.mensaje).toBe(ERROR_PIN_ACTUAL);
      s = r.estado;
    }
    const r = cambiarPin(s, 'm-pau', PIN_DEMO, '3691', '3691', INSTANTE_DEMO, POLITICA_ACCESO_PRODUCCION);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.mensaje).toBe(MENSAJE_PAUSA);
  });
});
