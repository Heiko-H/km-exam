-- Generated from data/*.json by pnpm db:seed:generate.

begin;

insert into public.permissions (code, sort) values
  ('is_admin', 0),
  ('read_techniques', 10),
  ('write_techniques', 11),
  ('write_tags', 12),
  ('participate_exams', 20),
  ('create_exams', 21),
  ('read_news', 30),
  ('write_news', 31),
  ('read_events', 40),
  ('write_events', 41),
  ('edit_users', 50)
on conflict (code) do update set sort = excluded.sort;

insert into public.roles (id, name, description, is_default, modification_date) values
  ('a0000000-0000-4000-8000-000000000001', 'Leser', 'Alle Leserechte', TRUE, now())
on conflict do nothing;

insert into public.role_permissions (role_id, permission)
select 'a0000000-0000-4000-8000-000000000001', code from (values ('read_techniques'), ('read_news'), ('read_events')) as defaults(code)
where not exists (select 1 from public.role_permissions where role_id = 'a0000000-0000-4000-8000-000000000001');

insert into public.techniques (id, title, teaser, details_html, modification_date) values
  ('e99e4547-c4b7-4646-89c9-5d5fc8473727', 'Abwehr von Haken', 'Auf Distanz und mit stabiler Deckung arbeiten.', '<p>Auf Distanz und mit stabiler Deckung arbeiten.</p>', '2026-11-26T00:00:00.000Z'),
  ('3ff4f311-f932-461a-8048-7ae3bbeb3de1', 'Taktisches gehen', 'Bewege dich kontrolliert und behalte den Gegner im Blick.', '<p>Bewege dich kontrolliert und behalte den Gegner im Blick.</p>', '2026-11-26T00:00:00.000Z'),
  ('fc421563-87de-4442-856b-d5c2b8a450ea', 'Fallschule nach vorne', 'Schütze Kopf und Gelenke bei der Vorwärtsrolle.', '<p>Schütze Kopf und Gelenke bei der Vorwärtsrolle.</p>', '2026-11-26T00:00:00.000Z'),
  ('714a416a-2e75-43b1-aed2-ed9b3e4e0217', 'Verteidigung gegen Frontkick', 'Distanz schließen und den Gegenangriff kontrolliert ausführen.', '<p>Distanz schließen und den Gegenangriff kontrolliert ausführen.</p>', '2026-11-26T00:00:00.000Z'),
  ('9d2873ec-de2b-4f78-8afc-62a30b56a37d', 'Verteidigung gegen Mittelstufekick', 'Achte auf Deckung und sichere Distanz nach der Abwehr.', '<p>Achte auf Deckung und sichere Distanz nach der Abwehr.</p>', '2026-11-26T00:00:00.000Z'),
  ('ed50f335-8332-4c3b-b8ed-cdc231dc7096', 'Abwehr gegen Angriff mit Baseballschläger', 'Sicherheit und Fluchtmöglichkeit haben Vorrang.', '<p>Sicherheit und Fluchtmöglichkeit haben Vorrang.</p>', '2026-11-26T00:00:00.000Z'),
  ('eff974d6-8792-4d40-a891-db9db20ae418', 'Boden Mount, würgen am Hals', 'Schütze den Hals und arbeite an einer kontrollierten Befreiung.', '<p>Schütze den Hals und arbeite an einer kontrollierten Befreiung.</p>', '2026-11-26T00:00:00.000Z'),
  ('a4f0c7b7-63c4-470f-8379-8907de12c578', 'Messbedrohnung (außen) am Hals', 'Vermeide unnötige Bewegungen und löse dich kontrolliert.', '<p>Vermeide unnötige Bewegungen und löse dich kontrolliert.</p>', '2026-11-26T00:00:00.000Z'),
  ('e2fd9c9c-747c-4493-beba-559c42ca98a5', 'Messerangriff Kommando', 'Setze eine klare Bewegung mit anschließender Flucht um.', '<p>Setze eine klare Bewegung mit anschließender Flucht um.</p>', '2026-11-26T00:00:00.000Z'),
  ('9ab8a517-7beb-4326-ac1f-44ae7cc2c04f', 'Messerangriff Eispickel', 'Schütze Kopf und Körper und verlasse die Gefahrenzone.', '<p>Schütze Kopf und Körper und verlasse die Gefahrenzone.</p>', '2026-11-26T00:00:00.000Z'),
  ('d03d31d0-cabf-49d6-aa57-415142affc2d', 'Bedrohung Pistole Kopf frontal', 'Priorität hat eine sichere Lagebeurteilung und Deeskalation.', '<p>Priorität hat eine sichere Lagebeurteilung und Deeskalation.</p>', '2026-11-26T00:00:00.000Z'),
  ('17f5ae0d-1072-4d11-8d1e-cec4229bfefc', 'Bedrohung Pistole Bauch frontal', 'Handle kontrolliert und nutze eine sichere Fluchtmöglichkeit.', '<p>Handle kontrolliert und nutze eine sichere Fluchtmöglichkeit.</p>', '2026-11-26T00:00:00.000Z'),
  ('5a6a83c5-4b79-42bd-8d76-de4dc2973e99', 'Sparring (2 Gegner)', 'Prüfung gegen zwei Gegner gleichzeitig.', '<p>Prüfung gegen zwei Gegner gleichzeitig.</p>', '2026-11-26T00:00:00.000Z'),
  ('e9342734-5e8c-4272-90ad-0aa3087c45c5', 'Sparring (3 Gegner)', 'Prüfung gegen drei Gegner gleichzeitig.', '<p>Prüfung gegen drei Gegner gleichzeitig.</p>', '2026-11-26T00:00:00.000Z'),
  ('5a6ea0aa-926d-40ea-bc89-4f2d002d8461', 'Schattenboxen', 'Techniken und Kombinationen ohne Partner ausführen.', '<p>Techniken und Kombinationen ohne Partner ausführen.</p>', '2026-11-26T00:00:00.000Z'),
  ('a052d4b1-14a0-41b7-97a4-23851cd323ba', 'Grappling', 'Bodenkampf mit einem Trainingspartner.', '<p>Bodenkampf mit einem Trainingspartner.</p>', '2026-11-26T00:00:00.000Z'),
  ('e383e3ca-d6a5-4fd6-88c3-21eb6cb6b339', 'Gegner-Zirkel', 'Mehrere Gegner nacheinander abwehren.', '<p>Mehrere Gegner nacheinander abwehren.</p>', '2026-11-26T00:00:00.000Z')
on conflict (id) do update set title = excluded.title, teaser = excluded.teaser, details_html = excluded.details_html, modification_date = excluded.modification_date where excluded.modification_date > public.techniques.modification_date;

insert into public.technique_translations (technique_id, language, title, teaser, details_html) values
  ('e99e4547-c4b7-4646-89c9-5d5fc8473727', 'en', 'Defense against hooks', 'Maintain distance and a stable guard.', '<p>Maintain distance and a stable guard.</p>'),
  ('e99e4547-c4b7-4646-89c9-5d5fc8473727', 'fr', 'Défense contre les crochets', 'Maintenez la distance et une garde stable.', '<p>Maintenez la distance et une garde stable.</p>'),
  ('e99e4547-c4b7-4646-89c9-5d5fc8473727', 'it', 'Difesa dai ganci', 'Mantieni la distanza e una guardia stabile.', '<p>Mantieni la distanza e una guardia stabile.</p>'),
  ('e99e4547-c4b7-4646-89c9-5d5fc8473727', 'es', 'Defensa contra ganchos', 'Mantén la distancia y una guardia estable.', '<p>Mantén la distancia y una guardia estable.</p>'),
  ('3ff4f311-f932-461a-8048-7ae3bbeb3de1', 'en', 'Tactical movement', 'Move in a controlled way and keep the opponent in view.', '<p>Move in a controlled way and keep the opponent in view.</p>'),
  ('3ff4f311-f932-461a-8048-7ae3bbeb3de1', 'fr', 'Déplacements tactiques', 'Déplacez-vous de manière contrôlée et gardez l’adversaire en vue.', '<p>Déplacez-vous de manière contrôlée et gardez l’adversaire en vue.</p>'),
  ('3ff4f311-f932-461a-8048-7ae3bbeb3de1', 'it', 'Spostamenti tattici', 'Muoviti in modo controllato e tieni l’avversario sotto controllo visivo.', '<p>Muoviti in modo controllato e tieni l’avversario sotto controllo visivo.</p>'),
  ('3ff4f311-f932-461a-8048-7ae3bbeb3de1', 'es', 'Desplazamiento táctico', 'Muévete de forma controlada y mantén al oponente a la vista.', '<p>Muévete de forma controlada y mantén al oponente a la vista.</p>'),
  ('fc421563-87de-4442-856b-d5c2b8a450ea', 'en', 'Forward breakfall', 'Protect your head and joints during the forward roll.', '<p>Protect your head and joints during the forward roll.</p>'),
  ('fc421563-87de-4442-856b-d5c2b8a450ea', 'fr', 'Chute avant', 'Protégez la tête et les articulations pendant la roulade avant.', '<p>Protégez la tête et les articulations pendant la roulade avant.</p>'),
  ('fc421563-87de-4442-856b-d5c2b8a450ea', 'it', 'Caduta in avanti', 'Proteggi la testa e le articolazioni durante la capriola in avanti.', '<p>Proteggi la testa e le articolazioni durante la capriola in avanti.</p>'),
  ('fc421563-87de-4442-856b-d5c2b8a450ea', 'es', 'Caída hacia delante', 'Protege la cabeza y las articulaciones durante la voltereta hacia delante.', '<p>Protege la cabeza y las articulaciones durante la voltereta hacia delante.</p>'),
  ('714a416a-2e75-43b1-aed2-ed9b3e4e0217', 'en', 'Defense against a front kick', 'Close the distance and perform the counterattack with control.', '<p>Close the distance and perform the counterattack with control.</p>'),
  ('714a416a-2e75-43b1-aed2-ed9b3e4e0217', 'fr', 'Défense contre un coup de pied frontal', 'Réduisez la distance et exécutez la contre-attaque avec contrôle.', '<p>Réduisez la distance et exécutez la contre-attaque avec contrôle.</p>'),
  ('714a416a-2e75-43b1-aed2-ed9b3e4e0217', 'it', 'Difesa da un calcio frontale', 'Riduci la distanza ed esegui il contrattacco in modo controllato.', '<p>Riduci la distanza ed esegui il contrattacco in modo controllato.</p>'),
  ('714a416a-2e75-43b1-aed2-ed9b3e4e0217', 'es', 'Defensa contra una patada frontal', 'Acorta la distancia y ejecuta el contraataque de forma controlada.', '<p>Acorta la distancia y ejecuta el contraataque de forma controlada.</p>'),
  ('9d2873ec-de2b-4f78-8afc-62a30b56a37d', 'en', 'Defense against a mid-level kick', 'Maintain your guard and create safe distance after the defense.', '<p>Maintain your guard and create safe distance after the defense.</p>'),
  ('9d2873ec-de2b-4f78-8afc-62a30b56a37d', 'fr', 'Défense contre un coup de pied au niveau moyen', 'Gardez votre garde et créez une distance de sécurité après la défense.', '<p>Gardez votre garde et créez une distance de sécurité après la défense.</p>'),
  ('9d2873ec-de2b-4f78-8afc-62a30b56a37d', 'it', 'Difesa da un calcio al livello medio', 'Mantieni la guardia e crea una distanza di sicurezza dopo la difesa.', '<p>Mantieni la guardia e crea una distanza di sicurezza dopo la difesa.</p>'),
  ('9d2873ec-de2b-4f78-8afc-62a30b56a37d', 'es', 'Defensa contra una patada a media altura', 'Mantén la guardia y crea una distancia segura después de defenderte.', '<p>Mantén la guardia y crea una distancia segura después de defenderte.</p>'),
  ('ed50f335-8332-4c3b-b8ed-cdc231dc7096', 'en', 'Defense against a baseball bat attack', 'Prioritize safety and an opportunity to escape.', '<p>Prioritize safety and an opportunity to escape.</p>'),
  ('ed50f335-8332-4c3b-b8ed-cdc231dc7096', 'fr', 'Défense contre une attaque à la batte de baseball', 'La sécurité et la possibilité de fuir sont prioritaires.', '<p>La sécurité et la possibilité de fuir sont prioritaires.</p>'),
  ('ed50f335-8332-4c3b-b8ed-cdc231dc7096', 'it', 'Difesa da un attacco con mazza da baseball', 'Dai la priorità alla sicurezza e alla possibilità di fuggire.', '<p>Dai la priorità alla sicurezza e alla possibilità di fuggire.</p>'),
  ('ed50f335-8332-4c3b-b8ed-cdc231dc7096', 'es', 'Defensa contra un ataque con bate de béisbol', 'Prioriza la seguridad y la posibilidad de escapar.', '<p>Prioriza la seguridad y la posibilidad de escapar.</p>'),
  ('eff974d6-8792-4d40-a891-db9db20ae418', 'en', 'Ground mount position, choke at the neck', 'Protect your neck and work toward a controlled escape.', '<p>Protect your neck and work toward a controlled escape.</p>'),
  ('eff974d6-8792-4d40-a891-db9db20ae418', 'fr', 'Position montée au sol, étranglement au cou', 'Protégez votre cou et cherchez à vous dégager de manière contrôlée.', '<p>Protégez votre cou et cherchez à vous dégager de manière contrôlée.</p>'),
  ('eff974d6-8792-4d40-a891-db9db20ae418', 'it', 'Posizione di mount a terra, strangolamento al collo', 'Proteggi il collo e cerca di liberarti in modo controllato.', '<p>Proteggi il collo e cerca di liberarti in modo controllato.</p>'),
  ('eff974d6-8792-4d40-a891-db9db20ae418', 'es', 'Posición de montada en el suelo, estrangulamiento al cuello', 'Protege el cuello y trabaja para liberarte de forma controlada.', '<p>Protege el cuello y trabaja para liberarte de forma controlada.</p>'),
  ('a4f0c7b7-63c4-470f-8379-8907de12c578', 'en', 'Knife threat to the neck from the outside', 'Avoid unnecessary movement and disengage in a controlled way.', '<p>Avoid unnecessary movement and disengage in a controlled way.</p>'),
  ('a4f0c7b7-63c4-470f-8379-8907de12c578', 'fr', 'Menace au couteau au cou, par l’extérieur', 'Évitez les mouvements inutiles et dégagez-vous avec contrôle.', '<p>Évitez les mouvements inutiles et dégagez-vous avec contrôle.</p>'),
  ('a4f0c7b7-63c4-470f-8379-8907de12c578', 'it', 'Minaccia di coltello al collo dall’esterno', 'Evita movimenti inutili e allontanati in modo controllato.', '<p>Evita movimenti inutili e allontanati in modo controllato.</p>'),
  ('a4f0c7b7-63c4-470f-8379-8907de12c578', 'es', 'Amenaza con cuchillo al cuello desde el exterior', 'Evita movimientos innecesarios y libérate de forma controlada.', '<p>Evita movimientos innecesarios y libérate de forma controlada.</p>'),
  ('e2fd9c9c-747c-4493-beba-559c42ca98a5', 'en', 'Knife attack drill', 'Use a decisive movement followed by an escape.', '<p>Use a decisive movement followed by an escape.</p>'),
  ('e2fd9c9c-747c-4493-beba-559c42ca98a5', 'fr', 'Exercice d’attaque au couteau', 'Effectuez un mouvement décisif, puis mettez-vous à l’abri.', '<p>Effectuez un mouvement décisif, puis mettez-vous à l’abri.</p>'),
  ('e2fd9c9c-747c-4493-beba-559c42ca98a5', 'it', 'Esercizio di attacco con coltello', 'Esegui un movimento deciso seguito da una fuga.', '<p>Esegui un movimento deciso seguito da una fuga.</p>'),
  ('e2fd9c9c-747c-4493-beba-559c42ca98a5', 'es', 'Ejercicio de ataque con cuchillo', 'Realiza un movimiento decidido y después escapa.', '<p>Realiza un movimiento decidido y después escapa.</p>'),
  ('9ab8a517-7beb-4326-ac1f-44ae7cc2c04f', 'en', 'Ice-pick knife attack', 'Protect your head and body and leave the danger zone.', '<p>Protect your head and body and leave the danger zone.</p>'),
  ('9ab8a517-7beb-4326-ac1f-44ae7cc2c04f', 'fr', 'Attaque au couteau en prise pic à glace', 'Protégez la tête et le corps, puis quittez la zone dangereuse.', '<p>Protégez la tête et le corps, puis quittez la zone dangereuse.</p>'),
  ('9ab8a517-7beb-4326-ac1f-44ae7cc2c04f', 'it', 'Attacco con coltello a piccozza', 'Proteggi la testa e il corpo e allontanati dalla zona di pericolo.', '<p>Proteggi la testa e il corpo e allontanati dalla zona di pericolo.</p>'),
  ('9ab8a517-7beb-4326-ac1f-44ae7cc2c04f', 'es', 'Ataque con cuchillo en posición de picahielo', 'Protege la cabeza y el cuerpo y sal de la zona de peligro.', '<p>Protege la cabeza y el cuerpo y sal de la zona de peligro.</p>'),
  ('d03d31d0-cabf-49d6-aa57-415142affc2d', 'en', 'Frontal gun threat to the head', 'Prioritize assessing the situation safely and de-escalating.', '<p>Prioritize assessing the situation safely and de-escalating.</p>'),
  ('d03d31d0-cabf-49d6-aa57-415142affc2d', 'fr', 'Menace frontale avec une arme à feu pointée vers la tête', 'Évaluez la situation en sécurité et privilégiez la désescalade.', '<p>Évaluez la situation en sécurité et privilégiez la désescalade.</p>'),
  ('d03d31d0-cabf-49d6-aa57-415142affc2d', 'it', 'Minaccia frontale con arma da fuoco alla testa', 'Dai priorità alla valutazione sicura della situazione e alla de-escalation.', '<p>Dai priorità alla valutazione sicura della situazione e alla de-escalation.</p>'),
  ('d03d31d0-cabf-49d6-aa57-415142affc2d', 'es', 'Amenaza frontal con arma de fuego en la cabeza', 'Prioriza evaluar la situación con seguridad y reducir la tensión.', '<p>Prioriza evaluar la situación con seguridad y reducir la tensión.</p>'),
  ('17f5ae0d-1072-4d11-8d1e-cec4229bfefc', 'en', 'Frontal gun threat to the abdomen', 'Act with control and use a safe opportunity to escape.', '<p>Act with control and use a safe opportunity to escape.</p>'),
  ('17f5ae0d-1072-4d11-8d1e-cec4229bfefc', 'fr', 'Menace frontale avec une arme à feu pointée vers l’abdomen', 'Agissez avec contrôle et profitez d’une possibilité de fuite sûre.', '<p>Agissez avec contrôle et profitez d’une possibilité de fuite sûre.</p>'),
  ('17f5ae0d-1072-4d11-8d1e-cec4229bfefc', 'it', 'Minaccia frontale con arma da fuoco all’addome', 'Agisci con controllo e sfrutta un’opportunità sicura per fuggire.', '<p>Agisci con controllo e sfrutta un’opportunità sicura per fuggire.</p>'),
  ('17f5ae0d-1072-4d11-8d1e-cec4229bfefc', 'es', 'Amenaza frontal con arma de fuego en el abdomen', 'Actúa con control y aprovecha una oportunidad segura para escapar.', '<p>Actúa con control y aprovecha una oportunidad segura para escapar.</p>'),
  ('5a6a83c5-4b79-42bd-8d76-de4dc2973e99', 'en', 'Sparring (2 opponents)', 'Test against two opponents at the same time.', '<p>Test against two opponents at the same time.</p>'),
  ('5a6a83c5-4b79-42bd-8d76-de4dc2973e99', 'fr', 'Combat (2 adversaires)', 'Épreuve face à deux adversaires simultanément.', '<p>Épreuve face à deux adversaires simultanément.</p>'),
  ('5a6a83c5-4b79-42bd-8d76-de4dc2973e99', 'it', 'Sparring (2 avversari)', 'Prova contro due avversari contemporaneamente.', '<p>Prova contro due avversari contemporaneamente.</p>'),
  ('5a6a83c5-4b79-42bd-8d76-de4dc2973e99', 'es', 'Combate (2 oponentes)', 'Prueba contra dos oponentes al mismo tiempo.', '<p>Prueba contra dos oponentes al mismo tiempo.</p>'),
  ('e9342734-5e8c-4272-90ad-0aa3087c45c5', 'en', 'Sparring (3 opponents)', 'Test against three opponents at the same time.', '<p>Test against three opponents at the same time.</p>'),
  ('e9342734-5e8c-4272-90ad-0aa3087c45c5', 'fr', 'Combat (3 adversaires)', 'Épreuve face à trois adversaires simultanément.', '<p>Épreuve face à trois adversaires simultanément.</p>'),
  ('e9342734-5e8c-4272-90ad-0aa3087c45c5', 'it', 'Sparring (3 avversari)', 'Prova contro tre avversari contemporaneamente.', '<p>Prova contro tre avversari contemporaneamente.</p>'),
  ('e9342734-5e8c-4272-90ad-0aa3087c45c5', 'es', 'Combate (3 oponentes)', 'Prueba contra tres oponentes al mismo tiempo.', '<p>Prueba contra tres oponentes al mismo tiempo.</p>'),
  ('5a6ea0aa-926d-40ea-bc89-4f2d002d8461', 'en', 'Shadowboxing', 'Perform techniques and combinations without a partner.', '<p>Perform techniques and combinations without a partner.</p>'),
  ('5a6ea0aa-926d-40ea-bc89-4f2d002d8461', 'fr', 'Boxe dans le vide', 'Exécutez des techniques et des combinaisons sans partenaire.', '<p>Exécutez des techniques et des combinaisons sans partenaire.</p>'),
  ('5a6ea0aa-926d-40ea-bc89-4f2d002d8461', 'it', 'Shadow boxing', 'Esegui tecniche e combinazioni senza un compagno.', '<p>Esegui tecniche e combinazioni senza un compagno.</p>'),
  ('5a6ea0aa-926d-40ea-bc89-4f2d002d8461', 'es', 'Sombra', 'Ejecuta técnicas y combinaciones sin compañero.', '<p>Ejecuta técnicas y combinaciones sin compañero.</p>'),
  ('a052d4b1-14a0-41b7-97a4-23851cd323ba', 'en', 'Grappling', 'Ground fighting with a training partner.', '<p>Ground fighting with a training partner.</p>'),
  ('a052d4b1-14a0-41b7-97a4-23851cd323ba', 'fr', 'Lutte au sol', 'Combat au sol avec un partenaire d’entraînement.', '<p>Combat au sol avec un partenaire d’entraînement.</p>'),
  ('a052d4b1-14a0-41b7-97a4-23851cd323ba', 'it', 'Grappling', 'Lotta a terra con un compagno di allenamento.', '<p>Lotta a terra con un compagno di allenamento.</p>'),
  ('a052d4b1-14a0-41b7-97a4-23851cd323ba', 'es', 'Grappling', 'Combate en el suelo con un compañero de entrenamiento.', '<p>Combate en el suelo con un compañero de entrenamiento.</p>'),
  ('e383e3ca-d6a5-4fd6-88c3-21eb6cb6b339', 'en', 'Opponent circuit', 'Defend against several opponents one after another.', '<p>Defend against several opponents one after another.</p>'),
  ('e383e3ca-d6a5-4fd6-88c3-21eb6cb6b339', 'fr', 'Enchaînement d’adversaires', 'Défendez-vous contre plusieurs adversaires les uns après les autres.', '<p>Défendez-vous contre plusieurs adversaires les uns après les autres.</p>'),
  ('e383e3ca-d6a5-4fd6-88c3-21eb6cb6b339', 'it', 'Circuito di avversari', 'Difenditi da più avversari uno dopo l’altro.', '<p>Difenditi da più avversari uno dopo l’altro.</p>'),
  ('e383e3ca-d6a5-4fd6-88c3-21eb6cb6b339', 'es', 'Circuito de oponentes', 'Defiéndete de varios oponentes uno tras otro.', '<p>Defiéndete de varios oponentes uno tras otro.</p>')
on conflict (technique_id, language) do update set title = excluded.title, teaser = excluded.teaser, details_html = excluded.details_html;

insert into public.tags (id, title, modification_date, is_exam_level, is_general_task) values
  ('bca3d2ea-be6b-4ba5-a7b6-384f546cdd4d', 'Pistole', '2026-11-26T00:00:00.000Z', FALSE, FALSE),
  ('240834ed-11f5-4b92-8247-ff9fd0319977', 'Messer', '2026-11-26T00:00:00.000Z', FALSE, FALSE),
  ('188eb846-66bd-47ad-8965-56a6b79545fb', 'Baton', '2026-11-26T00:00:00.000Z', FALSE, FALSE),
  ('bb69ee1c-c500-42ae-b067-500b88267041', 'Schlag', '2026-11-26T00:00:00.000Z', FALSE, FALSE),
  ('4579afcd-ab81-464e-8ae6-9db581c94032', 'Tritt', '2026-11-26T00:00:00.000Z', FALSE, FALSE),
  ('2cf69eaa-5b97-4ad5-9ec2-9ffe58c9e7f4', 'Boden', '2026-11-26T00:00:00.000Z', FALSE, FALSE)
on conflict (id) do update set title = excluded.title, modification_date = excluded.modification_date where excluded.modification_date > public.tags.modification_date;

insert into public.tags (id, title, modification_date, is_exam_level, is_general_task) values
  ('b0000000-0000-4000-8000-000000000001', 'Stufe 1', '2026-11-26T00:00:00.000Z', TRUE, FALSE),
  ('b0000000-0000-4000-8000-000000000002', 'Stufe 2', '2026-11-26T00:00:00.000Z', TRUE, FALSE),
  ('b0000000-0000-4000-8000-000000000003', 'Stufe 3', '2026-11-26T00:00:00.000Z', TRUE, FALSE),
  ('b0000000-0000-4000-8000-000000000004', 'Stufe 4', '2026-11-26T00:00:00.000Z', TRUE, FALSE),
  ('b0000000-0000-4000-8000-000000000005', 'Stufe 5', '2026-11-26T00:00:00.000Z', TRUE, FALSE),
  ('b0000000-0000-4000-8000-000000000006', 'Allgemeine Aufgabe', '2026-11-26T00:00:00.000Z', FALSE, TRUE)
on conflict (id) do nothing;

insert into public.tag_translations (tag_id, language, title) values
  ('bca3d2ea-be6b-4ba5-a7b6-384f546cdd4d', 'en', 'Pistol'),
  ('bca3d2ea-be6b-4ba5-a7b6-384f546cdd4d', 'fr', 'Pistolet'),
  ('bca3d2ea-be6b-4ba5-a7b6-384f546cdd4d', 'it', 'Pistola'),
  ('bca3d2ea-be6b-4ba5-a7b6-384f546cdd4d', 'es', 'Pistola'),
  ('240834ed-11f5-4b92-8247-ff9fd0319977', 'en', 'Knife'),
  ('240834ed-11f5-4b92-8247-ff9fd0319977', 'fr', 'Couteau'),
  ('240834ed-11f5-4b92-8247-ff9fd0319977', 'it', 'Coltello'),
  ('240834ed-11f5-4b92-8247-ff9fd0319977', 'es', 'Cuchillo'),
  ('188eb846-66bd-47ad-8965-56a6b79545fb', 'en', 'Baton'),
  ('188eb846-66bd-47ad-8965-56a6b79545fb', 'fr', 'Bâton'),
  ('188eb846-66bd-47ad-8965-56a6b79545fb', 'it', 'Bastone'),
  ('188eb846-66bd-47ad-8965-56a6b79545fb', 'es', 'Bastón'),
  ('bb69ee1c-c500-42ae-b067-500b88267041', 'en', 'Strike'),
  ('bb69ee1c-c500-42ae-b067-500b88267041', 'fr', 'Coup'),
  ('bb69ee1c-c500-42ae-b067-500b88267041', 'it', 'Colpo'),
  ('bb69ee1c-c500-42ae-b067-500b88267041', 'es', 'Golpe'),
  ('4579afcd-ab81-464e-8ae6-9db581c94032', 'en', 'Kick'),
  ('4579afcd-ab81-464e-8ae6-9db581c94032', 'fr', 'Coup de pied'),
  ('4579afcd-ab81-464e-8ae6-9db581c94032', 'it', 'Calcio'),
  ('4579afcd-ab81-464e-8ae6-9db581c94032', 'es', 'Patada'),
  ('2cf69eaa-5b97-4ad5-9ec2-9ffe58c9e7f4', 'en', 'Ground'),
  ('2cf69eaa-5b97-4ad5-9ec2-9ffe58c9e7f4', 'fr', 'Sol'),
  ('2cf69eaa-5b97-4ad5-9ec2-9ffe58c9e7f4', 'it', 'Terre'),
  ('2cf69eaa-5b97-4ad5-9ec2-9ffe58c9e7f4', 'es', 'Suelo')
on conflict (tag_id, language) do update set title = excluded.title;

insert into public.technique_tags (technique_id, tag_id) values
  ('e99e4547-c4b7-4646-89c9-5d5fc8473727', 'bb69ee1c-c500-42ae-b067-500b88267041'),
  ('e99e4547-c4b7-4646-89c9-5d5fc8473727', 'b0000000-0000-4000-8000-000000000001'),
  ('3ff4f311-f932-461a-8048-7ae3bbeb3de1', 'b0000000-0000-4000-8000-000000000001'),
  ('fc421563-87de-4442-856b-d5c2b8a450ea', 'b0000000-0000-4000-8000-000000000001'),
  ('714a416a-2e75-43b1-aed2-ed9b3e4e0217', '4579afcd-ab81-464e-8ae6-9db581c94032'),
  ('714a416a-2e75-43b1-aed2-ed9b3e4e0217', 'b0000000-0000-4000-8000-000000000002'),
  ('9d2873ec-de2b-4f78-8afc-62a30b56a37d', '4579afcd-ab81-464e-8ae6-9db581c94032'),
  ('9d2873ec-de2b-4f78-8afc-62a30b56a37d', 'b0000000-0000-4000-8000-000000000002'),
  ('ed50f335-8332-4c3b-b8ed-cdc231dc7096', '188eb846-66bd-47ad-8965-56a6b79545fb'),
  ('ed50f335-8332-4c3b-b8ed-cdc231dc7096', 'b0000000-0000-4000-8000-000000000003'),
  ('eff974d6-8792-4d40-a891-db9db20ae418', 'bb69ee1c-c500-42ae-b067-500b88267041'),
  ('eff974d6-8792-4d40-a891-db9db20ae418', '2cf69eaa-5b97-4ad5-9ec2-9ffe58c9e7f4'),
  ('eff974d6-8792-4d40-a891-db9db20ae418', 'b0000000-0000-4000-8000-000000000003'),
  ('a4f0c7b7-63c4-470f-8379-8907de12c578', 'b0000000-0000-4000-8000-000000000004'),
  ('e2fd9c9c-747c-4493-beba-559c42ca98a5', '240834ed-11f5-4b92-8247-ff9fd0319977'),
  ('e2fd9c9c-747c-4493-beba-559c42ca98a5', 'b0000000-0000-4000-8000-000000000004'),
  ('9ab8a517-7beb-4326-ac1f-44ae7cc2c04f', '240834ed-11f5-4b92-8247-ff9fd0319977'),
  ('9ab8a517-7beb-4326-ac1f-44ae7cc2c04f', 'b0000000-0000-4000-8000-000000000004'),
  ('d03d31d0-cabf-49d6-aa57-415142affc2d', 'bca3d2ea-be6b-4ba5-a7b6-384f546cdd4d'),
  ('d03d31d0-cabf-49d6-aa57-415142affc2d', 'b0000000-0000-4000-8000-000000000005'),
  ('17f5ae0d-1072-4d11-8d1e-cec4229bfefc', 'bca3d2ea-be6b-4ba5-a7b6-384f546cdd4d'),
  ('17f5ae0d-1072-4d11-8d1e-cec4229bfefc', 'b0000000-0000-4000-8000-000000000005'),
  ('5a6a83c5-4b79-42bd-8d76-de4dc2973e99', 'b0000000-0000-4000-8000-000000000006'),
  ('e9342734-5e8c-4272-90ad-0aa3087c45c5', 'b0000000-0000-4000-8000-000000000006'),
  ('5a6ea0aa-926d-40ea-bc89-4f2d002d8461', 'b0000000-0000-4000-8000-000000000006'),
  ('a052d4b1-14a0-41b7-97a4-23851cd323ba', '2cf69eaa-5b97-4ad5-9ec2-9ffe58c9e7f4'),
  ('a052d4b1-14a0-41b7-97a4-23851cd323ba', 'b0000000-0000-4000-8000-000000000006'),
  ('e383e3ca-d6a5-4fd6-88c3-21eb6cb6b339', 'b0000000-0000-4000-8000-000000000006')
on conflict (technique_id, tag_id) do nothing;

commit;
