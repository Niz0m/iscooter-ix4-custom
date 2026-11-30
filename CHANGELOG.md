# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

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

[1.0.0]: https://github.com/Niz0m/iscooter-ix4-custom/releases/tag/v1.0.0
