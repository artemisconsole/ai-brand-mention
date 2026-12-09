/**
 * The dashboard sections. Kept in a plain (non-"use client") module so both the server layout and the
 * client AppShell can import the real array — a value exported from a client module becomes a client
 * reference on the server and can't be used (e.g. .filter()).
 */
export type Tab = { href: string; label: string; wide: boolean };

export const TABS: readonly Tab[] = [
  { href: "/google-search-tracking", label: "Google Search Tracking", wide: true },
  { href: "/brand-mentions", label: "Brand Mentions", wide: true },
  { href: "/se-ranking", label: "SE Ranking", wide: true },
  { href: "/proposal-pitching", label: "SEO/GEO Proposal Pitching", wide: false },
  { href: "/google-maps-reviews", label: "Google Maps Reviews", wide: true },
  { href: "/images", label: "Images", wide: true },
  { href: "/articles", label: "Articles", wide: true },
];
