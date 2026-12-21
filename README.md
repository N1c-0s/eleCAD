# eleCAD

Application web pour dessiner le **plan de position** et générer le **schéma unifilaire** d'une installation électrique domestique en **Belgique (RGIE)**.

Aucune installation, aucune dépendance : HTML, CSS et JavaScript.

## Lancer l'application

- **En local** : ouvrez `index.html` dans votre navigateur (double-clic).
- **En ligne avec GitHub Pages** : *Settings → Pages → Build and deployment → Deploy from a branch*, choisissez `main` et `/ (root)`. L'application sera ensuite à l'adresse `https://<utilisateur>.github.io/eleCAD/`.

Le plan est sauvegardé automatiquement dans le navigateur. Pour le garder ailleurs ou le transmettre, utilisez *Fichier → Enregistrer (.json)*.

## Importer le plan de la maison

Pour aller vite, décalquez le plan existant au lieu de tout redessiner :

1. Onglet *Propriétés* (sans rien sélectionner) → **Importer un plan (photo ou PDF)**. Pour un PDF de plusieurs pages, indiquez d'abord le numéro de la page.
2. L'application passe en **mise à l'échelle** : cliquez les deux extrémités d'une distance connue (une cote, une façade), puis saisissez la distance réelle en mètres. Le plan est mis à la bonne taille.
3. Réglez l'opacité, glissez le fond pour l'aligner si besoin, puis cochez **Verrouiller le fond**.
4. Tracez les murs par-dessus avec l'outil *Mur*.

Le fond sert seulement de guide : il n'apparaît ni dans les exports ni à l'impression. Les images sont réduites (2 400 px au plus) et gardées dans le navigateur. Si elles sont trop lourdes pour la sauvegarde automatique, l'application le signale : utilisez alors *Enregistrer (.json)*, qui contient aussi les fonds. La lecture des PDF utilise pdf.js, chargé depuis cdnjs à la première utilisation (connexion Internet requise).

## Niveaux

La barre en haut à gauche du plan liste les niveaux (rez-de-chaussée, étage, cave, grenier…). **+ Niveau** en ajoute un. Le nom se modifie et le niveau se supprime dans l'onglet *Propriétés*. Les touches Page préc./suiv. changent de niveau.

Chaque niveau a ses murs, ses symboles et son plan de fond, mais **tous partagent le même tableau et les mêmes circuits** : un circuit peut desservir plusieurs niveaux. Le niveau d'un symbole peut être changé dans ses propriétés. Sur l'unifilaire et dans la demande de devis, la pièce de chaque point est précédée du niveau (« Étage · Chambre »). L'export du plan de position place tous les niveaux l'un sous l'autre, chacun avec son titre.

## Plan de position

- **Murs** : tracé point par point, angles droits par défaut (Maj pour un angle libre), aimantation sur la grille de 10 cm et sur les autres murs, cotes automatiques.
- **Murs liés** : quand on déplace un mur, ou qu'on l'étire par une poignée, les symboles posés contre lui (prises, interrupteurs, portes, fenêtres…) suivent, et les murs raccordés s'étirent avec lui. Maintenez Alt pour déplacer le mur seul.
- **Portes et fenêtres** insérées dans le mur, largeur réglable, sens d'ouverture inversable.
- **Une quarantaine de symboles** : éclairage, commandes, prises, appareils (lave-linge, lave-vaisselle, sèche-linge, four, taque, boiler, borne VE), communication, chauffage et ventilation, sécurité, tableau. Les symboles muraux se calent contre le mur le plus proche (Alt pour une pose libre).
- **Pièces** : l'outil *Texte / pièce* nomme les locaux. Chaque point est rattaché à la pièce la plus proche (sans traverser de mur), ce qui sert au schéma et à la détection de la salle de bain.
- **Repères** : chaque point reçoit le repère de son circuit et un numéro (A1, A2, B1…), **identique sur le plan de position et sur le schéma unifilaire**.

## Schéma unifilaire

Généré automatiquement (bouton *Schéma unifilaire*) à partir des circuits et de l'onglet *Tableau* :

- réseau (1N 230 V, 3 × 230 V ou 3N 400 V), compteur, disjoncteur général ;
- différentiel de tête et différentiels en aval (sensibilité, type, calibre) ;
- pour chaque circuit : lettre, disjoncteur (pôles et calibre), câble (ex. `XVB 3G2,5`), description ;
- tous les points du circuit dans l'ordre, avec leur repère et leur pièce. Les interrupteurs sont dessinés avant les points lumineux qu'ils commandent (outil *Liaison*) ;
- prise de terre (résistance RE, électrode, conducteur de terre), liaisons équipotentielles ;
- cartouche : adresse, propriétaire, installateur, date, cadres pour la signature de l'installateur et le visa de l'organisme agréé.

