import { CheckCircle2, Lock } from 'lucide-react';
import type { EstadoTurno } from '@garona/reglas-escenarios';

/*
 * Estado de un turno, el mismo en todas partes: «Pròxim» (candado, gris: aún no se elige), «Dubèrt» (punto naranja:
 * web del alumnado y tutores) y «Acabat» (check: se consulta, no se asigna).
 */
export function IconoTorn({ estado, size = 13 }: { estado: EstadoTurno; size?: number }) {
  if (estado === 'Dubèrt') return <span className="size-2 shrink-0 rounded-full bg-irange" aria-hidden />;
  if (estado === 'Acabat') return <CheckCircle2 size={size} strokeWidth={2.6} className="shrink-0" aria-hidden />;
  return <Lock size={size} className="shrink-0" aria-hidden />;
}

export function EstatTorn({ estado }: { estado: EstadoTurno }) {
  const tono = estado === 'Dubèrt' ? 'bg-irange/15 text-irange-fosc' : estado === 'Acabat' ? 'bg-ok-suau text-ok' : 'bg-linha/70 text-suau';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold ${tono}`} data-testid="estat-torn-chip">
      <IconoTorn estado={estado} size={12} /> {estado}
    </span>
  );
}
