import type { Config } from "tailwindcss"

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Semantic tokens — values live in globals.css (:root light, .dark dark).
        canvas: token("c-canvas"),
        panel: token("c-panel"),
        panel2: token("c-panel2"),
        line: token("c-line"),
        ink: token("c-ink"),
        muted: token("c-muted"),
        subtle: token("c-subtle"),
        brand: {
          50: token("brand-50"),
          100: token("brand-100"),
          200: token("brand-200"),
          300: token("brand-300"),
          400: token("brand-400"),
          500: token("brand-500"),
          600: token("brand-600"),
          700: token("brand-700"),
          800: token("brand-800"),
          900: token("brand-900"),
          950: token("brand-950"),
        },
        gold: { 100: "#fdf3d7", 300: "#f6cf72", 400: "#f0ba3c", 500: "#e8a317", 600: "#c7880a", 700: "#9c6a08" },
        success: { 50: "#ecfdf3", 100: "#d1fadf", 200: "#a6f4c5", 500: "#12b76a", 600: "#039855", 700: "#027a48" },
        warning: { 50: "#fffaeb", 100: "#fef0c7", 200: "#fedf89", 500: "#f79009", 600: "#dc6803", 700: "#b54708" },
        danger: { 50: "#fef3f2", 100: "#fee4e2", 200: "#fecdca", 500: "#f04438", 600: "#d92d20", 700: "#b42318" },
        info: { 50: "#eff8ff", 100: "#d1e9ff", 200: "#b2ddff", 500: "#2e90fa", 600: "#1570ef", 700: "#175cd3" },
      },
      fontFamily: {
        sans: ["Inter", "Noto Sans Ethiopic", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      borderRadius: { card: "14px", control: "10px" },
      boxShadow: {
        card: "0 1px 2px rgb(16 24 40 / 0.04), 0 1px 3px rgb(16 24 40 / 0.06)",
        pop: "0 12px 32px -8px rgb(16 24 40 / 0.22)",
      },
      keyframes: {
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        "slide-up": { "0%": { opacity: "0", transform: "translateY(6px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
      },
      animation: {
        "fade-in": "fade-in 150ms ease-out",
        "slide-up": "slide-up 180ms ease-out",
      },
    },
  },
  plugins: [],
}

export default config
