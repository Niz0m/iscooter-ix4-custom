# Capture BLE : bridage / débridage fait sur la trottinette (2026-12-12)

> Rappel : en France, les EDPM sont limités à 25 km/h sur la voie publique.

## Conditions

- PC Windows, Python + bleak, script `outils/capture.py` : **lecture seule**. Abonnement à `ff61` uniquement,
  aucune trame envoyée (pas même le battement de cœur `10`).
- Manipulation faite **sur la trottinette** (boutons / frein), pas avec l'app.
- Capture brute : `captures/bridage-20261212.txt` (604 trames, 13:40:45 → 13:43:49), repères :
  `captures/bridage-20261212-reperes.txt`. Dossier `captures/` non publié (`.gitignore`).
- Repères annoncés (corrigés par l'utilisateur) : **débridage 13:41:55**, **bridage 13:42:57**, fin 13:43:49.
  Les messages arrivent quelques secondes après le geste : la télémétrie fait foi pour l'heure exacte.

## Ce que la capture prouve ✅

1. **Aucune trame nouvelle.** Seulement les rapports `20` et `21` (TYPE `03`, LEN `12`), ~3,3/s chacun.
   Pas d'autre CMD, pas de longueur différente, pas de trame spéciale au moment du bridage.
2. **Checksum inchangé.** 604/604 trames valides avec la règle connue (CRC-16/Modbus sans les 2 derniers
   octets de données). Rien de particulier pendant le bridage.
3. **Le bridage = l'octet 12 du rapport `20`** (vitesse max réglée, le même que CMD `36` modifie) :

   | Heure | Octet 12 | Octet 15 (mode) | Événement |
   |---|---|---|---|
   | 13:40:45 | `19` = 25 km/h | `03` Sport | départ (bridé) |
   | 13:41:25 | 25 | `03`→`00` Marche | pendant la manipulation |
   | **13:42:01** | **`19`→`2D` = 45 km/h** | `00` | **débridage** (3 s après un appui frein) |
   | 13:42:14 | 45 | `00`→`01`→`02` Race | changement de mode au bouton |
   | **13:42:42** | **`2D`→`19` = 25 km/h** | **`02`→`00` Marche** | **bridage** (10 s après un appui frein) |
   | 13:43:49 | 25 | `00` | fin |

4. **Au bridage, le mode est forcé à Marche (0)** dans la même trame que vmax 45 → 25.
   Au débridage, le mode ne change pas (reste Marche).
5. **Frein** (octet 6, bit `0x08`) : 9 appuis entre 13:41:13 et 13:42:33, dont un juste avant chaque changement
   d'octet 12. Cohérent avec une procédure frein + boutons sur la trottinette.
6. **Débridé, la roue levée atteint 34,2 km/h en Race** (octets 9 + 13 = `0x156`, 13:42:19), sous le plafond
   Race de 35 km/h. Rapport `21` : puissance jusqu'à 100,8 W (octets 5-6), courant jusqu'à 2,00 A (octets 9-10).
7. **Rien d'autre ne bouge** : octets 10, 11, 14, 16 (régulateur, démarrage avec élan) et 17-22 (versions, région
   `EU`, fournisseurs) restent identiques. Octet 8 (batterie) oscille 69-72 %, octet 7-8 de `21` (tension)
   50,0-50,4 V : bruit normal.

## Comparaison avec `PROTOCOL.md`

| Point | PROTOCOL.md | Capture |
|---|---|---|
| Format, CRC, CMD `20`/`21` | décrits | **confirmés**, rien de nouveau |
| Octet 12 = vitesse max réglée | suit CMD 36 (app) | **suit aussi le bridage fait sur la trottinette** (25 ↔ 45) |
| Octet 15 bits 0-1 = mode | ✅ | confirmé ; **forcé à 0 au bridage** (nouveau) |
| Octet 6 bit 3 = frein | ✅ | confirmé |
| Plafond Race 35 | mesuré | 34,2 km/h atteint, cohérent |

## Hypothèses (non prouvées) ❓

- Le bridage physique écrit **le même registre** que CMD `36` : probable (même octet 12, mêmes valeurs 25/45),
  mais la capture ne montre que le résultat, pas le registre interne.
- Une app qui envoie CMD `36` = 45 pourrait annuler le bridage physique : **non testé** (aucune écriture faite).
- Les bornes de vitesse (CMD `62`, `0f 2d` = 15-45) changent peut-être une fois bridé : **non lu**
  (une lecture demande d'envoyer une trame, interdit ici).
- Le passage Sport → Marche à 13:41:25 fait sans doute partie de la procédure (entrée dans un menu ?), à confirmer.
- Le comportement de Race / Éco **une fois bridé** n'a pas été testé roue levée.

## Pour aller plus loin (si besoin)

- Refaire un 2e cycle en annonçant chaque geste au moment exact, pour confirmer la reproductibilité.
- Tester en roulant (roue levée) les plafonds de chaque mode à l'état bridé.
