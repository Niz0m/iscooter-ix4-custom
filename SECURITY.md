# Security / Sécurité

## Report a vulnerability / Signaler une faille

Please **do not open a public issue**. Use GitHub's private report instead:
**[Report a vulnerability](https://github.com/Niz0m/iscooter-ix4-custom/security/advisories/new)** (tab *Security → Report a vulnerability*).

*Merci de **ne pas** ouvrir de ticket public : utilise le signalement privé de GitHub (lien ci-dessus).*

Please give the app version (*More → About*), the browser and the steps to reproduce.

## What counts / Ce qui compte

Highest priority, because they can affect a rider:

1. **Any way to make the app send a Bluetooth command that is not in the whitelist** (`CMD` in `app/protocol.js`, documented in `PROTOCOL.md`), or a whitelisted command with a value outside its documented range.
2. Any way to **lift the 25 km/h limitation** (police mode) without the rider asking for it, or to skip the read-back check in `app/control.js`.
3. Code injection in the page (XSS), for example through an imported backup file or a profile name.
4. Any data leaving the phone without the rider's action. By design the app has no account, no tracker and no server: trips, settings and GPS traces stay on the phone. The only network call is the optional weather lookup (Open-Meteo), with the position rounded to about 1 km.

## Supported versions / Versions suivies

Only the latest version published on GitHub Pages is supported. The app updates itself (see *Update mechanism* in the README).
