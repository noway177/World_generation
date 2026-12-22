# Monde et données scientifiques

## Repères

L’unité est le mètre. X pointe vers l’est, Y vers le haut et −Z vers le nord. Le plan XZ a son origine au centre de la parcelle. Le zéro de Y est le niveau de référence du relief synthétique. La surface locale peut traverser ce niveau. Avec une origine géographique `[E0,N0,H0]`, convertir un point projeté en `[E−E0,H−H0,N0−N]`. Le pilote ne revendique aucun géoréférencement absolu.

Dans `scene.json` les paires sont des `[X,Z]`. Les sommets `polygonXYZ` et `boxXYZ` reprennent le Y interpolé sur le terrain. Un anneau est fermé implicitement. Entre deux sommets, l’arête est droite en XZ et épouse les triangles du terrain en Y. Pour la reprojection fine, utiliser ces triangles, disponibles dans `scene.glb`. L’angle longitudinal en radians part de +Z vers +X. Son vecteur est `[sin(angle),0,cos(angle)]`. L’incidence signée est en degrés depuis la tangente de la ligne. `side` vaut −1, 0 ou +1 suivant la normale locale `[cos(angle de ligne),−sin(angle de ligne)]` en XZ. `path` et `station` indexent la ligne et son échantillon à partir de zéro.

## Génération

1. Le worker résout la configuration et tire les obstacles avant les parcours. Les formes d’exclusion sont des polygones à 16 côtés comprenant le pied de la souche ou du bloc. Les petits éléments franchissables sont ajoutés ultérieurement.
2. Un programme dynamique choisit les positions et variations de cap sur des sections espacées d’environ 2 m. Le coût pénalise la déviation, le changement de direction, la pente locale et la proximité des obstacles. Après interpolation cubique, les normales locales définissent l’enveloppe de la machine et les deux rubans. L’entraxe de 2,90 m et les bandes de 0,56 m laissent 2,34 m libres. Les courbes sont monotones en Z. Les boucles de travail et les demi-tours en dehors de la parcelle ne sont pas modélisés.
3. Les stations semi-régulières offrent des candidats centraux et bilatéraux. Les tests d’arêtes, d’inclusion et de distance portent sur les vrais anneaux. Ils rejettent les polygones non simples, les chevauchements et les écarts trop faibles. Chaque nouvel essai ajuste le tracé et peut ouvrir davantage l’espacement. Après épuisement des essais, un nouveau tirage déterministe des obstacles précède la prochaine recherche. Un échec final est signalé. Les contraintes restent actives. Le format accepte de 1 à 254 instances et de 2 à 5 passages, sans garantie de faisabilité pour chaque densité.
4. Le polygone d’un poquet contient 36 sommets. Les champs `width` et `length` sont les dimensions de conception avant perturbation du bord. La boîte orientée borne tous les sommets perturbés. Les instances restent distinctes avec un écart minimal de 32 cm. La distance signée au polygone module le mélange, l’érosion, la repousse, le lissage et la dépression. `depth` et `groove` sont des amplitudes de travail avant atténuation. Huit profils de dent dépendent uniquement de la coordonnée transversale, avec des interruptions dues au bruit local.
5. Une grille non uniforme partage ses sommets, avec un pas de 5 cm autour de la zone scarifiée, 10,5 cm ailleurs dans la parcelle et 18,5 cm en marge. Plusieurs octaves décrivent pente, bosses, humus et grain. Les chenilles ont leur propre champ de déformation et de compression. Les coordonnées des végétaux et du bois sont calculées sur les deux triangles réels de chaque maille.
6. Les recettes locales incluent des jeunes feuillus inspirés du tremble et du bouleau, de l’aulne, des graminées, des herbacées, des chicots, des racines, des houppiers secs et des pierres. Les limbes sont des surfaces opaques pliées à deux faces, avec transmission lumineuse approximative. Les mousses utilisent une couche du matériau. Les variations d’échelle, de teinte et de densité dépendent du terrain, du mois et de l’humidité. Aucune géométrie ne dépend de la caméra.

## Rendu

