import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const PARK_HORIZON_URL = new URL('../assets/park/horizon-romantic-park.webp', import.meta.url).href;
const TREE_SAKURA_URL = new URL('../assets/park/tree-sakura.glb', import.meta.url).href;
const TREE_PARK_URL = new URL('../assets/park/tree-park.glb', import.meta.url).href;
const BUSH_FLOWER_URL = new URL('../assets/park/bush-flowering.glb', import.meta.url).href;
const PERGOLA_SAKURA_URL = new URL('../assets/park/pergola-sakura.glb', import.meta.url).href;

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 100% tile-seamless sunlit meadow texture
function makeMeadowTextures() {
  const size = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');
  const rng = mulberry32(4109);

  ctx.fillStyle = '#5a7e3f';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const x = rng() * size, y = rng() * size, r = 46 + rng() * 116;
    const warm = rng() > 0.42;
    const c0 = warm ? 'rgba(154, 172, 82, 0.22)' : 'rgba(46, 80, 42, 0.20)';
    const c1 = 'rgba(90, 126, 63, 0)';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox, py = y + oy;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, c0);
        g.addColorStop(1, c1);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  for (let i = 0; i < 24000; i++) {
    const x = rng() * size, y = rng() * size;
    const len = 5 + rng() * 11;
    const ang = -Math.PI * 0.5 + (rng() - 0.5) * 0.85;
    const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len;
    const pick = rng();
    ctx.strokeStyle = pick < 0.34 ? 'rgba(164,178,86,0.42)'
      : pick < 0.70 ? 'rgba(62,98,42,0.42)'
      : pick < 0.90 ? 'rgba(198,174,98,0.34)'
      : 'rgba(108,144,64,0.38)';
    ctx.lineWidth = 0.8 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
    if (x < 16 || x > size - 16 || y < 16 || y > size - 16) {
      const wx = x < 16 ? x + size : x > size - 16 ? x - size : x;
      const wy = y < 16 ? y + size : y > size - 16 ? y - size : y;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + dx, wy + dy);
      ctx.stroke();
    }
  }

  // Soft fallen sakura petals & warm wildflowers scattered across the meadow
  for (let i = 0; i < 680; i++) {
    const x = rng() * size, y = rng() * size;
    const petal = rng() < 0.68;
    ctx.fillStyle = petal ? 'rgba(255, 210, 224, 0.58)' : 'rgba(255, 242, 194, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y, petal ? 2.8 : 1.7, petal ? 1.5 : 1.7, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new T.CanvasTexture(colCanvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(18, 18);
  map.anisotropy = 4;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = '#cfcfcf';
  rctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i++) {
    const v = 160 + Math.floor(rng() * 82);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(rng() * 512, rng() * 512, 2 + rng() * 5, 2 + rng() * 5);
  }
  const bump = new T.CanvasTexture(roughCanvas);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  bump.repeat.set(18, 18);
  return {map, bump};
}

function makeFlagstoneTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const rng = mulberry32(991);
  ctx.fillStyle = '#d4c3aa';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1100; i++) {
    const v = 178 + Math.floor(rng() * 52);
    ctx.fillStyle = `rgba(${v},${v - 12},${v - 28},0.28)`;
    ctx.fillRect(rng() * 256, rng() * 256, 4 + rng() * 14, 4 + rng() * 14);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}

function makeWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const rng = mulberry32(612);
  ctx.fillStyle = '#9c633e';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 190; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(132,86,54,0.34)' : 'rgba(66,38,22,0.34)';
    ctx.fillRect(0, rng() * 128, 256, 1 + rng() * 3.5);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}

function makeCreamWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const rng = mulberry32(688);
  ctx.fillStyle = '#f5ede2';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,252,246,0.45)' : 'rgba(208,194,176,0.28)';
    ctx.fillRect(0, rng() * 128, 256, 1 + rng() * 3.0);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}

function makeBarkTextures(isSakura = true) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  const rng = mulberry32(isSakura ? 733 : 819);
  ctx.fillStyle = isSakura ? '#6f4e45' : '#655140';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 520; i++) {
    ctx.fillStyle = rng() > 0.45 ? 'rgba(138,104,88,0.46)' : 'rgba(48,32,26,0.45)';
    ctx.fillRect(rng() * 256, rng() * 512, 2 + rng() * 5, 18 + rng() * 48);
  }
  // Characteristic warm cherry-bark horizontal lenticels
  for (let i = 0; i < (isSakura ? 220 : 100); i++) {
    ctx.fillStyle = isSakura ? 'rgba(196,154,132,0.52)' : 'rgba(42,32,24,0.45)';
    ctx.fillRect(rng() * 236, rng() * 512, 12 + rng() * 26, isSakura ? 2.5 : 3.2);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;

  const bc = document.createElement('canvas');
  bc.width = 128; bc.height = 256;
  const bctx = bc.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 420; i++) {
    const v = rng() > 0.5 ? 190 : 55;
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(rng() * 128, rng() * 256, 2 + rng() * 4, 12 + rng() * 28);
  }
  const bump = new T.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  return {map, bump};
}

