/* Draws the app icons: two dice for the launcher, a small Suguru board for
 * Suguru, a crowd heading into a gate for Crowd Run, and a row of matched gems
 * for Gems, a board with a full row and a piece being dropped for Blocks, and a
 * cluster of bubbles with one flying up to it for Bubbles, and a corner of a
 * minefield with a flag on its one mine for Minesweeper, and a grid filled
 * with three connected pipes for Pipe Connect, and a grid of blue and orange
 * squares for Takuzu, and rows of bricks with a ball on its way back up from
 * the paddle for Breakout, a patch of 2 and 4 tiles for 2048, and a small
 * board of regions with a star in each for Star Battle, and an invader with
 * the cannon's shot on its way up to it for Space Invaders, and a bird
 * heading for the gap between two pipes for Flappy, and a solved heart with
 * its clues for Nonogram, and a cascade of three cards ending in a heart for
 * FreeCell, and five dice all showing the same face for Yahtzee, and a
 * small grid of trees paired with tents for Tentje-Boompje, and a small
 * Kuromasu grid with black cells and a few numbered clues, three rows
 * of coloured pegs with feedback dots for Mastermind, and a dark grid of
 * hidden atoms with a bending ray for Black Box, a fan of a face-down
 * card, a spade and a heart for Solitaire, a Shikaku grid split into
 * coloured rectangles with a number in each, a Bridges board with four
 * numbered islands joined by single and double bridges, and a single
 * glowing lightbulb for Lights Up.
 * Each icon is a scene over the unit square, supersampled for smooth
 * edges. Everything sits inside the maskable safe zone (radius 0.4). */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const BG = [15, 20, 32];
const BLUE = [77, 141, 255];
const ORANGE = [255, 180, 84];
const PAPER = [244, 246, 249];
const LINE = [196, 203, 216];
const INK = [27, 33, 48];
const USER = [35, 88, 200];
const PURPLE = [185, 140, 255];
const GREEN = [80, 180, 120];
const SAMPLES = 4;

