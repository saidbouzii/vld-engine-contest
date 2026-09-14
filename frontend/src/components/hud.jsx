import React from "react";

export function CornerBrackets({ color = "cyan" }) {
  const c = color === "magenta" ? "border-[#ff00e5]" : "border-[#00f0ff]";
  return (
    <>
      <span className={`pointer-events-none absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 ${c} opacity-70`} />
      <span className={`pointer-events-none absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 ${c} opacity-70`} />
      <span className={`pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 ${c} opacity-70`} />
      <span className={`pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 ${c} opacity-70`} />
    </>
  );
}

export function Panel({ children, className = "", color = "cyan", brackets = true, title, right, ...rest }) {
  return (
    <div className={`hud-panel ${color === "magenta" ? "magenta" : ""} p-4 ${className}`} {...rest}>
      {brackets && <CornerBrackets color={color} />}
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between">
          {title && <div className="label-hud">{title}</div>}
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

export function Logo({ size = 28 }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <path d="M4 8 L20 34 L36 8" stroke="#00f0ff" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round"
          style={{ filter: "drop-shadow(0 0 5px rgba(0,240,255,0.9))" }} />
        <path d="M12 6 L20 20 L28 6" stroke="#ff00e5" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round"
          style={{ filter: "drop-shadow(0 0 4px rgba(255,0,229,0.8))" }} opacity="0.85" />
      </svg>
      <div className="font-head text-lg font-bold leading-none tracking-tight">
        <span className="glow-cyan">VLD</span>{" "}
        <span className="text-white/90">ENGINE</span>
      </div>
    </div>
  );
}

function statusColor(score) {
  if (score == null) return "#52525b";
  if (score >= 75) return "#39ff14";
  if (score >= 55) return "#ffe600";
  if (score >= 35) return "#ff9f1c";
  return "#ff003c";
}

export function Gauge({ value = 0, size = 190, stroke = 12, label = "VLD SCORE", sublabel, centerIcon }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value)) / 100;
  const col = statusColor(value);
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={r} stroke={col} strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
          style={{ filter: `drop-shadow(0 0 8px ${col})`, transition: "stroke-dashoffset 1.1s cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      {centerIcon ? (
        <div className="absolute" style={{ color: col, filter: `drop-shadow(0 0 8px ${col})` }}>{centerIcon}</div>
      ) : (
        <div className="absolute flex flex-col items-center">
          {label && <div className="label-hud mb-1">{label}</div>}
          <div className="font-head text-5xl font-bold leading-none" style={{ color: col, textShadow: `0 0 14px ${col}88` }}>
            {value != null ? Math.round(value) : "—"}
          </div>
          <div className="label-hud mt-1 text-white/40">/ 100</div>
          {sublabel && <div className="mt-1 text-xs text-white/60">{sublabel}</div>}
        </div>
      )}
    </div>
  );
}

export function ScoreBadge({ score, size = "md", testid }) {
  const col = statusColor(score);
  const sizes = { sm: "h-9 w-full text-base", md: "h-11 w-full text-lg", lg: "h-14 w-full text-2xl" };
  return (
    <div
      data-testid={testid}
      className={`font-head flex items-center justify-center rounded font-bold ${sizes[size]}`}
      style={{
        color: col,
        border: `1px solid ${col}`,
        background: `${col}12`,
        boxShadow: `0 0 8px ${col}55, inset 0 0 10px ${col}18`,
        textShadow: `0 0 8px ${col}aa`,
      }}
    >
      {score != null ? Math.round(score) : "—"}
    </div>
  );
}

export function MiniGauge({ value = 0, max = 100, label, unit = "", color = "#00f0ff", size = 84 }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / max));
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.07)" strokeWidth="6" fill="none" />
          <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="6" fill="none" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
            style={{ filter: `drop-shadow(0 0 5px ${color})`, transition: "stroke-dashoffset 0.9s ease" }} />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center font-head text-sm font-bold" style={{ color }}>
          {value != null ? (Math.round(value * 10) / 10) : "—"}{unit}
        </div>
      </div>
      <div className="label-hud text-center leading-tight">{label}</div>
    </div>
  );
}
