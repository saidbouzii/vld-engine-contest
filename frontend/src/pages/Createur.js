import React, { useMemo, useState, useRef } from "react";
import { Panel, CornerBrackets } from "@/components/hud";
import { useForecasts } from "@/context/ForecastContext";
import {
  haversineKm, bearingDeg, generateMidPoints, computeMidPointCount,
  fetchSpot, detectRouteSuggestions, scoreColor, verdict,
} from "@/engine/vldEngine";
import { api } from "@/lib/api";
import {
  MapPin, Eye, Crosshair, Route, Zap, Save, RotateCcw, Download, Upload,
  Compass, Activity, Sparkles, Loader2, Check,
} from "lucide-react";
import { toast } from "sonner";

const COUNTRIES = [
  { v: "fr", l: "France" }, { v: "es", l: "Espagne" }, { v: "it", l: "Italie" },
  { v: "ch", l: "Suisse" }, { v: "ad", l: "Andorre" }, { v: "de", l: "Allemagne" }, { v: "other", l: "Autre" },
];
const TYPES = [
  { v: "montagne_pyrenees", l: "Montagne / Pyrénées" },
  { v: "mediterranee_corse", l: "Méditerranée / Corse" },
  { v: "mediterranee_marin", l: "Méditerranée / Marin" },
  { v: "plaine", l: "Plaine" },
];
const SWATCHES = ["#00f0ff", "#ff00e5", "#39ff14", "#ffe600", "#ff9f1c", "#a5f3fc"];

const DEFAULT_DRAFT = {
  name: "", target: "", country: "fr", color: "#00f0ff",
  obsLat: "", obsLon: "", obsAlt: "", tgtLat: "", tgtLon: "", tgtAlt: "",
  type: "montagne_pyrenees", mistral: false, dust: false,
};

