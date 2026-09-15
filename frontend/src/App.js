import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, useLocation, Navigate, Outlet } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ForecastProvider } from "@/context/ForecastContext";
import Layout from "@/components/Layout";
import Login from "@/pages/Login";
import AuthCallback from "@/pages/AuthCallback";
import Home from "@/pages/Home";
import Previsions from "@/pages/Previsions";
import Createur from "@/pages/Createur";
import DetailScore from "@/pages/DetailScore";
import ComingSoon from "@/pages/ComingSoon";
import { Logo } from "@/components/hud";
import { Toaster } from "sonner";

function LoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#030712]">
      <Logo size={38} />
      <div className="label-hud text-[#00f0ff]">Initialisation du moteur…</div>
    </div>
  );
}

// Zone protégée : auth + ForecastProvider PARTAGÉ au-dessus des routes (snapshot unique).
function ProtectedArea() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/" replace />;
  return (
    <ForecastProvider>
      <Layout>
        <Outlet />
      </Layout>
    </ForecastProvider>
  );
}

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (user) return <Navigate to="/dashboard" replace />;
  return <Login />;
}

function AppRouter() {
  const location = useLocation();
  if (location.hash?.includes("session_id=")) return <AuthCallback />;

  return (
    <Routes>
      <Route path="/" element={<LoginRoute />} />
      <Route element={<ProtectedArea />}>
        <Route path="/dashboard" element={<Home />} />
        <Route path="/previsions" element={<Previsions />} />
        <Route path="/score/:spotId/:dayIndex" element={<DetailScore />} />
        <Route path="/createur" element={<Createur />} />
        <Route path="/carte" element={<ComingSoon title="Carte" />} />
        <Route path="/analyse" element={<ComingSoon title="Analyse" />} />
        <Route path="/communaute" element={<ComingSoon title="Communauté" />} />
        <Route path="/solar" element={<ComingSoon title="Solar VLD" />} />
        <Route path="/settings" element={<ComingSoon title="Settings" />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster position="top-right" theme="dark" richColors />
        <AppRouter />
      </AuthProvider>
    </BrowserRouter>
  );
}
