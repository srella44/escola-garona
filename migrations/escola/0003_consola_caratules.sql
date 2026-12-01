-- Scenaris · consola de la dirección completa (ADR 0011): apellidos del alumnado aparte, carátulas de los
-- escenarios (el cartel de cada uno, en la propia base, como los documentos de la AEE) y la forma con que se
-- ven. Las reglas viven en packages/reglas-escenarios (gestion.ts, importacion.ts); aquí, lo duro.

-- Apellidos aparte: `nom` pasa a ser el nombre de pila de las altas nuevas (las filas anteriores lo guardan
-- todo en `nom` y se ven igual). Sirve para el usuario escolar sugerido y para que el alumno vea solo
-- «Nòm I.» en su web.
ALTER TABLE alumnes ADD COLUMN cognoms TEXT NOT NULL DEFAULT '' CHECK (length(cognoms) <= 120);

-- Carátula (cartel) de cada escenario: una por escenario; subir otra la sustituye y quitarla vuelve a la
-- ilustración generada. La interfaz la reduce antes (WebP ~300 KB, 1200 px); el servidor comprueba el tipo
-- por los bytes y el tamaño (D1 admite filas de hasta 2 MB). `versio` (SHA-256) es el ETag y va en la URL:
-- el navegador la guarda un año y una carátula nueva cambia de dirección.
CREATE TABLE caratules (
  escenari_id TEXT PRIMARY KEY REFERENCES escenaris (id),
  mime TEXT NOT NULL CHECK (mime IN ('image/webp', 'image/jpeg', 'image/png')),
  mida INTEGER NOT NULL CHECK (mida BETWEEN 1 AND 600000),
  contingut BLOB NOT NULL CHECK (length(contingut) = mida),
  versio TEXT NOT NULL CHECK (length(versio) BETWEEN 8 AND 64 AND NOT versio GLOB '*[^0-9a-f]*'),
  amplada INTEGER CHECK (amplada IS NULL OR amplada BETWEEN 1 AND 4000),
  nautada INTEGER CHECK (nautada IS NULL OR nautada BETWEEN 1 AND 4000),
  pujat_per TEXT REFERENCES docents (id),
  pujat_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

-- Configuración: se rehace la tabla para admitir la clave nueva (SQLite no cambia un CHECK en su sitio).
CREATE TABLE configuracio_nova (
  clau TEXT PRIMARY KEY CHECK (clau IN ('enlac', 'mode_mitjana', 'forma_caratula')),
  valor TEXT NOT NULL,
  CHECK (clau <> 'forma_caratula' OR valor IN ('adhesiu', 'polaroid', 'arc'))
) STRICT;
INSERT INTO configuracio_nova (clau, valor) SELECT clau, valor FROM configuracio;
DROP TABLE configuracio;
ALTER TABLE configuracio_nova RENAME TO configuracio;
INSERT INTO configuracio (clau, valor) VALUES ('forma_caratula', 'adhesiu');
