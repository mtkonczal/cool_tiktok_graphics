#!/usr/bin/env node
// Validates a specs/*.json file against LineSpec's shape (src/compositions/
// LineVideo.tsx) before make.sh renders it -- catches a typo'd series ref
// or a malformed shot with a clear message instead of a cryptic crash 200
// frames into a render. Deliberately not a general JSON-Schema validator:
// this project has one spec shape, and hand-written checks give better
// error messages for it than a schema library would.
//
// Usage: node scripts/validate-spec.mjs <spec.json>
// Exits 0 and prints nothing on success; exits 1 and prints every problem
// found (not just the first) on failure.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const errors = [];
function fail(msg) {
  errors.push(msg);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RELATIVE_RE = /^[+-]\d+m$/;
const ANNOTATION_KINDS = ["hline", "vline", "band", "point", "free"];
const SHOT_KINDS = ["draw", "hold", "zoom", "pan", "fade"];
// Mirrors src/themes/index.ts's THEMES registry -- add a theme file there
// and a name here. Shared by both LineSpec and BarSpec validation.
const THEME_IDS = ["konczal_webpage", "butter_on_espresso"];

function isString(v) {
  return typeof v === "string";
}
function isNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}
function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// A window bound valid at the spec's top level (spec.window): a literal
// date or "latest" -- NOT "min"/"max" and not a relative "-Nm" token, both
// of which only resolve against a window that's already been established
// (see resolveIndex/resolveWindow). A shot's own `window` additionally
// allows relative tokens.
function isAbsoluteToken(v) {
  return v === "latest" || (isString(v) && DATE_RE.test(v));
}
function isShotToken(v) {
  return isAbsoluteToken(v) || (isString(v) && RELATIVE_RE.test(v));
}
function isWaypointToken(v) {
  return v === "min" || v === "max" || isShotToken(v) || (isString(v) && /^lastAbove:\d{4}-\d{2}-\d{2}$/.test(v));
}

function checkWindow(win, where, { allowRelative } = {}) {
  if (!Array.isArray(win) || win.length !== 2) {
    fail(`${where}: must be a 2-element array [start, end], got ${JSON.stringify(win)}`);
    return;
  }
  const ok = allowRelative ? isShotToken : isAbsoluteToken;
  win.forEach((tok, i) => {
    if (!ok(tok)) {
      fail(
        `${where}[${i}]: "${tok}" is not a valid ${allowRelative ? "shot" : "spec"} window bound ` +
          `(expected "YYYY-MM-DD", "latest"${allowRelative ? ', or "-Nm"/"+Nm"' : ""})`
      );
    }
  });
  if (allowRelative && win.every((t) => isString(t) && RELATIVE_RE.test(t))) {
    fail(`${where}: both bounds are relative in ${JSON.stringify(win)} -- at least one must be absolute`);
  }
}

// Mirrors engine/shots.ts's nameShots: default name is the shot's kind,
// auto-suffixed only when a kind repeats. Needed here so from/until/
// duringShot references can be checked against the actual set of names a
// real render would produce.
function shotNames(shots) {
  const seen = {};
  return shots.map((s) => {
    if (isString(s?.name)) return s.name;
    const kind = s?.kind;
    seen[kind] = (seen[kind] ?? 0) + 1;
    return seen[kind] === 1 ? kind : `${kind}-${seen[kind]}`;
  });
}

