# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.4.0] — 2026-12-22

### Added
- Démo : des trajets d'exemple dans l'onglet Trajets, pour voir les semaines, les courbes et le tracé. Rien n'est enregistré.
- Liste des trajets par mois avec le total, 30 à la fois : l'onglet s'ouvre vite même après des centaines de trajets.
- Dernière batterie connue sur l'accueil quand la trottinette est déconnectée, avec l'autonomie et le temps de charge (chargeur 54,6 V 2 A, 6 à 8 h).
- Couleurs de nuit au coucher du soleil (Plus → Style), calculées sur le téléphone avec la dernière position. Coupé au départ.
- Détail d'un trajet : toucher une courbe, ou glisser le curseur, donne l'heure, la vitesse, la puissance et la batterie à cet instant.
  Le point se déplace sur le tracé GPS, dont le ton est plus fort quand ça roule plus vite.
- Compteur contre GPS : l'écart moyen entre la vitesse de la trottinette et celle du GPS, en %, dans Plus → Records.
- Kilomètres par semaine : 12 barres, une par semaine. Toucher une barre montre ses trajets, sa durée et son coût.
- Coût de l'électricité de chaque trajet, du mois et depuis le début. Prix réglable, 0,20 € le kWh au départ (Tarif Bleu, août 2026).
- Point de route à voix haute, tous les 1, 2, 5 ou 10 km : distance, batterie, autonomie. Une alerte passe toujours avant.
- Force G : le zéro se refait tout seul à chaque arrêt, téléphone immobile. Plus besoin de recalibrer après avoir bougé le support.
- Entretien : visserie tous les 300 km, freins et usure des pneus tous les 500 km, avec la date du dernier contrôle.
- Autonomie apprise : l'appli mesure la capacité réelle de la batterie (énergie sortie par %) et la consommation dans chaque mode.
  L'aide de la tuile Autonomie donne la fourchette pour les 4 modes, et Plus → Batterie affiche la capacité mesurée.
- Vais-je pouvoir rentrer ? La tuile Autonomie montre la distance de retour (1,3 fois la ligne droite) et l'appli prévient,
  à l'écran et à la voix, quand l'autonomie devient juste. Point de départ : là où la dernière charge a été faite, ou un endroit choisi.
- Où est ma trottinette : la dernière position reste sur le téléphone. Une minute après la coupure, le compteur propose l'itinéraire.
  Rien n'est gardé si le tracé GPS est désactivé.
- Données protégées : l'appli demande au navigateur de ne jamais les effacer, et propose une sauvegarde dans l'onglet Trajets
  dès que 10 trajets ne sont dans aucun fichier. La carte « Sauvegarde » dit où on en est.

### Fixed
- Première ouverture sur un réseau lent : la page, le style et l'icône passent avant le code.
- Tuiles et boutons : les valeurs restent dans leur case, même avec une police plus large.
- Réglage ou Boost lancé en démo : abandonné si la vraie trottinette revient au même moment, il ne part jamais vers elle.
- Boost interrompu par la fermeture de l'appli, puis mode plus lent choisi au bouton : la vitesse max d'avant revient quand même, au lieu de rester à 45.
- Vitesses en mph dans l'onglet Trottinette et la consommation de l'aide Autonomie, quand l'appli est en miles.
- Petit écran ou grand texte : les pages ne débordent plus de côté. Un seul rappel (pneus ou entretien) à la fois.
- Limitation 25 km/h : les profils affichent le plafond vraiment appliqué, 25 et plus 40.
- Alertes vocales : deux alertes en même temps sont lues toutes les deux, la plus grave d'abord.
- Démo ou saisie manuelle pendant une reconnexion : la vraie trottinette reprend la main, rien d'inventé n'entre dans le trajet ni les records.
- Chrono : un gel de la liaison de plus de 0,8 s annule l'essai, au lieu de donner un temps trop beau.
- Préchauffage et coupure d'Extrême : la vitesse ne remonte plus si un mode plus lent a été choisi entre-temps.
  Une petite coupure Bluetooth ne relance plus le préchauffage en roulant.
