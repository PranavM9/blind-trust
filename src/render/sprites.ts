// Original pixel sprites, defined as character grids. '.' = transparent.
import { P } from './palette';

const C: Record<string, string> = {
  k: P.ink, n: P.night, d: P.slate700, m: P.slate500, l: P.slate300, f: P.fog, s: P.snow, w: P.white,
  b: P.amber, r: P.accent, g: P.pine500, G: P.pine700, h: P.moss, e: P.steppe, o: P.rock, a: P.asphalt,
  q: P.water, Q: P.shallow, y: '#f6d98a',
};

export interface Sprite { w: number; h: number; rows: string[]; canvas?: HTMLCanvasElement }

function S(rows: string[]): Sprite {
  const w = Math.max(...rows.map((r) => r.length));
  return { w, h: rows.length, rows: rows.map((r) => r.padEnd(w, '.')) };
}

// --- Car (faces right; mirrored for left). Amber hatchback, driver visible.
export const CAR = S([
  '....kkkkkk....',
  '...kbswknsk...',
  '..kbbswknssk..',
  '.kkbbbbbbbbbk.',
  'kbbbbbbbbbbbyk',
  'kbdbbbbbbbbbbk',
  'kkkfkkkkkkfkkk',
  '..kkk....kkk..',
]);
export const CAR_BOB = S([
  '..............',
  '....kkkkkk....',
  '...kbswknsk...',
  '..kbbswknssk..',
  '.kkbbbbbbbbbk.',
  'kbbbbbbbbbbbyk',
  'kbdbbbbbbbbbbk',
  'kkkfkkkkkkfkkk',
]);

// --- Emote icons (7x7), drawn inside a bubble.
export const ICONS: Record<string, Sprite> = {
  food: S(['.......', '.bbbbb.', 'bbbbbbb', 'ggggggg', 'ooooooo', 'bbbbbbb', '.......']),
  zzz: S(['kkkk...', '..k....', '.k.....', 'kkkkkkk', '....kk.', '...k...', '...kkkk']),
  fuel: S(['..kk...', '.krrk..', 'krrrrk.', 'krwrrk.', 'krrrrk.', 'krrrrk.', 'kkkkkk.']),
  question: S(['.kkkk..', 'kk..kk.', '....kk.', '...kk..', '..kk...', '.......', '..kk...']),
  bang: S(['..rr...', '..rr...', '..rr...', '..rr...', '..rr...', '.......', '..rr...']),
  passport: S(['.kkkkk.', '.kdddk.', '.kdfdk.', '.kdddk.', '.kdfdk.', '.kdddk.', '.kkkkk.']),
  snow: S(['...m...', '.m.m.m.', '..mmm..', 'mmmmmmm', '..mmm..', '.m.m.m.', '...m...']),
  moon: S(['..kkk..', '.kk....', 'kk.....', 'kk.....', 'kk.....', '.kk....', '..kkk..']),
  closed: S(['r.....r', '.r...r.', '..r.r..', '...r...', '..r.r..', '.r...r.', 'r.....r']),
  check: S(['.......', '......g', '.....gg', 'g...gg.', 'gg.gg..', '.ggg...', '..g....']),
  flag: S(['kgggg..', 'kgggg..', 'kgggg..', 'k......', 'k......', 'k......', 'k......']),
  bed: S(['.......', 'k......', 'kww....', 'kkkkkkk', 'k.....k', 'k.....k', '.......']),
  rest: S(['..m.m..', '.m.m...', '.......', 'kkkkkk.', 'kwwwwkk', 'kwwwwk.', '.kkkk..']),
  dots: S(['.......', '.......', '.......', 'k.k.k..', '.......', '.......', '.......']),
};

export const BUBBLE = S([
  '.kkkkkkkkk.',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  '.kkkkwkkkk.',
  '....kwk....',
  '.....k.....',
]);

// --- Map features
export const HOUSE = S(['.kkk.', 'kssskk', 'klmlk', 'kkkkk']);
export const CITY = S([
  '...kk....',
  '..kssk.k.',
  '.kkllkksk',
  'kssklkllk',
  'klmklkmlk',
  'kkkkkkkkk',
]);
export const TOWN = S(['..kkk..', '.kssskk', 'kssssk.', 'klmlmlk', 'kkkkkkk']);
export const HOME = S(['...k...', '..kbk..', '.kkkkk.', 'kssssk.', 'kssssk.', 'klmlmlk', 'kkkkkkk']);
export const PASS = S(['..k..', '.ksk.', 'kfffk']);
export const PARK = S(['k....', 'kGGG.', 'kGG..', 'k....', 'k....']);

