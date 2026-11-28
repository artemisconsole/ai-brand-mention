/**
 * Loads Noto Sans (regular + bold) from /public/fonts as base64 for jsPDF, so Vietnamese and other accented
 * names render correctly (the standard PDF fonts cover only Western Latin). Cached after the first load.
 */
let fontCache: Promise<{ regular: string; bold: string } | null> | null = null;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function load(): Promise<{ regular: string; bold: string } | null> {
  try {
    const [r, b] = await Promise.all(
      ["/fonts/NotoSans-Regular.ttf", "/fonts/NotoSans-Bold.ttf"].map((u) => fetch(u).then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`font ${u}`)))))
    );
    return { regular: toBase64(r), bold: toBase64(b) };
  } catch {
    return null;
  }
}

export function loadNotoFonts(): Promise<{ regular: string; bold: string } | null> {
  fontCache ??= load();
  return fontCache;
}
