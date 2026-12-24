/**
 * Draws a report in any template: on /report, on the client link and in the Studio's preview. No "use client": the
 * client link renders proposals on the server, so a client receives finished pages and none of the underlying data.
 */

import { proposalFromPitchDetail } from "@/lib/pitch/proposal/fromPitchDetail";
import type { Agency } from "@/lib/pitch/shared";
import type { TemplateId } from "@/lib/pitch/templates";
import type { TextEdits } from "@/lib/pitch/textEdits";
import type { PitchDetail } from "@/lib/pitch/types";
import { FitPages } from "./FitPages";
import { PitchReport } from "./PitchReport";
import type { RenderedProposal, RenderOptions } from "./proposal/parts";
import { renderProposalV1 } from "./proposal/renderProposalV1";
import { renderProposalV2 } from "./proposal/renderProposalV2";

/** The A4 templates, which are HTML. The GEO snapshot is a component and has no entry here. */
const A4: Record<Exclude<TemplateId, "geo">, typeof renderProposalV1> = { v1: renderProposalV1, v2: renderProposalV2 };

export function drawProposal(template: Exclude<TemplateId, "geo">, agency: Agency, pitch: PitchDetail, options: RenderOptions = {}): RenderedProposal {
  return A4[template](agency, proposalFromPitchDetail(pitch), options);
}

export function ProposalPages({ css, html, bodyClass }: RenderedProposal) {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className={bodyClass} dangerouslySetInnerHTML={{ __html: html }} />
      <FitPages />
    </>
  );
}

export function ReportView({ template, agency, pitch, edits }: { template: TemplateId; agency: Agency; pitch: PitchDetail; edits?: TextEdits }) {
  return template === "geo" ? <PitchReport pitch={{ ...pitch, agency }} edits={edits} /> : <ProposalPages {...drawProposal(template, agency, pitch, { edits })} />;
}
