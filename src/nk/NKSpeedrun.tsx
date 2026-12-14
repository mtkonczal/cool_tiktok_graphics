import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import katex from "katex";
import "katex/dist/katex.min.css";
import "../fonts";
import { NK_PALETTES, NKPalette } from "./palette";
import { WORDS, at } from "./transcript";
import { AUDIO_SECONDS, FOOTAGE_FRAMES, FPS, SRC_CUT, VO_SECONDS, srcToComp } from "./edit";
import { CLOCK, Line, ResolvedScene, SECTIONS, SPLITS, TARGET_SECONDS, resolveScenes } from "./scenes";

// Full-screen (1080x1920) narrated explainer for the NK speedrun TikTok:
// typeset equations that build as Mike talks, a marker that lands on each
// term as he says it, word-timed captions, a speedrun clock, and a reserved
// slot where his background-removed footage goes. Same length as the edited
// footage (nk_dervied_raw.mov), frame for frame, so the two stack on one
// timeline with no offset. Scene content: scenes.ts. Timing: transcript.ts.

export type NKSpeedrunProps = {
  palette?: "paper" | "graph" | "espresso";
  /**
   * What sits in the presenter circle:
   *   "full"    the footage, full resolution (public/nk/bubble_full.mp4)
   *   "cutout"  background-removed footage on a plain disc (public/nk/bubble_cutout.webm)
   *   "disc"    an empty disc, for compositing your own cutout elsewhere
   *   "preview" same as "full" (kept for older commands)
   *   "placeholder" / "none"
   */
  presenter?: "none" | "placeholder" | "disc" | "preview" | "full" | "cutout";
  captions?: boolean;
  /** Face for brace labels and handwritten asides (see ANNOT_FONTS). */
  annotFont?: AnnotFontId;
  /** Opening title card style (see GRWM_STYLES). */
  grwmStyle?: GrwmStyle;
  audio?: boolean;
};

// The footage ends on "How do we do on time?"; hold the splits card a beat
// past it. Everything before AUDIO_SECONDS lines up 1:1 with the footage.
export const TAIL_SECONDS = 2.5;
export const NK_DURATION_FRAMES = Math.round((AUDIO_SECONDS + TAIL_SECONDS) * FPS);
const SCENES = resolveScenes(AUDIO_SECONDS + TAIL_SECONDS);

// ── Layout (px, 1080x1920) ──────────────────────────────────────────────────
// TikTok's own UI owns the top ~160px, the bottom ~480px, and a right rail
// from ~y=950 down (theme.ts SAFE/TEXTSAFE). The stage sits above the rail,
// so it can run wider than TEXTSAFE; the caption band and the presenter
// bubble share one row just above the bottom UI.
const TOPBAR = { y: 176, h: 96 };
const STAGE = { x: 64, y: 300, w: 952, h: 810 };
const BUBBLE = { cx: 214, cy: 1290, r: 158 };
const CAPBOX = { x: 404, y: 1150, w: 500, h: 290 };
const FADE = 0.22; // s, scene/line fade

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

// KaTeX + text fonts must be in before any measuring, or the fit and the
// marker rectangles are computed against fallback metrics.
const FONTS_READY: Promise<unknown> =
  typeof document === "undefined"
    ? Promise.resolve()
    : Promise.all(
        [
          "48px KaTeX_Main",
          "italic 48px KaTeX_Main",
          "italic 48px KaTeX_Math",
          "48px KaTeX_AMS",
          "48px KaTeX_Size1",
          "48px KaTeX_Size2",
          "48px KaTeX_Size3",
          "48px KaTeX_Size4",
          "48px KaTeX_Caligraphic",
          "800 48px Archivo",
          "700 48px Archivo",
          "600 48px Newsreader",
          "700 48px Noteworthy",
          "bold 48px KaTeX_Main",
          "700 48px 'Bradley Hand'",
          "700 48px 'Chalkboard SE'",
        ].map((f) => document.fonts.load(f).catch(() => null))
      ).then(() => document.fonts.ready);

function renderTex(tex: string) {
  return katex.renderToString(String.raw`\displaystyle ` + tex, {
    throwOnError: true,
    displayMode: false,
    trust: true,
    strict: false,
  });
}

// ── Marker timing per key ───────────────────────────────────────────────────
type Interval = { a: number; b: number };
function keyIntervals(scene: ResolvedScene): Record<string, Interval[]> {
  const out: Record<string, Interval[]> = {};
  scene.cueAt.forEach((c, i) => {
    const end = i + 1 < scene.cueAt.length ? scene.cueAt[i + 1].t : scene.t1;
    for (const k of c.keys) {
      const list = (out[k] ??= []);
      const last = list[list.length - 1];
      if (last && Math.abs(last.b - c.t) < 1e-6) last.b = end; // consecutive cues: one swipe
      else list.push({ a: c.t, b: end });
    }
  });
  return out;
}
function revealTimes(scene: ResolvedScene): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of [...scene.cueAt, ...scene.revealAt]) for (const k of c.keys) out[k] = Math.min(out[k] ?? Infinity, c.t);
  return out;
}
const SWEEP = 0.22;
const UNSWEEP = 0.2;
function markerState(iv: Interval[] | undefined, t: number) {
  if (!iv) return { sweep: 0, alpha: 0 };
  for (const { a, b } of iv) {
    if (t >= a && t < b + UNSWEEP) {
      return { sweep: ease((t - a) / SWEEP), alpha: t < b ? 1 : 1 - clamp01((t - b) / UNSWEEP) };
    }
  }
  return { sweep: 0, alpha: 0 };
}

// Union of the glyph boxes under a tagged KaTeX span. The span's own box is
// useless (KaTeX positions children with vlists), so take every leaf that
// holds text, plus fraction rules and SVGs (radicals, big delimiters).
function glyphRect(el: Element) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (r: DOMRect) => {
    if (r.width <= 0 || r.height <= 0) return;
    x0 = Math.min(x0, r.left);
    y0 = Math.min(y0, r.top);
    x1 = Math.max(x1, r.right);
    y1 = Math.max(y1, r.bottom);
  };
  const walk = (n: Element) => {
    if (n.classList.contains("frac-line") || n.tagName.toLowerCase() === "svg") {
      take(n.getBoundingClientRect());
      return;
    }
    for (const c of Array.from(n.childNodes)) {
      if (c.nodeType === 3 && (c.textContent ?? "").trim()) {
        take(n.getBoundingClientRect());
        break;
      }
    }
    for (const c of Array.from(n.children)) walk(c);
  };
  walk(el);
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