// Crisp lacy alpha-cutout botanical cherry-blossom sprig & park-leaf cluster texture for S2 3D curved dome shells!
// Lets golden sunset sky twinkle delicately through outer petals — ZERO paper cross-cards AND ZERO cotton-candy blobs!
function makeBotanicalFoliageTextures({seed, sakura, bush = false}) {
  const S = 512;
  const colC = document.createElement('canvas');
  colC.width = colC.height = S;
  const ctx = colC.getContext('2d');
  const bmpC = document.createElement('canvas');
  bmpC.width = bmpC.height = S;
  const bctx = bmpC.getContext('2d');
  const rng = mulberry32(seed);

  ctx.clearRect(0, 0, S, S);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, S, S);

  // Subtle dark botanical twigs radiating from the center of each cupped bough spray
  ctx.strokeStyle = sakura ? 'rgba(92, 58, 54, 0.85)' : 'rgba(66, 52, 36, 0.80)';
  ctx.lineCap = 'round';
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const len = 110 + rng() * 75;
    ctx.lineWidth = 3.0 + rng() * 2.2;
    ctx.beginPath();
    ctx.moveTo(S * 0.5, S * 0.5);
    ctx.quadraticCurveTo(
      S * 0.5 + Math.cos(a + 0.25) * len * 0.52,
      S * 0.5 + Math.sin(a + 0.25) * len * 0.52,
      S * 0.5 + Math.cos(a) * len,
      S * 0.5 + Math.sin(a) * len
    );
    ctx.stroke();
  }

  const palette = sakura
    ? ['#e0a6bc', '#efb8cb', '#f8cedc', '#fde2eb', '#fff2f5', '#fff8f2']
    : ['#7a9c5a', '#94b56a', '#aec878', '#c8d682', '#dfd892', '#f0eba4'];

  // Dense core transitioning organically into lacy scalloped individual petals/leaves near the perimeter!
  const count = sakura ? 260 : 230;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    // Biased radial fill so center is full & rich while outer 25% breaks into feathery individual flowers/leaves
    const rad = Math.pow(rng(), 0.68) * (S * 0.43);
    const ang = rng() * Math.PI * 2;
    const x = S * 0.5 + Math.cos(ang) * rad;
    const y = S * 0.5 + Math.sin(ang) * rad;
    const tierIdx = Math.min(palette.length - 1, Math.floor((t * 0.65 + (rad / (S * 0.44)) * 0.35) * palette.length));
    const fillCol = palette[Math.max(0, tierIdx)];
    const bumpV = 95 + Math.floor((tierIdx / (palette.length - 1)) * 145);
    const bumpCol = `rgb(${bumpV},${bumpV},${bumpV})`;
    const r = sakura ? (12 + rng() * 14) : (14 + rng() * 16);
    const rot = rng() * Math.PI * 2;

    if (sakura) {
      ctx.fillStyle = fillCol;
      bctx.fillStyle = bumpCol;
      for (let p = 0; p < 5; p++) {
        const pa = rot + (p / 5) * Math.PI * 2;
        const px = x + Math.cos(pa) * r * 0.54;
        const py = y + Math.sin(pa) * r * 0.54;
        ctx.beginPath();
        ctx.ellipse(px, py, r * 0.55, r * 0.37, pa, 0, Math.PI * 2);
        ctx.fill();
        bctx.beginPath();
        bctx.ellipse(px, py, r * 0.52, r * 0.34, pa, 0, Math.PI * 2);
        bctx.fill();
      }
      ctx.fillStyle = '#ffd99a';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.17, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.96, r * 0.50, rot, 0, Math.PI * 2);
      ctx.fill();
      bctx.fillStyle = bumpCol;
      bctx.beginPath();
      bctx.ellipse(x, y, r * 0.90, r * 0.46, rot, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  // Delicate pastel hydrangea / meadow blossoms tucked into flowering bushes!
  if (bush) {
    const blooms = ['#ffd8e6', '#fff2d8', '#e2d8ff', '#ffe4ef'];
    for (let i = 0; i < 24; i++) {
      const rad = Math.pow(rng(), 0.72) * (S * 0.36);
      const ang = rng() * Math.PI * 2;
      const x = S * 0.5 + Math.cos(ang) * rad;
      const y = S * 0.5 + Math.sin(ang) * rad;
      const r = 8 + rng() * 7;
      ctx.fillStyle = blooms[Math.floor(rng() * blooms.length)];
      for (let p = 0; p < 4; p++) {
        const pa = (p / 4) * Math.PI * 2 + rng() * 0.3;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(pa) * r * 0.5, y + Math.sin(pa) * r * 0.5, r * 0.54, r * 0.44, pa, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const map = new T.CanvasTexture(colC);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;

  const bump = new T.CanvasTexture(bmpC);
  return {map, bump};
}

// Legacy paper-card bough sprite kept ONLY for `?park=old` A/B comparison toggle
function makeLegacyBoughSprite({seed, sakura}) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const rng = mulberry32(seed);
  ctx.clearRect(0, 0, S, S);
  const palette = sakura
    ? ['#c8758e', '#de8fa7', '#f0aec0', '#fbc8d7', '#ffe2eb', '#fff3f6']
    : ['#3c5f2c', '#4e7535', '#658f3e', '#86a648', '#b89444'];
  for (let i = 0; i < 260; i++) {
    const rad = Math.pow(rng(), 0.62) * (S * 0.42), ang = rng() * Math.PI * 2;
    const x = S * 0.5 + Math.cos(ang) * rad, y = S * 0.5 + Math.sin(ang) * rad * 0.92;
    ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
    ctx.beginPath();
    ctx.ellipse(x, y, 10 + rng() * 12, 7 + rng() * 8, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeLegacyCrossedClusterGeo() {
  const planes = [
    new T.PlaneGeometry(2.0, 2.0),
    new T.PlaneGeometry(2.0, 2.0).rotateY(Math.PI / 3),
    new T.PlaneGeometry(2.0, 2.0).rotateY(-Math.PI / 3),
    new T.PlaneGeometry(1.85, 1.85).rotateX(Math.PI * 0.42).translate(0, 0.25, 0),
  ];
  const positions = [], normals = [], uvs = [], indices = [];
  let offset = 0;
  for (const g of planes) {
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      positions.push(x, y, z);
      const nl = Math.hypot(x, y + 0.55, z) || 1;
      normals.push(x / nl, (y + 0.55) / nl, z / nl);
      uvs.push(uv.getX(i), uv.getY(i));
    }
    for (const idx of g.index.array) indices.push(idx + offset);
    offset += p.count;
    g.dispose();
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function makeMeadowTuftTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const rng = mulberry32(3141);
  ctx.clearRect(0, 0, S, S);
  for (let i = 0; i < 42; i++) {
    const bx = S * (0.18 + rng() * 0.64);
    const h = 75 + rng() * 135;
    const lean = (bx - S * 0.5) * 0.7 + (rng() - 0.5) * 55;
    const shade = rng();
    ctx.strokeStyle = shade < 0.35 ? '#4c7234' : shade < 0.75 ? '#6e9642' : '#a8b856';
    ctx.lineWidth = 3.0 + rng() * 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, S - 4);
    ctx.quadraticCurveTo(bx + lean * 0.45, S - h * 0.55, bx + lean, S - h);
    ctx.stroke();
  }
  const flowerCols = ['#fffdf2', '#ffe998', '#ffd6e4', '#fff6dc', '#f6c4d8'];
  for (let i = 0; i < 12; i++) {
    const fx = S * (0.20 + rng() * 0.60), fy = S * (0.24 + rng() * 0.48), r = 6 + rng() * 6;
    ctx.fillStyle = flowerCols[Math.floor(rng() * flowerCols.length)];
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(fx + Math.cos(pa) * r * 0.55, fy + Math.sin(pa) * r * 0.55, r * 0.52, r * 0.34, pa, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(fx, fy, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeCrossedTuftGeometry() {
  const planes = [
    new T.PlaneGeometry(0.54, 0.40).translate(0, 0.19, 0),
    new T.PlaneGeometry(0.54, 0.40).rotateY(Math.PI * 0.5).translate(0, 0.19, 0),
  ];
  const positions = [], normals = [], uvs = [], indices = [];
  let offset = 0;
  for (const g of planes) {
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(0, 1, 0);
      uvs.push(uv.getX(i), uv.getY(i));
    }
    for (const idx of g.index.array) indices.push(idx + offset);
    offset += p.count;
    g.dispose();
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function makeGlowSpriteTexture(inner, mid, outer = 'rgba(255, 190, 120, 0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 124);
  g.addColorStop(0, inner);
  g.addColorStop(0.26, mid);
  g.addColorStop(0.62, 'rgba(255, 184, 118, 0.14)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeAnamorphicStreakTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  const gx = ctx.createLinearGradient(0, 64, 512, 64);
  gx.addColorStop(0, 'rgba(255, 182, 112, 0)');
  gx.addColorStop(0.28, 'rgba(255, 198, 134, 0.16)');
  gx.addColorStop(0.50, 'rgba(255, 240, 200, 0.62)');
  gx.addColorStop(0.72, 'rgba(255, 198, 134, 0.16)');
  gx.addColorStop(1, 'rgba(255, 182, 112, 0)');
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, 512, 128);
  ctx.globalCompositeOperation = 'destination-in';
  const gy = ctx.createLinearGradient(256, 0, 256, 128);
  gy.addColorStop(0, 'rgba(0,0,0,0)');
  gy.addColorStop(0.45, 'rgba(0,0,0,0.85)');
  gy.addColorStop(0.50, 'rgba(0,0,0,1)');
  gy.addColorStop(0.55, 'rgba(0,0,0,0.85)');
  gy.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gy;
  ctx.fillRect(0, 0, 512, 128);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeBokehRingTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 18, 64, 64, 60);
  g.addColorStop(0, 'rgba(255, 224, 168, 0.08)');
  g.addColorStop(0.68, 'rgba(255, 204, 148, 0.18)');
  g.addColorStop(0.84, 'rgba(255, 234, 196, 0.44)');
  g.addColorStop(0.94, 'rgba(255, 184, 142, 0.14)');
  g.addColorStop(1, 'rgba(255, 180, 120, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeContactAoTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(22, 30, 18, 0.56)');
  g.addColorStop(0.45, 'rgba(26, 36, 20, 0.28)');
  g.addColorStop(1, 'rgba(26, 36, 20, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// Enhance foliage material with golden-hour backlit subsurface scattering (SSS), rim light bleed & gentle wind sway!
function enhanceFoliageMaterial(mat, sharedUniforms, {sssColor = [1.22, 0.76, 0.62], rimColor = [1.15, 0.84, 0.58], sway = 0.09} = {}) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uSssColor = {value: new T.Color(...sssColor)};
    shader.uniforms.uRimColor = {value: new T.Color(...rimColor)};
    shader.uniforms.uSway = {value: sway};

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        uniform float uTime;
        uniform float uSway;
        varying vec3 vFoliageWorldPos;
        varying vec3 vFoliageWorldNorm;
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 fWorld0 = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fWorld0 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        float hWeight = smoothstep(0.6, 4.6, transformed.y);
        float ph = uTime * 1.35 + fWorld0.x * 0.42 + fWorld0.z * 0.37;
        transformed.x += sin(ph) * uSway * hWeight;
        transformed.z += cos(ph * 0.85) * uSway * 0.72 * hWeight;
      `)
      .replace('#include <worldpos_vertex>', `
        #include <worldpos_vertex>
        vec4 fWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fWp = instanceMatrix * fWp;
        #endif
        fWp = modelMatrix * fWp;
        vFoliageWorldPos = fWp.xyz;
        mat3 nMat = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          nMat = nMat * mat3(instanceMatrix);
        #endif
        vFoliageWorldNorm = normalize(nMat * objectNormal);
      `);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        uniform vec3 uSunDir;
        uniform vec3 uSssColor;
        uniform vec3 uRimColor;
        varying vec3 vFoliageWorldPos;
        varying vec3 vFoliageWorldNorm;
      `)
      .replace('#include <dithering_fragment>', `
        vec3 fV = normalize(cameraPosition - vFoliageWorldPos);
        vec3 fN = normalize(vFoliageWorldNorm);
        vec3 fL = normalize(uSunDir);
        // Backlit subsurface sun translucency + velvety golden rim light bleed!
        float backTrans = pow(clamp(dot(-fV, fL), 0.0, 1.0), 2.6);
        float wrapSun = clamp((dot(fN, fL) + 0.55) / 1.55, 0.0, 1.0);
        float rim = pow(1.0 - max(dot(fN, fV), 0.0), 2.2);
        vec3 sssGlow = uSssColor * (backTrans * (0.34 + 0.42 * rim) + wrapSun * 0.14);
        vec3 rimGlow = uRimColor * rim * (0.14 + 0.36 * backTrans);
        gl_FragColor.rgb += (sssGlow + rimGlow) * diffuseColor.rgb;
        #include <dithering_fragment>
      `);
  };
  mat.customProgramCacheKey = () => `foliage-sss-${sssColor.join(',')}-${sway}`;
}

// Enhance meadow ground with animated dappled sunset light patches & warm velvet grazing rim sheen!
function enhanceMeadowMaterial(mat, sharedUniforms, parkCenter) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.uniforms.uCenter = {value: new T.Vector3(parkCenter.x, parkCenter.y, parkCenter.z)};

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `
        #include <common>
        varying vec3 vMeadowWorldPos;
      `)
      .replace('#include <worldpos_vertex>', `
        #include <worldpos_vertex>
        vMeadowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uCenter;
        varying vec3 vMeadowWorldPos;
      `)
      .replace('#include <dithering_fragment>', `
        vec2 rel = vMeadowWorldPos.xz - uCenter.xz;
        float distC = length(rel);
        // Soft animated dappled sunlight shimmering across the romantic meadow clearing
        float dap1 = sin(rel.x * 0.38 + uTime * 0.32) * cos(rel.y * 0.34 - uTime * 0.24);
        float dap2 = sin(rel.x * 0.85 - rel.y * 0.62 + uTime * 0.48);
        float dapple = smoothstep(-0.35, 0.85, dap1 * 0.65 + dap2 * 0.35);
        float clearingWarm = smoothstep(26.0, 2.0, distC);
        vec3 mV = normalize(cameraPosition - vMeadowWorldPos);
        float graze = pow(1.0 - max(mV.y, 0.0), 3.0);
        float towardsSun = pow(clamp(dot(-mV, normalize(uSunDir)), 0.0, 1.0), 2.2);
        // Golden velvet rim highlight + dappled warm sunset glow
        gl_FragColor.rgb *= mix(vec3(0.90, 0.91, 0.94), vec3(1.12, 1.04, 0.90), dapple * 0.55 + clearingWarm * 0.35);
        gl_FragColor.rgb += vec3(0.32, 0.21, 0.10) * graze * (0.28 + 0.72 * towardsSun) * smoothstep(55.0, 4.0, distC);
        #include <dithering_fragment>
      `);
  };
  mat.customProgramCacheKey = () => 'meadow-dappled-golden-v1';
}

function makeSkyDome(sunDir) {
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: {value: sunDir.clone()},
      uTime: {value: 0},
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position * 260.0, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(13.1, 7.4);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);

        // Rich Makoto-Shinkai style romantic golden-hour twilight sky
        vec3 horizon = vec3(1.04, 0.68, 0.44);
        vec3 coralMid = vec3(0.94, 0.56, 0.62);
        vec3 duskTop  = vec3(0.22, 0.34, 0.62);

        vec3 col = mix(horizon, coralMid, smoothstep(0.0, 0.23, h));
        col = mix(col, duskTop, smoothstep(0.17, 0.74, h));

        // Multi-lobe atmospheric Mie scattering + rich velvety golden-rose bloom (less blown-out white!)
        col += vec3(0.96, 0.52, 0.24) * pow(sunDot, 3.0) * 0.46;
        col += vec3(1.12, 0.70, 0.38) * pow(sunDot, 16.0) * 0.48;
        col += vec3(1.48, 1.08, 0.66) * pow(sunDot, 72.0) * 0.68;
        col += vec3(3.0, 2.4, 1.65) * smoothstep(0.9978, 0.9994, sunDot);

        if (h > 0.025) {
          vec2 uv = d.xz / (h + 0.15) * 0.92 + vec2(uTime * 0.004, -uTime * 0.002);
          float c1 = fbm(uv * 1.15);
          float c2 = fbm(uv * 2.7 + vec2(4.2, 1.7));
          float cloud = smoothstep(0.45, 0.76, c1 * 0.72 + c2 * 0.28)
            * smoothstep(0.025, 0.20, h) * (1.0 - smoothstep(0.60, 0.95, h) * 0.48);
          float lit = smoothstep(0.22, 0.82, c1 + sunDot * 0.52);
          vec3 cloudShadow = vec3(0.56, 0.38, 0.54);
          vec3 cloudGold = vec3(1.22, 0.88, 0.60);
          col = mix(col, mix(cloudShadow, cloudGold, lit), cloud * 0.72);
        }

        if (d.y < 0.0) {
          col = mix(horizon, vec3(0.42, 0.44, 0.34), smoothstep(0.0, -0.18, d.y));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new T.Mesh(new T.SphereGeometry(1, 28, 16), mat);
  mesh.name = 'Romantic park golden-hour sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return {mesh, uniforms: mat.uniforms};
}

// Volumetric Fresnel-softened diagonal golden-hour god-rays streaming through the sakura trees!
function makeVolumetricSunShafts(sunDir) {
  const group = new T.Group();
  group.name = 'Golden-hour volumetric sun shafts';

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: {value: 0},
      uColor: {value: new T.Color('#ffd38e')},
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Silky Fresnel edge fade so volumetric shafts NEVER show sharp cylinder edges!
        float edge = pow(abs(dot(normalize(vWorldNorm), V)), 1.95);
        // Smooth fade at upper canopy entry and soft pool near grass
        float vFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.16, vUv.y);
        // Subtle animated drifting light striations inside the diagonal golden sunbeam
        float rayRib = 0.68 + 0.32 * sin(vUv.x * 22.0 + uTime * 0.24 + vUv.y * 2.6);
        float shimmer = 0.84 + 0.16 * sin(uTime * 0.55 + vWorldPos.x * 0.25);
        float alpha = edge * vFade * rayRib * shimmer * 0.145;
        if (alpha < 0.002) discard;
        vec3 col = mix(vec3(1.0, 0.72, 0.40), vec3(1.0, 0.90, 0.66), vUv.y);
        gl_FragColor = vec4(col * uColor, alpha);
      }
    `,
  });

  // Orient open-ended tapered shafts parallel to the incoming sun vector (-sunDir)!
  const up = new T.Vector3(0, 1, 0);
  const beamQuat = new T.Quaternion().setFromUnitVectors(up, sunDir.clone().normalize());

  const shaftSpecs = [
    {x: -11.5, y: 6.2, z: -15.5, rTop: 1.6, rBot: 4.8, len: 26},
    {x: -6.2,  y: 5.8, z: -14.0, rTop: 1.4, rBot: 4.4, len: 24},
    {x: -1.4,  y: 6.4, z: -17.0, rTop: 1.9, rBot: 5.2, len: 27},
    {x: 4.8,   y: 5.6, z: -15.5, rTop: 1.5, rBot: 4.5, len: 25},
    {x: -15.2, y: 5.5, z: -8.5,  rTop: 1.3, rBot: 3.9, len: 22},
    {x: 11.2,  y: 5.9, z: -14.2, rTop: 1.6, rBot: 4.4, len: 24},
  ];
  for (const s of shaftSpecs) {
    const geo = new T.CylinderGeometry(s.rTop, s.rBot, s.len, 16, 1, true);
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(s.x, s.y, s.z);
    mesh.quaternion.copy(beamQuat);
    mesh.renderOrder = 15;
    group.add(mesh);
  }
  return {group, uniforms: mat.uniforms};
}

// Multi-layer optical sun bloom corona, anamorphic golden glare & subtle cinema lens bokeh!
function makeSunBloomRig(sunDir) {
  const group = new T.Group();
  group.name = 'Optical sunset sun bloom rig';

  const coreTex = makeGlowSpriteTexture('rgba(255,252,238,0.96)', 'rgba(255,204,132,0.52)');
  const veilTex = makeGlowSpriteTexture('rgba(255,216,154,0.44)', 'rgba(255,154,104,0.18)');
  const streakTex = makeAnamorphicStreakTexture();
  const bokehTex = makeBokehRingTexture();

  const sunAnchor = sunDir.clone().normalize().multiplyScalar(152);

  // 1. Intense solar core bloom (depth-tested so tree trunks silhouette dramatically in front of core)
  const coreMat = new T.SpriteMaterial({
    map: coreTex, transparent: true, depthWrite: false, depthTest: true,
    blending: T.AdditiveBlending, toneMapped: false, opacity: 0.92,
  });
  const core = new T.Sprite(coreMat);
  core.position.copy(sunAnchor);
  core.scale.set(58, 58, 1);
  core.renderOrder = -10;
  group.add(core);

  // 2. Soft atmospheric light-bleed veil (depthTest: false so warm golden light subtly bleeds over backlit tree edges!)
  const bleedMat = new T.SpriteMaterial({
    map: veilTex, transparent: true, depthWrite: false, depthTest: false,
    blending: T.AdditiveBlending, toneMapped: false, opacity: 0.42,
  });
  const bleed = new T.Sprite(bleedMat);
  bleed.position.copy(sunAnchor);
  bleed.scale.set(112, 86, 1);
  bleed.renderOrder = 30;
  group.add(bleed);

  // 3. Soft horizontal anamorphic sunset light streak
  const streakMat = new T.SpriteMaterial({
    map: streakTex, transparent: true, depthWrite: false, depthTest: false,
    blending: T.AdditiveBlending, toneMapped: false, opacity: 0.36,
  });
  const streak = new T.Sprite(streakMat);
  streak.position.copy(sunAnchor);
  streak.scale.set(150, 26, 1);
  streak.renderOrder = 31;
  group.add(streak);

  // 4. Three subtle warm optical bokeh rings that drift gently when looking toward the sunset
  const flares = [
    {t: 0.35, scale: 14, opacity: 0.16, tint: '#ffd6a4'},
    {t: 0.62, scale: 22, opacity: 0.12, tint: '#ffba98'},
    {t: 0.85, scale: 11, opacity: 0.14, tint: '#ffe6b8'},
  ].map(spec => {
    const fm = new T.SpriteMaterial({
      map: bokehTex, color: spec.tint, transparent: true, depthWrite: false, depthTest: false,
      blending: T.AdditiveBlending, toneMapped: false, opacity: 0,
    });
    const sp = new T.Sprite(fm);
    sp.scale.set(spec.scale, spec.scale, 1);
    sp.renderOrder = 32;
    group.add(sp);
    return {sp, fm, ...spec};
  });

  const camFwd = new T.Vector3();
  const camLocalPos = new T.Vector3();
  const sunVec = sunDir.clone().normalize();
  const oppDir = new T.Vector3();

  function update(time, camera, parkCenter) {
    const pulse = 1.0 + 0.04 * Math.sin(time * 1.2);
    core.scale.set(58 * pulse, 58 * pulse, 1);

    if (!camera) return;
    camera.getWorldDirection(camFwd);
    const lookAlign = Math.max(0, camFwd.dot(sunVec));
    const bleedFactor = Math.pow(lookAlign, 1.45);
    bleedMat.opacity = 0.16 + 0.34 * bleedFactor;
    streakMat.opacity = 0.12 + 0.30 * Math.pow(lookAlign, 2.2);

    // Project subtle optical bokeh rings opposite the sun across the camera's forward axis
    camLocalPos.copy(camera.position).sub(parkCenter);
    oppDir.copy(camFwd).multiplyScalar(2.0).sub(sunVec).normalize();
    for (const f of flares) {
      f.sp.position.copy(camLocalPos)
        .addScaledVector(sunVec, 90 * (1.0 - f.t * 1.25))
        .addScaledVector(camFwd, 90 * f.t * 1.25);
      f.fm.opacity = f.opacity * Math.pow(lookAlign, 2.8);
    }
  }

  return {group, update};
}

function makeLakeWater(sunDir) {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: {value: 0},
      uSunDir: {value: sunDir.clone()},
    },
    vertexShader: `
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        float w1 = sin(vWorld.x * 1.15 + uTime * 1.1) * cos(vWorld.z * 1.45 - uTime * 0.8);
        float w2 = sin(vWorld.x * 2.6 - vWorld.z * 2.1 + uTime * 1.65);
        vec3 N = normalize(vec3((w1 * 0.032 + w2 * 0.018), 1.0, (w1 * 0.028 - w2 * 0.02)));
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 deepCol = vec3(0.20, 0.34, 0.44);
        vec3 skyRefl = vec3(1.04, 0.72, 0.52);
        vec3 col = mix(deepCol, skyRefl, clamp(0.32 + fresnel * 0.78, 0.0, 1.0));
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 90.0) * 1.85 + pow(max(dot(N, H), 0.0), 18.0) * 0.38;
        col += vec3(1.25, 0.88, 0.50) * spec;
        vec2 edge = abs(vUv - 0.5) * 2.0;
        float alpha = smoothstep(1.0, 0.76, max(edge.x, edge.y));
        gl_FragColor = vec4(col, alpha * 0.95);
      }
    `,
  });
  const lake = new T.Mesh(new T.PlaneGeometry(148, 66, 1, 1).rotateX(-Math.PI / 2), mat);
  lake.position.set(0, -0.04, -56);
  lake.name = 'Romantic park golden lake';
  return {mesh: lake, uniforms: mat.uniforms};
}

function makeBlossomPetals(count) {
  const rng = mulberry32(2026);
  const seeds = new Float32Array(count * 4);
  const baseGeo = new T.PlaneGeometry(0.062, 0.038);
  const geo = new T.InstancedBufferGeometry();
  geo.index = baseGeo.index;
  geo.attributes.position = baseGeo.attributes.position;
  geo.attributes.uv = baseGeo.attributes.uv;
  for (let i = 0; i < count; i++) {
    seeds[i * 4 + 0] = (rng() - 0.5) * 26.0;
    seeds[i * 4 + 1] = 0.5 + rng() * 8.5;
    seeds[i * 4 + 2] = (rng() - 0.5) * 24.0;
    seeds[i * 4 + 3] = rng();
  }
  geo.setAttribute('aSeed', new T.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = count;

  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {uTime: {value: 0}},
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime;
      varying vec2 vUv;
      varying float vTint;
      void main() {
        vUv = uv;
        vTint = aSeed.w;
        float speed = 0.34 + aSeed.w * 0.32;
        float h = mod(aSeed.y - uTime * speed, 8.8) + 0.22;
        float sway = uTime * (0.9 + aSeed.w * 0.7) + aSeed.w * 19.0;
        vec3 center = vec3(
          aSeed.x + sin(sway) * 1.4 + uTime * 0.22,
          h,
          aSeed.z + cos(sway * 0.8) * 1.1
        );
        center.x = mod(center.x + 13.0, 26.0) - 13.0;
        float a = sway * 1.7;
        float b = sway * 1.2;
        vec3 p = position;
        p = vec3(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a), p.z);
        p = vec3(p.x, p.y * cos(b) - p.z * sin(b), p.y * sin(b) + p.z * cos(b));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(center + p, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying float vTint;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(vec2(p.x * 0.95, p.y * 1.25));
        float notch = smoothstep(0.18, 0.0, length(p - vec2(0.0, 0.78)));
        float alpha = smoothstep(0.95, 0.52, d) * (1.0 - notch * 0.7);
        if (alpha < 0.05) discard;
        vec3 col = mix(vec3(1.0, 0.80, 0.88), vec3(1.0, 0.96, 0.94), vTint);
        gl_FragColor = vec4(col, alpha * 0.92);
      }
    `,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'Drifting sakura petals';
  mesh.frustumCulled = false;
  return {mesh, uniforms: mat.uniforms};
}

