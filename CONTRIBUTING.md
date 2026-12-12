# Contributing

Thanks for your interest! Bug reports, captures from other iScooter models and improvements are welcome.
*Les contributions en français sont les bienvenues aussi.*

## Run it locally

```bash
npm install          # dev tools only (ESLint); the app itself has no dependency
npm start            # local server without browser cache → http://localhost:8080
npm test             # unit tests with real iX4 frames (Node 20+)
npm run lint         # real errors only (unknown variable, unused import…)
npm run coverage     # tests + coverage thresholds (same as CI)
```

*More → Simulation* has a **demo** mode (also `?demo=1`), so you can work on the UI without a scooter.

## Ground rules

1. **Safety first.** A new command is only added after it has been seen in the official app's traffic (HCI log) and tested **standing still, rear wheel lifted**. No blind fuzzing.
2. Every command goes through the whitelist in `app/protocol.js` and is **read back** from the scooter (`app/control.js`). Add a unit test with the real frame bytes.
3. No build step, no dependencies in the app: plain HTML / CSS / JS modules.
4. Keep `PROTOCOL.md` in sync with what you discover, and mark guesses as guesses.

## Sharing captures

Use *More → Advanced tools → Record frames* in the app, then attach the `.txt` file to an issue with what you did and when.
**Do not** attach a full Android bug report: it contains personal data.

## Pull requests

- One topic per pull request, with a short description of what you tested and how.
- `npm run lint` and `npm run coverage` must pass (CI also runs Lighthouse, a link check and a secret scan).
- Code layout: `app/app.js` only wires the modules; Bluetooth is in `ble.js` (connection) and `link.js`, writes only through `control.js`.
- Every visible text goes in **both** `app/locales/fr.json` and `app/locales/en.json` (a test checks it).
- Security issues: see [SECURITY.md](SECURITY.md), not a public issue.
