# VLD Engine — Product Requirements Document

## Original Problem Statement
Build "VLD Engine" (ex "VLD Hub"): a dark, neon-cockpit atmospheric monitoring &
planning web dashboard for Very Long Distance (VLD) photography (capturing peaks
hundreds of km away, e.g. Pyrénées from Massif du Pilat, Monte Cinto from Ventoux).
UI: deep-dark cockpit/HUD, neon cyan + magenta accents, landscape dashboard.
Engine: geodesic + astronomical calculations (Meeus, orthodromic azimuth,
refraction, visibility, Koschmieder extinction, atmospheric scoring). Modules:
Navbar (logo, profile, notifications, tabs), Créateur de spot, Solar VLD, etc.

## User Choices (this build)
- Stack: React + FastAPI + MongoDB
- Data: real Open-Meteo API + real astro/geodesic engine
- Scope v1: Accueil (Home) + Prévisions
- Persistence: accounts + server storage (Emergent-managed Google Auth)
- Design: follow reference screenshots exactly (neon cyan/magenta cockpit)
- CRITICAL: preserve the existing calculation engine (Koschmieder, AOD, refraction
  κ, scoring barème) — visual/UX overhaul only.

## Architecture
- Frontend React (CRA + craco), Tailwind, Recharts, lucide-react.
  - Engine ported faithfully from artifact into `src/engine/vldEngine.js`
    (scoreDay, getV2FinalScore→V1 fallback, fetchSpot Open-Meteo, solarElevation,
    Koschmieder, refraction κ ERA5/Bislin, orthodromic azimuth). No formulas changed.
  - Contexts: AuthContext (Emergent OAuth), ForecastContext (loads spots, runs engine).
  - HUD primitives in `components/hud.jsx` (Panel, Gauge, ScoreBadge, MiniGauge, Logo).
- Backend FastAPI: Emergent Google Auth (/api/auth/session|me|logout, cookie+bearer),
  per-user Spots CRUD (/api/spots), Journal (/api/journal). MongoDB.
  New users auto-seeded with 6 default VLD spots.

## Personas
- VLD photographer / atmospheric-observation enthusiast planning long-range shots.

## Implemented (2026-06)
- Emergent Google Auth end-to-end (login, callback, protected routes, logout).
- Home dashboard: Weekly Hunt hero, circular VLD Score gauge, atmospheric conditions,
  7-day visibility sparkline, community ranking, scoring breakdown, journal.
- Prévisions: weekly spot-scores table with color-coded neon badges (7 days),
  time-window selector, spot search, weather overview, visibility gauges (AOD,
  Koschmieder clarity, dew-point spread, refraction κ), spot finder.
- Real Open-Meteo forecast + air-quality fetch per spot, engine scoring /100.
- Tested: backend 100%, frontend 100% (iteration_1).

## Backlog (P1/P2)
- P1: Créateur de spot (geodesic azimuth/distance calc, DMS converter, save spot).
- P1: Solar VLD planner (Leaflet map + annual time slider + Target Hunt + alignment table).
- P2: Carte (Leaflet spot map), Analyse (refraction/curvature profiles), Communauté.
- P2: IR score mode toggle, historical mode (past_days), email alerts, i18n EN/ES/AR.

## Next Tasks
- Build Créateur de spot with live distance/azimuth from engine + save to /api/spots.
- Build Solar VLD module (Leaflet + solar geometry annual scan).

## V2 Engine Port (2026-06) — DONE
- Ported full VLD_ENGINE_V2 synthesis into vldEngine.js (formulas unchanged):
  wrapLegacyResult, computeWeightedSynthesisV2 (atmosphere .30/cloud .18/refraction .15/
  solar .15 renormalized; resolutionEffective .22 excluded), computeAtmosphereSubscoreV2,
  computeCloudPathV2 (VLD_CLOUD_HIGH_DIFFUSE_FACTOR), computeSolarGeometrySubscoreV2
  (solarVeilPenalty), calcIPR (fracRefraction, K floor -0.05), computeMirageRegimeV2,
  computeHardEliminatorsV2 (continuous caps), computeRegimeBonusV2, computeAodEffectiveV2,
  computeSpectralTransmissionV2, buildSightline + piecewise AOD/dust.
- v2.score.final (synthesis) = displayed score; V1 fallback only. Cache bumped vld_cache_v2_.
- 6 fixes: (a) dist_km+azimut recomputed from coords; (b) "Classement de mes spots";
  (c) "Score 7j /100"; (d) AOD null → "AOD indispo."; (e) test notes purged;
  (f) pillars = real V2 subscores (Air/Nuages/Réfraction).
- Verified via screenshots (desktop + landscape); not run through testing_agent this round.
