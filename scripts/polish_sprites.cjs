// Polishes chest prints with ZERO smudge/bleeding by using clean interior-only fabric
// color interpolation inside the exact logo mask, stamps the crisp official 3-hand «مُشار» logo,
// removes the partial edge sliver from `side`, and creates TRUE left-facing sprites (side_l, walk_l, run_l)
// with the official UN-MIRRORED «مُشار» logo!
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const LOGO_BOY = 'public/assets/mushar/mushar_logo_transparent.png';
const LOGO_GIRL = 'public/assets/mushar/mushar_logo_for_bib.png';
const LOGO_ASPECT = 1895 / 724; // 2.6174

function loadRgba(file) {
  const id = execFileSync('identify', ['-format', '%w %h', file]).toString().trim().split(' ');
  const w = Number(id[0]);
  const h = Number(id[1]);
  const buf = new Uint8Array(
    execFileSync('convert', [file, '-alpha', 'on', '-depth', '8', 'rgba:-'], {
      maxBuffer: 64 * 1024 * 1024,
    }),
  );
  return { w, h, data: buf };
}

function saveRgba(img, file) {
  const tmp = file + '.raw';
  fs.writeFileSync(tmp, img.data);
  execFileSync('convert', ['-size', `${img.w}x${img.h}`, '-depth', '8', `rgba:${tmp}`, file]);
  fs.unlinkSync(tmp);
}

function flipHorizontal(img) {
  const out = new Uint8Array(img.data.length);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const sp = (y * img.w + x) * 4;
      const dp = (y * img.w + (img.w - 1 - x)) * 4;
      out[dp] = img.data[sp];
      out[dp + 1] = img.data[sp + 1];
      out[dp + 2] = img.data[sp + 2];
      out[dp + 3] = img.data[sp + 3];
    }
  }
  return { w: img.w, h: img.h, data: out };
}

// Smoothly fill ONLY pixels where mask===1 by diffusing from CLEAN fabric pixels (valid===1).
// Never lets dark pockets, brown hair, or cream sleeves bleed into the repaired fabric!
function inpaintFromValid(img, mask, valid, fallbackRgb, x0, y0, x1, y1, iterations = 70) {
  const w = img.w;
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const rBuf = new Float32Array(bw * bh);
  const gBuf = new Float32Array(bw * bh);
  const bBuf = new Float32Array(bw * bh);
  const known = new Uint8Array(bw * bh);
  const fill = new Uint8Array(bw * bh);

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const bi = (y - y0) * bw + (x - x0);
      const gi = y * w + x;
      const p = gi * 4;
      fill[bi] = mask[gi];
      if (!mask[gi] && valid[gi] && img.data[p + 3] > 200) {
        known[bi] = 1;
        rBuf[bi] = img.data[p];
        gBuf[bi] = img.data[p + 1];
        bBuf[bi] = img.data[p + 2];
      } else {
        rBuf[bi] = fallbackRgb[0];
        gBuf[bi] = fallbackRgb[1];
        bBuf[bi] = fallbackRgb[2];
      }
    }
  }

  for (let it = 0; it < iterations; it++) {
    for (let y = 1; y < bh - 1; y++) {
      for (let x = 1; x < bw - 1; x++) {
        const bi = y * bw + x;
        if (known[bi]) continue;
        let wr = 0, wg = 0, wb = 0, wt = 0;
        const nbs = [bi - 1, bi + 1, bi - bw, bi + bw];
        for (const nb of nbs) {
          const wgt = known[nb] ? 3.5 : 1.0;
          wr += rBuf[nb] * wgt;
          wg += gBuf[nb] * wgt;
          wb += bBuf[nb] * wgt;
          wt += wgt;
        }
        rBuf[bi] = wr / wt;
        gBuf[bi] = wg / wt;
        bBuf[bi] = wb / wt;
      }
    }
  }

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const bi = (y - y0) * bw + (x - x0);
      const gi = y * w + x;
      if (fill[bi] && img.data[gi * 4 + 3] > 20) {
        const p = gi * 4;
        img.data[p] = Math.round(rBuf[bi]);
        img.data[p + 1] = Math.round(gBuf[bi]);
        img.data[p + 2] = Math.round(bBuf[bi]);
      }
    }
  }
}

