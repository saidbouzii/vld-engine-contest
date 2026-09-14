/** @type {import('tailwindcss').Config} */
module.exports = {
  blocklist: ["overline"],
  darkMode: ["class"],
  content: ["./src/**/*.{js,jsx,ts,tsx}", "./public/index.html"],
  theme: {
    extend: {
      fontFamily: {
        head: ["'Chakra Petch'", "sans-serif"],
        body: ["'Rajdhani'", "sans-serif"],
        mono2: ["'JetBrains Mono'", "monospace"],
      },
      colors: {
        base: "#030712",
        cyan: {
          neon: "#00f0ff",
        },
        magenta: {
          neon: "#ff00e5",
        },
        status: {
          good: "#39ff14",
          warn: "#ffe600",
          danger: "#ff003c",
        },
      },
      borderRadius: { lg: "10px", md: "8px", sm: "6px" },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
