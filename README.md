<div align="center">

# iScooter iX4 — Open-source dashboard, BLE companion & offline PWA

**iX4 Custom** · free app for the **iScooter iX4** electric scooter: live Bluetooth dashboard, weather-aware range, 0–45 km/h timer, G-meter, tyre reminders. Works offline on Android and iPhone.
<br>Appli libre pour la trottinette électrique **iScooter iX4** : compteur Bluetooth, autonomie selon la météo, chrono 0–45 km/h, G-mètre, rappels pneus. Marche hors ligne.

### 👉 [**Open the app / Ouvrir l'appli**](https://niz0m.github.io/iscooter-ix4-custom/) · [**Demo without a scooter / Démo**](https://niz0m.github.io/iscooter-ix4-custom/?demo=1)

[![Tests](https://github.com/Niz0m/iscooter-ix4-custom/actions/workflows/ci.yml/badge.svg)](https://github.com/Niz0m/iscooter-ix4-custom/actions/workflows/ci.yml)
[![Pages](https://github.com/Niz0m/iscooter-ix4-custom/actions/workflows/pages.yml/badge.svg)](https://github.com/Niz0m/iscooter-ix4-custom/actions/workflows/pages.yml)
[![Release](https://img.shields.io/github/v/release/Niz0m/iscooter-ix4-custom?color=ff4fd8)](https://github.com/Niz0m/iscooter-ix4-custom/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-39ff88)](LICENSE)
![Lighthouse](https://img.shields.io/badge/Lighthouse-98%20%7C%20100%20%7C%20100%20%7C%20100-2de2ff)

[Français](#français) · [English](#english) · [Sources & calculs](#sources--calculs--sources--calculations) · [Protocol / Protocole](PROTOCOL.md) · [FAQ](https://niz0m.github.io/iscooter-ix4-custom/about.html)

<img src="docs/demo.gif" width="260" alt="iX4 Custom: the speed ring sweeping from 0 to 45 km/h in demo mode">
<img src="docs/settings-fr.jpg" width="260" alt="Réglages de la trottinette iScooter iX4 : profils Pluie, Éco, Sport, Extrême">
<img src="docs/trips-en.jpg" width="260" alt="iX4 Custom Trips tab: distance per week, cost, trips by month (example trips of the demo)">
<img src="docs/more-en.jpg" width="260" alt="iX4 Custom More tab: display, alerts, battery, tyres, maintenance, records, simulation, style, system">

<img src="docs/landscape-en.jpg" width="700" alt="iX4 Custom landscape dashboard on a handlebar mount">

<sub>⭐ If it helps you, a star helps other iX4 owners find it · Si l'appli te sert, une étoile aide les autres propriétaires d'iX4 à la trouver.</sub>

</div>

---

## Français

Une appli qui remplace **iScooter Club** pour la **iScooter iX4** (48 V 15 Ah, moteur 800 W, 45 km/h, pneus 10 pouces).
Elle s'ouvre dans le navigateur, se connecte en **Bluetooth** sans compte, s'installe sur l'écran d'accueil et **marche sans réseau**.

### Fonctions
- **Compteur** : vitesse en très grand, vitesse max du trajet (s'illumine quand tu la bats), badge **Record** si tu dépasses ton record de tous les temps.
- **Batterie et autonomie** : fourchette « ≈ 22–28 km » qui tient compte du **froid** (météo locale ou dernière mesure, sinon saison), de ta conduite récente (Wh/km) et de la **pression des pneus**. Un « ? » explique le calcul.
- **Chrono 0 → 45 km/h** automatique, au dixième (« 11,0 s »), dernier temps + record. Mesuré avec les données Bluetooth, précision ±0,2 s.
- **G-mètre** calibrable sur support incliné : point centré à l'arrêt, vert / orange / rouge avec halo, valeur « 0,3 G ».
- **Alertes** : BATTERIE FAIBLE (10/15/20 %), bords de l'écran rouges en survitesse, moteur chaud, tension basse.
- **Pneus** : valeur cible selon l'usage, rappel tous les 7/14/21/30 jours (plus souvent en hiver).
- **Entretien** : visserie (300 km), freins et usure des pneus (500 km), d'après le compteur de la trottinette.
- **7 profils de conducteur** (Plus → Style) : Écran de bord, Trajet quotidien, Balade & autonomie, Conduite sportive, Technique, Nuit, Plein soleil — chacun avec ses mesures, sa disposition et ses couleurs (voir « Profils de conducteur »). Option : couleurs de nuit au coucher du soleil, sur n'importe quel profil. Couleur, halo, taille de jauge et tuiles réglables.
- **Limitation 25 km/h discrète** : appui long 1 s sur le compteur = ÉCO + 25 km/h, compteur sans Boost, Race, Sport ni chrono ; 3 s pour la retirer.
- **Écran toujours allumé** (bouton sur le compteur), **FR / EN**, **km/h ↔ mph, km ↔ miles, bar ↔ psi**.
- **Réglages trottinette** : profils Pluie / Éco / Sport / Extrême / perso, Boost, bridage 25 km/h, chaque réglage relu sur la trottinette.
- **Historique** des trajets (IndexedDB) avec export CSV / JSON, **démo** et **saisie manuelle** sans trottinette.
- **Détail d'un trajet** : courbes vitesse, puissance et batterie à toucher pour lire chaque instant, tracé GPS coloré par la vitesse (sans carte, hors ligne), énergie (Wh) et conso (Wh/km), export **GPX** et CSV détaillé, image à partager (sans le tracé). Kilomètres par semaine en barres, bilan du mois et depuis le début, coût de l'électricité (prix du kWh réglable).
- **Vais-je pouvoir rentrer ?** Distance de retour affichée sous l'autonomie, et alerte quand la batterie devient juste.
- **Où est ma trottinette** : dernière position connue, gardée sur le téléphone, avec un bouton itinéraire.
- **Alertes sonores** au choix : bip ou **voix** (batterie faible, survitesse, moteur chaud, liaison perdue), une seule fois par franchissement.
- **Compteur contre GPS** : l'appli mesure de combien la trottinette se trompe, en %.
- **Point de route à voix haute** tous les 1, 2, 5 ou 10 km : distance, batterie, autonomie.
- **Reconnexion Bluetooth automatique**, compteur grisé tant que la liaison n'est pas revenue.
- **Sauvegarde / restauration** de toutes tes données dans un fichier (changement de téléphone).
- **Santé de la batterie** (estimation) : résistance interne suivie dans le temps, sans rien envoyer à la trottinette.
- **Mise à jour automatique** sans réinstaller.

### Confidentialité
Pas de compte, pas de publicité, pas de traceur. Tes trajets, réglages et tracés GPS restent dans le navigateur de ton téléphone. Le seul serveur contacté est la météo [Open-Meteo](https://open-meteo.com/), et seulement si tu l'actives (position arrondie à ~1 km, sans identifiant). Une politique de sécurité (CSP) empêche l'appli de joindre tout autre serveur. Le bouton « Itinéraire » ouvre Google Maps avec la position de la trottinette, seulement quand tu le touches.

### Installer
- **Android** : ouvre le lien dans Chrome → bouton **Installer** (onglet *Plus*) ou menu ⋮ → *Installer l'appli*.
- **iPhone** : Safari → Partager → *Sur l'écran d'accueil*. Pour le Bluetooth : ouvre le lien dans **Bluefy** (gratuit).

### Calibrer le G-mètre
Téléphone sur son support, trottinette arrêtée sur du plat → **Calibrer le support**. L'appli mesure la gravité 1 s et s'en sert de zéro. Si le téléphone a bougé pendant la mesure, elle le dit et demande de recommencer. La calibration est gardée (localStorage). Ensuite, le zéro se refait tout seul à chaque arrêt : 1,5 s immobile suffit, même après avoir tourné ou déplacé le téléphone.

### Sécurité et loi
Usage sur **terrain privé**. Sur la voie publique en France/UE : **25 km/h max** (bouton *Bridage 25 km/h*). Chaque nouveau réglage se teste **à l'arrêt, roue arrière levée**. Seules 6 commandes vues dans l'app officielle peuvent être envoyées.

---

## English

A replacement for the official **iScooter Club** app for the **iScooter iX4** (48 V 15 Ah, 800 W rear hub motor, 45 km/h, 10" tyres).
It runs in the browser, connects over **Bluetooth** with no account, installs on the home screen and **works offline**.

### Features
- **Dashboard**: huge speed readout, trip top speed (lights up while you beat it), **Record** badge above your all-time best.
- **Battery & range**: a range like “≈ 22–28 km” that accounts for **cold weather** (local weather, last reading or season), your recent riding (Wh/km) and **tyre pressure**. A “?” explains the formula.
- **Automatic 0 → 45 km/h timer** to a tenth of a second, last + best time. Measured from the Bluetooth data, accuracy ±0.2 s.
- **G-meter** that works on a tilted mount: centred dot at rest, green / orange / red with glow, “0.3 G” value.
- **Alerts**: LOW BATTERY (10/15/20%), red screen edges on overspeed, hot motor, low voltage.
- **Tyres**: target pressure by use, reminder every 7/14/21/30 days (more often in winter).
- **Maintenance**: bolts (300 km), brakes and tyre wear (500 km), from the scooter's odometer.
- **7 rider profiles** (More → Style): Dashboard, Daily commute, Touring & range, Sport riding, Technical, Night, Bright sun — each with its own readings, layout and colours (see “Rider profiles”). Optional night colours at sunset, on any profile. Colour, glow, gauge size and tiles adjustable.
- **Discreet 25 km/h limiter**: long-press the gauge 1 s = ECO + 25 km/h, dashboard without Boost, Race, Sport or the timer; 3 s to remove it.
- **Keep screen on** toggle, **FR / EN**, **km/h ↔ mph, km ↔ miles, bar ↔ psi**.
- **Scooter settings**: Rain / Eco / Sport / Extreme / custom profiles, Boost, 25 km/h limiter, every change read back from the scooter.
- **Trip history** (IndexedDB) with CSV / JSON export, **demo** and **manual mode** without a scooter. **Auto-update** without reinstalling.
- **Trip details**: speed, power and battery curves you can touch to read any moment, GPS track shaded by speed (no map, offline), energy (Wh) and consumption (Wh/km), **GPX** and detailed CSV export, shareable image (without the track). Weekly distance chart, monthly and all-time summary, electricity cost (adjustable price per kWh).
- **Can I get back?** Way-back distance shown under the range, and an alert when the battery gets tight.
- **Where is my scooter**: last known position, kept on the phone, with a directions button.
- **Sound alerts**: beep or **voice** (low battery, overspeed, hot motor, link lost), once per threshold crossing.
- **Speedometer vs GPS**: the app measures how far off the scooter's reading is, in %.
- **Spoken ride updates** every 1, 2, 5 or 10 km: distance, battery, range.
- **Automatic Bluetooth reconnection**, dashboard greyed out until the link is back.
- **Backup / restore** of all your data in one file (new phone).
- **Battery health** (estimate): internal resistance tracked over time, without sending anything to the scooter.

### Privacy
No account, no ads, no tracker. Your trips, settings and GPS tracks stay in your phone's browser. The only server contacted is the [Open-Meteo](https://open-meteo.com/) weather service, and only if you turn it on (position rounded to ~1 km, no identifier). A Content Security Policy blocks the app from reaching any other server. The "Directions" button opens Google Maps with the scooter's position, only when you tap it.

### What the iX4 allows over Bluetooth (tested on a real scooter)

| | BLE | Details |
|---|---|---|
| Speed, battery %, real voltage, current, power, motor temperature, odometer, trip | ✅ read | ~3 frames/s pushed by the scooter, no pairing |
| Riding mode / Sport speed limit (1–45 km/h) / cruise / kick-start / headlight / temporary lock | ✅ write | Walk 15 · Eco 25 · Race 35 · Sport 1–45 |
| Current limit, acceleration curve, regen braking, > 45 km/h, GPS, cell diagnostics, firmware OTA | ❌ | not exposed by the iX4 |

### Calibrate the G-meter
Phone in its mount, scooter stopped on flat ground → **Calibrate mount**. The app averages gravity for 1 s and uses it as zero; if the phone moved it asks you to retry. Saved in localStorage. After that the zero resets itself at every stop: 1.5 s still is enough, even after turning or moving the phone.

---

## Rider profiles / Profils de conducteur

Instead of colour-only themes, each profile answers **one rider's question** and shows only what that rider needs, in the order they need it.

| Profile | For whom | What is shown | Why |
|---|---|---|---|
| **Dashboard / Écran de bord** | everyone (default) | everything around a central dial | the onboard-screen look |
| **Daily commute / Trajet quotidien** | going to work, legal 25 km/h roads | huge speed, battery, range, trip, time | 2-second glances: nothing to read but the essentials |
| **Touring & range / Balade & autonomie** | long rides | range first (full width), live Wh/km, battery, trip, average, motor | “will I make it home?” is the only question |
| **Sport riding / Conduite sportive** | aggressive riding, private track | one screen: battery, motor °C, voltage (sag), power, G-force, 0-45 timer; **mode buttons + BOOST** | the readings that tell you when you are pushing the scooter too hard, controls you can hit with a glove |
| **Technical / Technique** | tinkerers, diagnosis | voltage, current, power, Wh/km, motor, GPS vs scooter speed, odometer, headlight, details open | everything, 3 columns |
| **Night / Nuit** | riding in the dark | dim amber on black, no glow, headlight state | blue/white light ruins night vision; dim red/amber does not |
| **Bright sun / Plein soleil** | summer, direct sunlight | black on white, 2 px borders, no glow | a dark neon UI washes out in sunlight |

**Sport riding controls** (thumb zone):
- Mode buttons and BOOST are **at the bottom in portrait** and in a **side column in landscape**, on the **left by default** — the right thumb is on the throttle on the iX4 (thumb throttle), so the left thumb is the free one. Can be switched to the right (*Style → Sport profile controls*).
- Targets are **≥ 84 CSS px ≈ 22 mm** (portrait), ≥ 72 px in landscape: research on touchscreens recommends 19–22 mm per button (fingertip 16–20 mm), more with gloves.
- **BOOST: one tap to start, one tap to stop.** It is refused during an alert (hot motor, low battery/voltage) or with the 25 km/h limiter on. Raising the speed limit while moving is refused, except Boost; lowering is always allowed.
- Labels say what the button does: mode name + its speed cap (“RACE 35 km/h”), to avoid the classic ride-mode labelling confusion.

**Discreet 25 km/h limiter (“police mode”)** — long-press the gauge:
- **1 s** → the screen switches *immediately* to the Daily commute profile and removes Boost, Race, Sport, Extreme, the 0-45 timer and the trip top speed from the dashboard (past trips and records stay in their tabs); the scooter is set to **ECO + 25 km/h max in Sport**, read back.
- Not connected yet? The limit is saved and applied **as soon as the scooter connects**; if someone presses the scooter's own mode button (Race 35) or raises the limit from another app, it is **put back within 1 s**. Survives app restarts.
- **3 s** + confirmation → removed, previous profile restored. Also available as a visible button in *Scooter → 25 km/h limiter*.
- Verified automatically (demo): activation while riding, screen hidden items, short press does not remove it, persistence after reload, activation before connection then auto-apply on connection, 3 s removal.

Sources: [KTM TFT pre-set home screens](https://www.ktm.com/tech-guide/tft), [Motorcycle cluster design — for bikers, by bikers](https://medium.com/@autoustwo/motorcycle-cluster-design-for-bikers-by-bikers-f892bdcebdec), [Reimagining motorcycle clusters](https://core77.com/posts/80463/Reimagining-the-Design-of-Motorcycle-Clusters), [Continental MultiViu Sports](https://www.rideapart.com/news/553267/continental-multiviu-sports-tft-display/), [Information overload on motorcycles](https://www.cyclegear.com/common-tread/information-overload-are-motorcycle-electronics-a-dangerous-distraction), [NHTSA visual-manual distraction guidelines (2 s / 12 s)](https://www.nhtsa.gov/document/visual-manual-nhtsa-driver-distraction-guidelines-vehicle-electronic-devices-0), [touchscreen button size study (19–22 mm)](https://public.websites.umich.edu/~fredfeng/files/IJHCI_Feng2018_AcceptedManuscript.pdf), [NPS: dark adaptation and red light](https://nps.gov/articles/dark-adaptation-of-the-human-eye-and-the-value-of-red-flashlights.htm), [scooter throttle layouts](https://riderguide.com/guides/throttles/).

<img src="docs/profiles.jpg" width="820" alt="iX4 Custom rider profiles: sport riding, touring, night, bright sun">

## Compatibility / Compatibilité

| Platform | Browser | Bluetooth (BLE) | Offline / install | Notes |
|---|---|---|---|---|
| Android 8+ | **Chrome**, Edge, Samsung Internet | ✅ native | ✅ install prompt | main target, everything works |
| Android | Firefox | ❌ (no Web Bluetooth) | ✅ | demo, manual mode, records |
| iOS / iPadOS | **Bluefy** (free) | ✅ via Bluefy | ✅ (inside Bluefy) | recommended way to connect on iPhone |
| iOS / iPadOS 16.4+ | Safari / home-screen app | ❌ (WebKit has no Web Bluetooth) | ✅ Share → Add to Home Screen | in-app banner explains; demo + manual mode; Wake Lock needs iOS 18.4+ in home-screen apps |
| iOS 26+ | Safari + WebBLE extension | ⚠️ untested | ✅ | extension exposes a non-standard API; not supported yet |
| Windows / macOS / Linux | Chrome, Edge | ✅ | ✅ | dev & tests |

Graceful degradation: without Web Bluetooth the **Connect** button is replaced by **Try the demo**, the empty state explains why (iPhone → Bluefy link), and every non-BLE feature works. iOS specifics handled: motion-sensor permission requested on a tap (`DeviceMotionEvent.requestPermission`), no `beforeinstallprompt` (manual install guide shown instead), safe areas (`env(safe-area-inset-*)`), `touch-action: manipulation` (no 300 ms delay), no vibration API (feedback is visual).

Tested: Chrome desktop (unit tests, demo, offline, update simulation), Chrome mobile emulation 375×812 and 844×390, FR and EN. **Not tested on a physical iPhone or with Bluefy** (no device available) — please report issues.

## Offline (PWA)
Everything is precached on first visit (HTML, CSS, JS, translations, icons, FAQ). Strategies: HTML and static files **cache-first** in a versioned cache (a page never runs with another version's scripts), `version.json` and Open-Meteo **network-only**. An “Offline” pill appears in the header; nothing is blocked. Storage: preferences, calibration, records, tyre log in `localStorage` (a few KB), trip history in **IndexedDB** (falls back to localStorage). Acceptance test done: load once → stop the server → reload → dashboard, demo, alerts, timer, records and FAQ all work from cache.

## Update mechanism / Mise à jour automatique
1. `app/version.json` = `{ "currentVersion", "minRequiredVersion" }`. The same version lives in `package.json`, `APP_VERSION` (app.js) and the cache name (sw.js) — a unit test fails if they differ, so Pages never publishes a mismatch.
2. The app checks `version.json` (no-store) at start, when it comes back to the foreground (`visibilitychange`, `focus`) and when the network returns (max once a minute).
3. SemVer comparison: **below `minRequiredVersion` → forced** (banner without “Later”), **minor/major → banner** “New version — Update / Later” (Later = 24 h, stored in localStorage), **patch → silent**.
4. The new service worker waits; the page sends it `skip` only at a safe moment: never while the scooter is connected or moving (silent patches wait for disconnection). Then `controllerchange` → reload. Old caches are purged on activation. Data (localStorage, IndexedDB) is untouched.
5. Anti-loop: GitHub Pages caches files for 10 min on its CDN; the app will not auto-reload twice for the same version within 15 min.
6. **iPhone**: if an update seems stuck, close the app from the app switcher and reopen it. Safety net: **tap the iX4 logo 5 times** → unregisters the service worker, clears the app cache (not your data) and reloads with a cache-buster.

Tested on a local copy: a simulated patch release (applied silently, old cache purged, records + calibration kept), a simulated minor release (banner, update on tap) and a step back to a lower published version (followed silently, data kept).

**Release**: bump the version in `package.json`, `app/version.json`, `APP_VERSION` in `app/state.js`, `V` in `app/sw.js` (tests enforce it; CI fails if `app/` changes without a new version), update `CHANGELOG.md`, push to `main`. **Rollback**: revert the bad commit and publish; phones follow the published version even if it is lower than theirs (silent update at a safe moment). To force everyone off a broken version immediately, raise `minRequiredVersion`.

## Optimizations / Optimisations

| Lighthouse (lab, local server) | Before (1.0.0) | After (1.1.0, minified build) |
|---|---|---|
| Mobile — Perf / A11y / Best practices / SEO | 98 / 100 / 96 / 90 | **97 / 100 / 100 / 100** |
| Desktop — Perf / A11y / Best practices / SEO | 99 / 100 / 100 / 90 | **100 / 100 / 100 / 100** |
| Mobile LCP · CLS · TBT | 1.7 s · 0.077 · 0 ms | 2.1 s · **0.012** · 0 ms |
| Desktop LCP · CLS · TBT | 0.4 s · 0.048 · 0 ms | 0.5 s · **0.005** · 0 ms |
| Page weight (uncompressed) | 59 KiB | 105 KiB (3× more features; JS+CSS minified 96 → 61 KB) |

Local measurements are uncompressed (Python server, simulated slow 4G); GitHub Pages serves gzip, so real LCP is lower. INP cannot be measured in the lab: Total Blocking Time is 0 ms and no handler does heavy work.

What was done: no framework and no build in the repo, **esbuild minification in CI** (-37 %), **system fonts** (Roboto on Android, SF on iOS: 0 bytes, offline by nature — instead of shipping Inter/Roboto Mono), inline SVG icon sprite (no icon font, no CDN), `modulepreload` of critical modules, stable layout (fixed gauge size → CLS ≈ 0). Rendering runs in one `requestAnimationFrame` loop that stops in the background, with **targeted DOM writes** (a value is written only when it changes); speed is interpolated between BLE frames. Sensor data is low-pass filtered, weather is fetched at most hourly, the trip/record save is throttled to every 5 s. BLE: **no polling** (notifications only, plus the 1 Hz heartbeat the scooter expects), reconnection with **exponential backoff 1 → 10 s paused while the app is hidden**. The connection is kept in the background on purpose (trip recording, limiter and Boost safety need it).

## UI principles / Principes d'interface
- **One screen, one job**: the dashboard shows speed, battery/range, timer, G-force and trip; secondary readings are in a collapsed “More readings”.
- **Nothing hidden**: every button has a text label + icon; every complex reading has a **?** that explains it in one sentence; the 25 km/h limiter has a visible button in *Scooter* (the long-press is a discreet shortcut, documented in its help).
- **Empty state** “No scooter connected — Connect / Try the demo”; on iPhone it explains Bluefy instead of a dead button.
- **4-screen first-run tour** (skippable, replayable from *More*), **bottom navigation** with 4 tabs, page title in the header, state in the URL hash (back gesture works, reload keeps the tab).
- **Destructive actions** (reset records, clear history, reset trip, delete profile) are red and need **two taps** (“Sure? Tap again”).
- **Feedback**: pressed state, short vibration on Android, spinners on long actions (connect, calibrate, update), toasts for results.
- **Accessibility**: main buttons 48–60 px (glove-friendly), small “?” and tile chips 36–40 px, body text ≥ 16 px in `rem`, contrast ≥ 4.5:1 (checked by Lighthouse: 100), ARIA labels, `prefers-color-scheme` light theme, `prefers-reduced-motion` respected, alerts carry an icon + text, not only color.
- **Novice test** (walk-through as a first-time user, 375×812): see the *Novice test* section of [CHANGELOG.md](CHANGELOG.md#novice-test).

## SEO
- Unique FR/EN `<title>` and description (switched with the language), keywords, canonical, `hreflang` (`/` FR, `/?lang=en` EN, x-default), Open Graph + Twitter card with a 1200×630 image (`app/og.png`), JSON-LD `SoftwareApplication` (UtilitiesApplication, free offer, author, MIT license).
- Static, indexable pages: `a-propos.html` (FR) and `about.html` (EN) with an FAQ and `FAQPage` JSON-LD; the app's HTML contains its French text (not built by JS) plus a `<noscript>` fallback.
- `sitemap.xml` and `robots.txt` in the site root. Semantic HTML: one `<h1>`, `<header>`, `<main>`, `<section>`, `<nav>`, `<article>`.
- Promotion kit, backlinks and Search Console / Bing setup: [docs/diffusion.md](docs/diffusion.md). Blog post: [docs/blog/](docs/blog/2026-11-30-ix4-custom.md).

---

## Sources & calculs / Sources & calculations

### Specs used / Caractéristiques retenues
iScooter iX4: 48 V 15 Ah battery (13S Li-ion, 54.6 V full), 800 W rear hub motor, 45 km/h, **10x2.75-6.5 tubeless off-road tyres** (size confirmed by replacement-tyre listings for the iX3/iX4/iX7). Sources: [manualslib iX4 manual](https://www.manualslib.com/manual/3736971/Iscooter-Ix4.html), [manuals.plus iX4](https://manuals.plus/asin/B0DS5SSNV3), [10x2.75-6.5 tyre for iX3/iX4](https://www.amazon.com/JERBOR-10x2-75-6-5-Tubeless-iScooter-Thickened/dp/B0HBPDY9PB).

### Units (verified in `tests/calc.test.mjs`)
- 1 mi = 1.609344 km (exact) → 45 km/h = **27.96 mph**; 100 km = 62.14 mi.
- 1 bar = 100 000 Pa, 1 psi = 6 894.757 Pa → 1 bar = **14.5038 psi**; 2.9 bar = 42.06 psi.
- BLE speed is always **km/h × 0.1** in the frame (`0x01C2` = 450 = 45.0 km/h, matched to the scooter display). mph is display-only.

### Range / Autonomie (`app/calc.js` → `estimateRange`)
```
km = SoC% × 720 Wh × 0.90 × f_temp(T) × f_tyres(p) ÷ Wh/km        range shown: ±7 % (measured) or ±12 % (default)
```
- **720 Wh** = 48 V × 15 Ah nominal; **90 % usable** (BMS cut-off and voltage sag at the end of discharge).
- **Learned capacity**: energy drawn per battery %, measured every 3 % and brought back to 20 °C. Once about 20 % has been measured, it replaces 720 Wh × 0.90 (with a 5 % reserve).
- **Wh/km per mode**: measured in each mode; a mode not used yet is deduced from the others.
- **Wh/km**: rolling average of `power × time / distance` from the scooter's own power readings, exponentially forgetting with a ~10 km horizon; used once ≥ 3 km are measured. Defaults before that (800 W motor, knobby 10" tyres, ~80 kg rider): Walk 11, Eco 14, Race 18, **Sport 21 Wh/km**. Check: demo cruise at 40 km/h draws ~630 W → 15.8 Wh/km.
- **f_temp** (capacity delivered vs 20–25 °C, NMC 18650/21700 at ~0.5 C — the iX4 averages ~7–13 A on a 15 Ah pack): **+20 °C 1.00 · +10 °C 0.95 · 0 °C 0.85 · −10 °C 0.71 · −20 °C 0.55**, linear in between, 0.97 above 45 °C. Derived from: the ~50 % at −18/−20 °C rule of thumb and the observation that capacity loss accelerates below −10 °C ([low-temperature Li-ion review, MDPI](https://www.mdpi.com/2075-1702/13/12/1114); [Sandia, 18650 cells at low temperature](https://www.osti.gov/biblio/9500); [discharge at high/low temperatures](https://www.elfa.nl/wp-content/uploads/2023/08/Discharging-at-high-and-low-temperatures.pdf)). The loss is temporary: it recovers when the pack warms up. Air temperature is used as-is (conservative: the pack warms a little while riding).
- **f_tyres**: +1.5 % consumption per 0.1 bar under the target minimum, capped at +15 % (rolling resistance rises as pressure drops; conservative engineering estimate, no iX4-specific data).
- **Temperature source**, in order: Open-Meteo current temperature (≤ 3 h: “Weather 8 °C”; ≤ 48 h: “Weather 8 °C · 5 h ago”), else 26 °C in the tropics (from the last known position or the phone's time zone), else the **monthly normal** for France (5, 6, 9, 12, 15, 19, 21, 21, 17, 13, 8, 5 °C; months shifted by 6 in the southern hemisphere). The range is **never blocked** by the network.
- Examples (tests): 87 %, 20 °C, 17.5 Wh/km → 0.87 × 648 / 17.5 = **32.2 km (30.0–34.5)**. 100 % Eco, nothing measured → 648 / 14 = **46.3 km**; same at 0 °C → **39.3 km**.
- Weather: [Open-Meteo](https://open-meteo.com/) — free, no key, **non-commercial use**, < 10 000 calls/day, data under **CC BY 4.0** (attribution shown in the range help). The position is rounded to 0.01° (~1 km) before being sent, only after the user taps “Use local weather”.

### 0 → 45 km/h timer (`makeChrono`)
- Start: speed goes from ≤ 1 km/h to > 1 km/h and stays above for **200 ms** (anti-noise); a rolling start doesn't count; dropping back to ≤ 1 km/h cancels.
- Each speed frame is timestamped on arrival (`performance.now()`). Start and finish instants are **linearly interpolated** between the two frames around 1 km/h and 45 km/h.
- Target: 45 km/h, or the active cap if lower (Eco 25, limiter 25, Race 35) → stored per target. Result to 0.1 s.
- Accuracy: frames arrive every ~330 ms. Without interpolation each end could be off by up to 0.33 s; with interpolation the residual is the non-linearity of acceleration within one interval (≲ 0.05 s) plus BLE delivery jitter (connection interval ~30–100 ms, so ≲ 0.1 s per end, partly cancelling). Announced: **±0.2 s**.
- Storage (localStorage): `ix4.records = { "vmax": 44.6, "chrono": { "45": 10.4, "25": 4.1 } }` (km/h, seconds), `ix4.chronoLast = { "target": 45, "s": 11.0, "at": <ms> }`. Only real BLE sessions update records (demo/manual mode never do).

### Top speed
Trip max is reset with each new trip; all-time max is in `ix4.records.vmax` (km/h, shown in mph if selected). Values above 80 km/h are discarded as decoding errors.

### G-meter (`app/gmeter.js`)
1. Zero, by hand or automatic at every stop (real scooter at 0 km/h; within 8° of the previous zero it moves by 20 % only, so slopes average out): average `accelerationIncludingGravity` over 1.2 s at rest → **g₀** (rejected if any sample is > 0.6 m/s² away or |g₀| is not ≈ 9.8).
2. Road frame: **up** = g₀/|g₀|; **lateral** = screen-right axis projected on the horizontal plane (stays perpendicular to the scooter's axis whatever the pitch or roll of the mount; fallback: phone back −Z); **forward** = up × lateral.
3. Each sample: `linear = a − g₀`, `lon = linear·forward / 9.81`, `lat = linear·lateral / 9.81` → G. Low-pass filter (k = 0.15 at ~60 Hz).
4. Forward sign is auto-corrected by comparing with the scooter's own speed changes (handles iOS's inverted sign and a reversed phone).
5. Colors: green < 0.3 G, orange < 0.5 G, red ≥ 0.5 G with glow (small tyres on tarmac grip ~0.7–0.8 G).
Tested with simulated orientations: portrait 0/20/45/70/89°, landscape 0/30/60°, 40° pitch + 15° roll — dot centred at rest, 0.3 G forward and 0.5 G lateral recovered within 1e-6.

### Tyres / Pneus (`TIRE_PROFILES`, `tireDue`)
iScooter publishes no figure for the iX4. Published figures for similar 10" scooters: 35–40 psi (an iX4 review), 43 psi (iX7 Pro tyre listing), 45–50 psi (generic 10" off-road advice, Xiaomi 4 Pro). The old app value (2.5 bar / 36 psi) is at the bottom of that range: too low for road use with knobby tyres (more consumption, pinch-flats, rim damage). **Retained**:

| Use | psi | bar |
|---|---|---|
| Standard (rider < 90 kg, road/paths) | **40–45** | 2.8–3.1 |
| Heavy rider (≥ 90 kg) or loaded | **45–50** | 3.1–3.4 |
| Off-road (dirt, grass, gravel) | **35–40** | 2.4–2.8 |

Never exceed the max printed on the sidewall. **Measure cold** (scooter unused for ≥ 1 h, not after a ride or in the sun), **at the temperature you will ride in**. Sources: [iX4 review](https://www.aliexpress.com/s/wiki-ssr/article/iscotter-ix4), [iX4 deep review](https://www.duodianbike.com/blogs/blog/iscooter-ix4-deep-review-a-budget-off-road-contender-with-surprising-power), [Xiaomi 4 Pro](https://www.mi.com/global/support/faq/details/KA-235668/), [EridéHero](https://eridehero.com/electric-scooter-tire-pressure/), [Unagi](https://unagiscooters.com/scooter-articles/electric-scooter-tire-pressure).

**Gas law check** (constant volume, absolute pressure ∝ kelvin): 3.0 bar gauge at 20 °C = 4.013 bar abs; at 0 °C → 4.013 × 273.15/293.15 = 3.739 abs = **2.73 bar** (−0.27 bar, −3.9 psi for −20 °C) → **≈ −0.14 bar (−2 psi) per 10 °C**, consistent with the usual “1 psi per 10 °F” rule (1.8 psi/10 °C). Hence: reminder interval halved (min 7 days) when the temperature is below 5 °C. Tread/cut inspection every **500 km** of odometer (off-road scooter tyres last ~2 000–3 000 km; 500 km gives 4–6 checks per tyre life).

### Alert thresholds
- **Low battery default 20 %** (options 10/15/20): Li-ion ages faster when deep-discharged often; staying in ~20–80 % maximizes cycle life. 10 % is offered for long rides.
- Low voltage < 42 V = 3.23 V/cell on 13S (end of discharge under load). Motor ≥ 80 °C warm, ≥ 100 °C hot (hand-chosen conservative thresholds, unchanged).
- Overspeed: user threshold (off, 25–45 km/h) → pulsing red screen edges.

### Realistic example values (demo, screenshots)
Battery 87 %, 13S voltage = 13 × (3.45 + 0.75 × SoC) − sag → 52.3 V at 87 % (4.2 V/cell at 100 %). 0 → 45 km/h in **11.0 s** (exponential approach to 50 km/h, τ = 4.8 s — plausible for 800 W nominal / ~1 600 W peak with ~100 kg total). Cruise 40 km/h at ~630 W (15.8 Wh/km). Motor warms to ~58 °C. Odometer **842 km** (the old demo showed 666 km). Sport range at 87 % and 8 °C: **22–28 km**.

---

## For developers / Pour les développeurs

```
app/        the PWA (HTML/CSS/JS modules, no build)
  protocol.js  frame codec (pure)        control.js  settings logic, whitelist + read-back (pure)
  calc.js      units, range, tyres, 0-45 timer, SemVer (pure)   gmeter.js  G-meter maths (pure)
  i18n.js + locales/{fr,en}.json         store.js    IndexedDB trips + samples
  ble.js       connection + reconnection (pure)   tripstats.js  curves, GPX, CSV, energy (pure)
  alerts.js    threshold alerts (pure)   backup.js   backup parse + validation (pure)
  battery.js   battery health estimate (pure)
  app.js → link, telemetry, trip, settings, dash, more, shell (UI modules, shared state in state.js)
  sw.js        offline cache + updates   version.json  update manifest
tests/      node:test unit tests → npm test (npm run coverage, npm run lint)
e2e/        Playwright journeys + axe accessibility checks → npm run e2e
outils/     sonde.py (read-only BLE probe, Python + bleak), hci.py (Android HCI log reader)
docs/       screenshots, promotion kit, blog post
PROTOCOL.md everything known about the protocol
```

Run locally: `npm start` → http://localhost:8080 (`?demo=1` starts the demo, `?lang=en` English). Every push to `main` runs the tests, minifies and publishes to GitHub Pages. Contributions and captures from other models are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). History: [CHANGELOG.md](CHANGELOG.md).

## Credits & license
Starting points (different protocols): [vindeckyy/kcq-scooter-ble](https://github.com/vindeckyy/kcq-scooter-ble) (MIT) · [Wadjinny/iscooter-i10max-ble](https://github.com/Wadjinny/iscooter-i10max-ble). Weather: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).

**MIT License** — see [LICENSE](LICENSE). Not affiliated with iScooter. *iScooter* is a trademark of its owner.
