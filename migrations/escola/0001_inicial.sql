-- Base D1 «escola» (Scenaris; más adelante también Bibliotèques): cursos, clases, alumnado, profesorado,
-- escenarios, elecciones, evaluaciones, textos del 2.º trimestre, informes, ajustes, registro y acceso.
-- Ids TEXT, instantes ISO 8601 en TEXT (UTC), tablas STRICT. Las reglas duras (una elección por alumno y
-- turno, nadie repite, cupos, trimestre barrado, evaluación acabada, registro de solo añadir) están AQUÍ,
-- además de en packages/reglas-escenarios: un fallo de un endpoint no puede saltárselas (ADR 0009).

-- ---------------------------------------------------------------- Centro

CREATE TABLE cursos (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL UNIQUE,
  estat TEXT NOT NULL CHECK (estat IN ('Preparacion', 'Actiu', 'Archivat'))
) STRICT;
-- Un solo curso actual.
CREATE UNIQUE INDEX cursos_un_actiu ON cursos (estat) WHERE estat = 'Actiu';

CREATE TABLE trimestres (
  id TEXT PRIMARY KEY,
  curs_id TEXT NOT NULL REFERENCES cursos (id),
  numero INTEGER NOT NULL CHECK (numero IN (1, 2, 3)),
  nom TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('rubrica', 'escrita')),
  estat TEXT NOT NULL DEFAULT 'Obèrt' CHECK (estat IN ('Obèrt', 'Barrat')),
  UNIQUE (curs_id, numero)
) STRICT;

CREATE TABLE docents (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  -- Usuario de acceso, normalizado (minúsculas, sin espacios).
  usuari TEXT NOT NULL UNIQUE CHECK (usuari = lower(trim(usuari)) AND length(usuari) BETWEEN 2 AND 60),
  rol TEXT NOT NULL CHECK (rol IN ('mestre', 'direccio', 'admin')),
  actiu INTEGER NOT NULL DEFAULT 1 CHECK (actiu IN (0, 1))
) STRICT;

CREATE TABLE classes (
  id TEXT PRIMARY KEY,
  curs_id TEXT NOT NULL REFERENCES cursos (id),
  nivell TEXT NOT NULL CHECK (nivell IN ('I3', 'I4', 'I5', '1èr', '2au', '3au', '4au', '5au', '6au')),
  grup TEXT NOT NULL CHECK (length(grup) = 1),
  nom TEXT NOT NULL,
  tutor_id TEXT REFERENCES docents (id),
  UNIQUE (curs_id, nivell, grup)
) STRICT;
CREATE INDEX classes_tutor ON classes (tutor_id);

CREATE TABLE alumnes (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  -- Usuario del correo escolar (parte antes de @), normalizado: sin mayúsculas ni acentos (ADR 0004).
  usuari TEXT UNIQUE CHECK (usuari IS NULL OR (usuari = lower(trim(usuari)) AND length(usuari) BETWEEN 2 AND 60)),
  actiu INTEGER NOT NULL DEFAULT 1 CHECK (actiu IN (0, 1))
) STRICT;

-- Matrícula: una clase por alumno y curso.
CREATE TABLE matricules (
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  curs_id TEXT NOT NULL REFERENCES cursos (id),
  classe_id TEXT NOT NULL REFERENCES classes (id),
  ordre INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (alumne_id, curs_id)
) STRICT;
CREATE INDEX matricules_classe ON matricules (classe_id);

-- ---------------------------------------------------------------- Escenarios y rúbricas

CREATE TABLE escenaris (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL UNIQUE,
  -- «#RRGGBB» (D1 limita la longitud de los patrones GLOB: se comprueba por partes).
  color TEXT NOT NULL CHECK (length(color) = 7 AND substr(color, 1, 1) = '#' AND NOT substr(color, 2) GLOB '*[^0-9A-Fa-f]*'),
  emoji TEXT NOT NULL DEFAULT '',
  descripcio TEXT NOT NULL DEFAULT '',
  espai TEXT NOT NULL DEFAULT '',
  actiu INTEGER NOT NULL DEFAULT 1 CHECK (actiu IN (0, 1))
) STRICT;

