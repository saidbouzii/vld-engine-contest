import React from "react";
import { Panel } from "@/components/hud";
import { Construction } from "lucide-react";

export default function ComingSoon({ title }) {
  return (
    <Panel title={title} className="anim-in">
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <Construction size={40} className="text-[#00f0ff]" style={{ filter: "drop-shadow(0 0 10px rgba(0,240,255,0.6))" }} />
        <div className="font-head text-2xl font-bold">{title}</div>
        <div className="max-w-md text-white/55">
          Ce module fait partie de la feuille de route VLD Engine. Les onglets{" "}
          <span className="glow-cyan">Accueil</span> et{" "}
          <span className="glow-cyan">Prévisions</span> sont pleinement opérationnels avec données réelles Open-Meteo.
        </div>
      </div>
    </Panel>
  );
}
