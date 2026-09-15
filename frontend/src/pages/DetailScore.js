import React, { useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useForecasts } from "@/context/ForecastContext";
import { Panel, Gauge, CornerBrackets } from "@/components/hud";
import { scoreColor, verdict, haversineKm } from "@/engine/vldEngine";
import { ArrowLeft, Wind, Cloud, Sun, Mountain, Droplets, Gauge as GaugeIcon, Activity, AlertTriangle, Route as RouteIcon } from "lucide-react";

const ND = <span className="text-white/35">N/D</span>;
const num = (x, dp = 1, suf = "") => (x == null || isNaN(x) ? ND : <>{Number(x).toFixed(dp)}{suf}</>);

// Poids nominaux V2 (PDF). Résolution effective = exclue de la synthèse actuelle.
const WEIGHTS = [
  { key: "atmosphere", label: "Atmosphère", w: 30, icon: <Droplets size={14} /> },
  { key: "resolutionEffective", label: "Résolution effective", w: 22, icon: <Activity size={14} />, note: "turbulence + optique" },
  { key: "cloud", label: "Nuages", w: 18, icon: <Cloud size={14} /> },
  { key: "refraction", label: "Réfraction", w: 15, icon: <Mountain size={14} /> },
  { key: "solar", label: "Géométrie solaire", w: 15, icon: <Sun size={14} /> },
];