function crc32(buf) {
  let crc = ~0;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  let at = 0;
  for (let y = 0; y < size; y++) {
    raw[at++] = 0;
    for (let x = 0; x < size; x++) {
      const rgb = pixel(x, y);
      raw[at++] = rgb[0];
      raw[at++] = rgb[1];
      raw[at++] = rgb[2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* Averages the scene's colour over SAMPLES x SAMPLES points in each pixel. */
function render(size, scene) {
  return (x, y) => {
    const sum = [0, 0, 0];
    for (let sy = 0; sy < SAMPLES; sy++) {
      for (let sx = 0; sx < SAMPLES; sx++) {
        const rgb = scene((x + (sx + 0.5) / SAMPLES) / size, (y + (sy + 0.5) / SAMPLES) / size);
        sum[0] += rgb[0];
        sum[1] += rgb[1];
        sum[2] += rgb[2];
      }
    }
    return sum.map((v) => Math.round(v / (SAMPLES * SAMPLES)));
  };
}

function inRoundedBox(px, py, halfW, halfH, r) {
  const qx = Math.abs(px) - halfW + r;
  const qy = Math.abs(py) - halfH + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) <= r;
}

function segmentDistance(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/* --- launcher: two dice ------------------------------------------------ */

const PIPS = {
  3: [[-1, -1], [0, 0], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]
};

function die(cx, cy, half, angle, face, colour) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return (x, y) => {
    const lx = (x - cx) * cos + (y - cy) * sin;
    const ly = -(x - cx) * sin + (y - cy) * cos;
    if (!inRoundedBox(lx, ly, half, half, half * 0.3)) return null;
    const hitPip = PIPS[face].some(([px, py]) => Math.hypot(lx - px * half * 0.5, ly - py * half * 0.5) <= half * 0.15);
    if (hitPip) return BG;
    return colour;
  };
}

function launcher() {
  const back = die(0.4, 0.4, 0.14, -0.26, 3, BLUE);
  const front = die(0.585, 0.585, 0.15, 0.2, 5, ORANGE);
  const frontShadow = die(0.585, 0.585, 0.172, 0.2, 5, BG);
  return (x, y) => front(x, y) || frontShadow(x, y) || back(x, y) || BG;
}

/* --- suguru: a solved-in-progress 4x4 board ----------------------------- */

const REGIONS = '0011200122032333';
/* A valid solution for REGIONS; 'g' cells are givens, 'u' the player's, '.' empty. */
const DIGITS = '1212434312523413';
const SHOWN = '.g.gguu..gg...g.';

/* Digits as strokes in a box 0.6 wide and 1 tall. */
function arc(cx, cy, r, from, to) {
  return Array.from({ length: 17 }, (_, k) => {
    const t = from + (to - from) * k / 16;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  });
}

const GLYPHS = {
  1: [[[0.12, 0.2], [0.34, 0.04], [0.34, 0.96]]],
  2: [[...arc(0.3, 0.29, 0.24, -Math.PI, 0.2 * Math.PI), [0.06, 0.96], [0.56, 0.96]]],
  3: [arc(0.29, 0.27, 0.23, -0.85 * Math.PI, 0.5 * Math.PI), arc(0.29, 0.73, 0.23, -0.5 * Math.PI, 0.85 * Math.PI)],
  4: [[[0.44, 0.96], [0.44, 0.04], [0.04, 0.68], [0.58, 0.68]]],
  5: [[[0.54, 0.04], [0.14, 0.04], [0.09, 0.47], ...arc(0.3, 0.66, 0.29, -0.78 * Math.PI, 0.8 * Math.PI)]],
  x: [[[0.06, 0.4], [0.54, 0.96]], [[0.54, 0.4], [0.06, 0.96]]]
};

function inGlyph(digit, gx, gy, weight) {
  return GLYPHS[digit].some((stroke) =>
    stroke.slice(1).some((point, k) => segmentDistance(gx, gy, stroke[k], point) <= weight));
}

function suguru() {
  const n = 4;
  const board = 0.56;
  const origin = (1 - board) / 2;
  const cell = board / n;
  const thin = cell * 0.025;
  const thick = cell * 0.06;
  const digitHeight = cell * 0.56;
  const region = (r, c) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return -1;
    return REGIONS[r * n + c];
  };
  return (x, y) => {
    const bx = x - origin;
    const by = y - origin;
    if (!inRoundedBox(bx - board / 2, by - board / 2, board / 2 + thick, board / 2 + thick, cell * 0.12)) return BG;
    const c = Math.min(n - 1, Math.max(0, Math.floor(bx / cell)));
    const r = Math.min(n - 1, Math.max(0, Math.floor(by / cell)));
    const fx = bx / cell - c;
    const fy = by / cell - r;
    const own = region(r, c);
    /* The distance to each of the cell's four sides, paired with the neighbour across it. */
    const sides = [[fx * cell, r, c - 1], [(1 - fx) * cell, r, c + 1], [fy * cell, r - 1, c], [(1 - fy) * cell, r + 1, c]];
    for (const [d, nr, nc] of sides) {
      if (d <= thick && region(nr, nc) !== own) return INK;
    }
    if (bx < 0 || by < 0 || bx > board || by > board) return INK;
    for (const [d] of sides) {
      if (d <= thin) return LINE;
    }
    const i = r * n + c;
    if (SHOWN[i] !== '.') {
      const gx = (fx - 0.5) * cell / digitHeight + 0.3;
      const gy = (fy - 0.5) * cell / digitHeight + 0.5;
      if (inGlyph(DIGITS[i], gx, gy, SHOWN[i] === 'g' ? 0.085 : 0.07)) {
        if (SHOWN[i] === 'g') return INK;
        return USER;
      }
    }
    return PAPER;
  };
}

/* --- crowd run: a crowd running into a x2 gate ------------------------- */

function mix(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

function crowd() {
  const gate = { left: 0.27, right: 0.73, top: 0.18, bottom: 0.44, edge: 0.02 };
  const glyphHeight = 0.17;
  /* Rows of figures, front row first, each a body with a head above it and a
   * rim of background so they read as separate people. */
  const rows = [[0.76, [0.41, 0.5, 0.59]], [0.67, [0.365, 0.455, 0.545, 0.635]], [0.58, [0.41, 0.5, 0.59]]];
  const people = rows.flatMap(([py, xs]) => xs.map((px) => [px, py]));
  const rim = 0.009;
  return (x, y) => {
    for (const [px, py] of people) {
      const body = Math.hypot((x - px) / 0.8, y - py) - 0.03;
      const head = Math.hypot(x - px, y - py + 0.047) - 0.02;
      const d = Math.min(body, head);
      if (d <= 0) return BLUE;
      if (d <= rim) return BG;
    }
    const inside = x >= gate.left && x <= gate.right && y >= gate.top && y <= gate.bottom;
    if (!inside) return BG;
    const inner = x >= gate.left + gate.edge && x <= gate.right - gate.edge
      && y >= gate.top + gate.edge && y <= gate.bottom - gate.edge;
    if (!inner) return PAPER;
    const gy = (y - (gate.top + gate.bottom) / 2) / glyphHeight + 0.5;
    if (inGlyph('x', (x - 0.42) / glyphHeight + 0.3, gy, 0.09)) return PAPER;
    if (inGlyph(2, (x - 0.56) / glyphHeight + 0.3, gy, 0.09)) return PAPER;
    return mix(BG, BLUE, 0.45);
  };
}

/* --- gems: a 3x3 patch with a matched row ------------------------------ */

function gems() {
  const cell = 0.18;
  const size = 0.068;
  const ring = 0.012;
  const colours = [[BLUE, PURPLE, BLUE], [ORANGE, ORANGE, ORANGE], [PURPLE, BLUE, PURPLE]];
  const halfW = 1.5 * cell + 0.01;
  const halfH = 0.5 * cell + 0.01;
  return (x, y) => {
    const r = Math.round((y - 0.5) / cell) + 1;
    const c = Math.round((x - 0.5) / cell) + 1;
    if (r >= 0 && r <= 2 && c >= 0 && c <= 2) {
      const dx = x - 0.5 - (c - 1) * cell;
      const dy = y - 0.5 - (r - 1) * cell;
      if (Math.abs(dx) + Math.abs(dy) <= size) {
        /* The upper facets catch the light. */
        if (dy < 0) return mix(colours[r][c], PAPER, 0.3);
        return colours[r][c];
      }
    }
    const outer = inRoundedBox(x - 0.5, y - 0.5, halfW, halfH, 0.05);
    const inner = inRoundedBox(x - 0.5, y - 0.5, halfW - ring, halfH - ring, 0.05 - ring);
    if (outer && !inner) return PAPER;
    return BG;
  };
}

/* --- blocks: a 4x4 board with a full row, and a piece on its way in ---- */

function blocks() {
  const cell = 0.13;
  const origin = 0.5 - 2 * cell;
  const half = cell * 0.42;
  /* Row by row: '.' empty, b/p/o a block, w the full row about to clear. */
  const board = ['..b.', 'p..b', 'wwww', 'bp.o'];
  const colours = { b: BLUE, p: PURPLE, o: ORANGE, w: PAPER };
  /* An L piece floating up and to the left of the gap it is heading for. */
  const piece = [[0, 1], [1, 1], [1, 2]];
  const lift = [-0.035, -0.045];
  const rim = 0.012;
  const tile = (x, y, r, c, grow) =>
    inRoundedBox(x - origin - (c + 0.5) * cell, y - origin - (r + 0.5) * cell, half + grow, half + grow, half * 0.35 + grow);
  return (x, y) => {
    for (const [r, c] of piece) {
      if (tile(x - lift[0], y - lift[1], r, c, 0)) return ORANGE;
    }
    for (const [r, c] of piece) {
      if (tile(x - lift[0], y - lift[1], r, c, rim)) return BG;
    }
    const r = Math.floor((y - origin) / cell);
    const c = Math.floor((x - origin) / cell);
    if (r < 0 || c < 0 || r > 3 || c > 3) return BG;
    if (!tile(x, y, r, c, 0)) return BG;
    const what = board[r][c];
    if (what === '.') return mix(BG, PAPER, 0.1);
    return colours[what];
  };
}

/* --- bubbles: a cluster at the top, and one on its way up to it -------- */

function bubbles() {
  const radius = 0.065;
  const gap = 0.14;
  const ball = (cx, cy, colour) => ({ cx, cy, colour });
  const cluster = [
    ...[BLUE, BLUE, ORANGE, PURPLE].map((colour, i) => ball(0.5 + (i - 1.5) * gap, 0.32, colour)),
    ...[PURPLE, ORANGE, BLUE].map((colour, i) => ball(0.5 + (i - 1) * gap, 0.32 + gap * Math.sqrt(3) / 2, colour))
  ];
  const shot = ball(0.5, 0.74, ORANGE);
  const trail = [0.66, 0.6, 0.54];
  return (x, y) => {
    for (const b of [...cluster, shot]) {
      const dx = x - b.cx;
      const dy = y - b.cy;
      if (Math.hypot(dx, dy) <= radius) {
        /* The upper left catches the light. */
        if (Math.hypot(dx + radius * 0.35, dy + radius * 0.35) <= radius * 0.4) return mix(b.colour, PAPER, 0.45);
        return b.colour;
      }
    }
    if (trail.some((ty) => Math.hypot(x - 0.5, y - ty) <= 0.014)) return mix(BG, ORANGE, 0.6);
    return BG;
  };
}

/* --- minesweeper: a 3x3 corner with the mine found and flagged -------- */

function minesweeper() {
  const cell = 0.17;
  const half = cell * 0.44;
  const origin = 0.5 - 1.5 * cell;
  const digitHeight = cell * 0.5;
  /* Row by row: 'c' covered, 'f' covered and flagged, a digit opened. */
  const board = ['cfc', '111', '...'];
  return (x, y) => {
    const r = Math.floor((y - origin) / cell);
    const c = Math.floor((x - origin) / cell);
    if (r < 0 || c < 0 || r > 2 || c > 2) return BG;
    const lx = x - origin - (c + 0.5) * cell;
    const ly = y - origin - (r + 0.5) * cell;
    if (!inRoundedBox(lx, ly, half, half, half * 0.3)) return BG;
    const what = board[r][c];
    if (what === '.') return mix(BG, PAPER, 0.08);
    if (what === 'c') return BLUE;
    if (what === 'f') {
      const pole = -0.2 * half;
      if (Math.abs(lx - pole) <= 0.08 * half && Math.abs(ly) <= 0.6 * half) return PAPER;
      if (Math.abs(ly - 0.6 * half) <= 0.09 * half && Math.abs(lx - pole) <= 0.4 * half) return PAPER;
      const along = (lx - pole) / (0.75 * half);
      if (along >= 0 && Math.abs(ly + 0.3 * half) <= 0.32 * half * (1 - along)) return ORANGE;
      return BLUE;
    }
    if (inGlyph(what, lx / digitHeight + 0.3, ly / digitHeight + 0.5, 0.1)) return PAPER;
    return mix(BG, PAPER, 0.08);
  };
}

/* --- pipe connect: a 4x4 grid filled by three pipes -------------------- */

function pipes() {
  const cell = 0.13;
  const origin = 0.5 - 2 * cell;
  const half = cell * 0.44;
  /* Each pipe as its cells, [row, col], from one end to the other. */
  const lines = [
    [BLUE, [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1]]],
    [ORANGE, [[0, 3], [1, 3], [2, 3], [3, 3], [3, 2]]],
    [PURPLE, [[1, 1], [1, 0], [2, 0], [3, 0], [3, 1]]]
  ].map(([colour, cells]) => [colour, cells.map(([r, c]) => [origin + (c + 0.5) * cell, origin + (r + 0.5) * cell])]);
  return (x, y) => {
    for (const [colour, points] of lines) {
      const ends = [points[0], points[points.length - 1]];
      if (ends.some(([px, py]) => Math.hypot(x - px, y - py) <= cell * 0.36)) return colour;
      if (points.slice(1).some((point, k) => segmentDistance(x, y, points[k], point) <= cell * 0.17)) return colour;
    }
    const r = Math.floor((y - origin) / cell);
    const c = Math.floor((x - origin) / cell);
    if (r < 0 || c < 0 || r > 3 || c > 3) return BG;
    if (!inRoundedBox(x - origin - (c + 0.5) * cell, y - origin - (r + 0.5) * cell, half, half, half * 0.3)) return BG;
    return mix(BG, PAPER, 0.08);
  };
}

/* --- takuzu: a 4x4 grid of blue and orange squares, partly filled ---- */

function takuzu() {
  const cell = 0.13;
  const origin = 0.5 - 2 * cell;
  const half = cell * 0.42;
  /* Row by row: b/o a square the player placed, B/O a given one with its
   * dot, '.' empty. Filled in, it is a valid solution. */
  const board = ['B.Ob', 'oB..', '.bOO', 'O.b.'];
  return (x, y) => {
    const r = Math.floor((y - origin) / cell);
    const c = Math.floor((x - origin) / cell);
    if (r < 0 || c < 0 || r > 3 || c > 3) return BG;
    const lx = x - origin - (c + 0.5) * cell;
    const ly = y - origin - (r + 0.5) * cell;
    if (!inRoundedBox(lx, ly, half, half, half * 0.3)) return BG;
    const what = board[r][c];
    if (what === '.') return mix(BG, PAPER, 0.08);
    const colour = what.toLowerCase() === 'b' ? BLUE : ORANGE;
    if (what !== what.toLowerCase() && Math.hypot(lx, ly) <= half * 0.2) return mix(colour, PAPER, 0.75);
    return colour;
  };
}

/* --- breakout: rows of bricks with a gap, a ball and the paddle -------- */

function breakout() {
  const width = 0.13;
  const height = 0.06;
  const origin = 0.5 - 2 * width;
  const top = 0.2;
  /* Row by row: a colour per brick, or null where one has been broken. */
  const rows = [[BLUE, BLUE, BLUE, BLUE], [PURPLE, null, PURPLE, PURPLE], [ORANGE, null, null, ORANGE]];
  const ball = [0.46, 0.58];
  const trail = [[0.5, 0.64], [0.54, 0.7]];
  return (x, y) => {
    if (Math.hypot(x - ball[0], y - ball[1]) <= 0.035) return PAPER;
    if (trail.some(([tx, ty]) => Math.hypot(x - tx, y - ty) <= 0.012)) return mix(BG, PAPER, 0.5);
    if (inRoundedBox(x - 0.56, y - 0.77, 0.12, 0.022, 0.022)) return BLUE;
    const r = Math.floor((y - top) / height);
    const c = Math.floor((x - origin) / width);
    if (r < 0 || c < 0 || r >= rows.length || c > 3 || rows[r][c] === null) return BG;
    if (!inRoundedBox(x - origin - (c + 0.5) * width, y - top - (r + 0.5) * height, width / 2 - 0.007, height / 2 - 0.007, 0.01)) return BG;
    return rows[r][c];
  };
}

/* --- 2048: a 3x3 patch with a few numbered tiles ---------------------- */

function twentyFortyEight() {
  const cell = 0.17;
  const half = cell * 0.44;
  const origin = 0.5 - 1.5 * cell;
  const digitHeight = cell * 0.5;
  /* Row by row: a digit for a tile, '.' empty. */
  const board = ['2.4', '.22', '4.2'];
  return (x, y) => {
    const r = Math.floor((y - origin) / cell);
    const c = Math.floor((x - origin) / cell);
    if (r < 0 || c < 0 || r > 2 || c > 2) return BG;
    const lx = x - origin - (c + 0.5) * cell;
    const ly = y - origin - (r + 0.5) * cell;
    if (!inRoundedBox(lx, ly, half, half, half * 0.3)) return BG;
    const what = board[r][c];
    if (what === '.') return mix(BG, PAPER, 0.08);
    if (inGlyph(what, lx / digitHeight + 0.3, ly / digitHeight + 0.5, 0.1)) return BG;
    if (what === '2') return PAPER;
    return ORANGE;
  };
}

/* --- star battle: a 4x4 board, one star per row, column and region ----- */

/* Whether x, y is inside the polygon with these corners. */
function inPolygon(x, y, corners) {
  let inside = false;
  for (let k = 0, j = corners.length - 1; k < corners.length; j = k++) {
    const [xk, yk] = corners[k];
    const [xj, yj] = corners[j];
    if ((yk > y) !== (yj > y) && x < (xj - xk) * (y - yk) / (yj - yk) + xk) inside = !inside;
  }
  return inside;
}

function starBattle() {
  const n = 4;
  const board = 0.56;
  const origin = (1 - board) / 2;
  const cell = board / n;
  const thin = cell * 0.025;
  const thick = cell * 0.06;
  const regions = '0011021122312333';
  const stars = [[0, 1], [1, 3], [2, 0], [3, 2]];
  /* A five-pointed star, point up, in a unit box around 0, 0. */
  const shape = Array.from({ length: 10 }, (_, k) => {
    const r = k % 2 === 0 ? 0.5 : 0.2;
    const t = -Math.PI / 2 + k * Math.PI / 5;
    return [r * Math.cos(t), r * Math.sin(t) + 0.04];
  });
  const region = (r, c) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return -1;
    return regions[r * n + c];
  };
  return (x, y) => {
    const bx = x - origin;
    const by = y - origin;
    if (!inRoundedBox(bx - board / 2, by - board / 2, board / 2 + thick, board / 2 + thick, cell * 0.12)) return BG;
    const c = Math.min(n - 1, Math.max(0, Math.floor(bx / cell)));
    const r = Math.min(n - 1, Math.max(0, Math.floor(by / cell)));
    const fx = bx / cell - c;
    const fy = by / cell - r;
    const own = region(r, c);
    const sides = [[fx * cell, r, c - 1], [(1 - fx) * cell, r, c + 1], [fy * cell, r - 1, c], [(1 - fy) * cell, r + 1, c]];
    for (const [d, nr, nc] of sides) {
      if (d <= thick && region(nr, nc) !== own) return INK;
    }
    if (bx < 0 || by < 0 || bx > board || by > board) return INK;
    for (const [d] of sides) {
      if (d <= thin) return LINE;
    }
    const starred = stars.some(([sr, sc]) => sr === r && sc === c);
    if (starred && inPolygon((fx - 0.5) / 0.85, (fy - 0.5) / 0.85, shape)) return ORANGE;
    return PAPER;
  };
}

/* --- space invaders: an invader, and the cannon shooting at it -------- */

function invaders() {
  const px = 0.032;
  const crab = ['..#.....#..', '...#...#...', '..#######..', '.##.###.##.', '###########', '#.#######.#', '#.#.....#.#', '...##.##...'];
  const cannon = ['......#......', '.....###.....', '.###########.', '#############', '#############'];
  const pixel = (rows, top, x, y) => {
    const c = Math.floor((x - 0.5) / px + rows[0].length / 2);
    const r = Math.floor((y - top) / px);
    return r >= 0 && r < rows.length && c >= 0 && c < rows[0].length && rows[r][c] === '#';
  };
  return (x, y) => {
    if (pixel(crab, 0.24, x, y)) return PURPLE;
    if (pixel(cannon, 0.66, x, y)) return BLUE;
    if (Math.abs(x - 0.5) <= 0.012 && y >= 0.5 && y <= 0.58) return PAPER;
    return BG;
  };
}

/* --- flappy: a bird flying towards the gap between two pipes --------- */

function flappy() {
  const pipe = { left: 0.58, right: 0.72, top: 0.38, bottom: 0.62, lip: 0.025, lipH: 0.05 };
  const inPipe = (x, y) => {
    const inGap = y > pipe.top && y < pipe.bottom;
    const inShaft = x >= pipe.left && x <= pipe.right && y >= 0.2 && y <= 0.8 && !inGap;
    const nearLip = Math.abs(y - pipe.top + pipe.lipH / 2) <= pipe.lipH / 2 || Math.abs(y - pipe.bottom - pipe.lipH / 2) <= pipe.lipH / 2;
    const inLip = nearLip && x >= pipe.left - pipe.lip && x <= pipe.right + pipe.lip;
    return inShaft || inLip;
  };
  const bird = [0.38, 0.52];
  const radius = 0.075;
  return (x, y) => {
    const dx = x - bird[0];
    const dy = y - bird[1];
    if (Math.hypot(dx - radius * 0.38, dy + radius * 0.3) <= radius * 0.13) return BG;
    if (Math.hypot(dx - radius * 0.38, dy + radius * 0.3) <= radius * 0.3) return PAPER;
    if (Math.hypot(dx, dy) <= radius) return ORANGE;
    if (dx > 0 && dx <= radius * 1.5 && Math.abs(dy - 0.012) <= 0.022 * (1 - dx / (radius * 1.5))) return mix(ORANGE, PAPER, 0.5);
    if (inPipe(x, y)) return BLUE;
    if ([[0.26, 0.56], [0.2, 0.58]].some(([tx, ty]) => Math.hypot(x - tx, y - ty) <= 0.012)) return mix(BG, ORANGE, 0.6);
    return BG;
  };
}

/* --- nonogram: a solved 5x5 heart, a dot for each run in its clues ---- */

function nonogram() {
  const cell = 0.085;
  const left = 0.33;
  const top = 0.33;
  const half = cell * 0.4;
  const heart = ['.#.#.', '#####', '#####', '.###.', '..#..'];
  /* How many runs each row and column has, drawn as dots beside it. */
  const rowRuns = [2, 1, 1, 1, 1];
  const colRuns = [1, 1, 1, 1, 1];
  const dot = cell * 0.17;
  return (x, y) => {
    const r = Math.floor((y - top) / cell);
    const c = Math.floor((x - left) / cell);
    const lx = x - left - (c + 0.5) * cell;
    const ly = y - top - (r + 0.5) * cell;
    if (r >= 0 && c >= 0 && r < 5 && c < 5) {
      if (!inRoundedBox(lx, ly, half, half, half * 0.3)) return BG;
      if (heart[r][c] === '#') return ORANGE;
      return mix(BG, PAPER, 0.08);
    }
    if (r >= 0 && r < 5 && c < 0 && -c <= rowRuns[r] && Math.hypot(lx, ly) <= dot) return BLUE;
    if (c >= 0 && c < 5 && r < 0 && -r <= colRuns[c] && Math.hypot(lx, ly) <= dot) return BLUE;
    return BG;
  };
}

/* --- freecell: a cascade of three cards, a spade, a diamond, a heart ---- */

/* Whether px, py is inside a heart of this size around 0, 0, point down;
 * upside down, point up, when flip. */
function inHeart(px, py, size, flip) {
  const u = px / size;
  let v = -py / size + 0.15;
  if (flip) v = py / size + 0.15;
  return (u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0;
}

function freecell() {
  const RED = [224, 69, 79];
  const w = 0.3;
  const h = 0.42;
  const left = 0.5 - w / 2;
  const tops = [0.19, 0.29, 0.39];
  const rim = 0.012;
  const pip = 0.028;
  /* For each card: its colour and a test for its suit, around 0, 0. */
  const suits = [
    [INK, (px, py, s) => inHeart(px, py + s * 0.25, s, true) || (Math.abs(px) <= s * 0.6 * (py / s - 0.2) && py <= s * 1.2)],
    [RED, (px, py, s) => Math.abs(px) / 0.75 + Math.abs(py) <= s * 1.1],
    [RED, (px, py, s) => inHeart(px, py, s, false)]
  ];
  return (x, y) => {
    for (let k = tops.length - 1; k >= 0; k--) {
      const top = tops[k];
      const inside = inRoundedBox(x - 0.5, y - top - h / 2, w / 2, h / 2, 0.035);
      if (!inside) {
        if (k > 0 && inRoundedBox(x - 0.5, y - top - h / 2, w / 2 + rim, h / 2 + rim, 0.035 + rim)) return BG;
        continue;
      }
      const [colour, inSuit] = suits[k];
      if (inSuit(x - left - 0.05, y - top - 0.05, pip)) return colour;
      if (k === tops.length - 1 && inSuit(x - 0.5, y - top - h * 0.58, 0.08)) return colour;
      return PAPER;
    }
    return BG;
  };
}

/* --- yahtzee: five dice all showing five ------------------------------ */

function yahtzee() {
  const spots = [[0.31, 0.4], [0.5, 0.4], [0.69, 0.4], [0.405, 0.6], [0.595, 0.6]];
  const dice = spots.map(([cx, cy]) => die(cx, cy, 0.08, 0, 5, PAPER));
  return (x, y) => dice.reduce((hit, d) => hit || d(x, y), null) || BG;
}


/* --- tentje-boompje: a 2x2 grid with one tent and one tree ------------ */

function tentje() {
  const n = 2;
  const board = 0.56;
  const origin = (1 - board) / 2;
  const cell = board / n;
  const thin = cell * 0.025;
  const thick = cell * 0.06;
  /* Tent top-left, tree top-right, paired across the grid line. */
  const rows = ['tT', '..'];
  /* Points inside a triangle with apex (0, top) and base half-width at y = bottom. */
  const inSpire = (lx, ly, top, bottom, half) => {
    if (ly < top || ly > bottom) return false;
    return Math.abs(lx) <= half * (ly - top) / (bottom - top);
  };
  return (x, y) => {
    const bx = x - origin;
    const by = y - origin;
    if (!inRoundedBox(bx - board / 2, by - board / 2, board / 2 + thick, board / 2 + thick, cell * 0.12)) return BG;
    if (bx < 0 || by < 0 || bx > board || by > board) return INK;
    const c = Math.min(n - 1, Math.max(0, Math.floor(bx / cell)));
    const r = Math.min(n - 1, Math.max(0, Math.floor(by / cell)));
    const fx = bx / cell - c;
    const fy = by / cell - r;
    const sides = [fx * cell, (1 - fx) * cell, fy * cell, (1 - fy) * cell];
    if (sides.some((d) => d <= thin)) return LINE;
    const lx = fx - 0.5;
    const ly = fy - 0.5;
    const ch = rows[r][c];
    if (ch === 't') {
      if (inSpire(lx, ly, -0.3, 0.3, 0.34)) return ORANGE;
      return PAPER;
    }
    if (ch === 'T') {
      if (inSpire(lx, ly, -0.34, 0.02, 0.26) || inSpire(lx, ly, -0.12, 0.24, 0.34)) return GREEN;
      if (Math.abs(lx) <= 0.055 && ly >= 0.24 && ly <= 0.34) return INK;
      return PAPER;
    }
    return PAPER;
  };
}

/* --- kuromasu: a 4x4 grid of black cells and numbered white cells ----- */

function kuromasu() {
  const n = 4;
  const board = 0.56;
  const origin = (1 - board) / 2;
  const cell = board / n;
  const thin = cell * 0.025;
  const thick = cell * 0.06;
  const digitHeight = cell * 0.56;
  /* Row by row: B black, W white. The four clues match this solution. */
  const rows = ['WBWW', 'WWWB', 'BWWW', 'WWBW'];
  const clues = { 0: 2, 5: 5, 10: 5, 15: 2 };
  return (x, y) => {
    const bx = x - origin;
    const by = y - origin;
    if (!inRoundedBox(bx - board / 2, by - board / 2, board / 2 + thick, board / 2 + thick, cell * 0.12)) return BG;
    if (bx < 0 || by < 0 || bx > board || by > board) return INK;
    const c = Math.min(n - 1, Math.max(0, Math.floor(bx / cell)));
    const r = Math.min(n - 1, Math.max(0, Math.floor(by / cell)));
    const fx = bx / cell - c;
    const fy = by / cell - r;
    const sides = [fx * cell, (1 - fx) * cell, fy * cell, (1 - fy) * cell];
    if (sides.some((d) => d <= thin)) return LINE;
    const i = r * n + c;
    if (rows[r][c] === 'B') return INK;
    if (clues[i] !== undefined) {
      const gx = (fx - 0.5) * cell / digitHeight + 0.3;
      const gy = (fy - 0.5) * cell / digitHeight + 0.5;
      if (inGlyph(clues[i], gx, gy, 0.09)) return BLUE;
    }
    return PAPER;
  };
}

/* --- mastermind: three rows of coloured pegs and their feedback ------- */

function mastermind() {
  const board = 0.58;
  const border = 0.018;
  const pegX = [0.285, 0.39, 0.495, 0.6];
  const rowY = [0.335, 0.5, 0.665];
  const pegR = 0.044;
  const fbX = 0.705;
  const fbOff = 0.027;
  const fbR = 0.017;
  /* Row by row: four peg colours, and four feedback marks: x exact, o
   * misplaced, . empty, in a 2x2 grid. */
  const rows = [
    { pegs: [BLUE, ORANGE, PURPLE, GREEN], fb: 'xoo.' },
    { pegs: [GREEN, BLUE, ORANGE, PURPLE], fb: 'xxo.' },
    { pegs: [PURPLE, GREEN, BLUE, ORANGE], fb: 'xxxx' }
  ];
  return (x, y) => {
    if (!inRoundedBox(x - 0.5, y - 0.5, board / 2 + border, board / 2 + border, 0.07)) return BG;
    if (!inRoundedBox(x - 0.5, y - 0.5, board / 2, board / 2, 0.055)) return INK;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let c = 0; c < pegX.length; c++) {
        if (Math.hypot(x - pegX[c], y - rowY[r]) <= pegR) return row.pegs[c];
      }
      for (let k = 0; k < 4; k++) {
        const fx = fbX + (k % 2 === 0 ? -fbOff : fbOff);
        const fy = rowY[r] + (k < 2 ? -fbOff : fbOff);
        const d = Math.hypot(x - fx, y - fy);
        if (row.fb[k] === 'x' && d <= fbR) return INK;
        if (row.fb[k] === 'o' && d <= fbR && d >= fbR * 0.56) return INK;
        if (row.fb[k] === '.' && d <= fbR * 0.4) return LINE;
      }
    }
    return PAPER;
  };
}