function makeGoldenMotes(count) {
  const rng = mulberry32(8871);
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3 + 0] = (rng() - 0.5) * 25.0;
    pos[i * 3 + 1] = 0.4 + rng() * 5.4;
    pos[i * 3 + 2] = (rng() - 0.5) * 23.0;
    phase[i] = rng() * 6.283;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new T.BufferAttribute(phase, 1));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    uniforms: {uTime: {value: 0}},
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.28 + aPhase) * 0.75;
        p.y += sin(uTime * 0.42 + aPhase * 1.7) * 0.38;
        p.z += cos(uTime * 0.24 + aPhase) * 0.60;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(34.0 / max(-mv.z, 1.5), 2.5, 13.0);
        vAlpha = 0.28 + 0.44 * (0.5 + 0.5 * sin(uTime * 1.15 + aPhase * 3.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.08, d) * vAlpha;
        if (a < 0.02) discard;
        gl_FragColor = vec4(1.0, 0.88, 0.60, a);
      }
    `,
  });
  const pts = new T.Points(geo, mat);
  pts.name = 'Golden-hour sunlit bokeh motes';
  pts.frustumCulled = false;
  return {mesh: pts, uniforms: mat.uniforms};
}

export function createCatchballPark(scene, {center = {x: -12, y: 0, z: -34}, tier = 'high', legacyPark = false} = {}) {
  const root = new T.Group();
  root.name = 'Romantic golden-hour park clearing';
  root.position.set(center.x, center.y, center.z);
  root.visible = false;
  scene.add(root);

  // Sun placed warmly behind the lakeside sakura grove so god-rays & golden rim bleed across the clearing
  const sunDir = new T.Vector3(-0.38, 0.19, -0.905).normalize();
  const sharedUniforms = {
    uTime: {value: 0},
    uSunDir: {value: sunDir.clone()},
  };
  const rng = mulberry32(5512);
  const centerVec = new T.Vector3(center.x, center.y, center.z);

  // 1. Custom GLSL Romantic Golden-Hour Sky Dome
  const sky = makeSkyDome(sunDir);
  root.add(sky.mesh);

  // 2. Seamless 360° Painted WebP Horizon Panorama Band
  const texLoader = new T.TextureLoader();
  let horizonResolve;
  const horizonReady = new Promise(r => {horizonResolve = r;});
  const horizonTex = texLoader.load(
    PARK_HORIZON_URL,
    () => horizonResolve(true),
    undefined,
    () => horizonResolve(false)
  );
  horizonTex.colorSpace = T.SRGBColorSpace;
  horizonTex.wrapS = T.RepeatWrapping;
  horizonTex.wrapT = T.ClampToEdgeWrapping;
  horizonTex.anisotropy = tier === 'vr' ? 2 : 4;
  const horizonMat = new T.MeshBasicMaterial({
    map: horizonTex,
    transparent: true,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
  });
  const horizonMesh = new T.Mesh(new T.CylinderGeometry(162, 162, 62, 56, 1, true), horizonMat);
  horizonMesh.position.y = 14.5;
  horizonMesh.rotation.y = Math.PI * 0.52;
  horizonMesh.name = 'Romantic park WebP horizon';
  horizonMesh.renderOrder = -50;
  root.add(horizonMesh);

  // 3. Seamless Textured Sunlit Meadow Ground (with animated dappled golden light shader!)
  const meadow = makeMeadowTextures();
  const groundMat = new T.MeshStandardMaterial({
    map: meadow.map,
    bumpMap: meadow.bump,
    bumpScale: 0.045,
    roughness: 0.90,
    metalness: 0.0,
    color: '#ded8bc',
  });
  if (!legacyPark) enhanceMeadowMaterial(groundMat, sharedUniforms, center);
  const ground = new T.Mesh(new T.CircleGeometry(156, 48).rotateX(-Math.PI / 2), groundMat);
  ground.receiveShadow = true;
  ground.name = 'Park meadow ground';
  root.add(ground);

  const clearingCanvas = document.createElement('canvas');
  clearingCanvas.width = clearingCanvas.height = 256;
  const cctx = clearingCanvas.getContext('2d');
  const cg = cctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  cg.addColorStop(0, 'rgba(236, 214, 144, 0.36)');
  cg.addColorStop(0.55, 'rgba(196, 188, 114, 0.16)');
  cg.addColorStop(1, 'rgba(140, 160, 90, 0)');
  cctx.fillStyle = cg;
  cctx.fillRect(0, 0, 256, 256);
  const clearingTex = new T.CanvasTexture(clearingCanvas);
  clearingTex.colorSpace = T.SRGBColorSpace;
  const clearingPatch = new T.Mesh(
    new T.PlaneGeometry(25, 25).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({map: clearingTex, transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1})
  );
  clearingPatch.position.set(0, 0.004, 0.4);
  clearingPatch.receiveShadow = true;
  root.add(clearingPatch);

  // 4. Shimmering Golden-Hour Park Lake
  const lake = makeLakeWater(sunDir);
  root.add(lake.mesh);

  // 5. Instanced Curved Flagstone Park Path
  const stoneMat = new T.MeshStandardMaterial({map: makeFlagstoneTexture(), roughness: 0.84, metalness: 0.02});
  const stoneGeo = new T.CylinderGeometry(1, 1.04, 0.055, 7);
  const stoneMatrices = [], stoneColors = [];
  const tmpM = new T.Matrix4(), tmpP = new T.Vector3(), tmpQ = new T.Quaternion(), tmpS = new T.Vector3();
  const tmpC = new T.Color(), up = new T.Vector3(0, 1, 0);

  for (let i = 0; i < 66; i++) {
    const a = -0.35 + (i / 65) * (Math.PI + 0.70);
    const rad = 14.4 + Math.sin(a * 2.2) * 1.3;
    const cx = Math.cos(a) * rad;
    const cz = -Math.sin(a) * rad * 1.08 + 2.2;
    for (let row = -1; row <= 1; row++) {
      const jitterR = row * 0.70 + (rng() - 0.5) * 0.20;
      const sx = cx + Math.cos(a) * jitterR;
      const sz = cz - Math.sin(a) * jitterR;
      tmpP.set(sx, 0.010, sz);
      tmpQ.setFromAxisAngle(up, rng() * Math.PI * 2);
      tmpS.set(0.36 + rng() * 0.24, 1, 0.32 + rng() * 0.20);
      tmpM.compose(tmpP, tmpQ, tmpS);
      stoneMatrices.push(tmpM.clone());
      tmpC.setHSL(0.10 + (rng() - 0.5) * 0.02, 0.22, 0.70 + (rng() - 0.5) * 0.14);
      stoneColors.push(tmpC.clone());
    }
  }
  const stoneMesh = new T.InstancedMesh(stoneGeo, stoneMat, stoneMatrices.length);
  stoneMesh.receiveShadow = true;
  stoneMatrices.forEach((m, i) => {stoneMesh.setMatrixAt(i, m); stoneMesh.setColorAt(i, stoneColors[i]);});
  stoneMesh.instanceMatrix.needsUpdate = true;
  stoneMesh.instanceColor.needsUpdate = true;
  stoneMesh.name = 'Curved flagstone promenade';
  root.add(stoneMesh);

  // 6. Textured Cedar Benches, Victorian Streetlamps, Crisp White-Cream Fairy-Light Pergola & Fence
  const woodTex = makeWoodTexture();
  const creamTex = makeCreamWoodTexture();
  const woodMat = new T.MeshStandardMaterial({map: woodTex, color: '#c49674', roughness: 0.72, metalness: 0.04});
  const ironMat = new T.MeshStandardMaterial({color: '#263338', roughness: 0.38, metalness: 0.74});
  const creamWoodMat = new T.MeshStandardMaterial({map: creamTex, color: '#fff8ef', roughness: 0.64, metalness: 0.03});
  const boxGeo = new T.BoxGeometry(1, 1, 1);

  const woodParts = [], ironParts = [], creamParts = [], lanternPos = [], aoSpots = [];
  const pushPart = (arr, px, py, pz, sx, sy, sz, ry = 0, rx = 0, rz = 0) => {
    tmpP.set(px, py, pz);
    tmpQ.setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    tmpS.set(sx, sy, sz);
    tmpM.compose(tmpP, tmpQ, tmpS);
    arr.push(tmpM.clone());
  };

  function addBench(bx, bz, yaw) {
    aoSpots.push({x: bx, z: bz, r: 1.55});
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const local = (lx, ly, lz, sx, sy, sz, rx = 0) => [
      bx + lx * c + lz * s, ly, bz - lx * s + lz * c, sx, sy, sz, yaw, rx, 0
    ];
    for (let k = 0; k < 3; k++) pushPart(woodParts, ...local(0, 0.46, -0.15 + k * 0.15, 1.72, 0.045, 0.11, -0.04));
    for (let k = 0; k < 3; k++) pushPart(woodParts, ...local(0, 0.66 + k * 0.14, -0.26 - k * 0.025, 1.72, 0.09, 0.04, 0.22));
    for (const side of [-0.72, 0.72]) {
      pushPart(ironParts, ...local(side, 0.23, 0.15, 0.055, 0.46, 0.055));
      pushPart(ironParts, ...local(side, 0.48, -0.25, 0.055, 0.96, 0.055, 0.12));
      pushPart(ironParts, ...local(side, 0.64, -0.03, 0.06, 0.045, 0.46));
    }
  }
  addBench(-9.6, -10.4, 0.56);
  addBench(9.8, -10.8, -0.54);
  addBench(-13.2, 1.4, 1.38);
  addBench(13.4, 1.6, -1.42);

  const lampSpots = [
    [-9.8, -12.4], [10.0, -12.8],
    [-14.2, -3.4], [14.4, -3.6],
    [-11.8, 7.6], [12.0, 7.8],
  ];
  for (const [lx, lz] of lampSpots) {
    aoSpots.push({x: lx, z: lz, r: 0.9});
    pushPart(ironParts, lx, 0.35, lz, 0.26, 0.70, 0.26);
    pushPart(ironParts, lx, 1.95, lz, 0.095, 3.15, 0.095);
    pushPart(ironParts, lx, 3.55, lz, 0.36, 0.06, 0.36);
    pushPart(ironParts, lx, 4.02, lz, 0.42, 0.08, 0.42);
    pushPart(ironParts, lx, 4.20, lz, 0.12, 0.26, 0.12);
    lanternPos.push(new T.Vector3(lx, 3.78, lz));
  }

  // White-timber pergola framed gracefully on the mid-left lakeside edge
  const gx = -10.8, gz = -17.4, gyaw = 0.44;
  const gc = Math.cos(gyaw), gs = Math.sin(gyaw);
  const gLocal = (lx, ly, lz, sx, sy, sz) => [gx + lx * gc + lz * gs, ly, gz - lx * gs + lz * gc, sx, sy, sz, gyaw, 0, 0];
  for (const px of [-2.4, 2.4]) for (const pz of [-1.8, 1.8]) {
    pushPart(creamParts, ...gLocal(px, 1.55, pz, 0.20, 3.10, 0.20));
    pushPart(creamParts, ...gLocal(px, 0.16, pz, 0.36, 0.32, 0.36));
    aoSpots.push({x: gx + px * gc + pz * gs, z: gz - px * gs + pz * gc, r: 0.9});
  }
  for (const pz of [-1.8, 1.8]) pushPart(creamParts, ...gLocal(0, 3.14, pz, 5.6, 0.20, 0.22));
  for (let i = -3; i <= 3; i++) pushPart(creamParts, ...gLocal(i * 0.78, 3.30, 0, 0.12, 0.14, 4.4));
  pushPart(woodParts, ...gLocal(0, 0.45, -1.1, 3.4, 0.07, 0.48));

  for (let i = -9; i <= 9; i++) {
    const fx = i * 3.1;
    const fz = -24.5 - Math.cos(fx * 0.06) * 2.4;
    pushPart(woodParts, fx, 0.48, fz, 0.13, 0.96, 0.13, rng() * 0.1);
    if (i < 9) {
      const nx = (i + 1) * 3.1;
      const nz = -24.5 - Math.cos(nx * 0.06) * 2.4;
      const mx = (fx + nx) * 0.5, mz = (fz + nz) * 0.5;
      const segLen = Math.hypot(nx - fx, nz - fz);
      const segYaw = Math.atan2(-(nz - fz), nx - fx);
      pushPart(woodParts, mx, 0.78, mz, segLen + 0.08, 0.08, 0.07, segYaw);
      pushPart(woodParts, mx, 0.44, mz, segLen + 0.08, 0.08, 0.07, segYaw);
    }
  }

  const mountBatch = (parts, mat, name, castShadow = true) => {
    const im = new T.InstancedMesh(boxGeo, mat, parts.length);
    im.castShadow = castShadow;
    im.receiveShadow = true;
    parts.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.name = name;
    root.add(im);
    return im;
  };
  mountBatch(woodParts, woodMat, 'Park benches and timber fence');
  mountBatch(ironParts, ironMat, 'Victorian streetlamp posts and bench iron');
  mountBatch(creamParts, creamWoodMat, 'Flowering park pergola');

  // Streetlamp warm glowing glass + radiant halos + warm ground light pools!
  const glassMesh = new T.InstancedMesh(
    new T.CylinderGeometry(0.14, 0.11, 0.36, 8),
    new T.MeshBasicMaterial({color: '#ffebb4', toneMapped: false}),
    lanternPos.length
  );
  lanternPos.forEach((p, i) => {
    tmpM.makeTranslation(p.x, p.y, p.z);
    glassMesh.setMatrixAt(i, tmpM);
  });
  glassMesh.instanceMatrix.needsUpdate = true;
  root.add(glassMesh);

  const haloMat = new T.SpriteMaterial({
    map: makeGlowSpriteTexture('rgba(255,240,192,0.92)', 'rgba(255,182,96,0.40)'),
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  });
  const halos = new T.Group();
  halos.name = 'Streetlamp and pergola warm light halos';
  for (const p of lanternPos) {
    const sp = new T.Sprite(haloMat);
    sp.position.copy(p);
    sp.scale.set(legacyPark ? 2.3 : 3.4, legacyPark ? 2.3 : 3.4, 1);
    halos.add(sp);
  }
  root.add(halos);

  // Warm golden ground light pools softly pooled beneath each streetlamp & warm fairy lights draped across the pergola!
  if (!legacyPark) {
    const poolTex = makeGlowSpriteTexture('rgba(255,214,132,0.34)', 'rgba(255,176,88,0.12)');
    const poolMat = new T.MeshBasicMaterial({
      map: poolTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
    });
    const poolGeo = new T.PlaneGeometry(5.6, 5.6).rotateX(-Math.PI / 2);
    const lampPools = new T.InstancedMesh(poolGeo, poolMat, lanternPos.length);
    lanternPos.forEach((p, i) => {
      tmpM.makeTranslation(p.x, 0.018, p.z);
      lampPools.setMatrixAt(i, tmpM);
    });
    lampPools.instanceMatrix.needsUpdate = true;
    lampPools.name = 'Streetlamp golden ground pools';
    root.add(lampPools);

    // Romantic glowing fairy-light garlands draped across the pergola eaves!
    const bulbGeo = new T.SphereGeometry(0.048, 8, 6);
    const bulbMat = new T.MeshBasicMaterial({color: '#fff0bd', toneMapped: false});
    const bulbPositions = [];
    for (const pz of [-1.8, 1.8]) {
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const lx = -2.35 + u * 4.70;
        const sag = Math.sin(u * Math.PI) * 0.34;
        const wx = gx + lx * gc + pz * gs;
        const wz = gz - lx * gs + pz * gc;
        bulbPositions.push(new T.Vector3(wx, 3.04 - sag, wz));
      }
    }
    const fairyBulbs = new T.InstancedMesh(bulbGeo, bulbMat, bulbPositions.length);
    bulbPositions.forEach((bp, i) => {
      tmpM.makeTranslation(bp.x, bp.y, bp.z);
      fairyBulbs.setMatrixAt(i, tmpM);
      if (i % 2 === 0) {
        const sp = new T.Sprite(haloMat);
        sp.position.copy(bp);
        sp.scale.set(0.72, 0.72, 1);
        halos.add(sp);
      }
    });
    fairyBulbs.instanceMatrix.needsUpdate = true;
    fairyBulbs.name = 'Pergola romantic fairy lights';
    root.add(fairyBulbs);
  }

  // 7. REAL SCULPTURAL 3D MULTI-BRANCH TREES & FLOWERING LAKESIDE HEDGEROWS (with `?park=old` A/B fallback!)
  const treeSpecs = [
    // Hero inner clearing ring (Japanese Somei-Yoshino Sakura framing the golden sunset!)
    {x: -13.2, z: -13.0, sc: 1.04, sakura: true},
    {x: 13.4,  z: -13.6, sc: 1.08, sakura: true},
    {x: -17.4, z: -5.6,  sc: 1.10, sakura: true},
    {x: 17.8,  z: -5.2,  sc: 1.05, sakura: true},
    {x: -17.0, z: 4.8,   sc: 0.98, sakura: true},
    {x: 17.2,  z: 5.4,   sc: 1.02, sakura: true},
    {x: -9.8,  z: -21.8, sc: 1.14, sakura: true},
    {x: 10.6,  z: -22.2, sc: 1.12, sakura: true},
    // Mid-distance golden-hour zelkova & sakura groves
    {x: -23.6, z: -17.0, sc: 1.26, sakura: false},
    {x: 23.4,  z: -17.4, sc: 1.24, sakura: false},
    {x: -27.2, z: -6.5,  sc: 1.30, sakura: false},
    {x: 27.6,  z: -6.2,  sc: 1.28, sakura: false},
    {x: -21.8, z: 12.2,  sc: 1.15, sakura: true},
    {x: 22.4,  z: 11.8,  sc: 1.14, sakura: true},
    {x: -14.0, z: 17.8,  sc: 1.12, sakura: false},
    {x: 14.4,  z: 18.2,  sc: 1.14, sakura: false},
    {x: 0.5,   z: 21.0,  sc: 1.18, sakura: true},
    {x: -21.0, z: -29.8, sc: 1.32, sakura: true},
    {x: 21.6,  z: -29.2, sc: 1.28, sakura: true},
    {x: -35.0, z: -24.5, sc: 1.42, sakura: false},
    {x: 35.5,  z: -24.0, sc: 1.40, sakura: false},
  ];
  for (const t of treeSpecs) aoSpots.push({x: t.x, z: t.z, r: 2.35 * t.sc});

  // Ground contact AO shadows under every tree trunk, bench, lamp post and pergola column!
  if (!legacyPark && aoSpots.length) {
    const aoGeo = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const aoMat = new T.MeshBasicMaterial({
      map: makeContactAoTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    const aoMesh = new T.InstancedMesh(aoGeo, aoMat, aoSpots.length);
    aoSpots.forEach((sp, i) => {
      tmpP.set(sp.x, 0.008, sp.z);
      tmpQ.identity();
      tmpS.set(sp.r, 1, sp.r);
      tmpM.compose(tmpP, tmpQ, tmpS);
      aoMesh.setMatrixAt(i, tmpM);
    });
    aoMesh.instanceMatrix.needsUpdate = true;
    aoMesh.name = 'Park tree and furniture contact AO';
    root.add(aoMesh);
  }

  let assetsReady = Promise.resolve(true);

  if (legacyPark) {
    // Legacy crossed paper-card trees (kept ONLY for `?park=old` A/B verification)
    const barkTex = makeBarkTextures(true);
    const barkMat = new T.MeshStandardMaterial({map: barkTex.map, roughness: 0.90});
    const sakMat = new T.MeshStandardMaterial({map: makeLegacyBoughSprite({seed: 109, sakura: true}), alphaTest: 0.38, side: T.DoubleSide, roughness: 0.84});
    const leafMat = new T.MeshStandardMaterial({map: makeLegacyBoughSprite({seed: 217, sakura: false}), alphaTest: 0.38, side: T.DoubleSide, roughness: 0.86});
    const trunkGeo = new T.CylinderGeometry(0.14, 0.32, 1.0, 9);
    const clusterGeo = makeLegacyCrossedClusterGeo();
    const trunkMats = [], sakMats = [], leafMats = [];
    for (const t of treeSpecs) {
      const h = 4.9 * t.sc, r = 3.7 * t.sc;
      tmpP.set(t.x, h * 0.42, t.z); tmpQ.identity(); tmpS.set(1.1, h * 0.86, 1.1);
      tmpM.compose(tmpP, tmpQ, tmpS); trunkMats.push(tmpM.clone());
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        tmpP.set(t.x + Math.cos(ang) * r * 0.42, h * 0.92, t.z + Math.sin(ang) * r * 0.42);
        tmpQ.setFromEuler(new T.Euler(0, ang, 0));
        tmpS.setScalar(r * 0.44);
        tmpM.compose(tmpP, tmpQ, tmpS);
        (t.sakura ? sakMats : leafMats).push(tmpM.clone());
      }
    }
    const mk = (geo, mat, arr, name) => {
      const im = new T.InstancedMesh(geo, mat, arr.length);
      arr.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true; im.castShadow = true; im.receiveShadow = true; im.name = name; root.add(im);
    };
    mk(trunkGeo, barkMat, trunkMats, 'Legacy tree trunks');
    mk(clusterGeo, sakMat, sakMats, 'Legacy sakura cards');
    mk(clusterGeo, leafMat, leafMats, 'Legacy park leaf cards');
  } else {
    // Load genuine S2 Blender 3D multi-branch trees, airy cupped-dome foliage, bushes & sakura pergola garlands!
    const gltfLoader = new GLTFLoader();
    const sakuraBarkTex = makeBarkTextures(true);
    const parkBarkTex = makeBarkTextures(false);
    const sakuraLeafTex = makeBotanicalFoliageTextures({seed: 109, sakura: true});
    const parkLeafTex = makeBotanicalFoliageTextures({seed: 217, sakura: false});
    const bushLeafTex = makeBotanicalFoliageTextures({seed: 331, sakura: false, bush: true});

    const sakuraBarkMat = new T.MeshStandardMaterial({
      map: sakuraBarkTex.map, bumpMap: sakuraBarkTex.bump, bumpScale: 0.035,
      vertexColors: true, roughness: 0.88, metalness: 0.0, color: '#c29988',
    });
    const parkBarkMat = new T.MeshStandardMaterial({
      map: parkBarkTex.map, bumpMap: parkBarkTex.bump, bumpScale: 0.035,
      vertexColors: true, roughness: 0.90, metalness: 0.0, color: '#b49a84',
    });
    const sakuraCanopyMat = new T.MeshStandardMaterial({
      map: sakuraLeafTex.map, bumpMap: sakuraLeafTex.bump, bumpScale: 0.045,
      alphaTest: 0.34, side: T.DoubleSide,
      vertexColors: true, roughness: 0.78, metalness: 0.0, color: '#ffffff',
    });
    enhanceFoliageMaterial(sakuraCanopyMat, sharedUniforms, {
      sssColor: [1.38, 0.78, 0.72], rimColor: [1.30, 0.88, 0.62], sway: 0.095,
    });
    const parkCanopyMat = new T.MeshStandardMaterial({
      map: parkLeafTex.map, bumpMap: parkLeafTex.bump, bumpScale: 0.045,
      alphaTest: 0.34, side: T.DoubleSide,
      vertexColors: true, roughness: 0.82, metalness: 0.0, color: '#ffffff',
    });
    enhanceFoliageMaterial(parkCanopyMat, sharedUniforms, {
      sssColor: [1.22, 0.94, 0.44], rimColor: [1.26, 0.88, 0.46], sway: 0.082,
    });
    const bushMat = new T.MeshStandardMaterial({
      map: bushLeafTex.map, bumpMap: bushLeafTex.bump, bumpScale: 0.04,
      alphaTest: 0.34, side: T.DoubleSide,
      vertexColors: true, roughness: 0.84, metalness: 0.0, color: '#ffffff',
    });
    enhanceFoliageMaterial(bushMat, sharedUniforms, {
      sssColor: [1.08, 0.86, 0.48], rimColor: [1.18, 0.84, 0.56], sway: 0.038,
    });

    const extractPart = (gltfScene, keyword) => {
      let found = null;
      gltfScene.traverse(n => {
        if (n.isMesh && (!keyword || n.name.toLowerCase().includes(keyword))) {
          found = n.geometry;
        }
      });
      return found;
    };

    assetsReady = Promise.all([
      gltfLoader.loadAsync(TREE_SAKURA_URL),
      gltfLoader.loadAsync(TREE_PARK_URL),
      gltfLoader.loadAsync(BUSH_FLOWER_URL),
      gltfLoader.loadAsync(PERGOLA_SAKURA_URL),
    ]).then(([sakGltf, parkGltf, bushGltf, pergolaGltf]) => {
      const sakBarkGeo = extractPart(sakGltf.scene, 'bark');
      const sakLeafGeo = extractPart(sakGltf.scene, 'canopy');
      const parkBarkGeo = extractPart(parkGltf.scene, 'bark');
      const parkLeafGeo = extractPart(parkGltf.scene, 'canopy');
      const bushGeo = extractPart(bushGltf.scene, '');
      const pergolaSakuraGeo = extractPart(pergolaGltf.scene, '');

      const sakInst = treeSpecs.filter(t => t.sakura);
      const parkInst = treeSpecs.filter(t => !t.sakura);

      const mountTrees = (list, barkGeo, leafGeo, bMat, lMat, label, isSakura) => {
        const bMesh = new T.InstancedMesh(barkGeo, bMat, list.length);
        const lMesh = new T.InstancedMesh(leafGeo, lMat, list.length);
        bMesh.castShadow = bMesh.receiveShadow = true;
        lMesh.castShadow = lMesh.receiveShadow = true;
        list.forEach((t, i) => {
          tmpP.set(t.x, 0, t.z);
          tmpQ.setFromEuler(new T.Euler((rng() - 0.5) * 0.06, rng() * Math.PI * 2, (rng() - 0.5) * 0.06));
          const sx = t.sc * (0.94 + rng() * 0.14);
          const sy = t.sc * (0.92 + rng() * 0.18);
          const sz = t.sc * (0.94 + rng() * 0.14);
          tmpS.set(sx, sy, sz);
          tmpM.compose(tmpP, tmpQ, tmpS);
          bMesh.setMatrixAt(i, tmpM);
          lMesh.setMatrixAt(i, tmpM);
          if (isSakura) {
            tmpC.setHSL(0.96 + (rng() - 0.5) * 0.025, 0.10 + rng() * 0.10, 0.95 + rng() * 0.05);
          } else {
            const warm = rng() < 0.42;
            tmpC.setHSL(warm ? 0.11 + rng() * 0.03 : 0.24 + rng() * 0.04, 0.10 + rng() * 0.10, 0.92 + rng() * 0.08);
          }
          lMesh.setColorAt(i, tmpC);
        });
        bMesh.instanceMatrix.needsUpdate = true;
        lMesh.instanceMatrix.needsUpdate = true;
        lMesh.instanceColor.needsUpdate = true;
        bMesh.name = `${label} 3D trunks & branches`;
        lMesh.name = `${label} 3D cupped botanical canopies`;
        root.add(bMesh, lMesh);
      };

      mountTrees(sakInst, sakBarkGeo, sakLeafGeo, sakuraBarkMat, sakuraCanopyMat, 'Sakura', true);
      mountTrees(parkInst, parkBarkGeo, parkLeafGeo, parkBarkMat, parkCanopyMat, 'Park Zelkova', false);

      // Organic overlapping 3D flowering lakeside shrubbery (varied heights/clusters hiding horizon seam!)
      const bushSpots = [];
      for (let i = -9; i <= 9; i++) {
        const bx = i * 2.85 + (rng() - 0.5) * 1.1;
        const bz = -25.2 - Math.cos(bx * 0.06) * 2.4 - rng() * 1.4;
        const tall = (i % 3 === 0);
        bushSpots.push({
          x: bx, y: -0.04, z: bz,
          sx: (tall ? 1.75 : 1.25) + rng() * 0.65,
          sy: (tall ? 1.28 : 0.82) + rng() * 0.42,
          sz: (tall ? 1.45 : 1.15) + rng() * 0.45,
          tint: tall ? 'flower' : 'hedge',
        });
      }
      const accentBush = [
        [-12.6, -15.6, 1.15], [-8.6, -18.8, 1.25], [11.2, -11.6, 1.10],
        [-11.4, -11.2, 1.02], [-15.2, -3.2, 1.18], [15.6, -3.4, 1.16],
      ];
      for (const [bx, bz, s] of accentBush) {
        bushSpots.push({x: bx, y: -0.04, z: bz, sx: s * 1.15, sy: s * 0.82, sz: s, tint: 'flower'});
      }
      const bushMesh = new T.InstancedMesh(bushGeo, bushMat, bushSpots.length);
      bushMesh.castShadow = true;
      bushMesh.receiveShadow = true;
      bushSpots.forEach((b, i) => {
        tmpP.set(b.x, b.y, b.z);
        tmpQ.setFromEuler(new T.Euler(0, rng() * Math.PI * 2, 0));
        tmpS.set(b.sx, b.sy, b.sz);
        tmpM.compose(tmpP, tmpQ, tmpS);
        bushMesh.setMatrixAt(i, tmpM);
        tmpC.setHSL(b.tint === 'flower' ? 0.25 : 0.23 + (rng() - 0.5) * 0.03, 0.10, 0.90 + rng() * 0.10);
        bushMesh.setColorAt(i, tmpC);
      });
      bushMesh.instanceMatrix.needsUpdate = true;
      bushMesh.instanceColor.needsUpdate = true;
      bushMesh.name = '3D lakeside flowering bushes';
      root.add(bushMesh);

      // Dedicated cascading pink 3D sakura garlands draped gracefully over the white pergola roof!
      if (pergolaSakuraGeo) {
        const pergolaBlooms = new T.Mesh(pergolaSakuraGeo, sakuraCanopyMat);
        pergolaBlooms.position.set(gx, 3.28, gz);
        pergolaBlooms.rotation.y = gyaw;
        pergolaBlooms.castShadow = true;
        pergolaBlooms.receiveShadow = true;
        pergolaBlooms.name = 'Pergola 3D sakura garlands';
        root.add(pergolaBlooms);
      }
      return true;
    }).catch(err => {
      console.error('3D 공원 나무 에셋 로딩 오류', err);
      return false;
    });
  }

  // 8. Soft Wildflower & Meadow Grass Tufts tucked along the stone path & trees
  const tuftCount = tier === 'vr' ? 130 : 210;
  const tuftGeo = makeCrossedTuftGeometry();
  const tuftMat = new T.MeshStandardMaterial({
    map: makeMeadowTuftTexture(),
    alphaTest: 0.38,
    side: T.DoubleSide,
    roughness: 0.90,
    metalness: 0.0,
  });
  const tufts = new T.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  tufts.receiveShadow = true;
  for (let i = 0; i < tuftCount; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 11.4 + rng() * 12.0;
    tmpP.set(Math.cos(a) * rad, 0.0, Math.sin(a) * rad);
    tmpQ.setFromEuler(new T.Euler((rng() - 0.5) * 0.14, rng() * 6.28, (rng() - 0.5) * 0.14));
    const s = 0.68 + rng() * 0.65;
    tmpS.set(s, s * (0.76 + rng() * 0.35), s);
    tmpM.compose(tmpP, tmpQ, tmpS);
    tufts.setMatrixAt(i, tmpM);
    tufts.setColorAt(i, tmpC.setHSL(0.22 + (rng() - 0.5) * 0.04, 0.14, 0.88 + rng() * 0.12));
  }
  tufts.instanceMatrix.needsUpdate = true;
  tufts.instanceColor.needsUpdate = true;
  tufts.name = 'Meadow wildflower and grass tufts';
  root.add(tufts);

  // 9. Volumetric Golden-Hour God-Rays + Multi-Layer Optical Sun Bloom + Drifting Petals & Bokeh Motes!
  const shafts = legacyPark ? null : makeVolumetricSunShafts(sunDir);
  const sunBloom = legacyPark ? null : makeSunBloomRig(sunDir);
  if (shafts) root.add(shafts.group);
  if (sunBloom) root.add(sunBloom.group);

  const petals = makeBlossomPetals(tier === 'vr' ? 110 : 190);
  const motes = makeGoldenMotes(tier === 'vr' ? 95 : 165);
  root.add(petals.mesh, motes.mesh);

  // 10. Dedicated Golden-Hour Romantic Lighting Rig (warm golden sunset key + lavender twilight sky fill!)
  const hemi = new T.HemisphereLight('#ffdcc2', '#645c6c', legacyPark ? 1.22 : 1.18);
  const sun = new T.DirectionalLight(legacyPark ? '#ffcf96' : '#ffba72', legacyPark ? 2.45 : 2.95);
  sun.name = 'Romantic park sun key';
  sun.position.set(-15, 9.8, -25);
  sun.target.position.set(0, 0.9, -2.5);
  sun.castShadow = true;
  const sSize = tier === 'vr' ? 512 : 1024;
  sun.shadow.mapSize.setScalar(sSize);
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 15;
  sun.shadow.camera.bottom = -15;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 56;
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.0002;
  const fill = new T.DirectionalLight('#ffecda', legacyPark ? 0.82 : 0.94);
  fill.name = 'Romantic park face fill';
  fill.position.set(8, 5.2, 11);
  fill.target.position.set(0, 1.15, -3.5);
  root.add(hemi, sun, sun.target, fill, fill.target);

  const parkFog = new T.Fog(legacyPark ? '#f2bfa0' : '#f4b892', legacyPark ? 48 : 34, legacyPark ? 175 : 152);
  const parkBg = new T.Color('#f4b086');

  let isReady = false;
  const ready = Promise.all([horizonReady, assetsReady]).then(([hOk, aOk]) => {
    isReady = !!(hOk && aOk);
    return isReady;
  });

  function update(time, camera = null) {
    if (!root.visible) return;
    sharedUniforms.uTime.value = time;
    sky.uniforms.uTime.value = time;
    lake.uniforms.uTime.value = time;
    petals.uniforms.uTime.value = time;
    motes.uniforms.uTime.value = time;
    if (shafts) shafts.uniforms.uTime.value = time;
    if (sunBloom) sunBloom.update(time, camera, centerVec);
  }

  function setVisible(on) {
    root.visible = !!on;
  }

  return {
    root,
    ready,
    get isReady() { return isReady; },
    update,
    setVisible,
    sun,
    fog: parkFog,
    background: parkBg,
    envIntensity: 0.78,
    exposure: legacyPark ? 1.06 : 1.12,
  };
}