export default function Createur() {
  const { spots, refresh } = useForecasts();
  const [d, setD] = useState(DEFAULT_DRAFT);
  const [editingId, setEditingId] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const set = (k, v) => setD((p) => ({ ...p, [k]: v }));

  const nums = useMemo(() => {
    const p = (x) => (x === "" || x === null || isNaN(parseFloat(x)) ? null : parseFloat(x));
    return { obsLat: p(d.obsLat), obsLon: p(d.obsLon), obsAlt: p(d.obsAlt), tgtLat: p(d.tgtLat), tgtLon: p(d.tgtLon), tgtAlt: p(d.tgtAlt) };
  }, [d]);

  const hasAB = nums.obsLat != null && nums.obsLon != null && nums.tgtLat != null && nums.tgtLon != null;

  // Calcul géodésique live (orthodromie) — jamais saisi manuellement
  const geo = useMemo(() => {
    if (!hasAB) return { dist: null, az: null, midpoints: [], count: 0 };
    const dist = haversineKm(nums.obsLat, nums.obsLon, nums.tgtLat, nums.tgtLon);
    const az = bearingDeg(nums.obsLat, nums.obsLon, nums.tgtLat, nums.tgtLon);
    const mps = generateMidPoints(nums.obsLat, nums.obsLon, nums.tgtLat, nums.tgtLon, dist);
    const count = computeMidPointCount(dist);
    const withDist = mps.map((m, i) => ({ ...m, cum: Math.round((dist * (i + 1)) / (mps.length + 1)) }));
    return { dist: Math.round(dist), az: Math.round(az * 10) / 10, midpoints: withDist, count };
  }, [hasAB, nums]);

  const buildSpot = (id) => ({
    id: id || `spot_${Date.now()}`,
    name: d.name || "Spot sans nom", target: d.target, country: d.country, color: d.color,
    obs: { lat: nums.obsLat, lon: nums.obsLon, alt: nums.obsAlt ?? 0 },
    tgt: { lat: nums.tgtLat, lon: nums.tgtLon, alt: nums.tgtAlt ?? 0 },
    mid: geo.midpoints.map((m) => ({ lat: m.lat, lon: m.lon, alt: 0 })),
    dist_km: geo.dist, azimut: geo.az, type: d.type, criteria: {},
    particularites: { mistral: d.mistral, dust: d.dust }, custom: true,
  });

  const analyze = async () => {
    if (!hasAB) { toast.error("Renseigne les coordonnées de l'observateur ET de la cible."); return; }
    setAnalyzing(true); setResult(null);
    const spot = buildSpot(`draft_${Date.now()}`);
    try {
      localStorage.removeItem(`vld_cache_v2_${spot.id}_0`);
      const daily = await fetchSpot(spot, 0);
      localStorage.removeItem(`vld_cache_v2_${spot.id}_0`);
      let best = null;
      daily.forEach((day) => { if (best == null || (day.score ?? 0) > (best.score ?? 0)) best = day; });
      setResult({
        score: best?.score ?? null, sub: best?._v2 ?? null, raw: best?.raw ?? {},
        suggestions: detectRouteSuggestions(best?.raw),
        date: best?.date,
      });
    } catch (e) {
      toast.error("Échec de la récupération des données Open-Meteo pour ce trajet.");
    } finally {
      setAnalyzing(false);
    }
  };

  const applySuggestions = () => {
    if (!result?.suggestions?.length) return;
    const patch = {};
    result.suggestions.forEach((s) => { if (s.apply) patch[s.apply] = true; });
    if (Object.keys(patch).length === 0) { toast.info("Aucune suggestion applicable comme particularité."); return; }
    setD((p) => ({ ...p, ...patch }));
    toast.success("Suggestions appliquées aux particularités du spot.");
  };

  const save = async () => {
    if (!hasAB) { toast.error("Coordonnées A/B requises."); return; }
    if (!d.name.trim()) { toast.error("Donne un nom au spot."); return; }
    setSaving(true);
    try {
      const spot = buildSpot(editingId || undefined);
      if (editingId) {
        await api.put(`/spots/${editingId}`, spot);
        toast.success("Spot mis à jour.");
      } else {
        const { id, ...body } = spot;
        await api.post("/spots", { ...body, id: `spot_${Date.now().toString(36)}` });
        toast.success("Spot créé et sauvegardé.");
      }
      await refresh();
    } catch (e) {
      toast.error("Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  const loadSpot = (id) => {
    const s = spots.find((x) => x.id === id);
    if (!s) { setEditingId(null); setD(DEFAULT_DRAFT); setResult(null); return; }
    setEditingId(s.id); setResult(null);
    setD({
      name: s.name, target: s.target || "", country: s.country || "fr", color: s.color || "#00f0ff",
      obsLat: String(s.obs.lat), obsLon: String(s.obs.lon), obsAlt: String(s.obs.alt ?? ""),
      tgtLat: String(s.tgt.lat), tgtLon: String(s.tgt.lon), tgtAlt: String(s.tgt.alt ?? ""),
      type: s.type || "montagne_pyrenees",
      mistral: !!s.particularites?.mistral, dust: !!s.particularites?.dust,
    });
  };

  const reset = () => { setD(DEFAULT_DRAFT); setEditingId(null); setResult(null); };

  const exportSpot = () => {
    const blob = new Blob([JSON.stringify(buildSpot(editingId || undefined), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `${d.name || "spot"}.json`; a.click();
    URL.revokeObjectURL(url);
  };
  const importSpot = (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const s = JSON.parse(r.result);
        setEditingId(null); setResult(null);
        setD({
          name: s.name || "", target: s.target || "", country: s.country || "fr", color: s.color || "#00f0ff",
          obsLat: String(s.obs?.lat ?? ""), obsLon: String(s.obs?.lon ?? ""), obsAlt: String(s.obs?.alt ?? ""),
          tgtLat: String(s.tgt?.lat ?? ""), tgtLon: String(s.tgt?.lon ?? ""), tgtAlt: String(s.tgt?.alt ?? ""),
          type: s.type || "montagne_pyrenees", mistral: !!s.particularites?.mistral, dust: !!s.particularites?.dust,
        });
        toast.success("Spot importé.");
      } catch { toast.error("Fichier JSON invalide."); }
    };
    r.readAsText(f);
  };

  const midMapUrl = geo.midpoints.length
    ? `https://www.windy.com/?${geo.midpoints[Math.floor(geo.midpoints.length / 2)].lat},${geo.midpoints[Math.floor(geo.midpoints.length / 2)].lon},7`
    : null;

  return (
    <div className="hud-panel magenta relative anim-in p-4 lg:p-5">
      <CornerBrackets color="magenta" />

      {/* Header */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-head text-2xl font-bold tracking-tight glow-cyan lg:text-3xl">CRÉATEUR DE SPOT</h1>
          <div className="label-hud mt-0.5">Configuration de votre point personnalisé · pipeline moteur V2</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="label-hud">Éditer un spot</span>
          <select data-testid="load-spot-select" value={editingId || ""} onChange={(e) => loadSpot(e.target.value)}
            className="rounded-md border border-[#00f0ff]/30 bg-[#0a1120] px-2.5 py-1.5 font-head text-sm text-[#00f0ff] outline-none">
            <option value="">➕ Nouveau spot</option>
            {spots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_300px]">
        {/* ═══ FORM ═══ */}
        <div className="space-y-4">
          {/* Identité */}
          <Section icon={<MapPin size={15} />} title="Identité du spot">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Nom du spot" span2>
                <input data-testid="spot-name-input" value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Crêt de la Perdrix" className="inp" />
              </Field>
              <Field label="Cible visée" span2>
                <input data-testid="target-input" value={d.target} onChange={(e) => set("target", e.target.value)} placeholder="Pic du Midi d'Ossau" className="inp" />
              </Field>
              <Field label="Pays">
                <select data-testid="country-select" value={d.country} onChange={(e) => set("country", e.target.value)} className="inp">
                  {COUNTRIES.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}
                </select>
              </Field>
              <Field label="Type de trajet">
                <select data-testid="type-select" value={d.type} onChange={(e) => set("type", e.target.value)} className="inp">
                  {TYPES.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
                </select>
              </Field>
              <Field label="Couleur" span2>
                <div className="flex items-center gap-1.5 pt-1">
                  {SWATCHES.map((c) => (
                    <button key={c} onClick={() => set("color", c)} className="h-6 w-6 rounded-full border-2 transition-transform hover:scale-110"
                      style={{ background: c, borderColor: d.color === c ? "#fff" : "transparent", boxShadow: `0 0 8px ${c}` }} />
                  ))}
                </div>
              </Field>
            </div>
          </Section>

          {/* Points A/B */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Section icon={<Eye size={15} />} title="Point d'observation (A)">
              <div className="grid grid-cols-3 gap-2">
                <Field label="Latitude"><input data-testid="obs-lat" value={d.obsLat} onChange={(e) => set("obsLat", e.target.value)} placeholder="45.3908" className="inp mono" /></Field>
                <Field label="Longitude"><input data-testid="obs-lon" value={d.obsLon} onChange={(e) => set("obsLon", e.target.value)} placeholder="4.5747" className="inp mono" /></Field>
                <Field label="Altitude (m)"><input data-testid="obs-alt" value={d.obsAlt} onChange={(e) => set("obsAlt", e.target.value)} placeholder="1432" className="inp mono" /></Field>
              </div>
            </Section>
            <Section icon={<Crosshair size={15} />} title="Point cible (B)">
              <div className="grid grid-cols-3 gap-2">
                <Field label="Latitude"><input data-testid="tgt-lat" value={d.tgtLat} onChange={(e) => set("tgtLat", e.target.value)} placeholder="42.8451" className="inp mono" /></Field>
                <Field label="Longitude"><input data-testid="tgt-lon" value={d.tgtLon} onChange={(e) => set("tgtLon", e.target.value)} placeholder="-0.4351" className="inp mono" /></Field>
                <Field label="Altitude (m)"><input data-testid="tgt-alt" value={d.tgtAlt} onChange={(e) => set("tgtAlt", e.target.value)} placeholder="2884" className="inp mono" /></Field>
              </div>
            </Section>
          </div>

          {/* Détails du trajet */}
          <Section icon={<Route size={15} />} title="Détails du trajet (géodésique orthodromique)">
            <div className="mb-3 grid grid-cols-3 gap-3">
              <Stat label="Distance" value={geo.dist != null ? `${geo.dist} km` : "—"} testid="calc-distance" />
              <Stat label="Azimut initial" value={geo.az != null ? `${geo.az}°` : "—"} testid="calc-azimut" />
              <Stat label="Points milieu" value={hasAB ? `${geo.count}` : "—"} testid="calc-midcount" />
            </div>
            {hasAB ? (
              <div className="space-y-1">
                <RoutePoint idx="A" tag="Observateur" lat={nums.obsLat} lon={nums.obsLon} cum={0} color="#00f0ff" />
                {geo.midpoints.map((m, i) => (
                  <RoutePoint key={i} idx={`P${i + 1}`} tag={`Point milieu ${i + 1}`} lat={m.lat} lon={m.lon} cum={m.cum} testid={`midpoint-row-${i}`} />
                ))}
                <RoutePoint idx="B" tag="Cible" lat={nums.tgtLat} lon={nums.tgtLon} cum={geo.dist} color="#ff00e5" />
                <div className="pt-1 label-hud text-white/40">Points générés par interpolation grand cercle · pas={100} km (VLD_MID_STEP_KM) · utilisés pour l'échantillonnage AOD/poussières obs→milieux→cible.</div>
              </div>
            ) : (
              <div className="py-4 text-center text-sm text-white/40">Renseigne A et B pour générer automatiquement la trajectoire.</div>
            )}
          </Section>

          {/* Particularités */}
          <Section icon={<Zap size={15} />} title="Particularités">
            <div className="flex flex-wrap items-center gap-5">
              <Toggle label="Mistral / vent de secteur N" on={d.mistral} onClick={() => set("mistral", !d.mistral)} testid="mistral-toggle" />
              <Toggle label="Poussières sahariennes fréquentes" on={d.dust} onClick={() => set("dust", !d.dust)} testid="dust-toggle" />
            </div>
          </Section>

          {/* Suggestions auto */}
          {result && (
            <Section icon={<Sparkles size={15} />} title="Suggestions auto-détectées (données réelles du trajet)" color="magenta">
              {result.suggestions.length === 0 ? (
                <div className="py-2 text-sm text-white/50">Aucune condition particulière détectée dans les données actuelles du trajet.</div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {result.suggestions.map((s) => (
                      <div key={s.key} data-testid={`suggestion-${s.key}`} className="rounded-lg border px-3 py-1.5" style={{ borderColor: `${s.color}55`, background: `${s.color}14` }}>
                        <div className="font-head text-sm font-bold" style={{ color: s.color }}>{s.label}{s.apply ? " ▸ applicable" : ""}</div>
                        <div className="text-xs text-white/60">{s.detail}</div>
                      </div>
                    ))}
                  </div>
                  <button data-testid="apply-suggestions-btn" onClick={applySuggestions} className="mt-3 flex items-center gap-1.5 rounded-md border border-[#ff00e5]/40 bg-[#ff00e5]/10 px-3 py-1.5 font-head text-sm text-[#ff00e5] hover:bg-[#ff00e5]/20">
                    <Check size={14} /> Appliquer les suggestions
                  </button>
                </>
              )}
              {midMapUrl && (
                <a href={midMapUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-[#00f0ff] underline decoration-dotted hover:text-white">
                  🌍 Vérifier le contexte synoptique (Windy, centré mi-trajet) — outil de consultation, non calculé par le moteur
                </a>
              )}
            </Section>
          )}
        </div>

        {/* ═══ APERÇU GÉODÉSIQUE + SCORE V2 ═══ */}
        <div className="space-y-4">
          <Section icon={<Compass size={15} />} title="Aperçu géodésique" color="cyan">
            <TerrainPreview obsAlt={nums.obsAlt} tgtAlt={nums.tgtAlt} mids={geo.midpoints.length} color={d.color} />
            <div className="mt-3 flex items-center justify-center">
              <CompassRose az={geo.az} />
            </div>
          </Section>

          <Section icon={<Activity size={15} />} title="Score moteur V2" color="magenta">
            {analyzing ? (
              <div className="flex flex-col items-center gap-2 py-5 text-white/60">
                <Loader2 size={26} className="animate-spin text-[#00f0ff]" />
                <span className="label-hud">Analyse du trajet…</span>
              </div>
            ) : result ? (
              <div className="text-center">
                <div className="label-hud">v2.score.final</div>
                <div className="font-head text-5xl font-bold" style={{ color: scoreColor(result.score ?? 0) }} data-testid="v2-final-score">
                  {result.score != null ? Math.round(result.score) : "—"}
                </div>
                <div className="mb-3 font-head text-sm" style={{ color: scoreColor(result.score ?? 0) }}>{verdict(result.score ?? 0)}</div>
                <div className="grid grid-cols-2 gap-1.5 text-left">
                  <Sub label="Air" v={result.sub?.atmosphere} />
                  <Sub label="Nuages" v={result.sub?.cloud} />
                  <Sub label="Réfraction" v={result.sub?.refraction} />
                  <Sub label="Solaire" v={result.sub?.solar} />
                </div>
                <div className="mt-2 label-hud text-white/40">Même synthèse pondérée que les spots existants</div>
              </div>
            ) : (
              <div className="py-4 text-center text-sm text-white/50">Lance « Analyser le trajet » pour obtenir le score V2 réel.</div>
            )}
            <button data-testid="analyze-btn" onClick={analyze} disabled={!hasAB || analyzing}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-[#00f0ff]/50 bg-[#00f0ff]/10 py-2 font-head text-sm font-semibold text-[#00f0ff] transition-all hover:bg-[#00f0ff]/20 disabled:opacity-40">
              <Activity size={15} /> Analyser le trajet
            </button>
          </Section>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3 border-t border-white/10 pt-4">
        <button data-testid="save-btn" onClick={save} disabled={saving} className="flex items-center gap-2 rounded-md border border-[#39ff14]/50 bg-[#39ff14]/10 px-4 py-2 font-head text-sm font-semibold text-[#39ff14] hover:bg-[#39ff14]/20 disabled:opacity-40">
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {editingId ? "Enregistrer les modifications" : "Créer le spot"}
        </button>
        <button data-testid="reset-btn" onClick={reset} className="flex items-center gap-2 rounded-md border border-[#ff003c]/40 bg-[#ff003c]/10 px-4 py-2 font-head text-sm text-[#ff003c] hover:bg-[#ff003c]/20">
          <RotateCcw size={15} /> Réinitialiser
        </button>
        <button onClick={exportSpot} className="flex items-center gap-2 rounded-md border border-[#ff9f1c]/40 bg-[#ff9f1c]/10 px-4 py-2 font-head text-sm text-[#ff9f1c] hover:bg-[#ff9f1c]/20">
          <Download size={15} /> Exporter
        </button>
        <button onClick={() => fileRef.current?.click()} className="flex items-center gap-2 rounded-md border border-[#ff9f1c]/40 bg-[#ff9f1c]/10 px-4 py-2 font-head text-sm text-[#ff9f1c] hover:bg-[#ff9f1c]/20">
          <Upload size={15} /> Importer
        </button>
        <input ref={fileRef} type="file" accept=".json" onChange={importSpot} className="hidden" />
      </div>

      <style>{`
        .inp { width:100%; border-radius:6px; border:1px solid rgba(0,240,255,0.25); background:rgba(255,255,255,0.03);
          padding:7px 9px; font-size:13px; color:#fff; outline:none; transition:border-color .2s; }
        .inp:focus { border-color:rgba(0,240,255,0.6); box-shadow:0 0 8px rgba(0,240,255,0.15); }
        .inp.mono { font-family:'JetBrains Mono',monospace; }
      `}</style>
    </div>
  );
}

function Section({ icon, title, color = "cyan", children }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
      <div className="mb-2.5 flex items-center gap-2">
        <span className={color === "magenta" ? "text-[#ff00e5]" : "text-[#00f0ff]"}>{icon}</span>
        <span className="font-head text-sm font-semibold uppercase tracking-wider text-white/85">{title}</span>
      </div>
      {children}
    </div>
  );
}
function Field({ label, children, span2 }) {
  return <div className={span2 ? "col-span-2" : ""}><div className="label-hud mb-1">{label}</div>{children}</div>;
}
function Stat({ label, value, testid }) {
  return (
    <div className="rounded-md border border-[#00f0ff]/20 bg-[#00f0ff]/5 p-2 text-center">
      <div className="label-hud">{label}</div>
      <div className="font-head text-lg font-bold text-[#00f0ff]" data-testid={testid}>{value}</div>
    </div>
  );
}
function RoutePoint({ idx, tag, lat, lon, cum, color = "#94a3b8", testid }) {
  return (
    <div data-testid={testid} className="flex items-center gap-3 rounded-md border border-white/8 bg-white/[0.02] px-2.5 py-1.5 text-sm">
      <span className="flex h-6 w-8 shrink-0 items-center justify-center rounded font-head text-xs font-bold" style={{ color, background: `${color}18`, boxShadow: `0 0 6px ${color}55` }}>{idx}</span>
      <span className="w-28 shrink-0 text-white/55">{tag}</span>
      <span className="font-mono2 text-xs text-white/80">{lat?.toFixed?.(4)}, {lon?.toFixed?.(4)}</span>
      <span className="ml-auto font-mono2 text-xs text-[#00f0ff]">{cum != null ? `${cum} km` : ""}</span>
    </div>
  );
}
function Toggle({ label, on, onClick, testid }) {
  return (
    <button data-testid={testid} onClick={onClick} className="flex items-center gap-2">
      <span className={`relative h-6 w-11 rounded-full transition-colors ${on ? "bg-[#00f0ff]/40" : "bg-white/10"}`}>
        <span className="absolute top-0.5 h-5 w-5 rounded-full transition-all" style={{ left: on ? "22px" : "2px", background: on ? "#00f0ff" : "#64748b", boxShadow: on ? "0 0 8px #00f0ff" : "none" }} />
      </span>
      <span className="text-sm text-white/80">{label}</span>
    </button>
  );
}
function Sub({ label, v }) {
  const col = v != null ? scoreColor(v) : "#52525b";
  return (
    <div className="flex items-center justify-between rounded border border-white/8 bg-white/[0.02] px-2 py-1">
      <span className="label-hud">{label}</span>
      <span className="font-head text-sm font-bold" style={{ color: col }}>{v != null ? Math.round(v) : "—"}</span>
    </div>
  );
}
function TerrainPreview({ obsAlt, tgtAlt, mids, color }) {
  const oa = obsAlt ?? 1000, ta = tgtAlt ?? 1000;
  const maxA = Math.max(oa, ta, 1) || 1;
  const y = (a) => 70 - (a / maxA) * 48;
  return (
    <svg viewBox="0 0 220 80" className="w-full">
      <polyline points={`10,${y(oa)} 210,${y(ta)}`} stroke={color} strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
      <path d={`M0,80 L10,${y(oa)} ${Array.from({ length: mids }).map((_, i) => `L${10 + ((i + 1) * 200) / (mids + 1)},${60 + Math.sin(i) * 6}`).join(" ")} L210,${y(ta)} L220,80 Z`} fill="rgba(0,240,255,0.08)" stroke="rgba(0,240,255,0.4)" strokeWidth="1" />
      <circle cx="10" cy={y(oa)} r="3" fill="#00f0ff" />
      <circle cx="210" cy={y(ta)} r="3" fill="#ff00e5" />
      <text x="8" y={y(oa) - 5} fill="#00f0ff" fontSize="7" fontFamily="monospace">A {Math.round(oa)}m</text>
      <text x="185" y={y(ta) - 5} fill="#ff00e5" fontSize="7" fontFamily="monospace">B {Math.round(ta)}m</text>
    </svg>
  );
}
function CompassRose({ az }) {
  return (
    <div className="relative">
      <svg width="120" height="120" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(0,240,255,0.2)" strokeWidth="1" />
        <circle cx="60" cy="60" r="42" fill="none" stroke="rgba(0,240,255,0.1)" strokeWidth="1" />
        {["N", "E", "S", "O"].map((c, i) => {
          const a = (i * 90 - 90) * Math.PI / 180;
          return <text key={c} x={60 + Math.cos(a) * 46} y={60 + Math.sin(a) * 46 + 3} fill="#64748b" fontSize="9" textAnchor="middle" fontFamily="monospace">{c}</text>;
        })}
        {az != null && (
          <g transform={`rotate(${az} 60 60)`}>
            <line x1="60" y1="60" x2="60" y2="16" stroke="#ff00e5" strokeWidth="2.5" style={{ filter: "drop-shadow(0 0 4px #ff00e5)" }} />
            <polygon points="60,10 56,20 64,20" fill="#ff00e5" style={{ filter: "drop-shadow(0 0 4px #ff00e5)" }} />
          </g>
        )}
        <circle cx="60" cy="60" r="3" fill="#00f0ff" />
      </svg>
      {az != null && <div className="absolute inset-x-0 bottom-0 text-center font-head text-xs text-[#ff00e5]">AZ {az}°</div>}
    </div>
  );
}
