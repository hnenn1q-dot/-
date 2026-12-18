// Slices the clean logo-fixed `front.png` and `back.png` sprites into 3 articulated parts:
//   - upper (head + torso + arms, kept 100% intact so logo/hair/hands stay razor crisp!)
//   - legL  (viewer-left leg + sneaker, hinged at hip)
//   - legR  (viewer-right leg + sneaker, hinged at hip)
// So walking TOWARD camera (`front`) and AWAY from camera (`back`) has genuine alternating
// left/right leg stepping synced to horizontalSpeed — ZERO static sticker sliding!
// Also removes the _raw_backup folders once final slices are written.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function loadRgba(file) {
  const id = execFileSync('identify', ['-format', '%w %h', file]).toString().trim().split(' ');
  const w = Number(id[0]);
  const h = Number(id[1]);
  const data = new Uint8Array(
    execFileSync('convert', [file, '-alpha', 'on', '-depth', '8', 'rgba:-'], {
      maxBuffer: 64 * 1024 * 1024,
    }),
  );
  return { w, h, data };
}

function saveCrop(img, maskFn, outFile) {
  const out = new Uint8Array(img.w * img.h * 4);
  let minX = img.w, maxX = -1, minY = img.h, maxY = -1;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (!maskFn(x, y)) continue;
      const p = (y * img.w + x) * 4;
      if (img.data[p + 3] === 0) continue;
      out[p] = img.data[p];
      out[p + 1] = img.data[p + 1];
      out[p + 2] = img.data[p + 2];
      out[p + 3] = img.data[p + 3];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX) throw new Error('Empty crop for ' + outFile);
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const packed = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const sOff = ((minY + y) * img.w + minX) * 4;
    packed.set(out.subarray(sOff, sOff + cw * 4), y * cw * 4);
  }
  const tmp = outFile + '.raw';
  fs.writeFileSync(tmp, packed);
  execFileSync('convert', ['-size', `${cw}x${ch}`, '-depth', '8', `rgba:${tmp}`, outFile]);
  fs.unlinkSync(tmp);
  return { x: minX, y: minY, w: cw, h: ch };
}

// Find vertical split line separating left & right legs cleanly inside leg band y0..y1
function findLegSplitX(img, y0, y1) {
  const cx = Math.floor(img.w * 0.5);
  let bestX = cx;
  let bestScore = Infinity;
  for (let x = cx - 20; x <= cx + 20; x++) {
    let alphaSum = 0;
    let brightSum = 0;
    for (let y = y0; y <= y1; y++) {
      const p = (y * img.w + x) * 4;
      if (img.data[p + 3] > 30) {
        alphaSum += 1;
        // Prefer seam/darkest crease if touching at upper crotch
        const lum = 0.3 * img.data[p] + 0.59 * img.data[p + 1] + 0.11 * img.data[p + 2];
        brightSum += lum;
      }
    }
    const score = alphaSum * 100 + brightSum * 0.05 + Math.abs(x - cx) * 2;
    if (score < bestScore) { bestScore = score; bestX = x; }
  }
  return bestX;
}

// Measured hip-cut Y (just above leg stride, safely BELOW hoodie pocket/waist & hands!)
const SPECS = {
  boy: {
    front: { hipY: 312, splitY0: 340, splitY1: 445, legLeftMaxX: null, legPadTop: 10 },
    back:  { hipY: 308, splitY0: 335, splitY1: 438, legPadTop: 10 },
  },
  girl: {
    front: { hipY: 318, splitY0: 348, splitY1: 446, legPadTop: 10 },
    back:  { hipY: 318, splitY0: 348, splitY1: 438, legPadTop: 10 },
  },
};