/* --- black box: hidden atoms in a dark grid, with a bending ray ------ */

function blackbox() {
  const n = 4;
  const board = 0.54;
  const origin = (1 - board) / 2;
  const cell = board / n;
  const frame = 0.016;
  const thin = cell * 0.035;
  const box = [8, 11, 20];
  const grid = mix(BG, PAPER, 0.22);
  /* Row and column pairs of the hidden atoms, clear of the ray path. */
  const atoms = [[0, 3], [1, 3], [3, 0], [3, 2]];
  const atomSpots = atoms.map(([r, c]) => [origin + (c + 0.5) * cell, origin + (r + 0.5) * cell]);
  /* The ray enters from the left along row 0, turns down column 1 and
   * exits to the right along row 2. */
  const path = [
    [[origin - frame, origin + 0.5 * cell], [origin + 1.5 * cell, origin + 0.5 * cell]],
    [[origin + 1.5 * cell, origin + 0.5 * cell], [origin + 1.5 * cell, origin + 2.5 * cell]],
    [[origin + 1.5 * cell, origin + 2.5 * cell], [origin + board + frame, origin + 2.5 * cell]]
  ];
  return (x, y) => {
    const bx = x - origin;
    const by = y - origin;
    if (!inRoundedBox(bx - board / 2, by - board / 2, board / 2 + frame, board / 2 + frame, cell * 0.12)) return BG;
    if (bx < 0 || by < 0 || bx > board || by > board) return PAPER;
    for (const [cx, cy] of atomSpots) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= cell * 0.29) {
        if (d <= cell * 0.11) return mix(ORANGE, PAPER, 0.45);
        return ORANGE;
      }
    }
    if (path.some(([a, b]) => segmentDistance(x, y, a, b) <= cell * 0.085)) return BLUE;
    const fx = bx / cell - Math.min(n - 1, Math.floor(bx / cell));
    const fy = by / cell - Math.min(n - 1, Math.floor(by / cell));
    if (Math.min(fx, 1 - fx) * cell <= thin || Math.min(fy, 1 - fy) * cell <= thin) return grid;
    return box;
  };
}

