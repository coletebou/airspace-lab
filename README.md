# Airspace Lab

An interactive 3D training model for understanding the structure of U.S. terminal airspace.

![Airspace Lab showing a Class B wedding-cake model](docs/airspace-lab.png)

## What It Includes

- Class B, C, and D terminal-airspace scenarios
- A conceptual Class A through G comparison
- Orbit, profile, and chart camera views
- Aircraft position probe with floor, ceiling, and entry guidance
- Altitude cut plane and independently toggled visual layers
- Randomized knowledge checks with score tracking
- Responsive desktop and mobile layouts

## Run Locally

Requires Node.js 22.22.2+ or 24.15+ and npm 12 (`npm install -g npm@12`; Node does not bundle it yet, and an older
npm stops with `EBADDEVENGINES`).

```bash
npm install
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`.

## Validate

```bash
npm test
npm run build
```

## Technology

Airspace Lab is a dependency-light Vite application built with Three.js and plain JavaScript. Scenario data, point classification, interface state, and 3D rendering are kept in separate modules.

## Training Disclaimer

This is a simplified training model, not a navigation chart. Airspace dimensions vary by location. Always use current FAA charts, NOTAMs, ATC instructions, and instructor guidance for flight planning and operations.

Reference material:

- [FAA AIM Chapter 3: Airspace](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap_3.html)
- [Pilot's Handbook of Aeronautical Knowledge, Chapter 15](https://www.faa.gov/sites/faa.gov/files/17_phak_ch15.pdf)