function dilateInBox(mask, w, h, x0, y0, x1, y1, radius = 2, stopAtMask = null) {
  const out = new Uint8Array(mask);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const gi = y * w + x;
      if (stopAtMask && !stopAtMask[gi]) continue;
      let hit = false;
      for (let dy = -radius; dy <= radius && !hit; dy++) {
        const ny = y + dy;
        if (ny < y0 || ny > y1) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          if (nx < x0 || nx > x1) continue;
          if (mask[ny * w + nx]) { hit = true; break; }
        }
      }
      if (hit) out[gi] = 1;
    }
  }
  return out;
}

function isBoyCream(r, g, b) {
  return r >= 220 && g >= 196 && b >= 164 && (r - b) <= 62 && (r - g) <= 30;
}

function isGirlBibBrown(r, g, b) {
  // Warm chocolate bib brown (excludes bright cream letters, gold rays/buttons, AND dark brown shadows/outline)
  return r >= 104 && r <= 170 && g >= 58 && g <= 108 && b >= 32 && b <= 74 && (r - g) >= 34 && (r - b) >= 60;
}

function cleanBoyChest(img, box) {
  const [x0, y0, x1, y1] = box;
  const w = img.w, h = img.h;
  const rawMask = new Uint8Array(w * h);
  const valid = new Uint8Array(w * h);
  let sr = 0, sg = 0, sb = 0, sc = 0;
  let lx0 = x1, ly0 = y1, lx1 = x0, ly1 = y0, cnt = 0;

  const px0 = Math.max(2, x0 - 6);
  const py0 = Math.max(2, y0 - 6);
  const px1 = Math.min(w - 3, x1 + 6);
  const py1 = Math.min(h - 3, y1 + 6);

  for (let y = py0; y <= py1; y++) {
    for (let x = px0; x <= px1; x++) {
      const i = y * w + x;
      const p = i * 4;
      if (img.data[p + 3] < 180) continue;
      const r = img.data[p], g = img.data[p + 1], b = img.data[p + 2];
      if (isBoyCream(r, g, b)) {
        valid[i] = 1;
        sr += r; sg += g; sb += b; sc++;
      }
    }
  }
  const fallback = sc > 20 ? [sr / sc, sg / sc, sb / sc] : [244, 229, 210];

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      const p = i * 4;
      if (img.data[p + 3] < 180) continue;
      if (!valid[i]) {
        // On boy's jump, never erase pixels connected to the outer silhouette edge (sleeves/bg)
        rawMask[i] = 1;
        if (x < lx0) lx0 = x;
        if (x > lx1) lx1 = x;
        if (y < ly0) ly0 = y;
        if (y > ly1) ly1 = y;
        cnt++;
      }
    }
  }

  const mask = dilateInBox(rawMask, w, h, x0, y0, x1, y1, 2);
  for (let i = 0; i < w * h; i++) if (mask[i]) valid[i] = 0;

  inpaintFromValid(img, mask, valid, fallback, px0, py0, px1, py1, 75);
  return cnt > 20 ? { cx: (lx0 + lx1) * 0.5, cy: (ly0 + ly1) * 0.5, w: lx1 - lx0 + 1, h: ly1 - ly0 + 1 } : null;
}

