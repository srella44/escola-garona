import { ArrowRight, ClipboardCheck, LayoutGrid, ListChecks } from 'lucide-react';
import type { Monitor } from '../demo/datos';
import { useDemo } from '../demo/store';
import { esAdminRol, esMonitorQueImparte, pagoSesion } from '../demo/logica';

export type Pantalla = 'inici' | 'lista' | 'classes' | 'admin';

/** Inicio tras el acceso: tarjetas grandes según el rol. */
export function Inicio({ yo, ir }: { yo: Monitor; ir: (p: Pantalla) => void }) {
  const { estado, ahora } = useDemo();
  const hoy = estado.sesiones.filter(x => x.fecha === ahora.fecha && x.monitorId === yo.id && x.tipo !== 'Cancelada').length;
  const pendientes = estado.sesiones.filter(x => ['pendent-validacion', 'pendent-aprovacion'].includes(pagoSesion(estado, x).estado)).length
    + estado.pruebas.filter(p => p.estado === 'Pendent').length;
  const tarjetas = [
    { id: 'lista' as const, titulo: 'Passar lista', sub: 'Assisténcia e alumnes a pròva', icono: ClipboardCheck, clase: 'degradat-1', nota: hoy ? `${hoy} session(s) aué` : '', ver: true },
    { id: 'classes' as const, titulo: 'Es mies classes', sub: 'Sessions, substitucions e totau deth mes', icono: ListChecks, clase: 'degradat-2', nota: '', ver: esMonitorQueImparte(yo) },
    { id: 'admin' as const, titulo: 'Administracion', sub: 'Familhes, monitors, activitats e pagaments', icono: LayoutGrid, clase: 'degradat-3', nota: pendientes ? `${pendientes} avís(i)` : '', ver: esAdminRol(yo.rol) },
  ].filter(t => t.ver);
  return (
    <div className="mx-auto max-w-xl">
      <p className="text-xs font-bold uppercase tracking-widest text-marca">Benvengut/da</p>
      <h1 className="text-3xl font-extrabold">Hola, {yo.nombre.split(' ')[0]}</h1>
      <div className="mt-5 grid gap-4">
        {tarjetas.map(t => (
          <button key={t.id} onClick={() => ir(t.id)} className={`${t.clase} relative min-h-36 overflow-hidden rounded-3xl p-5 text-left text-white shadow-md`}>
            <t.icono aria-hidden size={110} strokeWidth={1.2} className="absolute -right-4 -top-3 text-white/15" />
            <span className="grid size-11 place-items-center rounded-xl bg-white/20"><t.icono size={20} /></span>
            <span className="mt-5 block text-xl font-extrabold uppercase tracking-wide">{t.titulo}</span>
            <span className="mt-0.5 flex items-center gap-1 text-sm text-white/85">{t.sub} <ArrowRight size={15} /></span>
            {t.nota && <span className="absolute right-4 top-4 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-bold text-marca-fosc">{t.nota}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
