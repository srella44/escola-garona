-- Avisos de la campana que cada docente ha borrado (ronda 2, punto O). Solo añade una tabla: compatible hacia atrás.
-- La clave del aviso cambia cuando cambia la situación (lleva recuentos o ids), así que un aviso borrado solo
-- vuelve si la situación cambia. Las filas de más de 180 días se purgan al borrar otro aviso.
CREATE TABLE IF NOT EXISTS avisos_descartats (
  docent_id TEXT NOT NULL REFERENCES docents (id),
  clau TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (docent_id, clau)
);
