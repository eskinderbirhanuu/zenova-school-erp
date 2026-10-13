import type { Config } from "tailwindcss"

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        zenova: {
          50:  "#eef2ff",
          100: "#e0e7ff",
          200: "#c7d2fe",
          300: "#a5b4fc",
          400: "#818cf8",
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca",
          800: "#3730a3",
          900: "#312e81",
          950: "#1e1b4b",
        },
        // Accent-driven: every theme overrides the --brand-rgb-* triplets in
        // globals.css, so all brand-* utilities (incl. opacity modifiers via
        // <alpha-value>) follow the active theme automatically.
        brand: {
          50:  "rgb(var(--brand-rgb-50) / <alpha-value>)",
          100: "rgb(var(--brand-rgb-100) / <alpha-value>)",
          200: "rgb(var(--brand-rgb-200) / <alpha-value>)",
          300: "rgb(var(--brand-rgb-300) / <alpha-value>)",
          400: "rgb(var(--brand-rgb-400) / <alpha-value>)",
          500: "rgb(var(--brand-rgb-500) / <alpha-value>)",
          600: "rgb(var(--brand-rgb-600) / <alpha-value>)",
          700: "rgb(var(--brand-rgb-700) / <alpha-value>)",
          800: "rgb(var(--brand-rgb-800) / <alpha-value>)",
          900: "rgb(var(--brand-rgb-900) / <alpha-value>)",
          950: "rgb(var(--brand-rgb-950) / <alpha-value>)",
        },
        success: {
          50:  "#ecfdf5",
          100: "#d1fae5",
          200: "#a7f3d0",
          300: "#6ee7b7",
          400: "#34d399",
          500: "#10b981",
          600: "#059669",
          700: "#047857",
          800: "#065f46",
          900: "#064e3b",
        },
        warning: {
          50:  "#fffbeb",
          100: "#fef3c7",
          200: "#fde68a",
          300: "#fcd34d",
          400: "#fbbf24",
          500: "#f59e0b",
          600: "#d97706",
          700: "#b45309",
          800: "#92400e",
          900: "#78350f",
        },
        error: {
          50:  "#fef2f2",
          100: "#fee2e2",
          200: "#fecaca",
          300: "#fca5a5",
          400: "#f87171",
          500: "#ef4444",
          600: "#dc2626",
          700: "#b91c1c",
          800: "#991b1b",
          900: "#7f1d1d",
        },
        info: {
          50:  "#eff6ff",
          100: "#dbeafe",
          200: "#bfdbfe",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      animation: {
        "slide-in": "slideIn 0.25s ease-out",
        "fade-in":  "fadeIn 0.2s ease-out",
      },
      keyframes: {
        slideIn: {
          "0%":   { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%":   { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
    },
  },
  plugins: [],
}

export default config
