// Slices the exact lossless transparent boy_with_3hand_logo.png and girl_with_3hand_logo.png
// into hierarchical 2D skeletal cutout parts with soft overlapping joint caps so ZERO
// cracks or seams appear when limbs swing, knees bend, or arms pump during walk/run/jump.
// ZERO changes to any visible artwork pixel, face, hair, clothing, or the 3-hand «مُشار» logo.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function readRgba(filePath, w, h) {
  const buf = execFileSync('convert', [filePath, '-depth', '8', 'rgba:-'], {
    maxBuffer: 64 * 1024 * 1024,
  });
  if (buf.length !== w * h * 4) {
    throw new Error(`Unexpected RGBA size for ${filePath}: got ${buf.length}, expected ${w * h * 4}`);
  }
  return new Uint8Array(buf);
}

function writeRgba(buf, w, h, outPath) {
  const tmp = outPath + '.raw';
  fs.writeFileSync(tmp, buf);
  execFileSync('convert', ['-size', `${w}x${h}`, '-depth', '8', `rgba:${tmp}`, outPath]);
  fs.unlinkSync(tmp);
}

function cropAndSave(layerBuf, W, H, outPath, pivotX, pivotY, zOrder, parent) {
  let minX = W, maxX = -1, minY = H, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (layerBuf[(y * W + x) * 4 + 3] > 2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    throw new Error(`Empty layer: ${outPath}`);
  }
  const pad = 2;
  minX = Math.max(0, minX - pad);
  maxX = Math.min(W - 1, maxX + pad);
  minY = Math.max(0, minY - pad);
  maxY = Math.min(H - 1, maxY + pad);
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const src = ((minY + y) * W + minX) * 4;
    out.set(layerBuf.subarray(src, src + cw * 4), y * cw * 4);
  }
  writeRgba(out, cw, ch, outPath);
  return {
    file: path.basename(outPath),
    x: minX,
    y: minY,
    w: cw,
    h: ch,
    pivotX,
    pivotY,
    zOrder,
    parent,
  };
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function distToPolyEdge(x, y, poly) {
  let minD = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const d = distToSegment(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
    if (d < minD) minD = d;
  }
  return minD;
}

function extractMasked(src, W, H, maskFn) {
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const sa = src[i + 3];
      if (sa === 0) continue;
      const m = maskFn(x, y, src[i], src[i + 1], src[i + 2], sa);
      if (m <= 0.004) continue;
      out[i] = src[i];
      out[i + 1] = src[i + 1];
      out[i + 2] = src[i + 2];
      out[i + 3] = Math.round(sa * Math.min(1, m));
    }
  }
  return out;
}

function polyAlpha(poly, feather = 2.0) {
  return (x, y) => {
    const inside = pointInPoly(x, y, poly);
    if (feather <= 0) return inside ? 1 : 0;
    const d = distToPolyEdge(x, y, poly);
    if (inside) return Math.min(1, 0.5 + d / (feather * 2));
    return Math.max(0, 0.5 - d / (feather * 2));
  };
}

/** Paint a solid rounded joint overlap cap UNDERNEATH existing pixels of a layer */
function paintCapUnder(layerBuf, W, H, cx, cy, rx, ry, rgb, srcAlphaCheck = null) {
  const x0 = Math.max(0, Math.floor(cx - rx - 2));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx + 2));
  const y0 = Math.max(0, Math.floor(cy - ry - 2));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const d = Math.hypot(nx, ny);
      if (d > 1.0) continue;
      const i = (y * W + x) * 4;
      const capA = d < 0.85 ? 1 : (1 - d) / 0.15;
      if (srcAlphaCheck && !srcAlphaCheck(x, y)) continue;
      const da = layerBuf[i + 3] / 255;
      if (da >= 0.99) continue; // keep exact original pixel 100% untouched on top!
      // Composite cap underneath existing translucent edge
      const outA = da + capA * (1 - da);
      if (outA < 0.01) continue;
      layerBuf[i] = Math.round((layerBuf[i] * da + rgb[0] * capA * (1 - da)) / outA);
      layerBuf[i + 1] = Math.round((layerBuf[i + 1] * da + rgb[1] * capA * (1 - da)) / outA);
      layerBuf[i + 2] = Math.round((layerBuf[i + 2] * da + rgb[2] * capA * (1 - da)) / outA);
      layerBuf[i + 3] = Math.round(outA * 255);
    }
  }
}

