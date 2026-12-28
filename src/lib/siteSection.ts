/** The path of a website's own section, such as "/en/hotel-name" for one hotel of a chain. "" for a home or language page. */
export function sectionOf(website: string): string {
  const address = /^https?:\/\//i.test(website.trim()) ? website.trim() : `https://${website.trim()}`;
  const path = (URL.canParse(address) ? new URL(address).pathname : "").replace(/\/+$/, "");
  return /^\/([a-z]{2}([-_][a-z]{2})?|home|index(\.\w+)?|(default|home)\.\w+)$/i.test(path) ? "" : path;
}
