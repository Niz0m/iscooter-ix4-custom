# Améliorations

Journal de la boucle d'amélioration. Branche de travail : `claude/project-thread-vcazvq`. Rien n'est fusionné par la boucle.

**But du projet** : remplacer l'appli officielle de la trottinette iScooter iX4 par une appli web libre. Elle affiche la vitesse, la
batterie et l'autonomie en Bluetooth, enregistre les trajets, règle la trottinette (6 commandes connues, chacune relue) et marche sans réseau.

**Règle de la boucle** : aucune commande ni firmware envoyé à une vraie trottinette. Le Bluetooth est essayé avec une fausse trottinette
(`e2e/ble.spec.mjs`). Ce qui demande la vraie est noté **non testé**.

## État de départ (version 1.3.2, commit `f71b756`, 2026-12-21)

| Contrôle | Résultat |
|---|---|
| `npm run lint` | bon |
| `npm run coverage` | 119 tests bons sur 119, 99,4 % des lignes des modules testés |
| `npm run e2e` | 61 bons, 24 sautés (voulu), **1 raté** : « limitation 25 km/h » |

Le test raté était instable (1 échec sur 10 en le relançant) : il lisait l'écran avant le changement d'onglet. Un second, « hors ligne »,
ratait aussi par moments : il comptait comme erreur une demande de `version.json` faite juste quand le réseau tombe, ce que l'appli gère.
Les deux défauts sont dans les tests, pas dans l'appli. Corrigés dans le premier commit de la branche.

## À faire, par valeur pour l'utilisateur

Points 1 à 15 : première liste, finie. Points 16 et plus : trouvés en réexaminant tout le projet.

Plus rien à faire : les 28 points sont finis.

## Fait

| Date | Quoi | Comment l'essayer |
|---|---|---|
| 2026-12-22 | Trottinette muette : la vitesse figée est effacée (« -- », compteur grisé), puis la liaison est refaite. Vitesse inconnue : seuls les réglages qui ralentissent passent. Chrono annulé s'il y a un trou. | En roulant, éloigne le téléphone ou couvre-le : après 2,5 s sans données, le compteur doit afficher « -- » et « Pas de données… », puis revenir seul. |
| 2026-12-22 | Distance, temps et énergie comptés à chaque trame, écran allumé ou éteint. Après une coupure, les kilomètres manqués sont repris sur le compteur de la trottinette (à 50 m près). Le détail du trajet dit combien. | Roule en gardant l'appli ouverte, coupe le Bluetooth du téléphone 2 min, rallume-le. Le message « Coupure rattrapée : +… km » doit apparaître. |
| 2026-12-22 | Trajets protégés : demande au navigateur de ne pas les effacer, rappel dans Trajets quand 10 trajets ne sont dans aucune sauvegarde. | Plus → Sauvegarde : la date de la dernière sauvegarde et le nombre de trajets qui ne sont dans aucun fichier. |
| 2026-12-22 | Où est ma trottinette : dernière position connue gardée sur le téléphone, itinéraire en un appui, bouton Oublier. | se connecter dehors, se déconnecter, attendre une minute : la carte apparaît en haut du compteur. |
| 2026-12-22 | Vais-je pouvoir rentrer ? Distance de retour dans la tuile Autonomie, alerte à l'écran et à la voix quand la batterie devient juste. | rouler à plus de 1 km : la tuile Autonomie affiche « Retour ≈ … km ». Le « ? » de la tuile permet de choisir le point de départ. |
| 2026-12-22 | Autonomie apprise : capacité réelle de la batterie et consommation par mode, mesurées en roulant. Fourchette pour chaque mode. | « ? » de la tuile Autonomie : les 4 modes. Plus → Batterie : la capacité mesurée, après 20 % de batterie utilisée. |
| 2026-12-22 | Carnet d'entretien : visserie, freins, usure des pneus, au kilomètre. Vérifier la pression ne remet plus l'usure à zéro. | Plus → Entretien : les kilomètres restants, et « C'est fait » après chaque contrôle. |
| 2026-12-22 | Force G sans calibrage : zéro refait à chaque arrêt, et provisoire juste après avoir tourné le téléphone. | s'arrêter 2 secondes, téléphone sur son support : le point revient au centre. |
| 2026-12-22 | Point de route à voix haute : distance, batterie et autonomie tous les 1, 2, 5 ou 10 km. | Plus → Alertes → « Point de route à voix haute » : un exemple est lu tout de suite. |
| 2026-12-22 | Kilomètres par semaine en barres, total depuis le début, coût de l'électricité. | onglet Trajets : toucher une barre. Plus → Affichage : le prix du kWh. |
| 2026-12-22 | Compteur contre GPS : écart moyen en %, mesuré à vitesse stable. | rouler une minute à vitesse stable, dehors, écran allumé, puis Plus → Records. |
| 2026-12-22 | Courbes d'un trajet à toucher, et tracé GPS coloré par la vitesse. | Trajets → un trajet : glisser le curseur, ou le doigt sur une courbe. |
| 2026-12-22 | Trames coupées recollées : l'affichage marche aussi si la trottinette envoie une trame en deux paquets Bluetooth. | rien à faire. |
| 2026-12-22 | Couleurs de nuit au coucher du soleil, sur l'écran déjà choisi. La barre du haut du téléphone prend aussi la couleur du fond. | Plus → Style → « Couleurs de nuit au coucher du soleil » (coupé au départ), puis ouvrir l'appli le soir. |
| 2026-12-22 | Alerte « Vitesse illisible » : seulement si ça se répète (3 fois en 10 s), et elle part toute seule. Boutons à bascule moins blancs avec les couleurs de nuit. | rien à faire. |
| 2026-12-22 | Dernière batterie connue sur l'accueil, trottinette déconnectée : %, autonomie, et temps pour une charge complète. | se connecter, se déconnecter : la batterie reste affichée sous « Aucune trottinette connectée ». |
| 2026-12-22 | Vitesse max en Sport : le curseur part de la vraie valeur de la trottinette et montre le changement (« 45 → 30 »). | Trottinette → Vitesse max en Sport : bouger le curseur sans appuyer sur Appliquer. |
| 2026-12-22 | Exports CSV qui s'ouvrent dans Excel ou LibreOffice : colonnes nommées, virgule dans les nombres en français, heure du téléphone, consommation et coût ajoutés. | Trajets → Exporter CSV, puis ouvrir le fichier dans un tableur. |
| 2026-12-22 | Liste des trajets rangée par mois, avec le total du mois, 30 trajets à la fois. | onglet Trajets, avec plus de 30 trajets : bouton « Afficher … de plus ». |
| 2026-12-22 | Boost : l'arrêter juste après l'avoir lancé marche. Avant, l'appui était refusé et le Boost continuait. | en démo : deux appuis rapides sur BOOST. |
| 2026-12-22 | Démo : l'onglet Trajets montre 8 trajets d'exemple avec courbes et tracé. Rien n'est enregistré. | Essayer la démo → Trajets (sur un téléphone sans trajet enregistré). |
| 2026-12-22 | Pression des pneus : une valeur impossible est refusée, une valeur trop basse ou trop haute est notée avec un conseil. | Plus → Pneus : taper 25, puis 2,1. |
| 2026-12-22 | Images du README, du manifeste et de partage refaites avec les nouveaux écrans, plus une image de l'onglet Trajets. | ouvrir le README de la branche. |
| 2026-12-22 | Au réveil du téléphone, les trames retenues ne peuvent plus lancer un Boost ni créer un faux record de chrono. | rien à faire. |
| 2026-12-22 | Le préchauffage et la coupure d'Extrême ne font plus jamais monter la vitesse si tu as choisi plus lent entre-temps (profil Pluie, bouton Marche, vitesse max baissée). Une petite coupure Bluetooth ne relance plus le préchauffage. | Plus → Préchauffage activé, moteur froid : choisir Pluie. Une fois à 30 °C, la trottinette doit rester en Marche. |
| 2026-12-22 | La vraie trottinette revient pendant la démo ou la saisie manuelle : la démo s'arrête d'elle-même, et le trajet en cours reprend avec toutes ses mesures. | Connecté, éloigne le téléphone, lance la démo, puis reviens : « Connectée » s'affiche et ton trajet est toujours là. |
| 2026-12-22 | Deux alertes en même temps : lues l'une après l'autre, la plus grave d'abord, au lieu de se couper. | Plus → Alertes → voix. Difficile à provoquer exprès : il faut deux alertes à la fois, par exemple batterie faible et survitesse. |
| 2026-12-22 | Écrans et textes : plus de défilement de côté sur petit écran, vitesses en mph partout si tu l'as choisi, aide Autonomie ouverte au début, un seul rappel à la fois, rappels réécrits quand la langue change. README corrigé là où il promettait trop. | Plus → Affichage : passer en miles, puis regarder l'onglet Trottinette. |
| 2026-12-10 | Historique : un ancien fichier abîmé ne bloque plus le stockage des trajets | rien à faire |

