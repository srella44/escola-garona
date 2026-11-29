import { useState } from 'react';
import { ShieldAlert, UserX } from 'lucide-react';
import { CUPO, eligeElAlumno } from '@garona/reglas-escenarios';
import { ALUMNOS, CLASES, ESCENARIOS, TRIMESTRES, type Docente } from '../demo/datos';
import { useDemo } from '../demo/store';
import { eleccionDe, escenario, marcarNoRealizado, ocupadas, participacionDe, realizado, registrarEleccion } from '../demo/logica';
import { Boton, Etiqueta, Modal, Ocupacion, Selector, Tarjeta } from '../ui';

/** Registro de elecciones por clase y turno (tutor o dirección). */
export function VistaElecciones({ yo }: { yo: Docente }) {
  const { estado, set, enlace, avisar } = useDemo();
  const esAdmin = yo.rol === 'admin';
  const misClases = esAdmin ? CLASES : CLASES.filter(c => c.tutorId === yo.id);
  const [claseId, setClaseId] = useState(misClases[0]?.id ?? '');
  const [turnoId, setTurnoId] = useState(estado.turnos.at(-1)?.id ?? '');
  const [excepcion, setExcepcion] = useState<{ alumnoId: string; escenarioId: string } | null>(null);
  const [motivo, setMotivo] = useState('');

  if (!misClases.length) return <Tarjeta><p className="text-suau">No ès tutor de cap de classa. Era assignacion de scenaris la hè eth tutor o era direccion.</p></Tarjeta>;
  const clase = CLASES.find(c => c.id === claseId)!;
  const turno = estado.turnos.find(t => t.id === turnoId)!;
  const alumnos = ALUMNOS.filter(a => a.claseId === claseId);

  const guardar = (alumnoId: string, escenarioId: string, plazaExcepcional = false, m?: string) => {
    const r = registrarEleccion(estado, { rol: esAdmin ? 'admin' : 'tutor', actor: yo.nombre, alumnoId, escenarioId,
      trimestreId: turno.trimestreId, turno: turno.numero, plazaExcepcional, motivo: m }, enlace);
    if (!r.ok) {
      // Cupo lleno: ofrecer la excepción que corresponda al rol.
      if (!plazaExcepcional && r.mensaje.startsWith('COMPLÈT')) { setMotivo(''); return setExcepcion({ alumnoId, escenarioId }); }
      return avisar('error', r.mensaje);
    }
    set(r.estado);
    setExcepcion(null);
    avisar('ok', r.tipo === 'normal' ? 'Eleccion enregistrada.' : r.tipo === 'cuarta' ? '4a plaça autorizada.' : r.tipo === 'administracion' ? 'Plaça excepcionau enregistrada.' : 'Sense cambis.');
  };

  const absent = (alumnoId: string) => {
    const r = marcarNoRealizado(estado, yo.nombre, alumnoId, turno.trimestreId, turno.numero);
    if (!r.ok) return avisar('error', r.mensaje);
    set(r.estado);
    avisar('ok', 'Torn mercat coma non realizat (ABSENT).');
  };

  const ocup = (escId: string) => ocupadas(estado, claseId, escId, turno.trimestreId, turno.numero);
  const nExc = excepcion ? ocup(excepcion.escenarioId) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Selector etiqueta="Classa" valor={claseId} onCambio={setClaseId} opciones={misClases.map(c => ({ v: c.id, t: c.nombre }))} />
        <Selector etiqueta="Torn" valor={turnoId} onCambio={setTurnoId}
          opciones={estado.turnos.map(t => ({ v: t.id, t: `${TRIMESTRES.find(x => x.id === t.trimestreId)?.nombre} · ${t.nombre}${t.abierto ? ' (obèrt)' : ''}` }))} />
        <p className="pb-2 text-xs text-suau">{eligeElAlumno(clase.nivel) ? 'En aguest nivèu trie er alumne; tu pòs corregir.' : 'En aguest nivèu enregistre era eleccion eth tutor.'}</p>
      </div>

      <Tarjeta>
        <h3 className="mb-3 text-sm font-bold text-suau">Ocupacion de {clase.nombre} · {turno.nombre}</h3>
        <div className="flex flex-wrap gap-2">
          {ESCENARIOS.map(e => (
            <span key={e.id} className="flex items-center gap-2 rounded-xl bg-fons px-3 py-2 text-sm">
              <span aria-hidden>{e.emoji}</span>{e.nombre}<Ocupacion n={ocup(e.id)} />
            </span>
          ))}
        </div>
      </Tarjeta>

      <Tarjeta className="p-0">
        <ul className="divide-y divide-linha">
          {alumnos.map(a => {
            const el = eleccionDe(estado, a.id, turno.trimestreId, turno.numero);
            const part = participacionDe(estado, a.id, turno.trimestreId, turno.numero);
            const empezada = !!part && (part.estado !== 'Pendent' || Object.keys(part.notas).length > 0);
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-36 flex-1">
                  <p className="font-semibold">{a.nombre}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {el?.estado === 'ABSENT' && <Etiqueta tono="neutro">ABSENT · non realizat</Etiqueta>}
                    {el && el.estado !== 'ABSENT' && <Etiqueta tono={el.estado === 'Enlaçada' ? 'ok' : 'neutro'}>{el.estado}{el.origen === 'Alumne' ? ' · alumne' : ''}</Etiqueta>}
                    {el?.excepcion && <Etiqueta tono="avis">{el.excepcion.tipo === 'cuarta' ? '4a plaça' : 'excepcion direccion'}</Etiqueta>}
                    {empezada && <Etiqueta tono="avis">avaloracion començada</Etiqueta>}
                  </div>
                </div>
                <select disabled={empezada} value={el?.escenarioId ?? ''} onChange={ev => ev.target.value && guardar(a.id, ev.target.value)}
                  className="min-h-11 w-full rounded-xl bg-superficie px-3 text-sm ring-1 ring-linha sm:w-64 disabled:bg-fons">
                  <option value="">— Trigar scenari —</option>
                  {ESCENARIOS.map(e => {
                    const hecho = e.id !== el?.escenarioId && realizado(estado, a.id, e.id, { trimestreId: turno.trimestreId, turno: turno.numero });
                    const n = ocup(e.id);
                    return <option key={e.id} value={e.id} disabled={hecho}>
                      {e.nombre} · {n}/{CUPO}{hecho ? ' · JA REALIZAT' : n >= CUPO && e.id !== el?.escenarioId ? ' · COMPLÈT' : ''}
                    </option>;
                  })}
                </select>
                <Boton variante="suave" disabled={empezada || el?.estado === 'ABSENT'} onClick={() => absent(a.id)} title="Torn non realizat (alumne incorporat a mieg cors)">
                  <UserX size={16} /> ABSENT
                </Boton>
              </li>
            );
          })}
        </ul>
      </Tarjeta>

      {excepcion && (
        <Modal titulo="Scenari complèt" onCerrar={() => setExcepcion(null)}>
          <p className="text-sm">
            <b>{escenario(excepcion.escenarioId)?.nombre}</b> ja a {nExc}/{CUPO} alumnes de {clase.nombre} en aguest torn.
          </p>
          {esAdmin ? (
            <>
              <p className="mt-2 text-sm text-suau">Coma direccion pòs autorizar ua plaça excepcionau ({nExc + 1}/{CUPO}). Quedarà enregistrada damb eth motiu.</p>
              <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={3} placeholder="Motiu dera excepcion (obligatòri)"
                className="mt-3 w-full rounded-xl p-3 text-sm ring-1 ring-linha" />
            </>
          ) : nExc === CUPO ? (
            <p className="mt-2 text-sm text-suau">Coma tutor pòs autorizar <b>ua 4a plaça</b>. Sonque ua classa de cada nivèu la pòt utilizar en aguest scenari e torn.</p>
          ) : (
            <p className="mt-2 flex gap-2 text-sm text-error"><ShieldAlert size={18} /> Ja i a ua 4a plaça. Sonque era direccion pòt autorizar-ne mès.</p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Boton variante="secundario" onClick={() => setExcepcion(null)}>Tornar</Boton>
            {(esAdmin || nExc === CUPO) && (
              <Boton disabled={esAdmin && !motivo.trim()} onClick={() => guardar(excepcion.alumnoId, excepcion.escenarioId, true, motivo)}>
                {esAdmin ? 'Autorizar excepcion' : 'Autorizar 4a plaça'}
              </Boton>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
