# GeoPainter

Un paysage peint, une carte du monde : retrouver l'endroit que le peintre avait sous les yeux. Dix tableaux, 30 secondes chacun, seul ou en duel.

- `index.html`, `jeu.js`, `carte.js` : la page, les règles et le duel, le fond de carte.
- `tableaux.json` : un tableau par ligne. `id` est la fiche Wikidata du tableau, `pq` celle du lieu, `f` le fichier sur Wikimedia Commons. Pour retirer un tableau, supprimer sa ligne.
- `outils/verifier.py` : contrôle des licences et des vignettes, à lancer depuis un ordinateur.

Les images ne sont pas stockées ici : le navigateur du joueur les charge depuis Wikimedia Commons. Les lieux viennent de Wikidata, seuls les tableaux dont le titre cite aussi le lieu ont été retenus.

Pour essayer en local : `python3 -m http.server`, puis http://localhost:8000.
