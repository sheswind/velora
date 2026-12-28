# VÉLORA — the living sky

Cinematic flight intelligence: 3D Living Earth, immersive flight view, Flight Cinema, Journey Replay and airport boards.

## Run it
```bash
npm install
npm run dev        # http://localhost:3000
```
No keys are required. Node 20.9 or newer.

## Put it online (works from a phone)
1. Upload this folder to a new GitHub repository.
2. At vercel.com choose **Add New → Project**, import the repository and press **Deploy**.
3. Optional keys: Project → Settings → Environment Variables, then redeploy.

## Credentials (all optional, server-side only)
| Variable | Where | What it adds |
|---|---|---|
| `OPENSKY_CLIENT_ID`, `OPENSKY_CLIENT_SECRET` | opensky-network.org → Account → API client | Worldwide snapshot, completed flights, recorded tracks |
| `AERODATABOX_APIMARKET_KEY` | API.market → AeroDataBox | Scheduled boards with gates and delays |
| `AERODATABOX_RAPIDAPI_KEY` | RapidAPI → AeroDataBox | Same, if you subscribe through RapidAPI instead |

Put them in `.env.local` locally. Never prefix them with `NEXT_PUBLIC_`.

**OpenSky and hosting:** OpenSky may block cloud providers, including the ones Vercel runs on. If it does, the app falls back to the community feeds, and completed-flight history and recorded tracks are unavailable. Running on a home computer avoids this.

## Data, and what is estimated
| Data | Source |
|---|---|
| Live positions | adsb.lol, then airplanes.live; OpenSky for the global view when keyed |
| Routes, airframes | adsbdb (filed per callsign, can be out of date; implausible ones are hidden) |
| Weather | aviationweather.gov METAR |
| "On time" / "Delayed", departure times | AeroDataBox only; without a key the status shows the flight phase |
| Outside temperature | The aircraft's report, otherwise a standard-atmosphere value labelled "typical" |
| Airports | OurAirports (`npm run data:airports` to refresh) |

- ETA, time remaining and progress are computed from great-circle distance and ground speed.
- Markers are advanced from their last report for at most 60 seconds, then held.
- Without OpenSky the globe covers 32 busy regions, filled in over the first few polls, and says so.
- Without AeroDataBox, airport boards show only observed aircraft, and say so.
- Simulation mode is off by default, labelled on screen, and never mixed with live data.
- 3D models for A320, A350, A380, B737 and B787 families are by amvlab (CC BY 4.0, see `public/models/CREDITS.txt`).
- Cinema is a 3D visualisation. Other aircraft types use a generic twin-jet; clouds and terrain detail are illustrative.

## Architecture
```
Browser ── /api/* ── cache + request coalescing + per-host throttle ── providers
  │
  ├─ lib/client/globe.ts    instanced aircraft, day/night shader
  ├─ lib/client/cinema.ts   external-camera flight scene
  └─ localStorage           follows, preferences, recordings
src/lib/server/providers.ts is the only file that knows provider formats.
```
Cache and rate limits are in memory (per server instance). Use a shared store for heavy traffic.

## Before you go public
airplanes.live and OpenSky are for non-commercial use. adsb.lol data is ODbL (keep the attribution). Check each provider's current terms. Not for navigation.

## Verification status
Type check and production build pass. Screens were exercised against a local stand-in that imitates the provider formats. **The real provider APIs, including AeroDataBox, have not been called from this code yet.**
