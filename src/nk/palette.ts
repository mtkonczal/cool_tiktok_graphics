// Palettes for the NK speedrun explainer (NKSpeedrun.tsx). Light-first: the
// screen is mostly typeset math, and dark-on-light reads like lecture notes.
//
// Three roles carry meaning, and each gets one color in every palette:
//   marker  -- "what I'm saying right now": a highlighter swipe behind the term
//   accent  -- results: boxed equations, section numbers, the speedrun clock
//   annot   -- annotations: underbrace labels ("love spending", "real rate")
// Everything else is ink or muted ink.
export type NKPalette = {
  id: string;
  bg: string;
  /** Optional faint dot grid on the background ("engineering paper"). */
  dots: string | null;
  ink: string;
  muted: string;
  rule: string;
  /** Fill behind a boxed result. */
  card: string;
  marker: string;
  /** Text color of a term while the marker is behind it. */
  markerInk: string;
  accent: string;
  annot: string;
  /** Caption: spoken-so-far words, upcoming words, the current word's chip. */
  capInk: string;
  capFuture: string;
};

// Default. Warm paper, near-black ink, highlighter yellow, a burnt-orange red
// for results, ink blue for annotations. The ink/paper pair is ~16:1; the
// marker sits behind ink (never as text), so it can be as loud as it likes.
export const PAPER: NKPalette = {
  id: "paper",
  bg: "#F6F2E9",
  dots: "rgba(29,27,23,0.07)",
  ink: "#1D1B17",
  muted: "#8A8377",
  rule: "#DDD5C4",
  card: "#FFFDF8",
  marker: "#FFD84D",
  markerInk: "#1D1B17",
  accent: "#C2410C",
  annot: "#25588F",
  capInk: "#1D1B17",
  capFuture: "rgba(29,27,23,0.38)",
};

// Cooler alternative: white-blue "graph paper", navy ink, mint marker.
export const GRAPH: NKPalette = {
  id: "graph",
  bg: "#F4F7FB",
  dots: "rgba(37,88,143,0.10)",
  ink: "#14213D",
  muted: "#7A8599",
  rule: "#D6DEEA",
  card: "#FFFFFF",
  marker: "#9BF0C8",
  markerInk: "#14213D",
  accent: "#D9480F",
  annot: "#6741D9",
  capInk: "#14213D",
  capFuture: "rgba(20,33,61,0.38)",
};

// Brand continuity with the jobs-day videos (butter_on_espresso / title
// cards). Dark, so the marker inverts: butter swipe, espresso text on it.
export const ESPRESSO: NKPalette = {
  id: "espresso",
  bg: "#191510",
  dots: null,
  ink: "#F7F3EA",
  muted: "#A29583",
  rule: "#3A322A",
  card: "#221C16",
  marker: "#F5D472",
  markerInk: "#191510",
  accent: "#FF6B35",
  annot: "#8EC5FF",
  capInk: "#F7F3EA",
  capFuture: "rgba(247,243,234,0.40)",
};

export const NK_PALETTES: Record<string, NKPalette> = { paper: PAPER, graph: GRAPH, espresso: ESPRESSO };
