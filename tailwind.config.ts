import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0f7f4",
          100: "#d9ece1",
          200: "#b3d8c3",
          300: "#80bd9e",
          400: "#4f9d78",
          500: "#2f7d5a",
          600: "#226347",
          700: "#1c4e39",
          800: "#173f2e",
          900: "#123026",
        },
        risk: {
          low: "#2f7d5a",
          medium: "#b8860b",
          high: "#b3261e",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
