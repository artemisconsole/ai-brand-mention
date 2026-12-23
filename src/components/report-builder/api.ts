/** Calls one of our JSON routes and returns its body, or throws an Error whose message can be shown to the user. */
export async function api<T>(url: string, method: "GET" | "POST" | "PUT" | "DELETE" = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      cache: "no-store",
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (res.ok && data) return data;
  if (res.status === 413) throw new Error("That's too large to save. Use smaller images or a smaller file.");
  throw new Error(data?.error || `Something went wrong (error ${res.status}). Try again.`);
}
