import React, { useState, useEffect } from "react";
import { Logo } from "@/components/hud";
import { RotateCcw, Smartphone } from "lucide-react";

function computeState() {
  if (typeof window === "undefined") return { block: false };
  const w = window.innerWidth, h = window.innerHeight;
  const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  const isPhone = coarse || Math.min(w, h) < 600;
  const portrait = h >= w;
  return { block: isPhone && portrait };
}

export default function OrientationGuard({ children }) {
  const [state, setState] = useState(computeState);

  useEffect(() => {
    const onChange = () => setState(computeState());
    window.addEventListener("resize", onChange);
    window.addEventListener("orientationchange", onChange);
    return () => {
      window.removeEventListener("resize", onChange);
      window.removeEventListener("orientationchange", onChange);
    };
  }, []);

  if (state.block) {
    return (
      <div
        data-testid="rotate-prompt"
        className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-6 bg-[#030712] px-8 text-center"
      >
        <div className="grid-overlay absolute inset-0 opacity-40" />
        <div className="relative z-10 flex flex-col items-center gap-6">
          <Logo size={38} />
          <div className="relative">
            <Smartphone
              size={72}
              className="animate-[spin_3s_ease-in-out_infinite] text-[#00f0ff]"
              style={{ filter: "drop-shadow(0 0 14px rgba(0,240,255,0.6))", animationDirection: "alternate" }}
            />
            <RotateCcw size={26} className="absolute -right-3 -top-3 text-[#ff00e5]" style={{ filter: "drop-shadow(0 0 8px rgba(255,0,229,0.7))" }} />
          </div>
          <div>
            <div className="font-head text-2xl font-bold glow-cyan">Pivote ton écran</div>
            <p className="mx-auto mt-2 max-w-xs text-white/60">
              VLD Engine est un cockpit dense pensé pour le mode paysage. Tourne ton appareil
              à l'horizontale pour la meilleure expérience.
            </p>
          </div>
          <div className="label-hud text-white/35">Landscape mode requis</div>
        </div>
      </div>
    );
  }

  return children;
}
