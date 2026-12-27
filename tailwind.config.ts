import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ["var(--font-cormorant)", "Georgia", "Times New Roman", "serif"],
        sans: ["var(--font-jakarta)", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        brand: {
          bg: "rgb(var(--brand-bg-rgb) / <alpha-value>)",
          text: "rgb(var(--brand-text-rgb) / <alpha-value>)",
          accent: "rgb(var(--brand-accent-rgb) / <alpha-value>)",
          "accent-dark": "rgb(var(--brand-accent-dark-rgb) / <alpha-value>)",
        },
        atelier: {
          deep: "#04211e",
          teal: "#062f2b",
          "teal-light": "#0f4e46",
          obsidian: "#060908",
          gold: "#d4af63",
          "gold-light": "#ebd39e",
          "gold-dark": "#9c7b38",
          ivory: "#f6f2e9",
          "ivory-deep": "#eae2d2",
        },
      },
    },
  },
  plugins: [],
};

export default config;
