/*
 * VLD Engine — moteur de calculs géodésiques & atmosphériques.
 * Porté FIDÈLEMENT depuis l'application VLD Hub d'origine (aucune formule ni
 * seuil modifié). Seules les dépendances DOM (bannières, getElementById) ont
 * été retirées ; toute la logique de calcul et les appels Open-Meteo sont
 * conservés à l'identique.
 */

/* ── i18n minimal (verdicts / labels utilisés par le scoring) ── */
const I18N_FR = {
  'legend.verdict': 'Verdict',
  'verdict.favorable': '✅ Favorable',
  'verdict.mediocre': '🟠 Médiocre',
  'verdict.mauvais': '🔴 Mauvais',
  'crit.cloud_low': 'Nuages bas',
  'crit.cloud_mid': 'Nuages moy.',
  'crit.cloud_high': 'Nuages hauts',
  'crit.rh': 'Humidité',
  'crit.slp': 'Pression SLP',
  'crit.wind': 'Vent',
  'crit.vis_mid.corse': 'Vis. mer centrale',
  'crit.vis_mid.marin': 'Vis. maritime',
  'crit.vis_mid.default': 'Vis. mi-trajet',
  'crit.precip': 'Précipitations',
  'crit.dust': 'Dust',
  'cv.limite': '⚠️ Limite',
  'cv.ok': '✅ OK',
  'cv.humide': '⚠️ Humide',
  'cv.sec': '✅ Sec',
  'cv.anticyc': '⭐ Anticyc.',
  'cv.correct': '✅ Correct',
  'cv.mistral_fort': '❌ ÉLIM Mistral fort',
  'cv.mistral_ideal': '⭐ Mistral idéal',
  'cv.calme': '⚠️ Calme',
  'cv.fort': '⚠️ Fort',
  'cv.reduite': '⚠️ Réduite',
  'cv.dust_clair': 'Clair',
  'cv.dust_voile': 'Voile partiel',
};
export function t(key) { return I18N_FR[key] ?? key; }

/* ═══════════════ GÉODÉSIE / COURBURE ═══════════════ */
export const R_EARTH = 6371000;
export function R_eff(k) { return R_EARTH / (1 - k); }
export function hiddenByEarth(d_m) { return (d_m * d_m) / (2 * R_EARTH); }
export function hiddenWithRefraction(d_m, k) { return (d_m * d_m) / (2 * R_eff(k)); }
export function liftFromK(k, d_m) { return hiddenByEarth(d_m) - hiddenWithRefraction(d_m, k); }

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bearingDeg(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180, toDeg = (r) => (r * 180) / Math.PI;
  const p1 = toRad(lat1), p2 = toRad(lat2), dl = toRad(lon2 - lon1);
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function greatCircleInterp(lat1, lon1, lat2, lon2, f) {
  const toRad = (d) => (d * Math.PI) / 180, toDeg = (r) => (r * 180) / Math.PI;
  const p1 = toRad(lat1), l1 = toRad(lon1), p2 = toRad(lat2), l2 = toRad(lon2);
  const dsig = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
  if (dsig === 0) return { lat: lat1, lon: lon1 };
  const A = Math.sin((1 - f) * dsig) / Math.sin(dsig);
  const B = Math.sin(f * dsig) / Math.sin(dsig);
  const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
  const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
  const z = A * Math.sin(p1) + B * Math.sin(p2);
  return { lat: toDeg(Math.atan2(z, Math.sqrt(x * x + y * y))), lon: toDeg(Math.atan2(y, x)) };
}

const VLD_MID_STEP_KM = 100;
function computeMidPointCount(distanceKm, stepKm) {
  const step = stepKm || VLD_MID_STEP_KM;
  if (!distanceKm || distanceKm <= 0) return 1;
  return 1 + Math.floor(distanceKm / step);
}
export function generateMidPoints(obsLat, obsLon, tgtLat, tgtLon, distanceKm, stepKm) {
  const n = computeMidPointCount(distanceKm, stepKm);
  const points = [];
  for (let i = 1; i <= n; i++) {
    const f = i / (n + 1);
    const { lat, lon } = greatCircleInterp(obsLat, obsLon, tgtLat, tgtLon, f);
    points.push({ lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000 });
  }
  return points;
}
function normalizeMidPoints(spot) {
  if (!spot) return [];
  const mid = spot.mid;
  if (Array.isArray(mid)) return mid.filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (mid && Number.isFinite(mid.lat) && Number.isFinite(mid.lon)) return [{ lat: mid.lat, lon: mid.lon }];
  if (spot.obs && spot.tgt && Number.isFinite(spot.obs.lat) && Number.isFinite(spot.tgt.lat)) {
    return generateMidPoints(spot.obs.lat, spot.obs.lon, spot.tgt.lat, spot.tgt.lon, spot.dist_km);
  }
  return [];
}

/* ═══════════════ ASTRONOMIE (élévation solaire — Meeus) ═══════════════ */
export function solarElevation(lat, lon, date) {
  const toRad = (d) => (d * Math.PI) / 180, toDeg = (r) => (r * 180) / Math.PI;
  const JD = date.getTime() / 86400000 + 2440587.5;
  const n = JD - 2451545.0;
  const L = (280.460 + 0.9856474 * n) % 360;
  const g = toRad((357.528 + 0.9856003 * n) % 360);
  const lambda = toRad(L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g));
  const eps = toRad(23.439 - 0.0000004 * n);
  const sinDec = Math.sin(eps) * Math.sin(lambda);
  const dec = Math.asin(sinDec);
  const GMST = (6.697375 + 0.0657098242 * n + (date.getUTCHours() + date.getUTCMinutes() / 60)) % 24;
  const LMST = (GMST + lon / 15) % 24;
  const HA = toRad((LMST - 12) * 15);
  const latR = toRad(lat);
  const sinAlt = Math.sin(latR) * Math.sin(dec) + Math.cos(latR) * Math.cos(dec) * Math.cos(HA);
  return toDeg(Math.asin(sinAlt));
}

/* ═══════════════ HELPERS SCORING ═══════════════ */
function rayAltAtMid(spot) {
  const obsAlt = spot.obs?.alt ?? 0;
  const tgtAlt = spot.tgt?.alt ?? 0;
  return (obsAlt + tgtAlt) / 2;
}

