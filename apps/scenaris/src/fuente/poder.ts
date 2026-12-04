import {
  claseDe, escenario, esAdministracion, etapaDeParticipacion, nombreAlumno, poderInforme, poderParticipacion,
  type Docente, type EstadoEscenaris, type Poder,
} from '@garona/reglas-escenarios';
import type { Accion } from './tipos';

/*
 * ¿Esta escritura de evaluación usa un poder adicional de la dirección? (CONFIRMADO, 2026-12-04). Si es así, la
 * interfaz pide «Confirmar era excepcion» antes de aplicarla: una vez por grupo (o por informe de una clase) en
 * la sesión; reabrir lo acabado, siempre y con motivo. Las elecciones tienen su propio diálogo en su pantalla.
 */
export interface PoderAccion { clave: string; conMotivo: boolean; texto: string }

export function poderDeAccion(s: EstadoEscenaris, yo: Docente, a: Accion): PoderAccion | null {
  if (a.excepcion) return null;
  const rol = esAdministracion(yo) ? 'administracion' : 'direccion';
  const part = 'partId' in a ? s.participaciones.find(p => p.id === a.partId) : undefined;
  const conPart = (accion: 'avalorar' | 'absencia' | 'reobrirTorn' | 'reobrir'): PoderAccion | null => {
    if (!part) return null;
    const poder: Poder | null = poderParticipacion(s, yo, part, accion);
    if (!poder) return null;
    const etapa = etapaDeParticipacion(s, part) ?? '';
    const grupo = `${escenario(s, part.escenarioId)?.nombre ?? ''} · Torn ${part.turno}${etapa ? ` · ${etapa}` : ''}`;
    if (accion === 'reobrir') return { clave: '', conMotivo: true, texto: `Aguesta avaloracion ei acabada (${nombreAlumno(s, part.alumnoId)} · ${grupo}). Coma ${rol}, pòs tornar-la a dubrir. Vòs contunhar?` };
    if (accion === 'reobrirTorn') return { clave: '', conMotivo: true, texto: `Aguest torn ei barrat e non ès eth sòn responsable (${grupo}). Coma ${rol}, pòs tornar-lo a dubrir. Vòs contunhar?` };
    return { clave: `grop|${part.trimestreId}|${part.escenarioId}|${part.turno}|${etapa}`, conMotivo: false, texto: `Non ès responsable d’aguest grop (${grupo}). Coma ${rol}, pòs avalorar-lo. Vòs contunhar?` };
  };
  const informe = (alumnoId: string, trimestreId: string, accion: 'revisar' | 'reobrir'): PoderAccion | null => {
    const poder = poderInforme(s, yo, alumnoId, accion);
    if (!poder) return null;
    if (accion === 'reobrir') return { clave: '', conMotivo: true, texto: `Er informe de ${nombreAlumno(s, alumnoId)} ja ei validat. Coma ${rol}, pòs tornar-lo a dubrir. Vòs contunhar?` };
    const cl = claseDe(s, alumnoId);
    return { clave: `informe|${cl?.id ?? alumnoId}|${trimestreId}`, conMotivo: false, texto: `${cl?.nombre ?? 'Aguesta classa'} non ei era tua tutoria. Coma ${rol}, pòs revisar e ajustar es sòns informes. Vòs contunhar?` };
  };
  switch (a.t) {
    case 'notas': case 'barrar': case 'texto': case 'barrarTorn': return conPart('avalorar');
    case 'absencia': return conPart('absencia');
    case 'reabrir': return conPart('reobrir');
    case 'reabrirTorn': return conPart('reobrirTorn');
    case 'revisar': case 'ajuste': return informe(a.alumnoId, a.trimestreId, 'revisar');
    case 'reabrirInforme': return informe(a.alumnoId, a.trimestreId, 'reobrir');
    default: return null;
  }
}
