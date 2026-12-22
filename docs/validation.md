# Validation de la preuve de concept

## Calibration visuelle

Six acquisitions de recherche ont servi à examiner les poquets, les traces et le couvert végétal. La sélection favorisait les secteurs annotés. Les ordres de grandeur des poquets proviennent de rectangles englobants calculés sur les polygones. Les dimensions médianes variaient de 1,52 × 3,10 m à 2,70 × 5,36 m selon le vol. Le générateur conserve la cible nominale de 3 × 6 m pour les poquets latéraux, conformément au prompt.

La comparaison avec les photos a guidé les couleurs gris-ocre du sol, le contraste progressif des bords, la distribution en bouquets et la quantité de bois mort. Les modèles numériques de terrain ont fourni des distributions de pente pour régler le relief synthétique. Les paramètres intrinsèques d’une DJI M3E ont servi au modèle de caméra perspective. Une pose WebODM a été importée pour une comparaison à cadrage similaire. Les scènes, les formes des objets et les positions des poquets sont synthétiques.

| Itération | Observation et correction |
|---|---|
| Premier rendu | Feuilles anguleuses et pierres trop brunes. |
| Matériaux | Ajustement des normales, des minéraux gris et des variations locales. |
| Géométrie | Relief renforcé, branches incurvées et ajout de bois mort. |
| Calibration finale | Réglage de la densité du couvert, des teintes et de l’exposition. |

Pour une évaluation du transfert synthétique-vers-réel, réserver des sites et des vols indépendants de ceux qui ont servi à la conception. La validation actuelle mesure la cohérence du pilote. Le transfert reste à évaluer.

## Contrôles du pilote

La seed 734 produit 50 souches, 18 blocs infranchissables, 11 poquets centraux et 19 latéraux. Quinze poquets portent huit dents longitudinales. La largeur des centraux varie de 1,64 à 1,92 m. Pour maintenir les exclusions, le planificateur a porté les espacements transversaux moyens entre parcours à 9,37 m et 10,14 m.

- Les tests TypeScript vérifient le nombre d’instances, la reproductibilité, les exclusions géométriques et les conventions caméra.
- Dans le pilote à altitude fixe, avec un départ à 55 m du sol, les trois vues contiennent respectivement 28, 30 et 29 instances visibles.
- Au cours de la validation du pilote, 31 457 points reprojetés entre les vues adjacentes ont retrouvé leur ID amodal à ±1 pixel.
- Les neuf fichiers d’une même acquisition ont donné les mêmes empreintes avec les calques de débogage affichés ou masqués.
- Le GLB a été validé puis rechargé avec GLTFLoader. Les matériaux glTF approchent les shaders du simulateur.

## Reproduire les contrôles et comparer ses propres photos

```bash
npm run build
npm run test
npm run inspect
npm run batch -- examples/pilot.json
```

Les scripts d’analyse sont facultatifs. Leurs dépendances figurent dans [requirements-analysis.txt](../requirements-analysis.txt). Après avoir généré un lot, passer le dossier de la scène à `scripts/validate.py` pour contrôler les acquisitions et le maillage.

Le script `scripts/references.py` accepte un catalogue local, un manifeste JSON contenant un objet `datasets` et un identifiant de vol de comparaison. Chaque entrée du manifeste donne un champ `images_directory` et, facultativement, un champ `geometry.dtm`. Les chemins relatifs sont résolus depuis le catalogue. Le script de comparaison accepte une image synthétique et une image réelle fournies séparément.

Les ombres indirectes sont approximées, la caméra du pilote est rectifiée et les détails du bois, des feuilles et du gravier restent visibles comme synthétiques au sol. Voir [les conventions et formats](methodes.md).
