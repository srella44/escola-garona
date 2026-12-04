-- Quién y cuándo barró cada trimestre (se ve en la consola y en el aviso «… barrat · sonque consulta»).
-- Compatible: columnas nuevas opcionales; el código anterior no las lee ni las escribe.
ALTER TABLE trimestres ADD COLUMN barrat_at TEXT;
ALTER TABLE trimestres ADD COLUMN barrat_per TEXT;
