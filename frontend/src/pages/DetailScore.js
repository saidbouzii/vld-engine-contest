import React, { useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useForecasts } from "@/context/ForecastContext";
import { Gauge } from "@/components/hud";
import { scoreColor, verdict, haversineKm } from "@/engine/vldEngine";
import { HERO_WALLPAPER } from "@/lib/api";
import { ArrowLeft, Wind, Cloud, Sun, Mountain, Droplets, Activity, ChevronDown } from "lucide-react";

const ND = <span className="text-white/35">N/D</span>;
const num = (x, dp = 1, suf = "") => (x == null || isNaN(x) ? ND : <>{Number(x).toFixed(dp)}{suf}</>);

const COMPONENTS = [
  { key: "atmosphere", label: "Atmosphère", w: 30, icon: <Droplets size={15} />, c: "#00f0ff" },
  { key: "resolutionEffective", label: "Résolution effective", w: 22, icon: <Activity size={15} />, c: "#ff00e5", note: "turbulence + optique" },
  { key: "cloud", label: "Nuages", w: 18, icon: <Cloud size={15} />, c: "#a5f3fc" },
  { key: "refraction", label: "Réfraction", w: 15, icon: <Mountain size={15} />, c: "#ff00e5" },
  { key: "solar", label: "Géométrie solaire", w: 15, icon: <Sun size={15} />, c: "#ffe600" },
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
    return pts.map((p, i) => { if (i > 0) cum += haversineKm(pts[i - 1].lat, pts[i - 1].lon, p.lat, p.lon); return { ...p, cum }; });
  }, [spot]);

  const back = (
    <button data-testid="back-to-previsions" onClick={() => navigate("/previsions")}
      className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 font-head text-sm text-white/80 backdrop-blur transition-colors hover:border-[#00f0ff]/50 hover:text-[#00f0ff]">
      <ArrowLeft size={15} /> Retour aux Prévisions
    </button>
  );

  if (!spot) return <div className="hud-panel p-10 text-center">{back}<div className="mt-4 text-white/50">Spot introuvable.</div></div>;
  if (!day) return <div className="hud-panel p-10 text-center">{back}<div className="mt-4 text-white/50">{loadingFc ? "Chargement du snapshot moteur…" : "Snapshot indisponible."}</div></div>;

  const obsDate = raw._obsDate ? new Date(raw._obsDate) : day.date ? new Date(day.date) : null;
  const synth = v2?.synthesis ?? 0;
  const legacy = day._v1Score;
  const col = scoreColor(synth);
  const totalDist = trajet.length ? trajet[trajet.length - 1].cum : (spot.dist_km || 1);
  const regimeKey = full?.regimeRes?.breakdown?.[0]?.key;
  const regimeBonus = full?.regimeRes?.bonusPct;

  return (
    <div className="relative -mx-4 -my-5 min-h-[calc(100vh-56px)] lg:-mx-6" data-testid="detail-score-page">
      {/* Fond montagne premium (design, non moteur) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img src={HERO_WALLPAPER} alt="" className="absolute inset-x-0 bottom-0 h-[62%] w-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#030712] via-[#030712]/85 to-[#050a16]/70" />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#030712] to-transparent" />
      </div>

      <div className="relative z-10 px-4 py-5 lg:px-8">
        {/* En-tête contexte */}
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3 anim-in">
          <div>
            <div className="label-hud text-[#00f0ff]">Résultat VLD · Observation longue distance</div>
            <h1 className="mt-1 font-head text-3xl font-bold tracking-tight lg:text-4xl" data-testid="detail-spot-name">{spot.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-lg text-white/70">
              <span className="glow-magenta font-head">{spot.target || "—"}</span>
              <span className="text-white/30">•</span>
              <span className="font-head">{Math.round(totalDist)} km</span>
              {spot.azimut != null && <><span className="text-white/30">•</span><span>Az {spot.azimut}°</span></>}
            </div>
            <div className="mt-1 text-sm text-white/45">
              {day.date ? new Date(day.date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : "—"}
              {obsDate && <> · créneau {obsDate.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</>}
            </div>
          </div>
          {back}
        </div>

        {/* Bloc principal : score + composantes */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(300px,380px)_1fr]">
          {/* Score */}
          <div className="anim-in flex flex-col items-center">
            <div className="label-hud mb-2 self-start">Note globale</div>
            <div className="relative">
              <Gauge value={synth} size={230} stroke={14} label="" centerIcon={
                <div className="flex flex-col items-center">
                  <div className="font-head text-6xl font-bold leading-none" style={{ color: col, textShadow: `0 0 18px ${col}aa` }} data-testid="detail-synthesis-score">{Math.round(synth)}</div>
                  <div className="label-hud mt-1 text-white/40">/ 100 · Synthèse V2</div>
                </div>
              } />
            </div>
            <div className="mt-3 rounded-full border px-5 py-1.5 font-head text-lg font-bold" style={{ color: col, borderColor: `${col}55`, background: `${col}14`, boxShadow: `0 0 16px ${col}33` }}>
              {verdict(synth)}
            </div>
            <div className="mt-4 text-center text-xs text-white/45" data-testid="detail-final-legacy">
              v2.score.final <span className="text-white/30">(legacy / V1)</span> : <span className="font-head" style={{ color: scoreColor(legacy ?? 0) }}>{legacy != null ? Math.round(legacy) : "—"}</span>
            </div>
          </div>

          {/* Composantes + régime */}
          <div className="anim-in space-y-4" style={{ animationDelay: "0.08s" }}>
            <div className="hud-panel p-5">
              <div className="label-hud mb-4">Décomposition · pondérations V2</div>
              <div className="space-y-3.5">
                {COMPONENTS.map((it) => {
                  const val = v2 ? v2[it.key] : null;
                  const vc = val != null ? scoreColor(val) : "#3a4553";
                  return (
                    <div key={it.key} data-testid={`subscore-${it.key}`} className="flex items-center gap-3">
                      <span className="flex w-48 shrink-0 items-center gap-2 text-[15px] text-white/85">
                        <span style={{ color: it.c }}>{it.icon}</span>{it.label}
                        {it.note && <span className="text-[10px] uppercase tracking-wider text-white/35">{it.note}</span>}
                      </span>
                      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${val != null ? val : 0}%`, background: `linear-gradient(90deg, ${vc}, ${it.c})`, boxShadow: `0 0 8px ${vc}` }} />
                      </div>
                      <span className="w-10 text-right font-head text-base font-bold" style={{ color: vc }}>{val != null ? Math.round(val) : "N/D"}</span>
                      <span className="w-10 text-right font-head text-sm text-white/45">{it.w}%</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 text-[11px] text-white/35">Résolution effective (22 %) non calculée côté moteur → exclue de la synthèse, poids renormalisés sur les 4 autres.</div>
            </div>

            {/* Régime atmosphérique */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="hud-panel flex items-center gap-3 px-5 py-3">
                <Wind size={20} className="text-[#00f0ff]" />
                <span className="font-head text-xl font-bold tracking-wide glow-cyan" data-testid="detail-regime">{regimeKey ? regimeKey.toUpperCase() : "AUCUN RÉGIME"}</span>
                {regimeBonus != null && regimeBonus > 0 && (
                  <span className="rounded-md border border-[#39ff14]/50 bg-[#39ff14]/10 px-2 py-0.5 font-head text-sm font-bold text-[#39ff14]">+{Math.round(regimeBonus)}</span>
                )}
              </div>
              {full?.elimRes?.eliminated ? (
                <div className="hud-panel magenta flex items-center gap-2 px-4 py-3 font-head text-sm text-[#ff003c]" data-testid="detail-eliminators">
                  ⚠ Plafond {Math.round(full.elimRes.cap)}/100 · {full.elimRes.reasons.join(", ")}
                </div>
              ) : (
                <div className="px-1 text-sm text-white/45" data-testid="detail-eliminators">Conditions favorables · aucun éliminateur</div>
              )}
            </div>
          </div>
        </div>

        {/* Cartographie du trajet sur la montagne */}
        <div className="anim-in mt-6 hud-panel relative overflow-hidden p-5" style={{ animationDelay: "0.14s" }}>
          <div className="mb-3 flex items-center justify-between">
            <div className="label-hud text-[#00f0ff]">Cartographie du trajet · OBS → cible</div>
            <div className="label-hud text-white/45">Distance {Math.round(totalDist)} km</div>
          </div>
          <div className="relative h-40">
            {/* ligne de visée */}
            <svg viewBox="0 0 1000 160" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <line x1="20" y1="120" x2="980" y2="60" stroke="#00f0ff" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.6" />
            </svg>
            {trajet.map((p, i) => {
              const x = 2 + (p.cum / (totalDist || 1)) * 96;
              const isEnd = p.tag === "OBS" || p.tag === "TARGET";
              const c = p.tag === "OBS" ? "#00f0ff" : p.tag === "TARGET" ? "#ff00e5" : "#ffe600";
              return (
                <div key={i} className="absolute -translate-x-1/2 text-center" style={{ left: `${x}%`, top: p.tag === "TARGET" ? "18%" : p.tag === "OBS" ? "62%" : "44%" }}>
                  <div className="mx-auto h-3 w-3 rounded-full" style={{ background: c, boxShadow: `0 0 10px ${c}` }} />
                  <div className="mt-1 font-head text-xs font-bold" style={{ color: c }}>{p.tag === "OBS" ? "A" : p.tag === "TARGET" ? "B" : p.tag}</div>
                  {isEnd && <div className="font-mono2 text-[10px] text-white/50">{Math.round(p.alt)} m</div>}
                  <div className="font-mono2 text-[10px] text-[#00f0ff]">{Math.round(p.cum)} km</div>
                </div>
              );
            })}
          </div>
          <div className="mt-1 text-[11px] text-white/35">Points issus de spot.mid[] (grand cercle). Le relief intermédiaire n'est pas fourni par le moteur.</div>
        </div>

        {/* Détails techniques — secondaire, replié */}
        <details className="anim-in mt-6 hud-panel p-0" style={{ animationDelay: "0.2s" }}>
          <summary className="flex cursor-pointer list-none items-center justify-between p-4">
            <span className="label-hud">Détails techniques (moteur V2) — données brutes</span>
            <ChevronDown size={16} className="text-white/50" />
          </summary>
          <div className="grid grid-cols-1 gap-x-8 gap-y-1.5 border-t border-white/10 p-4 text-sm md:grid-cols-2">
            {[
              ["Sous-score Air", num(v2?.atmosphere, 0)],
              ["σ effective / source", full?.atmSub ? <>{num(full.atmSub.sigma, 4)} <span className="text-white/40">({full.atmSub.sigmaSource || "—"})</span></> : ND],
              ["Transparence axe (V1)", num(raw._transp, 0, " /20")],
              ["Portée optique dVis", (() => { const it = (day.items || []).find((x) => x.name?.includes("Koschmieder")); return it ? <>{it.val} {it.unit}</> : ND; })()],
              ["Transmission 550 / 850nm", <>{num(full?.spectral?.transmission550, 3)} / {num(full?.spectral?.transmission850, 3)}</>],
              ["AOD colonne (bc)", num(raw.aod_bc, 3)],
              ["Blocage nuageux trajet", num(full?.cloudRes?.cloudBlockPct, 0, " %")],
              ["Nuages bas/moy/haut", <>{num(raw.cloud_low, 0)}/{num(raw.cloud_mid, 0)}/{num(raw.cloud_high, 0)} %</>],
              ["k effectif / régime", <>{num(full?.kEffective, 3)} · {full?.mirageRegime?.regime || "—"}</>],
              ["IPR (informatif)", full?.ipr ? num(full.ipr.ipr, 0) : ND],
              ["Éclairage / Δaz / élév.", <>{raw._lightingType || "—"} · {num(raw._sunTargetDiffDeg, 0, "°")} · {num(raw._sunAltDeg, 0, "°")}</>],
              ["Résolution eff. / Cn² / seeing / confiance", ND],
              ["Humidité 2m / 850hPa", <>{num(raw.rh, 0)} / {num(raw.rh_850, 0)} %</>],
              ["Pression SLP / PBL", <>{num(raw.slp, 1, " hPa")} · {num(raw.blh, 0, " m")}</>],
              ["Vent / direction", <>{num(raw.wind, 0)} km/h · {num(raw.wind_dir, 0, "°")}</>],
              ["Précipitations", num(raw.precip, 0, " %")],
            ].map(([k, v], i) => (
              <div key={i} className="flex items-center justify-between gap-3 border-b border-white/5 py-1">
                <span className="text-white/50">{k}</span><span className="font-mono2 text-right text-white/90">{v}</span>
              </div>
            ))}
          </div>
        </details>
      </div>
    </div>
  );
}
