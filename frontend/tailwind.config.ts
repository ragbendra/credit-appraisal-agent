import containerQueries from "@tailwindcss/container-queries";
import forms from "@tailwindcss/forms";
import type { Config } from "tailwindcss";

// The theme is the one in the Stitch HTML, unchanged.
const config: Config = {
  content: ["./app/**/*.tsx", "./components/**/*.tsx"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        desk: "#DDE3E8",
        "on-desk": "#16233A",
        paper: "#FFFFFF",
        "on-paper": "#16233A",
        "ink-navy": "#16233A",
        "ink-muted": "#525F78",
        "ink-subtle": "#595F64",
        rule: "#C1C7CC",
        "rule-soft": "#ECF1F7",
        highlighter: "#FFE45C",
        "on-highlighter": "#16233A",
        "red-pencil": "#C8312B",
        "on-red-pencil": "#FFFFFF",
        "red-pencil-tint": "#FFEDEA",
        "stamp-green": "#1F7A5A",
        "on-stamp-green": "#FFFFFF",
        "stamp-green-tint": "#F4FFF7",
        "light-primary": "#16233A",
        "light-on-primary": "#FFFFFF",
        "light-surface": "#FFFFFF",
        "light-on-surface": "#16233A",
        "light-surface-variant": "#ECF1F7",
        "light-on-surface-variant": "#525F78",
        "light-outline": "#C1C7CC",
      },
      borderRadius: {
        none: "0px",
        DEFAULT: "0px",
        sm: "0px",
        md: "0px",
        lg: "0px",
      },
      spacing: {
        "gutter-xs": "4px",
        "gutter-sm": "8px",
        "gutter-md": "16px",
        "gutter-lg": "24px",
        "gutter-xl": "32px",
        section: "32px",
        "page-margin": "24px",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', "sans-serif"],
        figure: ['"Bricolage Grotesque Variable"', "sans-serif"],
        headline: ['"Bricolage Grotesque Variable"', "sans-serif"],
        title: ['"IBM Plex Sans"', "sans-serif"],
        body: ['"IBM Plex Sans"', "sans-serif"],
        label: ['"IBM Plex Sans"', "sans-serif"],
      },
      fontSize: {
        "display-lg": ["44px", { lineHeight: "48px", letterSpacing: "-0.5px", fontWeight: "800" }],
        "display-lg-mobile": [
          "32px",
          { lineHeight: "36px", letterSpacing: "-0.25px", fontWeight: "800" },
        ],
        "figure-lg": ["36px", { lineHeight: "40px", letterSpacing: "-0.5px", fontWeight: "700" }],
        "figure-lg-mobile": [
          "28px",
          { lineHeight: "32px", letterSpacing: "-0.25px", fontWeight: "700" },
        ],
        "headline-lg": [
          "24px",
          { lineHeight: "30px", letterSpacing: "-0.25px", fontWeight: "700" },
        ],
        "headline-md": ["18px", { lineHeight: "24px", letterSpacing: "0px", fontWeight: "700" }],
        "title-md": ["15px", { lineHeight: "20px", letterSpacing: "0px", fontWeight: "600" }],
        "body-md": ["14px", { lineHeight: "20px", letterSpacing: "0px", fontWeight: "400" }],
        "body-sm": ["13px", { lineHeight: "18px", letterSpacing: "0px", fontWeight: "400" }],
        "label-md": ["12px", { lineHeight: "16px", letterSpacing: "0.5px", fontWeight: "600" }],
        "label-sm": ["12px", { lineHeight: "14px", letterSpacing: "0.5px", fontWeight: "600" }],
      },
      transitionDuration: {
        "state-change": "100ms",
        "surface-enter": "180ms",
      },
      transitionDelay: {
        "state-change": "0ms",
        "surface-enter": "0ms",
      },
      transitionTimingFunction: {
        "state-change": "ease-out",
        "surface-enter": "cubic-bezier(0.2, 0, 0, 1)",
      },
    },
  },
  plugins: [forms, containerQueries],
};

export default config;