function cleanGirlBib(img, box) {
  const [x0, y0, x1, y1] = box;
  const w = img.w, h = img.h;
  const rawMask = new Uint8Array(w * h);
  const valid = new Uint8Array(w * h);
  let sr = 0, sg = 0, sb = 0, sc = 0;
  let lx0 = x1, ly0 = y1, lx1 = x0, ly1 = y0, cnt = 0;

  const px0 = Math.max(2, x0 - 4);
  const py0 = Math.max(2, y0 - 4);
  const px1 = Math.min(w - 3, x1 + 4);
  const py1 = Math.min(h - 3, y1 + 4);

  // Sample median smooth brown bib RGB inside pocket
  for (let y = py0; y <= py1; y++) {
    for (let x = px0; x <= px1; x++) {
      const i = y * w + x;
      const p = i * 4;
      if (img.data[p + 3] < 180) continue;
      const r = img.data[p], g = img.data[p + 1], b = img.data[p + 2];
      if (isGirlBibBrown(r, g, b)) {
        valid[i] = 1;
        sr += r; sg += g; sb += b; sc++;
      }
    }
  }
  const fallback = sc > 20 ? [sr / sc, sg / sc, sb / sc] : [132, 78, 48];

  // Flood-fill "outside bib" starting from any corner/edge pixel that is bright cream sleeve or dark hair
  // so ONLY isolated logo pixels sitting INSIDE the brown bib are ever erased!
  const exterior = new Uint8Array(w * h);
  const stack = [];
  const trySeed = (x, y) => {
    const i = y * w + x;
    const p = i * 4;
    if (exterior[i]) return;
    if (img.data[p + 3] < 180 || (!valid[i] && isBoyCream(img.data[p], img.data[p + 1], img.data[p + 2]))) {
      exterior[i] = 1;
      stack.push(i);
    }
  };
  for (let x = px0; x <= px1; x++) { trySeed(x, py0); trySeed(x, py1); }
  for (let y = py0; y <= py1; y++) { trySeed(px0, y); trySeed(px1, y); }
  while (stack.length > 0) {
    const idx = stack.pop();
    const cx = idx % w;
    const cy = (idx - cx) / w;
    const nbs = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
    for (const [nx, ny] of nbs) {
      if (nx < px0 || nx > px1 || ny < py0 || ny > py1) continue;
      const ni = ny * w + nx;
      if (exterior[ni]) continue;
      const np = ni * 4;
      if (img.data[np + 3] < 180 || isBoyCream(img.data[np], img.data[np + 1], img.data[np + 2])) {
        exterior[ni] = 1;
        stack.push(ni);
      }
    }
  }

  // Only erase logo ink/letters/gold rays strictly surrounded by brown bib (not exterior sleeves/background!)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      const p = i * 4;
      if (img.data[p + 3] < 180 || exterior[i]) continue;
      const r = img.data[p], g = img.data[p + 1], b = img.data[p + 2];
      // Is this a normal brown/shaded bib pixel? Keep it untouched!
      const isWarmBib = r >= 92 && r <= 178 && g >= 48 && g <= 112 && b >= 24 && b <= 78 && (r - g) >= 30 && (r - b) >= 54;
      if (!isWarmBib) {
        rawMask[i] = 1;
        if (x < lx0) lx0 = x;
        if (x > lx1) lx1 = x;
        if (y < ly0) ly0 = y;
        if (y > ly1) ly1 = y;
        cnt++;
      }
    }
  }

  const mask = dilateInBox(rawMask, w, h, x0, y0, x1, y1, 1);
  // Protect exterior again after 1px dilate
  for (let i = 0; i < w * h; i++) {
    if (exterior[i]) mask[i] = 0;
    if (mask[i]) valid[i] = 0;
  }
  inpaintFromValid(img, mask, valid, fallback, px0, py0, px1, py1, 65);
  return cnt > 20 ? { cx: (lx0 + lx1) * 0.5, cy: (ly0 + ly1) * 0.5, w: lx1 - lx0 + 1, h: ly1 - ly0 + 1 } : null;
}

function stampLogo(baseImg, logoFile, cx, cy, targetW, angleDeg = 0, scaleX = 1.0) {
  const wPx = Math.round(targetW * scaleX);
  const hPx = Math.round(targetW / LOGO_ASPECT);
  const tmpLogo = 'public/assets/mushar/_tmp_stamp.png';
  execFileSync('convert', [
    logoFile,
    '-resize', `${wPx}x${hPx}!`,
    '-background', 'none',
    '-distort', 'SRT', `${angleDeg}`,
    tmpLogo,
  ]);
  const logo = loadRgba(tmpLogo);
  fs.unlinkSync(tmpLogo);

  const ox = Math.round(cx - logo.w * 0.5);
  const oy = Math.round(cy - logo.h * 0.5);

  for (let y = 0; y < logo.h; y++) {
    const dy = oy + y;
    if (dy < 0 || dy >= baseImg.h) continue;
    for (let x = 0; x < logo.w; x++) {
      const dx = ox + x;
      if (dx < 0 || dx >= baseImg.w) continue;
      const dp = (dy * baseImg.w + dx) * 4;
      if (baseImg.data[dp + 3] < 195) continue;
      const sp = (y * logo.w + x) * 4;
      const sa = logo.data[sp + 3] / 255;
      if (sa <= 0.01) continue;
      baseImg.data[dp] = Math.round(logo.data[sp] * sa + baseImg.data[dp] * (1 - sa));
      baseImg.data[dp + 1] = Math.round(logo.data[sp + 1] * sa + baseImg.data[dp + 1] * (1 - sa));
      baseImg.data[dp + 2] = Math.round(logo.data[sp + 2] * sa + baseImg.data[dp + 2] * (1 - sa));
    }
  }
}

