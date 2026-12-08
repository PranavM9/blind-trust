// Hand-made 3x5 pixel font for map labels, drawn at the map's native resolution.
// Each glyph: 5 rows of 3 columns, '#' = pixel on.

const ROWS: Record<string, string> = {
  A: '.#. #.# ### #.# #.#', B: '##. #.# ##. #.# ##.', C: '.## #.. #.. #.. .##',
  D: '##. #.# #.# #.# ##.', E: '### #.. ##. #.. ###', F: '### #.. ##. #.. #..',
  G: '.## #.. #.# #.# .##', H: '#.# #.# ### #.# #.#', I: '### .#. .#. .#. ###',
  J: '..# ..# ..# #.# .#.', K: '#.# #.# ##. #.# #.#', L: '#.. #.. #.. #.. ###',
  M: '#.# ### ### #.# #.#', N: '##. #.# #.# #.# #.#', O: '.#. #.# #.# #.# .#.',
  P: '##. #.# ##. #.. #..', Q: '.#. #.# #.# ##. .##', R: '##. #.# ##. #.# #.#',
  S: '.## #.. .#. ..# ##.', T: '### .#. .#. .#. .#.', U: '#.# #.# #.# #.# ###',
  V: '#.# #.# #.# #.# .#.', W: '#.# #.# ### ### #.#', X: '#.# #.# .#. #.# #.#',
  Y: '#.# #.# .#. .#. .#.', Z: '### ..# .#. #.. ###',
  0: '### #.# #.# #.# ###', 1: '.#. ##. .#. .#. ###', 2: '##. ..# .#. #.. ###',
  3: '##. ..# .#. ..# ##.', 4: '#.# #.# ### ..# ..#', 5: '### #.. ##. ..# ##.',
  6: '.## #.. ### #.# ###', 7: '### ..# .#. .#. .#.', 8: '### #.# ### #.# ###',
  9: '### #.# ### ..# ##.',
  '-': '... ... ### ... ...', '.': '... ... ... ... .#.', "'": '.#. .#. ... ... ...',
  '?': '##. ..# .#. ... .#.', '!': '.#. .#. .#. ... .#.', ':': '... .#. ... .#. ...',
  '/': '..# ..# .#. #.. #..', ' ': '... ... ... ... ...', '+': '... .#. ### .#. ...',
  '(': '.#. #.. #.. #.. .#.', ')': '.#. ..# ..# ..# .#.',
};
const G: Record<string, string> = Object.fromEntries(Object.entries(ROWS).map(([k, v]) => [k, v.replace(/ /g, '')]));

export const GLYPH_W = 3, GLYPH_H = 5;

export function textWidth(s: string): number {
  return s.length ? s.length * (GLYPH_W + 1) - 1 : 0;
}

/** Draw text with optional 1px outline. (x, y) = top-left. */
export function drawText(
  ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, outline?: string,
): void {
  const up = s.toUpperCase();
  const plot = (ox: number, oy: number, c: string) => {
    ctx.fillStyle = c;
    let cx = x + ox;
    for (const ch of up) {
      const g = G[ch] ?? G['?'];
      for (let i = 0; i < 15; i++) if (g[i] === '#') ctx.fillRect(cx + (i % 3), y + oy + Math.floor(i / 3), 1, 1);
      cx += GLYPH_W + 1;
    }
  };
  if (outline) {
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) plot(ox, oy, outline);
  }
  plot(0, 0, color);
}