/* --- solitaire: a fan of a face-down back, a spade and a heart ------------ */

function solitaire() {
  const RED = [224, 69, 79];
  const BACK = [47, 79, 143];
  const BACK2 = [61, 98, 168];
  const halfW = 0.135;
  const halfH = 0.19;
  const rim = 0.012;
  const cards = [
    { cx: 0.39, cy: 0.47, turn: -0.24, kind: 'back' },
    { cx: 0.5, cy: 0.5, turn: 0, kind: 'spade' },
    { cx: 0.61, cy: 0.53, turn: 0.24, kind: 'heart' }
  ];
  const inSpade = (px, py, s) => inHeart(px, py + s * 0.22, s, true) ||
    (Math.abs(px) <= s * 0.55 * (py / s - 0.15) && py >= -s * 0.05 && py <= s * 1.15);
  return (x, y) => {
    for (let k = cards.length - 1; k >= 0; k--) {
      const c = cards[k];
      const dx = x - c.cx;
      const dy = y - c.cy;
      const cos = Math.cos(c.turn);
      const sin = Math.sin(c.turn);
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      if (!inRoundedBox(lx, ly, halfW, halfH, 0.035)) {
        if (k > 0 && inRoundedBox(lx, ly, halfW + rim, halfH + rim, 0.035 + rim)) return BG;
        continue;
      }
      if (c.kind === 'back') {
        const stripe = Math.floor((lx + ly) / 0.045) % 2 === 0;
        return stripe ? BACK : BACK2;
      }
      if (c.kind === 'spade' && inSpade(lx + halfW * 0.55, ly + halfH * 0.62, 0.032)) return INK;
      if (c.kind === 'heart' && inHeart(lx + halfW * 0.55, ly + halfH * 0.62, 0.032, false)) return RED;
      if (k === cards.length - 1 && inHeart(lx, ly + 0.02, 0.085, false)) return RED;
      return PAPER;
    }
    return BG;
  };
}

