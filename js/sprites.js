/* CHROMA CLASH — hand-built pixel art, rendered as crisp SVG rectangles. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChromaSprites = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Tiny pixel-matrix helpers
  // ---------------------------------------------------------------------------
  function canvas(w, h) {
    return Array.from({ length: h }, () => new Array(w).fill('.'));
  }

  function blankMask(w, h) {
    return Array.from({ length: h }, () => new Array(w).fill(false));
  }

  function eachCell(w, h, fn) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) fn(x, y);
  }

  function rect(mask, x0, y0, x1, y1) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        if (mask[y] && x >= 0 && x < mask[y].length) mask[y][x] = true;
      }
    }
  }

  function ellipse(mask, cx, cy, rx, ry) {
    const h = mask.length, w = mask[0].length;
    eachCell(w, h, (x, y) => {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) mask[y][x] = true;
    });
  }

  function polygon(mask, pts) {
    const h = mask.length, w = mask[0].length;
    let minY = Infinity, maxY = -Infinity;
    pts.forEach((p) => { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(h - 1, Math.ceil(maxY)); y++) {
      const sy = y + 0.5;
      const hits = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) {
          hits.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      }
      hits.sort((a, b) => a - b);
      for (let k = 0; k + 1 < hits.length; k += 2) {
        for (let x = Math.ceil(hits[k] - 0.5); x <= Math.floor(hits[k + 1] - 0.5); x++) {
          if (x >= 0 && x < w) mask[y][x] = true;
        }
      }
    }
  }

  function union(a, b) {
    return a.map((row, y) => row.map((v, x) => v || b[y][x]));
  }

  function mirrorMask(mask) {
    return mask.map((row) => row.slice().reverse());
  }

  function fill(a, mask, fn) {
    for (let y = 0; y < a.length; y++) {
      for (let x = 0; x < a[y].length; x++) {
        if (mask[y][x]) a[y][x] = typeof fn === 'function' ? fn(x, y) : fn;
      }
    }
  }

  /** Draw an inked outline around a union mask (inside the silhouette). */
  function outline(a, mask, ink) {
    ink = ink || 'K';
    const h = a.length, w = a[0].length;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!mask[y][x]) continue;
        const outside = (xx, yy) => yy < 0 || yy >= h || xx < 0 || xx >= w || !mask[yy][xx];
        if (outside(x - 1, y) || outside(x + 1, y) || outside(x, y - 1) || outside(x, y + 1)) {
          a[y][x] = ink;
        }
      }
    }
  }

  /** Overlay cells, but never overwrite the dark outline. */
  function overlay(a, cells, ch) {
    for (const [x, y] of cells) {
      if (a[y] && a[y][x] && a[y][x] !== 'K') a[y][x] = ch;
    }
  }

  function pixelBox(a, x, y, w, h, fn) {
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const ch = fn(xx, yy, w, h);
        if (ch && a[y + yy] && a[y + yy][x + xx] !== undefined) a[y + yy][x + xx] = ch;
      }
    }
  }

  function matrixToSvg(matrix, palette, className, label) {
    const h = matrix.length;
    const w = matrix.reduce((m, row) => Math.max(m, row.length), 0);
    const rects = [];
    for (let y = 0; y < h; y++) {
      const row = matrix[y];
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        if (!ch || ch === '.' || !palette[ch]) { x++; continue; }
        let end = x + 1;
        while (end < row.length && row[end] === ch) end++;
        rects.push('<rect x="' + x + '" y="' + y + '" width="' + (end - x) + '" height="1" fill="' + palette[ch] + '"/>');
        x = end;
      }
    }
    const cls = 'pixel-svg' + (className ? ' ' + className : '');
    const aria = label ? ' role="img" aria-label="' + String(label).replace(/"/g, '&quot;') + '"' : ' aria-hidden="true" focusable="false"';
    return '<svg class="' + cls + '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h +
      '" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges"' + aria + '>' + rects.join('') + '</svg>';
  }

  // ---------------------------------------------------------------------------
  // Rune tiles: seven unmistakable silhouettes with shared pixel shading
  // ---------------------------------------------------------------------------
  const TILE_PALETTES = {
    fire: { K: '#190711', d: '#9b1d45', m: '#ff3e63', l: '#ff7f87', w: '#fff0cf' },
    water: { K: '#061326', d: '#1c6fc4', m: '#4cc3ff', l: '#a8ecff', w: '#ffffff' },
    lightning: { K: '#221405', d: '#b46d19', m: '#ffc83b', l: '#ffe978', w: '#fffbe0' },
    bronze: { K: '#1a0d05', d: '#6e3a17', m: '#b9692f', l: '#e09a5b', w: '#ffe3c2' },
    ward: { K: '#10131c', d: '#6f7b94', m: '#b9c5d9', l: '#e2eaf6', w: '#ffffff' },
    power: { K: '#160a2c', d: '#5a2fb0', m: '#a06bff', l: '#cfaeff', w: '#f6edff' },
    heal: { K: '#061a13', d: '#147445', m: '#36d57b', l: '#8df3a9', w: '#edffdc' }
  };

  const drawn = (rows) => (x, y) => rows[y][x] === '#';
  const TILE_SHAPES = {
    fire: drawn([
      '......##......',
      '.....###......',
      '.....####.....',
      '....#####.....',
      '...######..#..',
      '..#######.##..',
      '..##########..',
      '.############.',
      '.############.',
      '.############.',
      '.############.',
      '..##########..',
      '...########...',
      '....######....'
    ]),
    water: drawn([
      '......##......',
      '.....####.....',
      '....######....',
      '##############',
      '.############.',
      '..##########..',
      '..##########..',
      '..##########..',
      '..##########..',
      '.############.',
      '##############',
      '....######....',
      '.....####.....',
      '......##......'
    ]),
    lightning: drawn([
      '.......######.',
      '......######..',
      '.....######...',
      '....######....',
      '...######.....',
      '..##########..',
      '..#########...',
      '.....#####....',
      '.....####.....',
      '....####......',
      '....###.......',
      '...###........',
      '...##.........',
      '...#..........'
    ]),
    bronze: drawn([
      '..########....',
      '.###########..',
      '.############.',
      '.############.',
      '.############.',
      '.###########..',
      '..########....',
      '.....####.....',
      '.....####.....',
      '.....####.....',
      '.....####.....',
      '.....####.....',
      '.....####.....',
      '.....####.....'
    ]),
    ward: (x, y) => {
      const widths = [5.5, 6.5, 6.5, 6.5, 6.5, 6.5, 5.5, 5.5, 4.5, 4.5, 3.5, 2.5, 1.5, 0.5];
      return Math.abs(x - 6.5) <= widths[y];
    },
    power: (x, y) => {
      const widths = [0.5, 1.5, 1.5, 2.5, 2.5, 3.5, 6.5, 6.5, 3.5, 2.5, 2.5, 1.5, 1.5, 0.5];
      return Math.abs(x - 6.5) <= widths[y];
    },
    heal: (x, y) => (x >= 4 && x <= 9) || (y >= 4 && y <= 9)
  };

  const TILE_GLINTS = {
    fire: [[6, 2], [5, 4], [4, 5], [3, 7], [3, 8], [6, 9], [7, 9], [6, 10], [7, 10]],
    water: [[6, 3], [6, 4], [6, 5], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [7, 3], [7, 4], [7, 5], [7, 6], [7, 7], [7, 8], [7, 9], [7, 10], [4, 5], [5, 6], [9, 5], [8, 6], [4, 8], [5, 7], [9, 8], [8, 7]],
    lightning: [[8, 1], [7, 2], [6, 3], [5, 4], [4, 5], [5, 5]],
    bronze: [[3, 1], [4, 1], [5, 1], [2, 2], [3, 2], [2, 3], [5, 8], [5, 9]],
    ward: [[5, 2], [6, 2], [4, 3], [5, 3], [4, 4], [3, 5], [3, 6], [3, 7], [3, 8]],
    power: [[6, 1], [6, 2], [6, 3], [6, 4], [5, 6], [6, 6], [7, 6], [4, 7]],
    heal: [[5, 1], [6, 1], [5, 2], [5, 5], [6, 5], [4, 5], [3, 5], [5, 6]]
  };

  function buildTile(color) {
    const mat = canvas(14, 14);
    const mask = blankMask(14, 14);
    const inside = TILE_SHAPES[color];
    eachCell(14, 14, (x, y) => {
      if (!inside(x, y)) return;
      mask[y][x] = true;
      const s = (x - 6.5) + (y - 6.5);
      let ch = 'm';
      if (s <= -3.2) ch = 'l';
      else if (s >= 4.2) ch = 'd';
      mat[y][x] = ch;
    });
    for (const [x, y] of TILE_GLINTS[color]) {
      if (mask[y][x]) mat[y][x] = 'w';
    }
    // Keep a chunky 1px ink outline; the white glints may touch it cleanly.
    outline(mat, mask, 'K');
    return mat;
  }

  const TILE_SVG = {};
  for (const color of Object.keys(TILE_PALETTES)) {
    TILE_SVG[color] = matrixToSvg(buildTile(color), TILE_PALETTES[color], 'tile-art');
  }

  /** A duelist's picture. Hurt ones carry red gashes, drawn only over the body. */
  function portrait(a, hurt, palette, className) {
    if (hurt) {
      const h = a.length, w = a[0].length;
      const gash = (x, y, dx, n) => {
        for (let i = 0; i < n; i++) {
          const px = Math.round(w * x) + i * dx, py = Math.round(h * y) + i;
          for (const cx of [px, px + 1]) if (a[py] && a[py][cx] && a[py][cx] !== '.' && a[py][cx] !== 'K') a[py][cx] = '!';
        }
      };
      gash(0.3, 0.5, 1, 4);
      gash(0.7, 0.6, -1, 4);
    }
    return matrixToSvg(a, Object.assign({ '!': '#ff3b57' }, palette), className);
  }

  // ---------------------------------------------------------------------------
  // Enemy 1 — Gloom Slime
  // ---------------------------------------------------------------------------

  function buildSlime(hurt) {
    const W = 24, H = 24;
    const a = canvas(W, H);
    const bodyM = blankMask(W, H);
    const body = (x, y) => {
      const dx = (x - 11.5) / 9.8, dy = (y - 15.2) / 7.6;
      return dx * dx + dy * dy <= 1 && y <= 22;
    };
    eachCell(W, H, (x, y) => { if (body(x, y)) bodyM[y][x] = true; });
    // A flat, grounded puddle bottom.
    rect(bodyM, 4, 21, 19, 22);

    const leavesM = blankMask(W, H);
    ellipse(leavesM, 7.8, 5.6, 3.4, 1.9);
    ellipse(leavesM, 15.8, 5.1, 3.7, 1.9);
    const stemM = blankMask(W, H);
    rect(stemM, 11, 4, 12, 8);
    const allM = union(union(bodyM, leavesM), stemM);

    // Body shading: lime crown, jade middle, dark teal foot.
    eachCell(W, H, (x, y) => {
      if (!bodyM[y][x]) return;
      const nx = (x - 11.5) / 10, ny = (y - 15.2) / 8;
      let ch = 'm';
      if (ny > 0.58) ch = 'd';
      else if (nx + ny < -0.72) ch = 'l';
      if (y >= 21) ch = 'd';
      a[y][x] = ch;
    });
    // A soft top-left shine blob.
    eachCell(W, H, (x, y) => {
      const dx = (x - 8) / 2.4, dy = (y - 12.4) / 1.8;
      if (bodyM[y][x] && dx * dx + dy * dy <= 1) a[y][x] = 'l';
    });
    fill(a, leavesM, (x, y) => {
      if (x < 7 && y <= 5) return 'l';
      if (y >= 6 || x > 15) return 'd';
      return 'm';
    });
    fill(a, stemM, (x) => (x === 11 ? 'm' : 'd'));
    outline(a, allM, 'K');

    // Face — inside the silhouette.
    pixelBox(a, 6, 13, 4, 4, (xx, yy) => (xx === 3 ? 'E' : (yy === 0 ? 'w' : 'W')));
    pixelBox(a, 14, 13, 4, 4, (xx, yy) => (xx === 0 ? 'E' : (yy === 0 ? 'w' : 'W')));
    // pupils (the white boxes sit over the shading, outline untouched)
    a[14][7] = 'E'; a[14][8] = 'E'; a[15][7] = 'E'; a[15][8] = 'E';
    a[14][15] = 'E'; a[14][16] = 'E'; a[15][15] = 'E'; a[15][16] = 'E';
    a[14][7] = 'E';
    // shiny eye corners
    a[13][6] = 'w'; a[13][14] = 'w';
    // happy little fang-mouth
    a[17][10] = 'E'; a[17][11] = 'E'; a[17][12] = 'E'; a[17][13] = 'E';
    a[18][11] = 'p'; a[18][12] = 'p'; a[16][10] = 'd'; a[16][13] = 'd';
    // cheek pixels
    a[16][4] = 'p'; a[16][19] = 'p';

    return portrait(a, hurt, {
      K: '#07140f', m: '#36c972', l: '#94f58e', d: '#17794f',
      W: '#f5ffe4', E: '#0a1b21', w: '#ffffff', p: '#ff7ca1'
    }, 'enemy-art enemy-art--slime');
  }

  // ---------------------------------------------------------------------------
  // Enemy 2 — Cinder Bat
  // ---------------------------------------------------------------------------
  function buildBat(hurt) {
    const W = 24, H = 24;
    const a = canvas(W, H);
    const bodyM = blankMask(W, H);
    ellipse(bodyM, 11.5, 13.2, 3.7, 5.4);
    ellipse(bodyM, 11.5, 9.4, 4.8, 4.2);
    const earL = blankMask(W, H);
    polygon(earL, [[7, 8], [6, 2], [11, 5]]);
    const earsM = union(earL, mirrorMask(earL));

    const wingL = blankMask(W, H);
    polygon(wingL, [
      [8, 10], [5, 8], [2, 7], [0, 8], [0, 12], [2, 11],
      [2, 15], [4, 12], [5, 17], [7, 13], [9, 15]
    ]);
    const wingsM = union(wingL, mirrorMask(wingL));
    const allM = union(union(bodyM, earsM), wingsM);

    // Bat wings: hot ember orange with a dark underside.
    eachCell(W, H, (x, y) => {
      if (!wingsM[y][x] || bodyM[y][x]) return;
      const outer = Math.min(x, 23 - x);
      let ch = 'o';
      if (y >= 12 && outer <= 5) ch = 'r';
      if (y <= 9 && outer >= 1) ch = 'a';
      if (y === 14 || y === 16) ch = 'r';
      a[y][x] = ch;
    });

    // Ears + body.
    eachCell(W, H, (x, y) => {
      if (earsM[y][x] && !bodyM[y][x]) a[y][x] = (x <= 7 || x >= 16) ? 'l' : 'o';
      if (bodyM[y][x]) {
        let ch = 'm';
        if (y >= 15) ch = 'd';
        else if (x + y <= 20) ch = 'l';
        a[y][x] = ch;
      }
    });
    // warm inner ears
    a[5][8] = 'r'; a[5][15] = 'r';

    outline(a, allM, 'K');

    // Angry yellow eyes with slit pupils.
    pixelBox(a, 8, 8, 3, 3, (xx) => (xx === 1 ? 'E' : 'Y'));
    pixelBox(a, 13, 8, 3, 3, (xx) => (xx === 1 ? 'E' : 'Y'));
    a[8][8] = 'K'; a[8][15] = 'K';
    // Fangy grin.
    a[11][10] = 'W'; a[11][13] = 'W';
    a[12][11] = 'E'; a[12][12] = 'E';
    // Belly embers.
    a[15][11] = 'a'; a[15][12] = 'a'; a[13][10] = 'o'; a[13][13] = 'o';

    return portrait(a, hurt, {
      K: '#160a1f', m: '#7f3ace', l: '#b97dff', d: '#4a2274',
      o: '#ff7b3f', r: '#c94b2c', a: '#ffd05a',
      Y: '#ffe653', W: '#fff7e4', E: '#1a0b22'
    }, 'enemy-art enemy-art--bat');
  }

  // ---------------------------------------------------------------------------
  // Enemy 3 — Hexcap
  // ---------------------------------------------------------------------------
  function buildShroom(hurt) {
    const W = 24, H = 24;
    const a = canvas(W, H);
    const stemM = blankMask(W, H);
    rect(stemM, 8, 10, 15, 19);
    ellipse(stemM, 11.5, 19.5, 5, 2.8);
    rect(stemM, 13, 14, 16, 15);
    rect(stemM, 7, 15, 10, 16);

    const capM = blankMask(W, H);
    eachCell(W, H, (x, y) => {
      const dx = (x - 11.5) / 10.8, dy = (y - 10.2) / 7.8;
      if (y <= 11 && dx * dx + dy * dy <= 1) capM[y][x] = true;
    });
    rect(capM, 2, 10, 21, 11);
    const allM = union(capM, stemM);

    // Stem — warm parchment with a shaded right side.
    eachCell(W, H, (x, y) => {
      if (!stemM[y][x]) return;
      a[y][x] = (x <= 10 && y <= 19) ? 's' : 't';
    });
    if (stemM[19][8]) a[19][8] = 's';

    // Cap — hot magenta with a plum underside.
    eachCell(W, H, (x, y) => {
      if (!capM[y][x]) return;
      const s = (x - 11.5) / 11 + (y - 10) / 8;
      a[y][x] = s < -0.55 ? 'l' : (s > 0.62 ? 'd' : 'm');
    });
    // Glowing toadstool spots.
    const spots = [
      [5, 7, 4, 3], [14, 5, 3, 3], [16, 8, 2, 2], [9, 9, 2, 1], [3, 10, 2, 1], [11, 4, 2, 2]
    ];
    for (const [sx, sy, sw, sh] of spots) {
      pixelBox(a, sx, sy, sw, sh, (xx, yy, ww, hh) => {
        const corner = (xx === 0 || xx === ww - 1) && (yy === 0 || yy === hh - 1);
        return corner ? 'c' : 'W';
      });
    }
    // A darker underside seam.
    for (let x = 3; x <= 20; x++) if (x < 6 || x > 17) a[10][x] = 'd';

    outline(a, allM, 'K');

    // Face on the stem.
    a[15][9] = 'E'; a[15][10] = 'E'; a[15][13] = 'E'; a[15][14] = 'E';
    a[16][9] = 'E'; a[16][10] = 'w'; a[16][13] = 'w'; a[16][14] = 'E';
    a[18][11] = 'E'; a[18][12] = 'E'; a[17][10] = 'E'; a[17][13] = 'E';
    // rosy cheeks
    a[17][8] = 'p'; a[17][15] = 'p';
    // leaf feet
    a[21][8] = 'm'; a[21][9] = 'm'; a[21][14] = 'm'; a[21][15] = 'm';

    return portrait(a, hurt, {
      K: '#1b0a24', m: '#cf4cbd', l: '#ff8adb', d: '#7f2b9d', W: '#ffe9c4',
      c: '#efbd85', s: '#e8c690', t: '#b18a64', E: '#20102b', w: '#ffffff', p: '#ff7ca4'
    }, 'enemy-art enemy-art--shroom');
  }

  // ---------------------------------------------------------------------------
  // Enemy 4 — Rift Knight (the recurring boss)
  // ---------------------------------------------------------------------------
  function buildKnight(hurt) {
    const W = 24, H = 24;
    const a = canvas(W, H);
    const mask = blankMask(W, H);
    const zone = canvas(W, H);

    function paint(x, y, ch) {
      if (y < 0 || y >= H || x < 0 || x >= W) return;
      mask[y][x] = true;
      zone[y][x] = ch || 'm';
    }
    function box(x0, y0, x1, y1, ch) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) paint(x, y, ch);
    }
    function mirrorPaint(x0, y0, x1, y1, ch) {
      box(x0, y0, x1, y1, ch);
      box(23 - x1, y0, 23 - x0, y1, ch);
    }

    // Flowing cape behind the armor (left side pops, right side keeps silhouette).
    for (let y = 11; y <= 19; y++) {
      const spread = y >= 15 ? Math.max(0, y - 15) : 0;
      for (let x = 3 - spread; x <= 6; x++) paint(x, y, 'p');
      if (y <= 16) for (let x = 17; x <= 18 + Math.min(2, y - 13); x++) paint(x, y, 'p');
    }

    // Boots and legs.
    box(7, 17, 10, 21, 'm'); box(13, 17, 16, 21, 'm');
    box(6, 22, 10, 23, 'd'); box(13, 22, 17, 23, 'd');
    // Torso, waist, belt.
    box(6, 9, 17, 14, 'm'); box(8, 15, 15, 16, 'd');
    // Pauldrons.
    mirrorPaint(3, 9, 7, 12, 'm');
    // Arms / gauntlets.
    mirrorPaint(3, 13, 5, 16, 'd');

    // Helmet block + jaw.
    box(9, 2, 14, 3, 'm'); box(8, 4, 15, 4, 'm');
    box(7, 5, 16, 8, 'm'); box(8, 9, 15, 9, 'd');

    // Horns (gold).
    box(5, 3, 6, 4, 'g'); box(6, 5, 7, 6, 'g'); box(7, 7, 7, 8, 'g');
    box(17, 3, 18, 4, 'g'); box(16, 5, 17, 6, 'g'); box(16, 7, 16, 8, 'g');

    // Plume of magenta fire.
    box(11, 0, 12, 0, 'r'); box(10, 1, 13, 2, 'r'); box(11, 3, 12, 3, 'r');

    // Sword arm on the right: gauntlet, grip, guard, blade, point.
    box(18, 13, 19, 14, 'l');
    box(20, 15, 21, 16, 'h');
    box(18, 14, 23, 14, 'g'); // crossguard
    box(20, 4, 21, 13, 'W');
    box(20, 2, 20, 3, 'W'); // tip
    box(21, 4, 21, 13, 'c');

    // Armor shading inside the painted zones.
    eachCell(W, H, (x, y) => {
      if (!mask[y][x]) return;
      let ch = zone[y][x];
      if (ch === 'm') {
        if (x <= 8 && y >= 9 && y <= 16) ch = 'l';
        else if (x >= 15 && y >= 12) ch = 'd';
        else if (y >= 19) ch = 'd';
      }
      if (ch === 'p') {
        if (y >= 17) ch = 'e';
        else if (x <= 4) ch = 'r';
      }
      if (ch === 'g' && y <= 4) ch = 'a';
      a[y][x] = ch;
    });

    outline(a, mask, 'K');

    // Glowing visor — the knight's only soft spot.
    overlay(a, [[8, 6], [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [15, 6]], 'c');
    overlay(a, [[9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6]], 'W');
    overlay(a, [[8, 7], [9, 7], [14, 7], [15, 7]], 'd');
    overlay(a, [[12, 6]], 'K'); // a fierce eye slit
    // Chest core.
    overlay(a, [[11, 11], [12, 11], [11, 12], [12, 12]], 'c');
    overlay(a, [[11, 11], [12, 11]], 'W');
    // Belt buckle.
    overlay(a, [[11, 15], [12, 15], [11, 16], [12, 16]], 'g');
    // Pauldron rims.
    overlay(a, [[4, 11], [5, 11], [6, 11], [17, 11], [18, 11], [19, 11]], 'g');
    // Sword blade highlight and glint.
    overlay(a, [[20, 5], [20, 6], [20, 7]], 'W');
    overlay(a, [[21, 8], [21, 9], [21, 10]], 'c');

    return portrait(a, hurt, {
      K: '#0b0919', m: '#4d3f96', l: '#8e82e8', d: '#2b235f',
      g: '#e2ac3c', a: '#ffe27a', p: '#9d2f8d', e: '#5a1b6f', r: '#ff4b9b',
      c: '#42e1ff', W: '#eefcff', h: '#7a4f32'
    }, 'enemy-art enemy-art--knight');
  }

  // ---------------------------------------------------------------------------
  // The Wayfarer — hero portrait
  // ---------------------------------------------------------------------------
  function buildHero(hurt) {
    const W = 18, H = 22;
    const a = canvas(W, H);
    const mask = blankMask(W, H);
    const hoodM = blankMask(W, H);
    ellipse(hoodM, 8.5, 5.2, 5.3, 5.5);
    rect(hoodM, 4, 5, 13, 8);
    const bodyM = blankMask(W, H);
    polygon(bodyM, [[5, 9], [12, 9], [13, 11], [14, 15], [13, 17], [4, 17], [3, 15], [4, 11]]);
    const legL = blankMask(W, H); rect(legL, 4, 17, 7, 20);
    const legR = blankMask(W, H); rect(legR, 10, 17, 13, 20);
    const scarfTail = blankMask(W, H);
    polygon(scarfTail, [[13, 9], [16, 10], [17, 12], [15, 13], [13, 11]]);
    const allM = hoodM.map((row, y) => row.map((v, x) => v || bodyM[y][x] || legL[y][x] || legR[y][x] || scarfTail[y][x]));

    // Hood and cloak.
    fill(a, hoodM, (x, y) => {
      if (x <= 6 && y >= 3 && y <= 7) return 'j';
      if (x >= 11 && y >= 6) return 'd';
      return 'h';
    });
    // Face opening.
    eachCell(W, H, (x, y) => {
      if (y >= 3 && y <= 7 && x >= 6 && x <= 11) a[y][x] = 'f';
    });
    // fringe
    for (let x = 6; x <= 11; x++) a[3][x] = 'h';
    a[4][6] = 'h'; a[4][11] = 'h';
    // eyes
    a[5][7] = 'E'; a[5][10] = 'E';
    a[5][6] = 'f'; a[5][11] = 'f';
    // cheeks
    a[6][6] = 'p'; a[6][11] = 'p';
    if (hurt) {
      // One eye shut, a bandage and a cut.
      a[5][10] = 'p'; a[6][11] = '!'; a[7][10] = '!';
      for (let x = 5; x <= 12; x++) a[3][x] = x === 10 ? '!' : 'w';
    }
    // Cloak body shading.
    fill(a, bodyM, (x, y) => {
      if (y === 8 || y === 9) return 'c';
      if (x <= 6) return 'l';
      if (x >= 11) return 'd';
      return 'm';
    });
    // Scarf folds.
    for (let x = 4; x <= 13; x++) {
      if (bodyM[8][x]) a[8][x] = (x % 3 === 0) ? 'C' : 'c';
      if (bodyM[9][x]) a[9][x] = (x % 4 === 1) ? 'C' : 'c';
    }
    fill(a, scarfTail, (x, y) => (y <= 10 ? 'c' : 'C'));
    // Belt with a tiny rune.
    for (let x = 5; x <= 12; x++) if (bodyM[15][x] || bodyM[14][x]) a[14][x] = 'g';
    if (a[14][8] && a[14][8] !== 'K') a[14][8] = 'C';
    if (a[14][9] && a[14][9] !== 'K') a[14][9] = 'C';
    // Legs + boots.
    fill(a, legL, (x, y) => (y >= 19 ? 'b' : 'd'));
    fill(a, legR, (x, y) => (y >= 19 ? 'b' : 'd'));
    a[20][4] = 'b'; a[20][7] = 'b'; a[20][10] = 'b'; a[20][13] = 'b';

    outline(a, allM, 'K');

    return portrait(a, hurt, {
      K: '#0f0a20', h: '#533a9c', j: '#7758ce', d: '#2b2467', m: '#3e43a0', l: '#6a72da',
      f: '#ffd0a6', p: '#ff8c93', E: '#19112e', c: '#37d8e7', C: '#aaf8ff',
      g: '#ffd35a', b: '#8d533c', w: '#f4ecdc'
    }, 'hero-art');
  }

  const enemies = (hurt) => ({ slime: buildSlime(hurt), bat: buildBat(hurt), shroom: buildShroom(hurt), knight: buildKnight(hurt) });
  const ENEMY_SVG = enemies(false), HURT_ENEMY_SVG = enemies(true);
  const HERO_SVG = buildHero(false), HURT_HERO_SVG = buildHero(true);

  const ITEM_PALETTE = { K: '#0a0717', g: '#9aa7c7', w: '#ffffff', c: '#a9713c', r: '#ff4165', p: '#ff8b94', o: '#ff8a3d', y: '#ffd348', t: '#f0d9a8', d: '#b98b4e', b: '#3f6fd8' };
  const ITEM_SVG = {
    potion: ['....KKKK....', '....KccK....', '...KKggKK...', '....KwgK....', '...KgwggK...', '..KgwgggwK..', '.KrrrrrrrrK.', '.KrprrrrrrK.', '.KrprrrrrrK.', '.KrrrrrrrrK.', '..KrrrrrrK..', '...KKKKKK...'],
    flask: ['......Ky....', '.....KoyK...', '....KoK.....', '....KccK....', '...KKggKK...', '..KoooyooK..', '.KooyyyoooK.', '.KoyywyyooK.', '.KoyywwyyoK.', '.KooyyyyooK.', '..KooooooK..', '...KKKKKK...'],
    scroll: ['.KKKKKKKKKK.', 'KdttttttttdK', '.KKKKKKKKKK.', '..KttttttK..', '..KtbbtttK..', '..KtttbbtK..', '..KtbbtttK..', '..KtttbbtK..', '..KttttttK..', '.KKKKKKKKKK.', 'KdttttttttdK', '.KKKKKKKKKK.']
  };
  Object.keys(ITEM_SVG).forEach((id) => { ITEM_SVG[id] = matrixToSvg(ITEM_SVG[id], ITEM_PALETTE); });
  const item = (id) => ITEM_SVG[id];

  function tile(color, className) {
    let svg = TILE_SVG[color] || TILE_SVG.fire;
    if (className) svg = svg.replace('class="pixel-svg tile-art"', 'class="pixel-svg tile-art ' + className + '"');
    return svg;
  }

  function enemy(kind, hurt) {
    const art = hurt ? HURT_ENEMY_SVG : ENEMY_SVG;
    return art[kind] || art.slime;
  }

  function hero(hurt) { return hurt ? HURT_HERO_SVG : HERO_SVG; }

  // A row of tiny runes used in empty-state decor and the title lockup.
  function runeRow(cls) {
    return ['fire', 'water', 'lightning', 'bronze'].map((c) => '<span class="rune-chip rune-chip--' + c + ' ' + (cls || '') + '">' + tile(c) + '</span>').join('');
  }

  return {
    TILE_PALETTES, TILE_SVG, ENEMY_SVG, HERO_SVG,
    tile, enemy, hero, item, runeRow, matrixToSvg,
    _debug: { buildTile, buildSlime, buildBat, buildShroom, buildKnight, buildHero }
  };
});
