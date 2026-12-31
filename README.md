# GeoPainter

Un paysage peint, gravé, dessiné ou tissé, une carte du monde : retrouver l'endroit représenté. Dix tableaux, 30 secondes chacun, seul ou de 2 à 6 joueurs.

- `index.html`, `jeu.js`, `carte.js` : la page, les règles et le salon, le fond de carte.
- `tableaux.json` : un tableau par ligne. `id` est la fiche Wikidata du tableau, `pq` celle du lieu, `f` le fichier sur Wikimedia Commons, `k` la technique (`e` estampe, `g` gravure, `d` dessin, `t` tapisserie, absente pour une peinture), `z` la région du monde qui sert à équilibrer le tirage, `l` la licence de la photo quand elle demande un crédit. Pour retirer un tableau, supprimer sa ligne.
- `installer.html`, `installer-page.js`, `installer.js`, `sw.js`, `manifest.webmanifest`, `icone-*.png` : partage et installation sur l’écran d’accueil. `installer.html` est le lien d’installation à partager ; l’ancienne adresse `#installer` y mène.
- `outils/verifier.py` : contrôle des licences et des vignettes, à lancer depuis un ordinateur.

Les images ne sont pas stockées ici : le navigateur du joueur les charge depuis Wikimedia Commons. Les lieux viennent de Wikidata, le titre ou la fiche de chaque œuvre cite son lieu.

Pour essayer en local : `python3 -m http.server`, puis http://localhost:8000.

Les visites sont comptées sans cookie avec GoatCounter : `../common/js/compteur.js`, du dépôt elias75015.github.io, n'envoie que le nom et le titre de la page.

## Licence

Le code de GeoPainter est un logiciel libre sous licence GNU AGPL v3 ou ultérieure, © 2026 elias75015 : voir [LICENSE](LICENSE). Une version modifiée mise en ligne doit donc donner accès à son code source.

Les bibliothèques et les données tierces gardent leur propre licence, détaillée dans [LICENCES-TIERS.txt](LICENCES-TIERS.txt). Les images des tableaux ne font pas partie du dépôt.

## Tchat du salon

Réservé aux joueurs de la partie. Les messages sont chiffrés de joueur à joueur avec des clés à usage unique, en plus du chiffrement de la partie. Ils ne sont enregistrés nulle part et s'effacent à la partie suivante ou au départ. Ils s'affichent en texte brut, 120 caractères au plus.
