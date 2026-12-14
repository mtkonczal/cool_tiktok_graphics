// The NK speedrun, scene by scene. Math follows nk_derived_final.html (the
// script + accuracy notes): discrete time, log-linearized around a zero-
// inflation steady state, α = 0 for the Phillips curve derivation.
//
// Every time is a spoken phrase resolved by transcript.ts's at(). A scene runs
// from its `start` until the next scene's start. Inside a scene:
//   lines  -- stacked top to bottom; each fades in at its own `at` (default:
//             scene start). Layout is fixed from the scene's first frame, so
//             nothing jumps when a later line arrives.
//   cues   -- [phrase, keys]: from that phrase on, the marker sits behind
//             every term tagged with those keys, until the next cue.
//   reveal -- [phrase, keys]: show an underbrace + label without a marker.
// A brace label also reveals the first time its key is cued, and stays.
//
// Tagging a term in TeX: K("key", tex) for a markable term, UB("key", tex,
// "label") for a markable term with an underbrace label. Keys are scoped to
// their scene; the same key on several terms marks all of them at once.
import { at } from "./transcript";

export type Line =
  | {
      kind: "tex";
      tex: string;
      at?: string;
      /** Base font size (px) before auto-fit shrinks anything too wide. */
      size?: number;
      boxed?: boolean;
      /** Equation number set to the right, LaTeX style: "A" renders as (A). */
      tag?: string;
      /** No relation sign of its own: continue the line above at the alignment column. */
      cont?: boolean;
      /** Alignment group: relation signs line up within a group (default 0). */
      group?: number;
      /** Small label right-aligned under the equation. */
      note?: string;
    }
  /** `text` may wrap runs in *asterisks* to set them in the accent color. */
  | { kind: "cap"; text: string; at?: string; until?: string; hero?: boolean; color?: "accent" | "annot" | "muted" | "ink"; size?: number }
  /** Photos shown one after another in one fixed frame (crossfade), each from its own phrase. */
  | {
      kind: "photos";
      at?: string;
      height: number;
      shots: { src: string; at: string; label: string }[];
      /** Rubber stamp slapped on the frame's corner. */
      stamp?: { text: string; at: string };
    }
  | { kind: "firms"; at?: string; resetAt: string; n: number; reset: number[] }
  | { kind: "splits"; at?: string }
  | { kind: "grwm"; at?: string }
  | { kind: "spacer"; px: number };

export type Scene = {
  id: string;
  start: string;
  section: 0 | 1 | 2 | 3 | 4;
  lines: Line[];
  cues?: [string, string[]][];
  reveal?: [string, string[]][];
  /** Derivation stacks: dim every earlier tex line once a newer one is in. */
  focus?: boolean;
  /** Vertical placement of the stack inside the stage. Default "center". */
  align?: "top" | "center";
  /** Title-card scenes: center every line instead of the flush-left, equals-aligned block. */
  centered?: boolean;
};

export const SECTIONS: Record<number, string> = {
  0: "",
  1: "The NK IS curve",
  2: "The NK Phillips curve",
  3: "The Taylor rule",
  4: "The tattoo",
};

export const K = (k: string, tex: string) => String.raw`\htmlClass{k-${k}}{${tex}}`;
// "|" in a label is a line break: labels sit side by side under one equation,
// so two short lines keep a label from being wider than the math it names.
const labelTex = (label: string) => {
  const parts = label.split("|").map((p) => String.raw`\text{${p}}`);
  return parts.length === 1 ? parts[0] : String.raw`\substack{${parts.join(String.raw`\\`)}}`;
};
export const UB = (k: string, tex: string, label: string) =>
  String.raw`\htmlClass{a-${k}}{\underbrace{\htmlClass{k-${k}}{${tex}}}_{\htmlClass{al-${k}}{${labelTex(label)}}}}`;

// ── The three equations ─────────────────────────────────────────────────────
const IS = String.raw`\tilde y_t = \mathbb{E}_t\tilde y_{t+1} - \frac{1}{\gamma}\big(i_t - \mathbb{E}_t\pi_{t+1} - r^n_t\big)`;
const PC = String.raw`\pi_t = \beta\,\mathbb{E}_t\pi_{t+1} + \kappa\,\tilde y_t`;
const TR = String.raw`i_t = \rho + \phi_\pi\,\pi_t + \phi_y\,\tilde y_t + v_t`;

// ── Speedrun clock ──────────────────────────────────────────────────────────
// Starts on "Let's rock", stops when the last equation is done (the Taylor
// rule's shock term). The Stiglitz detour is on the clock.
export const CLOCK = { start: at("rock"), stop: at("shock>") };
export const SPLITS = [
  { label: "IS curve", t: at("is curve") },
  { label: "Phillips curve", t: at("new keynesian phillips curve") },
  { label: "Taylor rule", t: at("shock>") },
];
export const TARGET_SECONDS = 240;

