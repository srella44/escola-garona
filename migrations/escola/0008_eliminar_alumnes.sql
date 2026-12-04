-- Scenaris · eliminar definitivamente un alumno de baja con todos sus datos (Consòla › Alumnat › Baixes).
-- La app lo hace en un solo lote (D1: todo o nada): marca al alumno (`esborrant = 1`, solo si está de baja),
-- borra notas, evaluaciones, elecciones, versiones del texto, informes, ajustes, sesiones y matrículas, y al
-- final el alumno. Las protecciones de siempre (versiones de solo añadir, evaluación con datos, trimestre
-- barrado) siguen igual para todo lo demás: solo se levantan para las filas de un alumno marcado.
-- Compatible hacia atrás: una columna con valor por defecto y los mismos triggers con una condición más; la
-- versión anterior de la app no escribe `esborrant` ni borra alumnos.

ALTER TABLE alumnes ADD COLUMN esborrant INTEGER NOT NULL DEFAULT 0 CHECK (esborrant IN (0, 1));

-- Solo se marca (y se elimina) a un alumno de baja; un alumno activo no se elimina nunca.
CREATE TRIGGER alumnes_esborrant_actiu BEFORE UPDATE OF esborrant, actiu ON alumnes
WHEN NEW.esborrant = 1 AND NEW.actiu = 1
BEGIN SELECT RAISE(ABORT, 'alumne: sonque se pòt eliminar un alumne de baixa'); END;
CREATE TRIGGER alumnes_esborrar BEFORE DELETE ON alumnes
WHEN OLD.actiu = 1 OR OLD.esborrant = 0
BEGIN SELECT RAISE(ABORT, 'alumne: sonque se pòt eliminar un alumne de baixa'); END;

DROP TRIGGER notes_barrada_esborrar;
CREATE TRIGGER notes_barrada_esborrar BEFORE DELETE ON notes
WHEN (SELECT estat FROM participacions WHERE id = OLD.participacio_id) IN ('Acabada', 'ABSENT')
  AND coalesce((SELECT a.esborrant FROM participacions p JOIN alumnes a ON a.id = p.alumne_id WHERE p.id = OLD.participacio_id), 0) = 0
BEGIN SELECT RAISE(ABORT, 'avaloracio barrada'); END;

DROP TRIGGER participacions_damb_notes;
CREATE TRIGGER participacions_damb_notes BEFORE DELETE ON participacions
WHEN (EXISTS (SELECT 1 FROM notes WHERE participacio_id = OLD.id) OR OLD.estat <> 'Pendent')
  AND coalesce((SELECT esborrant FROM alumnes WHERE id = OLD.alumne_id), 0) = 0
BEGIN SELECT RAISE(ABORT, 'avaloracio damb donades'); END;

DROP TRIGGER versions_text_no_esborrar;
CREATE TRIGGER versions_text_no_esborrar BEFORE DELETE ON versions_text
WHEN coalesce((SELECT esborrant FROM alumnes WHERE id = OLD.alumne_id), 0) = 0
BEGIN SELECT RAISE(ABORT, 'versions: sonque se pòt apondre'); END;

DROP TRIGGER eleccions_barrat_d;
CREATE TRIGGER eleccions_barrat_d BEFORE DELETE ON eleccions
WHEN (SELECT estat FROM trimestres WHERE id = OLD.trimestre_id) = 'Barrat'
  AND coalesce((SELECT esborrant FROM alumnes WHERE id = OLD.alumne_id), 0) = 0
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;
