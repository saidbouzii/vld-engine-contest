import React, { useMemo, useState, useEffect } from "react";
import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import { Panel, Gauge, ScoreBadge } from "@/components/hud";
import { useForecasts } from "@/context/ForecastContext";
import { verdict, scoreColor } from "@/engine/vldEngine";
import { api, HERO_SUNSET, HERO_PEAKS } from "@/lib/api";
import { Thermometer, Wind, Droplets, Eye, Mountain, Gauge as GaugeIcon, Trophy, NotebookPen, Compass, Sun } from "lucide-react";

const DAY_FMT = (d) => new Date(d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" }).replace(".", "");

export default function Home() {
  const { spots, forecasts, loadingFc } = useForecasts();
  const [journal, setJournal] = useState([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    api.get("/journal").then((r) => setJournal(r.data)).catch(() => {});
  }, []);

  // Best spot/day across all forecasts
  const best = useMemo(() => {
    let top = null;
    for (const s of spots) {
      const fc = forecasts[s.id];
      if (!fc || !fc.length) continue;
      fc.forEach((d, di) => {
        if (top == null || (d.score ?? 0) > top.score) top = { spot: s, day: d, di, score: d.score ?? 0 };
      });
    }
    return top;
  }, [spots, forecasts]);

  const featuredFc = best ? forecasts[best.spot.id] : null;
  const raw = best?.day?.raw || {};

  const weekData = useMemo(() => {
    if (!featuredFc) return [];
    return featuredFc.map((d) => ({ day: DAY_FMT(d.date), score: d.score ?? 0 }));
  }, [featuredFc]);

  const ranking = useMemo(() => {
    return spots
      .map((s) => {
        const fc = forecasts[s.id];
        const bestScore = fc && fc.length ? Math.max(...fc.map((d) => d.score ?? 0)) : 0;
        return { name: s.name, target: s.target, dist: s.dist_km, score: bestScore, color: s.color };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [spots, forecasts]);

  const topFactors = useMemo(() => {
    const items = best?.day?.items || [];
    return items.filter((i) => i.max > 0).slice(0, 4);
  }, [best]);

  const addNote = async () => {
    if (!note.trim() || !best) return;
    const entry = {
      spot_id: best.spot.id, spot_name: best.spot.name,
      date: new Date().toISOString().slice(0, 10),
      result: "note", score: Math.round(best.score), comment: note.trim(),
    };
    const r = await api.post("/journal", entry);
    setJournal([r.data, ...journal]);
    setNote("");
  };

  const clarity = raw.vis != null ? (raw.vis >= 40 ? "EXCELLENT" : raw.vis >= 20 ? "BONNE" : raw.vis >= 10 ? "MOYENNE" : "FAIBLE") : "—";

  if (!best && !loadingFc) {
    return (
      <Panel title="VLD Engine" className="anim-in">
        <div className="py-10 text-center text-white/60">Aucune donnée de prévision disponible pour vos spots.</div>
      </Panel>
    );
  }

  return (
    <div className="space-y-4">
      {/* HERO — Weekly Hunt */}
      <div className="hud-panel scanline anim-in relative overflow-hidden p-0">
        <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr]">
          <div className="relative z-10 p-6">
            <div className="label-hud text-[#00f0ff]">Weekly Hunt · Fenêtre optimale</div>
            <h1 className="mt-1 font-head text-2xl font-bold tracking-tight lg:text-3xl">
              {best?.spot?.name || "—"}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/60">
              <span>🎯 {best?.spot?.target || "—"}</span>
              <span>📏 {best?.spot?.dist_km} km</span>
              {raw._targetAz != null && <span>🧭 Azimut {Math.round(raw._targetAz)}°</span>}
              <span>📅 {best ? new Date(best.day.date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : "—"}</span>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-6">
              <Gauge value={best?.score ?? 0} label="VLD Score" />
              <div className="flex flex-col gap-2">
                {["Atmosphérique", "Visibilité", "Réfraction"].map((lab, i) => {
                  const icons = [<Sun key="s" size={16} />, <Eye key="e" size={16} />, <Mountain key="m" size={16} />];
                  return (
                    <div key={lab} className="flex items-center gap-2 text-sm text-white/70">
                      <span className="text-[#00f0ff]">{icons[i]}</span>{lab}
                    </div>
                  );
                })}
                <div className="mt-2 rounded-md border border-[#00f0ff]/25 bg-[#00f0ff]/5 px-3 py-1.5 font-head text-sm" style={{ color: scoreColor(best?.score ?? 0) }}>
                  {verdict(best?.score ?? 0)}
                </div>
              </div>
            </div>
          </div>

          <div className="relative min-h-[220px]">
            <img src={HERO_SUNSET} alt="Sommets" className="absolute inset-0 h-full w-full object-cover opacity-80" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#060c18] via-transparent to-transparent" />
            <div className="absolute bottom-3 right-4 text-right">
              <div className="label-hud text-[#ff00e5]">Cible verrouillée</div>
              <div className="font-head text-lg font-bold glow-magenta">{best?.spot?.target}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ROW: conditions + visibility + ranking */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Conditions atmosphériques" className="anim-in" style={{ animationDelay: "0.05s" }}>
          <div className="grid grid-cols-2 gap-3">
            <Metric icon={<Thermometer size={16} />} label="Température" value={raw.temp != null ? `${Math.round(raw.temp)}°C` : "—"} />
            <Metric icon={<Wind size={16} />} label="Vent" value={raw.wind != null ? `${Math.round(raw.wind)} km/h` : "—"} />
            <Metric icon={<Droplets size={16} />} label="Humidité" value={raw.rh != null ? `${Math.round(raw.rh)}%` : "—"} />
            <Metric icon={<GaugeIcon size={16} />} label="Pression" value={raw.slp != null ? `${Math.round(raw.slp)} hPa` : "—"} />
          </div>
          <div className="mt-3 flex items-center justify-between rounded-md border border-white/10 bg-white/[0.03] px-3 py-2">
            <span className="label-hud">Clarté optique</span>
            <span className="font-head font-bold" style={{ color: scoreColor(best?.score ?? 0) }}>
              {clarity} · {raw.vis != null ? `${Math.round(raw.vis)} km` : "—"}
            </span>
          </div>
        </Panel>

        <Panel title="Prévision visibilité · 7 jours" color="magenta" className="anim-in" style={{ animationDelay: "0.1s" }}>
          <div className="h-[150px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <AreaChart data={weekData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="vg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff00e5" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#ff00e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} width={30} />
                <Tooltip contentStyle={{ background: "#0a1120", border: "1px solid #ff00e5", borderRadius: 8, fontSize: 12 }} labelStyle={{ color: "#fff" }} />
                <Area type="monotone" dataKey="score" stroke="#ff00e5" strokeWidth={2} fill="url(#vg)" dot={{ r: 3, fill: "#ff00e5" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Classement communauté" className="anim-in" style={{ animationDelay: "0.15s" }}>
          <div className="space-y-1.5">
            {ranking.map((r, i) => (
              <div key={i} data-testid={`ranking-row-${i}`} className="flex items-center gap-2.5 rounded-md border border-white/8 bg-white/[0.02] px-2.5 py-1.5">
                <span className="flex h-6 w-6 items-center justify-center rounded font-head text-xs font-bold" style={{ color: i === 0 ? "#ffe600" : "#00f0ff", background: "rgba(255,255,255,0.04)" }}>
                  {i === 0 ? <Trophy size={13} /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-head text-sm">{r.name}</div>
                  <div className="truncate text-xs text-white/45">{r.target} · {r.dist} km</div>
                </div>
                <span className="font-head font-bold" style={{ color: scoreColor(r.score) }}>{Math.round(r.score)}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* ROW: scoring breakdown + journaling */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Décomposition du score · Facteurs clés" className="anim-in" style={{ animationDelay: "0.2s" }}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {topFactors.map((f, i) => {
              const pct = f.max > 0 ? Math.round((f.pts / f.max) * 100) : 0;
              const col = f.color === "green" ? "#39ff14" : f.color === "amber" ? "#ffe600" : "#ff003c";
              return (
                <div key={i} className="rounded-md border border-white/8 bg-white/[0.02] p-3">
                  <div className="label-hud truncate">{f.name}</div>
                  <div className="mt-1 font-head text-xl font-bold" style={{ color: col }}>{f.val}{f.unit}</div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: col, boxShadow: `0 0 6px ${col}` }} />
                  </div>
                  <div className="mt-1.5 truncate text-xs text-white/50">{f.verdict}</div>
                </div>
              );
            })}
          </div>
          {best?.day?.regimes?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {best.day.regimes.map((r, i) => (
                <span key={i} className="rounded-full border px-3 py-1 font-head text-xs" style={{ color: r.color, background: r.bg, borderColor: r.border }}>
                  {r.label} · {r.desc}
                </span>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Journal de session" color="magenta" className="anim-in" right={<NotebookPen size={15} className="text-[#ff00e5]" />} style={{ animationDelay: "0.25s" }}>
          <div className="flex gap-2">
            <input
              data-testid="journal-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addNote()}
              placeholder="Noter une observation…"
              className="flex-1 rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white outline-none focus:border-[#ff00e5]/50"
            />
            <button data-testid="journal-add" onClick={addNote} className="rounded-md border border-[#ff00e5]/40 bg-[#ff00e5]/10 px-3 font-head text-sm text-[#ff00e5] hover:bg-[#ff00e5]/20">
              Ajouter
            </button>
          </div>
          <div className="mt-3 max-h-[150px] space-y-1.5 overflow-y-auto">
            {journal.length === 0 && <div className="py-4 text-center text-sm text-white/40">Aucune entrée pour l'instant.</div>}
            {journal.map((j) => (
              <div key={j.id} className="rounded-md border border-white/8 bg-white/[0.02] px-2.5 py-1.5">
                <div className="flex items-center justify-between text-xs text-white/45">
                  <span>{j.date} · {j.spot_name}</span>
                  {j.score != null && <span style={{ color: scoreColor(j.score) }}>{j.score}/100</span>}
                </div>
                <div className="text-sm text-white/80">{j.comment}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Metric({ icon, label, value }) {
  return (
    <div className="rounded-md border border-white/8 bg-white/[0.02] p-2.5">
      <div className="flex items-center gap-1.5 text-[#00f0ff]">{icon}<span className="label-hud">{label}</span></div>
      <div className="mt-1 font-head text-lg font-bold">{value}</div>
    </div>
  );
}