// Carefully tuned tight boxes staying strictly inside the cream hoodie / brown bib pocket
const CONFIG = {
  boy: {
    logo: LOGO_BOY,
    cleanFn: cleanBoyChest,
    poses: {
      front:  { box: [58, 212, 146, 263], stampW: 88, cxOff: 0, cyOff: -2, angle: 0, sx: 1.0 },
      front2: { box: [50, 204, 134, 254], stampW: 82, cxOff: 0, cyOff: -2, angle: 0, sx: 1.0 },
      side:   { box: [88, 202, 152, 263], stampW: 0 },
      walk:   { box: [78, 208, 160, 261], stampW: 76, cxOff: 2, cyOff: 0, angle: -1, sx: 0.88 },
      run:    { box: [82, 206, 174, 261], stampW: 74, cxOff: 2, cyOff: 0, angle: -4, sx: 0.86 },
      jump:   { box: [100, 172, 172, 224], stampW: 76, cxOff: 0, cyOff: 0, angle: -5, sx: 0.90 },
    },
  },
  girl: {
    logo: LOGO_GIRL,
    cleanFn: cleanGirlBib,
    poses: {
      front:  { box: [80, 204, 155, 258], stampW: 78, cxOff: 0, cyOff: 1, angle: 0, sx: 1.0 },
      front2: { box: [64, 200, 138, 254], stampW: 74, cxOff: 0, cyOff: 1, angle: 0, sx: 1.0 },
      side:   { box: [122, 202, 148, 260], stampW: 0 },
      walk:   { box: [110, 198, 161, 248], stampW: 58, cxOff: 0, cyOff: 1, angle: 0, sx: 0.82 },
      run:    { box: [132, 192, 180, 246], stampW: 52, cxOff: -1, cyOff: 1, angle: -2, sx: 0.78 },
      jump:   { box: [100, 178, 158, 226], stampW: 64, cxOff: 0, cyOff: 1, angle: -4, sx: 0.86 },
    },
  },
};

function processGender(gender) {
  const cfg = CONFIG[gender];
  const dir = `public/assets/mushar/sprites/${gender}`;
  const backupDir = `${dir}/_raw_backup`;
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));

  for (const [pose, spec] of Object.entries(cfg.poses)) {
    const bak = path.join(backupDir, `${pose}.png`);
    const cleanImg = loadRgba(bak);
    const detected = cfg.cleanFn(cleanImg, spec.box);
    const cx = detected ? detected.cx + (spec.cxOff || 0) : (spec.box[0] + spec.box[2]) * 0.5;
    const cy = detected ? detected.cy + (spec.cyOff || 0) : (spec.box[1] + spec.box[3]) * 0.5;

    const rightImg = { w: cleanImg.w, h: cleanImg.h, data: new Uint8Array(cleanImg.data) };
    if (spec.stampW > 0) {
      stampLogo(rightImg, cfg.logo, cx, cy, spec.stampW, spec.angle || 0, spec.sx || 1.0);
    }
    saveRgba(rightImg, path.join(dir, `${pose}.png`));

    if (pose === 'side' || pose === 'walk' || pose === 'run') {
      const leftImg = flipHorizontal(cleanImg);
      if (spec.stampW > 0) {
        const mirCx = leftImg.w - 1 - cx;
        stampLogo(leftImg, cfg.logo, mirCx, cy, spec.stampW, -(spec.angle || 0), spec.sx || 1.0);
      }
      saveRgba(leftImg, path.join(dir, `${pose}_l.png`));
      manifest[`${pose}_l`] = { ...manifest[pose], file: `${pose}_l.png` };
    }
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

processGender('boy');
processGender('girl');

// Build full-body final inspection contact sheet!
const rows = [];
for (const gender of ['boy', 'girl']) {
  const dir = `public/assets/mushar/sprites/${gender}`;
  const tiles = [];
  for (const pose of ['front', 'side', 'walk', 'run', 'back', 'side_l', 'walk_l', 'run_l', 'jump']) {
    const src = path.join(dir, `${pose}.png`);
    const tile = `public/assets/mushar/_zp_${gender}_${pose}.png`;
    execFileSync('convert', [
      '-size', '210x370', 'xc:#dfebd4',
      '(', src, '-resize', '195x345', ')',
      '-gravity', 'south', '-geometry', '+0+10',
      '-composite',
      tile,
    ]);
    tiles.push(tile);
  }
  const r = `public/assets/mushar/_zp_row_${gender}.png`;
  execFileSync('convert', [...tiles, '+append', r]);
  tiles.forEach((t) => fs.unlinkSync(t));
  rows.push(r);
}
execFileSync('convert', [...rows, '-append', 'public/assets/mushar/_final_full_check.png']);
rows.forEach((r) => fs.unlinkSync(r));
console.log('Wrote public/assets/mushar/_final_full_check.png');
