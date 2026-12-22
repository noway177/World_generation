# Provenance et choix de rendu

## Données de recherche

| Donnée accessible | Usage dans le prototype |
|---|---|
| Photographies RGB de drone | Six clichés examinés à l’échelle du vol et en recadrages natifs. Ils ont guidé les teintes du sol, la répartition du couvert, le bois mort, les limites des poquets et la visibilité des sillons. |
| Annotations COCO par image | Sélection de scènes annotées et inspection des contours sur les photographies. |
| Polygones géoréférencés des poquets | Mesure des dimensions, des orientations et des distances au voisin. Les polygones synthétiques ont ensuite été générés selon les règles du prompt. |
| Modèles numériques de terrain (MNT) | Comparaison des distributions de pentes et estimation de la hauteur des prises de vue au-dessus du sol. Le maillage du simulateur a été généré. |
| Intrinsèques et poses WebODM | Paramètres de caméra DJI M3E repris pour le modèle rectifié du pilote. Une orientation réelle a servi à une vue comparative, avec une translation vers le monde synthétique. |
| Nuages de points géoréférencés (LAZ et tuiles EPT) | Fichiers repérés dans les données accessibles. Ils n’ont servi ni à générer le terrain, ni à placer les objets, ni à calibrer le rendu. Le PLY exporté est échantillonné sur la scène synthétique. |
| Orthomosaïques | Fichiers repérés dans les données accessibles, sans usage dans la calibration du prototype. |

Le [rapport de validation](validation.md) décrit la calibration visuelle. Les données de recherche sont consultées en lecture seule. Les photos, les planches et les poses des vols réels restent en dehors du dépôt public et de la distribution Vite.

## Matériaux

Les fichiers diffuse, normal OpenGL, ARM et déplacement proviennent de [Poly Haven sous CC0](https://polyhaven.com/license). Les JPEG et leurs URL et empreintes MD5 d’origine sont conservés dans [public/maps](../public/maps/sources.json). La récupération facultative par `python3 scripts/assets.py` utilise l’API publique uniquement pour les métadonnées des matériaux. Les fichiers présents suffisent à la génération. Les albédo et normales sont en 2K, les deux autres cartes en 1K.

| Source | Auteur ou équipe | Emploi |
|---|---|---|
| [Burned Ground 01](https://polyhaven.com/a/burned_ground_01) | Rob Tuytel | Matière organique brûlée, brindilles |
| [Brown Mud Rocks 01](https://polyhaven.com/a/brown_mud_rocks_01) | Rob Tuytel | Fines, agrégats, graviers |
| [Forest Ground 04](https://polyhaven.com/a/forest_ground_04) | Rob Tuytel, Rico Cilliers | Terre minérale et plages travaillées |
| [Leafy Grass](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni | Couche basse végétalisée, recolorée |
| [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Rob Tuytel | Écorce, souches et bois mort |
| [Rock Ground 02](https://polyhaven.com/a/rock_ground_02) | Rob Tuytel | Grain des blocs et fragments rocheux |

Les géométries végétales et ligneuses sont produites par les recettes de `src/world/assets.ts`. Les roches partent d’icosaèdres subdivisés de Three.js avec déformation irrégulière et aplatissement. Aucune couronne précalculée orientée vers l’observateur n’est employée. Inter et IBM Plex Mono sont fournis localement par Fontsource, les icônes par Lucide. Les paquets installés contiennent leurs licences.

## Ressources examinées

- [Afterlight et l’éclairage précalculé](https://developers.openai.com/blog/building-afterlight-with-astra) a guidé la séparation de l’éclairage solaire direct, du ciel et d’une contribution diffuse précalculée. Recalculer plusieurs rebonds de path tracing après chaque tirage d’un couvert de plusieurs dizaines de millions de triangles demanderait un prétraitement distinct. Cette version emploie une approximation sur carte de hauteur et une vue solaire du monde réel généré. Le ciel est calculé avec le module [Sky de Three.js](https://github.com/mrdoob/three.js/blob/r180/examples/jsm/objects/Sky.js).
- [Building games with Astra](https://developers.openai.com/blog/how-to-build-games-with-astra) inspire le découplage des données, des workers et de l’affichage. WebGL2 donne ici accès à plusieurs cibles simultanées, aux textures de profondeur et à une lecture binaire contrôlée. Le même chemin de rendu a été exercé sous Chrome en interaction et en lot. WebGPU et TSL n’ont pas été comparés expérimentalement.
- [TreeGen Studio](https://github.com/SamG-Coder/ProcThreeTree), son [guide forêt](https://github.com/SamG-Coder/ProcThreeTree/blob/main/docs/guides/forest.md), le [guide de croissance](https://github.com/SamG-Coder/ProcThreeTree/blob/main/docs/guides/growth.md) et les [recettes de matériaux](https://github.com/SamG-Coder/ProcThreeTree/blob/main/docs/guides/materials.md) proposent notamment des mélanges boréaux, des stades jeunes, des variantes par espèce, une stratification du sous-bois et l’export instancié. Leurs exemples comportent aussi des conifères et un exemple à 18 ans. L’expérience locale vise surtout une repousse feuillue de 1 à 6 ans et des rémanents. Elle utilise des variantes déterministes et un GLB instancié avec matériaux portables. Elle n’embarque ni code ni modèle de TreeGen Studio.
- [Three.js Game Skills](https://github.com/majidmanzarpour/threejs-game-skills) a servi pour organiser les références, nommer les vues, répéter les captures et vérifier les régressions. Les essais d’alignement métrique et les passes par identifiant ont été développés pour le cas multivue.
