# Diffusion — à valider et poster soi-même / Promotion kit — post it yourself

> Rien n'a été posté. Ce fichier contient les textes prêts à copier, les endroits où poster, les liens à viser
> et la procédure Search Console / Bing. **Nothing has been posted.**

Liens à mettre partout / links:
- Appli / app : https://niz0m.github.io/iscooter-ix4-custom/ (démo directe : `?demo=1`, anglais : `?lang=en`)
- Code : https://github.com/Niz0m/iscooter-ix4-custom
- FAQ : https://niz0m.github.io/iscooter-ix4-custom/a-propos.html · https://niz0m.github.io/iscooter-ix4-custom/about.html

## 1. Où poster (par ordre d'impact probable)

| Endroit | Langue | Pourquoi | Règle à respecter |
|---|---|---|---|
| r/ElectricScooters | EN | grosse communauté, aime les projets DIY | flair « DIY/Mod », pas de spam, répondre aux commentaires |
| r/iScooter (s'il existe / actif) | EN | public exact | vérifier les règles du sub |
| Groupes Facebook « iScooter iX4 owners » / « iScooter France » | FR/EN | propriétaires réels | demander aux admins si les liens sont permis |
| Forum trottinette FR (trottinette-electrique.fr, forum-trottinette.com…) | FR | trafic FR + backlinks durables | section « Applis / modifications » |
| Hacker News — « Show HN » | EN | angle technique (protocole BLE décodé, PWA hors ligne) | titre sobre, poster un mardi-jeudi 14-16 h UTC |
| Product Hunt | EN | backlink + visibilité | captures + GIF, poster à 00:01 PST |
| Discords trottinette / e-mobility, r/webdev « Showoff Saturday » | EN | angle Web Bluetooth | le samedi uniquement pour r/webdev |
| dev.to / Medium (republier `docs/blog/`) | FR/EN | article indexé, lien canonique vers GitHub | mettre `canonical_url` vers le dépôt |

## 2. Modèles de posts

### Reddit / forum — EN
**Title:** I reverse-engineered the iScooter iX4 Bluetooth protocol and built a free open-source dashboard app (works offline)

> My iScooter iX4 only had the official app, so I decoded its BLE protocol and built **iX4 Custom**, a free PWA:
> - live speed, battery %, real voltage, current, power, motor temp
> - range estimate that accounts for **cold weather**, your riding style and tyre pressure
> - automatic **0–45 km/h timer** + top-speed records, G-meter that works on a tilted handlebar mount
> - tyre pressure reminders, low-battery / overspeed alerts, trip history (CSV/JSON)
> - works **offline**, FR/EN, km/h or mph. Android (Chrome) connects over Bluetooth; iPhone via the Bluefy browser.
>
> Try the demo without a scooter: https://niz0m.github.io/iscooter-ix4-custom/?demo=1
> Code + protocol docs (MIT): https://github.com/Niz0m/iscooter-ix4-custom
>
> Not affiliated with iScooter. Feedback and frame captures from other models welcome!

### Reddit / forum / Facebook — FR
**Titre :** J'ai décodé le Bluetooth de la iScooter iX4 et fait une appli gratuite et open source (marche hors ligne)

> La seule appli pour la iX4 était l'officielle, alors j'ai décodé son protocole Bluetooth et créé **iX4 Custom**, gratuite :
> - vitesse, batterie, vraie tension, courant, puissance, température moteur en direct
> - autonomie estimée **selon la météo** (le froid fait perdre ~30 % à -10 °C), ta conduite et la pression des pneus
> - **chrono 0–45 km/h** automatique, records de vitesse, G-mètre qui marche sur un support incliné
> - rappels de pression des pneus, alertes batterie faible / survitesse, historique des trajets
> - marche **sans réseau**, FR/EN. Android (Chrome) en Bluetooth ; iPhone avec le navigateur Bluefy.
>
> Démo sans trottinette : https://niz0m.github.io/iscooter-ix4-custom/?demo=1
> Code et protocole (licence MIT) : https://github.com/Niz0m/iscooter-ix4-custom
>
> Non affilié à iScooter. Retours bienvenus !

### Hacker News — EN
**Title:** Show HN: Open-source dashboard for the iScooter iX4, from a reverse-engineered BLE protocol

> The iScooter iX4 (a cheap 48 V off-road e-scooter) speaks a custom BLE protocol (service ff60, `1A A1 … 1F F1` frames,
> CRC-16/Modbus with a firmware quirk). I decoded it from HCI logs and built a no-build vanilla-JS PWA on Web Bluetooth:
> whitelisted writes with read-back verification, offline-first service worker with SemVer-driven updates,
> a G-meter that removes gravity for any phone tilt, and a range model with Li-ion temperature derating.
> Demo (no scooter needed): https://niz0m.github.io/iscooter-ix4-custom/?demo=1 — protocol write-up in PROTOCOL.md.

### Product Hunt — EN
**Tagline:** The free, offline dashboard app for the iScooter iX4 electric scooter
**Description:** Live Bluetooth telemetry, weather-aware range, 0–45 km/h timer, G-meter and tyre reminders. Open source, no account, works offline on Android and iPhone (Bluefy).
**First comment:** why it exists (no third-party app for the iX4), what's decoded, what's impossible over BLE, link to the demo.

## 3. Backlinks à viser
- Fil « iX4 » ou « iScooter » sur les forums trottinette FR (signature / premier post).
- Listes « awesome » : `awesome-web-bluetooth`, `awesome-pwa`, `awesome-electric-scooters` (pull request avec une ligne).
- Projets voisins : ouvrir une issue/discussion amicale sur `vindeckyy/kcq-scooter-ble`, `Wadjinny/iscooter-i10max-ble`
  (« protocole iX4 décodé ici, différent du vôtre ») — échange de liens naturel.
- Wiki / FAQ des groupes Facebook iX4 (épinglé par un admin).
- Article dev.to / Medium (republier `docs/blog/`), avec lien vers le dépôt.
- Fiches « alternatives » : AlternativeTo (alternative à « iScooter Club »).

## 4. Google Search Console (10 min)
1. https://search.google.com/search-console → **Ajouter une propriété** → type **Préfixe d'URL** :
   `https://niz0m.github.io/iscooter-ix4-custom/` (le type « Domaine » est impossible : `github.io` n'est pas à vous).
2. Vérification **balise HTML** : copier la balise `<meta name="google-site-verification" content="…">`,
   la coller dans `<head>` de `app/index.html`, commit + push, attendre le déploiement Pages, cliquer **Valider**.
   (Me donner la balise et je l'ajoute.)
3. **Sitemaps** → soumettre `sitemap.xml` (URL complète : `https://niz0m.github.io/iscooter-ix4-custom/sitemap.xml`).
   Note : `robots.txt` d'un site de projet GitHub Pages n'est pas à la racine du domaine, Google ne le lit pas ; le sitemap soumis à la main suffit.
4. **Inspection d'URL** → coller l'URL de l'appli puis `a-propos.html` et `about.html` → **Demander l'indexation**.
5. Suivre **Performances** (requêtes « iscooter ix4 app », « ix4 dashboard ») au bout de 1-3 semaines.

## 5. Bing Webmaster Tools (5 min, couvre aussi DuckDuckGo / Yahoo / Ecosia)
1. https://www.bing.com/webmasters → **Importer depuis Google Search Console** (le plus simple une fois l'étape 4 faite),
   sinon ajouter l'URL et vérifier par balise `<meta name="msvalidate.01" …>`.
2. **Sitemaps** → soumettre la même URL. 3. **IndexNow** facultatif.

## 6. Mesure d'audience (en attente de ton accord)
Aucune statistique n'est installée. Options sans cookie, sans bandeau RGPD : **GoatCounter** (gratuit pour usage non commercial, 1 ligne de script),
**Plausible** (payant, hébergé UE), **Umami** (à héberger soi-même). Recommandation : GoatCounter. À ajouter seulement si tu dis oui.
