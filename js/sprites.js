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
  // The rest of the realms. Each monster is a stack of shapes: [draw the mask, colour it].
  // ---------------------------------------------------------------------------
  const both = (draw) => (m) => { const half = blankMask(24, 24); draw(half); const pair = union(half, mirrorMask(half)); eachCell(24, 24, (x, y) => { if (pair[y][x]) m[y][x] = true; }); };
  /** Light from the top left: bright, middle and dark letters. */
  const shade = (l, m, d, lo = 17, hi = 29) => (x, y) => (x + y <= lo ? l : x + y >= hi ? d : m);

  function layered(layers, details) {
    const a = canvas(24, 24);
    let all = blankMask(24, 24);
    for (const [draw, colour] of layers) {
      const m = blankMask(24, 24);
      draw(m);
      fill(a, m, typeof colour === 'string' ? () => colour : colour);
      all = union(all, m);
    }
    outline(a, all, 'K');
    for (const [ch, ...cells] of details) cells.forEach(([x, y]) => { a[y][x] = ch; });
    return a;
  }
  const row = (y, x0, x1) => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y]);
  const pair = (...cells) => cells.concat(cells.map(([x, y]) => [23 - x, y]));

  const MONSTERS = {
    // A walking stump crowned with thorns.
    thorn: {
      art: () => layered([
        [both((m) => { polygon(m, [[8, 8], [3, 5], [1, 0], [4, 3], [6, 1], [7, 5], [11, 7]]); }), (x, y) => (y < 3 ? 'l' : 'g')],
        [both((m) => { polygon(m, [[6, 11], [1, 12], [0, 18], [3, 19], [3, 15], [7, 15]]); rect(m, 5, 20, 9, 22); rect(m, 3, 22, 9, 22); }), shade('b', 'b', 'd', 12, 33)],
        [(m) => { rect(m, 6, 7, 17, 20); rect(m, 7, 6, 16, 6); }, (x, y) => (x <= 8 ? 'c' : x >= 15 || (x + y) % 7 === 0 ? 'd' : 'b')],
        [(m) => { ellipse(m, 11.5, 6.5, 6.5, 2.4); }, (x, y) => (y <= 5 ? 'l' : 'g')]
      ], [
        ['E', ...pair([8, 11], [9, 11], [10, 12], [8, 12], [9, 12], [8, 13], [9, 13])], ['r', ...pair([9, 12], [8, 12])], ['y', ...pair([9, 12])],
        ['E', ...row(16, 8, 15), ...row(17, 9, 14)], ['w', [9, 16], [11, 17], [12, 17], [14, 16]],
        ['r', ...pair([4, 4], [6, 3], [9, 5])], ['l', [7, 19], [16, 9], [7, 9]]
      ]),
      palette: { K: '#120b0a', b: '#8a5a35', c: '#b98050', d: '#56331f', g: '#3f9a4a', l: '#8fdc62', E: '#1a0d0b', r: '#ff4f5e', y: '#ffd348', w: '#fff0cf' }
    },
    // A flame of cold air with a mask for a face.
    wisp: {
      art: () => layered([
        [(m) => { polygon(m, [[11, 0], [16, 5], [20, 7], [21, 13], [18, 18], [14, 20], [15, 23], [9, 22], [5, 18], [2, 13], [4, 7], [8, 6]]); }, (x, y) => (y > 18 ? 'd' : x < 6 || x > 17 ? 'm' : 'l')],
        [(m) => { ellipse(m, 11.5, 12, 5.6, 5.2); }, 'w'],
        [(m) => { polygon(m, [[1, 2], [3, 4], [1, 6], [0, 4]]); polygon(m, [[21, 1], [23, 3], [21, 5], [19, 3]]); polygon(m, [[20, 19], [22, 21], [20, 23], [18, 21]]); }, 'l']
      ], [
        ['E', ...pair([8, 11], [9, 11], [8, 12], [9, 12], [8, 13], [9, 13])], ['c', ...pair([9, 13], [8, 13])],
        ['E', [11, 15], [12, 15], [11, 16], [12, 16]], ['m', ...pair([7, 9], [6, 15])], ['w', [11, 3], [11, 4], [12, 5], [5, 9], [5, 10]]
      ]),
      palette: { K: '#071428', l: '#8fe3ff', m: '#3fa4ee', d: '#245fb8', w: '#f0fcff', E: '#0c2247', c: '#39d6ff' }
    },
    // A shell of crystals on six legs.
    crab: {
      art: () => layered([
        [both((m) => { polygon(m, [[5, 15], [1, 17], [0, 21], [2, 21], [3, 18], [6, 18]]); polygon(m, [[7, 17], [4, 19], [4, 23], [6, 23], [6, 20], [9, 19]]); }), 'd'],
        [both((m) => { ellipse(m, 3, 10, 2.9, 3.2); rect(m, 4, 12, 7, 14); }), (x, y) => (y <= 8 ? 'p' : 'o')],
        [(m) => { polygon(m, [[5, 11], [6, 4], [9, 7], [11, 0], [14, 6], [17, 3], [19, 11]]); }, (x, y) => ((x * 2 + y) % 5 < 2 ? 'w' : x < 12 ? 'l' : 'm')],
        [(m) => { ellipse(m, 11.5, 14.5, 7.5, 4.7); }, (x, y) => (y <= 12 ? 'p' : y >= 17 ? 'd' : 'o')]
      ], [
        ['K', [2, 7], [3, 7], [3, 8], [20, 7], [21, 7], [20, 8]],
        ['w', ...pair([8, 13], [9, 13], [8, 14], [9, 14])], ['E', ...pair([9, 13], [9, 14])],
        ['E', ...row(17, 10, 13)], ['p', [6, 15], [17, 15]]
      ]),
      palette: { K: '#0c1030', o: '#5d74dd', p: '#97aefc', d: '#37429a', l: '#a5f3ff', m: '#4bc0e8', w: '#f4ffff', E: '#0b1030' }
    },
    // A long neck, folded wings and a frozen crest.
    wyrm: {
      art: () => layered([
        [(m) => { polygon(m, [[13, 12], [17, 3], [23, 1], [22, 7], [23, 12], [20, 11], [20, 16], [17, 14], [15, 18]]); }, (x, y) => ((x + y) % 6 === 0 ? 'm' : 'd')],
        [(m) => { ellipse(m, 12, 18, 7.5, 4.8); polygon(m, [[16, 18], [21, 18], [23, 21], [22, 23], [16, 22]]); }, shade('l', 'm', 'd', 26, 35)],
        [(m) => { polygon(m, [[6, 18], [7, 8], [13, 7], [14, 18]]); }, shade('l', 'm', 'd', 19, 28)],
        [(m) => { polygon(m, [[7, 15], [8, 10], [10, 10], [10, 21], [8, 21]]); }, 'w'],
        [(m) => { polygon(m, [[7, 3], [8, 0], [10, 3], [13, 0], [13, 4], [17, 2], [14, 8]]); }, 'c'],
        [(m) => { ellipse(m, 9, 6, 5, 3.3); rect(m, 1, 6, 8, 9); }, (x, y) => (y <= 4 ? 'l' : y >= 9 ? 'd' : 'm')]
      ], [
        ['y', [7, 5], [8, 5], [7, 4]], ['E', [8, 5], [2, 6]], ['E', ...row(8, 1, 6)], ['w', [2, 9], [4, 9], [6, 9], [3, 7]],
        ['d', [8, 13], [9, 13], [8, 16], [9, 16], [8, 19], [9, 19]], ['w', [6, 22], [8, 22], [15, 22]]
      ]),
      palette: { K: '#06122c', l: '#9ce9ff', m: '#3c94df', d: '#21539f', w: '#eefbff', c: '#c9f6ff', y: '#ffe14d', E: '#071226' }
    },
    // Slabs of slag with a furnace in the chest.
    golem: {
      art: () => layered([
        [both((m) => { rect(m, 5, 17, 9, 22); rect(m, 4, 21, 9, 22); }), (x, y) => (y >= 21 ? 'd' : 'm')],
        [both((m) => { rect(m, 0, 8, 5, 12); rect(m, 1, 12, 4, 15); rect(m, 0, 15, 5, 19); }), (x, y) => (y === 8 || y === 15 ? 'l' : x % 11 > 3 ? 'd' : 'm')],
        [(m) => { polygon(m, [[5, 7], [18, 7], [20, 11], [17, 18], [6, 18], [3, 11]]); }, shade('l', 'm', 'd', 18, 29)],
        [(m) => { rect(m, 8, 2, 15, 7); rect(m, 7, 4, 16, 6); }, (x, y) => (y <= 3 ? 'l' : 'm')]
      ], [
        ['o', ...pair([8, 5], [9, 5], [10, 5])], ['y', ...pair([9, 5])],
        ['o', ...row(10, 10, 13), ...row(14, 10, 13), ...pair([9, 11], [9, 12], [9, 13])], ['y', ...row(11, 10, 13), ...row(12, 10, 13), ...row(13, 10, 13)], ['w', [11, 12], [12, 12]],
        ['o', [5, 10], [6, 11], [6, 12], [17, 14], [16, 15], [18, 10], [2, 10], [3, 11], [21, 17], [20, 16], [7, 19], [15, 20]]
      ]),
      palette: { K: '#150b0c', l: '#8f7b79', m: '#5e4d50', d: '#3b2e35', o: '#ff6a2b', y: '#ffc53d', w: '#fff4c8' }
    },
    // A smith in an iron mask, hammer raised.
    titan: {
      art: () => layered([
        [both((m) => { rect(m, 6, 18, 10, 23); }), (x, y) => (y >= 22 ? 'd' : 'm')],
        [(m) => { rect(m, 19, 6, 22, 21); }, 'h'],
        [(m) => { rect(m, 17, 1, 23, 6); }, (x, y) => (y <= 2 ? 'l' : x >= 22 ? 'd' : 'm')],
        [both((m) => { ellipse(m, 3.5, 11, 3.4, 3.2); rect(m, 1, 12, 4, 17); }), (x, y) => (y <= 9 ? 'a' : y >= 16 ? 'd' : 'o')],
        [(m) => { polygon(m, [[5, 9], [18, 9], [19, 13], [17, 19], [6, 19], [4, 13]]); }, shade('a', 'o', 'r', 18, 27)],
        [(m) => { polygon(m, [[7, 13], [16, 13], [17, 21], [6, 21]]); }, (x, y) => (y >= 19 ? 'd' : 'h')],
        [(m) => { rect(m, 7, 3, 15, 10); rect(m, 8, 2, 14, 2); }, (x) => (x <= 8 ? 'l' : x >= 14 ? 'd' : 'm')],
        [(m) => { polygon(m, [[8, 2], [7, 0], [10, 1], [11, 0], [13, 1], [15, 0], [14, 2]]); }, 'y']
      ], [
        ['K', ...row(5, 8, 14), [11, 7], [9, 8], [13, 8], [11, 9], [9, 9], [13, 9]], ['y', [9, 5], [10, 5], [12, 5], [13, 5]], ['w', [9, 5], [13, 5]],
        ['y', [11, 15], [12, 15], [11, 16], [12, 16]], ['o', [18, 4], [19, 3], [20, 4], [21, 3]], ['y', [19, 4]]
      ]),
      palette: { K: '#170a0a', o: '#d4532e', a: '#ff9350', r: '#8c2b27', l: '#b7bdcc', m: '#737a90', d: '#3f4356', h: '#6b3f28', y: '#ffd348', w: '#fff8d6' }
    },
    // One eye, and too many arms.
    eye: {
      art: () => layered([
        [both((m) => { polygon(m, [[6, 15], [3, 18], [4, 21], [1, 23], [1, 21], [1, 17], [5, 13]]); polygon(m, [[9, 17], [8, 20], [9, 23], [6, 22], [6, 18]]); polygon(m, [[5, 6], [2, 4], [2, 1], [0, 3], [1, 7], [5, 10]]); }), (x, y) => ((x + y) % 4 === 0 ? 'p' : 'd')],
        [(m) => { ellipse(m, 11.5, 10.5, 8.6, 8.3); }, shade('l', 'm', 'd', 15, 28)],
        [(m) => { ellipse(m, 11.5, 10.5, 6.6, 4.9); }, 'w'],
        [(m) => { ellipse(m, 11.5, 10.5, 3.3, 4.2); }, (x, y) => (y <= 9 ? 'p' : 'r')]
      ], [
        ['E', ...[7, 8, 9, 10, 11, 12, 13, 14].flatMap((y) => [[11, y], [12, y]])], ['w', [10, 8], [10, 9]],
        ['r', [6, 9], [7, 12], [16, 9], [17, 11]], ['l', [8, 3], [9, 3], [7, 4]]
      ]),
      palette: { K: '#0d0620', l: '#a57bff', m: '#6a3cc4', d: '#3c2180', w: '#fbeeff', p: '#ff6fd8', r: '#c52d9a', E: '#12051f' }
    },
    // The Wayfarer's own outline, hollowed out.
    shade: {
      art: () => layered([
        [(m) => { polygon(m, [[19, 8], [23, 5], [22, 10], [23, 14], [18, 14]]); polygon(m, [[5, 9], [1, 11], [0, 15], [3, 14], [6, 15]]); }, 'd'],
        [(m) => { polygon(m, [[7, 10], [16, 10], [19, 16], [20, 22], [17, 20], [15, 23], [12, 20], [9, 23], [7, 20], [3, 22], [4, 16]]); }, (x, y) => (x <= 7 ? 'l' : x >= 16 || y >= 20 ? 'd' : 'm')],
        [(m) => { ellipse(m, 11.5, 6.5, 6.2, 6); polygon(m, [[8, 2], [14, 0], [16, 3]]); }, shade('l', 'm', 'd', 13, 24)],
        [(m) => { ellipse(m, 11.5, 7.5, 4, 3.9); }, 'E']
      ], [
        ['c', ...pair([9, 7], [10, 8]), [9, 7], [14, 7]], ['w', [9, 7], [14, 7]],
        ['c', ...row(13, 8, 15), [11, 15], [12, 16], [11, 17], [12, 18]], ['c', [5, 19], [18, 18], [1, 13], [21, 8]]
      ]),
      palette: { K: '#05030d', l: '#56508f', m: '#332c66', d: '#1d1742', E: '#07040f', c: '#37e8d8', w: '#e9fffb' }
    }
  };

  const buildMonster = (kind, hurt) => portrait(MONSTERS[kind].art(), hurt, MONSTERS[kind].palette, 'enemy-art enemy-art--' + kind);

  // ---------------------------------------------------------------------------
  // The Wayfarer — hero portrait
  // ---------------------------------------------------------------------------
  // One palette per look: cloak, leather and bronze, silver plate, then gold with lit runes.
  const HERO_LOOKS = [
    {},
    { h: '#2f7d55', j: '#58b67d', d: '#1b4a3b', m: '#2c6a55', l: '#58a57c', s: '#d98746', S: '#8a4c20' },
    { h: '#3b6fb5', j: '#7fb5ee', d: '#27406f', m: '#8fa3c4', l: '#dbe8f8', s: '#eef5ff', S: '#8796b5', b: '#5b6784' },
    { h: '#5a2f9e', j: '#a777ff', d: '#7a4a18', m: '#d79a35', l: '#ffe28a', s: '#fff0a8', S: '#d98a2c', c: '#ff5fc4', C: '#ffc1ee', b: '#a8651f' },
    { h: '#ffc93c', j: '#fff3b0', d: '#b8741a', m: '#ffe28a', l: '#ffffff', s: '#ffffff', S: '#ffd348', c: '#37e8d8', C: '#d5fffa', b: '#d98a2c' }
  ];
  function buildHero(hurt, look = 0) {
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

    if (look) {
      // Shoulder plates, a wider belt, and from the second look a crest and greaves.
      rect(allM, 2, 10, 4, 11); rect(allM, 13, 10, 15, 11);
      for (const x of [2, 3, 4, 13, 14, 15]) { a[10][x] = 's'; a[11][x] = 'S'; }
      for (let x = 5; x <= 12; x++) a[14][x] = x === 8 || x === 9 ? 'C' : 'g';
    }
    if (look >= 2) {
      allM[0][8] = allM[0][9] = true;
      for (const [x, y] of [[8, 0], [9, 0], [8, 1], [9, 1], [7, 2], [8, 2], [9, 2], [10, 2], [5, 18], [6, 18], [11, 18], [12, 18]]) a[y][x] = 's';
      for (const y of [11, 12, 13]) { a[y][7] = 's'; a[y][10] = 'S'; }
    }
    if (look >= 3) {
      for (const [x, y] of [[8, 0], [9, 0], [8, 11], [9, 12], [8, 13], [5, 16], [12, 16], [3, 10], [14, 10]]) a[y][x] = 'v';
      if (!hurt) a[5][10] = 'v';
      a[5][7] = 'v';
    }

    outline(a, allM, 'K');

    return portrait(a, hurt, Object.assign({
      v: '#5cf7ff', K: '#0f0a20', h: '#533a9c', j: '#7758ce', d: '#2b2467', m: '#3e43a0', l: '#6a72da',
      f: '#ffd0a6', p: '#ff8c93', E: '#19112e', c: '#37d8e7', C: '#aaf8ff',
      g: '#ffd35a', b: '#8d533c', w: '#f4ecdc'
    }, HERO_LOOKS[look]), 'hero-art');
  }

  const enemies = (hurt) => ({ slime: buildSlime(hurt), bat: buildBat(hurt), shroom: buildShroom(hurt), knight: buildKnight(hurt), ...Object.fromEntries(Object.keys(MONSTERS).map((kind) => [kind, buildMonster(kind, hurt)])) });
  const ENEMY_SVG = enemies(false), HURT_ENEMY_SVG = enemies(true);
  const HERO_SVG = HERO_LOOKS.map((_, look) => buildHero(false, look)), HURT_HERO_SVG = HERO_LOOKS.map((_, look) => buildHero(true, look));

  const ITEM_PALETTE = { K: '#0a0717', g: '#9aa7c7', w: '#ffffff', c: '#a9713c', r: '#ff4165', p: '#ff8b94', o: '#ff8a3d', y: '#ffd348', t: '#f0d9a8', d: '#b98b4e', b: '#3f6fd8', i: '#8ce5ff', B: '#2ca9ff' };
  const ITEM_SVG = {
    aegis: ['...KKKKKK...', '.KKyyyyyyKK.', 'KyyowwwwoyyK', 'KyowyyyywoyK', 'KyowyrryyoyK', 'KyowyrryyoyK', 'KyyoyyyyoyyK', '.KyyoyyoyyK.', '.KoyyooyyoK.', '..KoyyyyoK..', '...KoyyoK...', '....KKKK....'],
    bag: ['....KKKK....', '...KdttdK...', '....KccK....', '...KKyyKK...', '..KccccccK..', '.KcddccccwK.', 'KcdccccccccK', 'KcdccyyccccK', 'KcdccyyccccK', 'KccccccccccK', '.KccccccccK.', '..KKKKKKKK..'],
    potion: ['....KKKK....', '....KccK....', '...KKggKK...', '....KwgK....', '...KgwggK...', '..KgwgggwK..', '.KrrrrrrrrK.', '.KrprrrrrrK.', '.KrprrrrrrK.', '.KrrrrrrrrK.', '..KrrrrrrK..', '...KKKKKK...'],
    flask: ['......Ky....', '.....KoyK...', '....KoK.....', '....KccK....', '...KKggKK...', '..KoooyooK..', '.KooyyyoooK.', '.KoyywyyooK.', '.KoyywwyyoK.', '.KooyyyyooK.', '..KooooooK..', '...KKKKKK...'],
    scroll: ['.KKKKKKKKKK.', 'KdttttttttdK', '.KKKKKKKKKK.', '..KttttttK..', '..KtbbtttK..', '..KtttbbtK..', '..KtbbtttK..', '..KtttbbtK..', '..KttttttK..', '.KKKKKKKKKK.', 'KdttttttttdK', '.KKKKKKKKKK.']
  };
  Object.keys(ITEM_SVG).forEach((id) => { ITEM_SVG[id] = matrixToSvg(ITEM_SVG[id], ITEM_PALETTE); });
  const item = (id) => ITEM_SVG[id];

  // The four hero paths: a wall of fire, a snowflake, a forked bolt and a blade.
  const PATH_SVG = {
    flame: ['.....K......', '..K.KoK..K..', '.KoKKooKKoK.', '.KooKoyoKooK', 'KroyooyyooyK', 'KroyyoyyyooK', 'KryyyyywyyoK', 'KrywyywwyyrK', 'KroywwwwwyrK', 'KKKKKKKKKKKK', 'KgKggKggKgKK', 'KKKKKKKKKKKK'],
    frost: ['.....KK.....', '.KK.KiiK.KK.', 'KiiKKwiKKiiK', 'KiwiKwiKiwiK', '.KiwiwiiwiK.', 'KKKiwwwwiKKK', 'KiiiwwwwiiiK', '.KKiwwwwiKK.', '.KiwiwiiwiK.', 'KiwiKwiKiwiK', 'KiiKKiiKKiiK', '.KK.KKKK.KK.'],
    storm: ['......KKKKK.', '.....KwyyyK.', '....KwyyyK..', '...KwyyyK...', '..KwyyyKKKK.', '.KwyyyyyyyK.', '.KKKKwyyyK..', '....KwyyK...', '...KwyyK....', '...KyyK.....', '..KyyK......', '..KKK.......'],
    steel: ['.........KKK', '........KwwK', '.......KwwgK', '......KwwgK.', '.....KwwgK..', '....KwwgK...', '.KKKwwgK....', '.KyKwgK.....', '..KyyKK.....', '.KcKyyK.....', 'KcKKKKK.....', 'KKK.........']
  };
  Object.keys(PATH_SVG).forEach((id) => { PATH_SVG[id] = matrixToSvg(PATH_SVG[id], ITEM_PALETTE); });
  const path = (id) => PATH_SVG[id];

  function tile(color, className) {
    let svg = TILE_SVG[color] || TILE_SVG.fire;
    if (className) svg = svg.replace('class="pixel-svg tile-art"', 'class="pixel-svg tile-art ' + className + '"');
    return svg;
  }

  function enemy(kind, hurt) {
    const art = hurt ? HURT_ENEMY_SVG : ENEMY_SVG;
    return art[kind] || art.slime;
  }

  /** look: 0 to 3, one more for each realm boss beaten. */
  const hero = (hurt, look) => (hurt ? HURT_HERO_SVG : HERO_SVG)[look || 0];

  // A row of tiny runes used in empty-state decor and the title lockup.
  function runeRow(cls) {
    return ['fire', 'water', 'lightning', 'bronze'].map((c) => '<span class="rune-chip rune-chip--' + c + ' ' + (cls || '') + '">' + tile(c) + '</span>').join('');
  }

  return {
    TILE_PALETTES, TILE_SVG, ENEMY_SVG, HERO_SVG,
    tile, enemy, hero, item, path, runeRow, matrixToSvg,
    _debug: { buildTile, buildSlime, buildBat, buildShroom, buildKnight, buildHero }
  };
});
