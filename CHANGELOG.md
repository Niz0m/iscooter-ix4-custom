# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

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

### Changed
- New interface: bottom navigation, labelled buttons, help “?” on every complex reading, two-tap destructive actions, light theme, 48 px+ targets.
- Service worker: versioned precache, cache-first assets, stale-while-revalidate HTML, update only at a safe moment.
- Tyre target raised from 2.5 bar / 36 psi to 2.8–3.1 bar / 40–45 psi (standard); low-battery alert default 15 % → 20 %.
- Demo values made realistic (odometer 842 km instead of 666 km, 13S voltage curve, 0–45 km/h in 11 s).
- Pages build minifies JS/CSS with esbuild.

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
