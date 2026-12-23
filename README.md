# Poquet — Simulateur forestier 3D

<a href="docs/media/survol-foret.mp4">
  <img src="docs/media/survol-apercu.webp" alt="Survol continu avec tracé des poquets, puis descente et travelling entre les arbustes" width="100%">
</a>

[**Voir le vol en MP4**](docs/media/survol-foret.mp4) · [Lire le prompt initial](prompt.md) · [Comprendre la génération](docs/methodes.md)

## Objectif

Ce prototype a été développé avec Codex à partir d’un **prompt de recherche initial**, puis affiné par comparaison avec des acquisitions de drone. L’objectif est de générer des scènes forestières scarifiées et des données annotées pour la **segmentation d’instances de poquets en multivue**. Un poquet est une petite parcelle de sol travaillée superficiellement avant la régénération forestière.

Le pilote génère 30 poquets dans une parcelle de 80 × 80 m. Chaque instance conserve le même identifiant quand le drone change de position. Le pilote capture trois vues verticales à altitude fixe. Le drone démarre à 55 m au-dessus du sol et garde cette altitude quand le relief change.

La vidéo présente une scène de septembre en mode **Détaillé**. Les contours turquoise se dessinent pendant le survol et restent visibles tant que les poquets sont dans le cadre. Le drone descend ensuite dans la végétation et poursuit son vol en ligne droite près du sol.

## Acquisitions du vol pilote

Trois vues nadirales du même monde. À gauche, le rendu RGB. À droite, le masque amodal qui montre la surface complète des poquets, y compris sous la végétation.

<img src="docs/media/vue-01-rgb-amodal.png" alt="Vue 1, image RGB à gauche et masque amodal à droite" width="100%">

<img src="docs/media/vue-02-rgb-amodal.png" alt="Vue 2, image RGB à gauche et masque amodal à droite" width="100%">

<img src="docs/media/vue-03-rgb-amodal.png" alt="Vue 3, image RGB à gauche et masque amodal à droite" width="100%">

## Lancer le simulateur

Avec Node.js 22.12+ et un navigateur compatible WebGL2 avec accélération graphique :

```bash
npm ci
npm run dev
```

Ouvrir l’adresse affichée par Vite, généralement [http://localhost:5173/](http://localhost:5173/). Le premier chargement construit le terrain, la végétation et l’éclairage. Les textures sont incluses dans `public/maps/`. La scène se génère à partir de la seed et des paramètres de l’interface.

- **Nadir**, **Orbite** et **Au sol** permettent d’inspecter le même monde depuis plusieurs positions.
- **Afficher les annotations** superpose les emprises des poquets. Les contours servent à l’inspection et les acquisitions RGB sont exportées séparément.
- **Lancer le vol** produit les acquisitions sélectionnées. **Exporter** permet aussi de récupérer le registre et le maillage.
- **Rendu** propose deux modes. **Équilibré**, activé par défaut, réduit les pixels affichés et utilise un aperçu temporaire pendant les déplacements. Tous les détails reviennent à l’arrêt. **Détaillé** affiche en permanence la géométrie complète à la taille de la fenêtre. Les exports utilisent toujours la scène complète et la résolution du capteur.

## Pipeline

| Étape | Résultat |
|---|---|
| Seed, relief et obstacles | Terrain métrique, souches et blocs positionnés dans un repère métrique local |
| Trajectoires et poquets | Parcours de chenilles et 30 polygones contrôlés contre les collisions |
| Maillage et végétation | Sillons modélisés dans le sol, matériaux PBR, feuillus, roches et débris instanciés |
| Acquisition perspective | RGB natif de 5280 × 3956, profondeur axiale métrique et matrices caméra |
| Vérité terrain | Masques visibles et amodaux, identifiants persistants, MNT, MNS et raster d’instances |

Un **masque visible** suit les occultations. Un **masque amodal** conserve l’étendue du poquet sous les branches et la végétation. Le générateur et le rendu utilisent Three.js, TypeScript et Vite.

## Exports et validation

```bash
npm run build
npm run test
npm run inspect
npm run batch -- examples/pilot.json
```

Le lot crée un dossier horodaté sous `exports/`, avec des acquisitions et un export monde comprenant GLB, PLY, rasters et registre des instances. Les commandes de contrôle navigateur utilisent Chrome. La variable `CHROME` permet d’indiquer le chemin de l’exécutable. Le rendu natif peut demander plusieurs Go de mémoire graphique.

Les photos réelles ont servi à régler le contraste, le couvert et la distribution des pentes. La géométrie du terrain et des poquets est générée. Les photos, les poses réelles et les sorties scientifiques restent dans les dossiers locaux. L’éclairage indirect est approximé et l’évaluation du transfert synthétique-vers-réel reste à mener.

[Conventions géométriques et formats](docs/methodes.md) · [Validation du pilote](docs/validation.md) · [Textures, licences et références techniques](docs/sources.md)
