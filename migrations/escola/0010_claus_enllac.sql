-- Scenaris · claves de enlace con Tutoria (ADR 0022). Cada docente puede tener UNA clave activa con la que su
-- Tutoria lee, solo lectura, los datos de su tutoría efectiva (GET /api/enllac/tutoria con «Authorization: Bearer»).
-- Solo se guarda el SHA-256 de la clave (32 bytes aleatorios, como los tokens de sesión); la clave se enseña una sola
-- vez al crearla. Revocar = `revocada` con el instante (no se borran: quedan como historial). `darrer_us` = último uso.
-- Solo añade una tabla: compatible hacia atrás.
CREATE TABLE IF NOT EXISTS claus_enllac (
  id TEXT PRIMARY KEY,
  docent_id TEXT NOT NULL REFERENCES docents (id),
  hash TEXT NOT NULL UNIQUE,
  pista TEXT NOT NULL,
  creat TEXT NOT NULL,
  darrer_us TEXT,
  revocada TEXT
);
CREATE INDEX IF NOT EXISTS claus_enllac_docent ON claus_enllac (docent_id);
-- Una sola clave activa por docente (la base lo garantiza aunque dos peticiones lleguen a la vez).
CREATE UNIQUE INDEX IF NOT EXISTS claus_enllac_activa ON claus_enllac (docent_id) WHERE revocada IS NULL;
