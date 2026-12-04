import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, FileUp, KeyRound, LockOpen, Undo2, UserCog, UserMinus, UserPlus } from 'lucide-react';
import {
  bajaVigente, docente, esDireccion, estadoSustitucion, fechaCorta, limpiarDocente, resumenCargas, sustitucionesDe, sustituidosPor, usuarioDocenteDe,
  type EstadoEscenaris, type RolDocente, type Sustitucion,
} from '@garona/reglas-escenarios';
import { useDatos } from '../../datos';
import { fuente } from '../../fuente';
import { mensajeError, type CuentaDocente } from '../../fuente/tipos';
import { Avatar, Boton, Campo, Etiqueta, Modal, Segmentado, Selector, Vacio } from '../../ui';
import { CabeceraConsola } from './Consola';
import { HojaImportarDocentes } from './ImportarDocents';

/*
 * Consòla › Professorat. La administración (rol admin) da de alta, cambia nombre y rol, da de baja y genera el
 * código de activación de un solo uso (primer acceso o PIN olvidado: el PIN anterior deja de valer). La
 * dirección ve la lista; el servidor rechaza cualquier cambio de cuentas que no venga de la administración.
 * «Baixa temporau» (dirección y administración, ADR 0013): sustituto (cuenta existente o, solo la
 * administración, una nueva con su código en el mismo paso), inicio y fin prevista; «Fin dera baixa».
 */

export const ROLES: Record<RolDocente, string> = { mestre: 'Mèstre', direccio: 'Direccion', admin: 'Administracion' };
const opcionesRol = (Object.keys(ROLES) as RolDocente[]).map(r => ({ v: r, t: ROLES[r] }));
/** «Mèstra Aura Sèrra» → «aura.serra» (regla del paquete: la misma que propone la importación). */
export const usuarioDe = usuarioDocenteDe;

function EstadoAcceso({ d }: { d: CuentaDocente }) {
  if (!d.actiu) return <Etiqueta>De baixa</Etiqueta>;
  if (d.blocatFins) return <Etiqueta tono="error">Blocat</Etiqueta>;
  if (d.acces === 'actiu') return <Etiqueta tono="ok">Actiu</Etiqueta>;
  if (d.acces === 'codi') return <Etiqueta tono="avis">Còdi pendent</Etiqueta>;
  return <Etiqueta>Sense accès</Etiqueta>;
}

/** Etiqueta de baja o sustitución de hoy (lista del profesorado, tutorías y escenarios). */
export function EtiquetaBaja({ s, id }: { s: EstadoEscenaris; id: string }) {
  if (bajaVigente(s, id)) return <Etiqueta tono="avis">De baixa</Etiqueta>;
  if (sustituidosPor(s, id).length) return <Etiqueta tono="info">Substitucion</Etiqueta>;
  return null;
}
/** «substitut: Mèstra Elna enquia 15/03» / «substituís a Mèstra Aura» */
export function lineaBaja(s: EstadoEscenaris, id: string): string {
  const b = bajaVigente(s, id);
  if (b) return `substitut: ${docente(s, b.sustitutoId)?.nombre ?? '—'}${b.finPrevista ? ` enquia ${fechaCorta(b.finPrevista).slice(0, 5)}` : ''}`;
  const t = sustituidosPor(s, id);
  return t.length ? `substituís a ${t.map(x => docente(s, x)?.nombre ?? '—').join(', ')}` : '';
}

