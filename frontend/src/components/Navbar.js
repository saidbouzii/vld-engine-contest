import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Logo } from "@/components/hud";
import { useAuth } from "@/context/AuthContext";
import { Settings, Bell, ChevronDown } from "lucide-react";

const TABS = [
  { key: "accueil", label: "Accueil", path: "/dashboard" },
  { key: "previsions", label: "Prévisions", path: "/previsions" },
  { key: "carte", label: "Carte", path: "/carte" },
  { key: "analyse", label: "Analyse", path: "/analyse" },
  { key: "communaute", label: "Communauté", path: "/communaute" },
  { key: "createur", label: "Créateur de spot", path: "/createur" },
  { key: "solar", label: "Solar VLD", path: "/solar" },
];

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  const isActive = (p) => location.pathname === p || (p === "/dashboard" && location.pathname === "/");

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-black/70 backdrop-blur-xl">
      <div className="flex h-14 items-center gap-4 px-4 lg:px-6">
        <button data-testid="nav-logo" onClick={() => navigate("/dashboard")} className="shrink-0">
          <Logo />
        </button>

        <nav className="ml-1 flex flex-1 items-center gap-0.5 overflow-x-auto sm:gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              data-testid={`nav-tab-${t.key}`}
              onClick={() => navigate(t.path)}
              className={`tab-underline whitespace-nowrap rounded px-3 py-1.5 font-head text-sm font-medium transition-colors ${
                isActive(t.path) ? "active glow-cyan" : "text-white/55 hover:text-white/90"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="ml-2 flex shrink-0 items-center gap-1.5">
          <button data-testid="nav-notifications" className="relative rounded-md p-2 text-white/60 hover:text-[#00f0ff] transition-colors">
            <Bell size={18} />
            <span className="pulse-dot absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#ff00e5]" />
          </button>
          <button data-testid="nav-settings" onClick={() => navigate("/settings")} className="rounded-md p-2 text-white/60 hover:text-[#00f0ff] transition-colors">
            <Settings size={18} />
          </button>

          <div className="group relative">
            <button data-testid="nav-profile" className="flex items-center gap-2 rounded-full border border-[#00f0ff]/30 bg-white/5 py-1 pl-1 pr-2.5 hover:border-[#00f0ff]/60 transition-colors">
              {user?.picture ? (
                <img src={user.picture} alt="" className="h-7 w-7 rounded-full object-cover" />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#00f0ff]/20 font-head text-sm text-[#00f0ff]">
                  {(user?.name || "?").charAt(0).toUpperCase()}
                </div>
              )}
              <span className="hidden max-w-[110px] truncate font-head text-sm text-white/85 sm:block">{user?.name || "Profil"}</span>
              <ChevronDown size={14} className="text-white/40" />
            </button>
            <div className="invisible absolute right-0 top-full mt-2 w-44 rounded-lg border border-white/10 bg-[#0a1120]/95 p-1.5 opacity-0 shadow-xl backdrop-blur-xl transition-all group-hover:visible group-hover:opacity-100">
              <div className="truncate px-2 py-1.5 text-xs text-white/50">{user?.email}</div>
              <button data-testid="nav-logout" onClick={logout} className="w-full rounded px-2 py-1.5 text-left font-head text-sm text-white/80 hover:bg-[#ff003c]/15 hover:text-[#ff003c]">
                Déconnexion
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
