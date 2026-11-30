<div align="center">

# iX4 Custom

**Open-source app and reverse-engineered Bluetooth protocol for the iScooter iX4 electric scooter**
<br>Appli libre et protocole Bluetooth décodé pour la trottinette électrique iScooter iX4

[![App](https://img.shields.io/badge/app-niz0m.github.io%2Fiscooter--ix4--custom-2de2ff?style=for-the-badge)](https://niz0m.github.io/iscooter-ix4-custom/)
[![Tests](https://github.com/Niz0m/iscooter-ix4-custom/actions/workflows/ci.yml/badge.svg)](https://github.com/Niz0m/iscooter-ix4-custom/actions/workflows/ci.yml)
[![Pages](https://github.com/Niz0m/iscooter-ix4-custom/actions/workflows/pages.yml/badge.svg)](https://github.com/Niz0m/iscooter-ix4-custom/actions/workflows/pages.yml)
[![Release](https://img.shields.io/github/v/release/Niz0m/iscooter-ix4-custom?color=ff4fd8)](https://github.com/Niz0m/iscooter-ix4-custom/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-39ff88)](LICENSE)

[English](#english) · [Français](#français) · [Protocol / Protocole](PROTOCOL.md)

<img src="docs/compteur.jpg" width="250" alt="iX4 Custom dashboard"> &nbsp;
<img src="docs/reglages.jpg" width="250" alt="iX4 Custom settings">

<img src="docs/paysage.jpg" width="640" alt="iX4 Custom landscape dashboard">

</div>

---

## English

A replacement for the official **iScooter Club** app for the **iScooter iX4** (48 V 15 Ah, 800 W rear hub motor, 45 km/h, 10" tyres).
It runs in **Chrome on Android** with Web Bluetooth: no app store, nothing to install but a home-screen icon, works offline.

👉 **Open on your phone:** https://niz0m.github.io/iscooter-ix4-custom/ (Chrome Android → *Install*)

### What the iX4 lets you do over Bluetooth (tested on a real scooter)

| | Over BLE | Details |
|---|---|---|
| Speed, battery %, **real voltage**, **current**, **power**, **motor temperature**, odometer, trip | ✅ read | ~3 updates / s, no pairing, no password |
| Brake, headlight, lock, cruise, mode | ✅ read | |
| **Riding mode** | ✅ write | Walk **15** km/h · Eco **25** · Race **35** · Sport **1-45** (all caps are fixed except Sport) |
| **Speed limit** | ✅ write | 1–45 km/h, **only applies in Sport mode** |
| Cruise control, zero-start / kick-start, headlight, temporary lock | ✅ write | |
| Current limit, acceleration curve, regenerative braking | ❌ | not exposed by the iX4 — the mode is the only lever (Sport accelerates hardest) |
| Disable Race mode, go above 45 km/h | ❌ | would need controller firmware changes |

### App features
- Neon dashboard: gauge with real speed cap, battery, voltage, current, power, motor temperature, trip, average, phone **GPS speed** and **G-force** (accel / braking / lateral) with peaks.
- Profiles: **Rain**, **Eco**, **Sport**, **Extreme**, custom profiles, **Boost** (Sport + 45 km/h + zero-start for 15/30/60 s, auto-revert, cut on alerts).
- Hidden **25 km/h limiter** (long-press the gauge): Eco + 25 km/h, Race blocked, re-applied if someone changes it.
- Safety: only the 6 commands seen in the official app can be sent (whitelist), every change is **read back** from the scooter, original settings saved, alerts (motor ≥ 80 °C, battery ≤ 15 %, voltage < 42 V).
- Trip history with CSV / JSON export, frame recorder for research.

### Protocol in one minute
GATT service `ff60` — notify `ff61`, write `ff62`. Frames: `1A A1 | cmd | type | len | data | CRC-16/Modbus | 1F F1`.
It is **neither** the KCQ protocol (`fff0`) **nor** the iScooter i10 Max protocol (`6d581e70…`). Full map with real captures: **[PROTOCOL.md](PROTOCOL.md)**.

### Safety & law
Made for riding on **private property**. On public roads most countries limit e-scooters to **25 km/h** (France / EU). Changing settings is at your own risk; test every new setting **standing still, rear wheel lifted**.

---

## Français

Une appli qui remplace **iScooter Club** pour la **iScooter iX4**. Elle tourne dans **Chrome sur Android** (Bluetooth web) : pas de store, une icône sur l'écran d'accueil, et elle marche sans réseau.

👉 **Sur ton téléphone :** https://niz0m.github.io/iscooter-ix4-custom/ (Chrome → *Installer l'appli*)

### Ce qui est possible (testé sur une vraie iX4)
- **Lire** : vitesse, batterie %, **tension réelle**, **courant**, **puissance**, **température moteur**, kilométrage total et trajet, frein, phare, verrou, régulateur, mode.
- **Régler** : mode (Marche **15**, Éco **25**, Race **35**, Sport **1 à 45** km/h), vitesse max (**seulement en Sport**), régulateur, démarrage à zéro / avec élan, phare, verrou temporaire.
- **Impossible en Bluetooth** : courant max, courbe d'accélération, frein moteur, bloquer le mode Race, dépasser 45 km/h.

### Fonctions de l'appli
Tableau de bord néon, GPS et force G du téléphone, modes Pluie / Éco / Sport / Extrême / perso, **Boost**, **bridage 25 km/h caché** (appui long sur la jauge), historique des trajets et export, enregistreur de trames.
Sécurité : liste blanche de commandes, relecture de chaque réglage, sauvegarde des réglages d'origine, alertes température / batterie / tension.

### Loi et sécurité
Pour usage sur **terrain privé**. Sur la voie publique en France, les trottinettes électriques sont limitées à **25 km/h**. Chaque nouveau réglage se teste **à l'arrêt, roue arrière levée**.

---

## For developers / Pour les développeurs

```
app/        the PWA (HTML/CSS/JS, no build) — protocol.js = frame codec, control.js = settings logic
tests/      unit tests with real iX4 frames → npm test
outils/     sonde.py (read-only BLE probe from a PC, Python + bleak), hci.py (Android HCI log reader)
PROTOCOL.md everything known about the protocol
```

Run locally: `python -m http.server 8080 -d app` → http://localhost:8080 in Chrome (a **simulation** mode is in the *Infos* tab).
Every push to `main` runs the tests and publishes to GitHub Pages.

Contributions, bug reports and captures from other models are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). Version history: [CHANGELOG.md](CHANGELOG.md).

## Credits
Starting points (different protocols, but great references):
[vindeckyy/kcq-scooter-ble](https://github.com/vindeckyy/kcq-scooter-ble) (MIT) ·
[Wadjinny/iscooter-i10max-ble](https://github.com/Wadjinny/iscooter-i10max-ble).

Not affiliated with iScooter. *iScooter* is a trademark of its owner.