function sampleAvgRgb(src, W, H, x0, y0, x1, y1) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * W + x) * 4;
      if (src[i + 3] > 200) {
        r += src[i]; g += src[i + 1]; b += src[i + 2]; n++;
      }
    }
  }
  return n > 0 ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [120, 75, 48];
}

function paintInpaintUnder(layerBuf, src, W, H, poly, fillRgb) {
  // Fill interior of hidden silhouette behind removed foreground arm using nearest background edge color
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!pointInPoly(x, y, poly)) continue;
      const i = (y * W + x) * 4;
      if (src[i + 3] < 200) continue; // only inside real original silhouette
      if (layerBuf[i + 3] >= 250) continue;
      const da = layerBuf[i + 3] / 255;
      const outA = da + 1 * (1 - da);
      layerBuf[i] = Math.round((layerBuf[i] * da + fillRgb[0] * (1 - da)) / outA);
      layerBuf[i + 1] = Math.round((layerBuf[i + 1] * da + fillRgb[1] * (1 - da)) / outA);
      layerBuf[i + 2] = Math.round((layerBuf[i + 2] * da + fillRgb[2] * (1 - da)) / outA);
      layerBuf[i + 3] = 255;
    }
  }
}

// ============================================================
// 1. SLICE BOY (458 x 1012)
// ============================================================
function sliceBoy() {
  const W = 458, H = 1012;
  const outDir = 'public/assets/mushar/rigs/boy';
  const src = readRgba('public/assets/mushar/boy_with_3hand_logo.png', W, H);

  const pantBrown = sampleAvgRgb(src, W, H, 155, 725, 190, 760);
  const hipMidBrown = sampleAvgRgb(src, W, H, 200, 680, 232, 705);
  const creamHoodie = sampleAvgRgb(src, W, H, 210, 410, 235, 430);
  const darkRaglan = sampleAvgRgb(src, W, H, 146, 405, 162, 428);
  const neckSkin = sampleAvgRgb(src, W, H, 230, 342, 248, 355);

  console.log('Boy sampled colors:', { pantBrown, hipMidBrown, creamHoodie, darkRaglan, neckSkin });

  // Head + curly hair + neck (cleanly excludes boy's raised thumbs-up thumb tip!)
  const headPoly = [
    [0, 0], [458, 0], [458, 315], [375, 338], [322, 348],
    [290, 360], [250, 386], [218, 366], [190, 342],
    [134, 312], [122, 276], [0, 276]
  ];
  const headMask = (x, y, r, g, b) => {
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Never capture any sliver of the light peach raised thumb on far left,
    // but DO keep dark brown hair curls!
    if (x < 126 && y > 270 && lum > 118) return 0;
    return polyAlpha(headPoly, 1.5)(x, y);
  };
  const headBuf = extractMasked(src, W, H, headMask);
  // Subtle rounded neck extension inside collar so head nods with zero gap
  paintCapUnder(headBuf, W, H, 242, 366, 36, 26, neckSkin);

  // Viewer-LEFT Arm (thumbs-up!) — includes ENTIRE thumb tip cleanly, excludes dark hair curls behind thumb
  const armLPoly = [
    [0, 272], [126, 272], [134, 335], [142, 378], [134, 418],
    [122, 456], [115, 492], [75, 488], [0, 470]
  ];
  const armLMask = (x, y, r, g, b) => {
    const inP = polyAlpha(armLPoly, 1.4)(x, y);
    if (inP <= 0) return 0;
    // Reject dark brown hair curl pixels behind the raised thumb tip!
    if (y < 338 && x > 92) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 118) return 0;
    }
    return inP;
  };
  const armLBuf = extractMasked(src, W, H, armLMask);
  // Rounded cream shoulder cap tucked neatly behind torso raglan edge
  paintCapUnder(armLBuf, W, H, 128, 428, 28, 38, creamHoodie);

  // Viewer-RIGHT Arm (hand on waist!) — outside right raglan curve down past elbow & fist
  const armRPoly = [
    [326, 396], [458, 396], [458, 675], [344, 675],
    [334, 646], [332, 608], [344, 575], [336, 520],
    [334, 462], [326, 420]
  ];
  const armRMask = polyAlpha(armRPoly, 1.6);
  const armRBuf = extractMasked(src, W, H, armRMask);
  paintCapUnder(armRBuf, W, H, 335, 442, 24, 34, creamHoodie);

  // Pelvis/Crotch & Hoodie Torso (retains 100% untouched 3-hand «مُشار» logo!)
  const torsoPoly = [
    [118, 312], [190, 338], [248, 378], [322, 344], [375, 340],
    [370, 405], [342, 450], [346, 550], [334, 645],
    [315, 668], [118, 668], [98, 610], [108, 485], [134, 412], [130, 355]
  ];
  const torsoMask = (x, y) => {
    if (x < 126 && y < 445) return 0; // keep thumb/left arm cleanly on armL layer
    return polyAlpha(torsoPoly, 1.6)(x, y);
  };
  const torsoBuf = extractMasked(src, W, H, torsoMask);
  // Compact waist pelvis overlap tucked cleanly behind hoodie hem (zero wedge between thighs!)
  paintCapUnder(torsoBuf, W, H, 214, 656, 78, 14, hipMidBrown);
  // Soft raglan shoulder pads behind arm joints
  paintCapUnder(torsoBuf, W, H, 136, 428, 18, 30, darkRaglan);
  paintCapUnder(torsoBuf, W, H, 334, 438, 18, 30, darkRaglan);

  // Viewer-LEFT Leg — knee cut lowered BELOW cargo pocket (y=835) so entire pocket stays intact!
  const legLAllPoly = [
    [118, 636], [238, 636], [234, 695], [216, 750],
    [195, 815], [180, 915], [180, 1012], [0, 1012],
    [0, 845], [50, 770], [88, 685]
  ];
  const thighLBuf = extractMasked(src, W, H, (x, y) => {
    const inLeg = polyAlpha(legLAllPoly, 1.5)(x, y);
    if (inLeg <= 0) return 0;
    const kneeCut = 838;
    if (y > kneeCut + 6) return 0;
    if (y > kneeCut - 6) return (kneeCut + 6 - y) / 12;
    return inLeg;
  });
  paintCapUnder(thighLBuf, W, H, 162, 658, 52, 28, hipMidBrown);
  paintCapUnder(thighLBuf, W, H, 124, 830, 48, 22, pantBrown);

  const shinLBuf = extractMasked(src, W, H, (x, y) => {
    const inLeg = polyAlpha(legLAllPoly, 1.5)(x, y);
    if (inLeg <= 0) return 0;
    const kneeCut = 822;
    if (y < kneeCut - 6) return 0;
    if (y < kneeCut + 6) return (y - (kneeCut - 6)) / 12;
    return inLeg;
  });
  paintCapUnder(shinLBuf, W, H, 124, 830, 46, 22, pantBrown);

  // Viewer-RIGHT Leg (thigh + shin/sneaker separated at knee y=795 with rounded overlap!)
  const legRAllPoly = [
    [224, 636], [340, 636], [362, 700], [365, 780],
    [355, 865], [440, 915], [458, 1012], [205, 1012],
    [205, 835], [220, 745], [232, 688]
  ];
  const thighRBuf = extractMasked(src, W, H, (x, y) => {
    const inLeg = polyAlpha(legRAllPoly, 1.5)(x, y);
    if (inLeg <= 0) return 0;
    const kneeCut = 806;
    if (y > kneeCut + 6) return 0;
    if (y > kneeCut - 6) return (kneeCut + 6 - y) / 12;
    return inLeg;
  });
  paintCapUnder(thighRBuf, W, H, 268, 658, 56, 34, pantBrown);
  paintCapUnder(thighRBuf, W, H, 282, 796, 50, 28, pantBrown);

  const shinRBuf = extractMasked(src, W, H, (x, y) => {
    const inLeg = polyAlpha(legRAllPoly, 1.5)(x, y);
    if (inLeg <= 0) return 0;
    const kneeCut = 788;
    if (y < kneeCut - 6) return 0;
    if (y < kneeCut + 6) return (y - (kneeCut - 6)) / 12;
    return inLeg;
  });
  paintCapUnder(shinRBuf, W, H, 282, 796, 48, 28, pantBrown);

  // Save parts & manifest (preserving exact shared canvas coords!)
  const parts = {
    armR: cropAndSave(armRBuf, W, H, path.join(outDir, 'armR.png'), 335, 442, 1, 'torso'),
    thighL: cropAndSave(thighLBuf, W, H, path.join(outDir, 'thighL.png'), 162, 658, 2, 'torso'),
    shinL: cropAndSave(shinLBuf, W, H, path.join(outDir, 'shinL.png'), 124, 830, 3, 'thighL'),
    thighR: cropAndSave(thighRBuf, W, H, path.join(outDir, 'thighR.png'), 268, 658, 2, 'torso'),
    shinR: cropAndSave(shinRBuf, W, H, path.join(outDir, 'shinR.png'), 282, 796, 3, 'thighR'),
    torso: cropAndSave(torsoBuf, W, H, path.join(outDir, 'torso.png'), 220, 635, 5, 'root'),
    head: cropAndSave(headBuf, W, H, path.join(outDir, 'head.png'), 242, 360, 6, 'torso'),
    armL: cropAndSave(armLBuf, W, H, path.join(outDir, 'armL.png'), 128, 428, 7, 'torso'),
  };

  fs.writeFileSync(
    path.join(outDir, 'rig.json'),
    JSON.stringify({ width: W, height: H, groundY: 1009, centerX: 229, parts }, null, 2),
  );
  console.log('Saved boy rig:', Object.keys(parts).join(', '));
}

