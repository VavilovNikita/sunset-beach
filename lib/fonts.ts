import localFont from "next/font/local";

// Fraunces and Work Sans from our own files (lib/fonts, SIL OFL - the licences are beside them), not from
// `next/font/google`: that one downloads them on every production build, and the build failed whenever Google
// answered oddly. They are the variable latin files Google serves, with the unicode-range its stylesheet gives
// them, so a letter outside it is drawn by the fallback. The options must stay literals - Next reads this file
// at build time without running it.
export const fraunces = localFont({
  src: [
    { path: "./fonts/fraunces-latin.woff2", weight: "300 600", style: "normal" },
    { path: "./fonts/fraunces-latin-italic.woff2", weight: "300 600", style: "italic" },
  ],
  variable: "--font-fraunces",
  display: "swap",
  adjustFontFallback: "Times New Roman",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

export const worksans = localFont({
  src: [{ path: "./fonts/work-sans-latin.woff2", weight: "400 600", style: "normal" }],
  variable: "--font-worksans",
  display: "swap",
  adjustFontFallback: "Arial",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});
