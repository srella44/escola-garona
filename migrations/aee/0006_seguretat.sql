-- AEE · revisión de seguridad (2026-11-30, ADR 0008). Añade tablas, columnas, índices y triggers; los únicos
-- datos que toca son los bloqueos permanentes de acceso, que pasan a ser temporales (1 h desde ahora).
--  1. Acceso: sin bloqueos permanentes; límite de peticiones por IP y minuto (`peticions_ip`); purga de
--     `intents_usuari` por antigüedad (índice); caducidad por inactividad de las sesiones (`darrer_us`).
--  2. IBAN: fecha del último cambio y aviso pendiente para el monitor.
--  3. Cargos y pagos: un cargo con pagos vivos no se anula, no se exime ni baja por debajo de lo pagado;
--     no se cobra un cargo anulado, exento o saldado.
--  4. Liquidaciones: lo congelado (instantánea, fechas, correcciones) de una liquidación Revisada o Pagada
--     solo cambia con las transiciones de la máquina de estados (la corrección de un pago incluida).

-- ---------------------------------------------------------------- 1. Acceso

-- Bloqueos permanentes → temporales (nunca más se ponen: la política solo bloquea por tiempo).
UPDATE credencials SET bloquejada = 0,
  bloquejat_fins = max(coalesce(bloquejat_fins, ''), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+60 minutes'))
WHERE bloquejada = 1;
UPDATE intents_usuari SET bloquejada = 0,
  bloquejat_fins = max(coalesce(bloquejat_fins, ''), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+60 minutes'))
WHERE bloquejada = 1;

-- Purga oportunista de los contadores «fantasma» caducados (24 h sin fallos y sin bloqueo vigente).
CREATE INDEX intents_usuari_modificat ON intents_usuari (modificat);

-- Peticiones a /api/acceso/* por IP (HMAC; IPv6 por prefijo /64) y minuto ('YYYY-MM-DDTHH:MM').
CREATE TABLE peticions_ip (
  ip TEXT NOT NULL,
  minut TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 1 CHECK (n >= 1),
  PRIMARY KEY (ip, minut)
) STRICT, WITHOUT ROWID;
CREATE INDEX peticions_ip_minut ON peticions_ip (minut);

-- Último uso de la sesión del navegador (se actualiza como mucho una vez por hora): los monitores
-- caducan además a los 14 días sin usarla. NULL = el instante de creación.
ALTER TABLE sessions_auth ADD COLUMN darrer_us TEXT;

-- ---------------------------------------------------------------- 2. IBAN

-- Instante del último cambio del IBAN y aviso pendiente de leer por el propio monitor.
ALTER TABLE monitors ADD COLUMN iban_canviat TEXT;
ALTER TABLE monitors ADD COLUMN iban_avis INTEGER NOT NULL DEFAULT 0 CHECK (iban_avis IN (0, 1));

-- ---------------------------------------------------------------- 3. Cargos y pagos

-- Lo que se debe de un cargo nunca queda por debajo de lo ya pagado (pagos vivos): ni anularlo, ni
-- eximirlo, ni rebajarlo (también con dos peticiones simultáneas: anular y cobrar a la vez).
CREATE TRIGGER conceptes_no_menys_que_pagat BEFORE UPDATE OF anullat, exempt, import ON conceptes
WHEN (CASE WHEN NEW.anullat = 1 OR NEW.exempt = 1 THEN 0 ELSE NEW.import END)
     < coalesce((SELECT sum(c.import) FROM cobraments c WHERE c.concepte_id = NEW.id AND c.anullat = 0), 0)
BEGIN SELECT RAISE(ABORT, 'conceptes: supèra eth pagat'); END;

-- Un cargo anulado, exento o saldado no admite pagos nuevos.
CREATE TRIGGER cobraments_concepte_viu BEFORE INSERT ON cobraments
WHEN EXISTS (SELECT 1 FROM conceptes k WHERE k.id = NEW.concepte_id AND (k.anullat = 1 OR k.exempt = 1 OR k.saldat = 1))
BEGIN SELECT RAISE(ABORT, 'cobraments: crubament barrat'); END;

-- ---------------------------------------------------------------- 4. Liquidaciones

-- Revisada o Pagada sin cambiar de estado: lo congelado no cambia (las observaciones, sí: son notas).
CREATE TRIGGER liquidacions_barrada_immutable BEFORE UPDATE ON liquidacions
WHEN OLD.estat IN ('Revisada', 'Pagada') AND NEW.estat = OLD.estat AND (
     NEW.monitor_id <> OLD.monitor_id OR NEW.mes <> OLD.mes
  OR NEW.instantania IS NOT OLD.instantania OR NEW.data_pagament IS NOT OLD.data_pagament
  OR NEW.data_enviament IS NOT OLD.data_enviament OR NEW.correccions IS NOT OLD.correccions)
BEGIN SELECT RAISE(ABORT, 'liquidacions: barrada'); END;

-- Al pagar (Revisada → Pagada) la instantánea no cambia; al corregir (Pagada → Revisada) tampoco: solo
-- se añade la corrección y se quita la fecha de pago (la instantánea nueva llega al volver a Revisada
-- desde Enviada).
CREATE TRIGGER liquidacions_pagament_immutable BEFORE UPDATE ON liquidacions
WHEN ((OLD.estat = 'Revisada' AND NEW.estat = 'Pagada') OR (OLD.estat = 'Pagada' AND NEW.estat = 'Revisada'))
  AND (NEW.instantania IS NOT OLD.instantania OR NEW.monitor_id <> OLD.monitor_id OR NEW.mes <> OLD.mes)
BEGIN SELECT RAISE(ABORT, 'liquidacions: barrada'); END;