## Vérifications de l'ensemble (2026-12-22)

- **Passage de la 1.3.2 à la 1.4.0** répété sur une copie du site : bannière, mise à jour, puis réglages, records, profils et trajets retrouvés, et marche hors ligne. Aucune erreur.
- **Version publiée** (fichiers réduits comme dans `pages.yml`) : 119 essais dans le navigateur bons, 29 sautés (voulu).
- **Lighthouse** : le contrôle GitHub a d'abord refusé la 1.4.0 (vitesse 0,87, minimum 0,90). Fichiers non réduits, en local : 0,88 avant correction, 0,93 après (la 1.3.2 donne 0,95). L'appli reste plus grosse : la première ouverture est un peu plus lente en 4G lente. Ensuite tout vient du téléphone.

## Bloqué

Rien.

## Non testé (demande la vraie trottinette ou un vrai téléphone)

- Trottinette muette : le comportement est vérifié avec une fausse trottinette, pas avec la vraie.
- Kilomètres rattrapés et écran éteint : vérifiés avec une fausse trottinette. À essayer en vrai : est-ce que Chrome garde la liaison, téléphone en poche ?
- Précision de la dernière position avec le téléphone en poche.
- Retour estimé à 1,3 fois la ligne droite : une moyenne de ville, à comparer à tes vraies routes.
- Capacité mesurée : dépend de la justesse de la tension, du courant et du % envoyés par la trottinette.
- Zéro automatique : essayé avec des mesures calculées, pas avec un vrai capteur sur la route.
- Voix écran éteint : à essayer sur ton téléphone.
- Écart avec le GPS : calcul essayé avec des vitesses inventées, pas avec un vrai GPS.
- Trames en deux paquets : essayé avec des trames découpées au hasard. Je ne sais pas si l'iX4 le fait vraiment. Si elle tronque la trame au lieu d'envoyer la suite, rien ne change.
- Temps de charge : calculé avec la fiche iScooter (6 à 8 h pour tout le pack), pas chronométré.
- Fichiers CSV : ouverts avec LibreOffice en français et en anglais (nombres et dates reconnus), pas avec un vrai Excel.
- Réveil du téléphone : essayé avec des trames envoyées d'un coup, pas avec un vrai téléphone endormi.
- Préchauffage : essayé avec une fausse trottinette, jamais avec un vrai moteur froid.
- iPhone et Safari : aucun essai, tout a été vérifié dans Chrome.
