"use client";

import { useEffect, useState } from "react";
import { Panel } from "@/components/tracking/ui";
import { api } from "./api";
import { StudioReports } from "./StudioReports";

/** The Studio section: every saved report, across projects. */
export function StudioView() {
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    // Names only label the rows, so the list still works if they can't be loaded.
    api<Array<{ id: string; brandName: string }>>("/api/pitch/projects").then(
      (projects) => setNames(Object.fromEntries(projects.map((p) => [p.id, p.brandName]))),
      () => {},
    );
  }, []);
  return (
    <Panel title="Studio reports" subtitle="change the text of a GEO snapshot or proposal, then send the client a link or PDF">
      <StudioReports projectNames={names} />
    </Panel>
  );
}
