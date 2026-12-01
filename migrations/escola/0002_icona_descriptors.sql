-- Scenaris · rediseño «Pati de colors» (ADR 0010): cada escenario lleva su icono además del color (se usa en
-- elecciones, rúbrica, informes y web del alumnado) y cada indicador puede llevar el descriptor de sus 4 niveles.
-- La lista de iconos vive en packages/reglas-escenarios (ICONOS_ESCENARIO); aquí solo se exige una clave corta en
-- minúsculas, para no tener que migrar al añadir uno.

ALTER TABLE escenaris ADD COLUMN icona TEXT NOT NULL DEFAULT 'estela'
  CHECK (length(icona) BETWEEN 1 AND 20 AND NOT icona GLOB '*[^a-z]*');

-- JSON con 4 textos (niveles 1..4) o NULL si la rúbrica no tiene descriptores.
ALTER TABLE indicadors ADD COLUMN descriptors TEXT
  CHECK (descriptors IS NULL OR (json_valid(descriptors) AND json_type(descriptors) = 'array' AND json_array_length(descriptors) = 4));
