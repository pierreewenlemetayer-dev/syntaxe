# Syntaxe

Identifier les propositions grammaticales — entraînement destiné au collège.

Site statique, sans compte utilisateur ni serveur applicatif. Le corpus comprend les 500 phrases validées, avec leurs annotations d’origine. Les données sont divisées en cinq fichiers pour le chargement. Le moteur adapte le groupe introducteur à la convention pédagogique retenue : les prépositions qui précèdent le mot relatif ou interrogatif sont solidaires avec lui, mais pas les noms ou compléments qui suivent.

Sur l’accueil, le lien d’impression génère une série de 5, 10 ou 20 phrases au niveau choisi, avec ou sans corrigé, au format A4 (recto/verso avec corrigé). La roue crantée permet de choisir indépendamment les étapes de l'entraînement en ligne. Seules les étapes choisies sont notées ; si la fonction est l’unique étape, le tirage ne contient que des phrases avec subordonnée.

Exécution locale : `python3 -m http.server 8000`, puis ouvrir `http://localhost:8000/`.

Tests des règles : `node --test tests/engine.test.js`.

© Pierre Lemétayer – 2026

