import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ForecastProvider } from "@/context/ForecastContext";
import Layout from "@/components/Layout";
import Login from "@/pages/Login";
import AuthCallback from "@/pages/AuthCallback";
import Home from "@/pages/Home";
import Previsions from "@/pages/Previsions";
import Createur from "@/pages/Createur";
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

function ProtectedShell({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/" replace />;
  return (
    <ForecastProvider>
      <Layout>{children}</Layout>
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
      <Route path="/dashboard" element={<ProtectedShell><Home /></ProtectedShell>} />
      <Route path="/previsions" element={<ProtectedShell><Previsions /></ProtectedShell>} />
      <Route path="/carte" element={<ProtectedShell><ComingSoon title="Carte" /></ProtectedShell>} />
      <Route path="/analyse" element={<ProtectedShell><ComingSoon title="Analyse" /></ProtectedShell>} />
      <Route path="/communaute" element={<ProtectedShell><ComingSoon title="Communauté" /></ProtectedShell>} />
      <Route path="/createur" element={<ProtectedShell><Createur /></ProtectedShell>} />
      <Route path="/solar" element={<ProtectedShell><ComingSoon title="Solar VLD" /></ProtectedShell>} />
      <Route path="/settings" element={<ProtectedShell><ComingSoon title="Settings" /></ProtectedShell>} />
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
