-- Estado explícito de cada turno (ronda 3): «Pròxim» (aún no abierto: no se elige), «Dubèrt» (se elige: web del
-- alumnado y tutores) o «Acabat» (pasado: se consulta, no se asigna). Solo añade una columna con valor por defecto:
-- compatible hacia atrás (la versión anterior la ignora y sigue usando obert_alumnat). La app deduce el estado
-- efectivo: obert_alumnat = 1 → «Dubèrt»; si no, «Acabat» si lo pone, y si no «Pròxim».
ALTER TABLE torns ADD COLUMN estat TEXT NOT NULL DEFAULT 'Pròxim' CHECK (estat IN ('Pròxim', 'Dubèrt', 'Acabat'));
UPDATE torns SET estat = 'Dubèrt' WHERE obert_alumnat = 1;