export function VistaConsolaProfessorat() {
  const { estado, yo, avisar, recargar } = useDatos();
  const admin = yo.rol === 'admin';
  const direccion = esDireccion(yo);
  const [lista, setLista] = useState<CuentaDocente[] | null>(null);
  const [hoja, setHoja] = useState<{ d: CuentaDocente | null } | null>(null);
  const [baja, setBaja] = useState<CuentaDocente | null>(null);
  const [codigo, setCodigo] = useState<{ nom: string; codi: string } | null>(null);
  const [importar, setImportar] = useState(false);
  const cargar = useCallback(() => fuente.docentes().then(setLista).catch(e => avisar('error', mensajeError(e))), [avisar]);
  useEffect(() => { if (admin) void cargar(); }, [admin, cargar]);
  const tutorDe = (id: string) => estado.clases.filter(c => c.tutorId === id).map(c => c.nombre);
  const lineas: CuentaDocente[] = admin ? lista ?? [] : estado.docentes.map(d => ({ id: d.id, nom: d.nombre, usuari: '', rol: d.rol, actiu: true, acces: 'actiu', intents: 0, blocatFins: null }));
  const generar = async (d: { id: string; nom: string }) => {
    try {
      const c = await fuente.codigo(d.id);
      setHoja(null);
      setCodigo({ nom: d.nom, codi: c.codi });
      void cargar();
    } catch (e) { avisar('error', mensajeError(e)); }
  };
  return (
    <div className="space-y-3">
      <CabeceraConsola titulo="Professorat" icono={<UserCog />} subtitulo="Compdes, ròtles e accès (usatgèr + PIN de 4 chifres)." />
      {admin ? (
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Boton variante="accio" onClick={() => setHoja({ d: null })}><UserPlus size={18} /> Nau docent</Boton>
          <Boton variante="secundario" onClick={() => setImportar(true)}><FileUp size={18} /> Importar</Boton>
        </div>
      )
        : <p className="rounded-2xl bg-fons p-3 text-sm text-suau">Sonque era administracion gestione es compdes (altes, ròtles, còdis e PIN).</p>}
      {admin && !lista ? <p className="text-sm text-suau" role="status">Cargant…</p> : !lineas.length ? <Vacio>Cap de docent.</Vacio> : (
        <ul className="divide-y-2 divide-linha overflow-hidden rounded-3xl border-2 border-linha bg-superficie" aria-label="Professorat">
          {lineas.map(d => {
            const tut = tutorDe(d.id);
            const contenido = (
              <>
                <Avatar nombre={d.nom} className={d.actiu ? '' : 'opacity-50'} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-extrabold ${d.actiu ? '' : 'text-suau'}`}>{d.nom}</span>
                  <span className="block truncate text-xs font-semibold text-suau">{[d.usuari, ROLES[d.rol], tut.length ? `tutor de ${tut.join(', ')}` : ''].filter(Boolean).join(' · ')}</span>
                  {d.actiu && lineaBaja(estado, d.id) && <span className="block truncate text-xs font-bold text-info">{lineaBaja(estado, d.id)}</span>}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {d.actiu && <EtiquetaBaja s={estado} id={d.id} />}
                  {admin && <EstadoAcceso d={d} />}
                </span>
              </>
            );
            return (
              <li key={d.id}>
                {direccion ? (
                  <button type="button" onClick={() => setHoja({ d })} aria-label={`${d.nom} · ${ROLES[d.rol]}`} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-fons/60">{contenido}</button>
                ) : <div className="flex min-h-14 items-center gap-3 px-3 py-2">{contenido}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {importar && <HojaImportarDocentes cerrar={() => setImportar(false)} alCambiar={async () => { await cargar(); await recargar(); }} />}
      {hoja && <HojaDocente d={hoja.d} admin={admin} cerrar={() => setHoja(null)} generar={generar} alCambiar={async () => { await cargar(); await recargar(); }}
        abrirBaja={d => { setHoja(null); setBaja(d); }} />}
      {baja && <HojaBaja titular={baja} admin={admin} cerrar={() => setBaja(null)}
        alCodigo={(nom, codi) => { setBaja(null); setCodigo({ nom, codi }); void cargar(); }} />}
      {codigo && (
        <Modal titulo={`Còdi d’accès · ${codigo.nom}`} onCerrar={() => setCodigo(null)}>
          <p className="rounded-3xl bg-sorelh-suau py-4 text-center font-mono text-4xl font-black tracking-[.3em]" data-testid="codi-acces">{codigo.codi}</p>
          <p className="mt-3 text-sm text-suau">Balha-li aguest còdi en persona. Ei d’un solet usatge e cadufe en 72 h: damb eth sòn usatgèr e aguest còdi, entre en «Prumèr accès» e trie un PIN nau. Eth PIN anterior ja non vau e es sessions dubèrtes se barren. Non se tornarà a mostrar.</p>
          <Boton className="mt-4 w-full" onClick={() => setCodigo(null)}>D’acòrd</Boton>
        </Modal>
      )}
    </div>
  );
}

function HojaDocente({ d, admin, cerrar, generar, alCambiar, abrirBaja }: {
  d: CuentaDocente | null; admin: boolean; cerrar: () => void; generar: (d: { id: string; nom: string }) => Promise<void>; alCambiar: () => Promise<void>;
  abrirBaja: (d: CuentaDocente) => void;
}) {
  const { avisar } = useDatos();
  const [nom, setNom] = useState(d?.nom ?? '');
  const [usuari, setUsuari] = useState(d?.usuari ?? '');
  const [tocado, setTocado] = useState(!!d);
  const [rol, setRol] = useState<RolDocente>(d?.rol ?? 'mestre');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const u = tocado ? usuari : usuarioDe(nom);
  const hacer = async (f: () => Promise<unknown>, ok: string, cerrarDespues = true) => {
    setOcupado(true); setError('');
    try { await f(); avisar('ok', ok); await alCambiar(); if (cerrarDespues) cerrar(); } catch (e) { setError(mensajeError(e)); }
    setOcupado(false);
  };
  const guardar = async () => {
    const l = limpiarDocente({ nombre: nom, usuario: u, rol });
    if (!l.ok) return setError(l.mensaje);
    if (d) return hacer(() => fuente.editarDocente(d.id, l.datos.nombre, l.datos.rol), 'Cambis sauvadi.');
    // Alta: crear y dar ya el código de activación (un toque menos).
    setOcupado(true); setError('');
    try {
      await fuente.altaDocente(l.datos.nombre, l.datos.usuario, l.datos.rol);
      await alCambiar();
      const nuevo = (await fuente.docentes()).find(x => x.usuari === l.datos.usuario);
      if (nuevo) await generar({ id: nuevo.id, nom: nuevo.nom }); else cerrar();
    } catch (e) { setError(mensajeError(e)); }
    setOcupado(false);
  };
  return (
    <Modal titulo={d ? d.nom : 'Nau docent'} onCerrar={cerrar}>
      {d?.actiu && <SeccionBaja d={d} abrirBaja={() => abrirBaja(d)} />}
      {admin && <form className="space-y-3" onSubmit={e => { e.preventDefault(); void guardar(); }}>
        <Campo etiqueta="Nòm" value={nom} onChange={e => { setNom(e.target.value); setError(''); }} autoComplete="off" />
        <Campo etiqueta="Usatgèr" value={u} disabled={!!d} autoCapitalize="none" spellCheck={false} autoComplete="off" placeholder="nòm.cognòm"
          onChange={e => { setTocado(true); setUsuari(e.target.value); setError(''); }} />
        {d && <p className="-mt-2 text-xs text-suau">Er usatgèr non cambie (ei eth sòn accès).</p>}
        <Selector etiqueta="Ròtle" valor={rol} onCambio={setRol} opciones={opcionesRol} />
        <p className="text-xs text-suau">Mèstre: avalore es sòns scenaris e era sua tutoria. Direccion: tanben era consòla. Administracion: tanben es compdes.</p>
        {error && <p role="alert" className="rounded-2xl bg-error-suau p-3 text-sm font-bold text-error">{error}</p>}
        <Boton type="submit" variante="accio" className="w-full" disabled={ocupado || !nom.trim() || !u}>{d ? 'Sauvar' : 'Crear e generar còdi d’accès'}</Boton>
      </form>}
      {admin && d && (
        <div className="mt-4 space-y-2 border-t-2 border-linha pt-4">
          <p className="flex items-center gap-2 text-sm font-bold">Accès: <EstadoAcceso d={d} />{d.intents > 0 && <span className="text-xs text-suau">{d.intents} intents</span>}</p>
          {d.actiu && (
            <Boton variante="secundario" className="w-full" disabled={ocupado} onClick={() => void generar(d)}>
              <KeyRound size={16} /> {d.acces === 'actiu' ? 'Restablir eth PIN (còdi nau)' : 'Còdi d’accès'}
            </Boton>
          )}
          {d.blocatFins && <Boton variante="secundario" className="w-full" disabled={ocupado} onClick={() => void hacer(() => fuente.desbloquear(d.id), 'Compde desblocat.', false)}><LockOpen size={16} /> Desblocar</Boton>}
          <Boton variante="secundario" className={`w-full ${d.actiu ? 'text-error' : ''}`} disabled={ocupado}
            onClick={() => void hacer(() => fuente.activarDocente(d.id, !d.actiu), d.actiu ? `${d.nom} de baixa: ja non pòt entrar.` : `${d.nom} torne a èster actiu: genère-li un còdi d’accès.`)}>
            {d.actiu ? <><UserMinus size={16} /> Dar de baixa</> : <><Undo2 size={16} /> Tornar a dar d’alta</>}
          </Boton>
        </div>
      )}
    </Modal>
  );
}

const ESTADO_BAJA = { vigente: ['Ara', 'avis'], programada: ['Programada', 'info'], acabada: ['Acabada', 'neutro'] } as const;

/** Bajas del docente (vigente, programada e historial) y sus sustituciones; «Baixa temporau» y «Fin dera baixa». */
function SeccionBaja({ d, abrirBaja }: { d: CuentaDocente; abrirBaja: () => void }) {
  const { estado, ejecutar, avisar } = useDatos();
  const [fin, setFin] = useState<Sustitucion | null>(null);
  const todas = sustitucionesDe(estado, d.id);
  const abierta = todas.find(x => x.titularId === d.id && estadoSustitucion(x, estado.hoy) !== 'acabada');
  const nombre = (id: string) => docente(estado, id)?.nombre ?? '—';
  const acabar = async (x: Sustitucion) => {
    const r = await ejecutar({ t: 'finBaja', id: x.id });
    setFin(null);
    if (r.ok) avisar('ok', `${nombre(x.titularId)} torne a auer es sues tasques.`);
  };
  return (
    <section aria-label="Baixa temporau" className="mb-4 space-y-2 border-b-2 border-linha pb-4">
      {todas.length > 0 && (
        <ul className="space-y-2">
          {todas.map(x => {
            const e = estadoSustitucion(x, estado.hoy);
            const titular = x.titularId === d.id;
            return (
              <li key={x.id} className={`rounded-2xl border-2 p-3 text-sm ${e === 'acabada' ? 'border-linha text-suau' : 'border-info/30 bg-info-suau/60'}`}>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 font-extrabold">{titular ? `Baixa · substitut: ${nombre(x.sustitutoId)}` : `Substitucion de ${nombre(x.titularId)}`}</span>
                  <Etiqueta tono={ESTADO_BAJA[e][1]}>{ESTADO_BAJA[e][0]}</Etiqueta>
                </div>
                <p className="mt-0.5 text-xs font-semibold">
                  Dempús {fechaCorta(x.inicio)}{x.fin ? ` · acabada eth ${fechaCorta(x.fin)}` : x.finPrevista ? ` · enquia ${fechaCorta(x.finPrevista)} (prevista)` : ' · sense data de fin'}
                </p>
                {titular && e !== 'acabada' && fin?.id !== x.id && (
                  <Boton variante="secundario" className="mt-2 w-full" onClick={() => setFin(x)}>{e === 'vigente' ? 'Fin dera baixa' : 'Anullar era baixa'}</Boton>
                )}
                {fin?.id === x.id && (
                  <div className="mt-2 space-y-2 rounded-2xl bg-superficie p-3 text-tinta" role="group" aria-label="Confirmar era fin dera baixa">
                    <p className="text-xs font-semibold">{nombre(x.titularId)} torne a auer uèi es sues tasques. Çò qu’a hèt {nombre(x.sustitutoId)} se guarde, damb eth sòn nòm.</p>
                    <div className="grid grid-cols-2 gap-2">
                      <Boton variante="secundario" onClick={() => setFin(null)}>Tornar</Boton>
                      <Boton variante="accio" onClick={() => void acabar(x)}>{e === 'vigente' ? 'Confirmar era fin' : 'Anullar-la'}</Boton>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!abierta && <Boton variante="secundario" className="w-full" onClick={abrirBaja}><CalendarClock size={16} /> Baixa temporau</Boton>}
    </section>
  );
}

/** «Baixa temporau»: sustituto (existente o nuevo, este solo la administración), inicio y fin prevista. */
function HojaBaja({ titular, admin, cerrar, alCodigo }: {
  titular: CuentaDocente; admin: boolean; cerrar: () => void; alCodigo: (nom: string, codi: string) => void;
}) {
  const { estado, ejecutar, avisar, recargar } = useDatos();
  const hoy = estado.hoy ?? new Date().toISOString().slice(0, 10);
  const [modo, setModo] = useState<'existent' | 'nau'>('existent');
  const candidatos = estado.docentes.filter(x => x.id !== titular.id).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const [sustitutoId, setSustitutoId] = useState('');
  const [nom, setNom] = useState('');
  const [usuari, setUsuari] = useState('');
  const [tocado, setTocado] = useState(false);
  const [inicio, setInicio] = useState(hoy);
  const [finPrevista, setFinPrevista] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const u = tocado ? usuari : usuarioDe(nom);
  const listo = modo === 'existent' ? !!sustitutoId : !!nom.trim() && !!u;
  const enviar = async () => {
    setError('');
    setOcupado(true);
    try {
      if (modo === 'existent') {
        const r = await ejecutar({ t: 'baja', titularId: titular.id, sustitutoId, inicio, finPrevista: finPrevista || null }, { silencio: true });
        if (!r.ok) { setError(r.mensaje); return; }
        avisar('ok', `Baixa de ${titular.nom}: ${docente(estado, sustitutoId)?.nombre ?? ''} ne hè era substitucion.`);
        cerrar();
      } else {
        const l = limpiarDocente({ nombre: nom, usuario: u, rol: 'mestre' });
        if (!l.ok) { setError(l.mensaje); return; }
        const r = await fuente.bajaConSustitutoNuevo({ titularId: titular.id, nom: l.datos.nombre, usuari: l.datos.usuario, inicio, finPrevista: finPrevista || null });
        await recargar();
        alCodigo(l.datos.nombre, r.codi);
      }
    } catch (e) { setError(mensajeError(e)); } finally { setOcupado(false); }
  };
  return (
    <Modal titulo={`Baixa temporau · ${titular.nom}`} onCerrar={cerrar}>
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); void enviar(); }}>
        <p className="rounded-2xl bg-info-suau p-3 text-sm font-semibold text-info">
          Mentre dure, eth substitut a totes es sues tasques: <b>{resumenCargas(estado, titular.id)}</b>. {titular.nom} conserve eth compde, mès sonque consulta.
        </p>
        <Segmentado etiqueta="Tipe de substitut" valor={modo} onCambio={v => { setModo(v); setError(''); }}
          opciones={[{ v: 'existent', t: 'Docent qu’existís' }, { v: 'nau', t: 'Nau docent', disabled: !admin }]} />
        {modo === 'existent' ? (
          <Selector etiqueta="Substitut" valor={sustitutoId} onCambio={v => { setSustitutoId(v); setError(''); }}
            opciones={[{ v: '', t: '— tria —' }, ...candidatos.map(x => ({ v: x.id, t: x.nombre + (sustituidosPor(estado, x.id).length ? ' (ja substituís)' : '') }))]} />
        ) : (
          <div className="space-y-2">
            <Campo etiqueta="Nòm" value={nom} autoComplete="off" onChange={e => { setNom(e.target.value); setError(''); }} />
            <Campo etiqueta="Usatgèr" value={u} autoCapitalize="none" spellCheck={false} autoComplete="off" placeholder="nòm.cognòm"
              onChange={e => { setTocado(true); setUsuari(e.target.value); setError(''); }} />
            <p className="text-xs text-suau">Se cree eth compde (mèstre) e eth sòn còdi d’accès en madeish pas.</p>
          </div>
        )}
        {!admin && <p className="-mt-1 text-xs text-suau">Un compde nau sonque lo cree era administracion.</p>}
        <div className="grid grid-cols-2 gap-2">
          <Campo etiqueta="Començament" type="date" value={inicio} required onChange={e => { setInicio(e.target.value); setError(''); }} />
          <Campo etiqueta="Fin prevista (opcionau)" type="date" value={finPrevista} min={inicio} onChange={e => { setFinPrevista(e.target.value); setError(''); }} />
        </div>
        <p className="text-xs text-suau">Damb data de fin, era baixa s’acabe soleta eth dia dempús. A «Fin dera baixa» tot torne ath titular; çò qu’a hèt eth substitut se guarde damb eth sòn nòm.</p>
        {error && <p role="alert" className="rounded-2xl bg-error-suau p-3 text-sm font-bold text-error">{error}</p>}
        <Boton type="submit" variante="accio" className="w-full" disabled={ocupado || !listo || !inicio}>
          {modo === 'nau' ? 'Crear substitut e començar era baixa' : 'Començar era baixa'}
        </Boton>
      </form>
    </Modal>
  );
}
