// Software renderer that composites the sliced 2D skeletal rig parts using exact
// hierarchical joint transforms to visually verify seams, caps, hair fills, and logo integrity.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function readRgba(filePath, w, h) {
  const buf = execFileSync('convert', [filePath, '-depth', '8', 'rgba:-'], {
    maxBuffer: 64 * 1024 * 1024,
  });
  return new Uint8Array(buf);
}

function writeRgba(buf, w, h, outPath) {
  const tmp = outPath + '.raw';
  fs.writeFileSync(tmp, buf);
  execFileSync('convert', ['-size', `${w}x${h}`, '-depth', '8', `rgba:${tmp}`, outPath]);
  fs.unlinkSync(tmp);
}

// 2D affine matrix [a, b, c, d, tx, ty] mapping local point (x,y) -> (a*x+c*y+tx, b*x+d*y+ty)
function mul(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}
function translate(tx, ty) { return [1, 0, 0, 1, tx, ty]; }
function rotate(ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [c, s, -s, c, 0, 0];
}
function scale(sx, sy) { return [sx, 0, 0, sy, 0, 0]; }
function inv(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  return [
    m[3] / det,
    -m[1] / det,
    -m[2] / det,
    m[0] / det,
    (m[2] * m[5] - m[3] * m[4]) / det,
    (m[1] * m[4] - m[0] * m[5]) / det,
  ];
}

function drawSprite(dst, dw, dh, src, sw, sh, mat) {
  const im = inv(mat);
  const corners = [
    [0, 0], [sw, 0], [sw, sh], [0, sh],
  ].map(([x, y]) => [mat[0] * x + mat[2] * y + mat[4], mat[1] * x + mat[3] * y + mat[5]]);
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map(c => c[0]))));
  const x1 = Math.min(dw - 1, Math.ceil(Math.max(...corners.map(c => c[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map(c => c[1]))));
  const y1 = Math.min(dh - 1, Math.ceil(Math.max(...corners.map(c => c[1]))));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const sx = im[0] * x + im[2] * y + im[4];
      const sy = im[1] * x + im[3] * y + im[5];
      if (sx < 0 || sy < 0 || sx >= sw - 1 || sy >= sh - 1) continue;
      const ix = Math.floor(sx), iy = Math.floor(sy);
      const fx = sx - ix, fy = sy - iy;
      const i00 = (iy * sw + ix) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const sa = (
        src[i00 + 3] * (1 - fx) * (1 - fy) +
        src[i10 + 3] * fx * (1 - fy) +
        src[i01 + 3] * (1 - fx) * fy +
        src[i11 + 3] * fx * fy
      ) / 255;
      if (sa < 0.01) continue;
      const sr = src[i00] * (1 - fx) * (1 - fy) + src[i10] * fx * (1 - fy) + src[i01] * (1 - fx) * fy + src[i11] * fx * fy;
      const sg = src[i00 + 1] * (1 - fx) * (1 - fy) + src[i10 + 1] * fx * (1 - fy) + src[i01 + 1] * (1 - fx) * fy + src[i11 + 1] * fx * fy;
      const sb = src[i00 + 2] * (1 - fx) * (1 - fy) + src[i10 + 2] * fx * (1 - fy) + src[i01 + 2] * (1 - fx) * fy + src[i11 + 2] * fx * fy;
      const di = (y * dw + x) * 4;
      const da = dst[di + 3] / 255;
      const oa = sa + da * (1 - sa);
      dst[di] = Math.round((sr * sa + dst[di] * da * (1 - sa)) / oa);
      dst[di + 1] = Math.round((sg * sa + dst[di + 1] * da * (1 - sa)) / oa);
      dst[di + 2] = Math.round((sb * sa + dst[di + 2] * da * (1 - sa)) / oa);
      dst[di + 3] = Math.round(oa * 255);
    }
  }
}

