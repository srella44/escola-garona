import { useEffect, useState } from 'react';
import { Building2, ChevronRight, ClipboardCheck, LayoutGrid, RotateCcw, Shield, SlidersHorizontal } from 'lucide-react';
import { useSesion, type Ruta } from '../sesion';
import {
  alumnosDeClase, claseDeAlumno, clasesConAlumnos,
} from '../componentes/comun';
import { BarraApilada, Boton, Buscador, Cabecera, Campo, Chips, COLOR_ESTADO, Etiqueta, Modal, Progreso, Segmentado, Selector, Tarjeta, Vacio } from '../ui';
import { docente, contarEstados, EXPLICACION_MEDIA, type ModoMedia, type RolDocente } from '@garona/reglas-escenarios';
import { fuente } from '../fuente';
import { mensajeError, type CuentaDocente } from '../fuente/tipos';
import { useDatos } from '../datos';

/** Accesos a las secciones de la consola (una fila de chips: en el móvil, a un toque). */
export function SeccionesConsola() {
  const { ruta, raiz } = useSesion();
  const sec: { t: string; r: Ruta }[] = [
    { t: 'Progrès', r: { v: 'resum' } }, { t: 'Centre', r: { v: 'centre' } }, { t: 'Scenaris', r: { v: 'adminScenaris' } },
    { t: 'Avaloracions', r: { v: 'adminAvaloracions' } }, { t: 'Configuracion', r: { v: 'config' } },
  ];
  return <div data-sense-lliscar><Chips valor={ruta.v} onCambio={v => raiz(sec.find(x => x.r.v === v)!.r)} opciones={sec.map(x => ({ v: x.r.v, t: x.t }))} /></div>;
}

/*
 * Consola · Resum. En Zite: cabecera decorativa, cuatro cifras de inventario (alumnos, clases,
 * escenarios) y cuatro tarjetas-enlace. Aquí: dónde va retrasada la evaluación (por clase y
 * por docente) y el estado de los informes; las secciones, en una fila de chips.
 */