type Rect = { line: number; x: number; y: number; w: number; h: number };

const baseSize = (l: Line) =>
  l.kind === "tex" ? l.size ?? 56 : l.kind === "cap" ? l.size ?? (l.hero ? 76 : 38) : 0;

// Type roles. Math is KaTeX (Computer Modern); prose labels borrow KaTeX's
// own text italic so they read like notes in the same document; asides and
// annotations are in a handwriting face (a system font on this Mac, so
// Chrome finds it by name); titles are Newsreader.
const SERIF = "Newsreader, serif";
const NOTE = "KaTeX_Main, 'Latin Modern Roman', serif";
// The annotation face (brace labels, asides, splits) is a render setting
// (`annotFont`) while we pick one; every consumer reads it through context.
export const ANNOT_FONTS = {
  noteworthy: { family: "Noteworthy, cursive", weight: 700, style: "normal", scale: 1.12 },
  bradley: { family: "'Bradley Hand', cursive", weight: 700, style: "normal", scale: 1.15 },
  chalkboard: { family: "'Chalkboard SE', cursive", weight: 700, style: "normal", scale: 1.0 },
  cmitalic: { family: "KaTeX_Main, serif", weight: 400, style: "italic", scale: 1.12 },
  newsreader: { family: "Newsreader, serif", weight: 600, style: "normal", scale: 1.05 },
  archivo: { family: "Archivo, sans-serif", weight: 700, style: "normal", scale: 1.0 },
} as const;
export type AnnotFontId = keyof typeof ANNOT_FONTS;
type AnnotFont = (typeof ANNOT_FONTS)[AnnotFontId];
const AnnotCtx = React.createContext<AnnotFont>(ANNOT_FONTS.cmitalic);
const handStyle = (f: AnnotFont): React.CSSProperties => ({ fontFamily: f.family, fontWeight: f.weight, fontStyle: f.style });
const WIPE = 0.5; // s, an equation "writes on" left to right
const UNDERLINE = 0.35; // s, the hand-drawn underline under a result

// First relation sign (=, ≡, ≈, >, ⇒) at the top level of a KaTeX line --
// not inside a fraction, script or underbrace (those all live in vlists).
function relationX(el: HTMLElement) {
  const k = el.querySelector(".katex-html");
  if (!k) return null;
  const rel = Array.from(k.querySelectorAll<HTMLElement>(".mrel")).find((m) => !m.closest(".vlist"));
  return rel ? rel.getBoundingClientRect().left - el.getBoundingClientRect().left : null;
}