// ============================================================
// 2. SLICE GIRL (620 x 992)
// ============================================================
function sliceGirl() {
  const W = 620, H = 992;
  const outDir = 'public/assets/mushar/rigs/girl';
  const src = readRgba('public/assets/mushar/girl_with_3hand_logo.png', W, H);

  const bibBrown = sampleAvgRgb(src, W, H, 260, 620, 310, 650);
  const creamSleeve = sampleAvgRgb(src, W, H, 155, 420, 190, 450);
  const hairBrown = sampleAvgRgb(src, W, H, 120, 355, 160, 390);
  const neckSkin = sampleAvgRgb(src, W, H, 305, 348, 328, 362);

  console.log('Girl sampled colors:', { bibBrown, creamSleeve, hairBrown, neckSkin });

  // Viewer-LEFT Waving Arm (cream sleeve & peach hand cleanly separated from dark brown wavy hair!)
  const armLRoughPoly = [
    [0, 236], [128, 236], [134, 365], [220, 365], [238, 385],
    [225, 475], [160, 505], [75, 495], [30, 430], [0, 345]
  ];
  const armLBuf = extractMasked(src, W, H, (x, y, r, g, b) => {
    const inPoly = polyAlpha(armLRoughPoly, 1.5)(x, y);
    if (inPoly <= 0) return 0;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const cutLow = 128, cutHigh = 158;
    const isLight = Math.max(0, Math.min(1, (lum - cutLow) / (cutHigh - cutLow)));
    const definitelySleeve = x > 55 && x < 220 && y > 372 && y < 480 && lum > 116;
    const keep = definitelySleeve ? Math.max(isLight, 0.94) : isLight;
    return inPoly * keep;
  });
  paintCapUnder(armLBuf, W, H, 224, 412, 24, 34, creamSleeve);

  // Viewer-RIGHT Arm (cleanly outside right overall strap!)
  const armRPoly = [
    [392, 368], [620, 368], [620, 665], [492, 665],
    [435, 580], [420, 510], [408, 435], [392, 395]
  ];
  const armRBuf = extractMasked(src, W, H, polyAlpha(armRPoly, 1.5));
  paintCapUnder(armRBuf, W, H, 408, 408, 24, 32, creamSleeve);

  // Head + wavy hair (cleanly removes all bright hand/finger outlines behind waving arm!)
  const headPoly = [
    [0, 0], [620, 0], [620, 540], [470, 540], [400, 370],
    [318, 378], [238, 368], [218, 560], [0, 560]
  ];
  const headBuf = extractMasked(src, W, H, (x, y, r, g, b) => {
    const inH = polyAlpha(headPoly, 1.5)(x, y);
    if (inH <= 0) return 0;
    const inArm = pointInPoly(x, y, armLRoughPoly);
    if (inArm) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Stricter cutoff so zero faint fingertip edge remains on hair!
      if (lum > 130) return 0;
      if (lum > 110) return inH * ((130 - lum) / 20);
    }
    if (x > 395 && y > 372) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 152) return 0;
    }
    return inH;
  });
  paintInpaintUnder(headBuf, src, W, H, [
    [45, 368], [222, 368], [215, 488], [55, 488]
  ], hairBrown);
  paintCapUnder(headBuf, W, H, 316, 366, 36, 26, neckSkin);

  // Overalls torso + bib + golden buttons + exact 3-hand «مُشار» logo (100% untouched!)
  const torsoPoly = [
    [226, 360], [318, 372], [404, 360], [416, 460],
    [438, 580], [430, 682], [190, 682], [194, 575], [220, 445]
  ];
  const torsoBuf = extractMasked(src, W, H, polyAlpha(torsoPoly, 1.6));
  // Subtle compact pelvis overlap strictly inside overalls silhouette (zero wedge between thighs!)
  paintCapUnder(torsoBuf, W, H, 310, 662, 74, 14, bibBrown);

  // Viewer-LEFT Leg (thigh + shin/sneaker separated at knee y=795!)
  const legLAllPoly = [
    [186, 654], [308, 654], [306, 712], [282, 790],
    [258, 910], [238, 992], [55, 992], [85, 865],
    [140, 745]
  ];
  const thighLBuf = extractMasked(src, W, H, (x, y) => {
    const inLeg = polyAlpha(legLAllPoly, 1.5)(x, y);
    if (inLeg <= 0) return 0;
    const kneeCut = 805 + (x - 205) * 0.05;
    if (y > kneeCut + 6) return 0;
    if (y > kneeCut - 6) return (kneeCut + 6 - y) / 12;
    return inLeg;
  });
  paintCapUnder(thighLBuf, W, H, 245, 675, 58, 36, bibBrown);
  paintCapUnder(thighLBuf, W, H, 206, 796, 56, 30, bibBrown);

  const shinLBuf = extractMasked(src, W, H, (x, y) => {
    const inLeg = polyAlpha(legLAllPoly, 1.5)(x, y);
    if (inLeg <= 0) return 0;
    const kneeCut = 788 + (x - 205) * 0.05;
    if (y < kneeCut - 6) return 0;
    if (y < kneeCut + 6) return (y - (kneeCut - 6)) / 12;
    return inLeg;
  });
  paintCapUnder(shinLBuf, W, H, 206, 796, 54, 28, bibBrown);

  // Viewer-RIGHT Leg (thigh + shin/sneaker separated at knee y=795!)
  const legRAllPoly = [
    [308, 654], [434, 654], [442, 745], [452, 865],
    [480, 992], [298, 992], [298, 845], [308, 725]
  ];
  const thighRBuf = extractMasked(src, W, H, (x, y) => {
    const inLeg = polyAlpha(legRAllPoly, 1.5)(x, y);
    if (inLeg <= 0) return 0;
    const kneeCut = 805;
    if (y > kneeCut + 6) return 0;
    if (y > kneeCut - 6) return (kneeCut + 6 - y) / 12;
    return inLeg;
  });
  paintCapUnder(thighRBuf, W, H, 366, 675, 58, 36, bibBrown);
  paintCapUnder(thighRBuf, W, H, 372, 796, 56, 30, bibBrown);

  const shinRBuf = extractMasked(src, W, H, (x, y) => {
    const inLeg = polyAlpha(legRAllPoly, 1.5)(x, y);
    if (inLeg <= 0) return 0;
    const kneeCut = 788;
    if (y < kneeCut - 6) return 0;
    if (y < kneeCut + 6) return (y - (kneeCut - 6)) / 12;
    return inLeg;
  });
  paintCapUnder(shinRBuf, W, H, 372, 796, 54, 28, bibBrown);

  const parts = {
    head: cropAndSave(headBuf, W, H, path.join(outDir, 'head.png'), 316, 362, 1, 'torso'),
    armR: cropAndSave(armRBuf, W, H, path.join(outDir, 'armR.png'), 408, 408, 2, 'torso'),
    thighL: cropAndSave(thighLBuf, W, H, path.join(outDir, 'thighL.png'), 245, 675, 3, 'torso'),
    shinL: cropAndSave(shinLBuf, W, H, path.join(outDir, 'shinL.png'), 206, 796, 4, 'thighL'),
    thighR: cropAndSave(thighRBuf, W, H, path.join(outDir, 'thighR.png'), 366, 675, 3, 'torso'),
    shinR: cropAndSave(shinRBuf, W, H, path.join(outDir, 'shinR.png'), 372, 796, 4, 'thighR'),
    torso: cropAndSave(torsoBuf, W, H, path.join(outDir, 'torso.png'), 310, 650, 5, 'root'),
    armL: cropAndSave(armLBuf, W, H, path.join(outDir, 'armL.png'), 224, 412, 7, 'torso'),
  };

  fs.writeFileSync(
    path.join(outDir, 'rig.json'),
    JSON.stringify({ width: W, height: H, groundY: 988, centerX: 310, parts }, null, 2),
  );
  console.log('Saved girl rig:', Object.keys(parts).join(', '));
}

sliceBoy();
sliceGirl();