Le moteur WebGL2 utilise deux tableaux de textures avec mipmaps. Albédo et hauteur sont combinés dans le premier, normales XY, rugosité et occlusion dans le second. Les normales de détail, le grain, la distorsion des UV et la variation des mélanges sont liés au monde. La hauteur de texture participe au mélange. Les dents et les chenilles sont déplacées dans les sommets, sans décalage de parallaxe à l’écran.

L’heure civile, le fuseau, le jour représentatif du mois, la latitude et la longitude déterminent la direction approximative du soleil. L’azimut est compté depuis le nord vers l’est. La hauteur solaire automatique est bornée à 5° au minimum. Les deux angles sont surchargeables. Une carte d’environnement du ciel de Three.js, une profondeur solaire de 8 192² et une vue verticale de 4 096² du monde sont recalculées à chaque construction, dans les limites du GPU. La vue verticale enregistre la hauteur et une approximation de la radiance sortante. Le shader échantillonne 12 directions et rayons pour l’occlusion de proximité et la contribution diffuse voisine. Ombres solaires filtrées, nuages fixes et terme spéculaire GGX complètent l’éclairage. Le calcul d’horizon ne voit que la surface supérieure de cette carte. Les rebonds multiples et le transport complet sous la canopée ne sont pas résolus.

La scène d’annotation ne participe à aucune de ces passes. Elle possède des lignes sans éclairage, drapées par pas de 12 cm au plus et rendues après le RGB de l’interface, sans test de profondeur. Son état est absent des exports. Le monde n’a ni animation temporelle ni imposteur. Le bruit déterministe est calculé en coordonnées monde. La reproductibilité binaire des rendus a été contrôlée sur la même combinaison navigateur, pilote et GPU.

## Caméra perspective

La calibration de référence provient d’une DJI M3E et d’un modèle Brown WebODM. Les coefficients originaux sont conservés dans `calibration-source.json` pour la référence et `sourceBrown` par pose WebODM importée. Les sorties utilisent un sténopé rectifié. Il faut rectifier les JPEG réels ou tenir compte de la distorsion Brown pour confronter directement des coordonnées pixel. Pour `d = max(W,H)`, on emploie `fx = focal_x d`, `fy = focal_y d`, `cx = (W−1)/2 + c_x d` et `cy = (H−1)/2 + c_y d`.

| Paramètre du pilote | Valeur |
|---|---|
| W × H | 5 280 × 3 956 pixels |
| fx, fy | 3 666,6823 px |
| cx, cy | 2 622,2162 et 1 916,2488 px |
| Profondeur | Z caméra CV positif, mètres, 0 pour aucun retour |
| Champ sur plan horizontal à 55 m | 79,20 × 59,34 m, environ 1,50 cm par pixel |

L’origine des pixels est le centre du pixel supérieur gauche, à (0,0). Les colonnes augmentent à droite et les lignes vers le bas. La matrice K est stockée ligne par ligne. Les tableaux 4 × 4 sont aplatis par colonnes. La caméra OpenGL regarde selon −Z, avec +Y vers le haut. La caméra CV regarde selon +Z, avec +Y vers le bas. `worldToCameraCV = diag(1,−1,−1,1) × worldToCameraGL`. `cameraToWorld` et le quaternion `[x,y,z,w]` utilisent les axes OpenGL. La correction d’un demi-pixel concerne les limites du frustum, identiques dans toutes les passes.

Le vol généré garde une altitude fixe. La valeur `flight.agl` désigne la hauteur au-dessus du sol au premier cliché. Le registre indique l’altitude locale commune `flight.altitudeY`, égale à la cote du sol au départ plus cette hauteur. La distance au sol affichée pour chaque cliché varie avec le relief. Les poses importées conservent leurs coordonnées XYZ.

Le plan de vol alterne le sens des lignes. Le pas longitudinal vaut `agl × height / fy × (1 − along)` et le pas latéral vaut `agl × width / fx × (1 − across)`. Ces recouvrements sont nominaux sur le plan horizontal du départ. Pour chaque cliché, les rayons de coin rencontrent le relief par marche puis bissection. Le registre conserve ces intersections dans `footprintsXZ`. L’interface ajuste les paramètres hors limites pour garder les emprises dans le terrain. La génération par lot signale un champ hors terrain.

### Import

