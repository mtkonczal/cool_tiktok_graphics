import React from "react";
import { Composition } from "remotion";
import { LineVideo, LineSpec, calculateLineMetadata } from "./compositions/LineVideo";
import { BarVideo, BarSpec, calculateBarMetadata } from "./compositions/BarVideo";
import { CategoryBarVideo, CategoryBarSpec, calculateCategoryBarMetadata } from "./compositions/CategoryBarVideo";
import { StatBarVideo, StatBarSpec, calculateStatBarMetadata } from "./compositions/StatBarVideo";
import { QuoteVideo, QuoteSpec, calculateQuoteMetadata } from "./compositions/QuoteVideo";
import { SupplyDemandVideo, SupplyDemandProps, calculateSupplyDemandMetadata } from "./compositions/SupplyDemandVideo";
import { YieldCurveVideo, YieldCurveSpec, calculateYieldCurveMetadata } from "./compositions/YieldCurveVideo";
import { YearCompareVideo, YearCompareSpec, calculateYearCompareMetadata } from "./compositions/YearCompareVideo";
import { RipCardReveal, calculateRipCardMetadata } from "./RipCardReveal";
import { ListReveal, TOTAL_FRAMES as LIST_TOTAL_FRAMES } from "./ListReveal";
import { TitleCard, TitleCardProps } from "./TitleCard";
import { Card, CardProps } from "./Card";
import { BannerTitle, BannerTitleProps } from "./BannerTitle";
import { SectionBanners, SectionBannersProps } from "./election/SectionBanners";
import { SenatorAges, SENATOR_FRAMES } from "./election/SenatorAges";
import { EquationsCard, EquationsCardProps, calculateEquationsMetadata } from "./EquationsCard";
import { NKSpeedrun, NKSpeedrunProps, NK_DURATION_FRAMES } from "./nk/NKSpeedrun";
import { DogWalkCPI, DogWalkCPIProps, DOGWALK_FRAMES } from "./dogwalk/DogWalkCPI";
import { GDPTalk, GDPTalkProps, GDP_FRAMES } from "./gdp/GDPTalk";
import { GDPCaptions } from "./gdp/GDPCaptions";
import { GDPTitle, GDPTitleProps } from "./gdp/GDPTitle";
import gdpBarsSpecJson from "../specs/gdp-2026-q3/gdp-bars.json";
import pceDipSpecJson from "../specs/gdp-2026-q3/pce-dip.json";
import pceWagesSpecJson from "../specs/gdp-2026-q3/pce-wages.json";
import pceInflationSpecJson from "../specs/gdp-2026-q3/pce-inflation.json";
import housingSpecJson from "../specs/gdp-2026-q3/housing.json";
import pfdSpecJson from "../specs/gdp-2026-q3/pfd.json";
import { GdpBarsVideo, GdpBarsSpec, calculateGdpBarsMetadata } from "./compositions/GdpBarsVideo";
import { TimedLineVideo, TimedLineSpec, calculateTimedLineMetadata } from "./compositions/TimedLineVideo";

const FPS = 30;

// Remotion's --props shallow-merges the render-time spec ONTO defaultProps
// rather than replacing it, so any optional field this default sets (avg,
// initialWindowStart, waypointFade, ...) would silently survive into every
// spec rendered here that doesn't itself set that field -- a real bug this
// project hit once already (see PLAN.md Phase 2 verification notes). Keeping
// this to only the fields every LineSpec must set means there is nothing
// optional left to leak, for this spec or any future one.
const STUDIO_DEFAULT_SPEC: LineSpec = {
  id: "studio-default",
  series: [{ ref: "prime_epop" }],
  window: ["2019-01-01", "latest"],
  shots: [
    { kind: "draw", seconds: 4.5 },
    { kind: "hold", seconds: 6 },
  ],
};