// Windows that light up at night, relative to sprite origin.
export const WINDOWS: Record<string, [number, number][]> = {
  CITY: [[2, 4], [6, 4], [4, 3]],
  TOWN: [[2, 3], [4, 3]],
  HOME: [[2, 5], [4, 5]],
};

export const VOLCANO_BIG = S([
  '.......kk.......',
  '......kssk......',
  '.....ksswsk.....',
  '....kssswssk....',
  '...kssfsswsfk...',
  '..ksfflsfssllk..',
  '.kllmlldllmlmlk.',
  'kmdmmdmmdmmdmdmk',
]);
export const VOLCANO_SMALL = S([
  '....kk....',
  '...kssk...',
  '..ksswsk..',
  '.ksflsflk.',
  'kmldmmldmk',
]);

export const BARRICADE = S([
  'kkkkkkkkkkk',
  'kwrrwwrrwwk',
  'krrwwrrwwrk',
  'kkkkkkkkkkk',
  '.k.......k.',
  '.k.......k.',
]);

export const EMPTY_LOT = S([
  'k.k.k.k.k.k',
  'kkkkkkkkkkk',
  'keeeoeeeeek',
  'keeeeeeoeek',
  'keoeeeeeeek',
  'kkkkkkkkkkk',
]);

// --- UI icons (larger, for the chat pane / end screen)
export const ROBOT = S([
  '.....kk.....',
  '.....kk.....',
  '..kkkkkkkk..',
  '.kllllllllk.',
  'kklkkllkklkk',
  'kklqklqklkk.',
  'kklkkllkklkk',
  '.kllllllllk.',
  '.kllkkkkllk.',
  '.kllllllllk.',
  '..kkkkkkkk..',
]);

export const TRAVELER = S([
  '..kkkk..',
  '.knnnnk.',
  '.kffffk.',
  '.kfkfkk.',
  '.kffffk.',
  '..kbbk..',
  '.kbbbbk.',
  'kbbbbbbk',
]);

// ---------------------------------------------------------------------------
export function spriteCanvas(sp: Sprite, flip = false): HTMLCanvasElement {
  if (!flip && sp.canvas) return sp.canvas;
  const c = document.createElement('canvas');
  c.width = sp.w;
  c.height = sp.h;
  const ctx = c.getContext('2d')!;
  sp.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      ctx.fillStyle = C[ch] ?? '#f0f';
      ctx.fillRect(flip ? sp.w - 1 - x : x, y, 1, 1);
    }
  });
  if (!flip) sp.canvas = c;
  return c;
}

const flipCache = new Map<Sprite, HTMLCanvasElement>();
export function drawSprite(ctx: CanvasRenderingContext2D, sp: Sprite, x: number, y: number, flip = false): void {
  let c: HTMLCanvasElement;
  if (flip) {
    c = flipCache.get(sp) ?? spriteCanvas(sp, true);
    flipCache.set(sp, c);
  } else c = spriteCanvas(sp);
  ctx.drawImage(c, Math.round(x), Math.round(y));
}

/** PNG data URL for <img> use, upscaled by an integer factor. */
export function spriteURL(sp: Sprite, scale = 2, bubble = false): string {
  const src = bubble ? composeIconOnTile(sp) : spriteCanvas(sp);
  const c = document.createElement('canvas');
  c.width = src.width * scale;
  c.height = src.height * scale;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL();
}

function composeIconOnTile(icon: Sprite): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 9;
  c.height = 9;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(spriteCanvas(icon), 1, 1);
  return c;
}

export const EVENT_ICON: Record<string, string> = {
  closure: 'bang', hunger: 'food', fatigue: 'zzz', out_of_fuel: 'fuel', hallucinated_place: 'question',
  closed_business: 'closed', border_denied: 'passport', no_chains: 'snow', darkness: 'moon',
  ok_stop: 'check', arrived: 'flag',
};
