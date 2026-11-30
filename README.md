# iX4 Custom

Appli perso (tableau de bord + réglages Bluetooth) pour la trottinette iScooter iX4. En ligne : https://niz0m.github.io/iscooter-ix4-custom/

Appli web (PWA) pour la trottinette iScooter iX4 : tableau de bord + réglages.

## Réglages (onglet 🎛)
- Seules les 6 commandes vues dans l'app officielle peuvent partir (liste blanche dans `protocol.js`, vitesse 1-45).
- Chaque réglage est relu dans la télémétrie ; s'il n'est pas confirmé en 3 s → erreur, la séquence s'arrête.
- Réglages d'origine sauvegardés au premier envoi (bouton « Restaurer l'origine »).
- Modes : Pluie, Éco, Sport, Extrême + modes perso. Boost (15/30/60 s, retour auto).
- **Bridage 25 km/h** : appui long (1,5 s) sur la jauge. Un petit « 25 » jaune apparaît. Bloque Boost/Extrême
  et remet 25 km/h si quelqu'un remonte la vitesse. Re-appui long pour le lever.
- Testé sur l'iX4 : Pluie 15, police 25, bouton Race remis en Éco par l'appli en ~1 s.
  **Limite** : appli fermée, le bouton de mode de la trottinette donne encore Race (35) ; Sport reste bridé (vitesse max gardée après extinction).
  Aucune commande BLE ne désactive le mode Race. Mode police fiable = appli connectée.
- Alerte (moteur ≥ 80 °C, batterie ≤ 15 %, tension < 42 V) : Boost et Extrême coupés / interdits.
- En roulant : seulement baisser la vitesse, changer de mode vers moins vite, phare, Boost, bridage.

## Ce qu'il y a
- `app/` : l'appli (HTML/CSS/JS, sans build). `protocol.js` = décodage des trames.
- `tests/` : tests du décodage avec de vraies trames de l'iX4 → `npm test` (ou `node --test tests/protocol.test.mjs`).
- `outils/sonde.py` : lecture BLE depuis le PC (Python + bleak). `outils/hci.py` : lit un journal HCI Android.
- `PROTOCOL.md` : tout ce qu'on sait du protocole.
- `captures/` : captures brutes.

## Essayer sur le PC
1. `python -m http.server 8080 -d app`
2. Ouvrir http://localhost:8080 dans **Chrome**.
3. Infos → « Démarrer la simulation » (sans trottinette), ou Compteur → « Connecter » (trottinette allumée, app officielle fermée).

## Sur le téléphone
Le Bluetooth web exige **Chrome Android + HTTPS**. Il faut héberger `app/` (ex. GitHub Pages),
puis Chrome → ⋮ → « Ajouter à l'écran d'accueil ».

## Limites connues
- Trajet et durée calculés par l'appli (le compteur de trajet de la trottinette n'est pas encore trouvé).
- Codes d'erreur : aucun identifié pour l'instant.
- Force G : fixer le téléphone, appuyer sur « Calibrer » à l'arrêt. Le sens avant se corrige tout seul en roulant.
- Seuils d'alerte (80/100 °C, 15 %, 42 V) : provisoires.
