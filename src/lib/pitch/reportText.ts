/** Small text every report shares: its date, its market, and dates inside written prose. */

import type { PitchDetail } from "./types";

const long = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const reportDate = (pitch: PitchDetail): string => pitch.dateLabel ?? (pitch.report ? long(new Date(pitch.report.finishedAt)) : "");

export const reportMarket = (pitch: PitchDetail): string => (pitch.profile.countries ?? [pitch.profile.market.location]).filter(Boolean).join(", ");

/** "2026-12-23" in generated prose reads as a database value; write it the way the rest of the report does. */
export const readableDates = (text: string): string =>
  text.replace(/\b20\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g, (iso) => {
    const d = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? iso : long(d);
  });
