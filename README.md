# eleCAD

Application web pour dessiner des **plans électriques de logement** : murs, portes et fenêtres, symboles électriques, circuits, liaisons commande → point lumineux, nomenclature et export.

Aucune installation, aucune dépendance : HTML, CSS et JavaScript.

## Lancer l'application

- **En local** : ouvrez `index.html` dans votre navigateur (double-clic).
- **En ligne avec GitHub Pages** : *Settings → Pages → Build and deployment → Deploy from a branch*, choisissez `main` et `/ (root)`. L'application sera ensuite à l'adresse `https://<utilisateur>.github.io/eleCAD/`.

## Fonctions

- **Murs** : tracé point par point, angles droits par défaut (Maj pour un angle libre), aimantation sur la grille de 10 cm et sur les extrémités des autres murs, cotes automatiques, longueur et épaisseur modifiables.
- **Portes et fenêtres** : elles s'insèrent dans le mur et le « percent » ; largeur réglable, sens d'ouverture inversable.
- **Symboles** (40 environ) : éclairage, commandes, prises, circuits spécialisés, communication, chauffage et ventilation, sécurité, tableau. Les symboles muraux se calent tout seuls contre le mur le plus proche, tournés dans le bon sens (Alt pour une pose libre). On peut aussi les glisser depuis la palette.
- **Circuits** : repère (C1, C2…), description, type (éclairage, prises 16 A / 20 A, spécialisé, cuisson, volets, chauffage, chauffe-eau, VMC, borne VE…) avec section et calibre usuels. Le circuit *actif* est attribué automatiquement aux symboles posés. Chaque circuit a sa couleur sur le plan.
- **Vérifications** : dépassement du nombre de points par circuit (8 points d'éclairage, 8 prises en 1,5 mm², 12 prises en 2,5 mm², 1 appareil par circuit spécialisé), équipement non adapté au type de circuit, équipements sans circuit, commandes non reliées, absence de tableau.
- **Liaisons** : reliez un interrupteur aux points qu'il commande (pointillés à la couleur du circuit).
- **Nomenclature** : quantités par équipement et tableau de répartition des circuits, copiable ou téléchargeable en CSV (ouvrable dans Excel).
- **Fichiers** : enregistrement / ouverture en `.json`, export **SVG** et **PNG** avec cartouche (titre, date, échelle, légende des circuits), impression.
- Annuler / rétablir, sauvegarde automatique dans le navigateur, thème clair ou sombre selon le système, utilisable sur tablette et téléphone.

## Raccourcis

| Touche | Action |
| --- | --- |
| V / M / L | Sélection, mur, liaison |
| R (Maj+R) | Tourner de 90° (sens inverse) |
| Suppr | Effacer la sélection |
| Ctrl+D | Dupliquer |
| Ctrl+Z / Ctrl+Y | Annuler / rétablir |
| Flèches (Maj) | Décaler de 10 cm (1 cm) |
| F | Ajuster la vue |
| + / − ou molette | Zoom |
| Espace maintenu, ou glisser le fond | Se déplacer |
| Échap / clic droit | Terminer le tracé, revenir à la sélection |

## Structure

```
index.html        page de l'application
css/style.css     mise en forme
js/symboles.js    catalogue des symboles et des types de circuits
js/app.js         éditeur : rendu SVG, outils, circuits, nomenclature, exports
```

Pour ajouter un symbole, ajoutez une entrée dans `SYMBOLES` (`js/symboles.js`) : nom, famille (`cat`), `kind` (utilisé pour les contrôles de circuit), `mural: true` s'il se fixe au mur, et une fonction `draw()` qui renvoie le dessin SVG en centimètres, centré sur (0, 0), dos au mur vers le bas (+y).

Le format de fichier `.json` contient `titre`, `murs`, `items`, `liens`, `circuits` ; toutes les coordonnées sont en centimètres.

## Avertissement

Les contrôles reprennent des règles usuelles de la NF C 15-100 pour le logement et restent indicatifs. Ils ne remplacent ni la norme complète ni l'avis d'un électricien qualifié.
