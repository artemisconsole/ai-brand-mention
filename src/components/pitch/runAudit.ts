import type { AuditRun } from "@/lib/pitch/techAudit";

const stored = (name: string) => {
  try {
    return localStorage.getItem(name) ?? "";
  } catch {
    return "";
  }
};

/** Audits a website and reports how far it is. Throws an Error whose message can be shown. */
export async function runAudit(request: { url: string; projectId?: string; signal?: AbortSignal; onProgress?: (pages: number) => void }): Promise<AuditRun> {
  const { signal, onProgress, ...body } = request;
  const lost = "The connection broke before the audit was finished. Try again.";
  const res = await fetch("/api/pitch/tech-audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, anthropicKey: stored("abm.anthropicApiKey"), pageSpeedKey: stored("abm.pageSpeedKey") }),
    signal,
  }).catch((e: Error) => {
    throw e.name === "AbortError" ? e : new Error(lost);
  });
  if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? lost);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    rest += value ?? "";
    const lines = rest.split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const message = JSON.parse(line) as { pages?: number; audit?: AuditRun; error?: string };
      if (message.error) throw new Error(message.error);
      if (message.audit) return message.audit;
      if (message.pages) onProgress?.(message.pages);
    }
    if (done) throw new Error(lost);
  }
}
