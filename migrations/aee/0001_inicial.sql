-- AEE · esquema inicial de la base D1 `aee` (ADR 0005).
-- Convenciones: ids TEXT (uuid); fechas 'YYYY-MM-DD', meses 'YYYY-MM', horas 'HH:MM' (Europe/Madrid);
-- instantes ISO 8601 UTC ('2026-11-26T16:40:00.000Z'); dinero en céntimos INTEGER; booleanos 0/1.
-- La unicidad, los estados y los meses cerrados se garantizan aquí además de en @garona/reglas-aee.
-- D1 aplica las claves foráneas siempre.

-- ---------------------------------------------------------------- Temporada y parámetros

CREATE TABLE temporades (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  inici TEXT NOT NULL CHECK (inici GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  fi TEXT NOT NULL CHECK (fi GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  estat TEXT NOT NULL DEFAULT 'Activa' CHECK (estat IN ('Activa', 'Arxivada')),
  -- ConfigTemporada: cuota de socio, pack (precio, etiqueta, actividades), precios esperados y sugeridos.
  config TEXT NOT NULL CHECK (json_valid(config) AND json_type(config) = 'object'),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (fi > inici)
) STRICT;
-- Solo una temporada activa.
CREATE UNIQUE INDEX temporades_una_activa ON temporades (estat) WHERE estat = 'Activa';

CREATE TABLE parametres (
  clau TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

-- ---------------------------------------------------------------- Actividades, monitores, calendario

CREATE TABLE activitats (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL CHECK (length(trim(nom)) > 0),
  grup TEXT NOT NULL DEFAULT '',
  franja TEXT NOT NULL CHECK (franja IN ('Infantila', 'Primària', 'Tarde')),
  estat TEXT NOT NULL DEFAULT 'Activa' CHECK (estat IN ('Activa', 'Inactiva', 'Arxivada')),
  inici TEXT CHECK (inici IS NULL OR inici GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  fi TEXT CHECK (fi IS NULL OR fi GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  tipus_tarifa TEXT NOT NULL CHECK (tipus_tarifa IN ('monitor', 'activitat', 'fix')),
  -- céntimos por hora («activitat») o por clase («fix»); NULL = pendiente.
  tarifa INTEGER CHECK (tarifa IS NULL OR tarifa BETWEEN 0 AND 99999),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (inici IS NULL OR fi IS NULL OR fi >= inici)
) STRICT;
CREATE INDEX activitats_estat ON activitats (estat, nom);

-- Versiones del horario: cada una vale desde `desde` hasta la siguiente.
CREATE TABLE horaris (
  id TEXT PRIMARY KEY,
  activitat_id TEXT NOT NULL REFERENCES activitats (id),
  desde TEXT NOT NULL CHECK (desde GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  dies TEXT NOT NULL CHECK (json_valid(dies) AND json_type(dies) = 'array' AND json_array_length(dies) > 0),
  inici TEXT NOT NULL CHECK (inici GLOB '[0-2][0-9]:[0-5][0-9]'),
  fi TEXT NOT NULL CHECK (fi GLOB '[0-2][0-9]:[0-5][0-9]'),
  CHECK (fi > inici),
  UNIQUE (activitat_id, desde)
) STRICT;

CREATE TABLE monitors (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL CHECK (length(trim(nom)) > 0),
  usuari TEXT NOT NULL UNIQUE CHECK (usuari = lower(usuari) AND length(usuari) BETWEEN 3 AND 40),
  rol TEXT NOT NULL CHECK (rol IN ('Monitor', 'Administrador AEE', 'Administrador AEE + Monitor')),
  actiu INTEGER NOT NULL DEFAULT 1 CHECK (actiu IN (0, 1)),
  tarifa_hora INTEGER CHECK (tarifa_hora IS NULL OR tarifa_hora BETWEEN 0 AND 99999),
  -- IBAN cifrado (AES-GCM, base64 de iv‖texto cifrado) con la clave del secreto IBAN_CLAU; nunca en claro.
  iban_cifrat TEXT,
  -- «ES00 •••• •••• 0004»: para listar sin descifrar.
  iban_mascara TEXT,
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((iban_cifrat IS NULL) = (iban_mascara IS NULL))
) STRICT;

-- Plaza estable de la clase (1..4) con vigencia.
CREATE TABLE assignacions (
  id TEXT PRIMARY KEY,
  activitat_id TEXT NOT NULL REFERENCES activitats (id),
  monitor_id TEXT NOT NULL REFERENCES monitors (id),
  placa INTEGER NOT NULL CHECK (placa BETWEEN 1 AND 4),
  desde TEXT NOT NULL CHECK (desde GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  fins TEXT CHECK (fins IS NULL OR fins GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  CHECK (fins IS NULL OR fins >= desde)
) STRICT;
CREATE INDEX assignacions_activitat ON assignacions (activitat_id, placa, desde);
CREATE INDEX assignacions_monitor ON assignacions (monitor_id, desde);

-- Sin solapes: ni dos monitores en la misma plaza, ni el mismo monitor dos veces en la actividad.
CREATE TRIGGER assignacions_sense_solapes_ins BEFORE INSERT ON assignacions
WHEN EXISTS (
  SELECT 1 FROM assignacions a
  WHERE a.activitat_id = NEW.activitat_id AND (a.placa = NEW.placa OR a.monitor_id = NEW.monitor_id)
    AND a.desde <= coalesce(NEW.fins, '9999-12-31') AND NEW.desde <= coalesce(a.fins, '9999-12-31')
)
BEGIN SELECT RAISE(ABORT, 'assignacions: solape de plaça o de monitor'); END;
CREATE TRIGGER assignacions_sense_solapes_upd BEFORE UPDATE ON assignacions
WHEN EXISTS (
  SELECT 1 FROM assignacions a
  WHERE a.id <> NEW.id AND a.activitat_id = NEW.activitat_id AND (a.placa = NEW.placa OR a.monitor_id = NEW.monitor_id)
    AND a.desde <= coalesce(NEW.fins, '9999-12-31') AND NEW.desde <= coalesce(a.fins, '9999-12-31')
)
BEGIN SELECT RAISE(ABORT, 'assignacions: solape de plaça o de monitor'); END;

CREATE TABLE substitucions_temporals (
  id TEXT PRIMARY KEY,
  activitat_id TEXT NOT NULL REFERENCES activitats (id),
  placa INTEGER NOT NULL CHECK (placa BETWEEN 1 AND 4),
  titular_id TEXT NOT NULL REFERENCES monitors (id),
  substitut_id TEXT NOT NULL REFERENCES monitors (id),
  desde TEXT NOT NULL CHECK (desde GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  fins TEXT NOT NULL CHECK (fins GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  -- Días 1..7 afectados; [] = todos los de la actividad.
  dies TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(dies) AND json_type(dies) = 'array'),
  tarifa_hora INTEGER CHECK (tarifa_hora IS NULL OR tarifa_hora BETWEEN 0 AND 99999),
  observacions TEXT NOT NULL DEFAULT '',
  CHECK (fins >= desde),
  CHECK (substitut_id <> titular_id)
) STRICT;
CREATE INDEX substitucions_activitat ON substitucions_temporals (activitat_id, placa, desde);
CREATE INDEX substitucions_substitut ON substitucions_temporals (substitut_id, fins);

CREATE TABLE dies_non_lectius (
  data TEXT PRIMARY KEY CHECK (data GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  motiu TEXT NOT NULL DEFAULT 'Non lectiu'
) STRICT;

-- ---------------------------------------------------------------- Liquidaciones (antes que sesiones: las sesiones las consultan)

CREATE TABLE liquidacions (
  id TEXT PRIMARY KEY,
  monitor_id TEXT NOT NULL REFERENCES monitors (id),
  mes TEXT NOT NULL CHECK (mes GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  estat TEXT NOT NULL DEFAULT 'Borrador' CHECK (estat IN ('Borrador', 'Enviada', 'Revisada', 'Pagada')),
  data_enviament TEXT,
  data_pagament TEXT,
  -- Instantánea congelada al pasar a Revisada (líneas por actividad, sesiones, minutos, ajustes, total).
  instantania TEXT CHECK (instantania IS NULL OR json_valid(instantania)),
  observacions TEXT NOT NULL DEFAULT '',
  -- Correcciones de pagos ya hechos: [{fecha, motivo, totalAnterior, fechaPagoAnterior, por}].
  correccions TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(correccions) AND json_type(correccions) = 'array'),
  versio INTEGER NOT NULL DEFAULT 1,
  UNIQUE (monitor_id, mes),
  CHECK (estat <> 'Pagada' OR data_pagament IS NOT NULL),
  CHECK (estat NOT IN ('Revisada', 'Pagada') OR instantania IS NOT NULL)
) STRICT;
CREATE INDEX liquidacions_mes ON liquidacions (mes, estat);

-- Máquina de estados: Borrador → Enviada → Revisada → Pagada; Revisada → Enviada (reabrir);
-- Pagada → Revisada solo con una corrección nueva.
CREATE TRIGGER liquidacions_transicio BEFORE UPDATE OF estat ON liquidacions
WHEN NEW.estat <> OLD.estat AND NOT (
     (OLD.estat = 'Borrador' AND NEW.estat = 'Enviada')
  OR (OLD.estat = 'Enviada' AND NEW.estat = 'Revisada')
  OR (OLD.estat = 'Revisada' AND NEW.estat = 'Pagada')
  OR (OLD.estat = 'Revisada' AND NEW.estat = 'Enviada')
  OR (OLD.estat = 'Pagada' AND NEW.estat = 'Revisada' AND json_array_length(NEW.correccions) > json_array_length(OLD.correccions))
)
BEGIN SELECT RAISE(ABORT, 'liquidacions: transicion non permetuda'); END;
CREATE TRIGGER liquidacions_no_esborrar BEFORE DELETE ON liquidacions
WHEN OLD.estat <> 'Borrador'
BEGIN SELECT RAISE(ABORT, 'liquidacions: sonque se pòt esborrar un borrador'); END;

CREATE TABLE ajustos (
  id TEXT PRIMARY KEY,
  monitor_id TEXT NOT NULL REFERENCES monitors (id),
  mes TEXT NOT NULL CHECK (mes GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  motiu TEXT NOT NULL CHECK (length(trim(motiu)) > 0),
  import INTEGER NOT NULL CHECK (import <> 0),
  actor_id TEXT REFERENCES monitors (id),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX ajustos_monitor_mes ON ajustos (monitor_id, mes);
CREATE INDEX ajustos_mes ON ajustos (mes);

CREATE TRIGGER ajustos_mes_barrat_ins BEFORE INSERT ON ajustos
WHEN EXISTS (SELECT 1 FROM liquidacions l WHERE l.monitor_id = NEW.monitor_id AND l.mes = NEW.mes AND l.estat IN ('Revisada', 'Pagada'))
BEGIN SELECT RAISE(ABORT, 'ajustos: mes barrat'); END;
CREATE TRIGGER ajustos_mes_barrat_del BEFORE DELETE ON ajustos
WHEN EXISTS (SELECT 1 FROM liquidacions l WHERE l.monitor_id = OLD.monitor_id AND l.mes = OLD.mes AND l.estat IN ('Revisada', 'Pagada'))
BEGIN SELECT RAISE(ABORT, 'ajustos: mes barrat'); END;
CREATE TRIGGER ajustos_no_modificar BEFORE UPDATE ON ajustos
BEGIN SELECT RAISE(ABORT, 'ajustos: esborrar e tornar a crear'); END;

-- ---------------------------------------------------------------- Sesiones

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  -- Clave estable: activitat|data|p<plaça> (o activitat|data|<id> para clases extra). Nunca depende de la hora.
  clau TEXT NOT NULL UNIQUE,
  activitat_id TEXT NOT NULL REFERENCES activitats (id),
  data TEXT NOT NULL CHECK (data GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  -- NULL en clases extra (Extraordinària / Recuperacion).
  placa INTEGER CHECK (placa IS NULL OR placa BETWEEN 1 AND 4),
  inici TEXT NOT NULL CHECK (inici GLOB '[0-2][0-9]:[0-5][0-9]'),
  fi TEXT NOT NULL CHECK (fi GLOB '[0-2][0-9]:[0-5][0-9]'),
  minuts INTEGER NOT NULL CHECK (minuts BETWEEN 0 AND 720),
  -- Monitor habitual de la plaza ese día.
  titular_id TEXT NOT NULL REFERENCES monitors (id),
  -- Quien la impartió (y cobra, si procede).
  monitor_id TEXT NOT NULL REFERENCES monitors (id),
  tipus TEXT NOT NULL CHECK (tipus IN ('Ordinària', 'Extraordinària', 'Recuperacion', 'Cancelada')),
  substitucio INTEGER NOT NULL DEFAULT 0 CHECK (substitucio IN (0, 1)),
  validacio TEXT CHECK (validacio IS NULL OR validacio IN ('Pendenta', 'Validada')),
  aprovacio TEXT CHECK (aprovacio IS NULL OR aprovacio IN ('Pendenta', 'Aprovada', 'Refusada')),
  automatica INTEGER NOT NULL DEFAULT 1 CHECK (automatica IN (0, 1)),
  -- Tocada a mano: el generador ya no la reasigna ni le cambia la hora.
  manual INTEGER NOT NULL DEFAULT 0 CHECK (manual IN (0, 1)),
  substitucio_temporal_id TEXT REFERENCES substitucions_temporals (id),
  detall TEXT NOT NULL DEFAULT '',
  versio INTEGER NOT NULL DEFAULT 1,
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  -- Una sesión por actividad, fecha y plaza (las extras, con plaza NULL, se distinguen por la clave).
  UNIQUE (activitat_id, data, placa),
  CHECK (fi > inici OR tipus = 'Cancelada'),
  -- Ordinarias: con plaza y sin aprobación; extras: sin plaza y con aprobación.
  CHECK ((placa IS NOT NULL AND aprovacio IS NULL) OR (placa IS NULL AND aprovacio IS NOT NULL)),
  CHECK (validacio IS NULL OR substitucio = 1),
  CHECK (substitucio_temporal_id IS NULL OR substitucio = 1)
) STRICT;
CREATE INDEX sessions_data ON sessions (data);
CREATE INDEX sessions_monitor_data ON sessions (monitor_id, data);
CREATE INDEX sessions_titular_data ON sessions (titular_id, data);
CREATE INDEX sessions_per_resoldre ON sessions (data) WHERE validacio = 'Pendenta' OR aprovacio = 'Pendenta';

-- Mes cerrado (Revisada o Pagada) para cualquiera de los monitores implicados: ni altas, ni cambios, ni bajas.
CREATE TRIGGER sessions_mes_barrat_ins BEFORE INSERT ON sessions
WHEN EXISTS (SELECT 1 FROM liquidacions l WHERE l.mes = substr(NEW.data, 1, 7) AND l.estat IN ('Revisada', 'Pagada')
             AND l.monitor_id IN (NEW.monitor_id, NEW.titular_id))
BEGIN SELECT RAISE(ABORT, 'sessions: mes barrat'); END;
CREATE TRIGGER sessions_mes_barrat_upd BEFORE UPDATE ON sessions
WHEN EXISTS (SELECT 1 FROM liquidacions l WHERE l.estat IN ('Revisada', 'Pagada') AND (
       (l.mes = substr(OLD.data, 1, 7) AND l.monitor_id IN (OLD.monitor_id, OLD.titular_id))
    OR (l.mes = substr(NEW.data, 1, 7) AND l.monitor_id IN (NEW.monitor_id, NEW.titular_id))))
BEGIN SELECT RAISE(ABORT, 'sessions: mes barrat'); END;
CREATE TRIGGER sessions_mes_barrat_del BEFORE DELETE ON sessions
WHEN EXISTS (SELECT 1 FROM liquidacions l WHERE l.mes = substr(OLD.data, 1, 7) AND l.estat IN ('Revisada', 'Pagada')
             AND l.monitor_id IN (OLD.monitor_id, OLD.titular_id))
BEGIN SELECT RAISE(ABORT, 'sessions: mes barrat'); END;

-- ---------------------------------------------------------------- Censo propio y familias

CREATE TABLE alumnes (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL CHECK (length(trim(nom)) > 0),
  classe TEXT NOT NULL CHECK (length(trim(classe)) > 0),
  nivell TEXT NOT NULL DEFAULT '',
  estat TEXT NOT NULL DEFAULT 'Actiu' CHECK (estat IN ('Actiu', 'Baixa')),
  archivat INTEGER NOT NULL DEFAULT 0 CHECK (archivat IN (0, 1)),
  -- claveAlumno(nom, classe) de @garona/reglas-aee: sin acentos ni mayúsculas. Evita duplicados en el mismo grupo.
  clau_nom TEXT NOT NULL UNIQUE,
  -- Idempotencia de altas (doble clic, importación repetida).
  clau_peticio TEXT UNIQUE,
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX alumnes_llista ON alumnes (archivat, classe, nom);

CREATE TABLE socis (
  id TEXT PRIMARY KEY,
  temporada_id TEXT NOT NULL REFERENCES temporades (id),
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  soci INTEGER NOT NULL CHECK (soci IN (0, 1)),
  import INTEGER NOT NULL CHECK (import >= 0),
  exempt INTEGER NOT NULL DEFAULT 0 CHECK (exempt IN (0, 1)),
  motiu TEXT NOT NULL DEFAULT '',
  UNIQUE (temporada_id, alumne_id)
) STRICT;
CREATE INDEX socis_alumne ON socis (alumne_id);

-- Tarifas familiares por temporada (el precio del pack está en temporades.config).
CREATE TABLE tarifes (
  id TEXT PRIMARY KEY,
  temporada_id TEXT NOT NULL REFERENCES temporades (id),
  activitat_id TEXT NOT NULL REFERENCES activitats (id),
  frequencia TEXT NOT NULL CHECK (frequencia IN ('Mensuau', 'Annau')),
  import INTEGER NOT NULL CHECK (import > 0),
  UNIQUE (temporada_id, activitat_id, frequencia)
) STRICT;

CREATE TABLE inscripcions (
  id TEXT PRIMARY KEY,
  temporada_id TEXT NOT NULL REFERENCES temporades (id),
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  -- Actividad, o NULL con pack = 1 (las actividades del pack están en temporades.config).
  activitat_id TEXT REFERENCES activitats (id),
  pack INTEGER NOT NULL DEFAULT 0 CHECK (pack IN (0, 1)),
  inici TEXT NOT NULL CHECK (inici GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  fi TEXT NOT NULL CHECK (fi GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  -- 'Anullada' = eliminada (nunca se borra: sus cargos la referencian).
  estat TEXT NOT NULL DEFAULT 'Actiu' CHECK (estat IN ('Actiu', 'Baixa', 'Anullada')),
  frequencia TEXT NOT NULL CHECK (frequencia IN ('Mensuau', 'Annau', 'Pack')),
  import INTEGER NOT NULL CHECK (import >= 0),
  exempt INTEGER NOT NULL DEFAULT 0 CHECK (exempt IN (0, 1)),
  motiu TEXT NOT NULL DEFAULT '',
  clau_peticio TEXT UNIQUE,
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (fi >= inici),
  CHECK ((pack = 1 AND activitat_id IS NULL AND frequencia = 'Pack') OR (pack = 0 AND activitat_id IS NOT NULL AND frequencia <> 'Pack'))
) STRICT;
CREATE INDEX inscripcions_alumne ON inscripcions (alumne_id, temporada_id);
CREATE INDEX inscripcions_activitat ON inscripcions (activitat_id, inici, fi) WHERE estat <> 'Anullada';
CREATE INDEX inscripcions_pack ON inscripcions (temporada_id, inici, fi) WHERE pack = 1 AND estat <> 'Anullada';
CREATE INDEX inscripcions_temporada ON inscripcions (temporada_id, activitat_id);

-- Sin dos inscripciones vivas del mismo alumno en la misma actividad (o pack) con fechas solapadas.
CREATE TRIGGER inscripcions_sense_solapes BEFORE INSERT ON inscripcions
WHEN NEW.estat <> 'Anullada' AND EXISTS (
  SELECT 1 FROM inscripcions i
  WHERE i.alumne_id = NEW.alumne_id AND i.temporada_id = NEW.temporada_id AND i.estat <> 'Anullada'
    AND i.pack = NEW.pack AND (NEW.pack = 1 OR i.activitat_id = NEW.activitat_id)
    AND i.inici <= NEW.fi AND NEW.inici <= i.fi
)
BEGIN SELECT RAISE(ABORT, 'inscripcions: solape'); END;
CREATE TRIGGER inscripcions_no_esborrar BEFORE DELETE ON inscripcions
BEGIN SELECT RAISE(ABORT, 'inscripcions: se marquen coma Anullada, non s''esborren'); END;

-- Cargos a familias. Nunca se borran: se anulan.
CREATE TABLE conceptes (
  id TEXT PRIMARY KEY,
  -- temporada|alumne|activitat|inscripcio|periode (cuota: temporada|alumne|member). Deduplica cargos.
  clau TEXT NOT NULL UNIQUE,
  temporada_id TEXT NOT NULL REFERENCES temporades (id),
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  tipus TEXT NOT NULL CHECK (tipus IN ('activitat', 'pack', 'quota')),
  activitat_id TEXT REFERENCES activitats (id),
  inscripcio_id TEXT REFERENCES inscripcions (id),
  periode TEXT NOT NULL CHECK (periode = 'annual' OR periode GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  etiqueta TEXT NOT NULL,
  original INTEGER NOT NULL CHECK (original >= 0),
  import INTEGER NOT NULL CHECK (import >= 0),
  exempt INTEGER NOT NULL DEFAULT 0 CHECK (exempt IN (0, 1)),
  saldat INTEGER NOT NULL DEFAULT 0 CHECK (saldat IN (0, 1)),
  anullat INTEGER NOT NULL DEFAULT 0 CHECK (anullat IN (0, 1)),
  motiu TEXT NOT NULL DEFAULT '',
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((tipus = 'activitat') = (activitat_id IS NOT NULL)),
  CHECK ((tipus = 'quota') = (inscripcio_id IS NULL)),
  CHECK (tipus <> 'quota' OR periode = 'annual')
) STRICT;
CREATE INDEX conceptes_alumne ON conceptes (alumne_id, temporada_id);
CREATE INDEX conceptes_temporada ON conceptes (temporada_id, periode) WHERE anullat = 0;
CREATE INDEX conceptes_inscripcio ON conceptes (inscripcio_id);
CREATE TRIGGER conceptes_no_esborrar BEFORE DELETE ON conceptes
BEGIN SELECT RAISE(ABORT, 'conceptes: se anullen, non s''esborren'); END;

-- Pagos. Idempotentes por clau (temporada|requestId); solo se anulan con motivo.
CREATE TABLE cobraments (
  id TEXT PRIMARY KEY,
  clau TEXT NOT NULL UNIQUE,
  concepte_id TEXT NOT NULL REFERENCES conceptes (id),
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  data TEXT NOT NULL CHECK (data GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  metode TEXT NOT NULL CHECK (metode IN ('Efectiu', 'Transferéncia', 'D’auti')),
  import INTEGER NOT NULL CHECK (import > 0),
  anullat INTEGER NOT NULL DEFAULT 0 CHECK (anullat IN (0, 1)),
  motiu TEXT NOT NULL DEFAULT '',
  actor_id TEXT REFERENCES monitors (id),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (anullat = 0 OR length(trim(motiu)) > 0)
) STRICT;
CREATE INDEX cobraments_concepte ON cobraments (concepte_id) WHERE anullat = 0;
CREATE INDEX cobraments_alumne ON cobraments (alumne_id, data);
CREATE INDEX cobraments_data ON cobraments (data);

-- Nunca más de lo que se debe (también con dos peticiones simultáneas).
CREATE TRIGGER cobraments_no_supera BEFORE INSERT ON cobraments
WHEN NEW.import + coalesce((SELECT sum(c.import) FROM cobraments c WHERE c.concepte_id = NEW.concepte_id AND c.anullat = 0), 0)
     > (SELECT CASE WHEN k.exempt = 1 OR k.anullat = 1 THEN 0 ELSE k.import END FROM conceptes k WHERE k.id = NEW.concepte_id)
BEGIN SELECT RAISE(ABORT, 'cobraments: supèra eth pendent'); END;
-- Solo se puede anular (una vez, con motivo); nada más cambia.
CREATE TRIGGER cobraments_sonque_anullar BEFORE UPDATE ON cobraments
WHEN NOT (OLD.anullat = 0 AND NEW.anullat = 1
  AND NEW.id = OLD.id AND NEW.clau = OLD.clau AND NEW.concepte_id = OLD.concepte_id AND NEW.alumne_id = OLD.alumne_id
  AND NEW.data = OLD.data AND NEW.metode = OLD.metode AND NEW.import = OLD.import AND NEW.creat = OLD.creat
  AND NEW.actor_id IS OLD.actor_id)
BEGIN SELECT RAISE(ABORT, 'cobraments: sonque se pòden anullar'); END;
CREATE TRIGGER cobraments_no_esborrar BEFORE DELETE ON cobraments
BEGIN SELECT RAISE(ABORT, 'cobraments: se anullen, non s''esborren'); END;

-- ---------------------------------------------------------------- Asistencia y pruebas

CREATE TABLE assistencia (
  id TEXT PRIMARY KEY,
  sessio_id TEXT NOT NULL REFERENCES sessions (id),
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  estat TEXT NOT NULL CHECK (estat IN ('Pendent', 'PRESENT', 'ABSENT')),
  -- Quien guardó la lista.
  monitor_id TEXT REFERENCES monitors (id),
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (sessio_id, alumne_id)
) STRICT;
CREATE INDEX assistencia_alumne ON assistencia (alumne_id);

CREATE TABLE proves (
  id TEXT PRIMARY KEY,
  sessio_id TEXT NOT NULL REFERENCES sessions (id),
  activitat_id TEXT NOT NULL REFERENCES activitats (id),
  alumne_id TEXT NOT NULL REFERENCES alumnes (id),
  data TEXT NOT NULL CHECK (data GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  monitor_id TEXT NOT NULL REFERENCES monitors (id),
  estat TEXT NOT NULL DEFAULT 'Pendent' CHECK (estat IN ('Pendent', 'Revisat', 'Inscrit', 'Descartat', 'Anullada')),
  inscripcio_id TEXT REFERENCES inscripcions (id),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (estat <> 'Inscrit' OR inscripcio_id IS NOT NULL)
) STRICT;
-- Una prueba viva por sesión y alumno (las anuladas no cuentan).
CREATE UNIQUE INDEX proves_viva ON proves (sessio_id, alumne_id) WHERE estat <> 'Anullada';
CREATE INDEX proves_pendents ON proves (creat) WHERE estat = 'Pendent';
CREATE INDEX proves_alumne ON proves (alumne_id);

-- ---------------------------------------------------------------- Acceso

-- Los hashes se calculan en el servidor (PBKDF2-SHA256 con WebCrypto); las reglas solo deciden intentos y bloqueos.
CREATE TABLE credencials (
  monitor_id TEXT PRIMARY KEY REFERENCES monitors (id),
  pin_hash TEXT,
  pin_salt TEXT,
  pin_iteracions INTEGER CHECK (pin_iteracions IS NULL OR pin_iteracions >= 100000),
  codi_activacio_hash TEXT,
  codi_activacio_salt TEXT,
  codi_caduca TEXT,
  intents INTEGER NOT NULL DEFAULT 0 CHECK (intents >= 0),
  -- Bloqueo hasta un código nuevo de la administración.
  bloquejada INTEGER NOT NULL DEFAULT 0 CHECK (bloquejada IN (0, 1)),
  -- Pausa temporal tras varios fallos.
  bloquejat_fins TEXT,
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((pin_hash IS NULL) = (pin_salt IS NULL) AND (pin_hash IS NULL) = (pin_iteracions IS NULL)),
  CHECK ((codi_activacio_hash IS NULL) = (codi_activacio_salt IS NULL) AND (codi_activacio_hash IS NULL) = (codi_caduca IS NULL))
) STRICT;

-- Sesiones de navegador (cookie HttpOnly). Solo se guarda el sha256 del token.
CREATE TABLE sessions_auth (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  monitor_id TEXT NOT NULL REFERENCES monitors (id),
  creat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  caduca TEXT NOT NULL,
  revocada INTEGER NOT NULL DEFAULT 0 CHECK (revocada IN (0, 1)),
  CHECK (caduca > creat)
) STRICT;
CREATE INDEX sessions_auth_monitor ON sessions_auth (monitor_id) WHERE revocada = 0;
CREATE INDEX sessions_auth_caduca ON sessions_auth (caduca);

-- Fallos de acceso por IP (límite por ventana). `ip` = HMAC de la IP con un secreto: no se guarda la IP.
CREATE TABLE intents_ip (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
CREATE INDEX intents_ip_ip_at ON intents_ip (ip, at);
CREATE INDEX intents_ip_at ON intents_ip (at);

-- ---------------------------------------------------------------- Registro de cambios (solo añadir)

CREATE TABLE registre (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actor_id TEXT,
  actor_nom TEXT NOT NULL,
  accio TEXT NOT NULL,
  entitat TEXT,
  entitat_id TEXT,
  detall TEXT NOT NULL DEFAULT '',
  -- {abans, despres} u otros datos estructurados.
  dades TEXT CHECK (dades IS NULL OR json_valid(dades))
) STRICT;
CREATE INDEX registre_at ON registre (at);
CREATE INDEX registre_entitat ON registre (entitat, entitat_id);
CREATE INDEX registre_actor ON registre (actor_id, at);
CREATE TRIGGER registre_no_modificar BEFORE UPDATE ON registre
BEGIN SELECT RAISE(ABORT, 'registre: sonque se pòt apondre'); END;
CREATE TRIGGER registre_no_esborrar BEFORE DELETE ON registre
BEGIN SELECT RAISE(ABORT, 'registre: sonque se pòt apondre'); END;
