import { useCallback, useEffect, useState } from 'react';
import { KeyRound, LockOpen, Undo2, UserCog, UserMinus, UserPlus } from 'lucide-react';
import { limpiarDocente, type RolDocente } from '@garona/reglas-escenarios';
import { useDatos } from '../../datos';
import { fuente } from '../../fuente';
import { mensajeError, type CuentaDocente } from '../../fuente/tipos';
import { Avatar, Boton, Campo, Etiqueta, Modal, Selector, Vacio } from '../../ui';
import { CabeceraConsola } from './Consola';

/*
 * Consòla › Professorat. La administración (rol admin) da de alta, cambia nombre y rol, da de baja y genera el
 * código de activación de un solo uso (primer acceso o PIN olvidado: el PIN anterior deja de valer). La
 * dirección ve la lista; el servidor rechaza cualquier cambio que no venga de la administración.
 */

export const ROLES: Record<RolDocente, string> = { mestre: 'Mèstre', direccio: 'Direccion', admin: 'Administracion' };
const opcionesRol = (Object.keys(ROLES) as RolDocente[]).map(r => ({ v: r, t: ROLES[r] }));
/** «Mèstra Aura Sèrra» → «aura.serra» */
const usuarioDe = (nom: string) => {
  const p = nom.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/)
    .filter(x => x && !['mestre', 'mestra', 'senher', 'senhora'].includes(x));
  return p.length ? (p.length > 1 ? `${p[0]}.${p[1]}` : p[0]) : '';
};

function EstadoAcceso({ d }: { d: CuentaDocente }) {
  if (!d.actiu) return <Etiqueta>De baixa</Etiqueta>;
  if (d.blocatFins) return <Etiqueta tono="error">Blocat</Etiqueta>;
  if (d.acces === 'actiu') return <Etiqueta tono="ok">Actiu</Etiqueta>;
  if (d.acces === 'codi') return <Etiqueta tono="avis">Còdi pendent</Etiqueta>;
  return <Etiqueta>Sense accès</Etiqueta>;
}

export function VistaConsolaProfessorat() {
  const { estado, yo, avisar, recargar } = useDatos();
  const admin = yo.rol === 'admin';
  const [lista, setLista] = useState<CuentaDocente[] | null>(null);
  const [hoja, setHoja] = useState<{ d: CuentaDocente | null } | null>(null);
  const [codigo, setCodigo] = useState<{ nom: string; codi: string } | null>(null);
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
      {admin ? <Boton variante="accio" className="w-full sm:w-auto" onClick={() => setHoja({ d: null })}><UserPlus size={18} /> Nau docent</Boton>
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
                </span>
                {admin && <EstadoAcceso d={d} />}
              </>
            );
            return (
              <li key={d.id}>
                {admin ? (
                  <button type="button" onClick={() => setHoja({ d })} aria-label={`${d.nom} · ${ROLES[d.rol]}`} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-fons/60">{contenido}</button>
                ) : <div className="flex min-h-14 items-center gap-3 px-3 py-2">{contenido}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {hoja && <HojaDocente d={hoja.d} cerrar={() => setHoja(null)} generar={generar} alCambiar={async () => { await cargar(); await recargar(); }} />}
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

function HojaDocente({ d, cerrar, generar, alCambiar }: {
  d: CuentaDocente | null; cerrar: () => void; generar: (d: { id: string; nom: string }) => Promise<void>; alCambiar: () => Promise<void>;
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
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); void guardar(); }}>
        <Campo etiqueta="Nòm" value={nom} onChange={e => { setNom(e.target.value); setError(''); }} autoComplete="off" />
        <Campo etiqueta="Usatgèr" value={u} disabled={!!d} autoCapitalize="none" spellCheck={false} autoComplete="off" placeholder="nòm.cognòm"
          onChange={e => { setTocado(true); setUsuari(e.target.value); setError(''); }} />
        {d && <p className="-mt-2 text-xs text-suau">Er usatgèr non cambie (ei eth sòn accès).</p>}
        <Selector etiqueta="Ròtle" valor={rol} onCambio={setRol} opciones={opcionesRol} />
        <p className="text-xs text-suau">Mèstre: avalore es sòns scenaris e era sua tutoria. Direccion: tanben era consòla. Administracion: tanben es compdes.</p>
        {error && <p role="alert" className="rounded-2xl bg-error-suau p-3 text-sm font-bold text-error">{error}</p>}
        <Boton type="submit" variante="accio" className="w-full" disabled={ocupado || !nom.trim() || !u}>{d ? 'Sauvar' : 'Crear e generar còdi d’accès'}</Boton>
      </form>
      {d && (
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