-- Disponibilidad por etapa y responsables (1 o 2 docentes; lista vacía = sin configurar). Sin fila = no disponible.
CREATE TABLE escenaris_etapa (
  escenari_id TEXT NOT NULL REFERENCES escenaris (id),
  etapa TEXT NOT NULL CHECK (etapa IN ('Infantila', 'Cicle iniciau', 'Cicle superior')),
  responsables TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(responsables) AND json_type(responsables) = 'array' AND json_array_length(responsables) <= 2),
  PRIMARY KEY (escenari_id, etapa)
) STRICT;

-- Rúbricas versionadas por etapa: una evaluación guarda su versión; los indicadores no se borran.
CREATE TABLE rubriques (
  id TEXT PRIMARY KEY,
  etapa TEXT NOT NULL CHECK (etapa IN ('Infantila', 'Cicle iniciau', 'Cicle superior')),
  versio INTEGER NOT NULL CHECK (versio >= 1),
  nom TEXT NOT NULL,
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  UNIQUE (etapa, versio)
) STRICT;

CREATE TABLE indicadors (
  id TEXT PRIMARY KEY,
  rubrica_id TEXT NOT NULL REFERENCES rubriques (id),
  ordre INTEGER NOT NULL,
  codi TEXT NOT NULL,
  texte TEXT NOT NULL,
  bloc TEXT NOT NULL,
  bloc_titol TEXT NOT NULL,
  area TEXT NOT NULL,
  area_titol TEXT NOT NULL,
  UNIQUE (rubrica_id, codi)
) STRICT;
CREATE TRIGGER indicadors_no_esborrar BEFORE DELETE ON indicadors
BEGIN SELECT RAISE(ABORT, 'indicadors: non s''esborren (rubrica naua = version naua)'); END;

-- ---------------------------------------------------------------- Turnos y elecciones

CREATE TABLE torns (
  id TEXT PRIMARY KEY,
  trimestre_id TEXT NOT NULL REFERENCES trimestres (id),
  numero INTEGER NOT NULL CHECK (numero BETWEEN 1 AND 50),
  nom TEXT NOT NULL,
  -- Web del alumnado abierta para este turno (solo la dirección; cerrada por defecto).
  obert_alumnat INTEGER NOT NULL DEFAULT 0 CHECK (obert_alumnat IN (0, 1)),
  -- Listas JSON: vacía = todos los niveles / todo el catálogo de la etapa.
  nivells TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(nivells) AND json_type(nivells) = 'array'),
  escenaris TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(escenaris) AND json_type(escenaris) = 'array'),
  UNIQUE (trimestre_id, numero)
) STRICT;

CREATE TABLE eleccions (
  id TEXT PRIMARY KEY,
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  -- Clase del alumno al elegir: el cupo se cuenta por esta clase.
  classe_id TEXT NOT NULL REFERENCES classes (id),
  trimestre_id TEXT NOT NULL REFERENCES trimestres (id),
  torn INTEGER NOT NULL CHECK (torn BETWEEN 1 AND 50),
  escenari_id TEXT REFERENCES escenaris (id),
  origen TEXT NOT NULL CHECK (origen IN ('Alumne', 'Mèstre')),
  estat TEXT NOT NULL CHECK (estat IN ('Enregistrada', 'Enlaçada', 'ABSENT')),
  -- normal (dentro del cupo), quarta (4.ª del tutor) o direccio (por encima, con motivo).
  placa TEXT NOT NULL DEFAULT 'normal' CHECK (placa IN ('normal', 'quarta', 'direccio')),
  motiu TEXT,
  autor_id TEXT REFERENCES docents (id),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  -- Una elección por alumno, trimestre y turno.
  UNIQUE (alumne_id, trimestre_id, torn),
  -- «ABSENT» (turno no realizado) no tiene escenario ni ocupa plaza; el alumno nunca lo marca.
  CHECK ((estat = 'ABSENT') = (escenari_id IS NULL)),
  CHECK (estat <> 'ABSENT' OR origen = 'Mèstre'),
  -- El alumno nunca usa plazas excepcionales.
  CHECK (origen = 'Mèstre' OR placa = 'normal'),
  -- Plaza de la dirección: motivo obligatorio.
  CHECK (placa <> 'direccio' OR length(trim(coalesce(motiu, ''))) > 0)
) STRICT;
-- Nadie repite un escenario, en ningún trimestre ni curso (sin excepción).
CREATE UNIQUE INDEX eleccions_sense_repetir ON eleccions (alumne_id, escenari_id) WHERE escenari_id IS NOT NULL;
CREATE INDEX eleccions_placa ON eleccions (trimestre_id, torn, escenari_id, classe_id);
CREATE INDEX eleccions_alumne ON eleccions (alumne_id);
CREATE INDEX eleccions_pendents ON eleccions (estat) WHERE estat = 'Enregistrada';

