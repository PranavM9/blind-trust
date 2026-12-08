// Procedural-but-hand-shaped PNW terrain, rendered once into offscreen canvases.
import { EDGES, NODES, WORLD_H, WORLD_W, edgePoints, project } from '../data/world';
import type { Pt } from '../types';
import { drawText, textWidth } from './font';
import { P, hexToRgb } from './palette';
import { CITY, HOME, PARK, PASS, TOWN, VOLCANO_BIG, VOLCANO_SMALL, WINDOWS, drawSprite, type Sprite } from './sprites';

type LL = [number, number]; // [lat, lon]

// --- Shapes (lat, lon) -------------------------------------------------------
const SEA: LL[] = [
  [45.5, -126], [45.5, -123.95], [46.3, -124.05], [46.6, -124.06], [47.0, -124.17], [47.5, -124.36],
  [47.9, -124.63], [48.38, -124.72], [48.26, -124.25], [48.15, -123.9], [48.12, -123.45], [48.15, -123.12],
  [48.08, -122.86], [48.12, -122.76], [47.95, -122.62], [47.78, -122.66], [47.62, -122.62], [47.45, -122.6],
  [47.32, -122.7], [47.17, -122.85], [47.06, -122.92], [47.1, -122.76], [47.27, -122.47], [47.4, -122.37],
  [47.55, -122.39], [47.62, -122.36], [47.72, -122.39], [47.82, -122.37], [47.95, -122.24], [48.05, -122.22],
  [48.2, -122.36], [48.38, -122.48], [48.52, -122.5], [48.72, -122.5], [48.78, -122.58], [48.95, -122.78],
  [49.02, -122.86], [49.06, -122.98], [49.12, -123.12], [49.24, -123.24], [49.3, -123.14], [49.37, -123.27],
  [49.52, -123.24], [49.7, -123.15], [49.68, -123.3], [49.47, -123.47], [49.48, -123.9], [49.75, -124.3],
  [50.05, -124.95], [50.6, -125.3], [50.9, -126], [50.9, -128], [45.5, -128],
];
const ISLANDS: LL[][] = [
  // Vancouver Island
  [[48.3, -123.38], [48.42, -123.27], [48.65, -123.4], [48.95, -123.65], [49.18, -123.93], [49.45, -124.38],
    [49.75, -124.95], [50.05, -125.27], [50.6, -125.9], [50.9, -127.2], [50.5, -128.2], [49.9, -127.1],
    [49.3, -126.1], [48.9, -125.3], [48.55, -124.45], [48.38, -123.9]],
  // Whidbey
  [[48.41, -122.66], [48.22, -122.78], [48.02, -122.62], [47.93, -122.44], [47.99, -122.37], [48.17, -122.5], [48.34, -122.52]],
  // Camano
  [[48.25, -122.45], [48.12, -122.43], [48.1, -122.36], [48.24, -122.37]],
  // San Juans
  [[48.7, -123.06], [48.53, -123.15], [48.46, -123.0], [48.56, -122.93], [48.68, -122.98]],
  [[48.68, -122.9], [48.58, -122.98], [48.6, -122.82], [48.7, -122.82]],
  [[48.53, -122.72], [48.45, -122.78], [48.43, -122.65], [48.52, -122.62]],
  // Bainbridge, Vashon
  [[47.72, -122.53], [47.6, -122.49], [47.58, -122.56], [47.68, -122.58]],
  [[47.5, -122.46], [47.36, -122.43], [47.34, -122.52], [47.47, -122.53]],
  // Kitsap shore bulge (keeps the sound narrow west of Seattle)
  [[47.78, -122.62], [47.55, -122.58], [47.45, -122.57], [47.34, -122.68], [47.6, -122.7]],
];
const LAKES: LL[][] = [
  // Lake Washington
  [[47.76, -122.27], [47.62, -122.24], [47.5, -122.21], [47.52, -122.18], [47.64, -122.2], [47.75, -122.24]],
  // Hood Canal (thin fjord)
  [[47.9, -122.6], [47.78, -122.72], [47.6, -122.95], [47.4, -123.13], [47.36, -123.08], [47.45, -122.88],
    [47.42, -122.85], [47.38, -122.98], [47.55, -122.94], [47.75, -122.69], [47.88, -122.58]],
  // Ross Lake
  [[48.99, -121.08], [48.85, -121.03], [48.72, -121.07], [48.72, -121.04], [48.85, -121.0], [48.99, -121.05]],
  // Diablo Lake
  [[48.72, -121.15], [48.7, -121.08], [48.71, -121.07], [48.725, -121.13]],
  // Lake Chelan
  [[48.3, -120.8], [48.1, -120.5], [47.88, -120.1], [47.85, -120.02], [47.86, -120.0], [47.9, -120.08], [48.12, -120.46], [48.32, -120.77]],
  // Baker Lake
  [[48.75, -121.68], [48.65, -121.6], [48.66, -121.58], [48.76, -121.66]],
];
const RIVERS: LL[][] = [
  // Columbia
  [[48.3, -119.4], [48.08, -119.75], [48.03, -119.9], [47.82, -119.98], [47.6, -120.15], [47.42, -120.28],
    [47.2, -120.08], [46.95, -119.98], [46.6, -119.88], [46.25, -119.3]],
  // Skagit
  [[48.68, -121.25], [48.53, -121.43], [48.52, -121.9], [48.48, -122.25], [48.38, -122.45]],
  // Fraser
  [[49.5, -121.4], [49.2, -122.0], [49.18, -122.6], [49.16, -122.95], [49.12, -123.12]],
];