function interpolateRHAtAltitude(d4, dayIdx, targetAlt) {
  if (!d4?.hourly) return null;
  const levels = [1000, 925, 850, 700, 600, 500, 400, 300];
  const hi = dayIdx * 24 + 7;
  const pts = levels.map((P) => {
    const alt = d4.hourly[`geopotential_height_${P}hPa`]?.[hi];
    const rh = d4.hourly[`relative_humidity_${P}hPa`]?.[hi];
    if (alt == null || rh == null || isNaN(alt) || isNaN(rh)) return null;
    return { alt, rh };
  }).filter(Boolean).sort((a, b) => a.alt - b.alt);
  if (pts.length < 2) return null;
  const alt = targetAlt ?? 0;
  if (alt <= pts[0].alt) return pts[0].rh;
  if (alt >= pts[pts.length - 1].alt) return pts[pts.length - 1].rh;
  for (let i = 0; i < pts.length - 1; i++) {
    if (alt >= pts[i].alt && alt <= pts[i + 1].alt) {
      const frac = (alt - pts[i].alt) / (pts[i + 1].alt - pts[i].alt);
      return pts[i].rh + frac * (pts[i + 1].rh - pts[i].rh);
    }
  }
  return null;
}

/* ═══════════════ SCORE DU JOUR (V1 — barème complet) ═══════════════ */
export function scoreDay(spot, h) {
  const items = [];
  let score = 0, maxScore = 0;
  function add(name, val, unit, pts, max, color, verdict) {
    score += pts; maxScore += max;
    items.push({ name, val: Math.round(val * 10) / 10, unit, pts, max, color, verdict, elim: false });
  }

  const rayMidAlt = rayAltAtMid(spot);
  const rayBlocksLow = rayMidAlt < 2000;
  const rayBlocksMid = rayMidAlt < 5500;
  const wLow = rayBlocksLow ? 1.0 : 0.15;
  const wMid = rayBlocksMid ? 1.0 : 0.20;

  // 2. Transparence axe mi-trajet (20 pts)
  (function transparenceAxe() {
    const rhM = h.rh_mid ?? h.rh ?? 80;
    const dust = h.dust ?? 0;
    const pm10 = h.pm10 ?? 0;
    const cape = h.cape ?? 0;
    const spreadM = h.spread_mid ?? h.spread ?? null;
    let penRH;
    if (spreadM !== null) {
      penRH = spreadM > 10 ? 0 : spreadM > 5 ? 2 : spreadM > 2 ? 6 : spreadM > 0 ? 11 : 14;
    } else {
      penRH = rhM < 55 ? 0 : rhM < 65 ? 2 : rhM < 75 ? 5 : rhM < 85 ? 9 : 13;
    }
    const penDust = dust < 20 ? 0 : dust < 80 ? 3 : dust < 200 ? 7 : 12;
    const penPM10 = pm10 < 30 ? 0 : pm10 < 60 ? 2 : pm10 < 100 ? 4 : 7;
    const penCAPE = cape < 200 ? 0 : cape < 500 ? 1 : cape < 1000 ? 3 : 5;
    const totalPen = penRH + penDust + penPM10 + penCAPE;
    const transpPts = Math.max(0, 20 - totalPen);
    const transpColor = transpPts >= 16 ? 'green' : transpPts >= 10 ? 'amber' : 'red';
    let transpVerdict;
    if (transpPts >= 18) transpVerdict = '⭐ Axe limpide';
    else if (transpPts >= 14) transpVerdict = t('cv.ok');
    else if (penDust >= 7) transpVerdict = `❌ Dust ${Math.round(dust)} µg/m³`;
    else if (penRH >= 9) transpVerdict = spreadM !== null ? `⚠️ Brume spread ${spreadM.toFixed(1)}°C` : `⚠️ Brume RH ${Math.round(rhM)}%`;
    else if (penPM10 >= 4) transpVerdict = `⚠️ Haze PM10 ${Math.round(pm10)} µg/m³`;
    else if (penCAPE >= 3) transpVerdict = `⚠️ Convection CAPE ${Math.round(cape)}`;
    else transpVerdict = t('cv.reduite');
    const midLabel = spot.type === 'mediterranee_corse' ? t('crit.vis_mid.corse')
      : spot.type === 'mediterranee_marin' ? t('crit.vis_mid.marin')
      : t('crit.vis_mid.default');
    add(midLabel, transpPts, '/20', transpPts, 20, transpColor, transpVerdict);
    h._transp = transpPts;
  })();

  // 3. Nuages bas
  const lc = h.cloud_low ?? 100;
  const lcBase = lc < 5 ? 20 : lc < 15 ? 15 : lc < 30 ? 8 : lc < 50 ? 3 : 0;
  const lcPts = Math.round(lcBase * wLow);
  const lcMax = Math.round(20 * wLow);
  const lcColor = lc < 15 ? 'green' : lc < 40 ? 'amber' : 'red';
  const lcVerdict = lc < 5 ? '⭐ Dégagé' : lc < 15 ? t('cv.ok') : lc < 40 ? t('cv.limite') : '❌ Couvert';
  add(t('crit.cloud_low'), lc, '%', lcPts, lcMax || 1, lcColor, lcVerdict);

  // 4. Nuages moyens
  const mc = h.cloud_mid ?? 100;
  const mcBase = mc < 5 ? 20 : mc < 20 ? 15 : mc < 40 ? 7 : mc < 60 ? 2 : 0;
  const mcPts = Math.round(mcBase * wMid);
  const mcMax = Math.round(20 * wMid);
  const mcColor = mc < 20 ? 'green' : mc < 50 ? 'amber' : 'red';
  const mcVerdict = mc < 5 ? '⭐ Dégagé' : mc < 20 ? t('cv.ok') : mc < 50 ? t('cv.limite') : '❌ Couvert';
  add(t('crit.cloud_mid'), mc, '%', mcPts, mcMax || 1, mcColor, mcVerdict);

  // 5. Nuages hauts / cirrus (poids scalé distance)
  const dist_km = spot.dist_km ?? 100;
  const wHighDist = Math.min(1.0, 0.3 + 0.7 * Math.min(dist_km / 400, 1));
  const hc = h.cloud_high ?? 100;
  const hcBase = hc < 10 ? 15 : hc < 25 ? 11 : hc < 45 ? 6 : hc < 65 ? 2 : 0;
  const hcPts = Math.round(hcBase * wHighDist);
  const hcMax = Math.round(15 * wHighDist);
  const hcColor = hc < 25 ? 'green' : hc < 50 ? 'amber' : 'red';
  const hcVerdict = hc < 10 ? '⭐ Ciel pur' : hc < 25 ? t('cv.ok') : hc < 50 ? `⚠️ Cirrus (${dist_km}km)` : hc < 70 ? `❌ Voile épais (${dist_km}km)` : '❌ Cirrus dense — axe dégradé';
  add(t('crit.cloud_high'), hc, '%', hcPts, hcMax || 1, hcColor, hcVerdict);

  // 6. Précipitations (15 pts)
  const precip = h.precip ?? 100;
  const precipPts = precip < 5 ? 15 : precip < 20 ? 10 : precip < 40 ? 4 : 0;
  const precipColor = precip < 10 ? 'green' : precip < 30 ? 'amber' : 'red';
  const precipVerdict = precip < 5 ? t('cv.sec') : precip < 20 ? '⚠️ Risque faible' : '❌ Précipitations';
  add(t('crit.precip'), precip, '%', precipPts, 15, precipColor, precipVerdict);

  // 7. Pression (5 pts)
  const slp = h.slp ?? 1000;
  const slpPts = slp >= 1025 ? 5 : slp >= 1018 ? 4 : slp >= 1013 ? 2 : 0;
  const slpColor = slp >= 1018 ? 'green' : slp >= 1010 ? 'amber' : 'red';
  const slpVerdict = slp >= 1025 ? t('cv.anticyc') : slp >= 1013 ? t('cv.correct') : '⚠️ Dépression';
  add(t('crit.slp'), slp, 'hPa', slpPts, 5, slpColor, slpVerdict);

  // 8. Humidité (10 pts)
  const rh = h.rh ?? 100;
  const rhPts = rh < 50 ? 10 : rh < 65 ? 7 : rh < 75 ? 4 : rh < 85 ? 1 : 0;
  const rhColor = rh < 65 ? 'green' : rh < 80 ? 'amber' : 'red';
  const rhVerdict = rh < 50 ? t('cv.sec') : rh < 65 ? t('cv.ok') : rh < 75 ? t('cv.humide') : rh < 85 ? '⚠️ Très humide' : '🔴 Saturation';
  add(t('crit.rh'), rh, '%', rhPts, 10, rhColor, rhVerdict);
  if (rh >= 70 && (h._transp ?? 20) < 12) {
    const rhVisMalus = rh >= 80 ? -8 : -5;
    add('Brume hygro × Axe', rh, '%', rhVisMalus, 0, 'red', `⚠️ RH ${Math.round(rh)}% + axe dégradé (${h._transp ?? '?'}/20)`);
  }

  // 9. Vent (10 pts)
  const wind = h.wind !== null && h.wind !== undefined ? h.wind : null;
  if (wind !== null) {
    const windElim = spot?.criteria?.wind_elim ?? 30;
    const windOk = spot?.criteria?.wind_ok ?? 20;
    const windMin = spot?.criteria?.wind_min ?? 0;
    let windPts, windColor, windVerdict;
    if (wind >= windElim) { windPts = 0; windColor = 'red'; windVerdict = t('cv.fort'); }
    else if (wind >= windOk) { windPts = 3; windColor = 'amber'; windVerdict = `⚠️ ${Math.round(wind)} km/h`; }
    else if (windMin > 0 && wind < windMin) { windPts = 5; windColor = 'amber'; windVerdict = t('cv.calme'); }
    else { windPts = 10; windColor = 'green'; windVerdict = wind < 10 ? t('cv.calme') : `✅ ${Math.round(wind)} km/h`; }
    if (windMin > 0 && wind >= windMin && wind < windElim) {
      windPts = wind < windOk ? 10 : 6;
      windVerdict = wind < windOk ? t('cv.mistral_ideal') : t('cv.mistral_fort');
      windColor = wind < windOk ? 'green' : 'amber';
    }
    add(t('crit.wind'), wind, 'km/h', windPts, 10, windColor, windVerdict);
  }

  // 10. Poussières sahariennes (15 pts)
  const dust = h.dust ?? null;
  if (dust !== null) {
    const dustPts = dust < 20 ? 15 : dust < 80 ? 9 : dust < 200 ? 3 : 0;
    const dustColor = dust < 20 ? 'green' : dust < 100 ? 'amber' : 'red';
    const dustVerdict = dust < 20 ? t('cv.dust_clair') : dust < 80 ? t('cv.dust_voile') : '❌ Brume saharienne';
    add(t('crit.dust'), Math.round(dust), 'µg/m³', dustPts, 15, dustColor, dustVerdict);
  }

  // 11. Géométrie solaire & éclairage optique
  (function solarGeometryAdvanced() {
    try {
      const toRad = (d) => (d * Math.PI) / 180, toDeg = (r) => (r * 180) / Math.PI;
      let obsDay = h._obsDate ? new Date(h._obsDate) : null;
      if (!obsDay || isNaN(obsDay.getTime())) {
        obsDay = new Date(); obsDay.setDate(obsDay.getDate() + (h._day || 0)); obsDay.setUTCHours(8, 0, 0, 0);
      }
      if (!spot.tgt?.lat || !spot.tgt?.lon || !spot.obs?.lat || !spot.obs?.lon) return;
      const lat1 = toRad(spot.obs.lat), lon1 = toRad(spot.obs.lon);
      const lat2 = toRad(spot.tgt.lat), lon2 = toRad(spot.tgt.lon);
      const dLon = lon2 - lon1;
      const yGC = Math.sin(dLon) * Math.cos(lat2);
      const xGC = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
      const targetAz = (toDeg(Math.atan2(yGC, xGC)) + 360) % 360;

      const JD = obsDay.getTime() / 86400000 + 2440587.5;
      const n = JD - 2451545.0;
      const L = (280.460 + 0.9856474 * n) % 360;
      const g = toRad((357.528 + 0.9856003 * n) % 360);
      const lam = toRad(L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g));
      const eps = toRad(23.439 - 0.0000004 * n);
      const sinDec = Math.sin(eps) * Math.sin(lam);
      const dec = Math.asin(sinDec);
      const B_eot = toRad((360 / 365) * ((obsDay.getUTCMonth() * 30.44 + obsDay.getUTCDate()) - 81));
      const EoT = 9.87 * Math.sin(2 * B_eot) - 7.53 * Math.cos(B_eot) - 1.5 * Math.sin(B_eot);
      const utcH = obsDay.getUTCHours() + obsDay.getUTCMinutes() / 60 + obsDay.getUTCSeconds() / 3600;
      const solarNoon = 12 - spot.obs.lon / 15 - EoT / 60;
      const HA = toRad((utcH - solarNoon) * 15);
      const sinAlt = Math.sin(lat1) * sinDec + Math.cos(lat1) * Math.cos(dec) * Math.cos(HA);
      const sunAlt = toDeg(Math.asin(Math.max(-1, Math.min(1, sinAlt))));
      const cosAz = (sinDec - Math.sin(lat1) * Math.sin(toRad(sunAlt))) / (Math.cos(lat1) * Math.cos(toRad(sunAlt)));
      let sunAz = toDeg(Math.acos(Math.max(-1, Math.min(1, cosAz))));
      if (Math.sin(HA) > 0) sunAz = 360 - sunAz;

      let diff = Math.abs(sunAz - targetAz) % 360;
      if (diff > 180) diff = 360 - diff;

      let lightingType;
      if (sunAlt < -2) lightingType = 'NO_SUN';
      else if (diff < 12 && sunAlt >= -1 && sunAlt <= 4.5) lightingType = 'BACKLIGHT_PERFECT';
      else if (diff <= 25 && sunAlt < 7) lightingType = 'BACKLIGHT_GOOD';
      else if (diff > 25 && diff <= 90 && sunAlt < 15) lightingType = 'LATERAL_GRAZING';
      else lightingType = 'FRONT_LIGHT';

      let solarFactor = 1.0, solarVerdict, solarColor;
      h._lightingType = lightingType;
      h._sunTargetDiffDeg = diff;
      h._sunAltDeg = sunAlt;
      h._sunAz = sunAz;
      h._targetAz = targetAz;

      if (lightingType === 'NO_SUN') return;
      else if (lightingType === 'BACKLIGHT_PERFECT') { solarFactor = 1.10; solarColor = 'green'; solarVerdict = `⭐ Rétroéclairage parfait (${Math.round(diff)}°) +10% — ombre chinoise`; }
      else if (lightingType === 'BACKLIGHT_GOOD') { solarFactor = 1.0; solarColor = 'green'; solarVerdict = `✅ Contre-jour favorable (${Math.round(diff)}°, élév. ${Math.round(sunAlt)}°)`; }
      else if (lightingType === 'LATERAL_GRAZING') { solarFactor = 1.0; solarColor = 'green'; solarVerdict = `☀️ Lumière rasante latérale (${Math.round(diff)}°) — reliefs détachés`; }
      else {
        if (diff <= 20) { solarFactor = 0.70; solarColor = 'red'; solarVerdict = `❌ Soleil quasi face (${Math.round(diff)}°) -30% — diffusion Mie maximale`; }
        else if (diff <= 45) { solarFactor = 0.85; solarColor = 'amber'; solarVerdict = `⚠️ Éclairage face partiel (${Math.round(diff)}°) -15%`; }
        else { solarFactor = 1.0; solarColor = 'green'; solarVerdict = `☀️ Soleil dos/latéral (${Math.round(diff)}°) neutre`; }
      }
      score = Math.round(score * solarFactor);
      items.push({ name: '☀️ Géométrie solaire', val: Math.round(diff), unit: '°', pts: 0, max: 0, color: solarColor, verdict: solarVerdict, elim: false });

      const kReal = h.k_bislin;
      if (kReal !== undefined && kReal !== null && kReal < 0.10) {
        const severity = Math.min(1, Math.max(0, (0.10 - kReal) / 0.15));
        const miragePts = -Math.round(8 * severity);
        score = Math.max(0, score + miragePts);
        const mirageColor = severity > 0.6 ? 'red' : 'amber';
        items.push({ name: '🌡️ Mirage inférieur', val: kReal.toFixed(2), unit: '', pts: miragePts, max: 0, color: mirageColor, verdict: `⚠️ Risque miroitement thermique (K=${kReal.toFixed(2)}, réfraction défavorable)`, elim: false });
      }
    } catch (e) {
      items.push({ name: '☀️ Géométrie solaire', val: 'err', unit: '', pts: 0, max: 0, color: 'red', verdict: '⚠️ Calcul impossible: ' + e.message, elim: false });
    }
  })();

  // 11b. PBL
  const blh = h.blh ?? null;
  let pblFactor = 1.0;
  if (blh !== null) {
    let pblColor, pblVerdict;
    if (blh > 1500) { pblFactor = 1.10; pblColor = 'green'; pblVerdict = `⭐ PBL ${Math.round(blh)} m — aérosols bien dilués (+10%)`; }
    else if (blh >= 800) { pblFactor = 1.00; pblColor = 'green'; pblVerdict = `✅ PBL ${Math.round(blh)} m — couche limite neutre`; }
    else if (blh >= 300) { pblFactor = 0.90; pblColor = 'amber'; pblVerdict = `⚠️ PBL ${Math.round(blh)} m — confinement modéré (-10%)`; }
    else { pblFactor = 0.75; pblColor = 'red'; pblVerdict = `❌ PBL ${Math.round(blh)} m — confinement fort (-25%)`; }
    items.push({ name: '🌁 Couche limite PBL', val: Math.round(blh), unit: 'm', pts: 0, max: 0, color: pblColor, verdict: pblVerdict, elim: false });
  }

  // 11c. Gradient RH vertical
  const rh_obs_source = (h.rh_alt !== null && h.rh_alt !== undefined) ? 'alt' : '2m';
  const rh_sol = (h.rh_alt ?? h.rh) ?? null;
  const rh_850 = h.rh_850 ?? null;
  let deltaRHBonus = 0;
  if (rh_sol !== null && rh_850 !== null) {
    const deltaRH = rh_sol - rh_850;
    const srcTag = rh_obs_source === 'alt' ? ` (RH@${Math.round(spot.obs?.alt || 0)}m)` : ' (RH@2m)';
    let drhColor, drhVerdict;
    if (deltaRH > 30) { deltaRHBonus = -10; drhColor = 'red'; drhVerdict = `❌ ΔRH +${Math.round(deltaRH)}%${srcTag} — brume de fond piégée`; }
    else if (deltaRH > 15) { deltaRHBonus = -5; drhColor = 'amber'; drhVerdict = `⚠️ ΔRH +${Math.round(deltaRH)}%${srcTag} — léger risque brume basse`; }
    else if (deltaRH > 0) { deltaRHBonus = 0; drhColor = 'green'; drhVerdict = `✅ ΔRH +${Math.round(deltaRH)}%${srcTag} — gradient neutre`; }
    else { deltaRHBonus = 5; drhColor = 'green'; drhVerdict = `⭐ ΔRH ${Math.round(deltaRH)}%${srcTag} — air bien mélangé`; }
    items.push({ name: '💧 Gradient RH vertical', val: Math.round(deltaRH), unit: '%', pts: deltaRHBonus, max: 5, color: drhColor, verdict: drhVerdict, elim: false });
  }

  // 11d. Extinction Koschmieder (23 pts)
  const KOSCH_FACTEUR_CALIBRATION = 0.20;
  const KOSCH_EPSILON = 0.02;
  const aodBc = h.aod_bc ?? h.aod ?? null;
  const rh_sol_k = h.rh ?? null;
  const distKm = spot.dist_km ?? null;
  if (aodBc !== null && distKm !== null && distKm > 0) {
    const sigmaBase = aodBc * KOSCH_FACTEUR_CALIBRATION;
    const rhFactor = (rh_sol_k !== null) ? 1 / Math.pow(1 - Math.min(rh_sol_k, 95) / 100, 0.3) : 1;
    const sigma = Math.max(sigmaBase * rhFactor, 0.0001);
    const lt = h._lightingType;
    let C0 = 1.0;
    if (lt === 'BACKLIGHT_PERFECT') C0 = 1.3;
    else if (lt === 'BACKLIGHT_GOOD') C0 = 1.15;
    else if (lt === 'LATERAL_GRAZING') C0 = 1.0;
    else if (lt === 'FRONT_LIGHT') C0 = 0.8;
    const dVis = -Math.log(KOSCH_EPSILON / C0) / sigma;
    const ratio = dVis / distKm;
    h.kosch_sigma = sigma; h.kosch_C0 = C0;
    let koschPts, koschColor, koschVerdict;
    if (ratio >= 1.3) { koschPts = 23; koschColor = 'green'; koschVerdict = `⭐ Portée optique ~${Math.round(dVis)} km — large marge sur les ${Math.round(distKm)} km`; }
    else if (ratio >= 1.0) { koschPts = 15; koschColor = 'green'; koschVerdict = `✅ Portée optique ~${Math.round(dVis)} km — cible dans la portée (${Math.round(distKm)} km)`; }
    else if (ratio >= 0.85) { koschPts = 6; koschColor = 'amber'; koschVerdict = `⚠️ Portée optique ~${Math.round(dVis)} km — cible en limite (${Math.round(distKm)} km)`; }
    else { koschPts = 0; koschColor = 'red'; koschVerdict = `❌ Portée optique ~${Math.round(dVis)} km — cible hors de portée (${Math.round(distKm)} km)`; }
    score += koschPts; maxScore += 23;
    items.push({ name: '🌫️ Extinction (Koschmieder)', val: Math.round(dVis), unit: 'km', pts: koschPts, max: 23, color: koschColor, verdict: koschVerdict, elim: false });
  } else if (rh_sol_k !== null) {
    const RH_FALLBACK_MAX = 40, RH_FALLBACK_MIN = 95;
    const koschPts = Math.max(0, Math.min(23, 23 * (RH_FALLBACK_MIN - rh_sol_k) / (RH_FALLBACK_MIN - RH_FALLBACK_MAX)));
    const koschColor = koschPts >= 15 ? 'green' : koschPts >= 6 ? 'amber' : 'red';
    const koschVerdict = `⚠️ AOD indisponible — repli RH-only prudent (RH=${Math.round(rh_sol_k)}%)`;
    score += koschPts; maxScore += 23;
    items.push({ name: '🌫️ Extinction (Koschmieder)', val: Math.round(koschPts * 10) / 10, unit: 'pts', pts: koschPts, max: 23, color: koschColor, verdict: koschVerdict, elim: false });
  }

  // Score final
  const rawPct = maxScore > 0 ? Math.min(95, Math.round((score * pblFactor / maxScore) * 100) + deltaRHBonus) : 0;

  const regimes = [];
  const slpVal = h.slp ?? 0;
  if (slpVal >= 1022) regimes.push({ key: 'anticyclone', label: '🔵 Anticyclone', desc: `${Math.round(slpVal)} hPa — stabilité maximale`, color: '#60a5fa', bg: 'rgba(37,99,235,.13)', border: 'rgba(96,165,250,.35)' });
  const windDir = h.wind_dir ?? null;
  const windSpd = h.wind ?? 0;
  const isNorthWind = windDir !== null && ((windDir >= 300 && windDir <= 360) || (windDir >= 0 && windDir <= 45));
  if (slpVal >= 1018 && isNorthWind && (h.rh ?? 100) < 65) regimes.push({ key: 'postfront', label: '❄️ Post-front froid', desc: `Vent N/NW ${Math.round(windSpd)} km/h · air sec · ${Math.round(slpVal)} hPa`, color: '#a5f3fc', bg: 'rgba(8,145,178,.13)', border: 'rgba(165,243,252,.3)' });
  const isMistralSpot = spot.type === 'montagne_pyrenees' || spot.type === 'mediterranee_corse' || spot.particularites?.mistral === true;
  const isMistralWind = windDir !== null && windDir >= 280 && windDir <= 360 && windSpd >= 28;
  if (isMistralSpot && isMistralWind) regimes.push({ key: 'mistral', label: '💨 Mistral', desc: `${Math.round(windSpd)} km/h · dir. ${Math.round(windDir)}° — purge atmosphérique`, color: '#86efac', bg: 'rgba(22,163,74,.12)', border: 'rgba(134,239,172,.3)' });
  const dustVal = h.dust ?? null;
  if (spot.particularites?.dust === true && dustVal !== null && dustVal > 80) regimes.push({ key: 'dust_alert', label: '🟤 Dust saharien', desc: `${Math.round(dustVal)} µg/m³ — spot exposé`, color: '#fbbf24', bg: 'rgba(120,80,10,.18)', border: 'rgba(251,191,36,.35)' });

  const favorableRegimes = regimes.filter((r) => r.key !== 'dust_alert');
  const regimeBonus = favorableRegimes.length > 0 ? 5 : 0;
  const hardElim = precip > 70;
  const boostedScore = Math.min(100, rawPct + regimeBonus);
  const finalScore = hardElim ? Math.min(boostedScore, 20) : boostedScore;

  regimes.forEach((r) => {
    items.push({ name: r.label, val: r.desc, unit: '', pts: 0, max: 0, color: 'green', verdict: r.desc, elim: false, regime: true, regimeColor: r.color, regimeBg: r.bg, regimeBorder: r.border });
  });

  return { score: finalScore, rawScore: rawPct, items, hasElim: hardElim, regimes };
}