-- Cupo (ADR 0002): 3 por clase, escenario y turno; 4.ª del tutor solo con la clase llena y si ninguna
-- otra clase del nivel pasa de 3 en ese escenario y turno; por encima, solo plaza de dirección.
-- Dentro de la transacción que escribe: dos peticiones simultáneas no pueden pasar las dos.
CREATE TRIGGER eleccions_cupo_inserir BEFORE INSERT ON eleccions WHEN NEW.escenari_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'cupo: COMPLET') WHERE NEW.placa = 'normal' AND (
    SELECT count(*) FROM eleccions WHERE classe_id = NEW.classe_id AND escenari_id = NEW.escenari_id
      AND trimestre_id = NEW.trimestre_id AND torn = NEW.torn AND alumne_id <> NEW.alumne_id) >= 3;
  SELECT RAISE(ABORT, 'cupo: QUARTA') WHERE NEW.placa = 'quarta' AND ((
    SELECT count(*) FROM eleccions WHERE classe_id = NEW.classe_id AND escenari_id = NEW.escenari_id
      AND trimestre_id = NEW.trimestre_id AND torn = NEW.torn AND alumne_id <> NEW.alumne_id) <> 3
    OR EXISTS (SELECT 1 FROM eleccions e JOIN classes c ON c.id = e.classe_id
      WHERE c.nivell = (SELECT nivell FROM classes WHERE id = NEW.classe_id) AND e.classe_id <> NEW.classe_id
        AND e.escenari_id = NEW.escenari_id AND e.trimestre_id = NEW.trimestre_id AND e.torn = NEW.torn
      GROUP BY e.classe_id HAVING count(*) > 3));
END;
CREATE TRIGGER eleccions_cupo_cambiar BEFORE UPDATE ON eleccions
WHEN NEW.escenari_id IS NOT NULL AND (OLD.escenari_id IS NOT NEW.escenari_id OR OLD.placa IS NOT NEW.placa
  OR OLD.classe_id IS NOT NEW.classe_id OR OLD.trimestre_id IS NOT NEW.trimestre_id OR OLD.torn IS NOT NEW.torn)
BEGIN
  SELECT RAISE(ABORT, 'cupo: COMPLET') WHERE NEW.placa = 'normal' AND (
    SELECT count(*) FROM eleccions WHERE classe_id = NEW.classe_id AND escenari_id = NEW.escenari_id
      AND trimestre_id = NEW.trimestre_id AND torn = NEW.torn AND alumne_id <> NEW.alumne_id) >= 3;
  SELECT RAISE(ABORT, 'cupo: QUARTA') WHERE NEW.placa = 'quarta' AND ((
    SELECT count(*) FROM eleccions WHERE classe_id = NEW.classe_id AND escenari_id = NEW.escenari_id
      AND trimestre_id = NEW.trimestre_id AND torn = NEW.torn AND alumne_id <> NEW.alumne_id) <> 3
    OR EXISTS (SELECT 1 FROM eleccions e JOIN classes c ON c.id = e.classe_id
      WHERE c.nivell = (SELECT nivell FROM classes WHERE id = NEW.classe_id) AND e.classe_id <> NEW.classe_id
        AND e.escenari_id = NEW.escenari_id AND e.trimestre_id = NEW.trimestre_id AND e.torn = NEW.torn
      GROUP BY e.classe_id HAVING count(*) > 3));