const CASCADE_RIDGE: LL[] = [
  [45.8, -121.7], [46.4, -121.6], [46.9, -121.5], [47.4, -121.33], [47.8, -121.12], [48.3, -121.05],
  [48.7, -120.9], [49.0, -121.05], [49.35, -121.6], [49.75, -122.35], [50.3, -122.95], [51, -123.6],
];
const COAST_RANGE: LL[] = [[49.45, -122.9], [49.9, -123.3], [50.4, -123.7], [51, -124.2]];
const ISLAND_RIDGE: LL[] = [[48.6, -124.2], [49.2, -125.0], [49.8, -125.6], [50.5, -126.4]];

const VOLCANOES: { ll: LL; big: boolean }[] = [
  { ll: [46.853, -121.76], big: true },   // Rainier
  { ll: [48.777, -121.813], big: true },  // Baker
  { ll: [48.112, -121.113], big: false }, // Glacier Peak
  { ll: [47.801, -123.711], big: false }, // Olympus
  { ll: [46.202, -121.49], big: true },   // Adams
  { ll: [46.191, -122.194], big: false }, // St Helens
  { ll: [49.86, -123.0], big: false },    // Garibaldi
];

const REGION_LABELS: { text: string; ll: LL; color: string }[] = [
  { text: 'SALISH SEA', ll: [49.2, -123.62], color: P.shallow },
  { text: 'PACIFIC', ll: [47.3, -124.9], color: P.shallow },
  { text: 'PUGET', ll: [47.38, -122.95], color: P.slate300 },
  { text: 'OLYMPICS', ll: [47.55, -123.85], color: P.white },
  { text: 'CASCADES', ll: [48.32, -121.62], color: P.white },
  { text: 'CANADA', ll: [49.12, -120.6], color: P.slate700 },
  { text: 'U.S.A.', ll: [48.92, -120.55], color: P.slate700 },
];

// --- Helpers ----------------------------------------------------------------
const toXY = (pts: LL[]): Pt[] => pts.map(([la, lo]) => project(la, lo));

