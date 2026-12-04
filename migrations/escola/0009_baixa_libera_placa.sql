-- Scenaris · la baja de un alumno libera su plaza al momento (ADR 0017). Los triggers de cupo solo cuentan las
-- elecciones del alumnado ACTIVO (`alumnes.actiu = 1`): la elección de un alumno de baja se conserva (con sus
-- evaluaciones, textos e informes) pero ya no ocupa plaza, ni en el cupo de 3 ni en la «4.ª plaza por nivel».
--
-- Si el alumno vuelve de alta, su elección vuelve a contar tal cual, aunque la clase quede por encima del cupo
-- (p. ex. 4/3, «excepcion»): darle de alta no toca `eleccions` y estos triggers solo miran las elecciones que
-- se insertan o cambian de escenario, clase o turno. Mientras siga por encima, nadie más entra en esa clase,
-- escenario y turno sin plaza de la dirección.
--
-- Compatible hacia atrás: mismos nombres y mismos mensajes; solo cuentan menos filas. Con esta migración
-- aplicada y el código anterior aún desplegado, las reglas de la app siguen contando la plaza del alumnado de
-- baja (`plazasBajas`): solo son más estrictas que la base hasta publicar el código nuevo. Por eso el orden
-- seguro es «aplicar la migración, después publicar».

DROP TRIGGER eleccions_cupo_inserir;
CREATE TRIGGER eleccions_cupo_inserir BEFORE INSERT ON eleccions WHEN NEW.escenari_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'cupo: COMPLET') WHERE NEW.placa = 'normal' AND (
    SELECT count(*) FROM eleccions WHERE classe_id = NEW.classe_id AND escenari_id = NEW.escenari_id
      AND trimestre_id = NEW.trimestre_id AND torn = NEW.torn AND alumne_id <> NEW.alumne_id
      AND alumne_id IN (SELECT id FROM alumnes WHERE actiu = 1)) >= 3;
  SELECT RAISE(ABORT, 'cupo: QUARTA') WHERE NEW.placa = 'quarta' AND ((
    SELECT count(*) FROM eleccions WHERE classe_id = NEW.classe_id AND escenari_id = NEW.escenari_id
      AND trimestre_id = NEW.trimestre_id AND torn = NEW.torn AND alumne_id <> NEW.alumne_id
      AND alumne_id IN (SELECT id FROM alumnes WHERE actiu = 1)) <> 3
    OR EXISTS (SELECT 1 FROM eleccions e JOIN classes c ON c.id = e.classe_id JOIN alumnes a ON a.id = e.alumne_id AND a.actiu = 1
      WHERE c.nivell = (SELECT nivell FROM classes WHERE id = NEW.classe_id) AND e.classe_id <> NEW.classe_id
        AND e.escenari_id = NEW.escenari_id AND e.trimestre_id = NEW.trimestre_id AND e.torn = NEW.torn
      GROUP BY e.classe_id HAVING count(*) > 3));
END;

DROP TRIGGER eleccions_cupo_cambiar;
CREATE TRIGGER eleccions_cupo_cambiar BEFORE UPDATE ON eleccions
WHEN NEW.escenari_id IS NOT NULL AND (OLD.escenari_id IS NOT NEW.escenari_id OR OLD.placa IS NOT NEW.placa
  OR OLD.classe_id IS NOT NEW.classe_id OR OLD.trimestre_id IS NOT NEW.trimestre_id OR OLD.torn IS NOT NEW.torn)
BEGIN
  SELECT RAISE(ABORT, 'cupo: COMPLET') WHERE NEW.placa = 'normal' AND (
    SELECT count(*) FROM eleccions WHERE classe_id = NEW.classe_id AND escenari_id = NEW.escenari_id
      AND trimestre_id = NEW.trimestre_id AND torn = NEW.torn AND alumne_id <> NEW.alumne_id
      AND alumne_id IN (SELECT id FROM alumnes WHERE actiu = 1)) >= 3;
  SELECT RAISE(ABORT, 'cupo: QUARTA') WHERE NEW.placa = 'quarta' AND ((
    SELECT count(*) FROM eleccions WHERE classe_id = NEW.classe_id AND escenari_id = NEW.escenari_id
      AND trimestre_id = NEW.trimestre_id AND torn = NEW.torn AND alumne_id <> NEW.alumne_id
      AND alumne_id IN (SELECT id FROM alumnes WHERE actiu = 1)) <> 3
    OR EXISTS (SELECT 1 FROM eleccions e JOIN classes c ON c.id = e.classe_id JOIN alumnes a ON a.id = e.alumne_id AND a.actiu = 1
      WHERE c.nivell = (SELECT nivell FROM classes WHERE id = NEW.classe_id) AND e.classe_id <> NEW.classe_id
        AND e.escenari_id = NEW.escenari_id AND e.trimestre_id = NEW.trimestre_id AND e.torn = NEW.torn
      GROUP BY e.classe_id HAVING count(*) > 3));
END;
