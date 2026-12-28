/** robots.txt, read the way Google does: the most specific group for a crawler, then the longest matching rule. */

interface Group {
  agents: string[];
  rules: Array<{ allow: boolean; path: string }>;
}
export interface Robots {
  groups: Group[];
  sitemaps: string[];
}

export function parseRobots(text: string): Robots {
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let current: Group | null = null;
  let naming = false;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const at = line.indexOf(":");
    if (at < 0) continue;
    const key = line.slice(0, at).trim().toLowerCase();
    const value = line.slice(at + 1).trim();
    if (key === "sitemap") {
      if (value) sitemaps.push(value);
    } else if (key === "user-agent") {
      if (!naming || !current) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
      naming = true;
    } else if (key === "allow" || key === "disallow") {
      naming = false;
      if (current && value) current.rules.push({ allow: key === "allow", path: value });
    }
  }
  return { groups, sitemaps };
}

function matches(pattern: string, path: string): boolean {
  const end = pattern.endsWith("$");
  const parts = (end ? pattern.slice(0, -1) : pattern).split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${parts.join(".*")}${end ? "$" : ""}`).test(path);
}

/** Whether `agent` (such as "googlebot") may read the address. */
export function allowed(robots: Robots, agent: string, url: string): boolean {
  const name = agent.toLowerCase();
  const named = robots.groups.filter((g) => g.agents.some((a) => a !== "*" && a !== "" && name.startsWith(a)));
  const groups = named.length ? named : robots.groups.filter((g) => g.agents.includes("*"));
  const { pathname, search } = new URL(url);
  let best: { allow: boolean; path: string } | null = null;
  for (const rule of groups.flatMap((g) => g.rules)) {
    if (!matches(rule.path, pathname + search)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
  }
  return best?.allow ?? true;
}

/** Crawlers that fetch pages for AI answers. GPTBot, ClaudeBot and CCBot collect training data: blocking those is a choice. */
export const AI_CRAWLERS = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Google-Extended"];