- Téléphone qui se réveille en roulant : les trames arrivées d'un coup pouvaient ressembler à un double appui et lancer un Boost, ou créer un record de chrono à 0,0 s.
- Pression des pneus : 25 tapé au lieu de 2,5 était accepté et faussait l'autonomie. Trop bas ou trop haut : l'appli le dit.
- Boost : un appui sur « Arrêter » pendant l'envoi des réglages du départ était refusé, et le Boost continuait.
- Exports CSV : dans Excel en français, « 7.6 » était lu comme du texte ou une date. Colonnes nommées, virgule décimale, heure locale, consommation et coût ajoutés.
- Vitesse max en Sport : le curseur affichait toujours 25, quelle que soit la vraie valeur de la trottinette.
- « Vitesse illisible » restait affichée jusqu'au rechargement après une seule trame abîmée. L'alerte part maintenant toute seule.
- Trames reçues en deux paquets Bluetooth : elles sont recollées. Avant, elles étaient ignorées.
- Force G : tourner le téléphone en roulant affichait plus de 1 G et faussait le G max du trajet.
- G max : bouger le téléphone à la main, à l'arrêt, ne compte plus.
- Contrôle d'usure des pneus : chaque vérification de pression le remettait à zéro, il ne venait presque jamais.
- Rappels : jamais en roulant, et « Plus tard » veut dire demain, pas dans 10 minutes. Sans valeur tapée, aucune pression n'est inventée.
- Détail d'un trajet : la batterie utilisée ne compte plus le creux passager d'une grosse accélération.
- Trottinette muette alors que le Bluetooth reste ouvert : la dernière vitesse ne reste plus à l'écran. Après 2,5 s le compteur affiche
  « -- » et se grise ; après 8 s la liaison est refaite (3 essais au plus).
- Vitesse inconnue : « -- » au lieu d'un faux « 0 », et seuls les réglages qui ralentissent sont acceptés (on roule peut-être).
- Distance, temps et énergie comptés à chaque trame reçue, plus par un minuteur que le téléphone ralentit écran éteint.
- Coupure Bluetooth ou appli fermée en route : la distance manquée est reprise sur le compteur de la trottinette (à 50 m près).
- Boost, limitation et battement de cœur : gardés à l'heure par les trames quand le téléphone ralentit les minuteurs.
- Chrono : un trou dans les données annule l'essai au lieu de donner un faux temps.

## [1.3.2] — 2026-12-22

### Fixed
- Boost : appli fermée, rechargée ou déconnectée en plein Boost, la trottinette restait en Sport 45 km/h. Les réglages d'avant
  sont gardés sur le téléphone et remis à la connexion suivante, jamais s'ils font monter la vitesse. « Déconnecter » les remet avant de couper.
- Boost : un mode, une vitesse max ou un profil choisi pendant le Boost n'est plus écrasé à la fin (la vitesse pouvait remonter en roulant).
- Boost refusé tant que la trottinette n'a pas envoyé ses réglages (ils ne pouvaient pas être remis ensuite).
- Démo : ses réglages pouvaient être enregistrés comme « réglages d'origine », et un Boost lancé en démo pouvait envoyer Sport 45 à la
  vraie trottinette. La démo ne fausse plus non plus la consommation (autonomie) ni le dernier chrono.
- Verrou refusé au-dessus de 3 km/h (il était permis jusqu'à 20 km/h).
- Après une coupure, les réglages sont relus avant toute décision ; les bornes de vitesse restent connues pendant leur relecture.
- « Déconnecter » pendant une connexion : l'appli ne passe plus « connectée » ensuite.
- GPS arrêté à la déconnexion (batterie du téléphone, vie privée).
- Autonomie sans météo : en outre-mer tropical, 26 °C au lieu de la température de saison en métropole (5 °C en décembre).
- Dates des fichiers et de la santé de la batterie à l'heure du téléphone (le soir en Guadeloupe, c'était déjà demain).
- Santé de la batterie : relancer l'appli le même jour ne remplace plus une bonne mesure par une moins bonne.
- Mise à jour : page et scripts viennent toujours de la même version (une page neuve pouvait tourner avec les anciens scripts).

### Tests and tooling
- Tests de bout en bout avec une fausse trottinette Bluetooth ; tests du Service Worker.
- CI : échec si `app/` change sans nouveau numéro de version (sinon les téléphones ne reçoivent pas la mise à jour).

## [1.3.1] — 2026-12-21

### Changed
- Design affiné (style iOS conservé) : jauge à anneau plus épais avec pastille au bout (façon anneaux Activité), halo doux,
  graduations plus lisibles, chiffre de vitesse plus grand ; « Max trajet » rangé dans l'ouverture basse de la jauge ;
  textes de la jauge à l'échelle de l'anneau (plus de chevauchement en profil Sport ni en taille S).
