import { CONTENT_CENTER, EDGE_BY_ID, NODE_BY_ID, WORLD_H, WORLD_W, edgePoints } from '../data/world';
import { Polyline } from '../sim/polyline';
import type { Pt } from '../types';
import { drawText, textWidth } from './font';
import { buildMap, rasterize, type MapLayers } from './map';
import { P } from './palette';
import { BARRICADE, BUBBLE, CAR, CAR_BOB, EMPTY_LOT, ICONS, drawSprite } from './sprites';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export interface Reveal { edgeId: string; range: [number, number]; at: Pt; born: number }
export interface Lot { at: Pt; born: number }

export class MapRenderer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private layers: MapLayers;
  private nightPatterns: (CanvasPattern | null)[] = [];
  scale = 2;
  viewX = 0;
  viewY = 0;
  viewW = 0;
  viewH = 0;

  // Dynamic state, set by the player.
  car: { x: number; y: number; flip: boolean; moving: boolean } = { x: 0, y: 0, flip: false, moving: false };
  showCar = true;
  planned: Pt[][] = [];
  trail: Pt[][] = [];
  reveals: Reveal[] = [];
  lots: Lot[] = [];
  bubble: { icon: string; until: number } | null = null;
  darkness = 0; // 0..1
  stopLabel: { text: string; until: number } | null = null;
  highlightHome = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.layers = buildMap();
    for (let lvl = 0; lvl <= 16; lvl++) {
      const c = document.createElement('canvas');
      c.width = c.height = 4;
      const cx = c.getContext('2d')!;
      cx.fillStyle = P.night;
      for (let i = 0; i < 16; i++) if (BAYER[i] < lvl) cx.fillRect(i % 4, Math.floor(i / 4), 1, 1);
      this.nightPatterns.push(this.ctx.createPattern(c, 'repeat'));
    }
    const home = NODE_BY_ID.uw;
    this.car = { x: home.x, y: home.y, flip: false, moving: false };
  }

  resize(cssW: number, cssH: number): void {
    const dpr = window.devicePixelRatio || 1;
    // Integer scale in device pixels, so every map pixel is a crisp block.
    const devW = Math.floor(cssW * dpr), devH = Math.floor(cssH * dpr);
    const s = Math.max(1, Math.floor(Math.min(devW / 400, devH / 290)));
    this.scale = s;
    this.canvas.width = devW;
    this.canvas.height = devH;
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.viewW = devW / s;
    this.viewH = devH / s;
    const [cx, cy] = CONTENT_CENTER;
    this.viewX = Math.round(Math.max(0, Math.min(WORLD_W - this.viewW, cx - this.viewW / 2)));
    this.viewY = Math.round(Math.max(0, Math.min(WORLD_H - this.viewH, cy - this.viewH / 2)));
    if (this.viewW > WORLD_W) this.viewX = Math.round((WORLD_W - this.viewW) / 2);
    if (this.viewH > WORLD_H) this.viewY = Math.round((WORLD_H - this.viewH) / 2);
  }

  /** World pixel -> CSS pixel relative to the canvas. */
  toScreen(x: number, y: number): Pt {
    const dpr = window.devicePixelRatio || 1;
    return [((x - this.viewX) * this.scale) / dpr, ((y - this.viewY) * this.scale) / dpr];
  }

  carRect(): DOMRect {
    const r = this.canvas.getBoundingClientRect();
    const [sx, sy] = this.toScreen(this.car.x - 9, this.car.y - 12);
    const [ex, ey] = this.toScreen(this.car.x + 9, this.car.y + 4);
    return new DOMRect(r.left + sx, r.top + sy, ex - sx, ey - sy);
  }

  draw(now: number): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = P.deep;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(this.scale, 0, 0, this.scale, -this.viewX * this.scale, -this.viewY * this.scale);

    ctx.drawImage(this.layers.base, 0, 0);

    // Night: ordered-dither tint + lit windows.
    const lvl = Math.round(Math.max(0, Math.min(1, this.darkness)) * 9);
    if (lvl > 0) {
      ctx.fillStyle = this.nightPatterns[lvl]!;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      if (lvl >= 4) {
        ctx.fillStyle = P.amber;
        for (const [x, y] of this.layers.windows) ctx.fillRect(x, y, 1, 1);
      }
    }

    // Revealed closures (only after the car finds them).
    for (const r of this.reveals) this.drawReveal(r, now);

    ctx.drawImage(this.layers.labels, 0, 0);
    for (const r of this.reveals) this.drawGate(r, now);

    // Planned route: dotted. Actual drive: solid amber.
    this.drawPlanned(now);
    for (const seg of this.trail) this.drawTrail(seg);

    for (const l of this.lots) {
      const t = Math.min(1, (now - l.born) / 400);
      const [x, y] = l.at;
      drawSprite(ctx, EMPTY_LOT, x - 5, y - 3);
      if (t > 0.3) drawText(ctx, '???', x - 5, y - 10 - Math.round((1 - t) * 4), P.white, P.ink);
    }

    if (this.highlightHome) {
      const h = NODE_BY_ID.uw;
      const pulse = Math.floor(now / 350) % 2;
      ctx.fillStyle = P.amber;
      const r = 9 + pulse;
      for (const [dx, dy] of [[-r, -r], [r - 2, -r], [-r, r - 2], [r - 2, r - 2]]) ctx.fillRect(h.x + dx, h.y - 3 + dy, 3, 1), ctx.fillRect(h.x + dx + (dx < 0 ? 0 : 2), h.y - 3 + dy + (dy < 0 ? 0 : -2), 1, 3);
    }

    if (this.showCar) this.drawCar(now);

    if (this.stopLabel && now < this.stopLabel.until) {
      const t = this.stopLabel.text.toUpperCase();
      const w = textWidth(t);
      drawText(ctx, t, Math.round(this.car.x - w / 2), Math.round(this.car.y + 5), P.amber, P.ink);
    }
  }

  private drawCar(now: number) {
    const ctx = this.ctx;
    const bob = this.car.moving ? Math.floor(now / 110) % 2 === 0 : Math.floor(now / 600) % 2 === 0;
    const sp = bob ? CAR_BOB : CAR;
    const x = Math.round(this.car.x - 7), y = Math.round(this.car.y - 7);
    // shadow
    ctx.fillStyle = P.ink;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x + 2, y + 8, 10, 1);
    ctx.globalAlpha = 1;
    drawSprite(ctx, sp, x, y, this.car.flip);
    if (this.bubble && now < this.bubble.until) {
      const bx = Math.round(this.car.x - 5), by = Math.round(this.car.y - 21 - (Math.floor(now / 300) % 2));
      drawSprite(ctx, BUBBLE, bx, by);
      const icon = ICONS[this.bubble.icon] ?? ICONS.question;
      drawSprite(ctx, icon, bx + 2, by + 1);
    }
  }

  private drawPlanned(now: number) {
    const ctx = this.ctx;
    // Marching 2px dots along the AI's route.
    const march = Math.floor(now / 140) % 5;
    for (const seg of this.planned) {
      const px = rasterize(seg);
      px.forEach(([x, y], i) => {
        if ((i + 5 - march) % 5 !== 0) return;
        ctx.fillStyle = P.ink;
        ctx.fillRect(x - 1, y - 1, 4, 4);
        ctx.fillStyle = P.white;
        ctx.fillRect(x, y, 2, 2);
      });
    }
  }

  private drawTrail(seg: Pt[]) {
    const ctx = this.ctx;
    const px = rasterize(seg);
    ctx.fillStyle = P.ink;
    for (const [x, y] of px) ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = P.amber;
    for (const [x, y] of px) ctx.fillRect(x, y, 1, 1);
  }

  private drawReveal(r: Reveal, now: number) {
    const ctx = this.ctx;
    const e = EDGE_BY_ID[r.edgeId];
    const line = new Polyline(edgePoints(e));
    const pts = rasterize(line.slice(r.range[0], r.range[1]));
    const shown = Math.min(pts.length, Math.floor(((now - r.born) / 900) * pts.length) + 1);
    for (let i = 0; i < shown; i++) {
      const [x, y] = pts[i];
      ctx.fillStyle = P.ink;
      ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = i % 4 < 2 ? P.accent : P.white;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  private drawGate(r: Reveal, now: number) {
    const ctx = this.ctx;
    // Barricade drops in at the gate.
    const t = Math.min(1, (now - r.born) / 350);
    const drop = Math.round((1 - t) * -10);
    const [gx, gy] = r.at;
    drawSprite(ctx, BARRICADE, Math.round(gx - 5), Math.round(gy - 9 + drop));
    if (t >= 1) {
      const label = 'CLOSED';
      drawText(ctx, label, Math.round(gx - textWidth(label) / 2), Math.round(gy - 16), P.accent, P.ink);
    }
  }
}
