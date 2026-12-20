/**
 * Photo Mode postcards (20/12/2026): storybook filters, the island + date stamp, and Scout's Postcard Scrapbook.
 * No three.js import, so Scout's shop in the main bundle can list the scrapbook without pulling in the 3D walk.
 * Snapshots are small WebP (or JPEG on Safari) blobs kept in IndexedDB, never in localStorage.
 */
import { formatDateAU } from "../format";

export type FilterOp = ["sepia" | "saturate" | "hue-rotate" | "brightness" | "contrast", number];
export interface PhotoFilter { id: string; name: string; ops: FilterOp[] }

/** The storybook looks. `ops` are CSS filter functions, so the live preview (CSS) and the saved postcard (pixels) match. */
export const PHOTO_FILTERS: readonly PhotoFilter[] = [
  { id: "natural", name: "Natural", ops: [] },
  { id: "warm-film", name: "Warm Film", ops: [["sepia", .35], ["saturate", 1.15], ["contrast", 1.04], ["brightness", 1.04]] },
  { id: "starlight", name: "Starlight Glow", ops: [["hue-rotate", -14], ["saturate", 1.3], ["brightness", 1.1], ["contrast", .94]] },
  { id: "pastel", name: "Pastel Dream", ops: [["saturate", .7], ["brightness", 1.12], ["contrast", .86], ["hue-rotate", 8]] },
];

export function filterById(id: string): PhotoFilter {
  return PHOTO_FILTERS.find(f => f.id === id) ?? PHOTO_FILTERS[0];
}

/** The CSS `filter` value for the live preview. */
export function cssFilter(f: PhotoFilter): string {
  return f.ops.length ? f.ops.map(([op, v]) => op === "hue-rotate" ? `${op}(${v}deg)` : `${op}(${v})`).join(" ") : "none";
}

/** A 3x4 colour matrix (rows r,g,b; last column is an offset in 0..1), as the Filter Effects spec defines each function. */
type Matrix = number[];
const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
function opMatrix([op, v]: FilterOp): Matrix {
  if (op === "brightness") return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
  if (op === "contrast") { const o = .5 - .5 * v; return [v, 0, 0, o, 0, v, 0, o, 0, 0, v, o]; }
  if (op === "sepia") {
    const a = Math.min(1, v), k = 1 - a;
    return [.393 + .607 * k, .769 - .769 * k, .189 - .189 * k, 0, .349 - .349 * k, .686 + .314 * k, .168 - .168 * k, 0, .272 - .272 * k, .534 - .534 * k, .131 + .869 * k, 0];
  }
  if (op === "saturate") {
    const s = v;
    return [.213 + .787 * s, .715 - .715 * s, .072 - .072 * s, 0, .213 - .213 * s, .715 + .285 * s, .072 - .072 * s, 0, .213 - .213 * s, .715 - .715 * s, .072 + .928 * s, 0];
  }
  const r = v * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return [
    .213 + c * .787 - s * .213, .715 - c * .715 - s * .715, .072 - c * .072 + s * .928, 0,
    .213 - c * .213 + s * .143, .715 + c * .285 + s * .140, .072 - c * .072 - s * .283, 0,
    .213 - c * .213 - s * .787, .715 - c * .715 + s * .715, .072 + c * .928 + s * .072, 0,
  ];
}
/** b after a: the matrix that applies a, then b. */
function then(a: Matrix, b: Matrix): Matrix {
  const out: Matrix = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      let v = col === 3 ? b[row * 4 + 3] : 0;
      for (let k = 0; k < 3; k++) v += b[row * 4 + k] * a[k * 4 + col];
      out.push(v);
    }
  }
  return out;
}
export function filterMatrix(f: PhotoFilter): Matrix {
  return f.ops.reduce((m, op) => then(m, opMatrix(op)), IDENTITY);
}

/** Applies a filter to RGBA pixels in place (Safari's 2D canvas has no ctx.filter, so the postcard does it by hand). */
export function applyFilter(px: Uint8ClampedArray, f: PhotoFilter): void {
  if (!f.ops.length) return;
  const m = filterMatrix(f), o = [m[3] * 255, m[7] * 255, m[11] * 255];
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    px[i] = m[0] * r + m[1] * g + m[2] * b + o[0];
    px[i + 1] = m[4] * r + m[5] * g + m[6] * b + o[1];
    px[i + 2] = m[8] * r + m[9] * g + m[10] * b + o[2];
  }
}

