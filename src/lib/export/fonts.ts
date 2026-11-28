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

/** A real sfnt/WOFF font starts with one of these 4-byte signatures; anything else (e.g. an HTML error page
 * returned by a redirect) would make jsPDF register a broken font and throw later ("reading 'Unicode'"). */
function isFontBytes(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 2048) return false;
  const b = new Uint8Array(buf, 0, 4);
  const tag = (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3];
  // 0x00010000 TrueType · "OTTO" · "true" · "ttcf" · "wOFF" · "wOF2"
  return [0x00010000, 0x4f54544f, 0x74727565, 0x74746366, 0x774f4646, 0x774f4632].includes(tag >>> 0);
}

async function fetchFont(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`font ${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  if (!isFontBytes(buf)) throw new Error(`font ${url}: not a font file`);
  return buf;
}

async function load(): Promise<{ regular: string; bold: string } | null> {
  try {
    const [r, b] = await Promise.all([fetchFont("/fonts/NotoSans-Regular.ttf"), fetchFont("/fonts/NotoSans-Bold.ttf")]);
    return { regular: toBase64(r), bold: toBase64(b) };
  } catch {
    return null;
  }
}

export function loadNotoFonts(): Promise<{ regular: string; bold: string } | null> {
  fontCache ??= load();
  return fontCache;
}