/* --- shikaku: a 4x4 grid split into coloured numbered rectangles ---- */

function shikaku() {
  const n = 4;
  const board = 0.56;
  const origin = (1 - board) / 2;
  const cell = board / n;
  const thin = cell * 0.025;
  const thick = cell * 0.06;
  const digitHeight = cell * 0.56;
  /* Six rectangles tiling the grid, each with its clue and tint colour. */
  const rects = [
    { r: 0, c: 0, w: 2, h: 2, num: 4, cr: 0, cc: 0, colour: BLUE },
    { r: 0, c: 2, w: 2, h: 1, num: 2, cr: 0, cc: 3, colour: ORANGE },
    { r: 1, c: 2, w: 1, h: 1, num: 1, cr: 1, cc: 2, colour: PURPLE },
    { r: 1, c: 3, w: 1, h: 1, num: 1, cr: 1, cc: 3, colour: GREEN },
    { r: 2, c: 0, w: 2, h: 2, num: 4, cr: 3, cc: 0, colour: ORANGE },
    { r: 2, c: 2, w: 2, h: 2, num: 4, cr: 2, cc: 3, colour: BLUE }
  ];
  const owner = (r, c) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return -1;
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (r >= rect.r && r < rect.r + rect.h && c >= rect.c && c < rect.c + rect.w) return i;
    }
    return -1;
  };
  return (x, y) => {
    const bx = x - origin;
    const by = y - origin;
    if (!inRoundedBox(bx - board / 2, by - board / 2, board / 2 + thick, board / 2 + thick, cell * 0.12)) return BG;
    if (bx < 0 || by < 0 || bx > board || by > board) return INK;
    const c = Math.min(n - 1, Math.max(0, Math.floor(bx / cell)));
    const r = Math.min(n - 1, Math.max(0, Math.floor(by / cell)));
    const fx = bx / cell - c;
    const fy = by / cell - r;
    const own = owner(r, c);
    const sides = [[fx * cell, r, c - 1], [(1 - fx) * cell, r, c + 1], [fy * cell, r - 1, c], [(1 - fy) * cell, r + 1, c]];
    for (const [d, nr, nc] of sides) {
      if (d <= thick && owner(nr, nc) !== own) return INK;
    }
    for (const [d] of sides) {
      if (d <= thin) return LINE;
    }
    const rect = rects[own];
    if (r === rect.cr && c === rect.cc) {
      const gx = (fx - 0.5) * cell / digitHeight + 0.3;
      const gy = (fy - 0.5) * cell / digitHeight + 0.5;
      if (inGlyph(rect.num, gx, gy, 0.09)) return INK;
    }
    return mix(PAPER, rect.colour, 0.28);
  };
}

