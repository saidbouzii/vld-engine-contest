import React, { useMemo, useState, useEffect } from "react";
import { AreaChart, Area, ResponsiveContainer, Tooltip } from "recharts";
import { CornerBrackets, Gauge } from "@/components/hud";
import { useForecasts } from "@/context/ForecastContext";
import { verdict, scoreColor } from "@/engine/vldEngine";
import { api } from "@/lib/api";
import { Thermometer, Wind, Droplets, Eye, Mountain, Sun, Trophy, NotebookPen, Calculator, CloudSun, ChevronDown } from "lucide-react";

const DAY_FMT = (d) => new Date(d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" }).replace(".", "");

const getHomeWallpaper = () => {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 17) return "/vld-day.jpg";
  if (hour >= 17 && hour < 21) return "/vld-sunset.jpg";
  return "/vld-night.jpg";
};

export default function Home() {
  const { spots, forecasts, loadingFc } = useForecasts();
  const [journal, setJournal] = useState([]);
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [heroWallpaper, setHeroWallpaper] = useState(getHomeWallpaper);

  useEffect(() => {
    api.get("/journal").then((r) => setJournal(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const updateWallpaper = () => setHeroWallpaper(getHomeWallpaper());
    updateWallpaper();
    const intervalId = window.setInterval(updateWallpaper, 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, []);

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

  // Featured = user-selected spot (best day of it) or global best
  const featured = useMemo(() => {
    const sid = selectedId || best?.spot?.id;
    const spot = spots.find((s) => s.id === sid) || best?.spot;
    if (!spot) return null;
    const fc = forecasts[spot.id];
    if (!fc || !fc.length) return best;
    let bd = null, bdi = 0;
    fc.forEach((d, di) => { if (bd == null || (d.score ?? 0) > (bd.score ?? 0)) { bd = d; bdi = di; } });
    return { spot, day: bd, di: bdi, score: bd.score ?? 0, fc };
  }, [selectedId, best, spots, forecasts]);

  const raw = featured?.day?.raw || {};
  const featuredFc = featured?.fc || (featured ? forecasts[featured.spot.id] : null);

  const optimalTime = useMemo(() => {
    const hs = featured?.day?.hourlyScores;
    if (!hs) return null;
    let bestH = null, bestV = -1;
    for (let h = 0; h < 24; h++) {
      const v = hs["abs_" + h];
      const elev = hs["abs_" + h + "_elev"];
      if (v != null && elev != null && elev > 0 && v > bestV) { bestV = v; bestH = h; }
    }
    return bestH != null ? `${String(bestH).padStart(2, "0")}:00` : null;
  }, [featured]);

  const weekData = useMemo(() => (featuredFc || []).map((d) => ({ day: DAY_FMT(d.date), score: d.score ?? 0 })), [featuredFc]);

  const ranking = useMemo(() =>
    spots.map((s) => {
      const fc = forecasts[s.id];
      const sc = fc && fc.length ? Math.max(...fc.map((d) => d.score ?? 0)) : 0;
      return { name: s.name, score: sc };
    }).sort((a, b) => b.score - a.score).slice(0, 4)
  , [spots, forecasts]);

  const factors = useMemo(() => (featured?.day?.items || []).filter((i) => i.max > 0).sort((a, b) => (b.pts / b.max) - (a.pts / a.max)).slice(0, 2), [featured]);

  // Sous-scores V2 réels pour les 3 piliers (Air / Nuages / Réfraction)
  const v2 = featured?.day?._v2 || null;
  const pillars = useMemo(() => ([
    { icon: <Sun size={14} />, label: "Air", value: v2?.atmosphere },
    { icon: <Eye size={14} />, label: "Nuages", value: v2?.cloud },
    { icon: <Mountain size={14} />, label: "Réfract.", value: v2?.refraction },
  ]), [v2]);

  const clarity = raw.vis != null ? (raw.vis >= 40 ? "EXCELLENT" : raw.vis >= 20 ? "BONNE" : raw.vis >= 10 ? "MOYENNE" : "FAIBLE") : "—";
  const sky = raw.cloud_low != null ? (raw.cloud_low < 15 ? "Dégagé" : raw.cloud_low < 45 ? "Voilé" : "Couvert") : "—";

  const addNote = async () => {
    if (!note.trim() || !featured) return;
    const entry = { spot_id: featured.spot.id, spot_name: featured.spot.name, date: new Date().toISOString().slice(0, 10), result: "note", score: Math.round(featured.score), comment: note.trim() };
    const r = await api.post("/journal", entry);
    setJournal([r.data, ...journal]); setNote(""); setShowNote(false);
  };

  if (!best && !loadingFc) {
    return <div className="hud-panel p-10 text-center text-white/60">Aucune donnée de prévision disponible.</div>;
  }

  const col = scoreColor(featured?.score ?? 0);

  return (
    <div className="space-y-3">
      {/* ═══ HERO ═══ */}
      <div className="hud-panel scanline anim-in relative overflow-hidden p-0">
        {/* background photo */}
        <div className="absolute inset-0">
          <img
            src={heroWallpaper}
            alt="Paysage de montagne adapté à l'heure locale"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#050a14] via-[#050a14]/70 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050a14]/90 via-transparent to-[#050a14]/40" />
        </div>

        <div className="relative z-10 flex flex-col p-4 lg:p-5">
          {/* top bar */}
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h1 className="font-head text-lg font-bold tracking-tight glow-cyan lg:text-xl">
                WEEKLY HUNT <span className="text-white/50">|</span> <span className="text-white">{featured?.spot?.name}</span>
              </h1>
              <div className="label-hud mt-0.5 text-white/70">
                CIBLE: {featured?.spot?.target} · DATE: {featured ? new Date(featured.day.date).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }) : "—"}
                {optimalTime && <> · <span className="text-[#00f0ff]">OPTIMAL: {optimalTime}</span></>}
              </div>
            </div>
            <div className="relative shrink-0">
              <select
                data-testid="spot-select"
                value={selectedId || best?.spot?.id || ""}
                onChange={(e) => setSelectedId(e.target.value)}
                className="appearance-none rounded-md border border-[#00f0ff]/30 bg-[#0a1120]/90 py-1.5 pl-3 pr-8 font-head text-xs text-[#00f0ff] outline-none"
              >
                {spots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#00f0ff]" />
            </div>
          </div>

          {/* left score panel ~ 1/3 */}
          <div className="w-full max-w-[380px]">
            <div className="hud-panel relative bg-[#050a14]/75 p-3.5">
              <CornerBrackets />
              {/* score row */}
              <div className="flex items-center gap-3">
                <Gauge value={featured?.score ?? 0} size={116} stroke={9} label="" centerIcon={<Eye size={30} />} />
                <div className="flex flex-col gap-2">
                  <div>
                    <div className="label-hud">VLD SCORE</div>
                    <div className="font-head text-3xl font-bold leading-none" style={{ color: col }}>{Math.round(featured?.score ?? 0)}<span className="text-lg text-white/40">/100</span></div>
                  </div>
                  <div className="flex gap-3">
                    {pillars.map((p) => (
                      <div key={p.label} className="flex flex-col items-center gap-0.5 text-white/70">
                        <span className="text-[#00f0ff]">{p.icon}</span>
                        <span className="text-[9px] uppercase tracking-wider text-white/50">{p.label}</span>
                        <span className="font-head text-xs font-bold" style={{ color: p.value != null ? scoreColor(p.value) : "#52525b" }}>
                          {p.value != null ? Math.round(p.value) : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="rounded border border-white/10 px-2 py-0.5 text-center font-head text-xs" style={{ color: col }}>{verdict(featured?.score ?? 0)}</div>
                </div>
              </div>

              {/* metrics + visibility */}
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <div className="rounded-md border border-white/10 bg-white/[0.03] p-2">
                  <div className="label-hud mb-1.5 text-[#00f0ff]">Conditions</div>
                  <MetricRow icon={<Thermometer size={12} />} label="Temp" value={raw.temp != null ? `${Math.round(raw.temp)}°C` : "—"} />
                  <MetricRow icon={<Wind size={12} />} label="Vent" value={raw.wind != null ? `${Math.round(raw.wind)} km/h` : "—"} />
                  <MetricRow icon={<Droplets size={12} />} label="Humid." value={raw.rh != null ? `${Math.round(raw.rh)}%` : "—"} />
                  <MetricRow icon={<Eye size={12} />} label="Clarté" value={clarity} valueColor={col} />
                </div>
                <div className="rounded-md border border-[#ff00e5]/20 bg-white/[0.03] p-2">
                  <div className="label-hud mb-1 text-[#ff00e5]">Score 7j /100</div>
                  <div className="h-[64px] w-full">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      <AreaChart data={weekData} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
                        <defs>
                          <linearGradient id="vg" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#ff00e5" stopOpacity={0.55} />
                            <stop offset="100%" stopColor="#ff00e5" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <Tooltip contentStyle={{ background: "#0a1120", border: "1px solid #ff00e5", borderRadius: 6, fontSize: 11, padding: "2px 6px" }} labelStyle={{ display: "none" }} />
                        <Area type="monotone" dataKey="score" stroke="#ff00e5" strokeWidth={1.8} fill="url(#vg)" dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-0.5 text-center font-head text-sm font-bold" style={{ color: col }}>{raw.vis != null ? `${Math.round(raw.vis)} km` : "—"}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ═══ BOTTOM ROW — 4 compact widgets ═══ */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Widget title="Classement de mes spots" icon={<Trophy size={14} />} delay="0.05s">
          {ranking.map((r, i) => (
            <div key={i} data-testid={`ranking-row-${i}`} className="flex items-center justify-between py-0.5 text-sm">
              <span className="truncate"><span className="mr-1.5 font-head" style={{ color: i === 0 ? "#ffe600" : "#00f0ff" }}>{i + 1}.</span>{r.name}</span>
              <span className="font-head font-bold" style={{ color: scoreColor(r.score) }}>{Math.round(r.score)}</span>
            </div>
          ))}
        </Widget>

        <Widget title="Journaling" icon={<NotebookPen size={14} />} color="magenta" delay="0.1s"
          right={<button data-testid="journal-toggle" onClick={() => setShowNote((v) => !v)} className="rounded border border-[#ff00e5]/40 px-1.5 py-0.5 text-[10px] font-head text-[#ff00e5] hover:bg-[#ff00e5]/15">New</button>}>
          {showNote && (
            <div className="mb-1.5 flex gap-1">
              <input data-testid="journal-input" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addNote()} placeholder="Note…" className="w-full rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-xs outline-none focus:border-[#ff00e5]/50" />
              <button data-testid="journal-add" onClick={addNote} className="rounded bg-[#ff00e5]/15 px-1.5 text-xs font-head text-[#ff00e5]">OK</button>
            </div>
          )}
          {journal.length === 0 ? <div className="py-1 text-xs text-white/40">Aucune entrée.</div> :
            journal.slice(0, 3).map((j) => (
              <div key={j.id} className="truncate py-0.5 text-xs text-white/70"><span className="text-white/40">{j.date}</span> · {j.comment}</div>
            ))}
        </Widget>

        <Widget title="Scoring" icon={<Calculator size={14} />} delay="0.15s">
          {factors.map((f, i) => (
            <div key={i} className="flex items-center justify-between py-0.5 text-sm">
              <span className="truncate text-white/70">{f.name}</span>
              <span className="font-head font-bold" style={{ color: f.color === "green" ? "#39ff14" : f.color === "amber" ? "#ffe600" : "#ff003c" }}>{Math.round((f.pts / f.max) * 100)}<span className="text-white/40">/100</span></span>
            </div>
          ))}
          <div className="mt-1 flex items-center justify-between border-t border-white/10 pt-1 text-sm">
            <span className="label-hud">Overall</span>
            <span className="font-head font-bold" style={{ color: col }}>{Math.round(featured?.score ?? 0)}/100</span>
          </div>
        </Widget>

        <Widget title="Météo d'une montagne" icon={<CloudSun size={14} />} color="magenta" delay="0.2s">
          <div className="mb-1 truncate label-hud text-white/60">Peak: {featured?.spot?.name}</div>
          <div className="flex items-center justify-between gap-1 text-sm">
            <div className="text-center">
              <div className="font-head text-lg font-bold" style={{ color: col }}>{raw.temp != null ? `${Math.round(raw.temp)}°` : "—"}</div>
              <div className="label-hud">Temp</div>
            </div>
            <div className="text-center">
              <div className="font-head text-lg font-bold">{raw.wind != null ? Math.round(raw.wind) : "—"}</div>
              <div className="label-hud">km/h</div>
            </div>
            <div className="text-center">
              <div className="font-head text-base font-bold text-[#00f0ff]">{sky}</div>
              <div className="label-hud">Ciel</div>
            </div>
          </div>
        </Widget>
      </div>
    </div>
  );
}

function Pillar() { return null; }


function MetricRow({ icon, label, value, valueColor }) {
  return (
    <div className="flex items-center justify-between py-[1px] text-xs">
      <span className="flex items-center gap-1 text-white/55"><span className="text-[#00f0ff]">{icon}</span>{label}</span>
      <span className="font-head font-semibold" style={{ color: valueColor || "#fff" }}>{value}</span>
    </div>
  );
}

function Widget({ title, icon, color = "cyan", right, delay, children }) {
  return (
    <div className={`hud-panel anim-in ${color === "magenta" ? "magenta" : ""} relative p-2.5`} style={{ animationDelay: delay }}>
      <CornerBrackets color={color} />
      <div className="mb-1.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className={color === "magenta" ? "text-[#ff00e5]" : "text-[#00f0ff]"}>{icon}</span>
          <span className="label-hud">{title}</span>
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}
