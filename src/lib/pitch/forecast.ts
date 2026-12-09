// Deterministic 6–12 month traffic growth forecast for the SEO & GEO proposal.
//
// This engine is intentionally NOT driven by an LLM: the numbers must be auditable and reproducible from a
// transparent formula (Volume × Scope × Top 5–10 CTR, plus a conservative incremental AI-Search capture).
// Given the same inputs it always returns the same months[12] ramp, so the report and its PDF never drift.
//
// The ramp shape is the verified reference curve from docs/proposal-pitching-spec/data/trek-indonesia.sample.json
// (a smooth S-curve: slow foundation months, acceleration as topic hubs rank, a plateau as coverage saturates),
// expressed as fractions of the M1→M12 delta so it scales to any computed target.

import type { CommercialImpact, CtrTier, ForecastAssumptions, ForecastMonth, TrafficForecast } from "./types";

/** Fraction of the M1→M12 organic delta reached at each month (M1=0 … M12=1). */
const ORGANIC_RAMP = [0, 0.0264, 0.0791, 0.1607, 0.2686, 0.3845, 0.5324, 0.6603, 0.7602, 0.8601, 0.9361, 1] as const;
/** Fraction of the M12 AI-Search target reached at each month (AI capture starts from ~0 and compounds later). */
const AI_RAMP = [0, 0.0333, 0.081, 0.1548, 0.25, 0.3571, 0.4881, 0.619, 0.7381, 0.8333, 0.9167, 1] as const;

/** Conservative defaults, matching the reference proposal and the methodology footnote. */
export const FORECAST_DEFAULTS = {
  /** Share of addressable volume we expect to win Top-10 coverage for by M12. */
  targetTop10CoveragePct: 66,
  /** Blended CTR applied across the covered volume (conservative Top 5–10 mix). */
  blendedCtrPct: 5.0,
  /** M12 AI-Search (GEO) visits modelled as this share of M12 Organic (SEO) visits. */
  aiShareOfSeoPct: 33.3,
  /** Enquiry conversion rate applied to M12 total visits for the commercial impact. */
  enquiryConversionRatePct: 2.5,
};

/** The transparent CTR tier table shown beside the chart. */
export function defaultCtrTiers(blendedCtrPct = FORECAST_DEFAULTS.blendedCtrPct, coveragePct = FORECAST_DEFAULTS.targetTop10CoveragePct): CtrTier[] {
  return [
    { position: "Top 1–3", ctr: "11.0% – 18.0%", role: "Upside potential (Year 2)" },
    { position: "Position 4–5", ctr: "6.5%", role: "Core P1 topic hubs" },
    { position: "Position 6–10", ctr: "3.2%", role: "Secondary & long-tail routes" },
    { position: "Blended Forecast CTR", ctr: `${blendedCtrPct.toFixed(1)}%`, role: `Applied conservatively to ${Math.round(coveragePct)}% volume` },
  ];
}

export interface ForecastInput {
  /** Current organic visits per month (the M1 baseline). */
  baselineOrganic: number;
  /** Current AI-Search referral visits per month (usually 0 at baseline). */
  baselineAi?: number;
  /** Total addressable non-brand search demand per month (sum of target keyword volumes). */
  addressableVolume: number;
  targetTop10CoveragePct?: number;
  blendedCtrPct?: number;
  aiShareOfSeoPct?: number;
  enquiryConversionRatePct?: number;
  /** Override the AI-capture narrative note. */
  aiCaptureNote?: string;
  /** Override the CTR tier table. */
  ctrTiers?: CtrTier[];
}

const round = (n: number) => Math.round(n);

/** Build the full, deterministic 12-month forecast from the transparent formula. */
export function buildForecast(input: ForecastInput): TrafficForecast {
  const baselineOrganic = Math.max(0, round(input.baselineOrganic || 0));
  const baselineAi = Math.max(0, round(input.baselineAi || 0));
  const addressableVolume = Math.max(0, round(input.addressableVolume || 0));
  const coveragePct = input.targetTop10CoveragePct ?? FORECAST_DEFAULTS.targetTop10CoveragePct;
  const blendedCtrPct = input.blendedCtrPct ?? FORECAST_DEFAULTS.blendedCtrPct;
  const aiShareOfSeoPct = input.aiShareOfSeoPct ?? FORECAST_DEFAULTS.aiShareOfSeoPct;
  const cvrPct = input.enquiryConversionRatePct ?? FORECAST_DEFAULTS.enquiryConversionRatePct;

  // SEO = Volume × Scope × blended CTR. The M12 organic run-rate is the formula result or the current
  // baseline, whichever is higher (a forecast never dips below where the site already is).
  const targetSeoM12 = Math.max(baselineOrganic, round((addressableVolume * coveragePct) / 100 * (blendedCtrPct / 100)));
  const targetAiM12 = round((targetSeoM12 * aiShareOfSeoPct) / 100);

  const months: ForecastMonth[] = ORGANIC_RAMP.map((orgFrac, i) => ({
    label: `M${i + 1}`,
    organic: round(baselineOrganic + (targetSeoM12 - baselineOrganic) * orgFrac),
    aiSearch: round(baselineAi + (targetAiM12 - baselineAi) * AI_RAMP[i]),
  }));

  const m12 = months[11];
  const m12Total = m12.organic + m12.aiSearch;

  const assumptions: ForecastAssumptions = {
    addressableVolume,
    targetTop10CoveragePct: coveragePct,
    blendedCtrPct,
    aiCaptureNote:
      input.aiCaptureNote ??
      "Conservative incremental referral & citation capture over the SEO baseline by M12 as AI visibility rises across ChatGPT and Google AI Overview.",
    ctrTiers: input.ctrTiers ?? defaultCtrTiers(blendedCtrPct, coveragePct),
  };

  const commercialImpact: CommercialImpact = {
    enquiryConversionRatePct: cvrPct,
    month12Enquiries: round((m12Total * cvrPct) / 100),
    notes:
      "Model excludes paid advertising, brand PR spikes and peak seasonality to keep projections conservative and defensible.",
  };

  return { baselineMonthly: baselineOrganic + baselineAi, assumptions, months, commercialImpact };
}

/** Cumulative Year-1 visits (total / organic / AI), for the "Expected 12-month commercial impact" card. */
export function forecastCumulative(forecast: TrafficForecast): { total: number; organic: number; aiSearch: number } {
  const organic = forecast.months.reduce((n, m) => n + m.organic, 0);
  const aiSearch = forecast.months.reduce((n, m) => n + m.aiSearch, 0);
  return { total: organic + aiSearch, organic, aiSearch };
}
