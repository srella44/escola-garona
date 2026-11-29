-- AEE · «Calendari escolar»: documentos de la temporada (hoy solo el calendario de la escuela, PDF o imagen).
-- Un documento actual por temporada y tipo (índice único parcial); los anteriores se conservan (`actual = 0`).
-- Solo los ve la administración (GET autenticado). D1 admite filas de hasta 2 000 000 bytes: máximo 1,9 MB.

CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  temporada_id TEXT NOT NULL REFERENCES temporades (id),
  tipus TEXT NOT NULL CHECK (tipus IN ('calendari')),
  nom TEXT NOT NULL CHECK (length(trim(nom)) BETWEEN 1 AND 200),
  mime TEXT NOT NULL CHECK (mime IN ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')),
  mida INTEGER NOT NULL CHECK (mida BETWEEN 1 AND 1900000),
  contingut BLOB NOT NULL CHECK (length(contingut) = mida),
  actual INTEGER NOT NULL DEFAULT 1 CHECK (actual IN (0, 1)),
  pujat_per TEXT REFERENCES monitors (id),
  pujat_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE UNIQUE INDEX documents_un_actual ON documents (temporada_id, tipus) WHERE actual = 1;
CREATE INDEX documents_temporada ON documents (temporada_id, tipus, pujat_at);

-- Se conservan: no se borran y del contenido no se cambia nada (solo `actual` pasa a 0).
CREATE TRIGGER documents_no_esborrar BEFORE DELETE ON documents
BEGIN SELECT RAISE(ABORT, 'documents: non s''esborren'); END;
CREATE TRIGGER documents_no_modificar BEFORE UPDATE OF id, temporada_id, tipus, nom, mime, mida, contingut, pujat_per, pujat_at ON documents
BEGIN SELECT RAISE(ABORT, 'documents: sonque se pòt apondre'); END;
CREATE TRIGGER documents_actual_sonque_baixa BEFORE UPDATE OF actual ON documents
WHEN NEW.actual = 1 AND OLD.actual = 0
BEGIN SELECT RAISE(ABORT, 'documents: sonque se pòt apondre'); END;