export const SCENES: Scene[] = [
  // ── 0 · Cold open ─────────────────────────────────────────────────────────
  {
    // Not said aloud: a GRWM title card over the first lines ("The people
    // demand it..."). The joke is the genre: a get-ready-with-me video whose
    // routine is a Lagrangian.
    id: "grwm",
    start: "0",
    section: 0,
    centered: true,
    // The voiceover opening: "Get ready with me to speedrun the three-equation
    // New Keynesian model, which won the Nobel Prize in Economics this week."
    lines: [{ kind: "grwm" }],
  },
  {
    id: "cold",
    start: "stay to the very end",
    section: 0,
    lines: [
      { kind: "cap", text: "The three-equation New Keynesian model", color: "muted", size: 36 },
      { kind: "spacer", px: 20 },
      { kind: "tex", tex: K("a", IS), tag: "A", size: 54 },
      { kind: "tex", tex: K("b", PC), tag: "B", size: 54 },
      { kind: "tex", tex: K("c", TR), tag: "C", size: 54 },
      { kind: "spacer", px: 20 },
      { kind: "cap", text: "Which one is my tattoo?", at: "which of these equations", color: "annot", size: 52 },
      { kind: "cap", text: "Guess: A, B, or C?", at: "make a guess", color: "annot", size: 44 },
    ],
    cues: [
      ["make a guess", ["a"]],
      ["guess now", ["b"]],
      ["now>", ["c"]],
      ["to be clear", []],
    ],
  },
  {
    id: "this",
    start: "to be clear",
    section: 0,
    lines: [
      { kind: "cap", text: "This…", hero: true, color: "accent", size: 76 },
      { kind: "cap", text: "Households", color: "muted" },
      { kind: "tex", size: 40, tex: String.raw`\max_{C_t,\,N_t,\,B_{t+1}}\; \mathbb{E}_0\sum_{t=0}^{\infty}\beta^t\left[\frac{C_t^{1-\gamma}}{1-\gamma} - \chi\frac{N_t^{1+\nu}}{1+\nu}\right]` },
      { kind: "tex", size: 40, tex: String.raw`\text{s.t. }\; C_t + \frac{B_{t+1}}{P_t(1+i_t)} = \frac{B_t}{P_t} + \frac{W_t}{P_t}N_t + \Pi_t + T_t` },
      { kind: "cap", text: "Final-good firm", color: "muted" },
      { kind: "tex", size: 40, tex: String.raw`Y_t = \left[\int_0^1 \big(Y^j_t\big)^{\frac{\varepsilon-1}{\varepsilon}}\,dj\right]^{\frac{\varepsilon}{\varepsilon-1}}` },
      { kind: "cap", text: "Intermediate firms (Calvo)", color: "muted" },
      { kind: "tex", size: 40, tex: String.raw`Y^j_t = A_t\big(N^j_t\big)^{1-\alpha}` },
      { kind: "tex", size: 40, tex: String.raw`\max_{P^*_t}\;\mathbb{E}_t\sum_{k=0}^{\infty}\theta^k m_{t,t+k}\left[\frac{P^*_t}{P_{t+k}}Y^j_{t+k|t} - \frac{W_{t+k}}{P_{t+k}}N^j_{t+k|t}\right]` },
    ],
  },
  {
    id: "into",
    // The "this." of "turn this into this." (3rd "this" in the transcript).
    start: "this#3",
    section: 0,
    lines: [
      { kind: "cap", text: "…into this.", hero: true, color: "accent", size: 76 },
      { kind: "spacer", px: 20 },
      { kind: "tex", tex: IS, size: 60 },
      { kind: "tex", tex: PC, size: 60 },
      { kind: "tex", tex: TR, size: 60 },
    ],
  },
  {
    id: "speedrun",
    centered: true,
    start: "let's see if we can",
    section: 0,
    lines: [
      { kind: "cap", text: "Speedrun", hero: true, size: 120, color: "accent" },
      { kind: "cap", text: "three equations from first principles", size: 44, color: "muted" },
      { kind: "spacer", px: 24 },
      { kind: "cap", text: "Target: under 4:00", size: 52, color: "annot", at: "under four minutes" },
      { kind: "cap", text: "Go.", size: 96, hero: true, at: "rock" },
    ],
  },

  // ── 1 · The NK IS curve ───────────────────────────────────────────────────
  {
    id: "utility",
    start: "first households",
    section: 1,
    lines: [
      { kind: "cap", text: "Households: utility", color: "muted" },
      {
        kind: "tex",
        size: 60,
        tex: String.raw`\max\; \mathbb{E}_0\sum_{t=0}^{${K("beta", String.raw`\infty`)}}${UB("beta", String.raw`\beta^t`, "the future")}\left[\;${UB("love", String.raw`\frac{C_t^{1-\gamma}}{1-\gamma}`, "love|spending")} - ${UB("hate", String.raw`\chi\frac{N_t^{1+\nu}}{1+\nu}`, "hate|working")}\;\right]`,
      },
      { kind: "cap", text: "C is consumption, N is hours worked", color: "muted", size: 36, at: "super relatable" },
    ],
    cues: [
      ["love spending", ["love"]],
      ["hate working", ["hate"]],
      ["super relatable", []],
      ["that's their utility", ["love", "hate"]],
      ["forward-looking", ["beta"]],
      ["they also have", []],
    ],
  },
  {
    id: "budget",
    start: "they also have a budget",
    section: 1,
    lines: [
      { kind: "cap", text: "Households: budget", color: "muted" },
      {
        kind: "tex",
        size: 56,
        tex: String.raw`${UB("spend", String.raw`${K("stuff", "C_t")} + ${K("bonds", String.raw`\frac{B_{t+1}}{P_t(1+i_t)}`)}`, "spend")} = ${UB("make", String.raw`${K("old", String.raw`\frac{B_t}{P_t}`)} + ${K("wages", String.raw`\frac{W_t}{P_t}N_t`)} + ${K("profits", String.raw`\Pi_t`)} + ${K("transfers", "T_t")}`, "make")}`,
      },
      { kind: "cap", text: "+ no-Ponzi condition", color: "annot", size: 40, at: "ponzi" },
    ],
    cues: [
      ["spend what", ["spend"]],
      ["they make", ["make"]],
      ["ponzi", []],
      ["buying stuff", ["stuff"]],
      ["and bonds", ["bonds"]],
      ["for spending", ["spend"]],
      ["old bonds", ["old"]],
      ["wages", ["wages"]],
      ["profits", ["profits"]],
      ["transfers", ["transfers"]],
      ["for making", ["make"]],
      ["set up", []],
    ],
  },
  {
    id: "lagrangian",
    start: "set up the lagrangian",
    section: 1,
    lines: [
      { kind: "cap", text: "Lagrangian", color: "muted" },
      {
        kind: "tex",
        size: 52,
        tex: String.raw`\mathcal{L} = \mathbb{E}_0\sum_{t=0}^{\infty}\beta^t\Bigg\{\frac{C_t^{1-\gamma}}{1-\gamma} - \chi\frac{N_t^{1+\nu}}{1+\nu}`,
      },
      {
        kind: "tex",
        size: 52,
        cont: true,
        tex: String.raw`+\;\lambda_t\!\left[\frac{B_t}{P_t} + \frac{W_t}{P_t}N_t + \Pi_t + T_t - C_t - \frac{B_{t+1}}{P_t(1+i_t)}\right]\Bigg\}`,
      },
    ],
  },
  {
    // The three derivatives get their own screen, one per "pew".
    id: "focs",
    start: "pew",
    section: 1,
    lines: [
      { kind: "cap", text: "First-order conditions", color: "muted" },
      {
        kind: "tex",
        at: "pew", group: 1,
        size: 44,
        tex: String.raw`{\LARGE\htmlClass{dv}{\frac{\partial\mathcal{L}}{\partial C_t}}} = \beta^t\big(C_t^{-\gamma} - \lambda_t\big) = 0`,
      },
      { kind: "tex", at: "pew", group: 1, size: 44, tex: String.raw`\Rightarrow\; ${K("lam", String.raw`\lambda_t = C_t^{-\gamma}`)}` },
      {
        kind: "tex",
        at: "pew#2", group: 1,
        size: 44,
        tex: String.raw`{\LARGE\htmlClass{dv}{\frac{\partial\mathcal{L}}{\partial N_t}}} = \beta^t\Big(-\chi N_t^{\nu} + \lambda_t\frac{W_t}{P_t}\Big) = 0`,
      },
      { kind: "tex", at: "pew#2", group: 1, size: 44, tex: String.raw`\Rightarrow\; ${K("mrs", String.raw`\frac{\chi N_t^{\nu}}{C_t^{-\gamma}}`)} = ${K("rw", String.raw`\frac{W_t}{P_t}`)}` },
      {
        kind: "tex",
        at: "pew#3", group: 1,
        size: 44,
        tex: String.raw`{\LARGE\htmlClass{dv}{\frac{\partial\mathcal{L}}{\partial B_{t+1}}}} = -\beta^t\frac{\lambda_t}{P_t(1+i_t)} + \beta^{t+1}\,\mathbb{E}_t\!\left[\frac{\lambda_{t+1}}{P_{t+1}}\right] = 0`,
      },
    ],
    cues: [
      ["lambda is marginal utility", ["lam"]],
      ["the real wage", ["rw"]],
      ["marginal rate of substitution", ["mrs"]],
      ["substitution>", ["rw", "mrs"]],
    ],
  },
  {
    id: "euler",
    start: "and the bond condition",
    section: 1,
    lines: [
      { kind: "cap", text: "Bond condition, rearranged", color: "muted" },
      { kind: "tex", size: 50, tex: String.raw`\lambda_t = \beta(1+i_t)\,\mathbb{E}_t\!\left[\lambda_{t+1}\frac{P_t}{P_{t+1}}\right]` },
      { kind: "tex", size: 50, at: "rearranged", tex: String.raw`C_t^{-\gamma} = \beta(1+i_t)\,\mathbb{E}_t\!\left[C_{t+1}^{-\gamma}\frac{P_t}{P_{t+1}}\right]`, note: "substitute λ from ∂C" },
      { kind: "spacer", px: 16 },
      {
        kind: "tex",
        size: 60,
        boxed: true,
        at: "euler equation",
        tex: String.raw`1 = \mathbb{E}_t\!\left[\beta\left(\frac{C_{t+1}}{C_t}\right)^{-\gamma}(1+i_t)\,\frac{P_t}{P_{t+1}}\right]`,
      },
      { kind: "cap", text: "The Euler equation. Classic.", color: "accent", at: "classic", size: 46 },
    ],
  },
  {
    id: "euler-read",
    start: "let's dig into",
    section: 1,
    lines: [
      { kind: "cap", text: "The consumption Euler equation", color: "muted" },
      { kind: "cap", text: "Hall (1978), Nobel 2026", color: "annot", size: 40, at: "just won the nobel" },
      { kind: "spacer", px: 20 },
      {
        kind: "tex",
        size: 66,
        tex: String.raw`${UB("today", String.raw`C_t^{-\gamma}`, "spend|today")} \;${K("eq", "=")}\; \beta\,\mathbb{E}_t\Big[${UB("ret", String.raw`(1+i_t)\frac{P_t}{P_{t+1}}`, "real|return")}\;${UB("tmrw", String.raw`C_{t+1}^{-\gamma}`, "spend|tomorrow")}\Big]`,
      },
      { kind: "spacer", px: 10 },
      { kind: "cap", text: "Marginal utility today = discounted, real-return-weighted marginal utility tomorrow", color: "muted", size: 34, at: "two sides balance" },
    ],
    cues: [
      ["left side", ["today"]],
      ["right side", ["ret", "tmrw"]],
      ["save it", ["ret"]],
      ["spend it tomorrow", ["tmrw"]],
      ["shift spending", ["eq"]],
      ["sure why not", []],
      ["indifferent", ["today", "tmrw"]],
      ["the markets make", ["ret"]],
      ["work>", []],
    ],
  },
  {
    id: "logs",
    start: "log linearize",
    section: 1,
    lines: [
      { kind: "cap", text: "Log-linearize: take logs, term by term", color: "muted" },
      { kind: "tex", size: 50, at: "literally", tex: String.raw`\ln(1+i_t)\approx i_t` },
      { kind: "tex", size: 50, at: "logarithms", tex: String.raw`\ln\!\left(\frac{C_{t+1}}{C_t}\right)^{-\gamma} = -\gamma\big(\hat c_{t+1}-\hat c_t\big)` },
      { kind: "tex", size: 50, at: "both sides", tex: String.raw`\ln\frac{P_t}{P_{t+1}} = -\pi_{t+1}` },
      { kind: "spacer", px: 10 },
      { kind: "tex", size: 52, at: "high school", tex: String.raw`0 = \ln\beta + i_t - \gamma\,\mathbb{E}_t\big[\hat c_{t+1}-\hat c_t\big] - \mathbb{E}_t\pi_{t+1}` },
    ],
  },
  {
    id: "solve",
    start: "and solve for consumption",
    section: 1,
    lines: [
      { kind: "cap", text: "Solve for consumption today", color: "muted" },
      { kind: "tex", size: 46, tex: String.raw`\ln\beta \equiv -\rho \;\Rightarrow\; \gamma\,\mathbb{E}_t\big[\hat c_{t+1}-\hat c_t\big] = i_t - \rho - \mathbb{E}_t\pi_{t+1}` },
      { kind: "tex", size: 56, at: "consumption today", tex: String.raw`${K("c", String.raw`\hat c_t`)} = \mathbb{E}_t${K("c", String.raw`\hat c_{t+1}`)} - \frac{1}{\gamma}\big(i_t - \rho - \mathbb{E}_t\pi_{t+1}\big)` },
      { kind: "spacer", px: 14 },
      { kind: "cap", text: "Market clearing: no investment, no government", color: "muted", at: "no investment" },
      { kind: "tex", size: 66, at: "gets eaten", tex: String.raw`${K("c", "C_t")} = ${K("y", "Y_t")}` },
      { kind: "tex", size: 56, at: "swap it in", tex: String.raw`${K("y", String.raw`\hat Y_t`)} = \mathbb{E}_t${K("y", String.raw`\hat Y_{t+1}`)} - \frac{1}{\gamma}\big(i_t - \rho - \mathbb{E}_t\pi_{t+1}\big)` },
    ],
    cues: [
      ["consumption today", ["c"]],
      ["now there's", []],
      ["gets eaten", ["c", "y"]],
      ["c swaps in", ["c"]],
      ["for y", ["y"]],
      ["all the things", []],
      ["swap it in", ["y"]],
    ],
  },
  {
    id: "flex",
    start: "same equation in a world",
    section: 1,
    lines: [
      { kind: "cap", text: "Sticky prices", color: "muted", size: 34 },
      { kind: "tex", size: 50, tex: String.raw`\hat Y_t = \mathbb{E}_t\hat Y_{t+1} - \frac{1}{\gamma}\big(i_t - \rho - \mathbb{E}_t\pi_{t+1}\big)` },
      { kind: "cap", text: "Flexible prices", color: "muted", size: 34, at: "fully flexible" },
      { kind: "tex", size: 50, at: "fully flexible", tex: String.raw`${K("yn", String.raw`\hat Y^n_t`)} = \mathbb{E}_t${K("yn", String.raw`\hat Y^n_{t+1}`)} - \frac{1}{\gamma}\big(${K("rn", "r^n_t")} - \rho\big)` },
      { kind: "spacer", px: 10 },
      { kind: "tex", size: 54, at: "output gap", tex: String.raw`${K("gap", String.raw`\tilde y_t`)} \equiv \hat Y_t - \hat Y^n_t`, note: "the output gap" },
      { kind: "spacer", px: 10 },
      { kind: "tex", size: 60, boxed: true, at: "and that's the new", tex: IS, note: "the New Keynesian IS curve" },
    ],
    cues: [
      ["natural level", ["yn"]],
      ["natural rate", ["rn"]],
      ["subtract one", []],
      ["output gap", ["gap"]],
      ["and that's the new", []],
    ],
  },
  {
    id: "is-read",
    start: "let's talk about each part",
    section: 1,
    lines: [
      { kind: "cap", text: "The NK IS curve, piece by piece", color: "muted" },
      { kind: "spacer", px: 20 },
      {
        kind: "tex",
        size: 62,
        boxed: true,
        tex: String.raw`${UB("gt", String.raw`\tilde y_t`, "gap|today")} = ${UB("gm", String.raw`\mathbb{E}_t\tilde y_{t+1}`, "gap|tomorrow")} - ${UB("ies", String.raw`\frac{1}{\gamma}`, "IES")}\big(${UB("rr", String.raw`i_t - \mathbb{E}_t\pi_{t+1}`, "real|rate")} - ${UB("nr", "r^n_t", "natural|rate")}\big)`,
      },
      { kind: "spacer", px: 30 },
      { kind: "tex", size: 52, at: "people save", tex: String.raw`i_t - \mathbb{E}_t\pi_{t+1} > r^n_t \;\Rightarrow\; \text{save more} \;\Rightarrow\; ${K("down", String.raw`\tilde y_t\downarrow`)}` },
    ],
    cues: [
      ["today's output gap", ["gt"]],
      ["gap you expect tomorrow", ["gm"]],
      ["brainiac", ["gm"]],
      ["real interest rates", ["rr"]],
      ["above the natural rate", ["rr", "nr"]],
      ["people save", []],
      ["gap goes negative", ["down"]],
    ],
    reveal: [["spending falls", ["ies"]]],
  },

  // ── 2 · The NK Phillips curve ─────────────────────────────────────────────
  {
    id: "firms",
    centered: true,
    start: "now firms",
    section: 2,
    lines: [
      { kind: "cap", text: "Part 2", color: "muted", size: 44 },
      { kind: "cap", text: "Now, firms.", hero: true, size: 110 },
      { kind: "cap", text: "(it gets jankier)", color: "accent", size: 56, at: "jankier" },
    ],
  },
  {
    id: "stiglitz",
    centered: true,
    start: "but we should pause",
    section: 2,
    lines: [
      { kind: "cap", text: "God bless Joe Stiglitz", hero: true, size: 64, at: "god bless" },
      { kind: "cap", text: "Dixit and Stiglitz (1977): imperfect competition, done properly", color: "annot", size: 36, at: "with dixit" },
      { kind: "spacer", px: 24 },
      { kind: "cap", text: "absolute GOAT", color: "accent", size: 56, at: "goat" },
    ],
  },
  {
    id: "keynes-room",
    centered: true,
    start: "here's him",
    section: 2,
    lines: [
      {
        kind: "photos",
        height: 640,
        shots: [
          { src: "nk/me_stiglitz.png", at: "here's him", label: "Joe Stiglitz and me in Keynes's rooms, King's College, 2010" },
          { src: "nk/keynes_bathtub.png", at: "later i would", label: "Keynes's bathtub" },
        ],
        stamp: { text: "Team Macro", at: "team macro" },
      },
      { kind: "cap", text: "↑ Duncan Grant on the walls", color: "annot", size: 40, at: "duncan grant", until: "later i would" },
    ],
  },
  {
    id: "dixit",
    start: "so we have",
    section: 2,
    lines: [
      { kind: "cap", text: "Dixit-Stiglitz monopolistic competition", color: "muted" },
      {
        kind: "tex",
        size: 56,
        tex: String.raw`Y_t = \left[${K("cont", String.raw`\int_0^1`)} \big(Y^j_t\big)^{\frac{${K("eps", String.raw`\varepsilon`)}-1}{${K("eps", String.raw`\varepsilon`)}}}\,${K("cont", "dj")}\right]^{\frac{\varepsilon}{\varepsilon-1}}, \qquad ${K("eps", String.raw`\varepsilon`)} > 1`,
        note: "final-good firm bundles varieties j ∈ [0,1]",
      },
      { kind: "spacer", px: 16 },
      { kind: "cap", text: "Demand for variety j", color: "muted", at: "pricing power" },
      { kind: "tex", size: 60, at: "pricing power", tex: String.raw`Y^j_t = \left(${K("pj", String.raw`\frac{P^j_t}{P_t}`)}\right)^{-\varepsilon} Y_t` },
      { kind: "tex", size: 44, at: "how they set", tex: String.raw`P_t = \left[\int_0^1 \big(P^j_t\big)^{1-\varepsilon}\,dj\right]^{\frac{1}{1-\varepsilon}}`, note: "price index" },
    ],
    cues: [
      ["continuum", ["cont"]],
      ["slightly differentiated", ["eps"]],
      ["pricing power", ["pj"]],
      ["set prices", ["pj"]],
    ],
  },
  {
    id: "calvo",
    start: "but prices are sticky",
    section: 2,
    lines: [
      { kind: "cap", text: "Calvo pricing", color: "muted" },
      { kind: "spacer", px: 10 },
      { kind: "firms", at: "each period", resetAt: "reset with", n: 12, reset: [1, 6, 10] },
      { kind: "spacer", px: 30 },
      { kind: "tex", size: 62, at: "reset with", tex: String.raw`\Pr(\text{reset}) = ${K("reset", String.raw`1-\theta`)} \qquad \Pr(\text{stuck}) = ${K("stuck", String.raw`\theta`)}` },
    ],
    cues: [
      ["one minus theta", ["reset"]],
      ["you're stuck", ["stuck"]],
    ],
  },
  {
    id: "ideal-1",
    start: "assuming some constant returns",
    section: 2,
    lines: [
      { kind: "cap", text: "Step 1: the ideal price", color: "muted" },
      { kind: "tex", size: 52, tex: String.raw`Y^j_t = A_t N^j_t \quad (\alpha = 0) \qquad MC_t = \frac{W_t}{A_t}`, note: "constant returns" },
      { kind: "tex", size: 50, at: "if you could reset", tex: String.raw`\max_{P^j_t}\;\big(P^j_t - MC_t\big)\left(\frac{P^j_t}{P_t}\right)^{-\varepsilon}Y_t` },
      { kind: "tex", size: 62, at: "fixed markup", tex: String.raw`P^{\text{opt}}_t = ${UB("mu", String.raw`\frac{\varepsilon}{\varepsilon-1}`, "markup")}\,${K("mc", "MC_t")}` },
    ],
    cues: [
      ["fixed markup", ["mu"]],
      ["marginal cost>", ["mc"]],
    ],
  },
  {
    id: "ideal-2",
    start: "yet marginal costs",
    section: 2,
    lines: [
      { kind: "cap", text: "In logs, around the steady state", color: "muted" },
      { kind: "tex", size: 48, tex: String.raw`p^{\text{opt}}_t = p_t + \widehat{mc}_t` },
      { kind: "tex", size: 46, tex: String.raw`\widehat{mc}_t = \hat w_t - \hat a_t = (\gamma+\nu)\,\hat Y_t - (1+\nu)\,\hat a_t` },
      { kind: "tex", size: 46, at: "move with", tex: String.raw`\hat Y^n_t = \tfrac{1+\nu}{\gamma+\nu}\,\hat a_t \;\Rightarrow\; ${K("mcgap", String.raw`\widehat{mc}_t = (\gamma+\nu)\,\tilde y_t`)}` },
      { kind: "spacer", px: 10 },
      { kind: "tex", size: 60, boxed: true, at: "runs hot", tex: String.raw`${K("popt", String.raw`p^{\text{opt}}_t`)} = p_t + (\gamma+\nu)\,${K("hot", String.raw`\tilde y_t`)}` },
    ],
    cues: [
      ["move with the output gap", ["mcgap"]],
      ["runs hot", ["hot"]],
      ["higher price", ["popt"]],
      ["maybe you", []],
    ],
  },
  {
    id: "price-level",
    start: "the price level is",
    section: 2,
    lines: [
      { kind: "cap", text: "Step 2: the price level", color: "muted" },
      { kind: "tex", size: 50, tex: String.raw`P_t^{1-\varepsilon} = \theta ${K("old", String.raw`P_{t-1}^{1-\varepsilon}`)} + (1-\theta)${K("new", String.raw`\big(P^*_t\big)^{1-\varepsilon}`)}` },
      { kind: "tex", size: 50, tex: String.raw`p_t = \theta\,${K("old", "p_{t-1}")} + (1-\theta)\,${K("new", "p^*_t")}` },
      { kind: "spacer", px: 10 },
      { kind: "tex", size: 62, boxed: true, at: "so inflation", tex: String.raw`\pi_t = ${UB("share", String.raw`(1-\theta)`, "share that|reset")}\,${UB("far", String.raw`\big(p^*_t - p_{t-1}\big)`, "how far|they move")}` },
    ],
    cues: [
      ["old prices", ["old"]],
      ["new prices", ["new"]],
      ["share of firms", ["share"]],
      ["how far", ["far"]],
    ],
  },
  {
    id: "reset",
    start: "a resetting firm",
    section: 2,
    lines: [
      { kind: "cap", text: "Step 3: the reset price", color: "muted" },
      { kind: "tex", size: 52, at: "stuck for a while", tex: String.raw`\min_{p^*_t}\;\mathbb{E}_t\sum_{k=0}^{\infty}(\beta\theta)^k\big(p^*_t - ${K("popt", String.raw`p^{\text{opt}}_{t+k}`)}\big)^2` },
      { kind: "tex", size: 56, at: "weighted average", tex: String.raw`p^*_t = (1-\beta\theta)${K("avg", String.raw`\sum_{k=0}^{\infty}(${K("b", String.raw`\beta`)}${K("th", String.raw`\theta`)})^k\,\mathbb{E}_t\,p^{\text{opt}}_{t+k}`)}` },
      { kind: "tex", size: 52, at: "still stuck>", tex: String.raw`p^*_t = (1-\beta\theta)\,p^{\text{opt}}_t + \beta\theta\,\mathbb{E}_t\,p^*_{t+1}`, note: "same thing, recursively" },
    ],
    cues: [
      ["today's ideal price", ["popt"]],
      ["weighted average", ["avg"]],
      ["discounted by beta#2", ["b"]],
      ["odds", ["th"]],
      ["still stuck>", []],
    ],
  },
  {
    id: "combine",
    start: "plug that into",
    section: 2,
    lines: [
      { kind: "cap", text: "Step 4: combine", color: "muted" },
      { kind: "tex", size: 40, tex: String.raw`p^*_t - p_{t-1} = (1-\beta\theta)\big(p^{\text{opt}}_t - p_{t-1}\big) + \beta\theta\,\mathbb{E}_t\big(p^*_{t+1} - p_{t-1}\big)` },
      { kind: "tex", size: 40, at: "subtract substitute", tex: String.raw`p^*_t - p_{t-1} = (1-\beta\theta)(\gamma+\nu)\,\tilde y_t + \pi_t + \beta\theta\,\mathbb{E}_t\big(p^*_{t+1} - p_t\big)` },
      { kind: "tex", size: 40, at: "substitute", tex: String.raw`\frac{\pi_t}{1-\theta} = (1-\beta\theta)(\gamma+\nu)\,\tilde y_t + \pi_t + \frac{\beta\theta}{1-\theta}\,\mathbb{E}_t\pi_{t+1}` },
      { kind: "tex", size: 44, at: "collect terms", tex: String.raw`\theta\,\pi_t = (1-\theta)(1-\beta\theta)(\gamma+\nu)\,\tilde y_t + \beta\theta\,\mathbb{E}_t\pi_{t+1}` },
      { kind: "cap", text: "yeah yeah yeah", color: "annot", size: 44, at: "yeah" },
    ],
  },
  {
    id: "nkpc",
    start: "and out pops",
    section: 2,
    lines: [
      { kind: "cap", text: "Out pops the", color: "muted", size: 44 },
      { kind: "cap", text: "New Keynesian Phillips curve", hero: true, size: 60, color: "accent" },
      { kind: "spacer", px: 26 },
      { kind: "tex", size: 80, boxed: true, at: "phillips curve", tex: String.raw`${K("pi", String.raw`\pi_t`)} = ${K("epi", String.raw`\beta\,\mathbb{E}_t\pi_{t+1}`)} + ${K("kap", String.raw`\kappa`)}\,${K("gap", String.raw`\tilde y_t`)}` },
      { kind: "spacer", px: 26 },
      { kind: "tex", size: 54, at: "phillips curve", tex: String.raw`${K("kap", String.raw`\kappa`)} \equiv \frac{(1-\theta)(1-\beta\theta)(\gamma+\nu)}{\theta}` },
    ],
    cues: [
      ["inflation today", ["pi"]],
      ["expected inflation tomorrow", ["epi"]],
      ["kappa", ["kap"]],
      ["times the output gap", ["gap"]],
      ["times the output gap>", []],
    ],
  },

  // ── 3 · The Taylor rule ───────────────────────────────────────────────────
  {
    id: "unknowns",
    start: "the last one's the easiest",
    section: 3,
    lines: [
      { kind: "cap", text: "Two equations…", color: "muted", at: "two equations" },
      { kind: "tex", size: 52, at: "two equations", tex: String.raw`${K("y", String.raw`\tilde y_t`)} = \mathbb{E}_t\tilde y_{t+1} - \frac{1}{\gamma}\big(${K("i", "i_t")} - \mathbb{E}_t\pi_{t+1} - r^n_t\big)` },
      { kind: "tex", size: 52, at: "two equations", tex: String.raw`${K("p", String.raw`\pi_t`)} = \beta\,\mathbb{E}_t\pi_{t+1} + \kappa\,\tilde y_t` },
      { kind: "cap", text: "…three unknowns: ỹ, π, i", color: "muted", at: "three unknowns" },
      { kind: "spacer", px: 30 },
      { kind: "cap", text: "Somebody has to set i, the interest rate", hero: true, size: 60, at: "somebody" },
    ],
    cues: [
      ["three unknowns", ["y", "p", "i"]],
      ["somebody", ["i"]],
    ],
  },
  {
    id: "taylor",
    start: "and it follows a taylor rule",
    section: 3,
    lines: [
      { kind: "cap", text: "Taylor rule", color: "muted" },
      { kind: "tex", size: 44, tex: String.raw`\ln\!\left(\frac{1+i_t}{1+i}\right) = \phi_\pi \ln\!\left(\frac{P_t}{P_{t-1}}\right) + \phi_y \ln\!\left(\frac{Y_t}{Y^n_t}\right) + v_t` },
      { kind: "spacer", px: 30 },
      { kind: "tex", size: 76, boxed: true, at: "responds", tex: String.raw`i_t = \rho + ${K("tp", String.raw`\phi_\pi\,\pi_t`)} + ${K("ty", String.raw`\phi_y\,\tilde y_t`)} + ${K("tv", "v_t")}` },
      { kind: "cap", text: "steady state: i = ρ ≡ −ln β", color: "muted", size: 34, at: "responds" },
    ],
    cues: [
      ["to inflation", ["tp"]],
      ["plus the output gap", ["ty"]],
      ["shock", ["tv"]],
      ["shock>", []],
    ],
  },

  // ── 4 · The tattoo ────────────────────────────────────────────────────────
  {
    id: "tattoo",
    start: "so which equation",
    section: 4,
    lines: [
      { kind: "cap", text: "Which one is the tattoo?", hero: true, size: 60 },
      { kind: "spacer", px: 20 },
      { kind: "tex", tex: K("a", IS), tag: "A", size: 54 },
      { kind: "tex", tex: K("b", PC), tag: "B", size: 54 },
      { kind: "tex", tex: K("c", TR), tag: "C", size: 54 },
      { kind: "spacer", px: 20 },
      { kind: "cap", text: "B: the New Keynesian Phillips curve", color: "accent", size: 46, at: "new keynesian phillips curve#2" },
      { kind: "cap", text: "correct!", size: 64, color: "annot", at: "correct" },
    ],
    cues: [["new keynesian phillips curve#2", ["b"]]],
  },
  {
    id: "tattoo-2",
    start: "celebrate",
    section: 4,
    lines: [
      // Not labeled "the tattoo": the arm uses its own notation (see the
      // tattoo note in nk_derived/README.md), so this is the derived form.
      { kind: "cap", text: "New Keynesian Phillips curve", color: "muted" },
      { kind: "tex", size: 92, boxed: true, tex: PC },
      { kind: "spacer", px: 30 },
      { kind: "cap", text: "an equation economists use to understand inflation", color: "ink", size: 40, at: "an equation economists" },
      { kind: "cap", text: "…that is notoriously awful at it", color: "accent", size: 46, at: "notoriously" },
    ],
  },
  {
    id: "close",
    start: "but there you have it",
    section: 4,
    lines: [
      { kind: "cap", text: "Demand", color: "muted", size: 36 },
      { kind: "tex", size: 54, tex: K("d", IS) },
      { kind: "cap", text: "Supply", color: "muted", size: 36 },
      { kind: "tex", size: 54, tex: K("s", PC) },
      { kind: "cap", text: "Policy", color: "muted", size: 36 },
      { kind: "tex", size: 54, tex: K("p", TR) },
    ],
    cues: [
      ["demand supply", ["d"]],
      ["supply", ["s"]],
      ["policy", ["p"]],
      ["that's the new keynesian model", ["d", "s", "p"]],
      ["how do we do", []],
    ],
  },
  {
    id: "time",
    centered: true,
    start: "how do we do",
    section: 4,
    lines: [
      { kind: "cap", text: "How'd we do?", hero: true, size: 80 },
      { kind: "spacer", px: 30 },
      { kind: "splits" },
    ],
  },
];