export default function DetailScore() {
  const { spotId, dayIndex } = useParams();
  const navigate = useNavigate();
  const { spots, forecasts, loadingFc } = useForecasts();

  const spot = spots.find((s) => s.id === spotId);
  const fc = forecasts[spotId];
  const day = fc && fc[Number(dayIndex)] ? fc[Number(dayIndex)] : null;
  const v2 = day?._v2 || null;
  const full = day?._v2full || null;
  const raw = day?.raw || {};

  const trajet = useMemo(() => {
    if (!spot) return [];
    const pts = [{ tag: "OBS", lat: spot.obs.lat, lon: spot.obs.lon, alt: spot.obs.alt }];
    (spot.mid || []).forEach((m, i) => pts.push({ tag: `P${i + 1}`, lat: m.lat, lon: m.lon, alt: m.alt ?? 0 }));
    pts.push({ tag: "TARGET", lat: spot.tgt.lat, lon: spot.tgt.lon, alt: spot.tgt.alt });
    let cum = 0;
    return pts.map((p, i) => {
      if (i > 0) cum += haversineKm(pts[i - 1].lat, pts[i - 1].lon, p.lat, p.lon);
      return { ...p, cum: Math.round(cum) };
    });
  }, [spot]);

  const back = (
    <button data-testid="back-to-previsions" onClick={() => navigate("/previsions")}
      className="flex items-center gap-2 rounded-md border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-1.5 font-head text-sm text-[#00f0ff] hover:bg-[#00f0ff]/20">
      <ArrowLeft size={15} /> Retour aux Prévisions
    </button>
  );

  if (!spot) return <Panel title="Détail du score">{back}<div className="py-10 text-center text-white/50">Spot introuvable.</div></Panel>;
  if (!day) return (
    <Panel title="Détail du score V2">{back}
      <div className="py-10 text-center text-white/50">{loadingFc ? "Chargement du snapshot moteur…" : "Snapshot indisponible pour ce jour."}</div>
    </Panel>
  );

  const obsDate = raw._obsDate ? new Date(raw._obsDate) : day.date ? new Date(day.date) : null;
  const synth = v2?.synthesis;
  const legacy = day._v1Score;

  return (
    <div className="space-y-4">
      {/* Header contexte */}
      <div className="hud-panel relative anim-in p-4">
        <CornerBrackets />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label-hud text-[#00f0ff]">Détail du score V2 · Synthèse météo — Analyse & scores</div>
            <h1 className="font-head text-2xl font-bold tracking-tight" data-testid="detail-spot-name">{spot.name}</h1>
            <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/60">
              <span>🎯 {spot.target || ND}</span>
              <span>📏 {spot.dist_km} km</span>
              {spot.azimut != null && <span>🧭 {spot.azimut}°</span>}
              <span>📅 {day.date ? new Date(day.date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : ND}</span>
              <span>🕑 Créneau: {obsDate ? obsDate.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : ND}</span>
            </div>
          </div>
          {back}
        </div>
      </div>

      {/* Scores : Synthèse V2 (primaire) + final legacy */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        <Panel title="Note globale" className="anim-in">
          <div className="flex flex-col items-center">
            <Gauge value={synth ?? 0} size={168} label="Synthèse V2" />
            <div className="mt-1 font-head text-sm" style={{ color: scoreColor(synth ?? 0) }} data-testid="detail-synthesis-score">{synth != null ? verdict(synth) : "Synthèse indisponible"}</div>
            <div className="mt-3 w-full rounded-md border border-white/10 bg-white/[0.03] p-2 text-center">
              <div className="label-hud">v2.score.final <span className="text-white/40">(statut : legacy / V1)</span></div>
              <div className="font-head text-xl font-bold" style={{ color: scoreColor(legacy ?? 0) }} data-testid="detail-final-legacy">{legacy != null ? Math.round(legacy) : ND}</div>
              <div className="label-hud mt-0.5 text-white/40">Alimenté par le score legacy dans le pipeline de migration</div>
            </div>
            {full?.score?.weightsUsed && (
              <div className="mt-2 label-hud text-white/40">Poids renormalisés (résolution exclue) : {Object.entries(full.score.weightsUsed).map(([k, w]) => `${k.slice(0, 3)} ${Math.round(w * 100)}%`).join(" · ")}</div>
            )}
          </div>
        </Panel>

        {/* 5 sous-scores + poids */}
        <Panel title="Sous-scores V2 & pondérations" className="anim-in">
          <div className="space-y-2.5">
            {WEIGHTS.map((it) => {
              const val = v2 ? v2[it.key] : null;
              const excluded = it.key === "resolutionEffective";
              const col = val != null ? scoreColor(val) : "#52525b";
              return (
                <div key={it.key} data-testid={`subscore-${it.key}`} className="flex items-center gap-3">
                  <span className="flex w-44 shrink-0 items-center gap-1.5 text-sm text-white/80"><span className="text-[#00f0ff]">{it.icon}</span>{it.label}{it.note && <span className="label-hud text-white/35">{it.note}</span>}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full" style={{ width: `${val != null ? val : 0}%`, background: col, boxShadow: `0 0 6px ${col}` }} />
                  </div>
                  <span className="w-14 text-right font-head text-sm font-bold" style={{ color: col }}>{excluded && val == null ? ND : (val != null ? Math.round(val) : ND)}</span>
                  <span className="w-12 text-right label-hud">{it.w}%</span>
                </div>
              );
            })}
            <div className="pt-1 label-hud text-white/40">Poids nominaux (PDF). La résolution effective (22 %) est actuellement exclue de la synthèse → poids renormalisés sur les 4 autres composantes.</div>
          </div>
        </Panel>
      </div>

      {/* Régime + éliminateurs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Panel title="Régime atmosphérique (bonus V2)" className="anim-in">
          {full?.regimeRes ? (
            <>
              <div className="font-head text-lg font-bold text-[#00f0ff]" data-testid="detail-regime-bonus">+{num(full.regimeRes.bonusPct, 1)} pts</div>
              {full.regimeRes.breakdown?.length ? (
                <div className="mt-1 space-y-1">
                  {full.regimeRes.breakdown.map((b, i) => <div key={i} className="text-sm text-white/70">• {b.key} — {num(b.pts, 1)} pts</div>)}
                </div>
              ) : <div className="text-sm text-white/50">Aucun régime favorable détecté.</div>}
            </>
          ) : ND}
        </Panel>
        <Panel title="Hard eliminators (traitement V2)" color="magenta" className="anim-in">
          {full?.elimRes ? (
            full.elimRes.eliminated ? (
              <div data-testid="detail-eliminators">
                <div className="flex items-center gap-2 font-head text-[#ff003c]"><AlertTriangle size={15} /> Plafond appliqué : {Math.round(full.elimRes.cap)}/100</div>
                <div className="mt-1 text-sm text-white/70">Motifs : {full.elimRes.reasons.join(", ")}</div>
              </div>
            ) : <div className="text-sm text-white/60" data-testid="detail-eliminators">Aucun éliminateur déclenché.</div>
          ) : ND}
        </Panel>
      </div>

      {/* Détails techniques dépliables */}
      <Panel title="Détails techniques (moteur V2)" className="anim-in">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          <Tech title="Atmosphère / transparence" icon={<Droplets size={13} />} rows={[
            ["Sous-score Air", num(v2?.atmosphere, 0)],
            ["σ effective / source", full?.atmSub ? <>{num(full.atmSub.sigma, 4)} <span className="text-white/40">({full.atmSub.sigmaSource || ND})</span></> : ND],
            ["Transparence axe (V1 _transp)", num(raw._transp, 0, " /20")],
            ["RH mi-trajet", num(raw.rh_mid, 0, " %")],
            ["Dust / PM10", <>{num(raw.dust, 0)} / {num(raw.pm10, 0)} µg/m³</>],
            ["CAPE", num(raw.cape, 0, " J/kg")],
          ]} />
          <Tech title="Koschmieder / transmission spectrale" icon={<Activity size={13} />} rows={[
            ["σ 550nm", num(full?.atmSub?.sigma, 4)],
            ["Portée optique dVis", (() => { const it = (day.items || []).find((x) => x.name?.includes("Koschmieder")); return it ? <>{it.val} {it.unit}</> : ND; })()],
            ["Transmission 550nm", num(full?.spectral?.transmission550, 3)],
            ["Transmission 850nm", num(full?.spectral?.transmission850, 3)],
            ["AOD colonne (bc)", num(raw.aod_bc, 3)],
          ]} />
          <Tech title="Nuages (ligne de visée)" icon={<Cloud size={13} />} rows={[
            ["Sous-score Nuages", num(v2?.cloud, 0)],
            ["Blocage trajet", num(full?.cloudRes?.cloudBlockPct, 0, " %")],
            ["Bas / Moyen / Haut", <>{num(full?.cloudRes?.low?.coveragePct, 0)} / {num(full?.cloudRes?.mid?.coveragePct, 0)} / {num(full?.cloudRes?.high?.coveragePct, 0)} %</>],
          ]} />
          <Tech title="Réfraction / mirage" icon={<Mountain size={13} />} rows={[
            ["Sous-score Réfraction", v2?.refraction != null ? num(v2.refraction, 0) : ND],
            ["k effectif", num(full?.kEffective, 3)],
            ["Régime mirage", full?.mirageRegime?.regime || ND],
            ["Intensité / risque", <>{num(full?.mirageRegime?.intensity, 2)} / {num(full?.mirageRegime?.mirageRisk, 2)}</>],
            ["IPR (informatif)", full?.ipr ? num(full.ipr.ipr, 0) : ND],
            ["frac réfraction / contraste", full?.ipr ? <>{num(full.ipr.fracRefraction, 2)} / {num(full.ipr.fracContraste, 2)}</> : ND],
            ["Profil K détaillé", ND],
          ]} />
          <Tech title="Géométrie solaire" icon={<Sun size={13} />} rows={[
            ["Sous-score Solaire", num(v2?.solar, 0)],
            ["Type d'éclairage", raw._lightingType || ND],
            ["Δ azimut soleil↔cible", num(raw._sunTargetDiffDeg, 0, "°")],
            ["Élévation soleil", num(raw._sunAltDeg, 0, "°")],
            ["Azimut soleil / cible", <>{num(raw._sunAz, 0, "°")} / {num(raw._targetAz, 0, "°")}</>],
          ]} />
          <Tech title="Résolution / turbulence / confiance" icon={<GaugeIcon size={13} />} rows={[
            ["Résolution effective", ND],
            ["Cn² / r0 / seeing", ND],
            ["Confiance V2", ND],
            ["", <span className="text-white/35 text-xs">Non couvert par le moteur V2 côté web (non calculé).</span>],
          ]} />
          <Tech title="Météo & dynamique" icon={<Wind size={13} />} rows={[
            ["Humidité 2m / 850hPa", <>{num(raw.rh, 0)} / {num(raw.rh_850, 0)} %</>],
            ["ΔRH gradient", num((raw.rh_alt ?? raw.rh) != null && raw.rh_850 != null ? (raw.rh_alt ?? raw.rh) - raw.rh_850 : null, 1, " %")],
            ["Pression SLP", num(raw.slp, 1, " hPa")],
            ["Vent / direction", <>{num(raw.wind, 0)} km/h / {num(raw.wind_dir, 0, "°")}</>],
            ["PBL / hauteur couche", num(raw.blh, 0, " m")],
            ["Précipitations", num(raw.precip, 0, " %")],
          ]} />
        </div>
      </Panel>

      {/* Trajet OBS -> points -> TARGET */}
      <Panel title="Ligne de visée · OBS → points intermédiaires → TARGET" color="magenta" className="anim-in" right={<RouteIcon size={15} className="text-[#ff00e5]" />}>
        <div className="space-y-1.5">
          {trajet.map((p, i) => (
            <div key={i} className="flex items-center gap-3 rounded-md border border-white/8 bg-white/[0.02] px-2.5 py-1.5 text-sm">
              <span className="flex h-6 w-16 shrink-0 items-center justify-center rounded font-head text-xs font-bold" style={{ color: p.tag === "OBS" ? "#00f0ff" : p.tag === "TARGET" ? "#ff00e5" : "#94a3b8", background: "rgba(255,255,255,0.04)" }}>{p.tag}</span>
              <span className="font-mono2 text-xs text-white/80">{p.lat?.toFixed?.(4)}, {p.lon?.toFixed?.(4)}</span>
              <span className="font-mono2 text-xs text-white/50">{p.alt ? `${Math.round(p.alt)} m` : ""}</span>
              <span className="ml-auto font-mono2 text-xs text-[#00f0ff]">{p.cum} km</span>
            </div>
          ))}
          <div className="pt-1 label-hud text-white/40">Points issus de spot.mid[] (interpolation grand cercle). Le relief/altitudes intermédiaires ne sont pas fournis par le moteur → non affichés.</div>
        </div>
      </Panel>
    </div>
  );
}

function Tech({ title, icon, rows }) {
  return (
    <details className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5" open>
      <summary className="flex cursor-pointer items-center gap-2 font-head text-sm font-semibold text-white/85">
        <span className="text-[#00f0ff]">{icon}</span>{title}
      </summary>
      <div className="mt-2 space-y-1">
        {rows.map(([k, v], i) => (
          <div key={i} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-white/55">{k}</span>
            <span className="font-mono2 text-right text-white/90">{v}</span>
          </div>
        ))}
      </div>
    </details>
  );
}
