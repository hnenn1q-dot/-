// Cleanly extracts all 7 turnaround & action sprites for Boy and Girl
// from public/assets/aistudio/8DF4AA24-D8B5-449B-9D4C-146A68DC5E8E_d8179bc8.png (1536x1024)
// using 8-connected components so diagonally adjacent poses (girl/jump & girl/front2)
// separate cleanly with ZERO clipping.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const W = 1536;
const H = 1024;
const SRC = 'public/assets/aistudio/8DF4AA24-D8B5-449B-9D4C-146A68DC5E8E_d8179bc8.png';

const raw = new Uint8Array(
  execFileSync('convert', [SRC, '-alpha', 'opaque', '-depth', '8', 'rgba:-'], {
    maxBuffer: 64 * 1024 * 1024,
  }),
);
if (raw.length !== W * H * 4) throw new Error('Unexpected raw length ' + raw.length);

// 1. Border-connected flood fill removes exterior white background AND faint neutral grey floor shadows
const visited = new Uint8Array(W * H);
const queue = new Int32Array(W * H);
let qh = 0, qt = 0;

function isBgOrShadow(idx) {
  const p = idx * 4;
  const r = raw[p], g = raw[p + 1], b = raw[p + 2];
  const minC = Math.min(r, g, b);
  const maxC = Math.max(r, g, b);
  if (minC >= 241 && maxC - minC <= 18) return true;
  if (minC >= 224 && maxC - minC <= 10 && Math.abs(r - b) <= 8) return true;
  return false;
}

function push(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const idx = y * W + x;
  if (visited[idx]) return;
  if (isBgOrShadow(idx)) {
    visited[idx] = 1;
    queue[qt++] = idx;
  }
}

for (let x = 0; x < W; x++) {
  push(x, 0);
  push(x, H - 1);
  push(x, 498);
}
for (let y = 0; y < H; y++) {
  push(0, y);
  push(W - 1, y);
}

while (qh < qt) {
  const idx = queue[qh++];
  raw[idx * 4 + 3] = 0;
  const x = idx % W;
  const y = (idx - x) / W;
  push(x - 1, y);
  push(x + 1, y);
  push(x, y - 1);
  push(x, y + 1);
}

// 2. Clean trapped pure-white gaps in lower leg zones only (never face/eyes/teeth/sneakers)
const legZones = [
  [335, 485],
  [840, 1020],
];
for (const [y0, y1] of legZones) {
  for (let y = y0; y <= y1; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (visited[idx]) continue;
      const p = idx * 4;
      const minC = Math.min(raw[p], raw[p + 1], raw[p + 2]);
      const maxC = Math.max(raw[p], raw[p + 1], raw[p + 2]);
      if (minC >= 249 && maxC - minC <= 6) {
        visited[idx] = 1;
        raw[p + 3] = 0;
      }
    }
  }
}

// 3. Soft 2-pass white-fringe feather on edge pixels bordering transparent background
for (let pass = 0; pass < 2; pass++) {
  const edits = [];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = y * W + x;
      const p = idx * 4;
      if (raw[p + 3] === 0) continue;
      if (
        raw[(idx - 1) * 4 + 3] === 0 ||
        raw[(idx + 1) * 4 + 3] === 0 ||
        raw[(idx - W) * 4 + 3] === 0 ||
        raw[(idx + W) * 4 + 3] === 0
      ) {
        const minC = Math.min(raw[p], raw[p + 1], raw[p + 2]);
        const maxC = Math.max(raw[p], raw[p + 1], raw[p + 2]);
        if (minC >= 205 && maxC - minC <= 26) {
          edits.push([p, minC]);
        }
      }
    }
  }
  for (const [p, minC] of edits) {
    const t = Math.max(0, Math.min(1, (240 - minC) / 36));
    raw[p + 3] = Math.round(raw[p + 3] * t * t);
  }
}

// 4. Connected-component labeling (8-connected) separates EVERY sprite accurately even when diagonal!
const comp = new Int32Array(W * H);
const comps = [];
const bfs = new Int32Array(W * H);
let nextId = 1;

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const startIdx = y * W + x;
    if (comp[startIdx] !== 0 || raw[startIdx * 4 + 3] <= 24) continue;
    const id = nextId++;
    let head = 0, tail = 0;
    bfs[tail++] = startIdx;
    comp[startIdx] = id;
    let minX = x, maxX = x, minY = y, maxY = y, count = 0;

    while (head < tail) {
      const idx = bfs[head++];
      count++;
      const cx = idx % W;
      const cy = (idx - cx) / W;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= W) continue;
          const nIdx = ny * W + nx;
          if (comp[nIdx] === 0 && raw[nIdx * 4 + 3] > 24) {
            comp[nIdx] = id;
            bfs[tail++] = nIdx;
          }
        }
      }
    }
    if (count > 5000) {
      comps.push({ id, minX, maxX, minY, maxY, count, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5 });
    }
  }
}

