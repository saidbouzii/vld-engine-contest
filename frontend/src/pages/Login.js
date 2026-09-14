import React from "react";
import { Logo } from "@/components/hud";
import { BG_STARRY, HERO_SUNSET } from "@/lib/api";

export default function Login() {
  const handleLogin = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/dashboard";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden">
      <div className="absolute inset-0" style={{ background: `url(${BG_STARRY}) center/cover` }} />
      <div className="absolute inset-0 bg-[#030712]/85" />
      <div className="grid-overlay absolute inset-0 opacity-60" />

      <div className="relative z-10 grid w-full max-w-5xl grid-cols-1 gap-8 px-6 lg:grid-cols-2 lg:items-center">
        <div className="anim-in">
          <div className="mb-6"><Logo size={40} /></div>
          <div className="label-hud mb-3 text-[#00f0ff]">Veille atmosphérique · Photographie longue distance</div>
          <h1 className="font-head text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            Capturez <span className="glow-cyan">l'impossible</span><br />
            à <span className="glow-magenta">300 km</span>.
          </h1>
          <p className="mt-4 max-w-md text-lg text-white/60">
            Moteur géodésique & astronomique de précision — azimut par orthodromie,
            réfraction ITU-R, extinction de Koschmieder et scoring atmosphérique en temps réel.
          </p>

          <button
            data-testid="login-google-button"
            onClick={handleLogin}
            className="group mt-8 flex items-center gap-3 rounded-full border border-[#00f0ff]/50 bg-[#00f0ff]/10 px-6 py-3 font-head font-semibold text-[#00f0ff] transition-all hover:bg-[#00f0ff]/20 hover:shadow-[0_0_24px_rgba(0,240,255,0.4)]"
          >
            <svg width="20" height="20" viewBox="0 0 48 48">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.5 29.3 4.5 24 4.5 13.2 4.5 4.5 13.2 4.5 24S13.2 43.5 24 43.5 43.5 34.8 43.5 24c0-1.2-.1-2.3-.9-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.5 29.3 4.5 24 4.5 16.3 4.5 9.7 8.9 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 43.5c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 34.6 26.7 35.5 24 35.5c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.6 39 16.2 43.5 24 43.5z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.6l6.2 5.2c-.4.4 6.6-4.8 6.6-14.8 0-1.2-.1-2.3-.4-3.5z" />
            </svg>
            Connexion avec Google
          </button>
          <div className="mt-3 label-hud text-white/40">Sauvegarde de vos spots sur le cloud VLD</div>
        </div>

        <div className="anim-in hidden lg:block" style={{ animationDelay: "0.15s" }}>
          <div className="hud-panel relative overflow-hidden p-2">
            <img src={HERO_SUNSET} alt="Sommets au coucher de soleil" className="h-[360px] w-full rounded object-cover" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-4">
              <div className="label-hud text-[#00f0ff]">Cible verrouillée · Monte Cinto</div>
              <div className="font-head text-xl font-bold">305 km · Azimut 118°</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