// Resolve every phrase once at module load: a phrase that doesn't match
// throws here, at bundle time, not silently mid-render.
export type ResolvedScene = Scene & {
  t0: number;
  t1: number;
  lineAt: number[];
  cueAt: { t: number; keys: string[] }[];
  revealAt: { t: number; keys: string[] }[];
};

export function resolveScenes(totalSeconds: number): ResolvedScene[] {
  const starts = SCENES.map((s) => at(s.start));
  for (let i = 1; i < starts.length; i++) {
    if (!(starts[i] > starts[i - 1])) throw new Error(`nk scenes out of order at ${SCENES[i].id}`);
  }
  return SCENES.map((s, i) => {
    const t0 = starts[i];
    const t1 = i + 1 < starts.length ? starts[i + 1] : totalSeconds;
    const lineAt = s.lines.map((l) => ("at" in l && l.at ? Math.max(t0, at(l.at)) : t0));
    const cueAt = (s.cues ?? []).map(([a, keys]) => ({ t: at(a), keys }));
    const revealAt = (s.reveal ?? []).map(([a, keys]) => ({ t: at(a), keys }));
    for (const c of [...cueAt, ...revealAt]) {
      if (c.t < t0 - 0.01 || c.t > t1 + 0.01) throw new Error(`nk scene ${s.id}: cue at ${c.t.toFixed(2)}s outside [${t0.toFixed(2)}, ${t1.toFixed(2)}]`);
    }
    return { ...s, t0, t1, lineAt, cueAt, revealAt };
  });
}
