import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { api } from "@/lib/api";
import { fetchSpot } from "@/engine/vldEngine";

const ForecastContext = createContext(null);

export function ForecastProvider({ children }) {
  const [spots, setSpots] = useState([]);
  const [forecasts, setForecasts] = useState({}); // spotId -> daily[]
  const [loadingSpots, setLoadingSpots] = useState(true);
  const [loadingFc, setLoadingFc] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const started = useRef(false);

  const loadSpots = useCallback(async () => {
    setLoadingSpots(true);
    try {
      const res = await api.get("/spots");
      setSpots(res.data);
      return res.data;
    } finally {
      setLoadingSpots(false);
    }
  }, []);

  const runForecasts = useCallback(async (spotList) => {
    if (!spotList || !spotList.length) return;
    setLoadingFc(true);
    setProgress(0);
    const out = {};
    for (let i = 0; i < spotList.length; i++) {
      const s = spotList[i];
      setStatus(`Chargement ${s.name}… (${i + 1}/${spotList.length})`);
      if (i > 0) await new Promise((r) => setTimeout(r, 300));
      try {
        out[s.id] = await fetchSpot(s, 0);
      } catch (e) {
        out[s.id] = null;
      }
      setProgress(Math.round(((i + 1) / spotList.length) * 100));
      setForecasts({ ...out });
    }
    setStatus(`Actualisé ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`);
    setLoadingFc(false);
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const list = await loadSpots();
      runForecasts(list);
    })();
  }, [loadSpots, runForecasts]);

  const refresh = useCallback(async () => {
    const list = await loadSpots();
    runForecasts(list);
  }, [loadSpots, runForecasts]);

  return (
    <ForecastContext.Provider value={{ spots, setSpots, forecasts, loadingSpots, loadingFc, progress, status, refresh, loadSpots }}>
      {children}
    </ForecastContext.Provider>
  );
}

export const useForecasts = () => useContext(ForecastContext);