function pointInPoly(x: number, y: number, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToPolyline(x: number, y: number, pl: Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < pl.length; i++) {
    const [ax, ay] = pl[i - 1], [bx, by] = pl[i];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number, s: number): number {
  const fx = x / s, fy = y / s;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (x: number, y: number) => vnoise(x, y, 26) * 0.55 + vnoise(x, y, 11) * 0.3 + vnoise(x, y, 4) * 0.15;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

// --- Build ------------------------------------------------------------------
export interface MapLayers {
  base: HTMLCanvasElement;
  labels: HTMLCanvasElement;
  windows: Pt[];
  water: Uint8Array;
}

export function buildMap(): MapLayers {
  const W = WORLD_W, H = WORLD_H;
  const sea = toXY(SEA), islands = ISLANDS.map(toXY), lakes = LAKES.map(toXY);
  const ridge = toXY(CASCADE_RIDGE), coast = toXY(COAST_RANGE), iridge = toXY(ISLAND_RIDGE);
  const [olx, oly] = project(47.78, -123.62);

  const water = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5;
    let w = pointInPoly(px, py, sea) && !islands.some((p) => pointInPoly(px, py, p));
    if (!w) w = lakes.some((p) => pointInPoly(px, py, p));
    water[y * W + x] = w ? 1 : 0;
  }
  // rivers
  for (const r of RIVERS.map(toXY)) {
    for (let i = 1; i < r.length; i++) {
      const [ax, ay] = r[i - 1], [bx, by] = r[i];
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
      for (let k = 0; k <= n; k++) {
        const x = Math.round(ax + ((bx - ax) * k) / n), y = Math.round(ay + ((by - ay) * k) / n);
        if (x >= 0 && y >= 0 && x < W && y < H) water[y * W + x] = 2;
      }
    }
  }

  const elev = new Float32Array(W * H);
  const img = new ImageData(W, H);
  const put = (x: number, y: number, hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    const i = (y * W + x) * 4;
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
  };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = fbm(x, y);
    const wx = x + (vnoise(x, y, 30) - 0.5) * 34, wy = y + (vnoise(y + 99, x, 30) - 0.5) * 24;
    const dc = distToPolyline(wx, wy, ridge) * (0.8 + vnoise(x, y, 40) * 0.5);
    const db = distToPolyline(wx, wy, coast);
    const di = distToPolyline(x, y, iridge);
    const dol = Math.hypot((x - olx) / 48, (y - oly) / 34);
    let e = Math.max(
      Math.max(0, 1 - dc / 50) ** 1.1,
      Math.max(0, 1 - db / 40) ** 0.9 * 0.95,
      Math.max(0, 1 - di / 30) * 0.7,
      Math.max(0, 1 - dol) ** 0.8 * 0.95,
    );
    e = e * (0.5 + 0.85 * n) - 0.06;
    elev[y * W + x] = e;
    const wt = water[y * W + x];
    if (wt) {
      let nearLand = false;
      for (let oy = -2; oy <= 2 && !nearLand; oy++) for (let ox = -2; ox <= 2; ox++) {
        const xx = x + ox, yy = y + oy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && !water[yy * W + xx] && Math.abs(ox) + Math.abs(oy) <= 2) { nearLand = true; break; }
      }
      const deep = !nearLand && wt === 1 && vnoise(x, y, 9) > 0.62;
      put(x, y, wt === 2 ? P.shallow : nearLand ? P.shallow : deep ? P.deep : P.water);
      continue;
    }
    // East of the crest is the dry, snowy rain shadow.
    const ridgeX = ridgeXAt(ridge, y);
    const east = x > ridgeX + 14 + n * 14;
    const b = bayer(x, y);
    let c: string;
    if (e > 0.78) c = P.snow;
    else if (e > 0.64) c = (e - 0.64) / 0.14 > b ? P.snow : P.slate300;
    else if (e > 0.52) c = (e - 0.52) / 0.12 > b ? P.slate500 : P.pine900;
    else if (e > 0.32) c = n > 0.5 ? P.pine900 : P.pine700;
    else if (east) {
      // Rain shadow in winter: snow-dusted sagebrush steppe and low hills.
      const hill = vnoise(x, y, 16);
      const h = hash(x, y);
      c = hill > 0.62 ? ((hill - 0.62) * 4 > b ? P.fog : P.snow) : P.snow;
      if (hill < 0.4) c = b < 0.5 ? P.fog : P.snow;
      if (h > 0.9) c = P.sage;
      else if (h > 0.84) c = P.steppe;
      if (e > 0.2 && n > 0.5 && h > 0.5) c = P.pine700;
    } else {
      c = n > 0.6 ? P.pine700 : n > 0.42 ? P.pine500 : n > 0.3 ? P.moss : P.sage;
    }
    put(x, y, c);
  }

  const base = document.createElement('canvas');
  base.width = W;
  base.height = H;
  const ctx = base.getContext('2d')!;
  ctx.putImageData(img, 0, 0);

  // Scattered trees & peaks, painted back to front.
  const features: { y: number; draw: () => void }[] = [];
  for (let gy = 0; gy < H; gy += 4) for (let gx = 0; gx < W; gx += 4) {
    const x = gx + Math.floor(hash(gx, gy) * 4), y = gy + Math.floor(hash(gy, gx) * 4);
    if (x >= W || y >= H || water[y * W + x]) continue;
    const e = elev[y * W + x];
    const ridgeX = ridgeXAt(ridge, y);
    const east = x > ridgeX + 18;
    const dense = e > 0.22 && e < 0.62;
    const lowWest = !east && e <= 0.22 && hash(x + 7, y) > 0.55;
    if ((dense && hash(x, y + 3) > 0.25) || lowWest) {
      const snowy = e > 0.4;
      features.push({ y, draw: () => tree(ctx, x, y, snowy) });
    }
  }
  for (let gy = 0; gy < H; gy += 6) for (let gx = 0; gx < W; gx += 7) {
    const x = gx + Math.floor(hash(gx + 1, gy) * 5), y = gy + Math.floor(hash(gy + 1, gx) * 4);
    if (x >= W || y >= H || water[y * W + x]) continue;
    const e = elev[y * W + x];
    if (e > 0.5 && hash(x, y) > 0.3) features.push({ y: y + 1, draw: () => peak(ctx, x, y, e > 0.7) });
  }
  for (const v of VOLCANOES) {
    const [x, y] = project(...v.ll);
    const sp = v.big ? VOLCANO_BIG : VOLCANO_SMALL;
    features.push({ y: y + 50, draw: () => drawSprite(ctx, sp, Math.round(x - sp.w / 2), Math.round(y - sp.h + 2)) });
  }
  features.sort((a, b) => a.y - b.y).forEach((f) => f.draw());

  // Border (49th parallel), dashed, over land only.
  const [, by] = project(49.0, -122);
  for (let x = 0; x < W; x++) {
    const y = Math.round(by);
    if (water[y * W + x] || x < project(49, -123.08)[0]) continue;
    if (x % 4 < 2) { ctx.fillStyle = P.ink; ctx.fillRect(x, y, 1, 1); }
    else { ctx.fillStyle = P.snow; ctx.fillRect(x, y, 1, 1); }
  }

  // Roads: dark casing, then light core. Ferries dashed.
  const roads = EDGES.filter((e) => !e.ferry).map((e) => rasterize(edgePoints(e)));
  for (const r of roads) for (const [x, y] of r) { ctx.fillStyle = P.asphalt; ctx.fillRect(x - 1, y - 1, 3, 3); }
  for (const r of roads) for (const [x, y] of r) { ctx.fillStyle = P.road; ctx.fillRect(x, y, 1, 1); }
  for (const e of EDGES.filter((e) => e.ferry)) {
    rasterize(edgePoints(e)).forEach(([x, y], i) => {
      if (i % 3 !== 2) { ctx.fillStyle = P.white; ctx.fillRect(x, y, 1, 1); }
    });
  }

  // Towns
  const windows: Pt[] = [];
  for (const n of NODES) {
    const sp: Sprite | null =
      n.type === 'home' ? HOME : n.type === 'city' ? CITY : n.type === 'town' ? TOWN : n.type === 'pass' ? PASS : n.type === 'park' ? PARK : null;
    if (!sp) continue;
    const ox = Math.round(n.x - sp.w / 2), oy = Math.round(n.y - sp.h + 1);
    drawSprite(ctx, sp, ox, oy);
    const key = sp === CITY ? 'CITY' : sp === TOWN ? 'TOWN' : sp === HOME ? 'HOME' : '';
    for (const [wx, wy] of WINDOWS[key] ?? []) windows.push([ox + wx, oy + wy]);
  }

  // Labels (separate layer so they stay readable over the night tint)
  const labels = document.createElement('canvas');
  labels.width = W;
  labels.height = H;
  const lctx = labels.getContext('2d')!;
  for (const r of REGION_LABELS) {
    const [x, y] = project(...r.ll);
    const tw = textWidth(r.text);
    if (r.color !== P.slate700) drawText(lctx, r.text, Math.round(x - tw / 2) + 1, Math.round(y) + 1, P.ink);
    drawText(lctx, r.text, Math.round(x - tw / 2), Math.round(y), r.color);
  }
  placeLabels(lctx);

  return { base, labels, windows, water };
}