Un fichier `{"poses":[...]}` peut reprendre les objets `poses` du registre, avec au minimum `key`, `center`, `quaternion` et `k`. Un fichier WebODM réunit `origin`, `cameras` et `shots`. Le premier est le triplet projeté en mètres, le deuxième le contenu de `cameras.json` et le dernier la FeatureCollection de `shots.geojson`, filtrée sur les images voulues. La convention d’import utilisée par le simulateur est la suivante. `properties.translation` donne le centre projeté et `properties.rotation` est le vecteur de Rodrigues monde ENU vers CV. Les autres conventions de translation doivent être converties préalablement. Un exemple local est créé par `scripts/references.py`. Aucune photo n’est lue par l’importeur.

## Fichiers et vérité terrain

```text
exports/<horodatage>/scene-001-734/
  job.json
  world/
    scene.json  calibration-source.json  scene.glb  surfaces.ply
    grid.json  dtm_m.npy  dsm_m.npy  ids.npy  ids.png
  acquisitions/vue-0001/
    rgb.png  camera.json  scene.json  depth_m.npy
    visible.npy  visible.png  amodal.npy  amodal.png  amodal_rows.json
```

- Le registre joint chaque ID à sa couleur RGB, son polygone XZ, ses sommets XYZ, sa boîte, sa trajectoire et ses paramètres. Le fond vaut 0. Les PNG colorisés servent au contrôle. Les matrices `uint8` NPY sont la référence. Toutes les matrices image sont en ordre C, forme (H,W).
- Une étiquette de sommet accélère le choix du polygone candidat dans un halo de 14 cm, supérieur à la diagonale de la maille fine et inférieur à la moitié de l’écart entre instances. Le fragment de terrain applique ensuite un test pair-impair sur le polygone exact en XZ. La passe visible utilise la profondeur de toutes les géométries, obstacles compris. Le fond et les surfaces masquantes ont une étiquette nulle.
- Le framebuffer à sorties multiples conserve l’ID dans l’alpha et les bits IEEE 754 de la profondeur axiale dans une seconde sortie RGBA8. Les identifiants sont sans mélange, dithering, conversion colorimétrique ou anticrénelage. Le fichier RGB est un PNG de type 2, avec exactement trois canaux de 8 bits. Le filtre PNG Sub et la compression DEFLATE sont sans perte. Sur le GPU testé, une passe couleur seule avec couverture MSAA 4× adoucit les bords avec la même matrice. Les identifiants et profondeurs restent évalués au centre. Les couleurs d’un bord peuvent donc représenter plusieurs surfaces.
- La passe amodale rend chaque région seule sur ses triangles réels. `amodal_rows.json` contient pour chaque ID des triplets `[ligne, première_colonne, longueur]`. Ce format conserve les projections superposées. `amodal.npy` garde le premier ID, donc le plus petit, à ces pixels.
- Le MNT correspond au sol seul, le MNS au premier fragment vu verticalement. Les deux stockent Y en mètres en float32. `grid.json` donne le centre du premier pixel et le pas effectif. Les colonnes suivent +X et les lignes +Z. Le raster `ids.npy` couvre la zone utile sans marge. Le GLB contient aussi la marge.
- Le GLB exige `EXT_mesh_gpu_instancing`. Il reprend la topologie et les transformations. L’albédo du sol est précalculé pour l’échange, les matériaux glTF et les teintes par instance approchent les shaders de l’application. Le PLY binaire little-endian comporte 300 000 points XYZ sans couleur. La moitié provient de la surface du terrain, l’autre des triangles instanciés avec une allocation par emprise. Cet échantillon stratifié n’imite pas un LiDAR.

### Reprojection d’un pixel visible

```python
import json
from pathlib import Path
import numpy as np

p = Path("exports/pilote/scene-001-734/acquisitions/vue-0002")
m = json.loads((p / "camera.json").read_text())
depth = np.load(p / "depth_m.npy")
ids = np.load(p / "visible.npy")
v, u = np.argwhere(ids == 20)[0]
cv = np.linalg.solve(m["K"], [u, v, 1]) * depth[v, u]
M = np.array(m["worldToCameraCV"]).reshape(4, 4, order="F")
xyz = np.linalg.solve(M, [*cv, 1])[:3]
```

Les pixels cachés n’ont pas la profondeur du poquet dans `depth_m.npy`. Utiliser la surface du terrain pour leur intersection amodale.