// Note wrapper V2 : le moteur V2 (synthèse pondérée) n'est pas chargé côté web →
// repli silencieux sur V1 (scoreDay), exactement comme dans l'app d'origine.
export function getV2FinalScore(spot, h) {
  return scoreDay(spot, h);
}

/* ═══════════════ SCORE INFRAROUGE ═══════════════ */
const IR_RATIO_RAYLEIGH_VS_VISIBLE = 5;
const IR_KOSCH_EPSILON = 0.02;
export function getIRScore(fc, di, spot) {
  if (!fc || !fc[di]) return null;
  const h = fc[di].raw || {};
  const pwv = h.pwv ?? null;
  const pwvPts = pwv === null ? 20 : pwv <= 10 ? 40 : pwv >= 40 ? 0 : Math.round(40 * (1 - (pwv - 10) / 30));
  const spread = (h.temp !== undefined && h.dew !== undefined) ? h.temp - h.dew : (h.spread !== null && h.spread !== undefined) ? h.spread : null;
  const spreadPts = spread === null ? 10 : spread >= 15 ? 25 : spread <= 3 ? 0 : Math.round(25 * (spread - 3) / 12);
  const vis = h.vis ?? 20;
  const visPts = vis >= 40 ? 20 : vis <= 10 ? 0 : Math.round(20 * (vis - 10) / 30);
  const cl = h.cloud_low ?? 30;
  const cloudPts = cl <= 5 ? 15 : cl >= 60 ? 0 : Math.round(15 * (1 - (cl - 5) / 55));
  const distKm = spot?.dist_km ?? null;
  let outOfRangeIr = false, dVisIr = null;
  if (h.kosch_sigma !== null && h.kosch_sigma !== undefined && distKm !== null && distKm > 0) {
    const sigmaIr = h.kosch_sigma / IR_RATIO_RAYLEIGH_VS_VISIBLE;
    const C0 = h.kosch_C0 ?? 1.0;
    dVisIr = -Math.log(IR_KOSCH_EPSILON / C0) / sigmaIr;
    outOfRangeIr = distKm > dVisIr;
  }
  const cm = h.cloud_mid ?? 0, ch = h.cloud_high ?? 0;
  const midHighMax = Math.max(cm, ch);
  const midHighCloudPts = midHighMax <= 5 ? 15 : midHighMax >= 60 ? 0 : Math.round(15 * (1 - (midHighMax - 5) / 55));
  let filterReco = '720nm';
  if (pwv !== null && spread !== null) {
    if (pwv < 15 && spread > 12) filterReco = '920nm';
    else if (pwv < 25 && spread > 8) filterReco = '850nm';
  }
  const rawTotal = pwvPts + spreadPts + visPts + cloudPts + midHighCloudPts;
  let total = Math.min(100, Math.max(0, Math.round(rawTotal * 100 / 115)));
  if (outOfRangeIr) total = Math.min(total, 25);
  return { score: total, pwvPts, spreadPts, visPts, cloudPts, midHighCloudPts, pwv, spread, vis, cl, cm, ch, filterReco, outOfRangeIr, dVisIr, distKm };
}