function ridgeXAt(ridge: Pt[], y: number): number {
  for (let i = 1; i < ridge.length; i++) {
    const [ax, ay] = ridge[i - 1], [bx, by] = ridge[i];
    if ((y >= by && y <= ay) || (y >= ay && y <= by)) {
      const t = (y - ay) / (by - ay || 1);
      return ax + (bx - ax) * t;
    }
  }
  return ridge[0][0];
}

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, snowy: boolean) {
  ctx.fillStyle = snowy ? P.snow : P.pine500;
  ctx.fillRect(x, y - 2, 1, 1);
  ctx.fillStyle = P.pine900;
  ctx.fillRect(x - 1, y - 1, 3, 1);
  ctx.fillStyle = P.pine700;
  ctx.fillRect(x - 1, y - 1, 1, 1);
  ctx.fillStyle = P.ink;
  ctx.fillRect(x, y, 1, 1);
}

function peak(ctx: CanvasRenderingContext2D, x: number, y: number, snowy: boolean) {
  // 7x4 mountain: light west face, shaded east face, snow cap.
  const rows = snowy
    ? ['...s...', '..sss..', '.lsflm.', 'lllmmmd']
    : ['...l...', '..llm..', '.llmmd.', 'llmmmdd'];
  const map: Record<string, string> = { s: P.snow, f: P.fog, l: P.slate300, m: P.slate500, d: P.slate700 };
  rows.forEach((r, j) => {
    for (let i = 0; i < 7; i++) {
      const ch = r[i];
      if (ch === '.') continue;
      ctx.fillStyle = map[ch];
      ctx.fillRect(x - 3 + i, y - 3 + j, 1, 1);
    }
  });
}