function checkShotRef(value, field, validNames) {
  if (value === undefined) return;
  if (!isString(value)) {
    fail(`${field}: must be a string shot name, got ${JSON.stringify(value)}`);
    return;
  }
  if (!validNames.includes(value)) {
    fail(`${field}: "${value}" is not a shot name in this spec's shots array (have: ${validNames.join(", ")})`);
  }
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node scripts/validate-spec.mjs <spec.json>");
    process.exit(2);
  }

  let spec;
  try {
    spec = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    console.error(`${file}: ${e.message}`);
    process.exit(1);
  }

  if (spec.type === "sequence") {
    validateSequence(spec, file);
  } else if (spec.type === "bar") {
    validateBarSpec(spec, file);
  } else if (spec.type === "category-bar") {
    validateCategoryBarSpec(spec, file);
  } else if (spec.type === "yield-curve") {
    validateYieldCurveSpec(spec, file);
  } else if (spec.type === "year-compare") {
    validateYearCompareSpec(spec, file);
  } else if (spec.type === "gdp-bars") {
    validateGdpBarsSpec(spec);
  } else if (spec.type === "timed-line") {
    validateTimedLineSpec(spec);
  } else {
    validateLineSpec(spec, file);
  }

  if (errors.length) {
    console.error(`${file}: ${errors.length} problem(s) found:`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
}

// Mirrors src/compositions/GdpBarsVideo.tsx's GdpBarsSpec.
function validateGdpBarsSpec(spec) {
  if (!isString(spec.id)) fail("id: required string");
  if (!Array.isArray(spec.window) || spec.window.length !== 2 || !(spec.window[0] < spec.window[1])) fail("window: required [startSec, endSec] in cut seconds");
  if (!Number.isInteger(spec.quarters) || spec.quarters < 2 || spec.quarters > 8) fail("quarters: integer 2-8 (more bars collide with the label column)");
  const st = spec.stages;
  if (!isPlainObject(st)) return fail("stages: required object");
  for (const k of ["draw", "drawSeconds", "yoyAt", "yoyUntil", "consumption", "investment", "trade"]) {
    if (typeof st[k] !== "number") fail(`stages.${k}: required number (cut seconds)`);
  }
  if (!(st.consumption < st.investment && st.investment < st.trade)) fail("stages: consumption < investment < trade (each split builds on the last)");
}

// Mirrors src/compositions/TimedLineVideo.tsx's TimedLineSpec.
function validateTimedLineSpec(spec) {
  const registry = JSON.parse(readFileSync(path.join(REPO_ROOT, "data", "series.json"), "utf8"));
  if (!isString(spec.id)) fail("id: required string");
  if (!Array.isArray(spec.window) || spec.window.length !== 2 || !(spec.window[0] < spec.window[1])) fail("window: required [startSec, endSec] in cut seconds");
  if (!isPlainObject(spec.chrome) || !isString(spec.chrome.title)) fail("chrome.title: required string");
  if (spec.freq !== "monthly" && spec.freq !== "quarterly") fail('freq: "monthly" or "quarterly"');
  if (!Array.isArray(spec.range) || spec.range.length !== 2) fail("range: required [start, end] (YYYY-MM-DD or latest)");
  if (!isPlainObject(spec.y) || !Array.isArray(spec.y.domain) || !Array.isArray(spec.y.ticks)) fail("y: required { domain, ticks, decimals, unit }");
  if (!Array.isArray(spec.series) || spec.series.length < 1 || spec.series.length > 3) {
    fail("series: required array of 1-3 { ref, label, color, draw }");
  } else {
    spec.series.forEach((s, i) => {
      if (!isPlainObject(s) || !isString(s.ref) || !isString(s.label)) fail(`series[${i}]: must have string ref and label`);
      else if (!(s.ref in registry)) fail(`series[${i}].ref: "${s.ref}" is not in data/series.json`);
      if (!Array.isArray(s.draw) || s.draw.length !== 2) fail(`series[${i}].draw: required [startSec, endSec]`);
    });
  }
  for (const [i, n] of (spec.notes ?? []).entries()) {
    if (n.ref !== undefined && !(n.ref in registry)) fail(`notes[${i}].ref: "${n.ref}" is not in data/series.json`);
  }
}

// Mirrors src/compositions/YearCompareVideo.tsx's YearCompareSpec.
function validateYearCompareSpec(spec, file) {
  const registry = JSON.parse(readFileSync(path.join(REPO_ROOT, "data/series.json"), "utf8"));
  if (!isString(spec.id)) fail("id: required string");
  if (!Array.isArray(spec.series) || spec.series.length !== 1) {
    fail('series: required array of exactly one { "ref": string }');
  } else if (!isPlainObject(spec.series[0]) || !isString(spec.series[0].ref)) {
    fail('series[0]: must be an object { "ref": string }');
  } else if (!(spec.series[0].ref in registry)) {
    fail(`series[0].ref: "${spec.series[0].ref}" is not in data/series.json`);
  }
  if (!Array.isArray(spec.years) || spec.years.length < 2 || spec.years.length > 3) {
    fail("years: required array of 2-3 calendar years");
  } else {
    spec.years.forEach((y, i) => {
      if (!Number.isInteger(y) || y < 1900 || y > 2100) fail(`years[${i}]: must be a 4-digit year, got ${JSON.stringify(y)}`);
    });
    if (new Set(spec.years).size !== spec.years.length) fail("years: must not repeat a year");
  }
  if (spec.chrome !== undefined) {
    if (!isPlainObject(spec.chrome)) fail("chrome: must be an object");
    else {
      if (spec.chrome.title !== undefined && !isString(spec.chrome.title)) fail("chrome.title: must be a string");
      if (spec.chrome.subtitle !== undefined && !isString(spec.chrome.subtitle)) fail("chrome.subtitle: must be a string");
    }
  }
  if (spec.palette !== undefined && spec.palette !== "petrol" && spec.palette !== "paper") {
    fail(`palette: must be "petrol" or "paper", got ${JSON.stringify(spec.palette)}`);
  }
  if (spec.theme !== undefined && !THEME_IDS.includes(spec.theme)) {
    fail(`theme: "${spec.theme}" is not a known theme (have: ${THEME_IDS.join(", ")})`);
  }
  if (spec.displayDecimals !== undefined && !isNumber(spec.displayDecimals)) fail("displayDecimals: must be a number");
  for (const f of ["drawSeconds", "holdSeconds"]) {
    if (!isNumber(spec[f]) || spec[f] <= 0) fail(`${f}: required positive number`);
  }
  if (!isNumber(spec.gapSeconds) || spec.gapSeconds < 0) fail("gapSeconds: required non-negative number");
}

function validateSequence(spec, file) {
  if (!isString(spec.id)) fail("id: required string");
  if (!Array.isArray(spec.steps) || spec.steps.length === 0) {
    fail("steps: required non-empty array");
    return;
  }
  const COMPOSITIONS = ["LineVideo", "BarVideo", "RipCardReveal", "ListReveal"];
  const SPEC_FILE_COMPOSITIONS = ["LineVideo", "BarVideo"];
  spec.steps.forEach((step, i) => {
    if (!isString(step.composition) || !COMPOSITIONS.includes(step.composition)) {
      fail(`steps[${i}].composition: required, must be one of ${COMPOSITIONS.join("/")}`);
    }
    if (step.spec !== undefined && step.props !== undefined) {
      fail(`steps[${i}]: has both "spec" and "props" -- use exactly one`);
    }
    if (step.spec === undefined && step.props === undefined) {
      fail(`steps[${i}]: needs either "spec" (a spec file path) or "props" (inline props)`);
    }
    if (step.spec !== undefined && !SPEC_FILE_COMPOSITIONS.includes(step.composition)) {
      fail(`steps[${i}]: "spec" is only for ${SPEC_FILE_COMPOSITIONS.join("/")} -- ${step.composition} takes inline "props"`);
    }
    if (step.spec !== undefined) {
      if (!isString(step.spec)) {
        fail(`steps[${i}].spec: must be a string path`);
      } else {
        const stepPath = path.resolve(path.dirname(path.resolve(file)), step.spec);
        let stepSpec;
        try {
          stepSpec = JSON.parse(readFileSync(stepPath, "utf8"));
        } catch (e) {
          fail(`steps[${i}].spec: cannot read/parse "${step.spec}" (${e.message})`);
          return;
        }
        if (step.composition === "BarVideo") validateBarSpec(stepSpec, step.spec);
        else validateLineSpec(stepSpec, step.spec);
      }
    }
  });
}

function validateBarSpec(spec, file) {
  const registry = JSON.parse(readFileSync(path.join(REPO_ROOT, "data", "series.json"), "utf8"));

  if (!isString(spec.id)) fail("id: required string");

  if (!Array.isArray(spec.series) || spec.series.length < 1 || spec.series.length > 3) {
    fail("series: required array of 1-3 { ref, label }");
  } else {
    spec.series.forEach((s, i) => {
      if (!isPlainObject(s) || !isString(s.ref) || !isString(s.label)) {
        fail(`series[${i}]: must be an object { "ref": string, "label": string }`);
      } else if (!(s.ref in registry)) {
        fail(`series[${i}].ref: "${s.ref}" is not in data/series.json`);
      }
    });
  }

  if (spec.chrome !== undefined) {
    if (!isPlainObject(spec.chrome)) fail("chrome: must be an object");
    else {
      if (spec.chrome.title !== undefined && !isString(spec.chrome.title)) fail("chrome.title: must be a string");
      if (spec.chrome.subtitle !== undefined && !isString(spec.chrome.subtitle)) fail("chrome.subtitle: must be a string");
    }
  }

  if (spec.palette !== undefined && spec.palette !== "petrol" && spec.palette !== "paper") {
    fail(`palette: must be "petrol" or "paper", got ${JSON.stringify(spec.palette)}`);
  }

  if (spec.theme !== undefined && !THEME_IDS.includes(spec.theme)) {
    fail(`theme: "${spec.theme}" is not a known theme (have: ${THEME_IDS.join(", ")})`);
  }

  if (spec.window === undefined) {
    fail("window: required [start, end]");
  } else {
    checkWindow(spec.window, "window", { allowRelative: false });
  }

  if (!isNumber(spec.revealSeconds) || spec.revealSeconds <= 0) fail("revealSeconds: required positive number");
  if (!isNumber(spec.holdSeconds) || spec.holdSeconds <= 0) fail("holdSeconds: required positive number");

  const REGIME_COLORS = ["series", "accent", "seriesAlt"];
  if (spec.regimes !== undefined) {
    if (spec.series?.length !== 1) fail("regimes: only valid for a single-series bar spec");
    if (!Array.isArray(spec.regimes) || spec.regimes.length === 0) {
      fail("regimes: must be a non-empty array");
    } else {
      spec.regimes.forEach((r, i) => {
        if (!isPlainObject(r)) {
          fail(`regimes[${i}]: must be an object`);
          return;
        }
        checkWindow(r.window, `regimes[${i}].window`, { allowRelative: false });
        if (!REGIME_COLORS.includes(r.color)) {
          fail(`regimes[${i}].color: must be one of ${REGIME_COLORS.join("/")}`);
        }
        if (!isString(r.suffix)) fail(`regimes[${i}].suffix: required string`);
      });
    }
  }
  if (spec.muteDates !== undefined) {
    if (!Array.isArray(spec.muteDates) || !spec.muteDates.every(isString)) {
      fail("muteDates: must be an array of date strings");
    }
  }
}

function validateCategoryBarSpec(spec, file) {
  const registry = JSON.parse(readFileSync(path.join(REPO_ROOT, "data", "series.json"), "utf8"));

  if (!isString(spec.id)) fail("id: required string");

  if (!Array.isArray(spec.categories) || spec.categories.length < 2 || spec.categories.length > 6) {
    fail("categories: required array of 2-6 { ref, label }");
  } else {
    spec.categories.forEach((c, i) => {
      if (!isPlainObject(c) || !isString(c.ref) || !isString(c.label)) {
        fail(`categories[${i}]: must be an object { "ref": string, "label": string }`);
      } else if (!(c.ref in registry)) {
        fail(`categories[${i}].ref: "${c.ref}" is not in data/series.json`);
      }
      if (c.at !== undefined && !isShotToken(c.at)) {
        fail(`categories[${i}].at: "${c.at}" is not "latest" or a relative "-Nm"/"+Nm" token (no "min"/"max" -- there's no window to resolve those against)`);
      }
      if (c.revealAt !== undefined && (!isNumber(c.revealAt) || c.revealAt < 0)) {
        fail(`categories[${i}].revealAt: must be a non-negative number of seconds`);
      }
      if (c.color !== undefined && !["series", "accent", "seriesAlt"].includes(c.color)) {
        fail(`categories[${i}].color: must be "series", "accent", or "seriesAlt"`);
      }
    });
    const nTimed = spec.categories.filter((c) => c.revealAt !== undefined).length;
    if (nTimed !== 0 && nTimed !== spec.categories.length) {
      fail("categories[].revealAt: set it on every category or on none");
    }
  }
  if (spec.displayDecimals !== undefined && (!Number.isInteger(spec.displayDecimals) || spec.displayDecimals < 0)) {
    fail("displayDecimals: must be a non-negative integer");
  }

  if (spec.chrome !== undefined) {
    if (!isPlainObject(spec.chrome)) fail("chrome: must be an object");
    else {
      if (spec.chrome.title !== undefined && !isString(spec.chrome.title)) fail("chrome.title: must be a string");
      if (spec.chrome.subtitle !== undefined && !isString(spec.chrome.subtitle)) fail("chrome.subtitle: must be a string");
    }
  }

  if (spec.palette !== undefined && spec.palette !== "petrol" && spec.palette !== "paper") {
    fail(`palette: must be "petrol" or "paper", got ${JSON.stringify(spec.palette)}`);
  }

  if (spec.theme !== undefined && !THEME_IDS.includes(spec.theme)) {
    fail(`theme: "${spec.theme}" is not a known theme (have: ${THEME_IDS.join(", ")})`);
  }

  if (!isNumber(spec.revealSeconds) || spec.revealSeconds <= 0) fail("revealSeconds: required positive number");
  if (!isNumber(spec.holdSeconds) || spec.holdSeconds <= 0) fail("holdSeconds: required positive number");
}

function validateYieldCurveSpec(spec, file) {
  const registry = JSON.parse(readFileSync(path.join(REPO_ROOT, "data", "series.json"), "utf8"));
  if (!isString(spec.id)) fail("id: required string");
  if (!Array.isArray(spec.maturities) || spec.maturities.length < 2) {
    fail("maturities: required array of 2+ {ref, label}");
  } else {
    spec.maturities.forEach((m, i) => {
      if (!isString(m.ref) || !registry[m.ref]) fail(`maturities[${i}].ref: "${m.ref}" is not in data/series.json`);
      if (!isString(m.label)) fail(`maturities[${i}].label: required string`);
    });
  }
  if (!Array.isArray(spec.curves) || spec.curves.length === 0 || spec.curves.length > 3) {
    fail("curves: required array of 1-3 {date, label, at}");
  } else {
    spec.curves.forEach((c, i) => {
      if (!isString(c.date) || !(c.date === "latest" || /^-\d+m$/.test(c.date) || /^\d{4}-\d{2}-\d{2}$/.test(c.date))) {
        fail(`curves[${i}].date: must be "latest", "-Nm", or "YYYY-MM-DD"`);
      }
      if (!isString(c.label)) fail(`curves[${i}].label: required string`);
      if (!isNumber(c.at) || c.at < 0) fail(`curves[${i}].at: required non-negative number of seconds`);
    });
  }
  if (!isNumber(spec.drawSeconds) || spec.drawSeconds <= 0) fail("drawSeconds: required positive number");
  if (!isNumber(spec.totalSeconds) || spec.totalSeconds <= 0) fail("totalSeconds: required positive number");
  if (spec.theme !== undefined && !THEME_IDS.includes(spec.theme)) {
    fail(`theme: "${spec.theme}" is not a known theme (have: ${THEME_IDS.join(", ")})`);
  }
}

function validateLineSpec(spec, file) {
  const registry = JSON.parse(readFileSync(path.join(REPO_ROOT, "data", "series.json"), "utf8"));

  if (!isString(spec.id)) fail("id: required string");

  if (!Array.isArray(spec.series) || spec.series.length === 0) {
    fail("series: required non-empty array of { ref }");
  } else {
    spec.series.forEach((s, i) => {
      if (!isPlainObject(s) || !isString(s.ref)) {
        fail(`series[${i}]: must be an object { "ref": string }`);
      } else if (!(s.ref in registry)) {
        fail(`series[${i}].ref: "${s.ref}" is not in data/series.json`);
      }
      if (s.label !== undefined && !isString(s.label)) {
        fail(`series[${i}].label: must be a string`);
      }
    });
  }

  if (spec.chrome !== undefined) {
    if (!isPlainObject(spec.chrome)) fail("chrome: must be an object");
    else {
      if (spec.chrome.title !== undefined && !isString(spec.chrome.title)) fail("chrome.title: must be a string");
      if (spec.chrome.subtitle !== undefined && !isString(spec.chrome.subtitle)) fail("chrome.subtitle: must be a string");
    }
  }

  if (spec.palette !== undefined && spec.palette !== "petrol" && spec.palette !== "paper") {
    fail(`palette: must be "petrol" or "paper", got ${JSON.stringify(spec.palette)}`);
  }

  if (spec.theme !== undefined && !THEME_IDS.includes(spec.theme)) {
    fail(`theme: "${spec.theme}" is not a known theme (have: ${THEME_IDS.join(", ")})`);
  }

  if (spec.window === undefined) {
    fail("window: required [start, end]");
  } else {
    checkWindow(spec.window, "window", { allowRelative: false });
  }

  if (spec.waypoints !== undefined) {
    if (!Array.isArray(spec.waypoints)) fail("waypoints: must be an array of tokens");
    else
      spec.waypoints.forEach((tok, i) => {
        if (!isWaypointToken(tok)) fail(`waypoints[${i}]: "${tok}" is not "min"/"max"/"latest"/a "YYYY-MM-DD" date`);
      });
  }

  if (spec.waypointAnchor !== undefined && spec.waypointAnchor !== "max" && spec.waypointAnchor !== "point") {
    fail(`waypointAnchor: must be "max" or "point", got ${JSON.stringify(spec.waypointAnchor)}`);
  }

  if (spec.waypointBelowDot !== undefined && !isWaypointToken(spec.waypointBelowDot)) {
    fail(`waypointBelowDot: "${spec.waypointBelowDot}" is not a valid waypoint token`);
  }

  if (
    spec.seriesLabelMode !== undefined &&
    spec.seriesLabelMode !== "midpoint" &&
    spec.seriesLabelMode !== "endValue"
  ) {
    fail(`seriesLabelMode: must be "midpoint" or "endValue", got ${JSON.stringify(spec.seriesLabelMode)}`);
  }

  if (spec.endValueStack !== undefined && !["above", "below", "top", "bottom"].includes(spec.endValueStack)) {
    fail(`endValueStack: must be "above", "below", "top", or "bottom", got ${JSON.stringify(spec.endValueStack)}`);
  }

  if (spec.endValueShowName !== undefined && typeof spec.endValueShowName !== "boolean") {
    fail(`endValueShowName: must be a boolean, got ${JSON.stringify(spec.endValueShowName)}`);
  }

  if (spec.zoomStroke !== undefined) {
    if (!isPlainObject(spec.zoomStroke) || !isNumber(spec.zoomStroke.series) || spec.zoomStroke.series <= 0) {
      fail("zoomStroke: must be { series: positive number, duringShot?: shot name }");
    } else {
      const names = Array.isArray(spec.shots) ? shotNames(spec.shots) : [];
      const shot = spec.zoomStroke.duringShot ?? "zoom";
      if (!names.includes(shot)) fail(`zoomStroke.duringShot: "${shot}" is not a shot name (have: ${names.join(", ")})`);
    }
  }

  if (spec.endValueFromShot !== undefined) {
    const names = Array.isArray(spec.shots) ? shotNames(spec.shots) : [];
    if (!names.includes(spec.endValueFromShot)) {
      fail(`endValueFromShot: "${spec.endValueFromShot}" is not a shot name (have: ${names.join(", ")})`);
    }
  }

  for (const field of ["waypointHideDate", "waypointBesideDot"]) {
    if (spec[field] === undefined) continue;
    if (!Array.isArray(spec[field])) {
      fail(`${field}: must be an array of waypoint tokens`);
    } else {
      spec[field].forEach((tok, i) => {
        if (!isWaypointToken(tok)) fail(`${field}[${i}]: "${tok}" is not a valid waypoint token`);
      });
    }
  }

  if (spec.displayDecimals !== undefined && !isNumber(spec.displayDecimals)) {
    fail("displayDecimals: must be a number");
  }

  const shots = Array.isArray(spec.shots) ? spec.shots : [];
  const names = shotNames(shots);

  if (spec.waypointFade !== undefined) {
    if (!isPlainObject(spec.waypointFade) || !isWaypointToken(spec.waypointFade.token)) {
      fail('waypointFade: must be { "token": <waypoint token>, "duringShot"?: <shot name> }');
    } else {
      checkShotRef(spec.waypointFade.duringShot, "waypointFade.duringShot", names);
    }
  }

  if (spec.annotations !== undefined) {
    if (!Array.isArray(spec.annotations)) {
      fail("annotations: must be an array");
    } else {
      spec.annotations.forEach((a, i) => {
        const where = `annotations[${i}]`;
        if (a === "recessions") return;
        if (!isPlainObject(a) || !ANNOTATION_KINDS.includes(a.kind)) {
          fail(`${where}: must be "recessions" or an object with kind in ${ANNOTATION_KINDS.join("/")}`);
          return;
        }
        if (a.kind === "hline") {
          if (!isString(a.value)) fail(`${where}.value: required string (a number, "value:TOKEN", or "mean:TOKEN..TOKEN")`);
          if (!isString(a.label)) fail(`${where}.label: required string`);
          if (!isWaypointToken(a.labelAt)) fail(`${where}.labelAt: required valid token`);
          if (a.window !== undefined) checkWindow(a.window, `${where}.window`, { allowRelative: true });
          if (a.seriesIndex !== undefined) {
            const n = Array.isArray(spec.series) ? spec.series.length : 0;
            if (!Number.isInteger(a.seriesIndex) || a.seriesIndex < 0 || a.seriesIndex >= n) {
              fail(`${where}.seriesIndex: must be an integer index into series[] (0-${n - 1})`);
            }
          }
        } else if (a.kind === "vline") {
          if (!isWaypointToken(a.at)) fail(`${where}.at: required valid token`);
          if (!isString(a.label)) fail(`${where}.label: required string`);
        } else if (a.kind === "band") {
          if (a.window === undefined) fail(`${where}.window: required [start, end]`);
          else checkWindow(a.window, `${where}.window`, { allowRelative: true });
          if (a.label !== undefined && !isString(a.label)) fail(`${where}.label: must be a string`);
        } else if (a.kind === "point") {
          if (!isWaypointToken(a.at)) fail(`${where}.at: required valid token`);
          if (!isString(a.label)) fail(`${where}.label: required string`);
          if (a.value !== undefined && !isString(a.value)) fail(`${where}.value: must be a string expression`);
        } else if (a.kind === "free") {
          if (!isNumber(a.x) || a.x < 0 || a.x > 1) fail(`${where}.x: required number in [0, 1]`);
          if (!isNumber(a.y) || a.y < 0 || a.y > 1) fail(`${where}.y: required number in [0, 1]`);
          if (!isString(a.label)) fail(`${where}.label: required string`);
          if (a.align !== undefined && !["start", "middle", "end"].includes(a.align)) {
            fail(`${where}.align: must be "start"/"middle"/"end"`);
          }
        }
        checkShotRef(a.from, `${where}.from`, names);
        checkShotRef(a.until, `${where}.until`, names);
      });
    }
  }

  if (!Array.isArray(spec.shots) || spec.shots.length === 0) {
    fail("shots: required non-empty array");
  } else {
    spec.shots.forEach((s, i) => {
      const where = `shots[${i}]`;
      if (!isPlainObject(s) || !SHOT_KINDS.includes(s.kind)) {
        fail(`${where}.kind: must be one of ${SHOT_KINDS.join("/")}`);
        return;
      }
      if (!isNumber(s.seconds) || s.seconds <= 0) fail(`${where}.seconds: required positive number`);
      if (s.kind === "zoom" || s.kind === "pan") {
        if (s.window === undefined) fail(`${where}.window: required for a "${s.kind}" shot`);
        else checkWindow(s.window, `${where}.window`, { allowRelative: true });
      } else if (s.kind === "draw" || s.kind === "hold") {
        if (s.window !== undefined) checkWindow(s.window, `${where}.window`, { allowRelative: true });
        if (i === 0 && s.window === undefined && spec.window === undefined) {
          fail(`${where}: the first shot needs a window (spec.window is also missing, so there's nothing to inherit)`);
        }
      } else if (s.kind === "fade") {
        if (i === 0) fail(`${where}: the first shot cannot be "fade" -- it has no window to establish the initial view`);
        if (s.to !== undefined && s.to !== 0 && s.to !== 1) fail(`${where}.to: must be 0 or 1`);
      }
    });
  }
}

main();
