/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        minecraft: {
          dark: "#1a1a1a",
          panel: "#2d2d2d",
          panelHover: "#383838",
          accent: "#4caf50",
          accentHover: "#45a045",
          text: "#ffffff",
          textSecondary: "#b0b0b0",
          textMuted: "#7a7a7a",
          border: "#404040",
        },
      },
      fontFamily: {
        sans: ["Minecraft", "Segoe UI", "system-ui", "sans-serif"],
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
    },
  },
  plugins: [],
};
