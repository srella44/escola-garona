-- Scenaris · bajas temporales del profesorado con sustituto (ADR 0013). Las reglas viven en
-- packages/reglas-escenarios (efectivo.ts, sustituciones.ts): mientras una baja está vigente, el sustituto
-- tiene las asignaciones del titular (tutorías y responsabilidades de escenario) y el titular solo consulta.
-- Las asignaciones guardadas (classes.tutor_id, escenaris_etapa, participacions.responsables) NO cambian:
-- el servidor decide cada permiso con el día de la petición. Aquí, lo duro: historial de solo añadir
-- (una baja no se borra ni cambia de personas o de inicio; acabarla pone `fi` una vez) y sin solapes.

-- Fechas «AAAA-MM-DD» (día del centro). Vigente si inici <= D, D <= fi_prevista (si la hay) y D < fi (si se
-- acabó a mano: ese día el titular ya vuelve). fi = inici = baja anulada antes de empezar.
CREATE TABLE substitucions (
  id TEXT PRIMARY KEY,
  curs_id TEXT NOT NULL REFERENCES cursos (id),
  titular_id TEXT NOT NULL REFERENCES docents (id),
  substitut_id TEXT NOT NULL REFERENCES docents (id),
  inici TEXT NOT NULL CHECK (date(inici) IS NOT NULL AND date(inici) = inici),
  fi_prevista TEXT CHECK (fi_prevista IS NULL OR (date(fi_prevista) = fi_prevista AND fi_prevista >= inici)),
  fi TEXT CHECK (fi IS NULL OR (date(fi) = fi AND fi >= inici)),
  creat_per TEXT REFERENCES docents (id),
  creat_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  acabat_per TEXT REFERENCES docents (id),
  acabat_at TEXT,
  CHECK (titular_id <> substitut_id)
) STRICT;
CREATE INDEX substitucions_titular ON substitucions (titular_id);
CREATE INDEX substitucions_substitut ON substitucions (substitut_id);
CREATE INDEX substitucions_curs ON substitucions (curs_id);

CREATE TRIGGER substitucions_no_esborrar BEFORE DELETE ON substitucions
BEGIN SELECT RAISE(ABORT, 'substitucions: es baixes non s’esborren'); END;
CREATE TRIGGER substitucions_no_modificar BEFORE UPDATE ON substitucions
WHEN NEW.id IS NOT OLD.id OR NEW.curs_id IS NOT OLD.curs_id OR NEW.titular_id IS NOT OLD.titular_id OR NEW.substitut_id IS NOT OLD.substitut_id
  OR NEW.inici IS NOT OLD.inici OR NEW.fi_prevista IS NOT OLD.fi_prevista OR NEW.creat_per IS NOT OLD.creat_per OR NEW.creat_at IS NOT OLD.creat_at
  OR OLD.fi IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'substitucions: sonque se pòt acabar ua baixa dubèrta'); END;

-- Sin solapes (con el fin exclusivo de cada baja): el titular no tiene dos bajas a la vez, el sustituto no
-- está de baja y el titular no está sustituyendo a otra persona en esas fechas.
CREATE TRIGGER substitucions_solap BEFORE INSERT ON substitucions
WHEN EXISTS (
  SELECT 1 FROM substitucions s
  WHERE (s.titular_id = NEW.titular_id OR s.titular_id = NEW.substitut_id OR s.substitut_id = NEW.titular_id)
    AND (s.fi IS NULL OR s.fi > s.inici)
    AND NEW.inici < CASE
      WHEN s.fi IS NOT NULL AND s.fi_prevista IS NOT NULL THEN min(s.fi, date(s.fi_prevista, '+1 day'))
      WHEN s.fi IS NOT NULL THEN s.fi
      WHEN s.fi_prevista IS NOT NULL THEN date(s.fi_prevista, '+1 day')
      ELSE '9999-12-31' END
    AND s.inici < CASE WHEN NEW.fi_prevista IS NOT NULL THEN date(NEW.fi_prevista, '+1 day') ELSE '9999-12-31' END
)
BEGIN SELECT RAISE(ABORT, 'substitucions: ja i a ua baixa en aguestes dates'); END;

-- Autoría del trabajo hecho en sustitución («Avalorat per X (substitucion de Y)»).
ALTER TABLE participacions ADD COLUMN avaluat_per TEXT REFERENCES docents (id);
ALTER TABLE participacions ADD COLUMN substitucio_de TEXT REFERENCES docents (id);
ALTER TABLE versions_text ADD COLUMN substitucio_de TEXT REFERENCES docents (id);
ALTER TABLE eleccions ADD COLUMN substitucio_de TEXT REFERENCES docents (id);
