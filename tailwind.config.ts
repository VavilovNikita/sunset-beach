import type { Config } from "tailwindcss";

const config: Config = {
  // lib too: status badges and tab looks are class names written there.
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0F262B",
        ink2: "#153138",
        ink3: "#1C3D45",
        sand: "#F3ECDA",
        sand2: "#E9DDC0",
        coral: "#E2612F",
        coraldeep: "#A83D1D",
        sea: "#6E9C90",
        cream: "#FBF6EC",
      },
      // Text has to reach 4.5:1 on every dark surface (and cream on a filled button), which one shade of each colour
      // can't do from both sides: as text coral and sea are the same hue a step lighter, as a fill coral and green are a
      // step darker. Change these, not the class at one place. The faint cream texts are in globals.css.
      textColor: {
        coral: "#F39468",
        sea: "#93BBB0",
        green: { 600: "#4ade80" },
      },
      backgroundColor: {
        coral: "#C24A1E",
        green: { 600: "#168243" },
      },
      fontFamily: {
        display: ["var(--font-fraunces)", "serif"],
        body: ["var(--font-worksans)", "sans-serif"],
      },
      letterSpacing: {
        widest2: "0.28em",
      },
    },
  },
  plugins: [],
};
export default config;
