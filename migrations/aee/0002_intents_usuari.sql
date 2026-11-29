-- AEE · fase 4: intentos de acceso de usuarios sin credencial (inexistentes, inactivos o sin código).
-- Con ellos la pausa y el bloqueo responden igual exista o no el usuario (ADR 0005): sin enumeración.
-- El usuario no se guarda en claro: `usuari_hmac` = HMAC-SHA256(IP_CLAU, usuario normalizado).

CREATE TABLE intents_usuari (
  usuari_hmac TEXT PRIMARY KEY,
  intents INTEGER NOT NULL DEFAULT 0 CHECK (intents >= 0),
  bloquejada INTEGER NOT NULL DEFAULT 0 CHECK (bloquejada IN (0, 1)),
  bloquejat_fins TEXT,
  modificat TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