/* --- bridges: a 2x2 board with four numbered islands and bridges ----- */

function bridgesIcon() {
  const n = 2;
  const board = 0.6;
  const origin = (1 - board) / 2;
  const cell = board / n;
  const thin = cell * 0.025;
  const thick = cell * 0.06;
  const digitHeight = cell * 0.5;
  const islands = [
    { r: 0, c: 0, num: 2 },
    { r: 1, c: 0, num: 3 },
    { r: 1, c: 1, num: 1 }
  ];
  const bridges = [
    { r1: 0, c1: 0, r2: 1, c2: 0, n: 2 },
    { r1: 1, c1: 0, r2: 1, c2: 1, n: 1 }
  ];
  const lines = bridges.flatMap((b) => {
    const x1 = origin + (b.c1 + 0.5) * cell;
    const y1 = origin + (b.r1 + 0.5) * cell;
    const x2 = origin + (b.c2 + 0.5) * cell;
    const y2 = origin + (b.r2 + 0.5) * cell;
    const horizontal = b.r1 === b.r2;
    const offsets = b.n === 2 ? [-cell * 0.1, cell * 0.1] : [0];
    return offsets.map((off) => horizontal
      ? [[x1, y1 + off], [x2, y2 + off]]
      : [[x1 + off, y1], [x2 + off, y2]]);
  });
  return (x, y) => {
    const bx = x - origin;
    const by = y - origin;
    if (!inRoundedBox(bx - board / 2, by - board / 2, board / 2 + thick, board / 2 + thick, cell * 0.12)) return BG;
    if (bx < 0 || by < 0 || bx > board || by > board) return INK;
    const c = Math.min(n - 1, Math.max(0, Math.floor(bx / cell)));
    const r = Math.min(n - 1, Math.max(0, Math.floor(by / cell)));
    const fx = bx / cell - c;
    const fy = by / cell - r;
    const sides = [fx * cell, (1 - fx) * cell, fy * cell, (1 - fy) * cell];
    if (sides.some((d) => d <= thin)) return LINE;
    for (const isl of islands) {
      const cx = origin + (isl.c + 0.5) * cell;
      const cy = origin + (isl.r + 0.5) * cell;
      if (Math.hypot(x - cx, y - cy) <= cell * 0.34) {
        const gx = (x - cx) / digitHeight + 0.3;
        const gy = (y - cy) / digitHeight + 0.5;
        if (inGlyph(isl.num, gx, gy, 0.105)) return PAPER;
        return INK;
      }
    }
    for (const [a, b] of lines) {
      if (segmentDistance(x, y, a, b) <= cell * 0.045) return BLUE;
    }
    return PAPER;
  };
}