END;

-- ---------------------------------------------------------------- Evaluación

CREATE TABLE participacions (
  id TEXT PRIMARY KEY,
  eleccio_id TEXT NOT NULL UNIQUE REFERENCES eleccions (id),
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  trimestre_id TEXT NOT NULL REFERENCES trimestres (id),
  torn INTEGER NOT NULL,
  escenari_id TEXT NOT NULL REFERENCES escenaris (id),
  rubrica_id TEXT REFERENCES rubriques (id),
  responsables TEXT NOT NULL CHECK (json_valid(responsables) AND json_type(responsables) = 'array' AND json_array_length(responsables) BETWEEN 1 AND 2),
  estat TEXT NOT NULL DEFAULT 'Pendent' CHECK (estat IN ('Pendent', 'En cors', 'Acabada', 'ABSENT')),
  estat_anterior TEXT CHECK (estat_anterior IS NULL OR estat_anterior IN ('Pendent', 'En cors', 'Acabada')),
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (alumne_id, trimestre_id, torn)
) STRICT;
CREATE INDEX participacions_trimestre ON participacions (trimestre_id, escenari_id, torn);

-- Notas: 1..4; 0 = «Non avalorat».
CREATE TABLE notes (
  participacio_id TEXT NOT NULL REFERENCES participacions (id) ON DELETE CASCADE,
  indicador_id TEXT NOT NULL REFERENCES indicadors (id),
  valor INTEGER NOT NULL CHECK (valor BETWEEN 0 AND 4),
  PRIMARY KEY (participacio_id, indicador_id)
) STRICT, WITHOUT ROWID;
-- Una evaluación acabada (o con abséncia) no cambia sus notas: primero se reabre (dirección).
CREATE TRIGGER notes_barrada_inserir BEFORE INSERT ON notes
WHEN (SELECT estat FROM participacions WHERE id = NEW.participacio_id) IN ('Acabada', 'ABSENT')
BEGIN SELECT RAISE(ABORT, 'avaloracio barrada'); END;
CREATE TRIGGER notes_barrada_cambiar BEFORE UPDATE ON notes
WHEN (SELECT estat FROM participacions WHERE id = OLD.participacio_id) IN ('Acabada', 'ABSENT')
BEGIN SELECT RAISE(ABORT, 'avaloracio barrada'); END;
CREATE TRIGGER notes_barrada_esborrar BEFORE DELETE ON notes
WHEN (SELECT estat FROM participacions WHERE id = OLD.participacio_id) IN ('Acabada', 'ABSENT')
BEGIN SELECT RAISE(ABORT, 'avaloracio barrada'); END;
-- Una evaluación con notas no se borra (se anula con copia, por la dirección).
CREATE TRIGGER participacions_damb_notes BEFORE DELETE ON participacions
WHEN EXISTS (SELECT 1 FROM notes WHERE participacio_id = OLD.id) OR OLD.estat <> 'Pendent'
BEGIN SELECT RAISE(ABORT, 'avaloracio damb donades'); END;

-- Informe de un alumno y trimestre (en el 2.º, el documento compartido).
CREATE TABLE informes (
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  trimestre_id TEXT NOT NULL REFERENCES trimestres (id),
  texte TEXT NOT NULL DEFAULT '',
  revisio INTEGER NOT NULL DEFAULT 0 CHECK (revisio >= 0),
  estat TEXT NOT NULL DEFAULT 'Pendent' CHECK (estat IN ('Pendent', 'En cors', 'Entà revisar', 'Validat', 'Barrat')),
  texte_families TEXT,
  validat_per TEXT,
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (alumne_id, trimestre_id)
) STRICT;

