import { readImportedFile } from "@/lib/report-builder/importFile";
import { TREK_PROPOSAL_DATA, TREK_PROPOSAL_V2 } from "./proposal/trekReference";
import type { PitchDetail, ProposalPlan } from "./types";

/** The sample report behind /report?demo=trek, read the same way as an imported file. */
export function trekSample(): PitchDetail {
  return { ...readImportedFile(TREK_PROPOSAL_DATA).pitch, proposalPlan: TREK_PROPOSAL_V2.proposalMeta as ProposalPlan };
}
