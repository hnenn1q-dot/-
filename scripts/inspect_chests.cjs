// Generates zoomed chest grids for front/side/walk/run/jump so we can place exact
// fabric cleanups and official 3-hand «مُشار» logo stamps with zero guesswork.
const fs = require('fs');
const { execFileSync } = require('child_process');

const POSES = ['front', 'side', 'walk', 'run', 'jump'];
const CELL = 180;
const SCALE = 2;

function renderRow(gender) {
  const manifest = JSON.parse(fs.readFileSync(`public/assets/mushar/sprites/${gender}/manifest.json`, 'utf8'));
  const tiles = [];
  for (const pose of POSES) {
    const info = manifest[pose];
    const src = `public/assets/mushar/sprites/${gender}/${info.file}`;
    const raw = new Uint8Array(execFileSync('convert', [src, '-depth', '8', 'rgba:-']));
    const w = info.w, h = info.h;
    // Crop torso zone y=36%..72%
    const cy0 = Math.floor(h * 0.36);
    const ch = Math.floor(h * 0.32);
    const out = new Uint8Array(CELL * SCALE * ch * SCALE * 4);
    const cw = CELL * SCALE;
    const chs = ch * SCALE;
    for (let y = 0; y < chs; y++) {
      const sy = cy0 + Math.floor(y / SCALE);
      for (let x = 0; x < cw; x++) {
        const sx = Math.floor(x / SCALE) - Math.floor((CELL - w) / 2);
        const dp = (y * cw + x) * 4;
        // Soft sage bg
        let r = 215, g = 230, b = 205;
        if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
          const sp = (sy * w + sx) * 4;
          const a = raw[sp + 3] / 255;
          r = raw[sp] * a + r * (1 - a);
          g = raw[sp + 1] * a + g * (1 - a);
          b = raw[sp + 2] * a + b * (1 - a);
        }
        // Subtle 20px source grid lines
        const gx = Math.floor(x / SCALE) - Math.floor((CELL - w) / 2);
        const gy = sy;
        if (gx >= 0 && gx < w && (gx % 20 === 0 || gy % 20 === 0)) {
          r = r * 0.8 + 40;
          g = g * 0.8 + 10;
          b = b * 0.8;
        }
        out[dp] = Math.min(255, Math.round(r));
        out[dp + 1] = Math.min(255, Math.round(g));
        out[dp + 2] = Math.min(255, Math.round(b));
        out[dp + 3] = 255;
      }
    }
    const tmp = `public/assets/mushar/_chest_${gender}_${pose}.png`;
    const rawTmp = `public/assets/mushar/_chest_${gender}_${pose}.raw`;
    fs.writeFileSync(rawTmp, out);
    execFileSync('convert', ['-size', `${cw}x${chs}`, '-depth', '8', `rgba:${rawTmp}`, tmp]);
    fs.unlinkSync(rawTmp);
    tiles.push(tmp);
    console.log(`${gender}/${pose}: size=${w}x${h}, chestY=${cy0}..${cy0 + ch}`);
  }
  execFileSync('convert', [...tiles, '+append', `public/assets/mushar/_chests_${gender}.png`]);
  tiles.forEach((t) => fs.unlinkSync(t));
}

renderRow('boy');
renderRow('girl');
execFileSync('convert', ['public/assets/mushar/_chests_boy.png', 'public/assets/mushar/_chests_girl.png', '-append', 'public/assets/mushar/_chests_all.png']);
fs.unlinkSync('public/assets/mushar/_chests_boy.png');
fs.unlinkSync('public/assets/mushar/_chests_girl.png');
console.log('Wrote public/assets/mushar/_chests_all.png');
