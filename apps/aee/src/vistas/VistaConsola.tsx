import { useEffect, useState } from 'react';
import { ChevronRight, RotateCcw, Shield } from 'lucide-react';
import { ConPantalla, useApp, useDatos } from '../datos';
import { fuente } from '../fuente';
import { useNav } from '../App';
import { Boton, Cabecera, Campo, Modal } from '../ui';
import { ENTIDAD_AEE_DEFECTO, validarEntidad, type EntidadAee } from '@garona/reglas-aee';
import { ConfigTarifas } from './VistaInscripciones';
import { ResumConsola } from './PendentsConsola';
import { COLOR_CONSOLA, GRUPOS_CONSOLA, irEntrada } from '../menu';
import { varCss } from '../util';

/*
 * Consòla (solo administración; sustituye a «Mès»), como la Consòla de Scenaris (ADR 0016, 0020): arriba, la
 * carpeta «Pendents dera consòla» (las tareas de la administración, que ya no están en «Inici») y las cifras de
 * la AEE; debajo, la lista de secciones de gestión por grupos de color, cada una con lo que hay dentro ahora.
 * Es el inicio de quien administra sin dar clases. Las hojas «Tarifes» e «Identitat» se abren aquí mismo
 * (también desde el menú, con `abrir`).
 */
export function VistaConsola() {
  return <ConPantalla p={{ p: 'activitats' }}><VistaConsolaIn /></ConPantalla>;
}

function VistaConsolaIn() {
  const { ir, params } = useNav();
  const { estado } = useDatos();
  const { avisar } = useApp();
  const [hoja, setHoja] = useState(params.abrir ?? null);
  // Desde el menú con la Consòla ya abierta: la hoja pedida.
  useEffect(() => { if (params.abrir) setHoja(params.abrir); }, [params.abrir]);
  const cerrar = () => { setHoja(null); if (params.abrir) ir('consola'); };
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3" style={varCss('--g', COLOR_CONSOLA)}>
        <span className="fons-g inclinat-e grid size-12 shrink-0 place-items-center rounded-2xl" aria-hidden><Shield size={24} /></span>
        <Cabecera titulo="Consòla" sub={`${estado.temporada.nombre} · gestion dera AEE`} />
      </div>
      <ResumConsola />
      <div className="grid gap-5 lg:grid-cols-2" data-testid="seccions-consola">
        {GRUPOS_CONSOLA.map(g => (
          <section key={g.id} aria-labelledby={`grop-${g.id}`} style={varCss('--g', g.color)} className="space-y-2">
            <h2 id={`grop-${g.id}`} className="tinta-g flex items-center gap-2 px-1 text-[15px] font-black"><g.icono size={17} aria-hidden />{g.t}</h2>
            <ul className="space-y-2" aria-label={g.t}>
              {g.entradas.map(e => (
                <li key={e.t}>
                  <button type="button" onClick={() => (e.abrir ? setHoja(e.abrir) : irEntrada(ir, e))}
                    className="vora-g flex min-h-[4.25rem] w-full items-center gap-3 rounded-3xl border-2 border-linha bg-superficie p-3 text-left transition">
                    <span className="fons-g grid size-11 shrink-0 place-items-center rounded-2xl" aria-hidden><e.icono size={21} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-black leading-tight">{e.t}</span>
                      <span className="mt-0.5 block text-sm leading-snug text-suau">{e.sub(estado)}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-suau" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {fuente.reiniciar && (
        <button className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-suau hover:text-tinta" onClick={() => { fuente.reiniciar!(); avisar('ok', 'Demo reiniciada.'); }}>
          <RotateCcw size={15} aria-hidden /> Reiniciar era demo
        </button>
      )}
      {hoja === 'tarifes' && <ConPantalla p={{ p: 'temporada' }}><ConfigTarifas cerrar={cerrar} /></ConPantalla>}
      {hoja === 'entitat' && <ConPantalla p={{ p: 'entitat' }} compacto><HojaEntidad cerrar={cerrar} /></ConPantalla>}
    </div>
  );
}

/**
 * Identidad de la AEE que sale en la cabecera de los documentos de pago y los resúmenes anuales:
 * nombre legal, NIF (validado con su control) y dirección. Solo administración; queda en el registro.
 */
function HojaEntidad({ cerrar }: { cerrar: () => void }) {
  const { extra, hacer } = useDatos();
  const e = (extra.entitat as EntidadAee | undefined) ?? ENTIDAD_AEE_DEFECTO;
  const [f, setF] = useState({ nombre: e.nombre, nif: e.nif, direccion: e.direccion ?? '' });
  const [enviando, setEnviando] = useState(false);
  const v = validarEntidad(f);
  const cambiado = f.nombre !== e.nombre || f.nif !== e.nif || f.direccion !== (e.direccion ?? '');
  const guardar = async () => {
    setEnviando(true);
    const r = await hacer({ t: 'entidad', datos: f });
    setEnviando(false);
    if (r) cerrar();
  };
  return (
    <Modal titulo="Identitat dera AEE" onCerrar={cerrar}
      pie={<Boton disabled={!cambiado || !v.ok || enviando} onClick={() => void guardar()}>{enviando ? 'Sauvant…' : 'Sauvar'}</Boton>}>
      <p className="mb-3 text-sm text-suau">Çò que se ve ena capçalera des documents (fuelhes de pagament, resums e resums anuaus). Es documents ja baishadi non cambien.</p>
      <div className="grid gap-3">
        <Campo etiqueta="Nòm legau" value={f.nombre} onChange={x => setF({ ...f, nombre: x.target.value })} />
        <Campo etiqueta="NIF (opcionau)" placeholder="G00000000" autoCapitalize="characters" value={f.nif} onChange={x => setF({ ...f, nif: x.target.value })} />
        <Campo etiqueta="Adreça (opcionau)" value={f.direccion} onChange={x => setF({ ...f, direccion: x.target.value })} />
        {!v.ok && cambiado && <p role="alert" className="text-sm font-semibold text-error">{v.mensaje}</p>}
        <p className="text-xs text-suau">Eth cambi (abans e dempús) quede en registre de cambis.</p>
      </div>
    </Modal>
  );
}