function renderRigSheet(gender) {
  const dir = `public/assets/mushar/rigs/${gender}`;
  const rig = JSON.parse(fs.readFileSync(path.join(dir, 'rig.json'), 'utf8'));
  const imgs = {};
  for (const [k, p] of Object.entries(rig.parts)) {
    imgs[k] = readRgba(path.join(dir, p.file), p.w, p.h);
  }

  const poses = [
    { name: 'idle',    bodyY: 0,   torsoR: 0,     headR: 0,     armL: 0,     armR: 0,     thL: 0,     shL: 0,     thR: 0,     shR: 0,     syL: 1,    syR: 1,    lyL: 0,   lyR: 0 },
    { name: 'walkL',   bodyY: -14, torsoR: 0.02,  headR: -0.02, armL: 0.14,  armR: -0.14, thL: 0.10,  shL: -0.12, thR: -0.03, shR: 0.03,  syL: 0.84, syR: 1.0,  lyL: -34, lyR: 0 },
    { name: 'walkR',   bodyY: -14, torsoR: -0.02, headR: 0.02,  armL: -0.14, armR: 0.14,  thL: 0.03,  shL: -0.03, thR: -0.10, shR: 0.12,  syL: 1.0,  syR: 0.84, lyL: 0,   lyR: -34 },
    { name: 'runL',    bodyY: -30, torsoR: 0.04,  headR: -0.03, armL: 0.22,  armR: -0.22, thL: 0.16,  shL: -0.20, thR: -0.05, shR: 0.04,  syL: 0.74, syR: 0.98, lyL: -58, lyR: 0 },
    { name: 'crouch',  bodyY: 48,  torsoR: 0.02,  headR: -0.02, armL: 0.12,  armR: -0.12, thL: 0.16,  shL: -0.22, thR: -0.16, shR: 0.22,  syL: 0.84, syR: 0.84, lyL: 0,   lyR: 0 },
    { name: 'jump',    bodyY: -105,torsoR: 0,     headR: -0.02, armL: -0.22, armR: 0.22,  thL: 0.18,  shL: -0.28, thR: -0.14, shR: 0.20,  syL: 0.80, syR: 0.88, lyL: -26, lyR: -10 },
  ];

  const sc = 0.36;
  const cw = Math.round((rig.width + 180) * sc);
  const ch = Math.round((rig.height + 160) * sc);
  const sw = cw * poses.length;
  const sh = ch;
  const sheet = new Uint8Array(sw * sh * 4);
  // Warm cream studio background so any gap or dark edge stands out clearly!
  for (let i = 0; i < sw * sh * 4; i += 4) {
    sheet[i] = 247; sheet[i + 1] = 236; sheet[i + 2] = 220; sheet[i + 3] = 255;
  }

  const order = Object.entries(rig.parts).sort((a, b) => a[1].zOrder - b[1].zOrder);

  poses.forEach((pose, idx) => {
    const ox = idx * cw + 90 * sc;
    const oy = 110 * sc;
    const rootMat = mul(translate(ox, oy), scale(sc, sc));

    const world = {};
    const tP = rig.parts.torso;
    world.torso = mul(rootMat, mul(translate(tP.pivotX, tP.pivotY + pose.bodyY), mul(rotate(pose.torsoR), translate(-tP.pivotX, -tP.pivotY))));

    const attach = (name, parentMat, rot, scaleY = 1, offY = 0) => {
      const p = rig.parts[name];
      world[name] = mul(
        parentMat,
        mul(translate(p.pivotX, p.pivotY + offY), mul(rotate(rot), mul(scale(1, scaleY), translate(-p.pivotX, -p.pivotY)))),
      );
    };

    attach('head', world.torso, pose.headR);
    attach('armL', world.torso, pose.armL);
    attach('armR', world.torso, pose.armR);
    attach('thighL', world.torso, pose.thL, pose.syL, pose.lyL);
    attach('shinL', world.thighL, pose.shL, 0.94 + pose.syL * 0.06);
    attach('thighR', world.torso, pose.thR, pose.syR, pose.lyR);
    attach('shinR', world.thighR, pose.shR, 0.94 + pose.syR * 0.06);

    for (const [k, p] of order) {
      const mat = mul(world[k], translate(p.x, p.y));
      drawSprite(sheet, sw, sh, imgs[k], p.w, p.h, mat);
    }
  });

  const outPath = `public/assets/mushar/_${gender}_poses_sheet.png`;
  writeRgba(sheet, sw, sh, outPath);
  console.log(`Rendered ${outPath}: ${sw}x${sh}`);
}

renderRigSheet('boy');
renderRigSheet('girl');
