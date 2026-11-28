import localFont from "next/font/local";

// Figtree (SIL Open Font License, src/app/fonts/figtree/OFL.txt): the face of the client-facing AI visibility
// report, matching the agency's pitch. The rest of the app keeps its own font.
export const figtree = localFont({
  variable: "--font-figtree",
  src: [
    { path: "../../app/fonts/figtree/Figtree-Regular.ttf", weight: "400", style: "normal" },
    { path: "../../app/fonts/figtree/Figtree-Medium.ttf", weight: "500", style: "normal" },
    { path: "../../app/fonts/figtree/Figtree-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "../../app/fonts/figtree/Figtree-Bold.ttf", weight: "700", style: "normal" },
  ],
});