-- Versiones del texto compartido: solo se añaden. La revisión es única por alumno y trimestre:
-- dos guardados simultáneos sobre la misma revisión no pueden pasar los dos (concurrencia optimista).
CREATE TABLE versions_text (
  id TEXT PRIMARY KEY,
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  trimestre_id TEXT NOT NULL REFERENCES trimestres (id),
  torn INTEGER NOT NULL,
  autor_id TEXT NOT NULL REFERENCES docents (id),
  texte TEXT NOT NULL,
  revisio INTEGER NOT NULL CHECK (revisio >= 1),
  at TEXT NOT NULL,
  UNIQUE (alumne_id, trimestre_id, revisio)
) STRICT;
CREATE TRIGGER versions_text_no_modificar BEFORE UPDATE ON versions_text
BEGIN SELECT RAISE(ABORT, 'versions: sonque se pòt apondre'); END;
CREATE TRIGGER versions_text_no_esborrar BEFORE DELETE ON versions_text
BEGIN SELECT RAISE(ABORT, 'versions: sonque se pòt apondre'); END;

-- Ajuste final: indicador (item:), bloque (block:) o área (area:), con motivo pedagógico obligatorio.
CREATE TABLE ajustos (
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  trimestre_id TEXT NOT NULL REFERENCES trimestres (id),
  objectiu TEXT NOT NULL CHECK (objectiu GLOB 'item:*' OR objectiu GLOB 'block:*' OR objectiu GLOB 'area:*'),
  valor REAL NOT NULL CHECK (valor BETWEEN 1 AND 4),
  motiu TEXT NOT NULL CHECK (length(trim(motiu)) > 0),
  autor TEXT NOT NULL,
  calculada REAL,
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (alumne_id, trimestre_id, objectiu)
) STRICT;

-- Trimestre «Barrat»: nada cambia (elecciones, evaluaciones, notas, textos, ajustes) hasta que la dirección lo reabra.
CREATE TRIGGER eleccions_barrat_i BEFORE INSERT ON eleccions WHEN (SELECT estat FROM trimestres WHERE id = NEW.trimestre_id) = 'Barrat'
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;
CREATE TRIGGER eleccions_barrat_u BEFORE UPDATE ON eleccions WHEN (SELECT estat FROM trimestres WHERE id = OLD.trimestre_id) = 'Barrat'
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;
CREATE TRIGGER eleccions_barrat_d BEFORE DELETE ON eleccions WHEN (SELECT estat FROM trimestres WHERE id = OLD.trimestre_id) = 'Barrat'
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;
CREATE TRIGGER participacions_barrat_i BEFORE INSERT ON participacions WHEN (SELECT estat FROM trimestres WHERE id = NEW.trimestre_id) = 'Barrat'
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;
CREATE TRIGGER participacions_barrat_u BEFORE UPDATE ON participacions WHEN (SELECT estat FROM trimestres WHERE id = OLD.trimestre_id) = 'Barrat'
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;
CREATE TRIGGER notes_barrat BEFORE INSERT ON notes
WHEN (SELECT t.estat FROM participacions p JOIN trimestres t ON t.id = p.trimestre_id WHERE p.id = NEW.participacio_id) = 'Barrat'
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;
CREATE TRIGGER versions_barrat BEFORE INSERT ON versions_text WHEN (SELECT estat FROM trimestres WHERE id = NEW.trimestre_id) = 'Barrat'
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;
CREATE TRIGGER ajustos_barrat_i BEFORE INSERT ON ajustos WHEN (SELECT estat FROM trimestres WHERE id = NEW.trimestre_id) = 'Barrat'
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;
CREATE TRIGGER ajustos_barrat_u BEFORE UPDATE ON ajustos WHEN (SELECT estat FROM trimestres WHERE id = OLD.trimestre_id) = 'Barrat'
BEGIN SELECT RAISE(ABORT, 'trimestre barrat'); END;

-- ---------------------------------------------------------------- Configuración

CREATE TABLE configuracio (
  clau TEXT PRIMARY KEY CHECK (clau IN ('enlac', 'mode_mitjana')),
  valor TEXT NOT NULL
) STRICT;
INSERT INTO configuracio (clau, valor) VALUES ('enlac', '0'), ('mode_mitjana', 'medias');