export function VistaResum() {
  const { estado } = useDatos();
  const { ir } = useSesion();
  const c = contarEstados(estado.participaciones);
  const informes = (e: string) => estado.documentos.filter(d => d.estado === e).length;
  const [tri, setTri] = useState('toti');
  const deTri = estado.participaciones.filter(p => (tri === 'toti' || p.trimestreId === tri) && p.estado !== 'ABSENT');
  const fila = (ps: typeof deTri) => {
    const hechas = ps.filter(p => p.estado === 'Acabada').length;
    return { hechas, total: ps.length, pend: ps.length - hechas, pct: ps.length ? Math.round((hechas / ps.length) * 100) : 100 };
  };
  const porClase = clasesConAlumnos(estado).map(cl => ({ cl, ...fila(deTri.filter(p => claseDeAlumno(estado, p.alumnoId).id === cl.id)) }))
    .sort((x, y) => x.pct - y.pct);
  const porDocente = estado.docentes.map(d => ({ d, ...fila(deTri.filter(p => p.responsables.includes(d.id))) }))
    .filter(x => x.total).sort((x, y) => x.pct - y.pct || y.pend - x.pend);
  const media = porDocente.length ? porDocente.reduce((a, x) => a + x.pct, 0) / porDocente.length : 100;
  const validas = estado.participaciones.length - c.ABSENT;
  const color = (pct: number) => (pct >= 80 ? 'var(--color-ok-viu)' : pct >= 50 ? 'var(--color-avis-viu)' : 'var(--color-error-viu)');
  return (
    <div className="space-y-4">
      <Cabecera titulo="Consòla" icono={<Shield />} subtitulo={`${estado.curso.nombre} · on cau actuar.`} />
      <SeccionesConsola />
      <Tarjeta>
        <p className="mb-2 text-sm"><b className="text-2xl font-black">{validas ? Math.round((c.Acabada / validas) * 100) : 0}%</b> des avaloracions acabades · {c.Pendent + c['En cors']} pendentes</p>
        <BarraApilada partes={[
          { n: c.Acabada, color: COLOR_ESTADO.Acabada, t: 'acabades' }, { n: c['En cors'], color: COLOR_ESTADO['En cors'], t: 'en cors' },
          { n: c.Pendent, color: COLOR_ESTADO.Pendent, t: 'pendentes' }, { n: c.ABSENT, color: COLOR_ESTADO.ABSENT, t: 'absències' },
        ]} />
        <p className="mt-3 border-t-2 border-linha pt-2 text-sm text-suau">
          Informes 2au trimèstre: <b className="text-tinta">{informes('Validat')} validadi</b> · {informes('Entà revisar')} entà revisar · {informes('En cors')} en cors
        </p>
      </Tarjeta>
      <h2 className="px-1 pt-1 text-lg font-black">Progrès dera avaloracion</h2>
      <Segmentado etiqueta="Trimèstre deth progrès" valor={tri} onCambio={setTri}
        opciones={[{ v: 'toti', t: 'Toti' }, ...estado.trimestres.map(t => ({ v: t.id, t: `T${t.numero}`, aria: t.nombre }))]} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta className="p-0">
          <h3 className="px-4 pt-3 pb-1 font-black">Per classa</h3>
          <ul className="divide-y-2 divide-linha" aria-label="Progrès per classa">
            {porClase.map(({ cl, hechas, total, pct }) => (
              <li key={cl.id}>
                <button type="button" onClick={() => ir({ v: 'clase', claseId: cl.id })} className="flex min-h-12 w-full items-center gap-3 px-4 text-left hover:bg-fons/60">
                  <span className="w-12 font-black">{cl.nombre}</span>
                  <span className="flex-1"><Progreso valor={hechas} max={total} color={color(pct)} /></span>
                  <span className="w-16 text-right text-xs font-bold text-suau">{hechas}/{total}</span>
                  <ChevronRight size={16} className="text-suau" />
                </button>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Tarjeta className="p-0">
          <h3 className="px-4 pt-3 pb-1 font-black">Per docent · qui va endarrèr</h3>
          <ul className="divide-y-2 divide-linha" aria-label="Progrès per docent">
            {porDocente.map(({ d, hechas, total, pend, pct }) => (
              <li key={d.id} className="flex min-h-12 items-center gap-3 px-4 py-1.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-extrabold">{d.nombre}{pct < media - 15 && pend > 0 && <Etiqueta tono="error">endarrèr</Etiqueta>}</span>
                  <span className="mt-1 block"><Progreso valor={hechas} max={total} color={color(pct)} /></span>
                </span>
                <span className="w-14 text-right text-xs font-bold text-suau">{hechas}/{total}</span>
                <span className={`min-w-10 rounded-full px-2 text-center font-black ${pend ? 'bg-avis-suau text-avis' : 'bg-ok-suau text-ok'}`} title="pendentes">{pend}</span>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
    </div>
  );
}

/** Consola · Centre: buscar un alumno (con su usuario escolar, para ayudarle en la web), clases y profesorado. */
export function VistaCentre() {
  const { estado, yo } = useDatos();
  const [q, setQ] = useState('');
  const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const res = q.trim() ? estado.alumnos.filter(a => norm(`${a.nombre} ${a.usuario ?? ''}`).includes(norm(q.trim()))).slice(0, 30) : [];
  const conAlumnos = clasesConAlumnos(estado);
  return (
    <div className="space-y-4">
      <Cabecera titulo="Centre" icono={<Building2 />} subtitulo="Alumnes, classes, tutors e professorat." />
      <SeccionesConsola />
      <Buscador valor={q} onCambio={setQ} placeholder="Cercar alumne o usatgèr…" />
      {q.trim() && (res.length ? (
        <ul className="divide-y-2 divide-linha overflow-hidden rounded-2xl bg-superficie border-2 border-linha">
          {res.map(a => (
            <li key={a.id} className="flex min-h-12 items-center justify-between gap-3 px-4 text-sm">
              <span className="font-semibold">{a.nombre} <span className="font-normal text-suau">· {claseDeAlumno(estado, a.id).nombre}</span></span>
              {a.usuario && <code className="rounded bg-fons px-1.5 text-xs">{a.usuario}</code>}
            </li>
          ))}
        </ul>
      ) : <Vacio>Cap d’alumne trobat.</Vacio>)}
      <Tarjeta className="p-0">
        <h2 className="px-4 pt-3 pb-1 font-bold">Classes damb alumnat</h2>
        <ul className="divide-y-2 divide-linha">
          {conAlumnos.map(c => (
            <li key={c.id} className="flex min-h-12 items-center justify-between gap-3 px-4 text-sm">
              <span className="font-semibold">{c.nombre}</span>
              <span className="text-suau">{c.tutorId ? docente(estado, c.tutorId)?.nombre : 'sense tutor'} · {alumnosDeClase(estado, c.id).length} alumnes</span>
            </li>
          ))}
        </ul>
      </Tarjeta>
      {yo.rol === 'admin' && <Professorat />}
      <Pendiente texto="Importacion d’Excel, altes e traslats d’alumnat e cambi de cors: era règla ja ei en paquet (planCambioCurso); era pantalla vien dempús." />
    </div>
  );
}

const ROLES: Record<RolDocente, string> = { mestre: 'Mèstre', direccio: 'Direccion', admin: 'Administracion' };

/** Cuentas del profesorado (solo administración): alta, código de activación de un solo uso y desbloqueo. */
function Professorat() {
  const { avisar } = useDatos();
  const [lista, setLista] = useState<CuentaDocente[] | null>(null);
  const [nuevo, setNuevo] = useState({ nom: '', usuari: '', rol: 'mestre' as RolDocente });
  const [codigo, setCodigo] = useState<{ nom: string; codi: string; caduca: string } | null>(null);
  const cargar = () => fuente.docentes().then(setLista).catch(e => avisar('error', mensajeError(e)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void cargar(); }, []);
  const hacer = async (f: () => Promise<unknown>, ok: string) => {
    try { await f(); avisar('ok', ok); await cargar(); } catch (e) { avisar('error', mensajeError(e)); }
  };
  return (
    <Tarjeta className="p-0" >
      <h2 className="px-4 pt-3 pb-1 font-bold" id="professorat">Professorat e accèssi</h2>
      <p className="px-4 pb-2 text-xs text-suau">Usatgèr + PIN de 4 chifres. Eth prumèr accès, damb un còdi d’un solet usatge (72 h) que balhes ara persona.</p>
      <ul className="divide-y-2 divide-linha" aria-labelledby="professorat">
        {(lista ?? []).map(d => (
          <li key={d.id} className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
            <span className="min-w-0 flex-1"><b>{d.nom}</b> <span className="text-suau">· {d.usuari} · {ROLES[d.rol]}</span></span>
            {d.blocatFins ? <Etiqueta tono="error">Blocat</Etiqueta> : d.acces === 'actiu' ? <Etiqueta tono="ok">Accès actiu</Etiqueta> : d.acces === 'codi' ? <Etiqueta tono="avis">Còdi pendent</Etiqueta> : <Etiqueta>Sense accès</Etiqueta>}
            {d.blocatFins && <Boton variante="suave" onClick={() => void hacer(() => fuente.desbloquear(d.id), 'Compde desblocat.')}>Desblocar</Boton>}
            <Boton variante="suave" aria-label={`Còdi d’accès entà ${d.nom}`} onClick={() => void fuente.codigo(d.id).then(c => { setCodigo({ nom: d.nom, ...c }); void cargar(); }).catch(e => avisar('error', mensajeError(e)))}>Còdi d’accès</Boton>
          </li>
        ))}
      </ul>
      <form className="grid gap-2 border-t border-linha p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end" onSubmit={e => {
        e.preventDefault();
        void hacer(() => fuente.altaDocente(nuevo.nom, nuevo.usuari, nuevo.rol), 'Docent creat: ara genère eth sòn còdi d’accès.').then(() => setNuevo({ nom: '', usuari: '', rol: 'mestre' }));
      }}>
        <Campo etiqueta="Nòm" value={nuevo.nom} onChange={e => setNuevo({ ...nuevo, nom: e.target.value })} />
        <Campo etiqueta="Usatgèr" autoCapitalize="none" placeholder="nòm.cognòm" value={nuevo.usuari} onChange={e => setNuevo({ ...nuevo, usuari: e.target.value })} />
        <Selector etiqueta="Ròtle" valor={nuevo.rol} onCambio={v => setNuevo({ ...nuevo, rol: v })} opciones={(Object.keys(ROLES) as RolDocente[]).map(r => ({ v: r, t: ROLES[r] }))} />
        <Boton type="submit" disabled={!nuevo.nom.trim() || !nuevo.usuari.trim()}>Crear</Boton>
      </form>
      {codigo && (
        <Modal titulo={`Còdi d’accès · ${codigo.nom}`} onCerrar={() => setCodigo(null)}>
          <p className="text-center font-mono text-4xl font-extrabold tracking-[.3em]" data-testid="codi-acces">{codigo.codi}</p>
          <p className="mt-3 text-sm text-suau">Balha-li aguest còdi en persona. Ei d’un solet usatge e cadufe en 72 h. Eth PIN anterior ja non vau e es sessions dubèrtes se barren. Non se tornarà a mostrar.</p>
        </Modal>
      )}
    </Tarjeta>
  );
}

/** Consola · Avaloracions: rúbricas activas por etapa (versionadas) y accesos al seguimiento. */
export function VistaAvaloracionsAdmin() {
  const { estado } = useDatos();
  const { raiz } = useSesion();
  return (
    <div className="space-y-4">
      <Cabecera titulo="Avaloracions" icono={<ClipboardCheck />} subtitulo="Seguiment, rubriques versionades e barrada de trimèstre." />
      <SeccionesConsola />
      <Boton variante="secundario" onClick={() => raiz({ v: 'seguiment', general: true })}><LayoutGrid size={16} /> Seguiment generau</Boton>
      {!estado.rubricas.length && <Vacio>Encara non i a rubriques.</Vacio>}
      {estado.rubricas.map(r => {
        const areas = [...new Set(r.indicadores.map(i => i.area))];
        return (
          <Tarjeta key={r.id}>
            <h2 className="mb-1 font-bold">{r.nombre} · version {r.version}</h2>
            <p className="mb-3 text-xs text-suau">{r.etapa} · {r.indicadores.length} indicadors · {r.activa ? 'activa' : 'non activa'}</p>
            {areas.map(area => {
              const inds = r.indicadores.filter(i => i.area === area);
              return (
                <div key={area} className="mb-3">
                  <p className="text-xs font-bold tracking-wider text-suau uppercase">{inds[0].areaTitulo}</p>
                  {[...new Set(inds.map(i => i.bloque))].map(b => (
                    <p key={b} className="text-sm"><b>{b}</b> · {inds.find(i => i.bloque === b)!.bloqueTitulo} <span className="text-suau">({inds.filter(i => i.bloque === b).length})</span></p>
                  ))}
                </div>
              );
            })}
          </Tarjeta>
        );
      })}
      <Pendiente texto="Version naua de rubrica e anullacion d’avaloracions damb còpia recuperabla: pendents (era base ja guarde era version de cada avaloracion). Barrar trimèstres: Consòla › Scenaris." />
    </div>
  );
}

/** Consola · Configuracion: regla de la media, registro de cambios y (demo) reinicio. */
export function VistaConfig() {
  const { estado, ejecutar, avisar, recargar } = useDatos();
  const [q, setQ] = useState('');
  const registro = estado.registro.filter(r => `${r.accion} ${r.quien} ${r.detalle}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-4">
      <Cabecera titulo="Configuracion" icono={<SlidersHorizontal />} subtitulo="Règla dera mèdia e registre de cambis." />
      <SeccionesConsola />
      <Tarjeta>
        <h2 className="mb-2 font-bold">Mèdia de blòc e d’area</h2>
        <Selector etiqueta="Règla deth centre" valor={estado.config.modoMedia} onCambio={m => void ejecutar({ t: 'modoMedia', modo: m as ModoMedia })}
          opciones={[{ v: 'medias', t: 'Mèdia des mèdies de cada indicador (per defècte)' }, { v: 'celdas', t: 'Totes es cèlules (coma en Zite)' }]} />
        <p className="mt-2 text-sm text-suau">{EXPLICACION_MEDIA[estado.config.modoMedia]}</p>
      </Tarjeta>
      <Tarjeta>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Registre de cambis</h2>
          {fuente.demo && <Boton variante="suave" onClick={() => { fuente.demo!.reiniciar(); void recargar(); avisar('ok', 'Demo reiniciada.'); }}><RotateCcw size={15} /> Reiniciar demo</Boton>}
        </div>
        <Buscador valor={q} onCambio={setQ} placeholder="Filtrar…" />
        {!registro.length && <p className="mt-3 text-sm text-suau">{estado.registro.length ? 'Cap de cambi damb aguest filtre.' : 'Encara non i a cambis enregistradi.'}</p>}
        <ul className="mt-3 divide-y-2 divide-linha text-sm">
          {registro.map((r, i) => (
            <li key={i} className="py-2">
              <p className="flex flex-wrap justify-between gap-x-3"><span className="font-semibold">{r.accion}</span><span className="font-mono text-xs text-suau">{(r.at || '').slice(0, 16).replace('T', ' ')}</span></p>
              <p className="text-suau">{r.quien} · {r.detalle}</p>
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}

function Pendiente({ texto }: { texto: string }) {
  return <p className="rounded-2xl border border-dashed border-linha bg-superficie/60 p-4 text-sm text-suau">{texto}</p>;
}
