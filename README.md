# Poquet — Simulateur forestier 3D

<a href="docs/media/survol-foret.mp4">
  <img src="docs/media/survol-apercu.webp" alt="Survol continu avec tracé des poquets, puis descente et travelling entre les arbustes" width="100%">
</a>

[**Voir le vol en MP4**](docs/media/survol-foret.mp4) · [Lire le prompt initial](prompt.md) · [Comprendre la génération](docs/methodes.md)

## Objectif

Ce projet génère un **monde forestier en 3D** avec terrain, végétation, relief, souches, roches et poquets. Un poquet est une petite parcelle de sol travaillée superficiellement avant la régénération forestière.

Le monde généré permet de simuler des vols de drone et de produire rapidement des données synthétiques annotées. Chaque scène existe réellement en trois dimensions et peut être observée depuis plusieurs positions. Les vues peuvent donc couvrir le même terrain sous différents angles et conserver les identifiants des poquets d’une vue à l’autre. Les sorties comprennent les images RGB, la profondeur, les masques visibles et amodaux ainsi que les identifiants d’instances.

Le projet a été créé avec **Codex et GPT‑6.3 Astra**, en mode de raisonnement **Ultra**. Le prototype initial a été publié en environ **40 minutes**. Le nombre de tokens de la conversation n’est pas disponible dans l’historique consulté. Le générateur et le rendu sont écrits en **TypeScript** et s’appuient sur **Three.js** pour l’affichage 3D, avec **WebGL2** et **Vite**.

## Images simulées et masques associés

Résultats de simulation d’une prise de vue par drone et masque associé. L’image RGB apparaît à gauche. Le masque amodal à droite indique l’étendue complète des poquets, y compris sous la végétation.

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
