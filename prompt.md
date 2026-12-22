Générateur procédural de scènes forestières 3D photoréalistes — Poquets et acquisitions multivues
1. Objectif général
Ce projet de recherche porte sur la segmentation d’instances multivue de poquets à partir d’images de drone.

Développe un simulateur 3D interactif et un générateur procédural de terrains forestiers extrêmement réalistes avec Three.js. Il doit produire de véritables environnements tridimensionnels persistants, que l’on peut observer depuis n’importe quelle position de caméra, et non une succession d’images indépendantes ou un simple panorama.

L’objectif à terme est de générer automatiquement de nombreux terrains différents, de simuler des vols de drone au-dessus de ces terrains et de produire les annotations exactes de chaque poquet dans le monde et dans les différentes images.

La priorité absolue de cette première expérimentation est le réalisme visuel des acquisitions nadirales et la cohérence géométrique de la scène. Il ne s’agit pas d’un jeu vidéo. Ne privilégie pas la rapidité d’exécution au détriment du réalisme des rendus finaux.

Le monde doit être suffisamment détaillé et réaliste pour qu’une éventuelle amélioration photographique ultérieure par Nano Banana Pro ne nécessite que de petites corrections d’apparence, sans modification de la géométrie. N’intègre pas Nano Banana Pro au pipeline de cette première version : les images doivent être générées directement à partir de la scène 3D.
2. Analyse préalable des véritables images de drone
Le dossier `#CHEMIN FICHIER DE REFERENCE` peut contenir des images de drone de terrains forestiers scarifiés au Québec. Recherche ce dossier dans l’environnement du projet et dans les emplacements de données accessibles. Ne suppose pas sa structure interne : inspecte-la pour identifier les photographies RGB, les éventuelles annotations et les métadonnées des acquisitions. Si le dossier est inaccessible, indique-le clairement plutôt que de prétendre l’avoir étudié.

Avant de commencer à construire la scène :

Sélectionne un échantillon représentatif de photographies aériennes, provenant de différentes acquisitions si possible. Ce sont des images de drone, généralement nadirales, et elles constituent la référence visuelle principale.
Observe les images globalement, puis examine des recadrages à haute résolution pour distinguer les textures du sol, les vraies limites des poquets, les traces de machinerie, les roches, les souches, les débris de coupe et la végétation.
Analyse la distribution spatiale des poquets, leurs dimensions apparentes, leur orientation vis-à-vis des trajectoires et leur contraste avec le terrain environnant.
Étudie les couleurs, les proportions de végétation et de sol nu, les ombres, les différences d’éclairage ainsi que le caractère irrégulier des surfaces.
Si des annotations, des orthomosaïques, des modèles d’élévation ou des paramètres de caméras sont présents, utilise-les pour affiner les paramètres du simulateur, sans présumer de leur disponibilité.
Constitue une planche de références avec des exemples variés, puis utilise-la tout au long du développement pour comparer les rendus synthétiques aux photographies réelles.

Ces images peuvent servir de références de conception et de calibration pour la preuve de concept. Ne les affiche pas simplement comme une image plane plaquée sur le terrain pour simuler un monde 3D. Ne modifie pas les données originales de #CHEMIN FICHIER DE REFERENCE. N’envoie pas ces images vers un service externe sans autorisation.

Documente les références utilisées. Pour une future évaluation scientifique, les vols servant à la conception ou à la calibration devront être séparés des vols utilisés pour évaluer le transfert synthétique-vers-réel.
3. Architecture technique et méthodes de génération 3D
Développe le simulateur principalement avec Three.js, TypeScript et Vite. Choisis l’architecture exacte en fonction des besoins et des outils réellement disponibles. Utilise les versions compatibles des dépendances et documente-les.

Inspire-toi des méthodes récentes suivantes, en consultant les ressources pertinentes et en adaptant les techniques au contexte forestier :

