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

<img src="docs/dashboard-fr.jpg" width="260" alt="Tableau de bord iX4 Custom : 40 km/h, batterie 87 %, autonomie 22-28 km, 0-45 km/h en 11,0 s">
<img src="docs/settings-fr.jpg" width="260" alt="Réglages de la trottinette iScooter iX4 : profils Pluie, Éco, Sport, Extrême">
<img src="docs/more-en.jpg" width="260" alt="iX4 Custom settings: language, units, alerts, tyre pressure">

<img src="docs/landscape-en.jpg" width="700" alt="iX4 Custom landscape dashboard on a handlebar mount">

</div>

---

## Français

Une appli qui remplace **iScooter Club** pour la **iScooter iX4** (48 V 15 Ah, moteur 800 W, 45 km/h, pneus 10 pouces).
Elle s'ouvre dans le navigateur, se connecte en **Bluetooth** sans compte, s'installe sur l'écran d'accueil et **marche sans réseau**.

### Fonctions
- **Compteur** : vitesse en très grand, vitesse max du trajet (s'illumine quand tu la bats), badge **Record** si tu dépasses ton record de tous les temps.
- **Batterie et autonomie** : fourchette « ≈ 22–28 km » qui tient compte du **froid** (météo locale ou dernière mesure, sinon saison), de ta conduite récente (Wh/km) et de la **pression des pneus**. Un « ? » explique le calcul.
- **Chrono 0 → 45 km/h** automatique, au dixième (« 11,0 s »), dernier temps + record, mention « Mesuré par l'app (BLE) — précision ±0,2 s ».
- **G-mètre** calibrable sur support incliné : point centré à l'arrêt, vert / orange / rouge avec halo, valeur « 0,3 G ».
- **Alertes** : BATTERIE FAIBLE (10/15/20 %), bords de l'écran rouges en survitesse, moteur chaud, tension basse.
- **Pneus** : valeur cible selon l'usage, rappel tous les 7/14/21/30 jours (plus souvent en hiver), contrôle d'usure tous les 500 km.
- **Écran toujours allumé** (bouton sur le compteur), **FR / EN**, **km/h ↔ mph, km ↔ miles, bar ↔ psi**.
- **Réglages trottinette** : profils Pluie / Éco / Sport / Extrême / perso, Boost, bridage 25 km/h, chaque réglage relu sur la trottinette.
- **Historique** des trajets (IndexedDB) avec export CSV / JSON, **démo** et **saisie manuelle** sans trottinette.
- **Mise à jour automatique** sans réinstaller.

### Installer
- **Android** : ouvre le lien dans Chrome → bouton **Installer** (onglet *Plus*) ou menu ⋮ → *Installer l'appli*.
- **iPhone** : Safari → Partager → *Sur l'écran d'accueil*. Pour le Bluetooth : ouvre le lien dans **Bluefy** (gratuit).

### Calibrer le G-mètre
Téléphone sur son support, trottinette arrêtée sur du plat → **Calibrer le support**. L'appli mesure la gravité 1 s et s'en sert de zéro. Si le téléphone a bougé pendant la mesure, elle le dit et demande de recommencer. La calibration est gardée (localStorage).

### Sécurité et loi
Usage sur **terrain privé**. Sur la voie publique en France/UE : **25 km/h max** (bouton *Bridage 25 km/h*). Chaque nouveau réglage se teste **à l'arrêt, roue arrière levée**. Seules 6 commandes vues dans l'app officielle peuvent être envoyées.

---

## English

A replacement for the official **iScooter Club** app for the **iScooter iX4** (48 V 15 Ah, 800 W rear hub motor, 45 km/h, 10" tyres).
It runs in the browser, connects over **Bluetooth** with no account, installs on the home screen and **works offline**.

### Features
- **Dashboard**: huge speed readout, trip top speed (lights up while you beat it), **Record** badge above your all-time best.
- **Battery & range**: a range like “≈ 22–28 km” that accounts for **cold weather** (local weather, last reading or season), your recent riding (Wh/km) and **tyre pressure**. A “?” explains the formula.
- **Automatic 0 → 45 km/h timer** to a tenth of a second, last + best time, “Measured by the app (BLE) — accuracy ±0.2 s”.
- **G-meter** that works on a tilted mount: centred dot at rest, green / orange / red with glow, “0.3 G” value.
- **Alerts**: LOW BATTERY (10/15/20%), red screen edges on overspeed, hot motor, low voltage.
- **Tyres**: target pressure by use, reminder every 7/14/21/30 days (more often in winter), tread check every 500 km.
- **Keep screen on** toggle, **FR / EN**, **km/h ↔ mph, km ↔ miles, bar ↔ psi**.
- **Scooter settings**: Rain / Eco / Sport / Extreme / custom profiles, Boost, 25 km/h limiter, every change read back from the scooter.
- **Trip history** (IndexedDB) with CSV / JSON export, **demo** and **manual mode** without a scooter. **Auto-update** without reinstalling.

### What the iX4 allows over Bluetooth (tested on a real scooter)

| | BLE | Details |
|---|---|---|
| Speed, battery %, real voltage, current, power, motor temperature, odometer, trip | ✅ read | ~3 frames/s pushed by the scooter, no pairing |
| Riding mode / Sport speed limit (1–45 km/h) / cruise / kick-start / headlight / temporary lock | ✅ write | Walk 15 · Eco 25 · Race 35 · Sport 1–45 |
| Current limit, acceleration curve, regen braking, > 45 km/h, GPS, cell diagnostics, firmware OTA | ❌ | not exposed by the iX4 |

### Calibrate the G-meter
Phone in its mount, scooter stopped on flat ground → **Calibrate mount**. The app averages gravity for 1 s and uses it as zero; if the phone moved it asks you to retry. Saved in localStorage.

---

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
Everything is precached on first visit (HTML, CSS, JS, translations, icons, FAQ). Strategies: HTML **stale-while-revalidate**, static files **cache-first** in a versioned cache, `version.json` and Open-Meteo **network-only**. An “Offline” pill appears in the header; nothing is blocked. Storage: preferences, calibration, records, tyre log in `localStorage` (a few KB), trip history in **IndexedDB** (falls back to localStorage). Acceptance test done: load once → stop the server → reload → dashboard, demo, alerts, timer, records and FAQ all work from cache.

## Update mechanism / Mise à jour automatique
1. `app/version.json` = `{ "currentVersion", "minRequiredVersion" }`. The same version lives in `package.json`, `APP_VERSION` (app.js) and the cache name (sw.js) — a unit test fails if they differ, so Pages never publishes a mismatch.
2. The app checks `version.json` (no-store) at start, when it comes back to the foreground (`visibilitychange`, `focus`) and when the network returns (max once a minute).
3. SemVer comparison: **below `minRequiredVersion` → forced** (banner without “Later”), **minor/major → banner** “New version — Update / Later” (Later = 24 h, stored in localStorage), **patch → silent**.
4. The new service worker waits; the page sends it `skip` only at a safe moment: never while the scooter is connected or moving (silent patches wait for disconnection). Then `controllerchange` → reload. Old caches are purged on activation. Data (localStorage, IndexedDB) is untouched.
5. Anti-loop: GitHub Pages caches files for 10 min on its CDN; the app will not auto-reload twice for the same version within 15 min.
6. **iPhone**: if an update seems stuck, close the app from the app switcher and reopen it. Safety net: **tap the iX4 logo 5 times** → unregisters the service worker, clears the app cache (not your data) and reloads with a cache-buster.

Tested: simulated deploys 1.1.0 → 1.1.1 (silent, applied, old cache purged, records + calibration kept) and 1.1.1 → 1.2.0 (banner, update on tap).

**Release**: bump the version in `package.json`, `app/version.json`, `APP_VERSION` in `app/app.js`, `V` in `app/sw.js` (tests enforce it), update `CHANGELOG.md`, push to `main`. **Rollback**: revert the bad commit but publish it with a **higher** version number (e.g. 1.2.1 containing the 1.1.x code) — browsers only move forward. If old installs must not keep a broken version, raise `minRequiredVersion`.

## Optimizations / Optimisations

| Lighthouse (lab, local server) | Before (1.0.0) | After (1.1.0, minified build) |
|---|---|---|
| Mobile — Perf / A11y / Best practices / SEO | 98 / 100 / 96 / 90 | **98 / 100 / 100 / 100** |
| Desktop — Perf / A11y / Best practices / SEO | 99 / 100 / 100 / 90 | **100 / 100 / 100 / 100** |
| Mobile LCP · CLS · TBT | 1.7 s · 0.077 · 0 ms | 2.1 s · **0.012** · 0 ms |
| Desktop LCP · CLS · TBT | 0.4 s · 0.048 · 0 ms | 0.5 s · **0.005** · 0 ms |
| Page weight (uncompressed) | 59 KiB | 105 KiB (3× more features; JS+CSS minified 96 → 61 KB) |

Local measurements are uncompressed (Python server, simulated slow 4G); GitHub Pages serves gzip, so real LCP is lower. INP cannot be measured in the lab: Total Blocking Time is 0 ms and no handler does heavy work.

What was done: no framework and no build in the repo, **esbuild minification in CI** (-37 %), **system fonts** (Roboto on Android, SF on iOS: 0 bytes, offline by nature — instead of shipping Inter/Roboto Mono), inline SVG icon sprite (no icon font, no CDN), `modulepreload` of critical modules, stable layout (fixed gauge size → CLS ≈ 0). Rendering runs in one `requestAnimationFrame` loop that stops in the background, with **targeted DOM writes** (a value is written only when it changes); speed is interpolated between BLE frames. Sensor data is low-pass filtered, weather is fetched at most hourly, the trip/record save is throttled to every 5 s. BLE: **no polling** (notifications only, plus the 1 Hz heartbeat the scooter expects), reconnection with **exponential backoff 1 → 10 s paused while the app is hidden**. The connection is kept in the background on purpose (trip recording, limiter and Boost safety need it).

## UI principles / Principes d'interface
- **One screen, one job**: the dashboard shows speed, battery/range, timer, G-force and trip; secondary readings are in a collapsed “More readings”.
- **Nothing hidden**: every button has a text label + icon; every complex reading has a **?** that explains it in one sentence; the 25 km/h limiter has a visible button (the long-press is only a shortcut).
- **Empty state** “No scooter connected — Connect / Try the demo”; on iPhone it explains Bluefy instead of a dead button.
- **4-screen first-run tour** (skippable, replayable from *More*), **bottom navigation** with 4 tabs, page title in the header, **Back** button on secondary screens, state in the URL hash (back gesture works, reload keeps the tab).
- **Destructive actions** (reset records, clear history, reset trip, delete profile) are red and need **two taps** (“Sure? Tap again”).
- **Feedback**: pressed state, short vibration on Android, spinners on long actions (connect, calibrate, update), toasts for results.
- **Accessibility**: touch targets ≥ 48 px (52–60 px on the main buttons, glove-friendly), body text ≥ 16 px in `rem`, contrast ≥ 4.5:1 (checked by Lighthouse: 100), ARIA labels, `prefers-color-scheme` light theme, `prefers-reduced-motion` respected, alerts carry an icon + text, not only color.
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
- **Wh/km**: rolling average of `power × time / distance` from the scooter's own power readings, exponentially forgetting with a ~10 km horizon; used once ≥ 3 km are measured. Defaults before that (800 W motor, knobby 10" tyres, ~80 kg rider): Walk 11, Eco 14, Race 18, **Sport 21 Wh/km**. Check: demo cruise at 40 km/h draws ~630 W → 15.8 Wh/km.
- **f_temp** (capacity delivered vs 20–25 °C, NMC 18650/21700 at ~0.5 C — the iX4 averages ~7–13 A on a 15 Ah pack): **+20 °C 1.00 · +10 °C 0.95 · 0 °C 0.85 · −10 °C 0.71 · −20 °C 0.55**, linear in between, 0.97 above 45 °C. Derived from: the ~50 % at −18/−20 °C rule of thumb and the observation that capacity loss accelerates below −10 °C ([low-temperature Li-ion review, MDPI](https://www.mdpi.com/2075-1702/13/12/1114); [Sandia, 18650 cells at low temperature](https://www.osti.gov/biblio/9500); [discharge at high/low temperatures](https://www.elfa.nl/wp-content/uploads/2023/08/Discharging-at-high-and-low-temperatures.pdf)). The loss is temporary: it recovers when the pack warms up. Air temperature is used as-is (conservative: the pack warms a little while riding).
- **f_tyres**: +1.5 % consumption per 0.1 bar under the target minimum, capped at +15 % (rolling resistance rises as pressure drops; conservative engineering estimate, no iX4-specific data).
- **Temperature source**, in order: Open-Meteo current temperature (≤ 3 h: “Weather 8 °C”; ≤ 48 h: “Weather 8 °C · 5 h ago”), else the **monthly normal** for France (5, 6, 9, 12, 15, 19, 21, 21, 17, 13, 8, 5 °C; months shifted by 6 in the southern hemisphere). The range is **never blocked** by the network.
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
1. Calibration: average `accelerationIncludingGravity` over 1.2 s at rest → **g₀** (rejected if any sample is > 0.6 m/s² away or |g₀| is not ≈ 9.8).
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
  i18n.js + locales/{fr,en}.json         store.js    IndexedDB trip history
  sw.js        offline cache + updates   version.json  update manifest
tests/      node:test unit tests (protocol, control, calc, gmeter, version & locale consistency) → npm test
outils/     sonde.py (read-only BLE probe, Python + bleak), hci.py (Android HCI log reader)
docs/       screenshots, promotion kit, blog post
PROTOCOL.md everything known about the protocol
```

Run locally: `npm start` → http://localhost:8080 (`?demo=1` starts the demo, `?lang=en` English). Every push to `main` runs the tests, minifies and publishes to GitHub Pages. Contributions and captures from other models are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). History: [CHANGELOG.md](CHANGELOG.md).

## Credits & license
Starting points (different protocols): [vindeckyy/kcq-scooter-ble](https://github.com/vindeckyy/kcq-scooter-ble) (MIT) · [Wadjinny/iscooter-i10max-ble](https://github.com/Wadjinny/iscooter-i10max-ble). Weather: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).

**MIT License** — see [LICENSE](LICENSE). Not affiliated with iScooter. *iScooter* is a trademark of its owner.