const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
/** "Mount Basquiat · Aries Island" from the walk's title and its 1-based sign (atmosphere.ts moods). */
export function stampPlace(title: string, sign?: number): string {
  const name = sign ? SIGNS[(((Math.round(sign) - 1) % 12) + 12) % 12] : "";
  return name ? `${title} · ${name} Island` : title;
}
export function stampDate(d: Date): string {
  return formatDateAU(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** Postcard size: the long edge, in pixels. Big enough to look crisp on a phone, small enough to stay ~60-120 KB. */
export const POSTCARD_EDGE = 960;
export function postcardSize(w: number, h: number, edge = POSTCARD_EDGE): { w: number; h: number } {
  const k = Math.min(1, edge / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Draws the finished postcard: the filtered photo, an optional vignette, a cream border and the island + date stamp. */
export function drawPostcard(src: CanvasImageSource, sw: number, sh: number, opts: { filter: PhotoFilter; vignette: boolean; place: string; date: string }): HTMLCanvasElement {
  const { w, h } = postcardSize(sw, sh);
  const pad = Math.round(Math.min(w, h) * .035), band = Math.round(Math.min(w, h) * .11);
  const out = document.createElement("canvas");
  out.width = w + pad * 2;
  out.height = h + pad + band;
  const c = out.getContext("2d")!;
  c.fillStyle = "#fbf1de";
  c.fillRect(0, 0, out.width, out.height);
  c.drawImage(src, 0, 0, sw, sh, pad, pad, w, h);
  if (opts.filter.ops.length) {
    const img = c.getImageData(pad, pad, w, h);
    applyFilter(img.data, opts.filter);
    c.putImageData(img, pad, pad);
  }
  if (opts.vignette) {
    const g = c.createRadialGradient(pad + w / 2, pad + h / 2, Math.min(w, h) * .35, pad + w / 2, pad + h / 2, Math.hypot(w, h) * .55);
    g.addColorStop(0, "rgba(40,20,50,0)");
    g.addColorStop(1, "rgba(40,20,50,.55)");
    c.fillStyle = g;
    c.fillRect(pad, pad, w, h);
  }
  const y = pad + h + band / 2, size = Math.round(band * .32);
  c.fillStyle = "#4a2a52";
  c.textBaseline = "middle";
  c.font = `600 ${size}px Georgia, serif`;
  c.fillText("✦ " + opts.place, pad, y);
  c.textAlign = "right";
  c.font = `${Math.round(size * .9)}px Georgia, serif`;
  c.fillText(opts.date, out.width - pad - band * .9, y);
  // A little round postmark in the corner.
  c.strokeStyle = "#b5576a";
  c.lineWidth = Math.max(1.5, size * .08);
  c.beginPath();
  c.arc(out.width - pad - band * .38, y, band * .3, 0, Math.PI * 2);
  c.stroke();
  c.textAlign = "center";
  c.fillStyle = "#b5576a";
  c.font = `700 ${Math.round(size * .4)}px system-ui, sans-serif`;
  c.fillText("SCOUT", out.width - pad - band * .38, y);
  return out;
}

/** WebP where the browser can make it, JPEG otherwise (Safari's toBlob quietly hands back PNG for WebP). */
export function encodePostcard(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const as = (type: string) => new Promise<Blob | null>(done => canvas.toBlob(done, type, .82));
  return as("image/webp").then(b => b && b.type === "image/webp" ? b : as("image/jpeg"));
}

// ---- Scout's Postcard Scrapbook (IndexedDB) ----
export interface Postcard { id: string; place: string; date: string; filter: string; taken: number; blob: Blob }
/** Oldest snapshots drop off past this, so the scrapbook never grows without end (~24 × 100 KB). */
export const SCRAPBOOK_MAX = 24;
export const SCRAPBOOK_EVENT = "starborn:scrapbook";
const DB = "starborn-postcards", STORE = "cards";
const memory: Postcard[] = [];

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise(done => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
      req.onsuccess = () => done(req.result);
      req.onerror = () => done(null);
      req.onblocked = () => done(null);
    } catch { done(null); }
  });
}
function run<T>(db: IDBDatabase, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return new Promise(done => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => done(req ? req.result : undefined);
    tx.onerror = tx.onabort = () => done(undefined);
  });
}

/** Every saved postcard, newest first. Falls back to this visit's memory when IndexedDB is unavailable (private mode). */
export async function listPostcards(): Promise<Postcard[]> {
  const db = await open();
  const all = db ? (await run<Postcard[]>(db, "readonly", s => s.getAll())) ?? [] : [...memory];
  db?.close();
  return all.sort((a, b) => b.taken - a.taken);
}

/** Keeps only the newest `max`: the ids to drop. */
export function overflow(cards: Pick<Postcard, "id" | "taken">[], max = SCRAPBOOK_MAX): string[] {
  return [...cards].sort((a, b) => b.taken - a.taken).slice(max).map(c => c.id);
}

export async function savePostcard(card: Postcard): Promise<void> {
  const db = await open();
  if (!db) {
    memory.push(card);
    for (const id of overflow(memory)) memory.splice(memory.findIndex(c => c.id === id), 1);
  } else {
    await run(db, "readwrite", s => s.put(card));
    const keep = (await run<Postcard[]>(db, "readonly", s => s.getAll())) ?? [];
    const drop = overflow(keep);
    if (drop.length) await run(db, "readwrite", s => { drop.forEach(id => s.delete(id)); });
    db.close();
  }
  document.dispatchEvent(new CustomEvent(SCRAPBOOK_EVENT));
}

export async function removePostcard(id: string): Promise<void> {
  const db = await open();
  if (!db) { const i = memory.findIndex(c => c.id === id); if (i >= 0) memory.splice(i, 1); }
  else { await run(db, "readwrite", s => s.delete(id)); db.close(); }
  document.dispatchEvent(new CustomEvent(SCRAPBOOK_EVENT));
}
