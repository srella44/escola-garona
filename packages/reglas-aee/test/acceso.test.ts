import { describe, expect, it } from 'vitest';
import {
  activarCuenta, aplicarIntento, cambiarPin, contadoresDeUsuario, desbloquearCuenta, minutosBloqueo, tablaBloqueos, ERROR_ACCESO, ERROR_PIN_ACTUAL, MENSAJE_BLOQUEO, claveAlumno, codigoVigente, estadoBloqueo, generarCodigoActivacion, iniciarSesion, inicioVentanaIp, ipBloqueada,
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
  it('cada fallo suma; el acierto pone los contadores a cero; demo: bloqueo TEMPORAL de 1 h al 5.º', () => {
    let c = cero;
    for (let i = 1; i <= 4; i++) {
      c = aplicarIntento(c, false, INSTANTE_DEMO);
      expect(c).toMatchObject({ intentos: i, bloqueado: false, bloqueadoHasta: null });
    }
    expect(aplicarIntento(c, true, INSTANTE_DEMO)).toEqual(cero);
    const b = aplicarIntento(c, false, INSTANTE_DEMO);
    expect(b).toEqual({ intentos: 5, bloqueado: false, bloqueadoHasta: sumarMinutos(INSTANTE_DEMO, 60) });
    expect(estadoBloqueo(b, sumarMinutos(INSTANTE_DEMO, 59)).bloqueado).toBe(true);
    expect(estadoBloqueo(b, sumarMinutos(INSTANTE_DEMO, 60)).bloqueado).toBe(false);
  });
  it('producción (ADR 0008): 1 min al 3.º, 5 al 6.º, 15 al 8.º, 1 h al 10.º y el doble después, hasta 24 h; nunca permanente', () => {
    expect(tablaBloqueos(POLITICA_ACCESO_PRODUCCION)).toEqual([
      { fallos: 3, minutos: 1 }, { fallos: 6, minutos: 5 }, { fallos: 8, minutos: 15 }, { fallos: 10, minutos: 60 },
      { fallos: 11, minutos: 120 }, { fallos: 12, minutos: 240 }, { fallos: 13, minutos: 480 }, { fallos: 14, minutos: 960 }, { fallos: 15, minutos: 1440 },
    ]);
    const esperado: Record<number, number | null> = { 1: null, 2: null, 3: 1, 4: null, 5: null, 6: 5, 7: null, 8: 15, 9: null, 10: 60, 11: 120, 14: 960, 15: 1440, 16: 1440, 500: 1440 };
    for (const [n, m] of Object.entries(esperado)) expect(minutosBloqueo(Number(n), POLITICA_ACCESO_PRODUCCION)).toBe(m);
    let c = cero;
    let t = INSTANTE_DEMO;
    for (let i = 1; i <= 30; i++) {
      c = aplicarIntento(c, false, t, POLITICA_ACCESO_PRODUCCION);
      expect(c.bloqueado).toBe(false);
      const m = minutosBloqueo(i, POLITICA_ACCESO_PRODUCCION);
      if (m !== null) expect(c.bloqueadoHasta).toBe(sumarMinutos(t, m));
      // Siguiente intento: justo al acabar el bloqueo.
      if (c.bloqueadoHasta && c.bloqueadoHasta > t) t = c.bloqueadoHasta;
    }
    // Tras 30 fallos sigue sin ser permanente: a las 24 h se puede volver a intentar.
    expect(estadoBloqueo(c, sumarMinutos(t, -60))).toMatchObject({ bloqueado: true, mensaje: MENSAJE_BLOQUEO });
    expect(estadoBloqueo(c, t).bloqueado).toBe(false);
    // Pausa corta (≤ 15 min) → mensaje de pausa; más larga → bloqueo temporal.
    const p3 = aplicarIntento({ intentos: 2, bloqueado: false, bloqueadoHasta: null }, false, INSTANTE_DEMO, POLITICA_ACCESO_PRODUCCION);
    expect(estadoBloqueo(p3, sumarMinutos(INSTANTE_DEMO, 0.5))).toMatchObject({ bloqueado: true, mensaje: MENSAJE_PAUSA });
    // Un bloqueo permanente antiguo (de antes de la migración 0006) se sigue respetando.
    expect(estadoBloqueo({ bloqueado: true, bloqueadoHasta: null }, INSTANTE_DEMO)).toMatchObject({ bloqueado: true, mensaje: MENSAJE_BLOQUEO });
  });
  it('la administración desbloquea antes de tiempo (y queda en el registro)', () => {
    let s = estadoInicial();
    for (let i = 0; i < 5; i++) s = iniciarSesion(s, 'pau.arjo', '1111', INSTANTE_DEMO).estado;
    expect(iniciarSesion(s, 'pau.arjo', PIN_DEMO, INSTANTE_DEMO).ok).toBe(false);
    expect(desbloquearCuenta(s, 'm-pau', { id: 'm-pau', nombre: 'Pau', admin: false }).ok).toBe(false);
    const d = ok(desbloquearCuenta(s, 'm-pau', ADMIN));
    expect(d.registro[0]).toMatchObject({ accion: 'Compde desblocat' });
    expect(iniciarSesion(d, 'pau.arjo', PIN_DEMO, INSTANTE_DEMO).ok).toBe(true);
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
      let t = INSTANTE_DEMO;
      const out: string[] = [];
      for (let i = 0; i < 12; i++) {
        const r = iniciarSesion(s, usuario, '1111', t, P);
        s = r.estado;
        out.push(r.ok ? 'ok' : r.mensaje);
        // Reintento inmediato: durante el bloqueo responde el bloqueo (también para el inexistente).
        out.push((iniciarSesion(s, usuario, '1111', sumarMinutos(t, 0.1), P) as { mensaje: string }).mensaje);
        // Siguiente intento cuando se acaba el bloqueo (o medio minuto después si no hay).
        const hasta = contadoresDeUsuario(s, usuario).c.bloqueadoHasta;
        t = hasta && hasta > t ? hasta : sumarMinutos(t, 0.5);
      }
      return out;
    };
    const real = secuencia('pau.arjo');
    expect(secuencia('nadie.existeix')).toEqual(real);
    expect(secuencia('quim.rius')).toEqual(real); // existe pero sin PIN (código pendiente)
    expect(real).toContain(MENSAJE_PAUSA);
    expect(real).toContain(MENSAJE_BLOQUEO);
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
