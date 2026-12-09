// The two agency looks of a pitch report, from each brand's guidelines (Figtree for both, chosen by the team):
// - Artemis Digital: red #FF3600, black #010101, white #FDFDFD; secondary iron #A8A8A8, purple #741FDE; the brand
//   gradient (#010101 → #A32300 → #FF3600, reversed, without the white corner) as the header band.
// - Heads On Pillows: HOP Blue #2E17CA, HOP Purple #8411EB, black, white; HOP Lavender #BEB8EB, HOP Yellow #F4CF32.
// The prospect is always drawn in the agency's primary colour; competitors take the rest in rank order. The report
// is a client document, so it is always light, whatever the viewer's app theme.
import type { Agency } from "./shared";

export interface PitchTheme {
  agency: Agency;
  name: string;
  /** The prospect's colour and the accent of the page. */
  you: string;
  /** Text on `you`. */
  onYou: string;
  ink: string;
  muted: string;
  line: string;
  soft: string;
  paper: string;
  /** Competitors, in rank order; then `other`. */
  series: string[];
  other: string;
  /** Engine colours for the by-engine chart. */
  chatgpt: string;
  googleAi: string;
  /** CSS background of the header band. */
  band: string;
  /** Text on the header band. */
  onBand: string;
  /** The agency's name as it signs the proposal (title case). */
  fullName: string;
  /** The agency's one-line tagline, shown on the cover and thank-you pages. */
  tagline: string;
  /** The scope line printed on the cover ("Organic Search (SEO) & AI Search (GEO)"). */
  scopeLabel: string;
  /** Full-bleed brand background for the cover and thank-you pages. */
  coverBg: string;
  /** Text colour on the full-bleed brand pages. */
  onCover: string;
  /** Accent used for the client-name underline and highlights on the cover. */
  coverAccent: string;
  /** Agency contact details on the thank-you page. Empty fields are omitted. */
  contact: { phone: string; website: string; email: string };
}

export const THEMES: Record<Agency, PitchTheme> = {
  artemis: {
    agency: "artemis",
    name: "Artemis Digital",
    you: "#FF3600",
    onYou: "#FDFDFD",
    ink: "#010101",
    muted: "#5F5F5F",
    line: "#E6E6E6",
    soft: "#F6F6F6",
    paper: "#FFFFFF",
    series: ["#010101", "#741FDE", "#A8A8A8", "#A32300", "#B48CEB", "#5F5F5F", "#FF9A75", "#3D1173", "#D4D4D4"],
    other: "#E6E6E6",
    chatgpt: "#010101",
    googleAi: "#A8A8A8",
    // The brand gradient reversed (allowed by the guidelines for readability), without its white corner, so the
    // white wordmark and date read on both ends.
    band: "linear-gradient(60deg, #010101 0%, #A32300 38%, #FF3600 78%)",
    onBand: "#FDFDFD",
    fullName: "Artemis Digital",
    tagline: "Dedicated & Tailored digital marketing",
    scopeLabel: "Organic Search (SEO) & AI Search (GEO)",
    coverBg: "linear-gradient(140deg, #010101 0%, #A32300 52%, #FF3600 100%)",
    onCover: "#FDFDFD",
    coverAccent: "#FF3600",
    // Website is the public agency domain; phone and email are left to the team to confirm (empty rows are omitted).
    contact: { phone: "", website: "artemisdigital.com", email: "" },
  },
  hop: {
    agency: "hop",
    name: "Heads On Pillows",
    you: "#2E17CA",
    onYou: "#FFFFFF",
    ink: "#000000",
    muted: "#5C5A6B",
    line: "#E7E5F3",
    soft: "#F5F4FC",
    paper: "#FFFFFF",
    series: ["#8411EB", "#000000", "#BEB8EB", "#F4CF32", "#6B6B6B", "#C49BF5", "#1A0D73", "#D9D6F2", "#A68A1F"],
    other: "#E7E5F3",
    chatgpt: "#000000",
    googleAi: "#BEB8EB",
    band: "#2E17CA",
    onBand: "#FFFFFF",
    fullName: "Heads On Pillows",
    tagline: "We're here to increase direct bookings.",
    scopeLabel: "Organic Search (SEO) & AI Search (GEO)",
    coverBg: "linear-gradient(140deg, #2E18CB 0%, #5B3BE0 46%, #8411EB 100%)",
    onCover: "#FFFFFF",
    coverAccent: "#F4CF32",
    contact: { phone: "+61 427 021 092", website: "headsonpillows.com", email: "samuel@headsonpillows.com" },
  },
};