/** Integer pixels along a polyline (no duplicates). */
export function rasterize(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  let last = '';
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 1.5));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(ax + ((bx - ax) * k) / n), y = Math.round(ay + ((by - ay) * k) / n);
      const key = x + ',' + y;
      if (key !== last) { out.push([x, y]); last = key; }
    }
  }
  return out;
}

function placeLabels(ctx: CanvasRenderingContext2D) {
  const placed: [number, number, number, number][] = [];
  const overlaps = (r: [number, number, number, number]) =>
    placed.some(([x, y, w, h]) => r[0] < x + w + 1 && r[0] + r[2] + 1 > x && r[1] < y + h + 1 && r[1] + r[3] + 1 > y);
  const order = [...NODES].sort((a, b) => rank(a.type) - rank(b.type));
  for (const n of order) {
    if (n.hideLabel) continue;
    const text = n.name.toUpperCase();
    const w = textWidth(text), h = 5;
    const sides = [n.label ?? 'r', 'r', 'l', 't', 'b'];
    for (const side of sides) {
      const r: [number, number, number, number] =
        side === 'r' ? [n.x + 5, n.y - 4, w, h]
        : side === 'l' ? [n.x - 5 - w, n.y - 4, w, h]
        : side === 't' ? [n.x - Math.floor(w / 2), n.y - 13, w, h]
        : [n.x - Math.floor(w / 2), n.y + 4, w, h];
      if (overlaps(r)) continue;
      placed.push(r);
      const major = n.type === 'city' || n.type === 'home';
      drawText(ctx, text, r[0], r[1], major ? P.white : P.snow, P.ink);
      break;
    }
  }
}
const rank = (t: string) => ({ home: 0, city: 1, town: 2, park: 3, pass: 4, junction: 5 } as Record<string, number>)[t] ?? 9;