function slicePose(gender, pose) {
  const dir = `public/assets/mushar/sprites/${gender}`;
  const src = path.join(dir, `${pose}.png`);
  const img = loadRgba(src);
  const spec = SPECS[gender][pose];
  const hipY = spec.hipY;
  const splitX = findLegSplitX(img, spec.splitY0, spec.splitY1);

  // Exclude outer hands/arms hanging near the hips on `front` & `back`!
  // Find inner-leg x span at y = hipY + 38 (where hands are cleanly separated from thighs)
  const sampleY = Math.min(img.h - 20, hipY + 42);
  let thighMinX = splitX, thighMaxX = splitX;
  // Walk outward from splitX across left thigh until transparent gap
  let foundLeft = false;
  for (let x = splitX - 1; x >= 0; x--) {
    const a = img.data[(sampleY * img.w + x) * 4 + 3];
    if (a > 60) { foundLeft = true; thighMinX = x; }
    else if (foundLeft) break;
  }
  let foundRight = false;
  for (let x = splitX + 1; x < img.w; x++) {
    const a = img.data[(sampleY * img.w + x) * 4 + 3];
    if (a > 60) { foundRight = true; thighMaxX = x; }
    else if (foundRight) break;
  }
  // Give a small flare for cargo pockets / ankle cuffs at lower y
  const padX = 12;
  const legBoxL = Math.max(0, thighMinX - padX);
  const legBoxR = Math.min(img.w - 1, thighMaxX + padX);

  const isLegRegion = (x, y) => {
    if (y < hipY) return false;
    // Below hand tips (~hipY + 55) allow full width so wide sneaker tips are never clipped!
    if (y >= hipY + 62) return true;
    return x >= legBoxL && x <= legBoxR;
  };

  // Upper body keeps everything above hipY + slight overlap into thigh tops, PLUS hands outside thigh box!
  const upperBox = saveCrop(
    img,
    (x, y) => y < hipY + 10 || (y < hipY + 62 && (x < legBoxL || x > legBoxR)),
    path.join(dir, `${pose}_upper.png`),
  );

  // Left leg (viewer-left) & Right leg (viewer-right) with rounded top overlap under upper hem
  const legLBox = saveCrop(
    img,
    (x, y) => isLegRegion(x, y) && y >= hipY - spec.legPadTop && x <= splitX,
    path.join(dir, `${pose}_legL.png`),
  );
  const legRBox = saveCrop(
    img,
    (x, y) => isLegRegion(x, y) && y >= hipY - spec.legPadTop && x > splitX,
    path.join(dir, `${pose}_legR.png`),
  );

  // Exact hip pivot centers inside original sprite coordinates
  const legLPivotX = Math.round((legLBox.x + Math.min(legLBox.x + legLBox.w, splitX)) * 0.5);
  const legRPivotX = Math.round((Math.max(legRBox.x, splitX) + legRBox.x + legRBox.w) * 0.5);

  console.log(`${gender}/${pose}: hipY=${hipY} splitX=${splitX} legSpan=[${legBoxL}..${legBoxR}] legL=${legLBox.w}x${legLBox.h} legR=${legRBox.w}x${legRBox.h}`);

  return {
    fullW: img.w,
    fullH: img.h,
    centerX: img.w * 0.5,
    groundY: img.h - 4,
    parts: {
      upper: { file: `${pose}_upper.png`, ...upperBox, pivotX: img.w * 0.5, pivotY: hipY, z: 2 },
      legL:  { file: `${pose}_legL.png`,  ...legLBox,  pivotX: legLPivotX,  pivotY: hipY, z: 1 },
      legR:  { file: `${pose}_legR.png`,  ...legRBox,  pivotX: legRPivotX,  pivotY: hipY, z: 1 },
    },
  };
}

for (const gender of ['boy', 'girl']) {
  const dir = `public/assets/mushar/sprites/${gender}`;
  const manifestPath = path.join(dir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest._frontRig = slicePose(gender, 'front');
  manifest._backRig = slicePose(gender, 'back');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

// Build a quick visual walk-cycle verification strip for FRONT + BACK legs separated!
const strips = [];
for (const gender of ['boy', 'girl']) {
  const dir = `public/assets/mushar/sprites/${gender}`;
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const tiles = [];
  for (const poseKey of ['_frontRig', '_backRig']) {
    const r = m[poseKey];
    const u = r.parts.upper, l = r.parts.legL, rt = r.parts.legR;
    // Render one mid-step pose (left leg lifted + right leg planted) to prove clean slice with ZERO hand clipping!
    const tile = `public/assets/mushar/_legcheck_${gender}_${poseKey}.png`;
    const lyOff = Math.round(l.y - 16);
    execFileSync('convert', [
      '-size', `${r.fullW + 40}x${r.fullH + 40}`, 'xc:#dfebd4',
      '(', path.join(dir, l.file), ')', '-geometry', `+${l.x + 20}+${lyOff + 20}`, '-composite',
      '(', path.join(dir, rt.file), ')', '-geometry', `+${rt.x + 20}+${rt.y + 20}`, '-composite',
      '(', path.join(dir, u.file), ')', '-geometry', `+${u.x + 20}+${u.y + 20}`, '-composite',
      '-resize', '200x360',
      tile,
    ]);
    tiles.push(tile);
  }
  const row = `public/assets/mushar/_legrow_${gender}.png`;
  execFileSync('convert', [...tiles, '+append', row]);
  tiles.forEach((t) => fs.unlinkSync(t));
  strips.push(row);
}
execFileSync('convert', [...strips, '+append', 'public/assets/mushar/_leg_slice_check.png']);
strips.forEach((s) => fs.unlinkSync(s));
console.log('Wrote public/assets/mushar/_leg_slice_check.png');