// ── One scene ───────────────────────────────────────────────────────────────
const SceneView: React.FC<{
  scene: ResolvedScene;
  t: number;
  pal: NKPalette;
}> = ({ scene, t, pal }) => {
  const hand = React.useContext(AnnotCtx);
  const html = useMemo(() => scene.lines.map((l) => (l.kind === "tex" ? renderTex(l.tex) : "")), [scene]);
  const intervals = useMemo(() => keyIntervals(scene), [scene]);
  const reveals = useMemo(() => revealTimes(scene), [scene]);
  const braceKeys = useMemo(() => {
    const ks = new Set<string>();
    for (const l of scene.lines) if (l.kind === "tex") for (const m of l.tex.matchAll(/\\htmlClass\{a-([^}]+)\}/g)) ks.add(m[1]);
    return [...ks];
  }, [scene]);
  // Lines that start with the scene write on one after another, not all at once.
  const startAt = useMemo(() => {
    let n = 0;
    return scene.lines.map((l, i) => (l.kind === "tex" && scene.lineAt[i] === scene.t0 ? scene.t0 + 0.12 * n++ : scene.lineAt[i]));
  }, [scene]);

  const contentRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [handle] = useState(() => delayRender(`nk scene ${scene.id}`));
  const [ready, setReady] = useState(false);
  const [scale, setScale] = useState<number[] | null>(null);
  const [fitIter, setFitIter] = useState(0);
  const [layout, setLayout] = useState<{ shift: number[]; blockLeft: number; rowW: number[]; rowH: number[] } | null>(null);
  const [rects, setRects] = useState<Record<string, Rect[]> | null>(null);

  useEffect(() => {
    FONTS_READY.then(() => setReady(true)).catch(() => setReady(true));
  }, []);

  useLayoutEffect(() => {
    if (!ready) return;
    try {
      if (!scale) {
        // Pass 1 (at base sizes): shrink any line wider than the stage, then
        // shrink everything together if the stack is taller than the stage.
        // KaTeX, tags and notes are all em-based, so size is linear.
        const per = scene.lines.map((l, i) => {
          const el = contentRefs.current[i];
          if (!el || l.kind !== "tex") return 1;
          return Math.min(1, (STAGE.w - 8) / el.offsetWidth);
        });
        let flexH = 0;
        let fixedH = 0;
        scene.lines.forEach((l, i) => {
          if (l.kind === "spacer") fixedH += l.px;
          else fixedH += GAP;
          const el = contentRefs.current[i];
          if (el && l.kind !== "spacer") flexH += el.offsetHeight * per[i];
        });
        const f = Math.min(1, (STAGE.h - fixedH) / Math.max(1, flexH));
        setScale(per.map((p) => p * f));
        return;
      }
      if (!layout) {
        // Pass 2: line the relation signs up in one column, like an align
        // environment. A line with no relation either continues the line
        // above at the column (`cont`) or starts flush at the block's left.
        // Lines align within their `group` (default 0), each group its own column.
        const tex = scene.lines.map((l, i) => (l.kind === "tex" ? contentRefs.current[i] : null));
        const rel = tex.map((el) => (el ? relationX(el) : null));
        const grp = scene.lines.map((l) => (l.kind === "tex" ? l.group ?? 0 : -1));
        const colOf = (g: number) => Math.max(0, ...rel.filter((x, i): x is number => x !== null && grp[i] === g));
        const shift = scene.lines.map((l, i) => {
          if (l.kind !== "tex") return 0;
          if (rel[i] !== null) return colOf(grp[i]) - (rel[i] as number);
          return l.cont ? colOf(grp[i]) : 0;
        });
        const row = (el: HTMLElement | null) => el?.querySelector<HTMLElement>("[data-row]") ?? null;
        const rowW = tex.map((el) => row(el)?.offsetWidth ?? 0);
        const rowH = tex.map((el) => row(el)?.offsetHeight ?? 0);
        const texW = Math.max(0, ...tex.map((el, i) => (el ? shift[i] + el.offsetWidth : 0)));
        if (texW > STAGE.w - 8 && fitIter < 3) {
          // Aligning made the block too wide: shrink everything and redo.
          const g = (STAGE.w - 8) / texW;
          setScale(scale.map((s) => s * g));
          setFitIter(fitIter + 1);
          return;
        }
        const capW = Math.max(0, ...scene.lines.map((l, i) => (l.kind === "cap" && !l.hero ? contentRefs.current[i]?.offsetWidth ?? 0 : 0)));
        const blockW = Math.min(STAGE.w, Math.max(texW, capW));
        setLayout({ shift, blockLeft: Math.max(0, (STAGE.w - blockW) / 2), rowW, rowH });
        return;
      }
      if (!rects) {
        // Pass 3: marker rectangles, in each line's own box.
        const out: Record<string, Rect[]> = {};
        scene.lines.forEach((l, i) => {
          const el = contentRefs.current[i];
          if (!el || l.kind !== "tex") return;
          const b = el.getBoundingClientRect();
          const base = { left: b.left + el.clientLeft, top: b.top + el.clientTop };
          el.querySelectorAll('[class*="k-"]').forEach((node) => {
            const key = Array.from(node.classList).find((c) => c.startsWith("k-"));
            if (!key) return;
            const r = glyphRect(node);
            if (!r) return;
            (out[key.slice(2)] ??= []).push({ line: i, x: r.x0 - base.left, y: r.y0 - base.top, w: r.x1 - r.x0, h: r.y1 - r.y0 });
          });
        });
        setRects(out);
        continueRender(handle);
      }
    } catch (e) {
      continueRender(handle);
      throw e;
    }
  }, [ready, scale, layout, rects, fitIter, scene, handle]);

  // Per-frame CSS: brace/label reveal and active-term ink.
  const s = `#sc-${scene.id}`;
  const css =
    braceKeys
      .map((k) => {
        const rt = reveals[k];
        const o = rt === undefined ? 0 : clamp01((t - rt) / 0.25);
        return (
          `${s} .a-${k} .brace-left,${s} .a-${k} .brace-center,${s} .a-${k} .brace-right{opacity:${o};color:${pal.annot}}` +
          `${s} .al-${k}{opacity:${o};color:${pal.annot}}`
        );
      })
      .join("\n") +
    `\n${s} [class*="al-"] .mord{font-family:${hand.family}!important;font-weight:${hand.weight};font-style:${hand.style}}` +
    `\n${s} .dv,${s} .dv *{color:${pal.accent}}` +
    Object.keys(intervals)
      .map((k) => (markerState(intervals[k], t).alpha > 0.5 ? `\n${s} .k-${k},${s} .k-${k} *{color:${pal.markerInk}}` : ""))
      .join("");

  const lastTexIn = (i: number) => scene.lines.some((l, j) => j > i && l.kind === "tex" && t >= scene.lineAt[j]);
  const left = (i: number) => (layout ? layout.blockLeft + layout.shift[i] : 0);

  return (
    <div
      id={`sc-${scene.id}`}
      style={{
        position: "absolute",
        left: STAGE.x,
        top: STAGE.y,
        width: STAGE.w,
        height: STAGE.h,
        display: "flex",
        flexDirection: "column",
        justifyContent: scene.align === "top" ? "flex-start" : "center",
        alignItems: "center",
        color: pal.ink,
      }}
    >
      <style>{css}</style>
      {scene.lines.map((l, i) => {
        const a = scene.lineAt[i] === 0 ? 1 : ease((t - scene.lineAt[i]) / FADE);
        const k = scale ? scale[i] : 1;
        // A dimmed line comes back to full strength while it holds a live marker.
        const live = rects ? Object.entries(rects).some(([key, rs]) => rs.some((r) => r.line === i) && markerState(intervals[key], t).alpha > 0) : false;
        const dim = scene.focus && l.kind === "tex" && lastTexIn(i) && !live ? 0.32 : 1;
        if (l.kind === "spacer") return <div key={i} style={{ height: l.px, flexShrink: 0 }} />;
        const flush = !scene.centered && (l.kind === "tex" || (l.kind === "cap" && !l.hero));
        const wrap: React.CSSProperties = {
          opacity: a * dim,
          marginTop: i === 0 ? 0 : GAP,
          flexShrink: 0,
          maxWidth: STAGE.w,
          display: "flex",
          justifyContent: flush ? "flex-start" : "center",
          ...(flush ? { alignSelf: "flex-start", marginLeft: left(i) } : {}),
        };
        if (l.kind === "cap") {
          const size = baseSize(l) * k;
          if (l.until) wrap.opacity = (wrap.opacity as number) * (1 - ease((t - at(l.until)) / FADE));
          const isHand = !l.hero && (l.color === "annot" || l.color === "accent");
          const style: React.CSSProperties = l.hero
            ? { fontFamily: SERIF, fontWeight: 600, fontSize: size, lineHeight: 1.05, color: pal.ink, textAlign: "center", letterSpacing: "-0.01em" }
            : isHand
              ? { ...handStyle(hand), fontSize: size * hand.scale, lineHeight: 1.15, color: pal.annot }
              : { fontFamily: NOTE, fontStyle: l.color === "muted" ? "italic" : "normal", fontSize: Math.max(36, size * 1.05), lineHeight: 1.2, color: l.color === "muted" ? pal.muted : pal.ink };
          return (
            <div key={i} style={wrap}>
              <div ref={(el) => (contentRefs.current[i] = el)} style={{ ...style, textAlign: flush ? "left" : "center" }}>
                {l.text.split("*").map((part, j) => (j % 2 ? <span key={j} style={{ color: pal.accent }}>{part}</span> : part))}
              </div>
            </div>
          );
        }
        if (l.kind === "grwm") {
          return (
            <div key={i} style={wrap}>
              <div ref={(el) => (contentRefs.current[i] = el)}>
                <GrwmLogo t={t - scene.lineAt[i]} />
              </div>
            </div>
          );
        }
        if (l.kind === "photos") {
          const h = l.height * k;
          const w = STAGE.w - 40;
          const shotAt = l.shots.map((sh) => at(sh.at));
          // Index of the shot on screen: the latest whose phrase has passed.
          const cur = Math.max(0, shotAt.filter((x) => t >= x).length - 1);
          const stampT = l.stamp ? at(l.stamp.at) : Infinity;
          const sp = clamp01((t - stampT) / 0.18);
          const TILT = [-1.6, 1.4, -0.8];
          return (
            <div key={i} style={wrap}>
              <div ref={(el) => (contentRefs.current[i] = el)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
                <div style={{ position: "relative", width: w, height: h }}>
                  {l.shots.map((sh, j) => {
                    const o = j === 0 ? 1 : ease((t - shotAt[j]) / 0.3);
                    // A print: white border, hairline edge, slight tilt. No shadow, no rounding.
                    return (
                      <Img
                        key={j}
                        src={staticFile(sh.src)}
                        style={{
                          position: "absolute",
                          left: "50%",
                          top: 0,
                          height: h,
                          maxWidth: w,
                          transform: `translateX(-50%) rotate(${TILT[j % TILT.length]}deg)`,
                          objectFit: "contain",
                          border: `14px solid ${pal.card}`,
                          outline: `2px solid ${pal.rule}`,
                          boxSizing: "border-box",
                          opacity: j < cur ? 1 - ease((t - shotAt[j + 1]) / 0.3) : o,
                        }}
                      />
                    );
                  })}
                  {l.stamp && t >= stampT && (
                    <div
                      style={{
                        position: "absolute",
                        right: 70,
                        bottom: 40,
                        transform: `rotate(-9deg) scale(${1.6 - 0.6 * sp})`,
                        opacity: sp * 0.92,
                        border: `7px solid ${pal.accent}`,
                        borderRadius: 4,
                        padding: "6px 22px",
                        color: pal.accent,
                        background: "rgba(255,253,248,0.75)",
                        fontFamily: "Archivo, sans-serif",
                        fontWeight: 800,
                        fontSize: 64,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                      }}
                    >
                      {l.stamp.text}
                    </div>
                  )}
                </div>
                <div style={{ position: "relative", height: 44, width: w }}>
                  {l.shots.map((sh, j) => (
                    <div
                      key={j}
                      style={{
                        position: "absolute",
                        inset: 0,
                        opacity: j === cur ? (j === 0 ? 1 : ease((t - shotAt[j]) / 0.3)) : 0,
                        fontFamily: NOTE,
                        fontStyle: "italic",
                        fontSize: 36,
                        color: pal.muted,
                        textAlign: "center",
                      }}
                    >
                      {sh.label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        }
        if (l.kind === "firms") {
          const flip = ease((t - at(l.resetAt)) / 0.3);
          return (
            <div key={i} style={wrap}>
              <div ref={(el) => (contentRefs.current[i] = el)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
                <div style={{ display: "flex", gap: 14 }}>
                  {Array.from({ length: l.n }, (_, j) => {
                    const isReset = l.reset.includes(j);
                    return (
                      <div
                        key={j}
                        style={{
                          width: 58,
                          height: 74,
                          borderRadius: 3,
                          border: `4px solid ${isReset && flip > 0.5 ? pal.accent : pal.muted}`,
                          background: isReset && flip > 0.5 ? pal.accent : "transparent",
                          transform: isReset ? `scaleX(${Math.abs(Math.cos(flip * Math.PI))})` : undefined,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontFamily: NOTE,
                          fontSize: 34,
                          color: isReset && flip > 0.5 ? pal.card : pal.muted,
                        }}
                      >
                        $
                      </div>
                    );
                  })}
                </div>
                <div style={{ fontFamily: NOTE, fontStyle: "italic", fontSize: 36, color: pal.muted, opacity: flip }}>
                  each period a random <span style={{ color: pal.accent, fontStyle: "normal" }}>1 − θ</span> of firms reset; the rest are stuck
                </div>
              </div>
            </div>
          );
        }
        if (l.kind === "splits") {
          return (
            <div key={i} style={wrap}>
              <div ref={(el) => (contentRefs.current[i] = el)}>
                <SplitsTable t={t - scene.lineAt[i]} pal={pal} />
              </div>
            </div>
          );
        }
        // tex: writes on left to right, then (for a result) gets underlined.
        const size = baseSize(l) * k;
        const w0 = startAt[i];
        const wp = clamp01((t - w0) / WIPE);
        const ul = l.boxed ? easeOutQuad((t - w0 - WIPE) / UNDERLINE) : 0;
        const mask = wp < 1 ? `linear-gradient(90deg, #000 ${wp * 106 - 6}%, transparent ${wp * 106}%)` : undefined;
        return (
          <div key={i} style={{ ...wrap, opacity: dim * (t >= w0 ? 1 : 0), WebkitMaskImage: mask, maskImage: mask }}>
            <div
              ref={(el) => (contentRefs.current[i] = el)}
              style={{ fontSize: size, position: "relative", display: "inline-flex", flexDirection: "column", alignItems: "flex-start", isolation: "isolate", padding: "0.08em 0" }}
            >
              {rects &&
                Object.entries(rects).flatMap(([key, rs]) =>
                  rs
                    .filter((r) => r.line === i)
                    .map((r, j) => {
                      const m = markerState(intervals[key], t);
                      if (m.alpha <= 0) return null;
                      const padX = size * 0.1;
                      const padY = size * 0.04;
                      return (
                        <div
                          key={`${key}-${j}`}
                          style={{
                            position: "absolute",
                            left: r.x - padX,
                            top: r.y - padY,
                            width: (r.w + 2 * padX) * m.sweep,
                            height: r.h + 2 * padY,
                            background: pal.marker,
                            opacity: m.alpha * 0.92,
                            borderRadius: size * 0.05,
                            zIndex: -1,
                          }}
                        />
                      );
                    })
                )}
              <div data-row style={{ display: "flex", alignItems: "center", position: "relative" }}>
                <div style={{ whiteSpace: "nowrap" }} dangerouslySetInnerHTML={{ __html: html[i] }} />
                {l.tag && <div style={{ fontFamily: NOTE, fontSize: "0.62em", color: pal.muted, marginLeft: "1.1em" }}>({l.tag})</div>}
                {l.boxed && ul > 0 && layout && <Underline w={layout.rowW[i]} h={layout.rowH[i]} size={size} p={ul} color={pal.accent} />}
              </div>
              {l.note && (
                <div style={{ alignSelf: "flex-end", fontFamily: NOTE, fontStyle: "italic", fontSize: Math.max(32, size * 0.55), color: pal.muted, marginTop: l.boxed ? "0.45em" : "0.1em" }}>
                  {l.note}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
const GAP = 18;

// A loose, hand-drawn underline under a result, drawn on left to right.
// Drawn in real pixels (the row's measured size) so the stroke is even.
const Underline: React.FC<{ w: number; h: number; size: number; p: number; color: string }> = ({ w, h, size, p, color }) => {
  const x0 = -0.03 * w;
  const x1 = 1.03 * w;
  const y = h + size * 0.12;
  const d = `M${x0},${y + size * 0.02} C${x0 + 0.25 * w},${y + size * 0.09} ${x0 + 0.55 * w},${y - size * 0.05} ${x0 + 0.78 * w},${y} S${x1 - 0.02 * w},${y + size * 0.03} ${x1},${y - size * 0.06}`;
  return (
    <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }}>
      <path d={d} fill="none" stroke={color} strokeWidth={size * 0.075} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} />
    </svg>
  );
};
const easeOutQuad = (x: number) => 1 - Math.pow(1 - clamp01(x), 2);

// ── GRWM title ──────────────────────────────────────────────────────────────
// The voiceover opening's title card, in one of several styles (`grwmStyle`)
// while we pick one. Every style reveals its lines on the same spoken words.
export const GRWM_STYLES = ["tiktok", "marker", "latex", "editorial", "espresso", "note"] as const;
export type GrwmStyle = (typeof GRWM_STYLES)[number];
const GrwmCtx = React.createContext<GrwmStyle>("marker");

// [text, phrase it appears on]
const GRWM_TEXT: [string, string][] = [
  ["grwm", "0"],
  ["to speedrun the", "speedrun"],
  ["three-equation", "three-equation"],
  ["new keynesian model", "new keynesian"],
  ["nobel prize week edition", "nobel"],
];
const popIn = (t: number, a: string) => {
  const p = clamp01((t - at(a)) / 0.28);
  return { opacity: p > 0 ? 1 : 0, transform: `scale(${0.6 + 0.4 * easeOutBack(p)})` };
};
const fadeIn = (t: number, a: string) => ({ opacity: ease((t - at(a)) / 0.25) });

const GrwmLogo: React.FC<{ t: number }> = ({ t }) => {
  const style = React.useContext(GrwmCtx);
  const col = (children: React.ReactNode, gap = 10) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap }}>{children}</div>
  );
  const SANS = "Archivo, sans-serif";

  if (style === "tiktok" || style === "espresso") {
    // TikTok's native "text with background": one rounded box per line.
    const bg = style === "tiktok" ? "#111111" : "#191510";
    const ink = style === "tiktok" ? "#FFFFFF" : "#F7F3EA";
    const hi = style === "tiktok" ? "#FFFFFF" : "#F5D472";
    return col(
      GRWM_TEXT.map(([txt, a], i) => (
        <div
          key={i}
          style={{
            ...popIn(t, a),
            background: bg,
            color: i === 0 ? hi : ink,
            fontFamily: SANS,
            fontWeight: 800,
            fontSize: [190, 62, 70, 64, 44][i],
            lineHeight: 1.08,
            padding: i === 0 ? "0.02em 0.28em 0.08em" : "0.1em 0.42em 0.14em",
            borderRadius: i === 0 ? 30 : 16,
            marginTop: i === 1 ? 22 : 0,
            whiteSpace: "nowrap",
          }}
        >
          {txt}
        </div>
      ))
    );
  }

  if (style === "marker") {
    // The video's own highlighter: a yellow swipe behind each line as it's said.
    return col(
      GRWM_TEXT.map(([txt, a], i) => {
        const sweep = a === "0" ? 1 : ease((t - at(a)) / 0.18);
        return (
          <div key={i} style={{ position: "relative", opacity: t >= at(a) ? 1 : 0, marginTop: i === 1 ? 26 : 0 }}>
            <div style={{ position: "absolute", left: "-0.12em", top: "0.12em", bottom: "0.04em", width: `calc(${sweep * 100}% + 0.24em)`, background: "#FFD84D", borderRadius: 6, zIndex: 0, opacity: i === 4 ? 0 : 1 }} />
            <div
              style={{
                position: "relative",
                fontFamily: i === 4 ? NOTE : SANS,
                fontStyle: i === 4 ? "italic" : "normal",
                fontWeight: i === 4 ? 400 : 800,
                fontSize: [210, 62, 72, 66, 44][i],
                lineHeight: 1.05,
                color: i === 4 ? "#8A8377" : "#1D1B17",
                letterSpacing: i === 0 ? "-0.03em" : "-0.01em",
                whiteSpace: "nowrap",
              }}
            >
              {txt}
            </div>
          </div>
        );
      }),
      4
    );
  }

  if (style === "latex") {
    // A paper's title page, typeset in Computer Modern.
    const cm = "KaTeX_Main, serif";
    return (
      <div style={{ width: 880, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", color: "#1D1B17", fontFamily: cm }}>
        <div style={{ ...fadeIn(t, "0"), fontWeight: 700, fontSize: 92, lineHeight: 1.1, fontVariant: "small-caps", letterSpacing: "0.04em" }}>grwm:</div>
        <div style={{ ...fadeIn(t, "speedrun"), fontWeight: 700, fontSize: 58, lineHeight: 1.15, marginTop: 10 }}>Speedrunning the Derivation of the</div>
        <div style={{ ...fadeIn(t, "three-equation"), fontWeight: 700, fontSize: 58, lineHeight: 1.15 }}>Three-Equation New Keynesian Model</div>
        <div style={{ ...fadeIn(t, "new keynesian"), fontSize: 44, marginTop: 44 }}>Mike Konczal</div>
        <div style={{ ...fadeIn(t, "new keynesian"), fontSize: 36, fontStyle: "italic", color: "#5f594f", marginTop: 6 }}>Economic Security Project</div>
        <div style={{ ...fadeIn(t, "nobel"), fontSize: 38, marginTop: 30 }}>Nobel Prize Week, October 2026</div>
        <div style={{ ...fadeIn(t, "nobel"), width: 760, marginTop: 40, fontSize: 30, lineHeight: 1.35, textAlign: "justify" }}>
          <span style={{ fontWeight: 700 }}>Abstract. </span>We derive the IS curve, the Phillips curve and the Taylor rule from first principles, against the clock.
        </div>
      </div>
    );
  }

  if (style === "editorial") {
    return col(
      <>
        <div style={{ ...fadeIn(t, "0"), fontFamily: SERIF, fontWeight: 600, fontSize: 250, lineHeight: 0.9, color: "#1D1B17", letterSpacing: "-0.03em" }}>grwm</div>
        <div style={{ ...fadeIn(t, "speedrun"), width: 520, height: 4, background: "#1D1B17", margin: "26px 0 18px" }} />
        <div style={{ ...fadeIn(t, "speedrun"), fontFamily: NOTE, fontStyle: "italic", fontSize: 50, color: "#1D1B17" }}>to speedrun the</div>
        <div style={{ ...fadeIn(t, "three-equation"), fontFamily: SERIF, fontWeight: 600, fontSize: 66, color: "#1D1B17", lineHeight: 1.1 }}>three-equation</div>
        <div style={{ ...fadeIn(t, "new keynesian"), fontFamily: SERIF, fontWeight: 600, fontSize: 66, color: "#1D1B17", lineHeight: 1.1 }}>New Keynesian model</div>
        <div style={{ ...fadeIn(t, "nobel"), fontFamily: NOTE, fontStyle: "italic", fontSize: 40, color: "#C2410C", marginTop: 22 }}>Nobel Prize week edition</div>
      </>,
      0
    );
  }

  // "note": handwritten in the margin of the notes.
  const HANDF = "'Bradley Hand', cursive";
  return (
    <div style={{ transform: "rotate(-3deg)", display: "flex", flexDirection: "column", alignItems: "flex-start", color: "#25588F", fontFamily: HANDF, fontWeight: 700 }}>
      <div style={{ ...fadeIn(t, "0"), fontSize: 230, lineHeight: 0.95 }}>grwm</div>
      <svg width={560} height={30} style={{ ...fadeIn(t, "0"), marginTop: -6 }}>
        <path d="M6,18 C120,26 260,6 420,14 S540,20 554,8" fill="none" stroke="#C2410C" strokeWidth={7} strokeLinecap="round" />
      </svg>
      <div style={{ ...fadeIn(t, "speedrun"), fontSize: 64, marginTop: 20 }}>to speedrun the</div>
      <div style={{ ...fadeIn(t, "three-equation"), fontSize: 64 }}>three-equation</div>
      <div style={{ ...fadeIn(t, "new keynesian"), fontSize: 64 }}>New Keynesian model</div>
      <div style={{ ...fadeIn(t, "nobel"), fontSize: 46, color: "#C2410C", marginTop: 14 }}>(Nobel Prize week edition!)</div>
    </div>
  );
};
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

// ── Clock ───────────────────────────────────────────────────────────────────
const fmtClock = (s: number) => {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, "0")}`;
};
const clockAt = (t: number) => Math.max(0, Math.min(t, CLOCK.stop) - CLOCK.start);

const SplitsTable: React.FC<{ t: number; pal: NKPalette }> = ({ t, pal }) => {
  const hand = React.useContext(AnnotCtx);
  const rows = [
    ...SPLITS.map((s) => ({ label: s.label, v: fmtClock(s.t - CLOCK.start), strong: false })),
    { label: "Final", v: fmtClock(CLOCK.stop - CLOCK.start), strong: true },
  ];
  const under = CLOCK.stop - CLOCK.start < TARGET_SECONDS;
  return (
    <div style={{ width: 680 }}>
      {rows.map((r, j) => {
        const a = ease((t - j * 0.18) / 0.2);
        return (
          <div
            key={j}
            style={{
              opacity: a,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              padding: "10px 4px",
              borderTop: `${r.strong ? 4 : 2}px solid ${r.strong ? pal.ink : pal.rule}`,
              color: r.strong ? pal.accent : pal.ink,
            }}
          >
            <span style={{ fontFamily: SERIF, fontWeight: 600, fontSize: r.strong ? 64 : 46 }}>{r.label}</span>
            <span style={{ fontFamily: "Archivo, sans-serif", fontWeight: 800, fontSize: r.strong ? 72 : 46, fontVariantNumeric: "tabular-nums" }}>{r.v}</span>
          </div>
        );
      })}
      <div style={{ opacity: ease((t - rows.length * 0.18) / 0.2), marginTop: 6, textAlign: "right", ...handStyle(hand), fontSize: 44, color: pal.annot }}>
        {under ? "under 4:00!" : "over 4:00"}
      </div>
    </div>
  );
};

const TopBar: React.FC<{ t: number; section: number; sceneId: string; pal: NKPalette }> = ({ t, section, sceneId, pal }) => {
  const hand = React.useContext(AnnotCtx);
  const clockVisible = ease((t - SCENES.find((s) => s.id === "speedrun")!.t0) / 0.3);
  const split = SPLITS.find((s) => t >= s.t && t < s.t + 3.5);
  const running = t >= CLOCK.start && t < CLOCK.stop;
  return (
    <div style={{ position: "absolute", left: STAGE.x + 16, right: 1080 - (STAGE.x + STAGE.w) + 16, top: TOPBAR.y, height: TOPBAR.h, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
      <div style={{ opacity: section ? 1 : 0, display: "flex", alignItems: "baseline", gap: 14, fontFamily: SERIF, fontWeight: 600, fontSize: 40, color: pal.ink }}>
        <span style={{ color: pal.muted }}>{section}.</span>
        <span>{SECTIONS[section]}</span>
      </div>
      <div style={{ opacity: clockVisible, textAlign: "right" }}>
        <div style={{ fontFamily: NOTE, fontStyle: "italic", fontSize: 28, color: pal.muted }}>{t >= CLOCK.stop ? "final time" : "speedrun"}</div>
        <div style={{ fontFamily: "Archivo, sans-serif", fontWeight: 800, fontSize: 56, lineHeight: 1, color: running || t >= CLOCK.stop ? pal.accent : pal.muted, fontVariantNumeric: "tabular-nums" }}>{fmtClock(clockAt(t))}</div>
        {split && (
          <div style={{ marginTop: 6, ...handStyle(hand), fontSize: 32, color: pal.annot, opacity: ease((t - split.t) / 0.2) * (1 - clamp01((t - split.t - 3.1) / 0.4)) }}>
            {split.label} {fmtClock(split.t - CLOCK.start)}
          </div>
        )}
        {(sceneId === "stiglitz" || sceneId === "keynes-room") && !split && <div style={{ marginTop: 6, ...handStyle(hand), fontSize: 30, color: pal.muted }}>(clock still running)</div>}
      </div>
    </div>
  );
};

// ── Captions ────────────────────────────────────────────────────────────────
type Page = { words: typeof WORDS; t0: number; t1: number };
const PAGES: Page[] = (() => {
  const MAX_CHARS = 38;
  const pages: Page[] = [];
  let cur: typeof WORDS = [];
  const flush = () => {
    if (cur.length) pages.push({ words: cur, t0: cur[0].start, t1: cur[cur.length - 1].end });
    cur = [];
  };
  WORDS.forEach((w, i) => {
    const chars = cur.reduce((n, x) => n + x.text.length + 1, 0);
    const prev = WORDS[i - 1];
    const gap = prev ? w.start - prev.end : 0;
    const sentenceEnd = prev && /[.?!]$/.test(prev.text) && chars > 12;
    if (cur.length && (chars + w.text.length > MAX_CHARS || gap > 0.7 || sentenceEnd)) flush();
    cur.push(w);
  });
  flush();
  return pages;
})();

const Captions: React.FC<{ t: number; pal: NKPalette }> = ({ t, pal }) => {
  const pi = PAGES.findIndex((p, i) => t >= p.t0 - 0.05 && t < Math.min(p.t1 + 0.5, PAGES[i + 1]?.t0 ?? Infinity));
  if (pi < 0) return null;
  const p = PAGES[pi];
  // During the full-screen tattoo shot the captions move up onto the
  // bookshelves, on a card, so they never sit on the tattoo itself.
  const up = revealAmount(t) >= 0.5;
  // During the voiceover opening there's no presenter circle: center them.
  const vo = t < VO_SECONDS;
  const pos = up
    ? { left: 90, top: 250, width: 900, height: 270, justifyContent: "center" }
    : vo
      ? { left: 90, top: CAPBOX.y, width: 900, height: CAPBOX.h, justifyContent: "center", textAlign: "center" as const }
      : { left: CAPBOX.x, top: CAPBOX.y, width: CAPBOX.w, height: CAPBOX.h };
  return (
    <div style={{ position: "absolute", ...pos, display: "flex", alignItems: "center" }}>
      <div
        style={{
          fontFamily: "Archivo, sans-serif",
          fontWeight: 800,
          fontSize: 46,
          lineHeight: 1.22,
          color: pal.capInk,
          ...(up ? { background: pal.card, borderRadius: 6, padding: "20px 30px", textAlign: "center" as const } : {}),
        }}
      >
        {p.words.map((w, j) => {
          const next = p.words[j + 1];
          const active = t >= w.start && t < (next ? next.start : w.end + 0.3);
          const spoken = t >= w.start;
          return (
            <React.Fragment key={j}>
              <span
                style={{
                  color: active ? pal.markerInk : spoken ? pal.capInk : pal.capFuture,
                  background: active ? pal.marker : "transparent",
                  borderRadius: 8,
                  padding: "0 4px",
                  margin: "0 -4px",
                }}
              >
                {w.text}
              </span>{" "}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

// ── Presenter ───────────────────────────────────────────────────────────────
// Tattoo reveal: the bubble blows up to full frame while Mike swings the
// camera onto his arm, and shrinks back as it swings back to his face. These
// four times are read off the footage frames (it's one continuous camera
// move, no cut), not off the transcript: the pan starts ~245.8s, the arm is
// settled by 247.2s, holds until ~264.4s, and his face is back by 265.2s.
export const REVEAL = { in0: srcToComp(245.7), in1: srcToComp(246.1), out0: srcToComp(264.9), out1: srcToComp(265.3) };
// public/nk/reveal.mp4 is a full-resolution excerpt of the footage starting
// at exactly this source time (frame-checked against the original).
const REVEAL_SRC_START = 245;
const REVEAL_SRC_SECONDS = 21;
const easeInOut = (x: number) => {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
export const revealAmount = (t: number) =>
  t < REVEAL.in0 || t >= REVEAL.out1 ? 0 : t < REVEAL.in1 ? easeInOut((t - REVEAL.in0) / (REVEAL.in1 - REVEAL.in0)) : t < REVEAL.out0 ? 1 : 1 - easeInOut((t - REVEAL.out0) / (REVEAL.out1 - REVEAL.out0));
const lerp = (a: number, b: number, e: number) => a + (b - a) * e;

const VO_FRAMES = Math.round(VO_SECONDS * FPS);
const CUT_FRAME = Math.round(SRC_CUT * FPS);
const Presenter: React.FC<{ mode: NonNullable<NKSpeedrunProps["presenter"]>; pal: NKPalette; t: number }> = ({ mode, pal, t }) => {
  const e = revealAmount(t);
  if (mode === "none" && e === 0) return null;
  // No face during the voiceover opening; the circle pops in when the footage starts.
  if (t < VO_SECONDS) return null;
  const pop = easeOutBack(clamp01((t - VO_SECONDS) / 0.3));
  const d = BUBBLE.r * 2 * (e > 0 ? 1 : pop);
  const x0 = BUBBLE.cx - d / 2;
  const y0 = BUBBLE.cy - d / 2;
  const box: React.CSSProperties = {
    position: "absolute",
    left: lerp(x0, 0, e),
    top: lerp(y0, 0, e),
    width: lerp(d, 1080, e),
    height: lerp(d, 1920, e),
    borderRadius: lerp(d / 2, 0, e),
    overflow: "hidden",
  };
  // Footage placement on the canvas: in the bubble, the source region
  // x 190-890, y 330-1030 (his face) fills the circle; at full reveal, 1:1.
  const s0 = d / 700;
  const sc = lerp(s0, 1, e);
  const vx = lerp(x0 - 190 * s0, 0, e) - (box.left as number);
  const vy = lerp(y0 - 330 * s0, 0, e) - (box.top as number);
  const vstyle: React.CSSProperties = { position: "absolute", width: 1080 * sc, height: 1920 * sc, left: vx, top: vy, maxWidth: "none" };

  if (e > 0) {
    return (
      <div style={{ ...box, background: "#000" }}>
        <Sequence from={Math.round(srcToComp(REVEAL_SRC_START) * FPS)} durationInFrames={REVEAL_SRC_SECONDS * FPS} layout="none">
          <OffthreadVideo muted src={staticFile("nk/reveal.mp4")} style={vstyle} />
        </Sequence>
      </div>
    );
  }
  if (mode === "disc") {
    return <div style={{ ...box, background: pal.card, boxShadow: `0 0 0 3px ${pal.rule}` }} />;
  }
  if (mode === "placeholder") {
    return (
      <div style={{ ...box, border: `4px dashed ${pal.muted}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Archivo, sans-serif", fontWeight: 800, fontSize: 30, color: pal.muted, letterSpacing: "0.12em" }}>
        YOU
      </div>
    );
  }
  // The circle plays pre-cropped 640x640 clips of exactly the face region
  // (x 190-890, y 330-1030 of the footage; see nk_derived/README.md): decoding
  // the full 1080x1920 HEVC original every frame stalled renders on this Mac.
  const src = mode === "cutout" ? "nk/bubble_cutout.webm" : "nk/bubble_full.mp4";
  return (
    <div style={{ ...box, background: pal.card, boxShadow: `0 0 0 6px ${pal.card}, 0 0 0 9px ${pal.rule}` }}>
      {/* Footage starts after the voiceover, trimmed to the cut; stops before
          it runs out (the tail hold shows the bare disc). */}
      <Sequence from={VO_FRAMES} durationInFrames={FOOTAGE_FRAMES - CUT_FRAME - 1} layout="none">
        <OffthreadVideo muted trimBefore={CUT_FRAME} transparent={mode === "cutout"} src={staticFile(src)} style={{ position: "absolute", inset: 0, width: d, height: d }} />
      </Sequence>
    </div>
  );
};

// Over the full-screen arm shot: the "B, correct" beat that the (covered)
// tattoo scene would otherwise have shown.
const RevealChip: React.FC<{ t: number; pal: NKPalette }> = ({ t, pal }) => {
  const t0 = at("correct");
  const o = ease((t - t0) / 0.2) * (1 - clamp01((t - REVEAL.out0) / 0.2));
  if (o <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 560, display: "flex", justifyContent: "center", opacity: o }}>
      <div style={{ background: pal.marker, color: pal.markerInk, fontFamily: "Archivo, sans-serif", fontWeight: 800, fontSize: 40, padding: "10px 26px", borderRadius: 4 }}>
        B: the New Keynesian Phillips curve
      </div>
    </div>
  );
};

// Under the chip: the curve as derived vs. as tattooed, and the notation gap.
const TATTOO_ROWS = [
  { label: "derived", html: renderTex(String.raw`\pi_t = \beta\,\mathbb{E}_t\pi_{t+1} + \kappa\,\tilde y_t`) },
  { label: "my arm", html: renderTex(String.raw`\pi_t = \mathbb{E}\pi + \beta\,\tilde y_t + v_t`) },
];
const TattooCompare: React.FC<{ t: number; pal: NKPalette }> = ({ t, pal }) => {
  const t0 = at("correct") + 0.5;
  const o = ease((t - t0) / 0.3) * (1 - clamp01((t - REVEAL.out0) / 0.2));
  if (o <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 650, display: "flex", justifyContent: "center", opacity: o }}>
      <div style={{ background: pal.card, borderRadius: 6, padding: "14px 26px 16px", color: pal.ink }}>
        {TATTOO_ROWS.map((r) => (
          <div key={r.label} style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ width: 130, textAlign: "right", fontFamily: NOTE, fontStyle: "italic", fontSize: 30, color: pal.muted }}>{r.label}</div>
            <div style={{ fontSize: 44 }} dangerouslySetInnerHTML={{ __html: r.html }} />
          </div>
        ))}
        <div style={{ marginTop: 6, fontFamily: NOTE, fontStyle: "italic", fontSize: 30, color: pal.muted, textAlign: "center" }}>
          On the arm, β is the slope (κ above) and v is a cost-push shock.
        </div>
      </div>
    </div>
  );
};

