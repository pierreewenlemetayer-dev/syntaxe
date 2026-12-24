# Syntaxe

Identifier les propositions grammaticales — entraînement destiné au collège.

Site statique, sans compte utilisateur ni serveur applicatif. Le corpus comprend les 500 phrases validées, avec leurs annotations d’origine. Les données sont divisées en cinq fichiers pour le chargement. Le moteur adapte le groupe introducteur à la convention pédagogique retenue : les prépositions qui précèdent le mot relatif ou interrogatif sont solidaires avec lui, mais pas les noms ou compléments qui suivent.

Exécution locale : `python3 -m http.server 8000`, puis ouvrir `http://localhost:8000/`.

Tests des règles : `node --test tests/engine.test.js`.

© Pierre Lemétayer – 2026
