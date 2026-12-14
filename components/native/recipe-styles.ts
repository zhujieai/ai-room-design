// The design recipe for AI Room Design (design-direction.md): a warm plaster
// ground, ink hairlines, one viridian green accent, ochre as the second voice.
// Karla for running text, DM Serif Display for headings. The recipe string
// below is the design's stylesheet: fonts, tokens and base elements, linked by
// PageRenderer on every page (and inlined wherever the cached file is not
// there yet). app/globals.css builds the chrome, controls and page parts on
// these tokens. Pages import the constants only when they need a value in
// code (SVG marks, chip swatches). No gradients anywhere: depth comes from
// lightness steps, flat fills and tone changes.

export const palette = {
  bg: "#f6f2ea", // warm plaster white — the page ground
  surface: "#ffffff", // cards, panels, the tool frame
  ink: "#26241e", // warm near-black: text, 1.5px ink lines
  inkMuted: "#57534a", // secondary text (AA on bg and surface)
  accent: "#0e5a45", // viridian green — the only saturated accent
  accentDeep: "#0b4836", // hover
  accentDeeper: "#093d2d", // pressed
  accentSoft: "#e4ede7", // pale green band, hovers, selected wells
  secondary: "#a9803f", // ochre — chips of small moment, never running text
  secondaryText: "#7f5f24", // ochre darkened for AA text
  line: "#26241e", // ink hairlines (the 1.5px line of the system)
  lineSoft: "#d8d1c3", // quiet table rules
  field: "#efe9dd", // track wells, progress ground
  footer: "#0e5a45", // the footer sits on viridian
  footerText: "#f6f2ea",
};

export const fonts = {
  body: '"Karla", "Segoe UI", system-ui, sans-serif',
  display: '"DM Serif Display", Georgia, "Times New Roman", serif',
};

export const radius = { panel: "14px", control: "8px" };
export const motion = { press: "120ms ease", state: "150ms ease", result: "300ms ease" };
export const layout = { maxWidth: 1160, measure: "78ch" };

// The brand mark: a small paint chip, three bands (wall, wood, textile) —
// drawn in code wherever the chrome needs it.
export const brandChip = ["#0e5a45", "#a9803f", "#f6f2ea"];

export const recipeStyles = `
/* AI Room Design — recipe: fonts, tokens, base elements.
   app/frame.css (the kit) owns geometry and the type scale; app/globals.css
   owns chrome, controls and page parts, all painted with these tokens. */
@font-face {
  font-family: "Karla";
  font-style: normal;
  font-weight: 200 800;
  font-display: swap;
  src: url(/fonts/karla-1160d748.woff2) format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
}
@font-face {
  font-family: "Karla";
  font-style: normal;
  font-weight: 200 800;
  font-display: swap;
  src: url(/fonts/karla-34719d77.woff2) format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
@font-face {
  font-family: "DM Serif Display";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url(/fonts/dmserif-3feafbe5.woff2) format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
}
@font-face {
  font-family: "DM Serif Display";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url(/fonts/dmserif-5d33cc1d.woff2) format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
:root {
  --bg: #f6f2ea;
  --surface: #ffffff;
  --surface-alt: #e4ede7; /* the soft viridian band tone (ss-band) */
  --ink: #26241e;
  --text: #26241e;
  --text-muted: #57534a;
  --accent: #0e5a45;
  --accent-deep: #0b4836;
  --accent-deeper: #093d2d;
  --on-accent: #ffffff;
  --accent-soft: #e4ede7;
  --accent-softer: #f0f5f1;
  --secondary: #a9803f;
  --secondary-text: #7f5f24;
  --line: #26241e;
  --hairline: color-mix(in srgb, #26241e 16%, transparent);
  --chip-edge: #c8c1b2;
  --field: #efe9dd;
  --radius: 14px;
  --radius-panel: 14px;
  --radius-control: 8px;
  --font-body: "Karla", "Avenir Next", "Segoe UI", system-ui, sans-serif;
  --font-display: "DM Serif Display", "Iowan Old Style", Georgia, serif;
  --shadow-float: 0 14px 34px rgba(38, 36, 30, 0.18);
}
html {
  background: var(--bg);
}
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-body);
  font-size: var(--step-0);
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}
h1, h2, h3, h4 {
  font-family: var(--font-display);
  font-weight: 400;
  line-height: 1.12;
  margin: 0 0 var(--space-xs);
  text-wrap: balance;
}
h1 { font-size: var(--step-4); }
h2 { font-size: var(--step-3); }
h3 { font-size: var(--step-1); }
p { text-wrap: pretty; }
a { color: var(--accent); text-underline-offset: 2px; }
a:hover { color: var(--accent-deep); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
::selection { background: var(--accent-soft); }
`;
