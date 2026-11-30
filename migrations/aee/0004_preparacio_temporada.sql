-- AEE · «Nau cors»: temporada siguiente preparada (en `temporades` con estat 'Arxivada') y su plan.
-- Nada de la temporada activa cambia hasta «Activar» (un solo lote): actividades que siguen, sus
-- tarifas familiares nuevas, asignaciones de monitores que continúan y la configuración (cuota, pack).
-- Como mucho UNA temporada preparada a la vez (`unica`).

CREATE TABLE preparacio_temporada (
  temporada_id TEXT PRIMARY KEY REFERENCES temporades (id),
  unica INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK (unica = 1),
  -- PlanTemporada de @garona/reglas-aee: {config, actividades: [{actividadId, mantener, tarifas, asignaciones}]}.
  pla TEXT NOT NULL CHECK (json_valid(pla) AND json_type(pla) = 'object'),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

-- La activa no se puede «preparar».
CREATE TRIGGER preparacio_no_activa BEFORE INSERT ON preparacio_temporada
WHEN (SELECT estat FROM temporades WHERE id = NEW.temporada_id) = 'Activa'
BEGIN SELECT RAISE(ABORT, 'preparacio: era temporada ja ei activa'); END;
