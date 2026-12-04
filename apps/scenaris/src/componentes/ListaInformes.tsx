import { ChevronRight, FileText } from 'lucide-react';
import { alumnosDeClase, documentoDe, type EstadoEscenaris, type EstadoInforme } from '@garona/reglas-escenarios';
import { useSesion } from '../sesion';
import { useDatos } from '../datos';
import { Etiqueta, Segmentado, type Tono } from '../ui';
import { AvisoBarrat, opcionesTrimestre } from './comun';

/*
 * Lista de informes de UNA clase en un trimestre (lo que toca revisar primero). La usan «Avaloracion › Informes»
 * (la tutoría) y «Consòla › Informes deth centre» (dirección y administración). Cada informe abre su pantalla de
 * siempre, que pide «Confirmar era excepcion» si quien edita no es el tutor (poderInforme).
 */

export const TONO_INFORME: Record<EstadoInforme, Tono> = { Pendent: 'neutro', 'En cors': 'info', 'Entà revisar': 'avis', Validat: 'ok', Barrat: 'neutro' };
const ORDEN: Record<EstadoInforme, number> = { 'Entà revisar': 0, 'En cors': 1, Pendent: 2, Validat: 3, Barrat: 4 };

/** Trimestre inicial: el primero con informes por revisar; si no, el primero abierto. */
export const trimestreInicialInformes = (s: EstadoEscenaris) =>
  s.trimestres.find(t => s.documentos.some(d => d.trimestreId === t.id && d.estado === 'Entà revisar'))?.id
  ?? s.trimestres.find(t => !t.cerrado)?.id ?? s.trimestres[0]?.id ?? '';

export function SelectorTrimestreInformes({ tri, onCambio }: { tri: string; onCambio: (v: string) => void }) {
  const { estado } = useDatos();
  return <Segmentado etiqueta="Trimèstre" valor={tri} onCambio={onCambio} opciones={opcionesTrimestre(estado)} />;
}

export function ListaInformesClase({ claseId, tri }: { claseId: string; tri: string }) {
  const { estado } = useDatos();
  const { ir } = useSesion();
  const filas = alumnosDeClase(estado, claseId).map(a => ({ a, doc: documentoDe(estado, a.id, tri) }))
    .sort((x, y) => ORDEN[x.doc.estado] - ORDEN[y.doc.estado]);
  return (
    <>
      <AvisoBarrat trimestreId={tri} />
      <ul className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha bg-superficie" aria-label="Informes dera classa">
        {filas.map(({ a, doc }) => (
          <li key={a.id}>
            <button type="button" onClick={() => ir({ v: 'informe', alumnoId: a.id, trimestreId: tri })}
              className="flex min-h-14 w-full items-center gap-3 px-3 text-left hover:bg-fons/60">
              <FileText size={18} className="shrink-0 text-suau" />
              <span className="min-w-0 flex-1 truncate font-extrabold">{a.nombre}</span>
              <Etiqueta tono={TONO_INFORME[doc.estado]}>{doc.estado}</Etiqueta>
              <ChevronRight size={16} className="shrink-0 text-suau" />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