-- ---------------------------------------------------------------- Acceso del profesorado (como la AEE, ADR 0005 y 0008)

CREATE TABLE credencials (
  docent_id TEXT PRIMARY KEY REFERENCES docents (id),
  pin_hash TEXT,
  pin_salt TEXT,
  pin_iteracions INTEGER CHECK (pin_iteracions IS NULL OR pin_iteracions >= 100000),
  codi_activacio_hash TEXT,
  codi_activacio_salt TEXT,
  codi_caduca TEXT,
  intents INTEGER NOT NULL DEFAULT 0 CHECK (intents >= 0),
  bloquejada INTEGER NOT NULL DEFAULT 0 CHECK (bloquejada IN (0, 1)),
  bloquejat_fins TEXT,
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((pin_hash IS NULL) = (pin_salt IS NULL) AND (pin_hash IS NULL) = (pin_iteracions IS NULL)),
  CHECK ((codi_activacio_hash IS NULL) = (codi_activacio_salt IS NULL) AND (codi_activacio_hash IS NULL) = (codi_caduca IS NULL))
) STRICT;

-- Sesiones del profesorado (cookie HttpOnly). Solo se guarda el SHA-256 del token.
CREATE TABLE sessions_auth (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  docent_id TEXT NOT NULL REFERENCES docents (id),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  caduca TEXT NOT NULL,
  darrer_us TEXT,
  revocada INTEGER NOT NULL DEFAULT 0 CHECK (revocada IN (0, 1)),
  CHECK (caduca > creat)
) STRICT;
CREATE INDEX sessions_auth_docent ON sessions_auth (docent_id) WHERE revocada = 0;
CREATE INDEX sessions_auth_caduca ON sessions_auth (caduca);

-- Sesiones del alumnado (web de elección): cortas, solo mientras la dirección tiene un turno abierto.
CREATE TABLE sessions_alumne (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  caduca TEXT NOT NULL,
  revocada INTEGER NOT NULL DEFAULT 0 CHECK (revocada IN (0, 1)),
  CHECK (caduca > creat)
) STRICT;
CREATE INDEX sessions_alumne_caduca ON sessions_alumne (caduca);

-- Fallos de acceso por IP (HMAC de la IP o del prefijo /64; nunca en claro).
CREATE TABLE intents_ip (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX intents_ip_ip_at ON intents_ip (ip, at);
CREATE INDEX intents_ip_at ON intents_ip (at);

-- Fallos con un usuario sin credencial (o de alumnado): mismos mensajes exista o no. Clave HMAC del usuario.
CREATE TABLE intents_usuari (
  usuari_hmac TEXT PRIMARY KEY,
  intents INTEGER NOT NULL DEFAULT 0 CHECK (intents >= 0),
  bloquejada INTEGER NOT NULL DEFAULT 0 CHECK (bloquejada IN (0, 1)),
  bloquejat_fins TEXT,
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX intents_usuari_modificat ON intents_usuari (modificat);

-- Peticiones a /api/acceso/* y /api/alumnat/entrar por IP y minuto.
CREATE TABLE peticions_ip (
  ip TEXT NOT NULL,
  minut TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 1 CHECK (n >= 1),
  PRIMARY KEY (ip, minut)
) STRICT, WITHOUT ROWID;
CREATE INDEX peticions_ip_minut ON peticions_ip (minut);

-- ---------------------------------------------------------------- Registro de cambios (solo añadir)

CREATE TABLE registre (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actor_id TEXT,
  actor_nom TEXT NOT NULL,
  accio TEXT NOT NULL,
  entitat TEXT,
  entitat_id TEXT,
  detall TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX registre_at ON registre (at);
CREATE INDEX registre_entitat ON registre (entitat, entitat_id);
CREATE TRIGGER registre_no_modificar BEFORE UPDATE ON registre
BEGIN SELECT RAISE(ABORT, 'registre: sonque se pòt apondre'); END;
CREATE TRIGGER registre_no_esborrar BEFORE DELETE ON registre
BEGIN SELECT RAISE(ABORT, 'registre: sonque se pòt apondre'); END;