- Tuiles : valeurs plus grandes, autonomie en vedette, barre de batterie en cellules, matière (liseré clair en sombre, ombre douce en clair).
- BOOST du profil Sport en dégradé rose → rouge (halo qui respire quand il tourne ; reste ambre en Nuit).
- Profils de conduite, trajets, menu Plus, barre d'onglets et feuille de détail retouchés ; paysage : jauge nettement plus grande.
- Images du README, du manifeste et de partage (`og.png`) refaites avec le nouveau design, plus une animation `docs/demo.gif` ;
  script `outils/captures.mjs` pour les régénérer (démo figée à 38 km/h, horloge Playwright).
- Paysage : libellés des tuiles sur une ligne (« G-force », « 0 → 45 km/h » ne se coupent plus).

### Fixed
- Trottinette bridée sur elle-même (bornes 6-25 km/h, lecture `62` à la connexion, comme l'app officielle) :
  plafonds des modes affichés 6 / 10 / 15 / 25 km/h au lieu de 15 / 25 / 35, profils et Boost limités à 25,
  vitesse max au-dessus refusée avec un message clair (capture 2026-12-12, `docs/capture-bridage.md`).
- Compteur « MAX … BRIDÉE » quand la trottinette est bridée sur elle-même ; textes des profils sans vitesse fixe.
- Bridage 25 km/h de l'appli + trottinette déjà bridée : le mode n'est plus forcé en ÉCO (10 km/h), Race (15) reste permis.
- Lecture des bornes (`62`) répétée jusqu'à 3 fois : la 1re réponse se perdait parfois juste après la connexion
  (l'app officielle l'envoie aussi 3 fois).
- Bluetooth : une connexion à moitié faite (service ou caractéristique introuvable) n'est plus prise pour une vraie ; la boucle la refait.
- Boost : un retour aux réglages raté est réessayé (avant, la trottinette pouvait rester en Sport 45 km/h) ; un départ raté est défait.
- Passage en Sport : vitesse max envoyée avant le mode, jamais de plafond trop haut entre les deux écritures.
- Sans liaison, plus de message d'erreur chaque seconde (fin du Boost, bridage) : repris à la reconnexion.
- Début de session (`41 00`, `30 01`) réessayé s'il échoue ; vitesse effacée à la déconnexion voulue.
- Limitation 25 km/h : un appui à deux doigts sur la jauge ne l'active plus sans appui long.
- Météo : réseau mort → un essai toutes les 10 min au lieu d'un par position GPS.
- GPS refusé puis autorisé : relancé à la connexion suivante sans recharger. Écran toujours allumé : jamais deux verrous.
- iPhone : permission du G-mètre redemandée au toucher tant qu'elle n'est pas accordée ; sens avant moins sensible aux vibrations.
- Historique : un trajet rangé en repli (IndexedDB en échec) reste visible ; « Stockage plein » affiché au lieu d'une perte silencieuse.
- Restauration d'une sauvegarde : plus écrasée par la mémoire juste avant le rechargement.
- Fichier de langue introuvable (réseau instable) : l'appli démarre quand même.
- Curseur « Vitesse max en Sport » sur toute la largeur (il était réduit à ~130 px).
- Boutons de mode : plus de case vide quand Race / Sport sont cachés ; plafonds du texte d'aide justes (bridée ou non).

## [1.3.0] — 2026-12-12

### Added
- Détail d'un trajet : courbes vitesse, puissance et batterie, tracé GPS (sans fond de carte, hors ligne), énergie (Wh), conso (Wh/km), batterie utilisée.
- Exports GPX et CSV détaillé d'un trajet ; image à partager (stats seulement, jamais le tracé) ; suppression d'un trajet.
- Bilan de la semaine et du mois dans l'onglet Trajets.
- Alertes au franchissement : batterie faible, survitesse, moteur chaud, liaison perdue. Son au choix : aucun, bip ou voix (FR/EN).
- Paysage : la barre d'onglets s'efface en roulant.
- Sauvegarde et restauration de toutes les données dans un fichier JSON (validé champ par champ).
- Santé de la batterie (estimation) : résistance interne mesurée pendant les accélérations, suivi dans le temps.
- PWA : captures pour la fiche d'installation, raccourcis Démo et Trajets, une seule fenêtre ouverte.
- Réglage : garder ou non le tracé GPS des trajets.

### Changed
- Bluetooth : reconnexion automatique avec attente croissante (1 → 10 s), message clair pour chaque erreur, compteur grisé pendant la reconnexion, alerte si la liaison tombe en roulant.
- Un trajet oublié (appli fermée, autre jour) est rangé tout seul.
- Code découpé en modules (app.js : 930 → 40 lignes), sans étape de build.
- Contrastes WCAG AA en thème clair et sombre.

### Security
- Politique de sécurité (CSP) stricte sur toutes les pages ; referrer coupé.
- Nom d'un profil perso échappé (il pouvait injecter du HTML).

### Tests and tooling
- 46 → 93 tests unitaires, 32 tests de bout en bout (Playwright, accessibilité axe-core).
- CI : lint, couverture, e2e, Lighthouse, liens, recherche de secrets.

### In English
- **Added**: trip details (speed, power and battery curves, offline GPS track, Wh and Wh/km, battery used), GPX and detailed CSV export, shareable image (stats only, never the track), trip deletion, weekly and monthly summary.
- **Added**: alerts when a threshold is crossed (low battery, overspeed, hot motor, lost link) as a beep or spoken aloud (FR/EN); in landscape the tab bar hides while riding.
- **Added**: backup and restore of all data in one JSON file, validated field by field; battery health estimate (internal resistance over time, read-only); PWA screenshots, Demo and Trips shortcuts, single window; option to keep or drop GPS tracks.
- **Changed**: automatic Bluetooth reconnection with growing delay (1 → 10 s), a clear message for each error, greyed-out dashboard while reconnecting, alert if the link drops while riding; a forgotten trip is saved automatically; code split into modules (app.js 930 → 40 lines), still no build step; WCAG AA contrast in light and dark themes.
- **Security**: strict Content Security Policy on every page, no referrer; custom profile names are escaped (they could inject HTML).
- **Tests and tooling**: 46 → 93 unit tests, 32 end-to-end tests (Playwright, axe-core accessibility); CI with lint, coverage, e2e, Lighthouse, links and secret scanning.

## [1.2.2] — 2026-12-03

### Changed
- Nouvelle icône d'app assortie au design : anneau vert → jaune → rouge façon Apple Watch, aiguille blanche, fond graphite (SVG, PNG 192/512, maskable Android, Apple touch icon).
- Image de partage (og.png) et captures du README refaites avec la nouvelle interface.
- Paysage : barre d'onglets compacte (icônes seules) pour laisser la place aux mesures.

## [1.2.1] — 2026-12-03

### Changed
- Interface entièrement redessinée dans le langage visuel d'Apple (iOS) : couleurs système, chiffres arrondis, tuiles façon app Santé, réglages en liste groupée façon Réglages, grands titres, barre d'onglets flottante en verre, interrupteurs et contrôles segmentés iOS. Plus de halos néon.
- Tuiles du compteur : libellé, valeur, détail ; plus aucun texte coupé. La grille ne laisse plus de trou.
- Compteur en paysage : jauge fixe à gauche, toutes les mesures à droite.
- Barre du haut épurée (logo sur le compteur, retour + titre ailleurs), onglets du bas avec repère actif, vrais interrupteurs, sélecteurs, profils avec coche.
- Thème clair plus contrasté ; palettes Nuit et Plein soleil adaptées.
- Records en liste façon Réglages, écran de démarrage avec l'icône, état vide des trajets illustré, réglages lisibles même sans trottinette connectée.

## [1.2.0] — 2026-12-03

### Added
- Motor warm-up mode: gentle ECO (25 km/h) on each connection until the motor reaches 30 °C (or 10 min), then the chosen profile is applied; Boost blocked meanwhile.
- Quick double full-throttle press (detected from motor current) starts a 30 s Boost; can be turned off in settings.
- Records for 0 → 25, 0 → 35 and 0 → 45 km/h (split times from the same run) and a GPS top-speed record.

### Fixed
- The 0 → 45 timer no longer keeps counting when the target is not reached: after 30 s, a 3 km/h drop or 3 s without gaining speed, the run is cancelled and the timer shows 0.
- Power reading cross-checked with voltage × current (values over 1,000 W at full acceleration are real peaks).

## [1.1.0] — 2026-11-30

### Added
- G-meter calibration for a tilted handlebar mount (gravity removed in any orientation, saved), 2-D dot with green/orange/red glow.
- Automatic 0 → 45 km/h timer (interpolated, ±0.2 s) with last and best time; trip top speed and all-time record.
- Weather-aware range (Open-Meteo, cached, seasonal fallback) using a Li-ion temperature curve, rolling Wh/km and tyre pressure.
- Tyre pressure reminders (7/14/21/30 days, halved in winter), 500 km tread check, target by use (standard / heavy / off-road).
- Full FR/EN translation, km/h ↔ mph, km ↔ miles, bar ↔ psi.
- Startup gauge sweep, keep-screen-on toggle (Wake Lock with fallback), big LOW BATTERY banner, overspeed screen edges.
- Onboarding tour, empty state, iPhone/no-Bluetooth guidance (Bluefy), demo link `?demo=1`, manual dashboard mode.
- `version.json` + SemVer update flow (silent patches, notified minors, forced minimum), 5-tap logo hard refresh.
- SEO: FR/EN meta, hreflang, Open Graph/Twitter image, JSON-LD, sitemap, robots, About/FAQ pages; promotion kit and blog post.
- PNG and maskable icons, IndexedDB trip history, unit tests for every new calculation.
- Onboard-screen dashboard: central dial with a thick gradient ring, speed number colored by speed, neon-outlined tiles around it, short splash, “More” tab opening on a grid of large tiles.
- **7 rider profiles** (More → Style), each built for one kind of rider: Dashboard, Daily commute, Touring & range, Sport riding, Technical, Night (dim amber), Bright sun (black on white). Colour, glow, gauge size and visible tiles adjustable.
- Sport riding profile: one screen with battery, motor temperature, voltage, power, G-force, 0-45 timer, mode buttons and a big one-tap BOOST button in the thumb zone (≥ 84 px ≈ 22 mm, left by default, switchable).
- Discreet 25 km/h limiter: long-press the gauge 1 s (instant on screen, ECO + 25 km/h on the scooter, applied on connection if offline, kept after restart), 3 s to remove.
- Consumption (Wh/km or Wh/mi), headlight, power, current and GPS tiles.
- Automated UI checks: limiter flow, Boost, button sizes, English labels, every profile in portrait and landscape.

### Changed
- New interface: bottom navigation, labelled buttons, help “?” on every complex reading, two-tap destructive actions, light theme, 48 px+ targets.
- Service worker: versioned precache, cache-first assets, stale-while-revalidate HTML, update only at a safe moment.
- Tyre target raised from 2.5 bar / 36 psi to 2.8–3.1 bar / 40–45 psi (standard); low-battery alert default 15 % → 20 %.
- Demo values made realistic (odometer 842 km instead of 666 km, 13S voltage curve, 0–45 km/h in 11 s).
- Pages build minifies JS/CSS with esbuild.
- Update check follows the published version both ways (a phone on a newer test build goes back to the published one, silently, at a safe moment).

### Novice test
Walk-through as a first-time user on a 375×812 phone view, French, no scooter:
1. Tour: 4 screens, “Skip” always visible; ~20 s to read. *Friction found*: progress dots barely visible → fixed.
2. Dashboard: empty state says “No scooter connected” with **Connect** and **Try the demo** side by side — the main action is obvious.
   *Friction found*: the tyre banner appeared on the very first launch and pushed the dashboard down → first reminder now comes the next day.
   *Friction found*: hidden elements (Back button, Offline pill, LOW BATTERY banner) were visible because of CSS `display` rules → fixed with a global `[hidden]` rule.
3. Demo: speed, battery, range, timer and G-force fill in; “Not calibrated” now says which button to tap.
4. Settings found in < 10 s via the labelled bottom tabs (“Scooter”, “More”). Locked scooter settings explain why (“Connect the scooter…”).
Result: connect / read the dashboard / find settings well under 2 minutes; no unlabeled icon left. Not tested with a real novice or on a real iPhone.

## [1.0.0] — 2026-11-30

First public release, tested on a real iScooter iX4.

### Added
- Reverse-engineered BLE protocol of the iX4 (`ff60` service, `1A A1 … 1F F1` frames, CRC-16/Modbus) — see [PROTOCOL.md](PROTOCOL.md).
- Live dashboard: speed, battery, real voltage, current, power, motor temperature, odometer, trip, brake / light / lock / cruise / mode.
- Phone sensors: GPS speed and G-force (acceleration, braking, lateral) with peaks.
- Settings with read-back verification: riding mode, Sport speed limit (1–45 km/h), cruise control, zero-start / kick-start, headlight, temporary lock.
- Profiles: Rain, Eco, Sport, Extreme, custom profiles; Boost with automatic revert.
- Hidden 25 km/h limiter (long-press on the gauge).
- Safety: command whitelist, original settings backup, temperature / battery / voltage alerts.
- Trip history with CSV / JSON export, frame recorder, simulation mode.
- Installable PWA, works offline, auto-update; GitHub Pages deployment gated by unit tests.

[1.1.0]: https://github.com/Niz0m/iscooter-ix4-custom/compare/v1.0.0...main
[1.0.0]: https://github.com/Niz0m/iscooter-ix4-custom/releases/tag/v1.0.0