const STUDIO_DEFAULT_BAR_SPEC: BarSpec = {
  id: "studio-default-bar",
  type: "bar",
  series: [
    { ref: "payrolls_change_1st", label: "1st estimate" },
    { ref: "payrolls_change_2nd", label: "2nd estimate" },
    { ref: "payrolls_change_3rd", label: "3rd estimate" },
  ],
  window: ["2026-01-01", "latest"],
  revealSeconds: 4,
  holdSeconds: 5,
};

const STUDIO_DEFAULT_STAT_BAR_SPEC: StatBarSpec = {
  id: "studio-default-stat-bar",
  type: "stat-bar",
  chrome: { title: "Second Cut (102 industries)", subtitle: "G = 100% (604k of 604k net jobs)" },
  unit: "pp",
  decimals: 1,
  groups: [
    { label: "Between effect", value: 102.4, subLabel: "(+619k jobs)" },
    { label: "Within effect", value: -2.6, subLabel: "(-15k jobs)" },
  ],
  revealSeconds: 2.5,
  holdSeconds: 6,
};

const STUDIO_DEFAULT_CATEGORY_BAR_SPEC: CategoryBarSpec = {
  id: "studio-default-category-bar",
  type: "category-bar",
  categories: [
    { ref: "payrolls_change", label: "All jobs" },
    { ref: "private_change", label: "Private sector" },
    { ref: "leisure_change", label: "Leisure & hospitality" },
    { ref: "local_gov_education_change", label: "Local gov't education" },
  ],
  revealSeconds: 3,
  holdSeconds: 6,
};

const GDP_BARS_DEFAULT: GdpBarsSpec = {
  id: "studio-default-gdp-bars",
  type: "gdp-bars",
  window: [14.6, 55.3],
  quarters: 8,
  stages: { draw: 14.7, drawSeconds: 2.2, yoyAt: 19.4, yoyUntil: 25.8, consumption: 35.7, investment: 37.9, trade: 46.8 },
};

