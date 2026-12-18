import * as THREE from 'three';

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createGrassTexture(anisotropy = 4): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = '#9ac06c';
  ctx.fillRect(0, 0, 256, 256);
  // Soft warm sunlit blade dapple
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137 + Math.floor(i / 4) * 19) % 256;
    const r = 3 + (i % 7);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(176, 210, 118, 0.32)'
        : i % 3 === 1
          ? 'rgba(122, 166, 86, 0.25)'
          : 'rgba(218, 224, 152, 0.16)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createStonePathTexture(anisotropy = 4): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = '#e7cfa9';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const ox = (row % 2) * 32;
      const x = (col * 64 + ox) % 256;
      const y = row * 64;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f1dfc0' : '#dfbf93';
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 4, 56, 56, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(155, 115, 72, 0.24)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createAwningTexture(
  colorA = '#f49b6c',
  colorB = '#fff5e6',
  anisotropy = 4,
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  const stripes = 8;
  const w = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * w, 0, w + 1, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createWoodTexture(anisotropy = 4): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256);
  ctx.fillStyle = '#9c633c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6; i++) {
    const y = i * 42;
    ctx.fillStyle = i % 2 === 0 ? '#a86e44' : '#8d5733';
    ctx.fillRect(0, y, 256, 40);
    ctx.fillStyle = 'rgba(62, 34, 16, 0.2)';
    ctx.fillRect(0, y + 40, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(61, 35, 20, 0.42)');
  grad.addColorStop(0.55, 'rgba(61, 35, 20, 0.18)');
  grad.addColorStop(1, 'rgba(61, 35, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#78bde0');
  grad.addColorStop(0.4, '#b8e0ef');
  grad.addColorStop(0.68, '#fbe9ce');
  grad.addColorStop(0.84, '#ffe1bf');
  grad.addColorStop(1.0, '#f7d5b0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignLabelTexture(
  arabicText: string,
  subText = '',
  bgColor = '#6b3f24',
  textColor = '#fffaf2',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  // Rounded chocolate-and-gold plaque
  ctx.fillStyle = '#f5b942';
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 176, 40);
  ctx.fill();

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(20, 20, 472, 152, 30);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillStyle = textColor;
  ctx.font = 'bold 64px "Baloo Bhaijaan 2", "Cairo", sans-serif';
  ctx.fillText(arabicText, 256, subText ? 80 : 98);

  if (subText) {
    ctx.fillStyle = '#ffdfb3';
    ctx.font = '600 32px "Cairo", sans-serif';
    ctx.fillText(subText, 256, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedLogoTex: THREE.Texture | null = null;
let cachedBibLogoTex: THREE.Texture | null = null;

/**
 * Exact official transparent «مُشار» logo (1895x724, ratio 2.617)
 * containing all 3 hand signs, peach ear inside «م», and golden rays.
 */
export const MUSHAR_LOGO_ASPECT = 1895 / 724;

export function loadMusharLogoTexture(): THREE.Texture {
  if (cachedLogoTex) return cachedLogoTex;
  const loader = new THREE.TextureLoader();
  const tex = loader.load('/assets/mushar/mushar_logo_transparent.png');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  cachedLogoTex = tex;
  return tex;
}

/**
 * Same EXACT «مُشار» logo with a soft cream contour outline so the chocolate-brown
 * letters and all 3 hand signs remain 100% faithful & crisp on brown overalls.
 */
export function loadMusharBibLogoTexture(): THREE.Texture {
  if (cachedBibLogoTex) return cachedBibLogoTex;
  const loader = new THREE.TextureLoader();
  const tex = loader.load('/assets/mushar/mushar_logo_for_bib.png');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  cachedBibLogoTex = tex;
  return tex;
}

const standeeCache = new Map<string, { texture: THREE.CanvasTexture; aspect: number }>();

/**
 * Loads the EXACT user-attached Boy (left half) or Girl (right half) artwork verbatim.
 * Flood-fills ONLY exterior border-connected white background pixels to transparent
 * so white eyes, catchlights, teeth, and cream outfits remain 100% original and opaque.
 */
export function loadExactCharacterStandeeTexture(
  gender: 'boy' | 'girl',
  maxAnisotropy = 4,
): { texture: THREE.CanvasTexture; aspect: number } {
  const existing = standeeCache.get(gender);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  const result = { texture: tex, aspect: 512 / 680 };
  standeeCache.set(gender, result);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const srcX = gender === 'boy' ? 0 : Math.floor(img.width * 0.49);
    const srcW =
      gender === 'boy'
        ? Math.floor(img.width * 0.48)
        : img.width - srcX;
    const srcH = img.height;

    const temp = document.createElement('canvas');
    temp.width = 512;
    temp.height = Math.round((srcH / srcW) * 512);
    const tctx = temp.getContext('2d');
    if (!tctx) return;

    tctx.drawImage(img, srcX, 0, srcW, srcH, 0, 0, temp.width, temp.height);
    const w = temp.width;
    const h = temp.height;
    const imageData = tctx.getImageData(0, 0, w, h);
    const data = imageData.data;

    // BFS flood-fill from image border ONLY (protects eyes, teeth, cream shirt!)
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let qHead = 0;
    let qTail = 0;

    const isWhiteBg = (idx: number): boolean => {
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      return minC >= 242 && maxC - minC <= 18;
    };

    const push = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const idx = y * w + x;
      if (visited[idx]) return;
      if (isWhiteBg(idx)) {
        visited[idx] = 1;
        queue[qTail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      push(x, 0);
      push(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      push(0, y);
      push(w - 1, y);
    }

    while (qHead < qTail) {
      const idx = queue[qHead++];
      data[idx * 4 + 3] = 0;
      const x = idx % w;
      const y = (idx - x) / w;
      push(x - 1, y);
      push(x + 1, y);
      push(x, y - 1);
      push(x, y + 1);
    }

    // Soft 1px feather only adjacent to removed background pixels
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (visited[idx]) continue;
        if (
          visited[idx - 1] ||
          visited[idx + 1] ||
          visited[idx - w] ||
          visited[idx + w]
        ) {
          const p = idx * 4;
          const minC = Math.min(data[p], data[p + 1], data[p + 2]);
          const maxC = Math.max(data[p], data[p + 1], data[p + 2]);
          if (minC >= 224 && maxC - minC <= 22) {
            const t = (244 - minC) / 20;
            data[p + 3] = Math.round(data[p + 3] * Math.max(0, Math.min(1, t)));
          }
        }
      }
    }

    // Find tight non-transparent bounding box so sneakers touch exact ground (y = 0)
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 24) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    tctx.putImageData(imageData, 0, 0);

    const cropW = Math.max(1, maxX - minX + 1);
    const cropH = Math.max(1, maxY - minY + 1);
    const outW = 512;
    const outH = Math.round((cropH / cropW) * outW);
    canvas.width = outW;
    canvas.height = outH;
    const outCtx = canvas.getContext('2d');
    if (!outCtx) return;
    outCtx.clearRect(0, 0, outW, outH);
    outCtx.drawImage(temp, minX, minY, cropW, cropH, 0, 0, outW, outH);

    result.aspect = outW / outH;
    tex.needsUpdate = true;
  };
  img.src = '/assets/aistudio/996A69DC-656B-4BB1-8ACC-987F5DCDBF50_84786d54.png';

  return result;
}