Building a photorealistic browser game with GPT-6.3 Astra (https://developers.openai.com/blog/building-afterlight-with-astra) : éclairage indirect précalculé, matériaux photoréalistes, shaders personnalisés, rendus natifs haute résolution et inspection visuelle avec Playwright.
Building games with Astra (https://developers.openai.com/blog/how-to-build-games-with-astra) : architecture indépendante du moteur de rendu, Three.js/WebGPU et TSL, génération procédurale reproductible, scènes de test fixes, inspection des rendus et tests automatisés.
ProcThreeTree / TreeGen Studio (https://github.com/SamG-Coder/ProcThreeTree) et sa documentation sur les forêts (https://github.com/SamG-Coder/ProcThreeTree/blob/main/docs/guides/forest.md) : génération procédurale d’arbres et de végétation, espèces et biomes, variations déterministes, matériaux PBR et export GLB.
Three.js Game Skills (https://github.com/majidmanzarpour/threejs-game-skills) : méthodes de direction artistique, d’organisation des assets, de contrôle qualité et de capture automatisée de scènes Three.js. Utilise les idées pertinentes de rendu et de validation plutôt que toute la logique de jeu.
ProcThreeTree : matériaux de l’écorce et des feuilles (https://github.com/SamG-Coder/ProcThreeTree/blob/main/docs/guides/materials.md) : production de matériaux cohérents et de cartes de texture à partir de recettes reproductibles.
Principes d’architecture
Sépare clairement la génération du monde, les assets 3D, les matériaux, le rendu RGB, les caméras, les annotations et l’interface utilisateur.
Utilise un référentiel métrique commun (une unité = un mètre) et documente les axes, l’origine du monde ainsi que les conventions de coordonnées des caméras. Par exemple, Three.js est généralement Y-up, alors que les données géographiques peuvent être Z-up ; explicite la conversion.
Utilise des seeds déterministes pour reproduire un terrain identique, y compris sa géométrie, ses poquets, ses obstacles et ses matériaux. La génération ne doit pas dépendre de la position de la caméra ni de l’ordre des rendus.
Utilise des meshes texturés pour les surfaces continues. Le nuage de points pourra ensuite être dérivé de la scène 3D ; il ne constitue pas à lui seul le moteur de rendu.
Envisage WebGPU et les shaders TSL si cela améliore effectivement la qualité ou la capacité de rendu, ou WebGL2 avec des shaders GLSL personnalisés lorsque cette solution est mieux supportée. Ne change pas de renderer uniquement pour suivre une tendance.
Utilise des workers, des meshes instanciés, la mise en cache des assets et une gestion de la mémoire adaptée aux grandes scènes lorsque cela est utile.
Prévois deux niveaux de qualité : une visualisation interactive et un rendu scientifique haute qualité. Pour ce dernier, fige les niveaux de détail et désactive la végétation qui suit la caméra, les imposteurs dépendant du point de vue ou tout effet modifiant la géométrie entre les acquisitions.
4. Caractéristiques générales du terrain forestier
La scène représente une forêt boréale de feuillus québécoise ayant subi un feu de forêt, puis une coupe forestière totale récente.

Dimension initiale proposée : 80 × 80 mètres, configurable. Prévoir une marge de terrain autour de la zone étudiée pour que les photographies de drone ne révèlent pas les bordures artificielles du monde.
Nombre d’années écoulées depuis le feu de forêt jusqu’à la création des poquets : entre un et six ans, choisi aléatoirement.
Peu d’arbres matures en raison de la coupe totale.
Présence simultanée de végétation basse, de jeunes arbres, de buissons et de débris de coupe forestière.
Terrain passablement accidenté, obligeant la machinerie à adapter ses déplacements.
Environ 50 % du sol non travaillé est caché par de la végétation basse.
Sol composé de terre, d’humus, de sable et de gravier, typique des sols podzoliques du nord du Québec.

Génère un maillage de terrain continu présentant des variations réalistes de relief à différentes échelles : ondulations générales, petites bosses, creux, roches et irrégularités locales. Évite les surfaces artificiellement planes et les motifs de bruit répétitifs.

Si une vraie carte d’élévation est disponible dans les données, elle peut servir à calibrer la distribution des pentes et des hauteurs. Préserve suffisamment de détail local pour représenter les modifications centimétriques de la scarification, soit par géométrie locale, soit par déplacement contrôlé de surface, sans imposer un maillage uniformément très dense sur tout le terrain.
5. Végétation, souches, débris et assets 3D
Utilise ProcThreeTree ou d’autres modèles compatibles et suffisamment réalistes pour générer la végétation adaptée au Québec. Analyse notamment les exemples de forêt boréale, leurs espèces, leurs classes d’âge et leurs méthodes d’exportation.

Intègre :

Jeunes arbres de formes, hauteurs et densités variées.
Buissons, herbes, mousses et végétation basse.
Branches et brindilles mortes, troncs, souches et débris de coupe.
Roches petites, moyennes et grosses, gravier et textures de sol hétérogènes.

La végétation ne doit pas former un tapis uniforme. Répartis-la en groupes irréguliers, avec des zones moins couvertes et d’autres plus denses, en t’inspirant des images de référence. Adapte sa répartition au relief, au sol, à la scarification et à la saison.

Environ 50 souches grises et vieillies doivent être présentes dans la scène initiale. Leur position est aléatoire et répartie sur l’ensemble de la scène.

Place les souches et les obstacles infranchissables avant de calculer les trajectoires et les poquets.
Aucun poquet ne peut être placé à l’emplacement d’une souche.
Les trajectoires de l’excavatrice doivent contourner les souches.

Génère ou procure-toi des assets 3D et des textures suffisamment détaillés. Ne limite pas le réalisme à des primitives géométriques. Si des textures ou modèles existants sont utilisés, par exemple des assets PBR de Poly Haven (https://polyhaven.com/) ou des modèles de végétation spécialisés, vérifie leur licence et leur provenance. Les services de génération d’assets peuvent être envisagés si disponibles et autorisés, mais le pipeline doit rester fonctionnel sans API payante obligatoire.

Crée plusieurs variantes de chaque asset ou de chaque recette procédurale. Évite la répétition de silhouettes, de branches, de motifs de texture ou de dimensions identiques.
6. Trajectoires de la machinerie forestière
Génère initialement entre deux et cinq trajectoires de machinerie forestière, espacées préférentiellement d’environ 6 mètres.

Les trajectoires de l’excavatrice à chenilles sont légèrement sinueuses.
Les deux chenilles laissent deux légers sillons parallèles, espacés d’environ 2,9 mètres. Définis explicitement si cette valeur est mesurée entre les axes ou autrement, et rends la largeur des chenilles configurable.
Les trajectoires doivent s’adapter au relief accidenté et contourner les souches et obstacles infranchissables.
La machine ne doit pas repasser sur des sillons déjà réalisés.
Des débris ligneux écrasés et des modifications légères de la végétation et du sol doivent être visibles dans les traces.
Aucune excavatrice ne doit être présente dans la scène finale.

Calcule explicitement les trajectoires sous forme de courbes ou polylignes dans le monde. Les traces des chenilles doivent suivre leur direction locale et respecter le relief. Utilise une validation géométrique des collisions entre trajectoires, souches et autres obstacles.

L’espacement entre trajectoires est une valeur nominale : il peut être ajusté localement si nécessaire pour respecter les contraintes géométriques et éviter les chevauchements irréalistes.
7. Caractéristiques physiques et visuelles des poquets
Un poquet est une zone très légèrement travaillée mécaniquement avec une excavatrice équipée d’un râteau géant ou simplement de grosses dents, afin d’effleurer légèrement le sol en surface et de remuer la terre, sans creuser ni déplacer de terre.

Les poquets ont une forme approximativement rectangulaire, aux contours légèrement irréguliers et aux extrémités aplaties.
Dimensions nominales : environ 3 mètres de largeur, 6 mètres de longueur et à peine 2 centimètres de profondeur.
Certains poquets sont légèrement déformés ou irréguliers, tandis que d’autres sont plus réguliers.
Les poquets contrastent très peu avec l’environnement et le sol avoisinant, ce qui rend leur détection difficile.
Certains poquets montrent des signes d’érosion.
Certains poquets sont partiellement obstrués visuellement par de petits buissons ou de jeunes arbres.
La moitié des poquets présentent les sillons laissés par les huit dents de l’outil de scarification. Les sillons ont une profondeur de 1 à 2 centimètres, peuvent être estompés ou interrompus et sont toujours parallèles à l’axe longitudinal du poquet, jamais perpendiculaires.
Tous les poquets présentent des petites, moyennes et grosses roches, du gravier ou des débris ligneux.
Les pourtours des poquets ne doivent pas créer d’ombres de bordure artificielles, puisque les poquets sont au même niveau général que le sol environnant.
Intégration au terrain
Un poquet n’est pas un objet rectangulaire marron posé sur le terrain.

Représente chaque poquet comme une région réelle du terrain, dont la végétation, la texture, la microgéométrie, la rugosité et éventuellement la hauteur locale ont été modifiées par le passage de l’outil.

Pour cela :

Construis un polygone d’instance irrégulier en coordonnées monde, approximativement rectangulaire.
Intègre sa forme et ses sillons au maillage ou au déplacement local de surface.
Utilise un mélange progressif des matériaux naturels et scarifiés aux frontières du poquet.
Représente les sillons en fonction des dimensions et de l’orientation locales du poquet, avec de la variabilité naturelle.
Conserve du gravier, des roches et des débris dans les zones travaillées, et laisse une repousse ou des occlusions plausibles.
Évite les contours noirs, les bordures nettes, les dénivelés importants, les fossés et les contrastes artificiellement élevés.

La frontière exacte de l’instance est une donnée géométrique persistante et ne doit pas être déduite de sa couleur finale.
8. Positionnement et orientation des poquets
Placer exactement 30 poquets au total dans la scène initiale, en suivant les trajectoires de la machine forestière. Le nombre doit être configurable pour les scènes suivantes ; il ne s’agit pas de garantir 30 poquets visibles dans chaque image individuelle du drone.

Leur disposition géométrique doit être semi-régulière et représentative du travail d’un opérateur de machinerie lourde.
Poquets situés de part et d’autre des trajectoires
Produire des poquets à gauche et à droite de la trajectoire de l’excavatrice.
Disposition approximativement symétrique de part et d’autre de la trajectoire, avec des interruptions et décalages naturels.
Ces poquets sont situés en dehors de l’espace compris entre les deux traces parallèles des chenilles.
Ils ne doivent pas se superposer aux sillons de l’excavatrice.
La plupart des poquets présentent un angle d’incidence d’environ 35 degrés par rapport à la trajectoire locale, avec une variation de plus ou moins 15 degrés.
Certains poquets sont orientés à angle droit par rapport à la trajectoire.
Introduire de la variabilité dans les formes et les angles.
L’opérateur peut occasionnellement ne pas réaliser un poquet à gauche ou à droite de sa trajectoire en raison d’obstacles.
Poquets situés au milieu des trajectoires
Il est impératif de générer également des poquets au milieu des chemins empruntés par l’excavatrice.

Ils sont positionnés entre les deux traces parallèles des chenilles.
Leur axe longitudinal est parallèle à la direction locale de la trajectoire.
Leur largeur est adaptée à l’espace réellement disponible entre les traces. Si la largeur nominale de 3 mètres est incompatible avec cet espace, réduis uniquement la largeur des poquets centraux de manière réaliste.
De petits talus, zones de sol non travaillé ou débris doivent rester visibles entre chaque poquet.
Validation de la disposition
Aucune superposition de poquets entre eux, de poquets avec les souches ou de poquets avec les traces des chenilles.
Vérifie les collisions à partir de polygones réels, pas seulement des centres ou des boîtes englobantes.
Si une disposition initiale ne peut pas contenir les 30 poquets sans violer les contraintes, ajuste les trajectoires ou la disposition et régénère les candidats plutôt que de forcer des chevauchements.
Enregistre pour chaque instance son identifiant, son polygone exact, son centre, ses dimensions, son orientation, le type central ou latéral, la trajectoire associée et les paramètres de scarification.
9. Conditions climatiques, saison et vieillissement
Les paramètres suivants doivent être configurables et reproductibles à partir de la seed :

Saison : du début du printemps au début de l’automne.
Pluviométrie : une saison pluvieuse génère davantage de végétation et une saison sèche en génère moins.
Âge des poquets : de 1 jour à 1 mois après leur création.
Érosion et début de repousse de végétation.
Temps écoulé depuis le feu de forêt.
Humidité du sol, quantité de roches et débris, densité et couleur de la végétation.

Dans tous les cas, le sol est légèrement humide en raison d’une averse récente mais aucune trace d’eau ni accumulation d’eau ne doit être visible.

Le rendu doit correspondre à une journée ensoleillée avec des passages nuageux, vers 10 h 30. Simule des ombres de nuages plausibles, diffuses et irrégulières au sol. Pour un même vol, fige la position du soleil, les nuages, l’état de la scène et les variations temporelles afin de ne pas modifier artificiellement les observations entre les vues. Rends la direction du soleil paramétrable en fonction de la saison et de la localisation de la scène.
10. Photoréalisme : techniques de rendu à privilégier
Ne te contente pas d’un rendu de jeu vidéo standard. Le rendu nadiral haute résolution doit être aussi proche que possible des photographies réelles du dossier #CHEMIN FICHIER DE REFERENCE.
Matériaux et textures
Utilise des matériaux PBR, avec albedo, roughness, normal maps, displacement/height et éventuellement ambient occlusion, selon ce qui est physiquement pertinent.
Privilégie les textures de grande qualité et multi-échelles : grandes variations lentes du terrain, puis détails fins de terre, grains, gravier, humus, écorce et feuilles.
Évite les textures répétitives visibles à haute altitude, notamment en combinant plusieurs échelles, des variations d’UV et des mélanges stochastiques ou procéduraux liés au monde.
Utilise des matériaux qui réagissent correctement à la lumière ; ne peins pas les ombres ou reflets directionnels directement dans l’albedo. Si tu génères des textures, privilégie un éclairage plat et diffus dans la texture source.
Fais dépendre l’usure, l’érosion, la repousse et les variations de teinte de la géométrie et du contexte local : pente, zones scarifiées, tracks, voisinage de roches ou souches.
Pour les plantes, représente correctement la silhouette, la densité et la transparence des feuilles ou aiguilles. Les silhouettes des assets doivent aussi être crédibles vues de dessus.
Éclairage et rendu
Utilise un éclairage solaire directionnel et un environnement HDRI ou un modèle physique du ciel, avec des ombres correctes et une contribution diffuse du ciel.
Évalue l’utilisation d’une illumination globale ou du path tracing, notamment pour le mode d’export scientifique. Si du path tracing intégral n’est pas pratique, envisage le précalcul d’éclairage indirect (lightmaps, probes ou autre méthode compatible) combiné à un éclairage direct et des ombres correctes.
Calcule l’éclairage précalculé à partir de la scène effectivement générée ; invalide-le et régénère-le si sa géométrie ou ses conditions lumineuses changent.
Utilise une occlusion ambiante subtile et des ombres de contact cohérentes pour les roches, débris, végétation et souches.
Calibre l’exposition, la balance des blancs, le tone mapping et la restitution des couleurs sur les références réelles.
Évite les saturations artificielles, les halos, le bloom excessif, le flou cinématique, le grain artificiel prononcé et les effets de profondeur de champ. Une photographie nadirale de drone est nette et doit conserver ses détails.
Utilise la résolution native demandée au moment de l’export, sans rendre une petite image puis l’agrandir. Ne mesure pas le réalisme uniquement sur les petites captures d’écran de l’interface.

Si tu choisis de réduire la complexité pour l’interaction en temps réel, conserve un mode de rendu final haute qualité indépendant. L’objectif est de produire des données, pas d’atteindre un nombre d’images par seconde de jeu.
11. Simulation des acquisitions par drone
Implémente une caméra perspective et un simulateur de vol permettant de placer plusieurs caméras à différentes positions du monde.

Paramètres initiaux :

Altitude nominale : 55 mètres au-dessus du terrain (AGL).
Axe optique parallèle à la direction de la gravité, directement vers le sol.
Prise de vue strictement nadirale.
Résolution native : 5280 × 3956 pixels.
Chevauchement longitudinal et latéral configurable, avec une valeur initiale d’environ 90 %.
Éclairage et conditions environnementales définis dans les sections précédentes.

Utilise les intrinsics réelles si elles sont présentes dans les données ; sinon, propose une focale et un champ de vision provisoires documentés et configurables. La résolution seule ne suffit pas à déterminer le champ couvert au sol. Calcule les espacements entre les clichés et les lignes de vol à partir du champ couvert, du relief et de l’overlap souhaité.

Permets l’importation ultérieure des véritables poses de caméras et paramètres intrinsèques/extrinsèques des vols de référence, par exemple issus de WebODM. Enregistre chaque pose et sa matrice de projection, la convention de profondeur et les unités.

Les images doivent provenir de véritables rendus perspective de la même scène 3D ; ne produis pas les vues en recadrant ou déformant une seule image aérienne.

Pour le rendu scientifique d’un même vol :

Fige la scène, les assets, les textures, les niveaux de détail et l’éclairage.
Rends toutes les images à partir de caméras distinctes et correctement positionnées.
Désactive le jitter et tout décalage de projection non documenté entre les passes RGB, profondeur et annotations.
Désactive tout effet dépendant de la caméra qui déplacerait la végétation ou modifierait le monde.
12. Annotations des poquets : séparation stricte de la scène et du rendu
Vérité terrain géométrique
Les 30 poquets de la scène initiale doivent posséder chacun un identifiant unique et une annotation exacte, définie dans le référentiel monde. Les annotations doivent être obtenues à partir des géométries réellement utilisées pour construire les poquets, et non estimées visuellement après la génération.

Conserve dans un registre indépendant les identifiants, polygones d’instance et rectangles orientés ou quadrilatères englobants de chaque poquet, ainsi que leur correspondance. Les annotations précises doivent inclure toute l’étendue du poquet, y compris les parties cachées par la végétation.
Bouton d’affichage des annotations
Ajoute dans l’interface un bouton clairement identifiable : « Afficher les annotations » / « Masquer les annotations ».

Quand l’affichage des annotations est activé :

Superpose un rectangle rouge orienté ou un quadrilatère rouge au-dessus de chaque véritable poquet, suivant sa position, ses dimensions et son orientation dans le monde.
Les rectangles suivent le relief local et restent correctement alignés lors du déplacement ou de la rotation de la caméra.
Utilise des contours rouges bien visibles, avec éventuellement un remplissage rouge très transparent. Ne masque pas inutilement la texture du terrain.
Permets de voir les annotations y compris pour les poquets partiellement obstrués, dans un mode de visualisation amodale (la couche de débogage peut être rendue au-dessus des occlusions). Si utile, propose en plus un mode respectant les occultations de la scène.
Affiche facultativement les identifiants des instances et propose, en complément des rectangles rouges, une visualisation des polygones précis.

Exigence impérative : cette couche de visualisation doit être totalement indépendante de la génération physique et visuelle du monde.

Les marques rouges sont désactivées par défaut.
Elles ne sont jamais peintes dans le terrain, ses textures, ses matériaux ou le rendu photoréaliste.
Elles ne font pas partie de la scène utilisée pour les ombres, réflexions, éclairage indirect ou rendu RGB.
Implémente-les dans une scène/layer séparée ou dans une passe de rendu dédiée superposée après le rendu principal, avec des matériaux sans éclairage ni ombres.
Activer ou désactiver le bouton ne doit modifier ni la seed, ni la géométrie, ni les matériaux, ni les paramètres de caméra, ni l’éclairage, ni les résultats d’export scientifique.
Les annotations restent disponibles et exploitables même quand leur affichage est désactivé.
Le rendu RGB scientifique ne doit jamais contenir les rectangles rouges, les identifiants, les repères ou un autre élément de débogage, même si les annotations sont visibles dans l’interface.

Les rectangles rouges servent à vérifier visuellement le placement des poquets. Les vrais masques d’instances sont calculés à partir des polygones précis, jamais à partir des rectangles englobants.
Masques de segmentation
Produis par caméra deux annotations distinctes :

Masque visible : chaque pixel visible appartenant à un poquet reçoit l’identifiant de son instance. Les pixels occultés par des arbres, buissons, débris ou autres surfaces reçoivent l’identifiant approprié de fond, selon la convention retenue.
Masque amodal : représente l’étendue complète des instances projetées dans l’image, y compris sous les obstructions, selon le polygone exact et la géométrie du terrain.

Pour les masques d’instances :

Chaque instance possède un identifiant stable entre toutes les vues.
Les pixels de fond utilisent l’identifiant 0 et sont noirs dans la visualisation RGB des masques.
Associe une couleur RGB unique à chaque instance pour les visualisations.
Exporte une représentation d’identifiants sans perte et non ambiguë. Désactive les mélanges de couleurs, l’antialiasing des identifiants, le tone mapping et les conversions de couleur susceptibles d’altérer les valeurs.
Utilise les mêmes intrinsics, extrinsics, dimensions et conventions de projection pour le RGB, la profondeur et les masques.
Produis si nécessaire un masque individuel par instance amodale pour conserver les éventuels chevauchements de projections, même lorsque les surfaces sont disjointes dans le monde.
13. Export des données
Pour chaque acquisition, produire :

Image RGB à la résolution native.
Carte de profondeur métrique, avec convention documentée (profondeur axiale ou distance le long du rayon).
Masque de segmentation d’instances visibles.
Masques de segmentation amodale des poquets.
Paramètres intrinsèques de la caméra et pose extrinsèque.
Correspondance entre couleurs, identifiants et polygones 3D/monde.

Permettre également l’exportation de la scène :

Maillage 3D texturé complet (GLB ou autre format documenté).
Nuage de points échantillonné depuis les surfaces 3D, éventuellement coloré.
Carte d’élévation du sol (DTM/MNT) et, si pertinent, carte de hauteur de la surface visible (DSM/MNS) distincte.
Raster de vérité terrain monde à une résolution paramétrable, initialement 5 cm, compatible avec le pipeline multivue.
Polygones détaillés des poquets dans le référentiel monde, et rectangles/quadrilatères de visualisation.
Métadonnées de configuration, seed et paramètres du terrain, des assets, des vols et de l’éclairage.

La convention d’axes et les unités doivent être cohérentes entre ces exports. L’exportation ne doit ni déplacer les instances ni réinterpréter leur géométrie.

Prévois un mode de génération automatique en lot, sans intervention manuelle à chaque image, et une organisation de dossiers et de fichiers explicite par scène et par acquisition. Commence par un petit vol de test avant de lancer des rendus massifs.
14. Interface interactive
Créer une interface de visualisation simple, sobre et utile à l’inspection scientifique.

Elle doit permettre :

Navigation libre, vue orbitale, vue à hauteur de terrain et vue nadirale de drone.
Sélection de poses de caméra et aperçu du champ photographié.
Affichage facultatif des trajectoires de l’excavatrice et du drone.
Modification des paramètres de génération et régénération depuis une seed.
Affichage/masquage des rectangles rouges d’annotations, conformément à la section 12.
Choix entre le rendu interactif et le rendu final haute résolution.
Exportation des données de scène et lancement d’un vol synthétique.
Affichage du nombre de poquets générés et de la résolution effective des rendus.

Ne surcharge pas l’image avec une interface décorative. L’inspection comparative du monde et des annotations doit rester la fonction centrale.
15. Méthodologie de développement et amélioration itérative
Ne termine pas après avoir produit une première version fonctionnelle. Le résultat doit être amélioré de manière itérative en utilisant les véritables images de drone comme objectif visuel.

Adopte une boucle de développement basée sur les résultats récents de génération 3D assistée par LLM :

Étudie les références de #CHEMIN FICHIER DE REFERENCE et définis une direction visuelle.
Construis d’abord la géométrie du terrain, les obstacles, les trajectoires et les poquets avec des annotations exactes.
Vérifie la cohérence géométrique avec une vue nadirale et le mode rectangles rouges avant d’investir dans les textures.
Ajoute les assets de végétation, les matériaux, les détails locaux et l’éclairage.
Lance réellement l’application et capture des vues de référence avec Playwright, ou un autre outil de navigateur automatisable disponible.
Compare côte à côte une photographie de drone réelle et un rendu synthétique de même orientation et d’échelle comparable. Inspecte également des recadrages haute résolution.
Identifie les défauts concrets : poquets trop visibles, géométrie trop régulière, couleurs incorrectes, manque de débris, textures répétitives, arbres artificiels, ombres incohérentes, relief insuffisant, traces irréalistes, aliasing ou manque de détail.
Modifie la géométrie, les assets, les shaders ou les paramètres en fonction de ces observations et refais les captures exactement dans les mêmes conditions.
Répète cette boucle plusieurs fois jusqu’à obtenir le meilleur résultat possible dans le temps et les ressources disponibles. Ne considère pas une capture isolée flatteuse comme une preuve de qualité.
Vérifie également plusieurs seeds, plusieurs positions du drone et plusieurs angles de navigation pour confirmer que le rendu correspond à un vrai monde 3D persistant.

Prévois des seeds fixes et des vues de référence nommées (nadir à 55 m, nadir rapproché, vue oblique, vue au niveau du sol). Expose un état de diagnostic du simulateur accessible aux tests : génération terminée, nombre de poquets, liste des IDs, pose de caméra, résolution et état du mode annotations. Les captures automatiques doivent attendre que les assets, la géométrie et les matériaux soient effectivement chargés. Si le renderer utilise une accumulation temporelle, attends un niveau de convergence adéquat pour chaque capture.

Conserve une trace des rendus avant/après les améliorations importantes, et évalue la qualité sur les références réelles plutôt que sur des critères uniquement esthétiques.
16. Validation technique minimale
En plus de la validation visuelle, implémente et exécute des tests portant sur :

Reproductibilité d’une scène lorsque la seed et la configuration sont identiques.
Présence exacte de 30 instances pour la configuration initiale, nombre configurable dans les autres configurations.
Unicité des identifiants, cohérence des polygones et absence de chevauchements interdits.
Respect des contraintes de positionnement, d’orientation et de dimensions des poquets.
Compatibilité des poses, intrinsics et extrinsics et cohérence des projections entre les vues.
Correspondance des annotations avec les véritables géométries des poquets, y compris en présence d’occlusions.
Alignement pixel à pixel du RGB, de la profondeur et des masques.
Constance du monde au changement de position de caméra.
Activation et désactivation des rectangles rouges sans régénération de la scène.
Absence de rectangles rouges et de repères dans les exports RGB scientifiques. Pour une scène et une caméra fixes, teste que le rendu scientifique et ses données sont indépendants du toggle d’affichage ; si le renderer est stochastique, fige ses paramètres d’échantillonnage ou effectue une vérification tolérante à son bruit intrinsèque.
Ouverture correcte de l’application, absence d’erreurs critiques dans la console et fonctionnement des exports.

Documente les commandes de lancement, la configuration, les dépendances, les sources des assets, les formats de données et les limites identifiées.

Le résultat attendu de cette première expérimentation est une scène forestière scarifiée réellement 3D, convaincante lorsqu’elle est photographiée depuis un drone, avec des poquets physiquement intégrés au terrain, des annotations géométriques exactes indépendantes du rendu, et la possibilité de générer plusieurs acquisitions cohérentes du même monde.

Ne prétends pas avoir atteint le photoréalisme sans présenter les rendus obtenus et leurs comparaisons aux références.