const TIMED_LINE_DEFAULT: TimedLineSpec = {
  id: "studio-default-timed-line",
  type: "timed-line",
  window: [28.3, 35.5],
  chrome: { title: "Consumer spending", subtitle: "Nominal PCE, change from a year ago" },
  freq: "monthly",
  range: ["2023-01-01", "latest"],
  y: { domain: [3, 9], ticks: [4, 6, 8], decimals: 1, unit: "percent" },
  series: [{ ref: "pce_nominal_yoy", label: "Spending", color: "series", draw: [28.5, 30.3] }],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* One generic line-chart shape, reused for every line video -- which
          spec loads comes from --props at render time (see specs/*.json),
          not from a new composition per video. defaultProps below is only
          what Studio shows when you open this composition directly. */}
      <Composition
        id="LineVideo"
        component={LineVideo}
        calculateMetadata={calculateLineMetadata}
        defaultProps={STUDIO_DEFAULT_SPEC}
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* One generic grouped-bar shape, reused for every bar video -- see
          src/compositions/BarVideo.tsx. Same --props-at-render-time pattern
          as LineVideo above. */}
      <Composition
        id="BarVideo"
        component={BarVideo}
        calculateMetadata={calculateBarMetadata}
        defaultProps={STUDIO_DEFAULT_BAR_SPEC}
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* One generic category-diverging-bar shape, reused for every category
          snapshot video -- see src/compositions/CategoryBarVideo.tsx. Same
          --props-at-render-time pattern as LineVideo/BarVideo above. */}
      <Composition
        id="CategoryBarVideo"
        component={CategoryBarVideo}
        calculateMetadata={calculateCategoryBarMetadata}
        defaultProps={STUDIO_DEFAULT_CATEGORY_BAR_SPEC}
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* Term-structure snapshot: x is maturity, one line per date -- see
          src/compositions/YieldCurveVideo.tsx. Same --props-at-render-time
          pattern as LineVideo above. */}
      <Composition
        id="YieldCurveVideo"
        component={YieldCurveVideo}
        calculateMetadata={calculateYieldCurveMetadata}
        defaultProps={
          {
            id: "studio-default-yield-curve",
            type: "yield-curve",
            maturities: [
              { ref: "treasury_2y", label: "2-yr" },
              { ref: "treasury_5y", label: "5-yr" },
              { ref: "treasury_10y", label: "10-yr" },
              { ref: "treasury_30y", label: "30-yr" },
            ],
            curves: [
              { date: "2026-01-02", label: "Start of year", at: 0.3 },
              { date: "latest", label: "Now", at: 2.5 },
            ],
            drawSeconds: 1.5,
            totalSeconds: 6,
          } satisfies YieldCurveSpec
        }
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* Same-month, different-year comparison: x is Jan-Dec, one line per
          year -- see src/compositions/YearCompareVideo.tsx. For NSA series
          where only matched calendar months compare honestly. Same
          --props-at-render-time pattern as LineVideo above. */}
      <Composition
        id="YearCompareVideo"
        component={YearCompareVideo}
        calculateMetadata={calculateYearCompareMetadata}
        defaultProps={
          {
            id: "studio-default-year-compare",
            type: "year-compare",
            series: [{ ref: "native_prime_epop_nsa" }],
            years: [2024, 2026],
            drawSeconds: 2.5,
            gapSeconds: 0.5,
            holdSeconds: 6,
          } satisfies YearCompareSpec
        }
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* Stylized loanable-funds diagram (conceptual, no data) -- see
          src/compositions/SupplyDemandVideo.tsx. Rendered directly with
          --props='{"variant":"inelastic"}' or '{"variant":"elastic"}'. */}
      <Composition
        id="SupplyDemandVideo"
        component={SupplyDemandVideo}
        calculateMetadata={calculateSupplyDemandMetadata}
        defaultProps={{ variant: "inelastic" } satisfies SupplyDemandProps}
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* Literal-value sibling of BarVideo -- see src/compositions/
          StatBarVideo.tsx: same shape, but for one-off values that don't
          belong in data/series.json (e.g. an externally-computed shift-share
          decomposition), rendered directly with no spec file, same
          bespoke-render convention as TitleCard/RipCardReveal/ListReveal
          below. */}
      <Composition
        id="StatBarVideo"
        component={StatBarVideo}
        calculateMetadata={calculateStatBarMetadata}
        defaultProps={STUDIO_DEFAULT_STAT_BAR_SPEC}
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* Standalone pull-quote card -- no chart, just text held inside
          TEXTSAFE. See src/compositions/QuoteVideo.tsx. Same
          --props-at-render-time pattern as LineVideo/BarVideo above;
          duration is auto-computed from the text's length unless `seconds`
          is passed. */}
      <Composition
        id="QuoteVideo"
        component={QuoteVideo}
        calculateMetadata={calculateQuoteMetadata}
        defaultProps={
          {
            id: "studio-default-quote",
            type: "quote",
            text: "For the first time since the start of the Iran conflict, we don't have a baseline view.",
          } satisfies QuoteSpec
        }
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* One generic label-reveal shape, reused for every future card --
          actual labels/holdSeconds come from --props at render time (see
          render-cards.sh), not from new compositions. defaultProps below is
          only what Studio shows when you open this composition directly. */}
      <Composition
        id="RipCardReveal"
        component={RipCardReveal}
        calculateMetadata={calculateRipCardMetadata}
        defaultProps={{ text: "25-54 EPOP" }}
        durationInFrames={150}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* Numbered build-up list: title + rows, one row wipes in left-to-
          right per render. See render-list-cards.sh for how a topic's cards
          are made. Fixed 1.5s duration -- no calculateMetadata needed. */}
      <Composition
        id="ListReveal"
        component={ListReveal}
        defaultProps={{
          title: "Full Employment Signs",
          items: ["25-54 employment rate", "Unemployment rate", "Vacancy-to-unemployment ratio"],
          activeIndex: 0,
        }}
        durationInFrames={LIST_TOTAL_FRAMES}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* Square (1080x1080) TikTok title/cover tile -- not part of the
          vertical chart family, its own bespoke shape (CLAUDE.md Section 11
          / "Title cards"). Fixed 2s duration. No eyebrow/dot by default; the
          pop-in effect on whichever line popLine names is the one shipped
          example -- expect to hand-edit TitleCardBody.tsx's animation for
          the next card's own "cool little graphic thing" (see CLAUDE.md). */}
      <Composition
        id="TitleCard"
        component={TitleCard}
        defaultProps={
          {
            lines: ["Why you", "are", "squeezed:", "lowest labor", "share ever"],
            popLine: 2,
          } satisfies TitleCardProps
        }
        durationInFrames={60}
        fps={FPS}
        width={1080}
        height={1080}
      />
      {/* Same TitleCard, 3s instead of 2s: the letter-fall effect (fallLine)
          needs ~60 frames to drop and settle ten letters, plus a read beat
          before and a hold after. Separate id so the 2s default above is
          untouched. */}
      <Composition
        id="TitleCardFall"
        component={TitleCard}
        defaultProps={
          {
            lines: ["Collapsing", "healthcare", "under Trump", "", ""],
            popLine: -1,
            fallLine: 0,
          } satisfies TitleCardProps
        }
        durationInFrames={90}
        fps={FPS}
        width={1080}
        height={816} /* 3 text rows + 1 pile row + bar group = ~600px, plus 108px margin top and bottom */
      />
      {/* Chapter card -- a smaller, transitional cousin of TitleCard: full
          width, 16:9 banner instead of a full 1080x1080 reveal. Same corner
          mark + bottom bar as TitleCard (src/cardPalette.ts), single-line
          headline. See CLAUDE.md's Title cards section. */}
      <Composition
        id="Card"
        component={Card}
        defaultProps={
          {
            eyebrowText: "PART 02",
            headline: "Corporate Power",
            fontSize: 115,
          } satisfies CardProps
        }
        durationInFrames={60}
        fps={FPS}
        width={1080}
        height={608}
      />
      {/* Election-night section banners (transparent overlay) + senator birth-year chart. */}
      <Composition
        id="SectionBanners"
        component={SectionBanners}
        defaultProps={{ banners: [{ num: 1, text: "First millennial election", start: 0.3, seconds: 1.8 }], totalSeconds: 4 } satisfies SectionBannersProps}
        calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.totalSeconds * FPS) })}
        durationInFrames={120}
        fps={FPS}
        width={1080}
        height={1920}
      />
      <Composition id="SenatorAges" component={SenatorAges} durationInFrames={SENATOR_FRAMES} fps={FPS} width={1080} height={1920} />
      {/* Quarter-screen title strip (1080x480 = a quarter of 1080x1920),
          for overlaying on talking-head footage without covering the face.
          Bespoke, rendered directly with --props -- see src/BannerTitle.tsx. */}
      <Composition
        id="BannerTitle"
        component={BannerTitle}
        defaultProps={
          {
            kicker: "Let's TikTok about the",
            pop: "2026",
            highlight: "Nobel",
            tail: "Economics Winners",
          } satisfies BannerTitleProps
        }
        durationInFrames={90}
        fps={FPS}
        width={1080}
        height={480}
      />
      {/* Full-screen typeset equations (KaTeX), revealed group by group --
          see src/EquationsCard.tsx. Duration comes from the row count. */}
      <Composition
        id="EquationsCard"
        component={EquationsCard}
        calculateMetadata={calculateEquationsMetadata}
        defaultProps={
          {
            groups: [{ rows: [{ tex: "y = mx + b", label: "a line" }] }],
          } satisfies EquationsCardProps
        }
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* NK speedrun explainer: equations + captions + clock, timed to the
          edited footage's transcript -- see src/nk/. Same length as the
          footage so the two stack on one timeline. */}
      <Composition
        id="NKSpeedrun"
        component={NKSpeedrun}
        defaultProps={{ palette: "paper", presenter: "placeholder", captions: true, audio: true } satisfies NKSpeedrunProps}
        durationInFrames={NK_DURATION_FRAMES}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* September 2026 CPI dog-walk video: edited footage + full-screen CPI
          chart cutaways + captions -- see src/dogwalk/. */}
      <Composition
        id="DogWalkCPI"
        component={DogWalkCPI}
        defaultProps={{ audio: "A", captions: true } satisfies DogWalkCPIProps}
        durationInFrames={DOGWALK_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />
      {/* GDP talk (Oct 29 2026): quarterly GDP bars that split into
          consumption / investment / trade as they're discussed, and a line
          chart whose lines and flags switch on at cut seconds. Specs live in
          specs/gdp-2026-q3/; see src/gdp/. Same --props-at-render-time pattern
          as LineVideo; defaultProps only matter in Studio. */}
      <Composition
        id="GdpBarsVideo"
        component={GdpBarsVideo}
        calculateMetadata={calculateGdpBarsMetadata}
        defaultProps={GDP_BARS_DEFAULT}
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      <Composition
        id="TimedLineVideo"
        component={TimedLineVideo}
        calculateMetadata={calculateTimedLineMetadata}
        defaultProps={TIMED_LINE_DEFAULT}
        durationInFrames={30}
        fps={FPS}
        width={1080}
        height={1920}
      />
      {/* Each GDP-talk graphic as its own named composition, so it renders
          alone (no footage, no captions) at its own length:
          npx remotion render src/index.ts GdpBars out/gdp/x.mp4
          Same components GDPTalk uses, same specs/gdp-2026-q3/*.json. */}
      <Composition id="GdpBars" component={GdpBarsVideo} calculateMetadata={calculateGdpBarsMetadata}
        defaultProps={gdpBarsSpecJson as GdpBarsSpec} durationInFrames={30} fps={FPS} width={1080} height={1920} />
      <Composition id="PceDip" component={TimedLineVideo} calculateMetadata={calculateTimedLineMetadata}
        defaultProps={pceDipSpecJson as TimedLineSpec} durationInFrames={30} fps={FPS} width={1080} height={1920} />
      <Composition id="PceWages" component={TimedLineVideo} calculateMetadata={calculateTimedLineMetadata}
        defaultProps={pceWagesSpecJson as TimedLineSpec} durationInFrames={30} fps={FPS} width={1080} height={1920} />
      <Composition id="PceInflation" component={TimedLineVideo} calculateMetadata={calculateTimedLineMetadata}
        defaultProps={pceInflationSpecJson as TimedLineSpec} durationInFrames={30} fps={FPS} width={1080} height={1920} />
      <Composition id="HousingInvestment" component={TimedLineVideo} calculateMetadata={calculateTimedLineMetadata}
        defaultProps={housingSpecJson as TimedLineSpec} durationInFrames={30} fps={FPS} width={1080} height={1920} />
      <Composition id="PrivateFinalDemand" component={CategoryBarVideo} calculateMetadata={calculateCategoryBarMetadata}
        defaultProps={pfdSpecJson as CategoryBarSpec} durationInFrames={30} fps={FPS} width={1080} height={1920} />
      {/* October 29 2026 GDP talk: edited footage + six chart cutaways +
          captions -- see src/gdp/. footage:false renders the graphics
          timeline alone (no footage or audio) as a preview. */}
      <Composition
        id="GDPTalk"
        component={GDPTalk}
        defaultProps={{ captions: true, footage: true } satisfies GDPTalkProps}
        durationInFrames={GDP_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />
      {/* Captions only, transparent background, for layering over footage and
          graphics in an outside editor. Render as ProRes 4444 with alpha. */}
      {/* Title banner overlay (transparent, band at y 160-440 above his head), 3 s. */}
      <Composition
        id="GDPTitle"
        component={GDPTitle}
        defaultProps={{ line1: ["Why everyone's ", "mad", ""], line2: ["at a ", "good", " headline"], seconds: 3 } satisfies GDPTitleProps}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition id="GDPCaptions" component={GDPCaptions} durationInFrames={GDP_FRAMES} fps={30} width={1080} height={1920} />
    </>
  );
};