Export en **SVG** ou **PNG**, ou impression (*Fichier*). Les exports portent sur la vue affichée : plan de position ou unifilaire.

## Demande de devis

Le bouton **Demande de devis** construit, à partir du plan, un document à envoyer aux électriciens :

- vos coordonnées, l'adresse du chantier, le type de travaux, la prestation (fourniture et pose ou pose seule), l'occupation du logement, les dates souhaitées ;
- les prestations à chiffrer (dépose, saignées, tableau, prise de terre, schémas, contrôle par l'organisme agréé, démarches auprès du gestionnaire de réseau, option domotique) ;
- un résumé chiffré, la composition du tableau avec le nombre de modules, les circuits avec une estimation des longueurs de câble, le détail pièce par pièce avec les repères, et l'appareillage à prévoir ;
- vos remarques.

*Imprimer / PDF* l'enregistre en PDF (choisissez « Enregistrer au format PDF » dans la fenêtre d'impression). *Copier le texte* permet de le coller dans un e-mail. Les deux boutons SVG fournissent le plan de position et le schéma unifilaire à joindre.

Les longueurs de câble sont une estimation grossière (trajets à angle droit depuis le symbole *Tableau électrique*, 2,5 m par point, 15 % de marge) : l'entreprise doit les confirmer.

## Circuits et contrôles RGIE

Types de circuits proposés : éclairage (1,5 mm² / 16 A), prises (2,5 mm² / 20 A), mixte, circuit dédié, taque, chauffage, boiler, volets, ventilation, borne VE. Section, calibre, câble et différentiel sont modifiables pour chaque circuit.

L'onglet *Circuits* signale notamment :

- un disjoncteur trop fort pour la section (Livre 1, tableau 4.11 : 1,5 mm² → 16 A, 2,5 mm² → 20 A, 4 mm² → 25 A, 6 mm² → 40 A…) ;
- des prises sur moins de 2,5 mm² ;
- plus de **8 points** sur un circuit de prises ou mixte (une prise multiple, un appareil fixe ou un groupe de luminaires à commande commune comptent pour 1) ;
- lave-linge, lave-vaisselle, sèche-linge, four ou taque sans circuit propre ;
- moins de deux circuits d'éclairage quand il y a plus de deux locaux ;
- l'absence de différentiel de tête (300 mA au plus), un différentiel de type AC (plus admis) ;
- d'après l'arrêté royal du 5 mars 2023 (en vigueur le 1er juin 2023) :
  - RE ≤ 30 Ω : prises, éclairage, salle de bain, lave-linge, sèche-linge et lave-vaisselle derrière un différentiel 30 mA, **8 circuits au plus** par différentiel 30 mA ;
  - RE > 30 Ω : au moins deux différentiels 30 mA, **16 socles au plus** par différentiel 30 mA ;
- borne de recharge : différentiel 30 mA propre, type B ou type A avec détection 6 mA DC ;
- coordonnées de l'installateur manquantes.

Le bouton **Répartir automatiquement** (onglet *Tableau*) propose une répartition : différentiel général 300 mA type A, puis des différentiels 30 mA type A en répartissant l'éclairage et les prises sur plusieurs différentiels, et un 30 mA type B pour chaque borne VE.

L'onglet *Matériel* liste les protections du tableau, les câbles par circuit et les équipements posés, copiables en CSV (Excel).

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
| Alt | Poser ou déplacer sans accrocher au mur |
| Page préc. / suiv. | Changer de niveau |
| Échap / clic droit | Terminer le tracé, revenir à la sélection |

## Structure

```
index.html          page de l'application
css/style.css       mise en forme
js/symboles.js      symboles, types de circuits, tableau 4.11
js/rgie.js          repérage A1/A2…, pièces, contrôles RGIE, répartition des différentiels
js/unifilaire.js    génération du schéma unifilaire (SVG)
js/devis.js         demande de devis (document imprimable)
js/app.js           éditeur : plan, outils, panneaux, exports
```

Le fichier `.json` contient `titre`, `niveaux`, `murs`, `items`, `liens`, `circuits`, `tableau`, `devis` et `images` (plans de fond) (coordonnées en centimètres). Les plans enregistrés avec la première version (règles françaises) sont convertis à l'ouverture.

## Avertissement

eleCAD aide à préparer les schémas et à repérer les erreurs courantes. Les contrôles sont indicatifs : ils ne couvrent pas tout le RGIE (volumes de la salle de bain, chutes de tension, mode de pose, parafoudres, etc.) et ne remplacent ni le texte officiel ni la visite de contrôle d'un organisme agréé, obligatoire avant la mise en service. Les schémas doivent être signés et conservés dans le dossier de l'installation.
