import React, { useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useForecasts } from "@/context/ForecastContext";
import { Gauge } from "@/components/hud";
import { scoreColor, verdict, haversineKm } from "@/engine/vldEngine";
import { Eye, Cloud, CloudRain, Droplets, Wind, Gauge as GaugeIcon, Thermometer, Snowflake, Sun, Mountain, ArrowLeft, Radar } from "lucide-react";

const MTN1 = "https://customer-assets-cm19k8pv.emergentagent.net/job_distance-lens-3/artifacts/2it0mqe9_file_00000000f3d08211bb389b16ff372f8d.png";
const MTN2 = "https://customer-assets-cm19k8pv.emergentagent.net/job_distance-lens-3/artifacts/zf0qcq17_file_000000007ed4822fab783cfbc7863c18.png";
const DIRS = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
const ND = <span className="text-white/35">N/D</span>;
const nv = (x, dp = 0) => (x == null || isNaN(x) ? null : Number(x).toFixed(dp));

export default function DetailScore() {
  const { spotId, dayIndex } = useParams();
  const navigate = useNavigate();
  const { spots, forecasts, loadingFc } = useForecasts();
  const spot = spots.find((s) => s.id === spotId);
  const fc = forecasts[spotId];
  const day = fc && fc[Number(dayIndex)] ? fc[Number(dayIndex)] : null;
  const v2 = day?._v2 || null, full = day?._v2full || null, raw = day?.raw || {};

  const trajet = useMemo(() => {
    if (!spot) return [];
    const pts = [{ tag: "A", lat: spot.obs.lat, lon: spot.obs.lon, alt: spot.obs.alt }];
    (spot.mid || []).forEach((m, i) => pts.push({ tag: `P${i + 1}`, lat: m.lat, lon: m.lon, alt: m.alt ?? 0 }));
    pts.push({ tag: "B", lat: spot.tgt.lat, lon: spot.tgt.lon, alt: spot.tgt.alt });
    let cum = 0; return pts.map((p, i) => { if (i) cum += haversineKm(pts[i - 1].lat, pts[i - 1].lon, p.lat, p.lon); return { ...p, cum }; });
  }, [spot]);

  if (!spot || !day) return (
    <div className="hud-panel p-10 text-center">
      <button data-testid="back-to-previsions" onClick={() => navigate("/previsions")} className="mb-4 text-[#00f0ff]">← Retour aux Prévisions</button>
      <div className="text-white/50">{loadingFc ? "Chargement du snapshot moteur…" : "Snapshot indisponible."}</div>
    </div>
  );

  const synth = v2?.synthesis ?? 0, legacy = day._v1Score, col = scoreColor(synth);
  const totalDist = trajet.length ? trajet[trajet.length - 1].cum : (spot.dist_km || 1);
  const koschItem = (day.items || []).find((x) => x.name?.includes("Koschmieder"));
  const dVis = koschItem ? `${koschItem.val} ${koschItem.unit}` : null;
  const windDir = raw.wind_dir != null ? DIRS[Math.round(raw.wind_dir / 45) % 8] : null;
  const dRH = (raw.rh_alt ?? raw.rh) != null && raw.rh_850 != null ? (raw.rh_alt ?? raw.rh) - raw.rh_850 : null;
  const solAngle = raw._sunAltDeg;
  const regimeKey = full?.regimeRes?.breakdown?.[0]?.key;
  const regimeBonus = full?.regimeRes?.bonusPct;
  const hasRegime = regimeKey && regimeBonus > 0;

  const COMPS = [
    { k: "atmosphere", l: "Atmosphère", w: 30, c: "#00f0ff" },
    { k: "resolutionEffective", l: "Résolution effective", w: 22, c: "#ff00e5", note: "(turbulence + optique)" },
    { k: "cloud", l: "Nuages", w: 18, c: "#a5f3fc" },
    { k: "refraction", l: "Réfraction", w: 15, c: "#ff00e5" },
    { k: "solar", l: "Géométrie solaire", w: 15, c: "#ffe600" },
  ];

  return (
    <div className="space-y-4" data-testid="detail-score-page">
      {/* contexte + retour */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="label-hud text-[#00f0ff]">Détail du score V2 · {spot.name} → {spot.target} · {Math.round(totalDist)} km</div>
        </div>
        <button data-testid="back-to-previsions" onClick={() => navigate("/previsions")} className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 font-head text-sm text-white/80 hover:border-[#00f0ff]/50 hover:text-[#00f0ff]"><ArrowLeft size={15} /> Retour aux Prévisions</button>
      </div>

      {/* BANDE 1 */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.55fr_1fr]">
        {/* 12 cartes */}
        <div className="hud-panel p-4">
          <div className="mb-3 label-hud text-[#00f0ff]">Synthèse météo — analyse & scores</div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Card icon={<Eye size={15} />} t="Transparence" s="Axe mi-trajet" v={nv(raw._transp, 1)} u=" /20" pct={raw._transp != null ? raw._transp / 20 * 100 : null} c="#00f0ff" />
            <Card icon={<Cloud size={15} />} t="Nuages bas" s="< 2 km" v={nv(raw.cloud_low)} u="%" pct={raw.cloud_low} c="#a5f3fc" bars />
            <Card icon={<Cloud size={15} />} t="Nuages moyens" s="2 – 6 km" v={nv(raw.cloud_mid)} u="%" pct={raw.cloud_mid} c="#a5f3fc" bars />
            <Card icon={<Cloud size={15} />} t="Nuages hauts" s="> 6 km" v={nv(raw.cloud_high)} u="%" pct={raw.cloud_high} c="#a5f3fc" bars />
            <Card icon={<GaugeIcon size={15} />} t="Pression SLP" s="hPa" v={nv(raw.slp, 1)} u=" hPa" pct={raw.slp != null ? Math.min(100, Math.max(0, (raw.slp - 990) / 50 * 100)) : null} c="#00f0ff" />
            <Card icon={<Wind size={15} />} t="Vent" s={windDir ? `${windDir} · km/h` : "km/h + dir"} v={nv(raw.wind)} u=" km/h" compass={raw.wind_dir} c="#00f0ff" />
            <Card icon={<Droplets size={15} />} t="Humidité" s="%" v={nv(raw.rh)} u="%" pct={raw.rh} c="#00f0ff" />
            <Card icon={<CloudRain size={15} />} t="Précipitations" s="%" v={nv(raw.precip)} u="%" pct={raw.precip} c="#ff00e5" bars />
            <Card icon={<Mountain size={15} />} t="PBL / couche limite" s="m" v={nv(raw.blh)} u=" m" pct={raw.blh != null ? Math.min(100, raw.blh / 2500 * 100) : null} c="#39ff14" />
            <Card icon={<Thermometer size={15} />} t="ΔRH gradient" s="% / km" v={dRH != null ? nv(dRH, 1) : null} u="%" pct={dRH != null ? Math.min(100, Math.abs(dRH) * 3) : null} c="#ff00e5" mag />
            <Card icon={<Snowflake size={15} />} t="Extinction Koschmieder" s={dVis ? "portée" : "Points + portée"} v={full?.atmSub?.sigma != null ? Number(full.atmSub.sigma).toFixed(3) : null} u={dVis ? ` | ${dVis}` : ""} pct={full?.atmSub?.sigma != null ? Math.min(100, full.atmSub.sigma * 400) : null} c="#00f0ff" />
            <Card icon={<Sun size={15} />} t="Géométrie solaire" s="Angle + qualité" v={solAngle != null ? nv(solAngle) : null} u="°" extra={raw._lightingType || null} pct={v2?.solar} c="#ffe600" />
          </div>
        </div>

        {/* Note globale + composantes + régime */}
        <div className="hud-panel p-4">
          <div className="mb-2 label-hud text-[#00f0ff]">Note globale</div>
          <div className="flex items-center gap-4">
            <Gauge value={synth} size={150} stroke={11} label="" centerIcon={
              <div className="flex flex-col items-center"><div className="font-head text-4xl font-bold" style={{ color: col, textShadow: `0 0 14px ${col}aa` }} data-testid="detail-synthesis-score">{Math.round(synth)}</div><div className="label-hud text-white/40">/ 100</div></div>
            } />
            <div className="flex-1 space-y-2">
              {COMPS.map((it) => { const val = v2 ? v2[it.k] : null; const vc = val != null ? scoreColor(val) : "#3a4553";
                return (
                  <div key={it.k} data-testid={`subscore-${it.k}`} className="flex items-center gap-2">
                    <span className="w-24 shrink-0 truncate text-[11px] text-white/70">{it.l}{it.note && <span className="text-white/35"> {it.note}</span>}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full" style={{ width: `${val ?? 0}%`, background: it.c, boxShadow: `0 0 6px ${it.c}` }} /></div>
                    <span className="w-9 text-right font-head text-xs font-bold" style={{ color: vc }}>{val != null ? `${Math.round(val)}` : "N/D"}</span>
                    <span className="w-8 text-right text-[11px] text-white/45">{it.w}%</span>
                  </div>
                ); })}
            </div>
          </div>
          <div className="mt-1 text-center text-[10px] text-white/40" data-testid="detail-final-legacy">v2.score.final (legacy/V1): {legacy != null ? Math.round(legacy) : "—"} · {verdict(synth)}</div>
          <div className="mt-3 border-t border-white/10 pt-3">
            <div className="mb-2 label-hud text-[#00f0ff]">Régime atmosphérique</div>
            {hasRegime ? (
              <div className="flex items-center gap-3" data-testid="detail-regime">
                <div className="flex flex-1 items-center gap-3 rounded-lg border border-[#00f0ff]/25 bg-[#00f0ff]/5 px-4 py-2.5">
                  <Wind size={18} className="text-[#00f0ff]" />
                  <span className="font-head text-lg font-bold tracking-wide glow-cyan">{regimeKey.toUpperCase()}</span>
                </div>
                <span className="rounded-md border border-[#39ff14]/50 bg-[#39ff14]/10 px-2.5 py-1 font-head font-bold text-[#39ff14]">+{Math.round(regimeBonus)}</span>
                <span className="text-xs text-white/50">Conditions favorables</span>
              </div>
            ) : (
              <div className="rounded-lg border border-white/10 bg-white/[0.02] px-4 py-2.5 text-sm text-white/40" data-testid="detail-regime">Aucun bonus/malus applicable (règles V2)</div>
            )}
          </div>
        </div>
      </div>

      {/* BANDE 2 */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Mountain cartography */}
        <div className="hud-panel relative overflow-hidden p-4">
          <div className="mb-2 flex items-center justify-between"><span className="label-hud text-[#00f0ff] flex items-center gap-2"><Mountain size={14} /> Mountain Cartography Mapping</span><span className="label-hud text-white/45">Distance : {Math.round(totalDist)} km</span></div>
          <div className="relative h-56">
            <img src={MTN1} alt="" className="pointer-events-none absolute inset-x-0 bottom-6 w-full object-contain opacity-70" style={{ maskImage: "linear-gradient(to bottom, black 70%, transparent)" }} />
            <svg viewBox="0 0 1000 180" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><line x1="15" y1="140" x2="985" y2="55" stroke="#00f0ff" strokeWidth="1.5" strokeDasharray="7 6" opacity="0.6" /></svg>
            {trajet.map((p, i) => { const x = 1.5 + (p.cum / (totalDist || 1)) * 97; const isEnd = p.tag === "A" || p.tag === "B"; const c = p.tag === "A" ? "#00f0ff" : p.tag === "B" ? "#ff00e5" : "#ffe600";
              return (<div key={i} className="absolute -translate-x-1/2 text-center" style={{ left: `${x}%`, top: p.tag === "B" ? "22%" : p.tag === "A" ? "72%" : "48%" }}>
                <div className="mx-auto h-2.5 w-2.5 rounded-full" style={{ background: c, boxShadow: `0 0 9px ${c}` }} />
                <div className="mt-0.5 font-head text-[11px] font-bold" style={{ color: c }}>{p.tag === "A" ? "Point A" : p.tag === "B" ? "Point B" : p.tag}</div>
                {isEnd && <div className="font-mono2 text-[9px] text-white/55">{Math.round(p.alt)} m · {Math.round(p.cum)} km</div>}
              </div>); })}
            <div className="absolute inset-x-0 bottom-0 text-center text-[11px] font-head text-[#ffe600]">⚠ Gradients Température / Nuages / Humidité : données insuffisantes — profil non spatialisé par V2</div>
          </div>
        </div>

        {/* Visibility simulation */}
        <div className="hud-panel relative overflow-hidden p-4">
          <div className="mb-2 flex items-center justify-between"><span className="label-hud text-[#00f0ff] flex items-center gap-2"><Eye size={14} /> Visibility Simulation</span>
            <span className="flex gap-3 text-[10px]"><span className="text-[#ff00e5]">— Extinction Koschmieder</span><span className="text-[#00f0ff]">— Réfraction</span></span></div>
          <div className="relative h-56">
            <img src={MTN2} alt="" className="pointer-events-none absolute inset-x-0 bottom-6 w-full object-contain opacity-70" style={{ maskImage: "linear-gradient(to bottom, black 70%, transparent)" }} />
            {/* observateur A + cible B (réels) */}
            <div className="absolute left-[4%] top-[62%] text-center"><div className="mx-auto h-2.5 w-2.5 rounded-full bg-[#00f0ff]" style={{ boxShadow: "0 0 9px #00f0ff" }} /><div className="font-head text-[11px] text-[#00f0ff]">Observateur</div><div className="font-mono2 text-[9px] text-white/55">{Math.round(spot.obs.alt)} m</div></div>
            <div className="absolute right-[8%] top-[24%] text-center"><div className="mx-auto h-2.5 w-2.5 rounded-full bg-[#ff00e5]" style={{ boxShadow: "0 0 9px #ff00e5" }} /><div className="font-head text-[11px] text-[#ff00e5]">Cible</div><div className="font-mono2 text-[9px] text-white/55">{Math.round(spot.tgt.alt)} m</div></div>
            <svg viewBox="0 0 1000 180" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><line x1="40" y1="130" x2="920" y2="50" stroke="#00f0ff" strokeWidth="1.5" strokeDasharray="7 6" opacity="0.5" /></svg>
          </div>
          <div className="mt-1 grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="rounded border border-white/10 bg-white/[0.03] p-1.5"><div className="label-hud">Koschmieder σ</div><div className="font-head text-[#ff00e5]">{full?.atmSub?.sigma != null ? Number(full.atmSub.sigma).toFixed(3) : "N/D"}</div></div>
            <div className="rounded border border-white/10 bg-white/[0.03] p-1.5"><div className="label-hud">Réfraction κ</div><div className="font-head text-[#00f0ff]">{raw.k_bislin != null ? Number(raw.k_bislin).toFixed(3) : "N/D"}</div></div>
            <div className="rounded border border-white/10 bg-white/[0.03] p-1.5"><div className="label-hud">Turbulence /10</div><div className="font-head text-white/40">N/D</div></div>
          </div>
          <div className="mt-1 text-center text-[10px] text-[#ffe600]">Courbes extinction/réfraction : valeurs ponctuelles réelles — profil spatial non calculé par V2</div>
        </div>
      </div>

      {/* BANDE 3 — footer */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="hud-panel p-3" data-testid="kfactor-panel">
          <div className="flex items-center gap-2 label-hud text-[#00f0ff]"><Radar size={14} /> Atmospheric Refraction & K-Factor</div>
          <div className="mt-1 flex items-baseline gap-2"><span className="font-head text-2xl font-bold text-[#00f0ff]" data-testid="kfactor-value">{raw.k_bislin != null ? Number(raw.k_bislin).toFixed(3) : "N/D"}</span><span className="text-xs text-white/45">κ (0–1) · source {raw.k_source === "era5" ? "ERA5 niveaux" : "Bislin"}</span></div>
        </div>
        <div className="hud-panel p-3"><div className="label-hud text-[#00f0ff]">Extinction / portée optique</div><div className="mt-1 font-head text-lg text-white/90">{dVis || "N/D"}</div></div>
        <div className="hud-panel p-3"><div className="label-hud text-[#00f0ff]">Snapshot</div><div className="mt-1 text-sm text-white/70">{raw._obsDate ? new Date(raw._obsDate).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"} · {day.date ? new Date(day.date).toLocaleDateString("fr-FR", { weekday: "short" }) : ""}</div></div>
      </div>
    </div>
  );
}

function Card({ icon, t, s, v, u, pct, c = "#00f0ff", bars, mag, compass, extra }) {
  return (
    <div className="relative rounded-lg border p-2.5" style={{ borderColor: mag ? "rgba(255,0,229,0.3)" : "rgba(0,240,255,0.18)", background: "rgba(6,12,24,0.55)" }}>
      <div className="flex items-start justify-between">
        <div className="min-w-0"><div className="flex items-center gap-1.5" style={{ color: c }}>{icon}<span className="truncate text-[11px] font-semibold uppercase tracking-wide text-white/80">{t}</span></div><div className="label-hud truncate">{s}</div></div>
        {compass != null && (<svg width="26" height="26" viewBox="0 0 26 26"><circle cx="13" cy="13" r="11" fill="none" stroke="rgba(0,240,255,0.3)" /><g transform={`rotate(${compass} 13 13)`}><polygon points="13,3 10,14 16,14" fill="#00f0ff" /></g></svg>)}
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-1">
        <div className="font-head text-xl font-bold leading-none" style={{ color: c }} data-testid={`card-${t}`}>{v != null ? v : <span className="text-white/35 text-base">N/D</span>}<span className="text-[11px] text-white/45">{v != null ? u : ""}</span></div>
        {v != null && (bars ? (
          <div className="flex items-end gap-0.5">{[0.4, 0.7, 0.5, 0.9, 0.6, 1].map((h, i) => <span key={i} style={{ height: `${6 + h * (pct ?? 0) / 100 * 16}px`, width: 3, background: c, opacity: 0.8, boxShadow: `0 0 4px ${c}` }} className="rounded-sm" />)}</div>
        ) : pct != null ? (
          <svg width="46" height="16" viewBox="0 0 46 16"><polyline points={`0,${16 - pct / 100 * 12} 15,${16 - Math.min(100, pct * 1.1) / 100 * 12} 30,${16 - pct / 100 * 12} 46,${16 - Math.min(100, pct * 0.9) / 100 * 12}`} fill="none" stroke={c} strokeWidth="1.5" opacity="0.85" /></svg>
        ) : null)}
      </div>
      {extra && <div className="mt-0.5 text-[10px] text-white/45">{extra}</div>}
    </div>
  );
}
