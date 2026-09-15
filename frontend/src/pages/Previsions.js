import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Panel, ScoreBadge, MiniGauge } from "@/components/hud";
import { useForecasts } from "@/context/ForecastContext";
import { scoreColor } from "@/engine/vldEngine";
import { Search, Cloud, Sun, Wind as WindIcon, Droplets, MapPin } from "lucide-react";

const DAY_COL = (d) => new Date(d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" }).replace(".", "");

const WINDOWS = [
  { key: "avg", label: "⭐ Moyenne" },
  { key: "0", label: "Lever" },
  { key: "1", label: "+1h" },
  { key: "2", label: "+2h" },
  { key: "3", label: "+3h" },
  { key: "eve-2", label: "-2h coucher" },
];

function scoreForWindow(fc, di, win) {
  const day = fc[di];
  if (!day) return null;
  if (win === "avg") return day.score;
  const hs = day.hourlyScores || {};
  if (win.startsWith("eve")) return hs["eve" + win.slice(3)] ?? day.score;
  return hs[parseFloat(win)] ?? day.score;
}

export default function Previsions() {
  const { spots, forecasts, loadingFc } = useForecasts();
  const navigate = useNavigate();
  const [win, setWin] = useState("1");
  const [query, setQuery] = useState("");

  const days = useMemo(() => {
    for (const s of spots) {
      const fc = forecasts[s.id];
      if (fc && fc.length) return fc.map((d) => d.date);
    }
    return [];
  }, [spots, forecasts]);

  const rows = useMemo(() => {
    return spots
      .filter((s) => !query || s.name.toLowerCase().includes(query.toLowerCase()) || (s.target || "").toLowerCase().includes(query.toLowerCase()))
      .map((s) => {
        const fc = forecasts[s.id];
        const scores = fc && fc.length ? fc.map((_, di) => scoreForWindow(fc, di, win)) : [];
        const bestScore = scores.length ? Math.max(...scores.filter((x) => x != null)) : null;
        return { spot: s, scores, bestScore };
      });
  }, [spots, forecasts, win, query]);

  // Reference raw from top-scoring spot/day for gauges & weather overview
  const refRaw = useMemo(() => {
    let top = null;
    for (const s of spots) {
      const fc = forecasts[s.id];
      if (!fc) continue;
      fc.forEach((d) => { if (top == null || (d.score ?? 0) > top.score) top = { score: d.score ?? 0, raw: d.raw }; });
    }
    return top?.raw || {};
  }, [spots, forecasts]);

  const transp = useMemo(() => {
    // recompute transparence axe value already stored on raw as _transp after scoring
    return refRaw._transp ?? null;
  }, [refRaw]);

  return (
    <div className="space-y-4">
      <Panel className="anim-in" brackets>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-head text-xl font-bold tracking-tight lg:text-2xl">
              <span className="glow-cyan">WEEKLY SPOT SCORES</span>
            </h1>
            <div className="label-hud mt-0.5">Grille /100 par matin · Source ERA5 / Open-Meteo</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />
              <input
                data-testid="spot-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Chercher un spot…"
                className="w-44 rounded-md border border-white/10 bg-white/[0.03] py-1.5 pl-8 pr-2 text-sm outline-none focus:border-[#00f0ff]/50"
              />
            </div>
            <select
              data-testid="window-select"
              value={win}
              onChange={(e) => setWin(e.target.value)}
              className="rounded-md border border-[#00f0ff]/30 bg-[#0a1120] py-1.5 px-2.5 font-head text-sm text-[#00f0ff] outline-none"
            >
              {WINDOWS.map((w) => <option key={w.key} value={w.key}>{w.label}</option>)}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-separate" style={{ borderSpacing: "0 6px" }}>
            <thead>
              <tr className="label-hud text-left">
                <th className="px-2 py-1 font-normal">Spot</th>
                <th className="px-2 py-1 font-normal">Cible</th>
                <th className="px-2 py-1 text-right font-normal">Dist.</th>
                <th className="px-2 py-1 text-center font-normal">Best</th>
                {days.map((d, i) => <th key={i} className="px-1 py-1 text-center font-normal">{DAY_COL(d)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ spot, scores, bestScore }, ri) => (
                <tr key={spot.id} data-testid={`prev-row-${ri}`}>
                  <td className="rounded-l-md border-y border-l border-white/8 bg-white/[0.02] px-2 py-2">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: spot.color, boxShadow: `0 0 6px ${spot.color}` }} />
                      <span className="font-head text-sm">{spot.name}</span>
                    </div>
                  </td>
                  <td className="border-y border-white/8 bg-white/[0.02] px-2 py-2 text-sm text-white/60">{spot.target}</td>
                  <td className="border-y border-white/8 bg-white/[0.02] px-2 py-2 text-right font-mono2 text-sm text-white/60">{spot.dist_km}km</td>
                  <td className="border-y border-white/8 bg-white/[0.02] px-2 py-2 text-center">
                    <span className="font-head font-bold" style={{ color: scoreColor(bestScore ?? 0) }}>{bestScore != null ? Math.round(bestScore) : "—"}</span>
                  </td>
                  {days.map((_, di) => (
                    <td key={di} className={`border-y border-white/8 bg-white/[0.02] px-1 py-1.5 ${di === days.length - 1 ? "rounded-r-md border-r" : ""}`} style={{ minWidth: 54 }}>
                      <div
                        role="button"
                        tabIndex={0}
                        title="Voir le détail du score V2"
                        onClick={() => navigate(`/score/${spot.id}/${di}`)}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); navigate(`/score/${spot.id}/${di}`); } }}
                        className="cursor-pointer rounded outline-none transition-transform hover:scale-[1.06] focus:ring-2 focus:ring-[#00f0ff]/60"
                        data-testid={`prev-badge-btn-${ri}-${di}`}
                      >
                        <ScoreBadge score={scores[di]} size="sm" testid={`prev-badge-${ri}-${di}`} />
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={11} className="py-8 text-center text-white/40">{loadingFc ? "Chargement des prévisions…" : "Aucun spot."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Panel title="Weather Overview" className="anim-in" style={{ animationDelay: "0.05s" }}>
          <div className="grid grid-cols-2 gap-2">
            <Ov icon={<Sun size={18} />} label="Nuages bas" value={refRaw.cloud_low != null ? `${Math.round(refRaw.cloud_low)}%` : "—"} />
            <Ov icon={<Cloud size={18} />} label="Nuages moy." value={refRaw.cloud_mid != null ? `${Math.round(refRaw.cloud_mid)}%` : "—"} />
            <Ov icon={<WindIcon size={18} />} label="Vent" value={refRaw.wind != null ? `${Math.round(refRaw.wind)} km/h` : "—"} />
            <Ov icon={<Droplets size={18} />} label="PWV" value={refRaw.pwv != null ? `${Math.round(refRaw.pwv)} mm` : "—"} />
          </div>
        </Panel>

        <Panel title="Visibility Forecast Gauges" color="magenta" className="anim-in md:col-span-2" style={{ animationDelay: "0.1s" }}>
          <div className="flex flex-wrap items-center justify-around gap-3">
            <MiniGauge value={refRaw.aod_bc != null ? refRaw.aod_bc : null} max={1} label={refRaw.aod_bc != null ? "AOD 550nm" : "AOD indispo."} color="#ff00e5" />
            <MiniGauge value={transp != null ? transp : 0} max={20} label="Clarté Koschmieder" unit="" color="#00f0ff" />
            <MiniGauge value={refRaw.spread != null ? Math.max(0, refRaw.spread) : 0} max={20} label="Dew point spread" unit="°" color="#39ff14" />
            <MiniGauge value={refRaw.k_bislin != null ? refRaw.k_bislin : 0} max={0.45} label="Réfraction κ" color="#ffe600" />
          </div>
        </Panel>

        <Panel title="Spot Finder" className="anim-in" right={<MapPin size={15} className="text-[#00f0ff]" />} style={{ animationDelay: "0.15s" }}>
          <div className="space-y-1.5">
            {rows.slice(0, 4).map(({ spot, bestScore }, i) => (
              <div key={spot.id} className="flex items-center justify-between rounded-md border border-white/8 bg-white/[0.02] px-2.5 py-1.5">
                <div className="min-w-0">
                  <div className="truncate font-head text-sm">{spot.name}</div>
                  <div className="font-mono2 text-xs text-white/45">{spot.obs.lat.toFixed(3)}, {spot.obs.lon.toFixed(3)}</div>
                </div>
                <span className="font-head font-bold" style={{ color: scoreColor(bestScore ?? 0) }}>{bestScore != null ? Math.round(bestScore) : "—"}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Ov({ icon, label, value }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-md border border-white/8 bg-white/[0.02] p-2.5">
      <span className="text-[#00f0ff]">{icon}</span>
      <span className="font-head text-base font-bold">{value}</span>
      <span className="label-hud text-center leading-tight">{label}</span>
    </div>
  );
}
