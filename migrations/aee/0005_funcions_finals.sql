-- AEE · funciones que faltaban respecto a Zite (2026-11-30). Solo añade columnas y triggers: no toca datos.
--  1. «Deishar saldat»: motivo del cierre de un cargo (el estado ya existía en `conceptes.saldat`).
--  2. Descripción de las actividades.
--  3. «Nau cors»: una temporada preparada se puede descartar. Queda en `temporades` marcada como
--     descartada (sus documentos no se borran nunca) y la app la ignora; nunca puede pasar a activa.

ALTER TABLE conceptes ADD COLUMN saldat_motiu TEXT NOT NULL DEFAULT '' CHECK (length(saldat_motiu) <= 300);

ALTER TABLE activitats ADD COLUMN descripcio TEXT NOT NULL DEFAULT '' CHECK (length(descripcio) <= 2000);

ALTER TABLE temporades ADD COLUMN descartada INTEGER NOT NULL DEFAULT 0 CHECK (descartada IN (0, 1));

CREATE TRIGGER temporades_descartada_no_activa BEFORE UPDATE OF estat ON temporades
WHEN NEW.estat = 'Activa' AND NEW.descartada = 1
BEGIN SELECT RAISE(ABORT, 'temporades: ua temporada descartada non se pòt activar'); END;

CREATE TRIGGER temporades_activa_no_descartar BEFORE UPDATE OF descartada ON temporades
WHEN NEW.descartada = 1 AND NEW.estat = 'Activa'
BEGIN SELECT RAISE(ABORT, 'temporades: era temporada activa non se pòt descartar'); END;

CREATE TRIGGER preparacio_no_descartada BEFORE INSERT ON preparacio_temporada
WHEN (SELECT descartada FROM temporades WHERE id = NEW.temporada_id) = 1
BEGIN SELECT RAISE(ABORT, 'preparacio: era temporada ei descartada'); END;