/* ═══════════════ FETCH OPEN-METEO ═══════════════ */
const CACHE_TTL = 12 * 3600 * 1000;

export async function fetchSpot(spot, pastDays = 0) {
  const CACHE_KEY = `vld_cache_${spot.id}_${pastDays}`;
  const saveToCache = (data) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data })); } catch (e) {} };
  const loadFromCache = () => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const { ts, data } = JSON.parse(raw);
      if (Date.now() - ts > CACHE_TTL) return null;
      return { data, ts };
    } catch (e) { return null; }
  };
  const fresh = loadFromCache();
  if (fresh && Date.now() - fresh.ts < 60 * 60 * 1000) return fresh.data;

  const params = [
    'visibility', 'wind_speed_10m', 'wind_direction_10m', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high',
    'relative_humidity_2m', 'dew_point_2m', 'temperature_2m', 'surface_pressure',
    'precipitation_probability', 'total_column_integrated_water_vapour', 'boundary_layer_height',
  ].join(',');

  try {
    const base = `https://api.open-meteo.com/v1/forecast?forecast_days=7${pastDays > 0 ? `&past_days=${pastDays}` : ''}&daily=sunrise,sunset&timezone=auto`;
    const midPoints = normalizeMidPoints(spot);
    const urlObs = `${base}&latitude=${spot.obs.lat}&longitude=${spot.obs.lon}&hourly=${params}`;
    const urlsMid = midPoints.map((p) => `${base}&latitude=${p.lat}&longitude=${p.lon}&hourly=visibility,cloud_cover_low,relative_humidity_2m,dew_point_2m,cape,wind_speed_80m,wind_speed_120m,relative_humidity_850hPa`);
    const aqBase = 'https://air-quality-api.open-meteo.com/v1/air-quality';
    const aqPast = pastDays > 0 ? `&past_days=${pastDays}` : '';
    const urlDustObs = `${aqBase}?latitude=${spot.obs.lat}&longitude=${spot.obs.lon}&hourly=dust,pm10,aerosol_optical_depth&timezone=auto${aqPast}`;
    const urlsDustMid = midPoints.map((p) => `${aqBase}?latitude=${p.lat}&longitude=${p.lon}&hourly=dust,pm10,aerosol_optical_depth&timezone=auto${aqPast}`);
    const urlDustTgt = `${aqBase}?latitude=${spot.tgt.lat}&longitude=${spot.tgt.lon}&hourly=dust,pm10,aerosol_optical_depth&timezone=auto${aqPast}`;
    const urlPres = `https://api.open-meteo.com/v1/forecast?latitude=${spot.obs.lat}&longitude=${spot.obs.lon}&hourly=temperature_1000hPa,temperature_925hPa,temperature_850hPa,temperature_700hPa,temperature_600hPa,temperature_500hPa,temperature_400hPa,temperature_300hPa,relative_humidity_1000hPa,relative_humidity_925hPa,relative_humidity_850hPa,relative_humidity_700hPa,relative_humidity_600hPa,relative_humidity_500hPa,relative_humidity_400hPa,relative_humidity_300hPa,geopotential_height_1000hPa,geopotential_height_925hPa,geopotential_height_850hPa,geopotential_height_700hPa,geopotential_height_600hPa,geopotential_height_500hPa,geopotential_height_400hPa,geopotential_height_300hPa&forecast_days=7${pastDays > 0 ? `&past_days=${pastDays}` : ''}&timezone=auto`;

    const getJson = async (url) => { const r = await fetch(url); return r.json(); };
    const [d1, midJsons, dustMidJsons, d3b, d3c, d4] = await Promise.all([
      getJson(urlObs),
      Promise.all(urlsMid.map(getJson)),
      Promise.all(urlsDustMid.map(getJson)),
      getJson(urlDustObs),
      getJson(urlDustTgt),
      getJson(urlPres),
    ]);
    if (!d1 || d1.error) throw new Error(`urlObs: ${d1?.reason || 'réponse invalide'}`);

    const aggregate = (jsons, field, mode) => {
      const arrs = jsons.map((j) => j?.hourly?.[field]).filter(Array.isArray);
      if (!arrs.length) return null;
      const len = Math.max(...arrs.map((a) => a.length));
      const out = new Array(len);
      for (let i = 0; i < len; i++) {
        const vals = arrs.map((a) => a[i]).filter((x) => x !== null && x !== undefined && !isNaN(x) && x !== 999);
        if (!vals.length) { out[i] = null; continue; }
        out[i] = mode === 'min' ? Math.min(...vals) : mode === 'max' ? Math.max(...vals) : vals.reduce((a, b) => a + b, 0) / vals.length;
      }
      return out;
    };
    const _mid = midJsons.filter(Boolean);
    const _dustMid = dustMidJsons.filter(Boolean);
    const d2 = _mid.length ? { hourly: {
      visibility: aggregate(_mid, 'visibility', 'min'),
      cloud_cover_low: aggregate(_mid, 'cloud_cover_low', 'avg'),
      relative_humidity_2m: aggregate(_mid, 'relative_humidity_2m', 'avg'),
      dew_point_2m: aggregate(_mid, 'dew_point_2m', 'avg'),
      cape: aggregate(_mid, 'cape', 'avg'),
      wind_speed_80m: aggregate(_mid, 'wind_speed_80m', 'avg'),
      wind_speed_120m: aggregate(_mid, 'wind_speed_120m', 'avg'),
      relative_humidity_850hPa: aggregate(_mid, 'relative_humidity_850hPa', 'avg'),
    } } : {};
    const d3 = _dustMid.length ? { hourly: {
      dust: aggregate(_dustMid, 'dust', 'max'),
      pm10: aggregate(_dustMid, 'pm10', 'max'),
      aerosol_optical_depth: aggregate(_dustMid, 'aerosol_optical_depth', 'max'),
    } } : {};

    const daily = [];
    for (let day = 0; day < 7; day++) {
      const absDay = day;
      const s = absDay * 24 + 5, e = absDay * 24 + 11;
      const avg = (arr) => {
        if (!arr || !Array.isArray(arr)) return null;
        const v = arr.slice(s, e).filter((x) => x !== null && x !== undefined && !isNaN(x) && x !== 999);
        return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
      };
      const temp = avg(d1.hourly?.temperature_2m);
      const dew = avg(d1.hourly?.dew_point_2m);
      const P_mbar = avg(d1.hourly?.surface_pressure) || 1013.25;
      const T850 = (() => { const a = d4?.hourly?.temperature_850hPa; if (!a) return null; const v = a.slice(absDay * 24 + 5, absDay * 24 + 11).filter((x) => x != null && !isNaN(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; })();
      const H850 = (() => { const a = d4?.hourly?.geopotential_height_850hPa; if (!a) return null; const v = a.slice(absDay * 24 + 5, absDay * 24 + 11).filter((x) => x != null && !isNaN(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; })();
      const rh_alt = interpolateRHAtAltitude(d4, day, spot.obs.alt || 0);

      let k_bislin, k_source = 'bislin', dTdh = -0.0065, refractionLevels = null;
      if (T850 !== null && temp !== null && H850 !== null && H850 > (spot.obs.alt || 0) + 50) dTdh = (T850 - temp) / (H850 - (spot.obs.alt || 0));
      try {
        const levels = [1000, 925, 850, 700, 600, 500, 400, 300];
        const hPres = d4?.hourly;
        const hi = day * 24 + 7;
        const pts = levels.map((P) => {
          const alt = hPres?.[`geopotential_height_${P}hPa`]?.[hi];
          const T_C = hPres?.[`temperature_${P}hPa`]?.[hi];
          const RH = hPres?.[`relative_humidity_${P}hPa`]?.[hi];
          if (alt == null || T_C == null || RH == null) return null;
          const T_K = T_C + 273.15;
          const es = 6.112 * Math.exp(17.67 * T_C / (T_C + 243.5));
          const ee = (RH / 100) * es;
          const N = 77.6 * P / T_K + 3.73e5 * ee / (T_K * T_K);
          return { alt, N, P };
        }).filter(Boolean);
        if (pts.length >= 4) {
          const nn = pts.length;
          const sumX = pts.reduce((s2, p) => s2 + p.alt, 0);
          const sumY = pts.reduce((s2, p) => s2 + p.N, 0);
          const sumXY = pts.reduce((s2, p) => s2 + p.alt * p.N, 0);
          const sumX2 = pts.reduce((s2, p) => s2 + p.alt * p.alt, 0);
          const dNdh = (nn * sumXY - sumX * sumY) / (nn * sumX2 - sumX * sumX);
          k_bislin = -R_EARTH * dNdh * 1e-6;
          k_bislin = Math.max(-0.05, Math.min(0.45, k_bislin));
          k_source = 'era5';
          refractionLevels = pts;
        } else throw new Error('not enough levels');
      } catch (_) {
        const T_K = (temp !== null ? temp : 15) + 273.15;
        k_bislin = 503 * (P_mbar / (T_K * T_K)) * (0.0343 + dTdh);
        k_source = 'bislin';
      }
      const dist_m = (spot.dist_km || 300) * 1000;
      const lift_m = hiddenByEarth(dist_m) - hiddenWithRefraction(dist_m, k_bislin);

      const h = {
        cloud_low: avg(d1.hourly?.cloud_cover_low),
        cloud_mid: avg(d1.hourly?.cloud_cover_mid),
        cloud_high: avg(d1.hourly?.cloud_cover_high),
        pwv: avg(d1.hourly?.total_column_integrated_water_vapour),
        fog: avg(d1.hourly?.fog) ?? 0,
        rh: avg(d1.hourly?.relative_humidity_2m),
        dew,
        spread: (temp !== null && dew !== null) ? temp - dew : null,
        slp: (() => { const T_K = (temp ?? 15) + 273.15; const alt = spot.obs.alt || 0; return P_mbar * Math.exp(alt / (29.3 * T_K)); })(),
        cape: avg(d2.hourly?.cape),
        wind_shear: (() => { const w80 = avg(d2.hourly?.wind_speed_80m); const w120 = avg(d2.hourly?.wind_speed_120m); return (w80 !== null && w120 !== null) ? Math.abs(w120 - w80) / 40 : null; })(),
        dust: (() => { const v = [avg(d3.hourly?.dust), avg(d3b?.hourly?.dust), avg(d3c?.hourly?.dust)].filter((x) => x !== null && x !== undefined); return v.length ? Math.max(...v) : null; })(),
        pm10: (() => { const v = [avg(d3.hourly?.pm10), avg(d3b?.hourly?.pm10), avg(d3c?.hourly?.pm10)].filter((x) => x !== null && x !== undefined); return v.length ? Math.max(...v) : null; })(),
        aod_obs: avg(d3b?.hourly?.aerosol_optical_depth),
        aod_mid: avg(d3?.hourly?.aerosol_optical_depth),
        aod_tgt: avg(d3c?.hourly?.aerosol_optical_depth),
        rh_mid: avg(d2?.hourly?.relative_humidity_2m),
        spread_mid: (() => { const tt = avg(d2?.hourly?.temperature_2m); const dd = avg(d2?.hourly?.dew_point_2m); return (tt !== null && dd !== null) ? tt - dd : null; })(),
        wind: avg(d1.hourly?.wind_speed_10m),
        wind_dir: avg(d1.hourly?.wind_direction_10m),
        vis: (avg(d1.hourly?.visibility) ?? 0) / 1000,
        precip: avg(d1.hourly?.precipitation_probability),
        vis_mid: (avg(d2.hourly?.visibility) ?? 0) / 1000,
        temp, dTdh, k_bislin, lift_m, k_source,
        _refractionLevels: refractionLevels,
        blh: avg(d1.hourly?.boundary_layer_height),
        rh_850: avg(d2?.hourly?.relative_humidity_850hPa),
        rh_alt,
        aod_bc: (() => { const v = [avg(d3b?.hourly?.aerosol_optical_depth), avg(d3?.hourly?.aerosol_optical_depth), avg(d3c?.hourly?.aerosol_optical_depth)].filter((x) => x !== null && x !== undefined); return v.length ? Math.max(...v) : null; })(),
        _day: day,
      };
      const dt = new Date(); dt.setDate(dt.getDate() + day);
      const sunriseStr = d1.daily?.sunrise?.[day];
      const sunriseHour = sunriseStr ? new Date(sunriseStr).getHours() + new Date(sunriseStr).getMinutes() / 60 : 7;
      const sunsetStr = d1.daily?.sunset?.[day];
      const sunsetHour = sunsetStr ? new Date(sunsetStr).getHours() + new Date(sunsetStr).getMinutes() / 60 : 20;
      const hourlyScores = {};

      const buildHData = (hourIdx, obsDate) => {
        const tH = d1.hourly?.temperature_2m?.[hourIdx];
        const dH = d1.hourly?.dew_point_2m?.[hourIdx];
        return {
          cloud_low: d1.hourly?.cloud_cover_low?.[hourIdx] ?? h.cloud_low,
          cloud_mid: d1.hourly?.cloud_cover_mid?.[hourIdx] ?? h.cloud_mid,
          cloud_high: d1.hourly?.cloud_cover_high?.[hourIdx] ?? h.cloud_high,
          pwv: d1.hourly?.total_column_integrated_water_vapour?.[hourIdx] ?? h.pwv,
          rh: d1.hourly?.relative_humidity_2m?.[hourIdx] ?? h.rh,
          slp: (() => { const P_h = d1.hourly?.surface_pressure?.[hourIdx] ?? h.slp; const T_K = (tH ?? temp ?? 15) + 273.15; const alt = spot.obs.alt || 0; return P_h * Math.exp(alt / (29.3 * T_K)); })(),
          wind: (() => { const w = d1.hourly?.wind_speed_10m?.[hourIdx] ?? h.wind; return (w === 999 || w === null || w === undefined) ? h.wind : w; })(),
          vis: (d1.hourly?.visibility?.[hourIdx] ?? 0) / 1000 || h.vis,
          precip: d1.hourly?.precipitation_probability?.[hourIdx] ?? h.precip,
          vis_mid: (d2.hourly?.visibility?.[hourIdx] ?? 0) / 1000 || h.vis_mid,
          spread: (tH != null && dH != null) ? tH - dH : h.spread,
          dust: h.dust, pm10: h.pm10, rh_mid: h.rh_mid, spread_mid: h.spread_mid, cape: h.cape,
          blh: h.blh, rh_850: h.rh_850, aod_bc: h.aod_bc, rh_alt: h.rh_alt, k_bislin: h.k_bislin,
          wind_dir: d1.hourly?.wind_direction_10m?.[hourIdx] ?? h.wind_dir ?? null,
          _day: h._day, _obsDate: obsDate.toISOString(),
        };
      };

      for (let absH = 0; absH < 24; absH++) {
        const hourIdx = day * 24 + absH;
        const obsDate = new Date(); obsDate.setHours(absH, 0, 0, 0); obsDate.setDate(obsDate.getDate() + day);
        const hData = buildHData(hourIdx, obsDate);
        hourlyScores['abs_' + absH] = getV2FinalScore(spot, hData).score;
        hourlyScores['abs_' + absH + '_elev'] = Math.round(solarElevation(spot.obs.lat, spot.obs.lon, obsDate) * 10) / 10;
      }
      const timeOffsets = [0, 0.5, 1, 1.5, 2, 3, 4, 5];
      for (const offset of timeOffsets) {
        const hourIdx = day * 24 + Math.floor(sunriseHour + offset);
        const obsDate = sunriseStr ? new Date(sunriseStr) : new Date(dt);
        obsDate.setMinutes(obsDate.getMinutes() + Math.round(offset * 60));
        const hData = buildHData(hourIdx, obsDate);
        hourlyScores[offset] = getV2FinalScore(spot, hData).score;
        hourlyScores[offset + '_elev'] = Math.round(solarElevation(spot.obs.lat, spot.obs.lon, obsDate) * 10) / 10;
      }
      const eveningOffsets = [-5, -4, -3, -2, -1];
      for (const offset of eveningOffsets) {
        const hourIdx = day * 24 + Math.floor(sunsetHour + offset);
        const obsDate = sunsetStr ? new Date(new Date(sunsetStr).getTime() + offset * 3600000) : new Date();
        const hData = buildHData(hourIdx, obsDate);
        hourlyScores['eve' + offset] = getV2FinalScore(spot, hData).score;
        hourlyScores['eve' + offset + '_elev'] = Math.round(solarElevation(spot.obs.lat, spot.obs.lon, obsDate) * 10) / 10;
      }

      const mainObsDate = sunriseStr ? new Date(new Date(sunriseStr).getTime() + 60 * 60 * 1000) : (() => { const d = new Date(dt); d.setUTCHours(7, 0, 0, 0); return d; })();
      h._obsDate = mainObsDate.toISOString();
      daily.push({ date: dt, day, sunriseHour, sunriseStr, sunsetHour, sunsetStr, hourlyScores, ...getV2FinalScore(spot, h), raw: h });
    }
    saveToCache(daily);
    return daily;
  } catch (fetchError) {
    const cached = loadFromCache();
    if (cached) return cached.data;
    throw fetchError;
  }
}

export function scoreColor(sc) {
  return sc >= 75 ? '#39ff14' : sc >= 55 ? '#ffe600' : sc >= 35 ? '#ff9f1c' : '#ff003c';
}
export function verdict(sc) {
  if (sc >= 80) return '🟢 Favorable';
  if (sc >= 65) return '✅ Favorable';
  if (sc >= 45) return '🟡 Correct';
  if (sc >= 25) return '🟠 Médiocre';
  return '🔴 Mauvais';
}
