import React from "react";
import Navbar from "@/components/Navbar";
import OrientationGuard from "@/components/OrientationGuard";
import { BG_STARRY } from "@/lib/api";
import { useForecasts } from "@/context/ForecastContext";

export default function Layout({ children }) {
  const { loadingFc, progress, status } = useForecasts() || {};
  return (
    <OrientationGuard>
    <div className="relative min-h-screen">
      <div className="fixed inset-0 z-0" style={{ background: `url(${BG_STARRY}) center/cover` }} />
      <div className="fixed inset-0 z-0 bg-[#030712]/92" />
      <div className="grid-overlay fixed inset-0 z-0 opacity-50" />

      <div className="relative z-10">
        <Navbar />
        {loadingFc && (
          <div className="sticky top-14 z-30 flex items-center gap-3 border-b border-[#00f0ff]/20 bg-[#030712]/80 px-6 py-1.5 backdrop-blur">
            <div className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#00f0ff]" />
            <div className="label-hud text-[#00f0ff]">{status || "Interrogation Open-Meteo…"}</div>
            <div className="ml-2 h-1 w-40 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-[#00f0ff] transition-all" style={{ width: `${progress || 0}%`, boxShadow: "0 0 8px #00f0ff" }} />
            </div>
          </div>
        )}
        <main className="mx-auto max-w-[1600px] px-4 py-5 lg:px-6">{children}</main>
      </div>
    </div>
    </OrientationGuard>
  );
}