const boyComps = comps.filter((c) => c.cy < 490).sort((a, b) => a.cx - b.cx);
const girlComps = comps.filter((c) => c.cy >= 490).sort((a, b) => a.cx - b.cx);
console.log(`Found ${boyComps.length} boy components, ${girlComps.length} girl components`);

if (boyComps.length !== 7 || girlComps.length !== 7) {
  console.log('boyComps:', boyComps);
  console.log('girlComps:', girlComps);
  throw new Error('Expected 7 boy and 7 girl components');
}

const NAMES = ['front', 'side', 'back', 'walk', 'run', 'jump', 'front2'];

function saveGroup(gender, list) {
  const outDir = `public/assets/mushar/sprites/${gender}`;
  fs.mkdirSync(outDir, { recursive: true });
  const meta = {};
  let sharedGroundY = 0;

  // Standing baseline (bottom of sneakers on ground poses)
  list.forEach((c, i) => {
    const name = NAMES[i];
    if (name === 'front' || name === 'side' || name === 'back' || name === 'front2') {
      sharedGroundY = Math.max(sharedGroundY, c.maxY);
    }
  });

  // Also compute shared horizontal silhouette height (head-to-toe of front)
  const frontH = list[0].maxY - list[0].minY + 1;

  list.forEach((c, i) => {
    const name = NAMES[i];
    const pad = 4;
    const x0 = Math.max(0, c.minX - pad);
    const x1 = Math.min(W - 1, c.maxX + pad);
    const y0 = Math.max(0, c.minY - pad);
    const y1 = Math.min(H - 1, c.maxY + pad);
    const cw = x1 - x0 + 1;
    const ch = y1 - y0 + 1;
    const out = new Uint8Array(cw * ch * 4);

    // Only keep pixels belonging to THIS connected component (+ soft feather border around it)
    for (let y = 0; y < ch; y++) {
      const sy = y0 + y;
      for (let x = 0; x < cw; x++) {
        const sx = x0 + x;
        const sIdx = sy * W + sx;
        const sp = sIdx * 4;
        const dp = (y * cw + x) * 4;
        if (comp[sIdx] === c.id) {
          out[dp] = raw[sp];
          out[dp + 1] = raw[sp + 1];
          out[dp + 2] = raw[sp + 2];
          out[dp + 3] = raw[sp + 3];
        } else if (raw[sp + 3] > 0) {
          // Check 1px neighbor for anti-aliased edge pixel
          let touches = false;
          for (let dy = -1; dy <= 1 && !touches; dy++) {
            const ny = sy + dy;
            if (ny < 0 || ny >= H) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = sx + dx;
              if (nx < 0 || nx >= W) continue;
              if (comp[ny * W + nx] === c.id) { touches = true; break; }
            }
          }
          if (touches && raw[sp + 3] < 200) {
            out[dp] = raw[sp];
            out[dp + 1] = raw[sp + 1];
            out[dp + 2] = raw[sp + 2];
            out[dp + 3] = raw[sp + 3];
          }
        }
      }
    }

    const tmp = path.join(outDir, `${name}.raw`);
    const dst = path.join(outDir, `${name}.png`);
    fs.writeFileSync(tmp, out);
    execFileSync('convert', ['-size', `${cw}x${ch}`, '-depth', '8', `rgba:${tmp}`, dst]);
    fs.unlinkSync(tmp);

    // Distance from bottom of sprite to shared ground baseline
    const footBottomY = c.maxY - y0;
    meta[name] = {
      file: `${name}.png`,
      w: cw,
      h: ch,
      aspect: Number((cw / ch).toFixed(5)),
      minX: x0,
      minY: y0,
      footBottomY,
      heightRatioToFront: Number((ch / frontH).toFixed(4)),
    };
    console.log(`${gender}/${name}: ${cw}x${ch} (ratio=${(ch / frontH).toFixed(3)})`);
  });

  meta._frontHeight = frontH;
  meta._sharedGroundY = sharedGroundY;
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(meta, null, 2));
}

saveGroup('boy', boyComps);
saveGroup('girl', girlComps);
console.log('Done extracting all 14 clean sprites via connected components!');