/* --- lights up: a single glowing lightbulb ---------------------------- */

function lightsUp() {
  const cx = 0.5;
  const cy = 0.385;
  const glassR = 0.15;
  const neckHalf = 0.064;
  const filament = [[0.445, 0.485], [0.445, 0.375], [0.5, 0.435], [0.555, 0.375], [0.555, 0.485]];
  const inGlass = (x, y, pad) => {
    pad = pad || 0;
    if (Math.hypot(x - cx, y - cy) <= glassR + pad) return true;
    return y >= 0.47 && y <= 0.64 && Math.abs(x - cx) <= neckHalf + pad;
  };
  const inBase = (x, y) => inRoundedBox(x - cx, y - 0.695, 0.067, 0.076, 0.026);
  const inContact = (x, y) => inRoundedBox(x - cx, y - 0.79, 0.027, 0.018, 0.012);
  const onFilament = (x, y) => filament.slice(1).some((point, k) =>
    segmentDistance(x, y, filament[k], point) <= 0.012);
  return (x, y) => {
    if (inContact(x, y)) return mix(BLUE, BG, 0.25);
    if (inBase(x, y)) {
      if (Math.abs(y - 0.657) <= 0.008 || Math.abs(y - 0.69) <= 0.008 || Math.abs(y - 0.723) <= 0.008) {
        return mix(BLUE, BG, 0.35);
      }
      return BLUE;
    }
    if (inGlass(x, y, 0.017)) {
      if (!inGlass(x, y, 0)) return ORANGE;
      const shine = Math.hypot(x - 0.448, y - 0.33);
      const fill = mix(ORANGE, PAPER, Math.max(0.5, 0.96 - shine * 1.6));
      if (shine <= 0.028) return PAPER;
      if (onFilament(x, y)) return mix(ORANGE, BG, 0.18);
      return fill;
    }
    const halo = Math.hypot(x - cx, y - cy);
    if (halo < 0.37) return mix(BG, ORANGE, 0.34 * Math.pow(1 - halo / 0.37, 2));
    return BG;
  };
}

const ICONS = [['', launcher], ['suguru/', suguru], ['crowd/', crowd], ['gems/', gems], ['blocks/', blocks], ['bubbles/', bubbles], ['minesweeper/', minesweeper], ['pipes/', pipes], ['takuzu/', takuzu], ['breakout/', breakout], ['2048/', twentyFortyEight], ['stars/', starBattle], ['invaders/', invaders], ['flappy/', flappy], ['nonogram/', nonogram], ['freecell/', freecell], ['yahtzee/', yahtzee], ['tents/', tentje], ['kuromasu/', kuromasu], ['mastermind/', mastermind], ['blackbox/', blackbox], ['solitaire/', solitaire], ['shikaku/', shikaku], ['bridges/', bridgesIcon], ['lightsup/', lightsUp]];
for (const [dir, scene] of ICONS) {
  for (const size of [192, 512]) {
    const name = `${dir}icon-${size}.png`;
    writeFileSync(new URL(`../${name}`, import.meta.url), png(size, render(size, scene())));
    console.log(`wrote ${name}`);
  }
}
