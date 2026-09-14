import React, { useMemo, useState, useRef, useEffect } from "react";
import { CornerBrackets } from "@/components/hud";
import { useForecasts } from "@/context/ForecastContext";
import { haversineKm, bearingDeg, computeMidPointCount } from "@/engine/vldEngine";
import { api } from "@/lib/api";
import { MapPin, Eye, Crosshair, Route, Zap, Save, RotateCcw, Download, Upload, Calculator, RefreshCw, Loader2 } from "lucide-react";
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

// Interpolation grand-cercle HAUTE PRÉCISION (aucun arrondi) — pour les points
// milieu du Créateur. computeMidPointCount (moteur V2) fixe le nombre de points.
function gcInterpFull(lat1, lon1, lat2, lon2, f) {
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
function genMidsFull(lat1, lon1, lat2, lon2, distKm) {
  const n = computeMidPointCount(distKm);
  const pts = [];
  for (let i = 1; i <= n; i++) pts.push(gcInterpFull(lat1, lon1, lat2, lon2, i / (n + 1))); // PAS d'arrondi
  return pts;
}
const fmt = (x, dp = 5) => (x == null || isNaN(x) ? "—" : Number(x).toFixed(dp)); // cosmétique uniquement

export default function Createur() {
  const { spots, refresh } = useForecasts();
  const [d, setD] = useState(DEFAULT_DRAFT);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  // dist/azimut ÉDITABLES (strings) + drapeau "manuel" pour ne pas écraser
  const [distStr, setDistStr] = useState("");
  const [azStr, setAzStr] = useState("");
  const [geoManual, setGeoManual] = useState(false);
  // points milieu ÉDITABLES (strings haute précision) + mode
  const [mids, setMids] = useState([]); // [{lat:string, lon:string}]
  const [midMode, setMidMode] = useState("auto"); // 'auto' | 'manual'

  const set = (k, v) => setD((p) => ({ ...p, [k]: v }));

  const nums = useMemo(() => {
    const p = (x) => (x === "" || x == null || isNaN(parseFloat(x)) ? null : parseFloat(x));
    return { obsLat: p(d.obsLat), obsLon: p(d.obsLon), obsAlt: p(d.obsAlt), tgtLat: p(d.tgtLat), tgtLon: p(d.tgtLon), tgtAlt: p(d.tgtAlt) };
  }, [d]);
  const hasAB = nums.obsLat != null && nums.obsLon != null && nums.tgtLat != null && nums.tgtLon != null;

  // Valeurs géodésiques calculées (haute précision) depuis A/B
  const calc = useMemo(() => {
    if (!hasAB) return { dist: null, az: null };
    return {
      dist: haversineKm(nums.obsLat, nums.obsLon, nums.tgtLat, nums.tgtLon),
      az: bearingDeg(nums.obsLat, nums.obsLon, nums.tgtLat, nums.tgtLon),
    };
  }, [hasAB, nums]);

  // Proposition auto de dist/azimut UNIQUEMENT si l'utilisateur ne les a pas saisis manuellement
  useEffect(() => {
    if (!hasAB || geoManual) return;
    setDistStr(String(Math.round(calc.dist)));
    setAzStr(String(Math.round(calc.az * 10) / 10));
  }, [calc.dist, calc.az, hasAB, geoManual]);

  // Génération auto des points milieu (grand cercle, haute précision) — pas en mode manuel
  useEffect(() => {
    if (!hasAB || midMode !== "auto") return;
    const g = genMidsFull(nums.obsLat, nums.obsLon, nums.tgtLat, nums.tgtLon, calc.dist);
    setMids(g.map((m) => ({ lat: String(m.lat), lon: String(m.lon) })));
  }, [calc.dist, nums.obsLat, nums.obsLon, nums.tgtLat, nums.tgtLon, hasAB, midMode]);

  const midCount = hasAB ? computeMidPointCount(calc.dist) : 0;

  const recalcFromAB = () => {
    if (!hasAB) { toast.error("Renseigne A et B d'abord."); return; }
    setGeoManual(false);
    setDistStr(String(Math.round(calc.dist)));
    setAzStr(String(Math.round(calc.az * 10) / 10));
    setMidMode("auto");
    const g = genMidsFull(nums.obsLat, nums.obsLon, nums.tgtLat, nums.tgtLon, calc.dist);
    setMids(g.map((m) => ({ lat: String(m.lat), lon: String(m.lon) })));
    toast.success("Distance, azimut et points milieu recalculés depuis A → B.");
  };
  const regenMids = () => {
    if (!hasAB) { toast.error("Renseigne A et B d'abord."); return; }
    setMidMode("auto");
    const g = genMidsFull(nums.obsLat, nums.obsLon, nums.tgtLat, nums.tgtLon, calc.dist);
    setMids(g.map((m) => ({ lat: String(m.lat), lon: String(m.lon) })));
    toast.success("Points milieu régénérés sur la géodésique.");
  };
  const editMid = (i, k, v) => {
    setMidMode("manual"); // édition manuelle → ne plus écraser automatiquement
    setMids((prev) => prev.map((m, idx) => (idx === i ? { ...m, [k]: v } : m)));
  };

  // Construit l'objet Spot — coordonnées NON tronquées (parseFloat direct)
  const buildSpot = (id) => {
    const midClean = mids
      .map((m) => ({ lat: parseFloat(m.lat), lon: parseFloat(m.lon), alt: 0 }))
      .filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lon));
    const dist = distStr !== "" && !isNaN(parseFloat(distStr)) ? parseFloat(distStr) : (calc.dist != null ? Math.round(calc.dist) : 0);
    const az = azStr !== "" && !isNaN(parseFloat(azStr)) ? parseFloat(azStr) : (calc.az != null ? calc.az : null);
    return {
      id, name: d.name || "Spot sans nom", target: d.target, country: d.country, color: d.color,
      obs: { lat: nums.obsLat, lon: nums.obsLon, alt: nums.obsAlt ?? 0 },
      tgt: { lat: nums.tgtLat, lon: nums.tgtLon, alt: nums.tgtAlt ?? 0 },
      mid: midClean, dist_km: dist, azimut: az, type: d.type, criteria: {},
      particularites: { mistral: d.mistral, dust: d.dust }, custom: true,
    };
  };

  const save = async () => {
    if (!hasAB) { toast.error("Coordonnées A/B requises (latitude + longitude)."); return; }
    if (!d.name.trim()) { toast.error("Donne un nom au spot."); return; }
    setSaving(true);
    try {
      if (editingId) {
        const spot = buildSpot(editingId);
        await api.put(`/spots/${editingId}`, spot);
        toast.success("Spot mis à jour.");
      } else {
        const { id, ...body } = buildSpot(undefined); // laisse le backend générer l'id
        await api.post("/spots", body);
        toast.success("Spot créé et sauvegardé.");
      }
      await refresh();
    } catch (e) {
      // Cause réelle exposée (pas masquée) : statut + detail backend
      const status = e?.response?.status;
      const detail = e?.response?.data?.detail ?? e?.response?.data ?? e?.message;
      console.error("[Créateur] Échec enregistrement", status, detail, e);
      if (status === 401) toast.error("Session expirée — reconnecte-toi puis réessaie.");
      else toast.error(`Échec enregistrement (${status ?? "réseau"}): ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
    } finally {
      setSaving(false);
    }
  };

  const loadSpot = (id) => {
    const s = spots.find((x) => x.id === id);
    if (!s) { reset(); return; }
    setEditingId(s.id);
    setGeoManual(true); // valeurs chargées : ne pas écraser
    setD({
      name: s.name, target: s.target || "", country: s.country || "fr", color: s.color || "#00f0ff",
      obsLat: String(s.obs.lat), obsLon: String(s.obs.lon), obsAlt: String(s.obs.alt ?? ""),
      tgtLat: String(s.tgt.lat), tgtLon: String(s.tgt.lon), tgtAlt: String(s.tgt.alt ?? ""),
      type: s.type || "montagne_pyrenees", mistral: !!s.particularites?.mistral, dust: !!s.particularites?.dust,
    });
    setDistStr(s.dist_km != null ? String(s.dist_km) : "");
    setAzStr(s.azimut != null ? String(s.azimut) : "");
    if (Array.isArray(s.mid) && s.mid.length) {
      setMidMode("manual"); // points sauvegardés : conserver, ne pas régénérer
      setMids(s.mid.map((m) => ({ lat: String(m.lat), lon: String(m.lon) })));
    } else {
      setMidMode("auto"); setMids([]);
    }
  };

  const reset = () => {
    setD(DEFAULT_DRAFT); setEditingId(null); setGeoManual(false);
    setDistStr(""); setAzStr(""); setMids([]); setMidMode("auto");
  };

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
        setEditingId(null); setGeoManual(true);
        setD({
          name: s.name || "", target: s.target || "", country: s.country || "fr", color: s.color || "#00f0ff",
          obsLat: String(s.obs?.lat ?? ""), obsLon: String(s.obs?.lon ?? ""), obsAlt: String(s.obs?.alt ?? ""),
          tgtLat: String(s.tgt?.lat ?? ""), tgtLon: String(s.tgt?.lon ?? ""), tgtAlt: String(s.tgt?.alt ?? ""),
          type: s.type || "montagne_pyrenees", mistral: !!s.particularites?.mistral, dust: !!s.particularites?.dust,
        });
        setDistStr(s.dist_km != null ? String(s.dist_km) : "");
        setAzStr(s.azimut != null ? String(s.azimut) : "");
        if (Array.isArray(s.mid) && s.mid.length) { setMidMode("manual"); setMids(s.mid.map((m) => ({ lat: String(m.lat), lon: String(m.lon) }))); }
        else { setMidMode("auto"); setMids([]); }
        toast.success("Spot importé.");
      } catch { toast.error("Fichier JSON invalide."); }
    };
    r.readAsText(f);
  };

  const cum = (i) => (calc.dist != null ? Math.round((calc.dist * (i + 1)) / (mids.length + 1)) : null);

  return (
    <div className="hud-panel magenta relative anim-in p-4 lg:p-5">
      <CornerBrackets color="magenta" />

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

      <div className="space-y-4">
        {/* Identité */}
        <Section icon={<MapPin size={15} />} title="Identité du spot">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Nom du spot" span2><input data-testid="spot-name-input" value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Crêt de la Perdrix" className="inp" /></Field>
            <Field label="Cible visée" span2><input data-testid="target-input" value={d.target} onChange={(e) => set("target", e.target.value)} placeholder="Pic du Midi d'Ossau" className="inp" /></Field>
            <Field label="Pays"><select data-testid="country-select" value={d.country} onChange={(e) => set("country", e.target.value)} className="inp">{COUNTRIES.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}</select></Field>
            <Field label="Type de trajet"><select data-testid="type-select" value={d.type} onChange={(e) => set("type", e.target.value)} className="inp">{TYPES.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}</select></Field>
            <Field label="Couleur" span2>
              <div className="flex items-center gap-1.5 pt-1">
                {SWATCHES.map((c) => <button key={c} onClick={() => set("color", c)} className="h-6 w-6 rounded-full border-2 transition-transform hover:scale-110" style={{ background: c, borderColor: d.color === c ? "#fff" : "transparent", boxShadow: `0 0 8px ${c}` }} />)}
              </div>
            </Field>
          </div>
        </Section>

        {/* A / B */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Section icon={<Eye size={15} />} title="Point d'observation (A)">
            <div className="grid grid-cols-3 gap-2">
              <Field label="Latitude"><input data-testid="obs-lat" value={d.obsLat} onChange={(e) => set("obsLat", e.target.value)} placeholder="45.382489" className="inp mono" /></Field>
              <Field label="Longitude"><input data-testid="obs-lon" value={d.obsLon} onChange={(e) => set("obsLon", e.target.value)} placeholder="4.572778" className="inp mono" /></Field>
              <Field label="Altitude (m)"><input data-testid="obs-alt" value={d.obsAlt} onChange={(e) => set("obsAlt", e.target.value)} placeholder="1432" className="inp mono" /></Field>
            </div>
          </Section>
          <Section icon={<Crosshair size={15} />} title="Point cible (B)">
            <div className="grid grid-cols-3 gap-2">
              <Field label="Latitude"><input data-testid="tgt-lat" value={d.tgtLat} onChange={(e) => set("tgtLat", e.target.value)} placeholder="42.845469" className="inp mono" /></Field>
              <Field label="Longitude"><input data-testid="tgt-lon" value={d.tgtLon} onChange={(e) => set("tgtLon", e.target.value)} placeholder="-0.435125" className="inp mono" /></Field>
              <Field label="Altitude (m)"><input data-testid="tgt-alt" value={d.tgtAlt} onChange={(e) => set("tgtAlt", e.target.value)} placeholder="2884" className="inp mono" /></Field>
            </div>
          </Section>
        </div>

        {/* Trajet : distance/azimut éditables + points milieu éditables */}
        <Section icon={<Route size={15} />} title="Détails du trajet (géodésique orthodromique)">
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <Field label="Distance (km) — éditable"><input data-testid="dist-input" value={distStr} onChange={(e) => { setGeoManual(true); setDistStr(e.target.value); }} placeholder="—" className="inp mono w-28" /></Field>
            <Field label="Azimut (°) — éditable"><input data-testid="azimut-input" value={azStr} onChange={(e) => { setGeoManual(true); setAzStr(e.target.value); }} placeholder="—" className="inp mono w-28" /></Field>
            <div className="rounded-md border border-[#00f0ff]/20 bg-[#00f0ff]/5 px-3 py-2 text-center">
              <div className="label-hud">Points milieu</div>
              <div className="font-head text-lg font-bold text-[#00f0ff]" data-testid="calc-midcount">{hasAB ? midCount : "—"}</div>
            </div>
            <button data-testid="calc-from-ab-btn" onClick={recalcFromAB} className="flex items-center gap-1.5 rounded-md border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3 py-2 font-head text-sm text-[#00f0ff] hover:bg-[#00f0ff]/20">
              <Calculator size={14} /> Calculer depuis A → B
            </button>
            <button data-testid="regen-mids-btn" onClick={regenMids} className="flex items-center gap-1.5 rounded-md border border-[#ff00e5]/40 bg-[#ff00e5]/10 px-3 py-2 font-head text-sm text-[#ff00e5] hover:bg-[#ff00e5]/20">
              <RefreshCw size={14} /> Régénérer les points
            </button>
            <span className="label-hud self-center">{midMode === "manual" ? "✏️ points en édition manuelle" : "⚙️ points auto (géodésique)"}</span>
          </div>

          {hasAB ? (
            <div className="space-y-1.5">
              <RoutePoint idx="A" tag="Observateur" lat={nums.obsLat} lon={nums.obsLon} cum={0} color="#00f0ff" />
              {mids.map((m, i) => (
                <div key={i} data-testid={`midpoint-row-${i}`} className="flex items-center gap-2 rounded-md border border-white/8 bg-white/[0.02] px-2.5 py-1.5">
                  <span className="flex h-6 w-8 shrink-0 items-center justify-center rounded font-head text-xs font-bold text-[#94a3b8]" style={{ background: "rgba(148,163,184,0.12)" }}>P{i + 1}</span>
                  <input data-testid={`mid-lat-${i}`} value={m.lat} onChange={(e) => editMid(i, "lat", e.target.value)} className="inp mono flex-1" />
                  <input data-testid={`mid-lon-${i}`} value={m.lon} onChange={(e) => editMid(i, "lon", e.target.value)} className="inp mono flex-1" />
                  <span className="ml-auto w-16 shrink-0 text-right font-mono2 text-xs text-[#00f0ff]">{cum(i) != null ? `${cum(i)} km` : ""}</span>
                </div>
              ))}
              <RoutePoint idx="B" tag="Cible" lat={nums.tgtLat} lon={nums.tgtLon} cum={distStr ? Math.round(parseFloat(distStr)) : (calc.dist != null ? Math.round(calc.dist) : null)} color="#ff00e5" />
              <div className="pt-1 label-hud text-white/40">Points générés par interpolation grand cercle (haute précision, non tronquée) · nb = computeMidPointCount, pas=100 km · utilisés tels quels pour l'échantillonnage AOD/poussières.</div>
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
          <div className="mt-2 label-hud text-white/40">Le scoring V2 s'applique dans le pipeline normal du spot (Accueil / Prévisions), pas ici.</div>
        </Section>
      </div>

      {/* Actions */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3 border-t border-white/10 pt-4">
        <button data-testid="save-btn" onClick={save} disabled={saving} className="flex items-center gap-2 rounded-md border border-[#39ff14]/50 bg-[#39ff14]/10 px-4 py-2 font-head text-sm font-semibold text-[#39ff14] hover:bg-[#39ff14]/20 disabled:opacity-40">
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {editingId ? "Enregistrer les modifications" : "Créer le spot"}
        </button>
        <button data-testid="reset-btn" onClick={reset} className="flex items-center gap-2 rounded-md border border-[#ff003c]/40 bg-[#ff003c]/10 px-4 py-2 font-head text-sm text-[#ff003c] hover:bg-[#ff003c]/20"><RotateCcw size={15} /> Réinitialiser</button>
        <button onClick={exportSpot} className="flex items-center gap-2 rounded-md border border-[#ff9f1c]/40 bg-[#ff9f1c]/10 px-4 py-2 font-head text-sm text-[#ff9f1c] hover:bg-[#ff9f1c]/20"><Download size={15} /> Exporter</button>
        <button onClick={() => fileRef.current?.click()} className="flex items-center gap-2 rounded-md border border-[#ff9f1c]/40 bg-[#ff9f1c]/10 px-4 py-2 font-head text-sm text-[#ff9f1c] hover:bg-[#ff9f1c]/20"><Upload size={15} /> Importer</button>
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

function Section({ icon, title, children }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
      <div className="mb-2.5 flex items-center gap-2">
        <span className="text-[#00f0ff]">{icon}</span>
        <span className="font-head text-sm font-semibold uppercase tracking-wider text-white/85">{title}</span>
      </div>
      {children}
    </div>
  );
}
function Field({ label, children, span2 }) {
  return <div className={span2 ? "col-span-2" : ""}><div className="label-hud mb-1">{label}</div>{children}</div>;
}
function RoutePoint({ idx, tag, lat, lon, cum, color }) {
  return (
    <div className="flex items-center gap-3 rounded-md border border-white/8 bg-white/[0.02] px-2.5 py-1.5 text-sm">
      <span className="flex h-6 w-8 shrink-0 items-center justify-center rounded font-head text-xs font-bold" style={{ color, background: `${color}18`, boxShadow: `0 0 6px ${color}55` }}>{idx}</span>
      <span className="w-28 shrink-0 text-white/55">{tag}</span>
      <span className="font-mono2 text-xs text-white/80">{lat}, {lon}</span>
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