// ── Composition ─────────────────────────────────────────────────────────────
export const NKSpeedrun: React.FC<NKSpeedrunProps> = ({ palette = "paper", presenter = "placeholder", captions = true, audio = true, annotFont = "cmitalic", grwmStyle = "marker" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const pal = NK_PALETTES[palette];
  const cur = SCENES.findIndex((s) => t >= s.t0 && t < s.t1);
  const scene = SCENES[Math.max(0, cur)];

  return (
    <AnnotCtx.Provider value={ANNOT_FONTS[annotFont]}>
    <GrwmCtx.Provider value={grwmStyle}>
    <AbsoluteFill
      style={{
        backgroundColor: pal.bg,
        backgroundImage: pal.dots ? `radial-gradient(${pal.dots} 2px, transparent 2.2px)` : undefined,
        backgroundSize: "40px 40px",
      }}
    >
      {/* Voiceover + footage, loudness-normalized to -14 LUFS (see nk_derived/README.md). */}
      {audio && <Audio src={staticFile("nk/audio_v2.m4a")} />}
      <TopBar t={t} section={scene.section} sceneId={scene.id} pal={pal} />
      {SCENES.map((s) => {
        if (t < s.t0 || t >= s.t1 + FADE) return null;
        const out = t >= s.t1 ? 1 - clamp01((t - s.t1) / FADE) : 1;
        // The opening card is fully on from frame 0 (first impression + thumbnail).
        const inn = s.t0 === 0 ? 1 : ease((t - s.t0) / FADE);
        return (
          <div key={s.id} style={{ position: "absolute", inset: 0, opacity: Math.min(out, inn), transform: `translateY(${(1 - out) * -24}px)` }}>
            <SceneView scene={s} t={t} pal={pal} />
          </div>
        );
      })}
      <Presenter mode={presenter} pal={pal} t={t} />
      {captions && <Captions t={t} pal={pal} />}
      <RevealChip t={t} pal={pal} />
      <TattooCompare t={t} pal={pal} />
    </AbsoluteFill>
    </GrwmCtx.Provider>
    </AnnotCtx.Provider>
  );
};
