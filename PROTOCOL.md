<!-- iScooter iX4 Bluetooth BLE protocol reverse engineering: GATT ff60 ff61 ff62, CRC-16 Modbus, speed limit, riding modes, iScooter Club app -->
# Protocole BLE iScooter iX4 / iScooter iX4 Bluetooth protocol

> English summary: see the [README](README.md#protocol-in-one-minute). This document is in French; byte tables are language-neutral.

> L'iX4 n'utilise **ni** le protocole KCQ **ni** celui du i10 Max. C'est un 3e protocole.
> ✅ = vu sur ta trottinette (sonde PC + journal HCI de l'app officielle, 2026-11-30).
> ❓ = hypothèse. Sources : `captures/sonde_1.txt`, `captures/sonde_2.txt`, `captures/hci_att.txt`.

## 1. Identification ✅

| Élément | Valeur |
|---|---|
| Nom BLE | `ix4` |
| Adresse | `XX:XX:XX:XX:XX:XX (la tienne)` |
| Pub fabricant | id `0x3D6E` + 4 octets d'adresse + ASCII `:scoot-1` |
| Appairage / chiffrement / mot de passe | **aucun** (ni pour lire, ni pour écrire : l'app n'envoie aucun code) |
| Package app « iScooter Club » | inconnu (pas nécessaire : le journal HCI suffit) |

## 2. Carte GATT ✅

| Service | Car. | Handle | Propriétés | Rôle |
|---|---|---|---|---|
| `ff60` | `ff61` | 0x0015 (CCCD 0x0016) | notify | trames trottinette → téléphone |
| `ff60` | `ff62` | 0x0018 | write, write-no-resp | **commandes** (l'app utilise write-no-resp) |
| `ff60` | `ff63` | 0x001a | write-no-resp | jamais utilisée par l'app |
| `ff20` | `ff21`, `ff22` | | read (vides) | jamais utilisées |

Séquence de l'app : MTU 255 → découverte → abonnement `ff61` → commandes.

## 3. Format de trame ✅

```
1A A1 | CMD | TYPE | LEN | DONNÉES (LEN octets) | CRC lo | CRC hi | 1F F1
```

| TYPE | Sens | Signification |
|---|---|---|
| `01` | → | lecture (LEN = 0) |
| `02` | → | écriture |
| `03` | ← | rapport périodique (télémétrie) |
| `04` | ← | réponse à une lecture |
| `05` | ← | accusé d'écriture (souvent LEN = 0) |

**CRC-16/Modbus** (poly 0xA001, init 0xFFFF), petit-boutiste.
- Téléphone → trottinette : CRC sur `CMD … fin des DONNÉES`. Vérifié sur toutes les commandes.
- Trottinette → téléphone : CRC sur tout **sauf les 2 derniers octets avant le CRC** (bug du firmware, constant).
  Le décodeur doit accepter cette règle, pas la « corriger ».

Exemple : `1A A1 36 02 01 2D 6F E1 1F F1` = écrire vitesse max 45 km/h.

## 4. Commandes ✅ (relevées dans l'app officielle, heures = tes notes)

| CMD | Données | Effet | Preuve |
|---|---|---|---|
| `10` | lecture | **battement de cœur**, envoyé chaque seconde par l'app ; réponse `10 05 00` | toute la session |
| `41` | `00` | envoyé à la connexion ; rôle ❓ | 18:49:29 |
| `30` | `01` | envoyé à la connexion ; réponse `30 05 01 01` ; rôle ❓ (« app connectée » ?) | 18:49:29 |
| `61` | lecture | **numéro de série** ✅ (APK : branche `0x61` → `snReadConvert` → `BleDataFac.getSn()`). Réponse 10 octets, jamais publiée en clair : masquer avant tout partage | 18:49:29, APK 1.0.20 |
| `62` | lecture | **bornes de vitesse** ✅ : `0f 2d` → `SpeedLimitDto(minSpeed=15, maxSpeed=45)` (1er octet = min, 2e = max) ; = plage 15-45 km/h de l'app. **Bridée (bridage physique) : `06 19` = 6-25** | 18:49:29, capture 2026-12-01, APK 1.0.20 |
| `63` | lecture | **réglages d'éclairage** (format générique APK : `LightDto(lightMode, colorNum, brightness, lightData)`). Sur cet iX4 : ACK vide `TYPE 05, LEN 00`, **aucune donnée observée** | 18:49:38, capture 2026-12-01 |
| `36` | `vmax` (1 o, km/h) | **vitesse max** : `2D` = 45, `0F` = 15 → relu en télémétrie | 18:49:48, 18:50:22 |
| `38` | `05 03` / `00 03` | **régulateur** ON / OFF (`05` = délai en s ❓, `03` ❓) | 18:50:46, 18:51:10 |
| `39` | `01 00` / `00 00` | **démarrage avec élan** ON / OFF (`00` = démarrage à zéro) | 18:51:32, 18:51:50 |
| `35` | `mode 00` | **mode** : `00` marche, `01` éco, `02` équilibré, `03` sport | 18:51:56 → 18:52:42 |
| `33` | `00 FA 00 00 00 00` / six `00` | **phare** ON / OFF (`FA` = 250 : luminosité ❓) | 18:52:52, 18:53:16 |
| `32` | `02` / `00` | **verrou temporaire** / déverrouillage | 18:53:26, 18:53:44 |

**Une seule vitesse max** (CMD 36), et elle **ne joue qu'en mode Sport** ✅.
Plafonds mesurés roue levée (`captures/trames_plafonds_modes.txt`) :

| Mode | vmax = 45 | vmax = 20 | vmax = 15 |
|---|---|---|---|
| 0 Marche | 15 | — | — |
| 1 Éco | 25 | **25** | — |
| 2 Race (« équilibré » dans l'app) | 35 | **35** | — |
| 3 Sport | 45 | — | 15 (HCI 19:02) |

Accélération roue levée (≈ 0 → 20 km/h) : Sport 1,4 s, Race 1,4 s, Éco/Marche ≈ 2 s.
Courant de pointe roue levée : Sport 2,3 A, Éco 1,0 A → le mode règle aussi la nervosité.

### Liste noire (jamais envoyées par l'app)
- `32` avec une autre valeur que `00`/`02` (ex. `01` = verrou permanent ❓).
- Tout CMD absent du tableau ci-dessus (pas de fuzzing).
- `ff63` (possible canal de mise à jour firmware).

## 5. Télémétrie ✅

Deux rapports périodiques, ~3 Hz chacun, envoyés **sans rien demander**.

### CMD `20` (état), DONNÉES = octets 5…22

| Octet | Champ | Preuve |
|---|---|---|
| 5 | **masque d'éclairage** ✅ (tableau ci-dessous) : `0x18` = phare + feu arrière (app), `0x19` = + ambiance (bouton), `00` = tout éteint | sonde_2 + HCI, APK 1.0.20, capture 2026-12-01 |
| 6 | bit 3 (`0x08`) **frein** ; bit 5 (`0x20`) **verrouillé** | sonde_2, HCI 18:53:27 |
| 8 | **batterie %** | |
| 9 + 13 | **vitesse** ×0,1 km/h : octet bas en **9**, octet haut en **13** (0x1C2 = 45,0 km/h = écran trottinette) | capture `trames-ix4-…18-31-14`, tests |
| 10 | varie avec la gâchette (1b → c0 → 2e → 00), **pas la vitesse** ❓ (cause du « 3155 km/h ») ; nul gâchette à fond, non nul en gâchette partielle (capture 2026-12-12) | idem |
| 12 | **vitesse max réglée** (km/h) : 25 → 45 → 15 suit CMD 36 ; suit aussi le **bridage fait sur la trottinette** (25 ↔ 45) | HCI, capture 2026-12-12 |
| 15 | bits 0-1 **mode** (0 marche…3 sport) ; bit 3 (`0x08`) ≈ 1,2 s à chaque appui sur **M** (km/h ↔ mile) ❓ ; bit 4 (`0x10`) verrou ; forcé à 0 au bridage physique | HCI, tests, capture 2026-12-12 |
| 16 | bit 6 (`0x40`) **régulateur** ; bit 7 (`0x80`) **démarrage avec élan** | HCI, tests |
| 17 | `0x20` = **version communication** `1.00` ✅ | APK + écran Détails de l'app |
| 18 | `0x20` = **version tableau de bord** `1.00` ✅ | idem |
| 19 | `0x20` = **version contrôleur** `1.00` ✅ | idem |
| 20 | `0x02` = **région** `EU` ✅ | idem |
| 21 | `0x03` = **fournisseur tableau de bord** `XF03` ✅ → `XF03.EU.1.00` | idem |
| 22 | `0x0d` = **fournisseur contrôleur** `XF13` ✅ → `XF13.EU.1.00` | idem |

**Octet 5 : masque d'éclairage** (constructeur APK exact : `Meter1CarLight1Dto(moodLighting, rightLighting, leftLighting, rearLight, largeLight)`) :

| Bit | Nom APK | Sens | Champ `decodeReport` |
|---:|---|---|---|
| `0x01` | `moodLighting` | éclairage d'ambiance | `moodLight` |
| `0x02` | `rightLighting` | clignotant (côté à confirmer ⚠️) | `rightIndicatorRaw` |
| `0x04` | `leftLighting` | clignotant (côté à confirmer ⚠️) | `leftIndicatorRaw` |
| `0x08` | `rearLight` | feu arrière | `rearLight` |
| `0x10` | `largeLight` | **phare avant** | `light` |

Avant correction, `light` valait `octet 5 ≠ 0` : un clignotant seul faisait croire le phare allumé. `light` teste maintenant le bit `0x10`.

### CMD `21` (moteur / batterie)

| Octet | Champ | Preuve |
|---|---|---|
| 5-6 | **puissance** LE ×0,1 W (cf = 20,7 W ; 9b = 15,5 W ; 67 = 10,3 W) = tension × courant ✓ | sonde_2, calcul |
| 7-8 | **tension** LE /100 (5190 = 51,9 V) | app : 51,9 V ✅ |
| 9-10 | **courant** LE ×0,01 A (28 = 0,40 A ; 1e = 0,30 A ; 14 = 0,20 A) | app : 0,3 A à 14 km/h roue levée ✅ |
| 13-14 | **odomètre total** LE en **km entiers** (`9a 02` = 666) | app : 666,00 km ✅ |
| 19 | **température moteur** °C (`19` = 25) | app : 25 °C ✅ |
| 20 | `0f` = 15 constant ❓ (temp. contrôleur ?) | |
| 11-12 | **trajet** LE ×0,1 km (3 → 5 pendant ~120 m roue levée ; 0 → 1 après ≈ 99 m) | capture haute vitesse + 2026-12-12 ✅ |

Infos app (écran Détails) : contrôleur `XF13.EU.1.00`, tableau de bord `XF03.EU.1.00`,
version communication `1.00`. La réponse à CMD 61 est le numéro de série (commence par `45 55` = « EU ») : masqué dans les fichiers publics.
Vitesse : l'app affiche 15 km/h quand la trame dit `0x96` = 150 → ×0,1 km/h ✅.
Avec vmax = 15, la roue levée plafonne à 15 km/h → **CMD 36 est bien appliquée** ✅.
La vitesse est donc **toujours en km/h** dans la trame, quel que soit l'affichage choisi ; l'app convertit en mph à l'écran seulement (÷ 1,609344).

**Cadence** ✅ : la trottinette pousse ~3 trames `20` (vitesse) par seconde en notification, sans qu'on les demande
(intervalle ~330 ms, journal HCI). L'app horodate chaque trame à la réception (`performance.now()`) : c'est la base
du chrono 0 → 45 km/h (README, « Sources & calculs »). Aucun polling n'est nécessaire ; le seul envoi périodique est
le battement de cœur `10` (1/s), comme l'app officielle.

> EN: speed is always km/h ×0.1 in the frame (the app converts to mph for display only). The scooter pushes ~3 speed
> frames per second; each frame is timestamped on arrival and feeds the 0-45 km/h timer. No polling, only the 1 Hz heartbeat.

### À confirmer ⚠️ : clignotant gauche / droite

Capture passive 2026-12-01 (un seul essai par côté, clignotants actionnés à la main, aucune écriture) :
gauche annoncé → `0x02`, retour `0x00`, droite annoncé → `0x04`. **Refait 2 fois le 2026-12-12 : même résultat**
(3 essais concordants ; reste l'hypothèse que l'ordre annoncé a été suivi). Les noms de l'APK disent l'inverse
(`0x02 = rightLighting`, `0x04 = leftLighting`). Causes possibles : noms APK inversés, point de vue du véhicule,
câblage, ou ordre de l'essai. **Les champs gardent le suffixe `Raw` et l'interface n'affiche ni « gauche » ni « droite »**
tant que plusieurs captures répétées ne tranchent pas.

### Profil officiel iX4 (API de l'app, lecture seule)

`POST /app-api/devices/queryFunc` avec `bluetoothName=ix4` renvoie exactement six fonctions :
`cruise_control`, `zero_start`, `driving_mode` (0 marche, 1 économie, 2 équilibré, 3 sport), `gear_speed`,
`switching_lights`, `bluetooth_disconnect_lock`.
Absents : klaxon, commande de clignotants, récupération d'énergie, moteur simple/double, éclairage d'ambiance réglable,
et toute mise à jour firmware (`bms_firmware_upgrade`, `controller_firmware_upgrade`, `instrument_firmware_upgrade`) —
cohérent avec l'absence de ligne « mise à jour » dans l'app. **Aucune commande klaxon, clignotant ou firmware n'est donc
ajoutée** ; la liste blanche (`CMD`) est inchangée.

Sources : app Android iScooter Club 1.0.20 analysée statiquement (APK SHA-256
`da018328b357f35e70a915ddce68bbb9a0b0495cf41bfd9c70236298eac41b6f`), capture BLE passive 2026-12-01 (lectures `61`-`63`
et télémétrie uniquement), écran Détails de l'app officielle.

### Bridage fait sur la trottinette ✅ (capture passive 2026-12-12, `docs/capture-bridage.md`)

Manipulation frein + boutons, sans app. **Aucune trame nouvelle** (seulement `20` et `21`), CRC habituel.
Lecture `62` bridée : `06 19` (**6-25 km/h**, contre 15-45). Plafonds roue levée bridée : Marche 6, Éco 10, Race 15,
Sport 25 km/h (débridée : 15/25/35/45).
Seuls changements de télémétrie : octet 12 `19` → `2D` au débridage (25 → 45 km/h) ; `2D` → `19` au bridage, **avec le mode forcé
à Marche** (octet 15 → 0) dans la même trame. Chaque changement suit un appui frein (octet 6 `0x08`).
❓ Même registre que CMD 36 ? Probable, non prouvé : une écriture `36` = 45 pourrait annuler ce bridage (non testé).

## 6. Réglable / lisible / impossible

| Paramètre | BLE écriture | BLE lecture | Remarque |
|---|---|---|---|
| Vitesse max (1-45 km/h) | ✅ CMD 36 | ✅ | une seule valeur |
| Mode (4) | ✅ CMD 35 | ✅ | |
| Régulateur | ✅ CMD 38 | ✅ | |
| Démarrage à zéro / avec élan | ✅ CMD 39 | ✅ | |
| Phare | ✅ CMD 33 | ✅ | bit `0x10` de l'octet 5 |
| Feu arrière, ambiance, clignotants | ❌ (absent du profil officiel) | ✅ | octet 5, côté des clignotants à confirmer |
| N° de série, bornes de vitesse | — | ✅ CMD 61 / 62 | série à masquer |
| Versions matériel (XF03/XF13, EU, 1.00) | — | ✅ | octets 17-22 du rapport `20` |
| Verrou | ✅ CMD 32 | ✅ | |
| Vitesse, batterie %, tension, frein | — | ✅ | tension réelle |
| Courant / puissance | — | ✅ | 0,01 A / 0,1 W |
| Température moteur | — | ✅ | °C |
| Odomètre total | — | ✅ | km entiers |
| Trajet / temps de trajet | — | ❓ | trajet à trouver en roulant ; temps : calculé par l'app |
| Courant max, rampe d'accélération, freinage régén. | ❌ rien vu dans l'app | | demanderait l'APK ou le contrôleur |

## Annexe — protocoles écartés

- **KCQ** (`fff0`/`fff6`/`fff7`, `AA CC … EE`) : absent sur l'iX4.
- **i10 Max** (`6d581e70-…`, auth `+PM?`/`CODE=`) : absent sur l'iX4.
