import * as THREE from 'three';

// Deterministic PRNG for reproducible procedural PBR textures
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Convert grayscale heightmap canvas into a real tangent-space normalMap texture
function heightToNormalTexture(heightCanvas, strength = 2.6, repeatX = 1, repeatY = 1) {
  const w = heightCanvas.width, h = heightCanvas.height;
  const src = heightCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const outCanvas = makeCanvas(w, h);
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;
  const sample = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = sample(x - 1, y), r = sample(x + 1, y);
      const u = sample(x, y - 1), d = sample(x, y + 1);
      const nx = (l - r) * strength;
      const ny = (d - u) * strength;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const i = (y * w + x) * 4;
      dst[i] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

function toTexture(canvas, isColor = true, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

// 1. Stadium Outfield Vinyl Wall Padding PBR (pillowed cushions, stitched seams, lower dirt splatter, subtle grain)
function buildWallPadMaps() {
  const w = 512, h = 512, rnd = rng(104729);
  const colC = makeCanvas(w, h), c = colC.getContext('2d');
  const hgtC = makeCanvas(w, h), hc = hgtC.getContext('2d');
  const rghC = makeCanvas(w, h), rc = rghC.getContext('2d');

  // Neutral bright white base so vertexColors paint true stadium wall colors cleanly
  c.fillStyle = '#f5f6f3'; c.fillRect(0, 0, w, h);
  hc.fillStyle = '#808080'; hc.fillRect(0, 0, w, h);
  rc.fillStyle = '#828282'; rc.fillRect(0, 0, w, h);

  // 4 vertical padded cushion panels across each fence panel segment
  const panels = 4, pw = w / panels;
  for (let i = 0; i < panels; i++) {
    const x0 = i * pw;
    // Pillowed cushion height profile (curved foam face + recessed vertical seam)
    const hg = hc.createLinearGradient(x0, 0, x0 + pw, 0);
    hg.addColorStop(0.00, '#2a2a2a');
    hg.addColorStop(0.05, '#a8a8a8');
    hg.addColorStop(0.24, '#e0e0e0');
    hg.addColorStop(0.50, '#f0f0f0');
    hg.addColorStop(0.76, '#e0e0e0');
    hg.addColorStop(0.95, '#a8a8a8');
    hg.addColorStop(1.00, '#2a2a2a');
    hc.fillStyle = hg; hc.fillRect(x0, 14, pw, h - 28);

    // Subtle AO darkening at vertical cushion seams
    const cg = c.createLinearGradient(x0, 0, x0 + pw, 0);
    cg.addColorStop(0.00, 'rgba(18,22,20,.42)');
    cg.addColorStop(0.06, 'rgba(255,255,255,.04)');
    cg.addColorStop(0.50, 'rgba(255,255,255,0)');
    cg.addColorStop(0.94, 'rgba(255,255,255,.04)');
    cg.addColorStop(1.00, 'rgba(18,22,20,.42)');
    c.fillStyle = cg; c.fillRect(x0, 0, pw, h);

    // Satin vinyl on cushion center, rougher inside stitched grooves
    const rg = rc.createLinearGradient(x0, 0, x0 + pw, 0);
    rg.addColorStop(0.00, '#e0e0e0');
    rg.addColorStop(0.07, '#808080');
    rg.addColorStop(0.50, '#6e6e6e');
    rg.addColorStop(0.93, '#808080');
    rg.addColorStop(1.00, '#e0e0e0');
    rc.fillStyle = rg; rc.fillRect(x0, 0, pw, h);
  }
  // Horizontal foam seam ribs near top and bottom
  hc.fillStyle = '#383838'; hc.fillRect(0, 0, w, 12); hc.fillRect(0, h - 14, w, 14);
  hc.fillStyle = '#626262'; hc.fillRect(0, Math.round(h * 0.5), w, 4);

  // Subtle vinyl leatherette grain & cleat/ball scuff marks
  for (let i = 0; i < 4800; i++) {
    const x = rnd() * w, y = rnd() * h, a = 0.03 + rnd() * 0.05;
    c.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(22,26,24,${a})`;
    c.fillRect(x, y, 2, 2);
    const v = Math.round(115 + (rnd() - 0.5) * 44);
    hc.fillStyle = `rgba(${v},${v},${v},.18)`; hc.fillRect(x, y, 2, 2);
  }
  // Realistic warning-track red-clay dust splatter & ground contact AO along bottom 22%
  const dirt = c.createLinearGradient(0, h * 0.74, 0, h);
  dirt.addColorStop(0, 'rgba(105,68,46,0)');
  dirt.addColorStop(0.55, 'rgba(92,62,42,.22)');
  dirt.addColorStop(1, 'rgba(42,30,22,.56)');
  c.fillStyle = dirt; c.fillRect(0, h * 0.74, w, h * 0.26);
  const dirtR = rc.createLinearGradient(0, h * 0.76, 0, h);
  dirtR.addColorStop(0, 'rgba(235,235,235,0)');
  dirtR.addColorStop(1, 'rgba(242,242,242,.88)');
  rc.fillStyle = dirtR; rc.fillRect(0, h * 0.76, w, h * 0.24);

  return {
    map: toTexture(colC, true),
    normalMap: heightToNormalTexture(hgtC, 3.2),
    roughnessMap: toTexture(rghC, false)
  };
}

// 2. Stadium Concrete Bowl, Risers, Parapets & Batter's Eye Louvers PBR
function buildConcreteMaps() {
  const w = 512, h = 512, rnd = rng(22911);
  const colC = makeCanvas(w, h), c = colC.getContext('2d');
  const hgtC = makeCanvas(w, h), hc = hgtC.getContext('2d');
  const rghC = makeCanvas(w, h), rc = rghC.getContext('2d');

  c.fillStyle = '#ecebe6'; c.fillRect(0, 0, w, h);
  hc.fillStyle = '#888888'; hc.fillRect(0, 0, w, h);
  rc.fillStyle = '#c8c8c8'; rc.fillRect(0, 0, w, h);

  // Subtle poured concrete formwork bands & expansion joints
  for (let row = 0; row < 4; row++) {
    const y = row * 128;
    const tone = 228 + Math.round((rnd() - 0.5) * 16);
    c.fillStyle = `rgb(${tone},${tone},${tone - 3})`;
    c.fillRect(0, y, w, 126);
    c.fillStyle = 'rgba(25,30,28,.22)'; c.fillRect(0, y + 126, w, 2);
    hc.fillStyle = '#3a3a3a'; hc.fillRect(0, y + 126, w, 3);
    // Vertical control joints
    for (let col = 0; col < 2; col++) {
      const x = col * 256 + (row % 2 ? 128 : 0);
      c.fillStyle = 'rgba(25,30,28,.16)'; c.fillRect(x % w, y, 2, 128);
      hc.fillStyle = '#484848'; hc.fillRect(x % w, y, 2, 128);
      // Formwork tie-rod holes
      for (const tx of [48, 208]) {
        c.fillStyle = 'rgba(24,28,28,.26)';
        c.beginPath(); c.arc((x + tx) % w, y + 64, 3.2, 0, Math.PI * 2); c.fill();
        hc.fillStyle = '#202020';
        hc.beginPath(); hc.arc((x + tx) % w, y + 64, 3.2, 0, Math.PI * 2); hc.fill();
      }
    }
  }
  // Fine aggregate speckle & weathering streaks
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * w, y = rnd() * h;
    const d = rnd() > 0.5 ? 1 : -1;
    c.fillStyle = d > 0 ? 'rgba(255,255,255,.08)' : 'rgba(20,24,22,.09)';
    c.fillRect(x, y, 2, 2);
    const hv = d > 0 ? 158 : 102;
    hc.fillStyle = `rgba(${hv},${hv},${hv},.22)`; hc.fillRect(x, y, 2, 2);
    const rv = d > 0 ? 225 : 175;
    rc.fillStyle = `rgba(${rv},${rv},${rv},.25)`; rc.fillRect(x, y, 3, 3);
  }
  // Vertical rain-drip patina streaks
  for (let i = 0; i < 42; i++) {
    const x = rnd() * w, len = 45 + rnd() * 140;
    const g = c.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, 'rgba(30,36,34,.15)'); g.addColorStop(1, 'rgba(30,36,34,0)');
    c.fillStyle = g; c.fillRect(x, (i % 4) * 128, 3 + rnd() * 6, len);
  }
  return {
    map: toTexture(colC, true, 1, 1),
    normalMap: heightToNormalTexture(hgtC, 2.5, 1, 1),
    roughnessMap: toTexture(rghC, false, 1, 1)
  };
}

// 3. Modern Glass Curtain-Wall Skyscraper PBR (albedo + normal + roughness + metalness + night emissive)
function buildGlassTowerMaps() {
  const w = 512, h = 512, rnd = rng(30917);
  const colC = makeCanvas(w, h), c = colC.getContext('2d');
  const hgtC = makeCanvas(w, h), hc = hgtC.getContext('2d');
  const rghC = makeCanvas(w, h), rc = rghC.getContext('2d');
  const metC = makeCanvas(w, h), mc = metC.getContext('2d');
  const emiC = makeCanvas(w, h), ec = emiC.getContext('2d');

  // Anodized gunmetal-silver structural frame base
  c.fillStyle = '#364452'; c.fillRect(0, 0, w, h);
  hc.fillStyle = '#d8d8d8'; hc.fillRect(0, 0, w, h);
  rc.fillStyle = '#929292'; rc.fillRect(0, 0, w, h);
  mc.fillStyle = '#a8a8a8'; mc.fillRect(0, 0, w, h);
  ec.fillStyle = '#000000'; ec.fillRect(0, 0, w, h);

  const cols = 12, rows = 12, cw = w / cols, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    const isMech = (r === 5 || r === 11);
    // Floor spandrel band (beveled aluminum/stone slab between stories)
    c.fillStyle = isMech ? '#2a3642' : (r % 4 === 0 ? '#4d5d6c' : '#3a4958');
    c.fillRect(0, y0, w, isMech ? rh - 2 : 11);
    c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(0, y0 + 1, w, 1.5);
    c.fillStyle = 'rgba(10,16,22,.38)'; c.fillRect(0, y0 + 10, w, 2);
    hc.fillStyle = isMech ? '#a8a8a8' : '#f2f2f2'; hc.fillRect(0, y0, w, isMech ? rh : 10);
    rc.fillStyle = isMech ? '#c4c4c4' : '#a4a4a4'; rc.fillRect(0, y0, w, isMech ? rh : 11);
    mc.fillStyle = '#b4b4b4'; mc.fillRect(0, y0, w, isMech ? rh : 11);
    if (isMech) {
      // Dark mechanical louver slits (breaks skyscraper repetition realistically!)
      for (let ly = y0 + 4; ly < y0 + rh - 3; ly += 4) {
        c.fillStyle = '#1d2730'; c.fillRect(0, ly, w, 2);
        hc.fillStyle = '#404040'; hc.fillRect(0, ly, w, 2);
      }
      continue;
    }
    const floorLitBias = rnd() < 0.35 ? 0.68 : 0.24;
    for (let k = 0; k < cols; k++) {
      const x0 = k * cw + 3, gw = cw - 6, gy = y0 + 12, gh = rh - 14;
      // Recessed curtain-wall glass pane with diagonal sky sheen
      const shade = rnd();
      const grad = c.createLinearGradient(x0, gy, x0 + gw, gy + gh);
      const b1 = shade > 0.65 ? '#5e7b94' : shade > 0.30 ? '#425d74' : '#2c4256';
      const b2 = shade > 0.65 ? '#2b4154' : '#1d2e3e';
      grad.addColorStop(0, b1); grad.addColorStop(0.55, b2); grad.addColorStop(1, '#3d586e');
      c.fillStyle = grad; c.fillRect(x0, gy, gw, gh);

      if (rnd() > 0.48) {
        c.fillStyle = 'rgba(218,228,236,.15)';
        c.fillRect(x0 + 1, gy + 1, gw - 2, Math.round(gh * (0.25 + rnd() * 0.35)));
      }
      hc.fillStyle = '#464646'; hc.fillRect(x0, gy, gw, gh);
      rc.fillStyle = '#1e1e1e'; rc.fillRect(x0, gy, gw, gh);
      mc.fillStyle = '#cecece'; mc.fillRect(x0, gy, gw, gh);

      if (rnd() < floorLitBias) {
        const warm = rnd() > 0.32;
        const eg = ec.createLinearGradient(x0, gy, x0, gy + gh);
        eg.addColorStop(0, warm ? '#ffe5b0' : '#d8f0ff');
        eg.addColorStop(0.6, warm ? '#f2b866' : '#8ec4e6');
        eg.addColorStop(1, warm ? '#9e6c38' : '#4a708a');
        ec.fillStyle = eg;
        ec.fillRect(x0 + 1.5, gy + 1.5, gw - 3, gh - 3);
      }
    }
  }
  return {
    map: toTexture(colC, true),
    normalMap: heightToNormalTexture(hgtC, 3.0),
    roughnessMap: toTexture(rghC, false),
    metalnessMap: toTexture(metC, false),
    emissiveMap: toTexture(emiC, true)
  };
}

// 4. Art-Deco Limestone / Granite Skyscraper PBR (vertical pilasters, fluted masonry, recessed reflective windows)
function buildDecoStoneMaps() {
  const w = 512, h = 512, rnd = rng(41777);
  const colC = makeCanvas(w, h), c = colC.getContext('2d');
  const hgtC = makeCanvas(w, h), hc = hgtC.getContext('2d');
  const rghC = makeCanvas(w, h), rc = rghC.getContext('2d');
  const metC = makeCanvas(w, h), mc = metC.getContext('2d');
  const emiC = makeCanvas(w, h), ec = emiC.getContext('2d');

  // Weathered warm limestone ashlar base
  c.fillStyle = '#c5bdb0'; c.fillRect(0, 0, w, h);
  hc.fillStyle = '#d4d4d4'; hc.fillRect(0, 0, w, h);
  rc.fillStyle = '#dadada'; rc.fillRect(0, 0, w, h);
  mc.fillStyle = '#121212'; mc.fillRect(0, 0, w, h);
  ec.fillStyle = '#000000'; ec.fillRect(0, 0, w, h);

  // Subtle horizontal stone ashlar courses
  for (let y = 0; y < h; y += 16) {
    const t = 186 + Math.round((rnd() - 0.5) * 16);
    c.fillStyle = `rgb(${t + 4},${t},${t - 8})`; c.fillRect(0, y, w, 15);
    c.fillStyle = 'rgba(42,36,30,.14)'; c.fillRect(0, y + 15, w, 1);
    hc.fillStyle = '#b4b4b4'; hc.fillRect(0, y + 15, w, 1);
  }
  // Art-Deco vertical stone pilasters (catching strong directional highlight edges!)
  const cols = 8, rows = 10, cw = w / cols, rh = h / rows;
  for (let k = 0; k < cols; k++) {
    const px = k * cw;
    c.fillStyle = '#d4ccc0'; c.fillRect(px, 0, 10, h);
    c.fillStyle = 'rgba(255,252,245,.24)'; c.fillRect(px + 1, 0, 2.5, h);
    c.fillStyle = 'rgba(30,26,22,.30)'; c.fillRect(px + 9, 0, 2.5, h);
    hc.fillStyle = '#f8f8f8'; hc.fillRect(px, 0, 10, h);
  }
  // Recessed dark reflective window bays & decorative metallic spandrel panels
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    const bandLit = rnd() < 0.30 ? 0.58 : 0.20;
    for (let k = 0; k < cols; k++) {
      const wx = k * cw + 13, ww = cw - 17, wy = y0 + 11, wh = rh - 16;
      c.fillStyle = '#4a5256'; c.fillRect(wx, y0 + 1, ww, 9);
      hc.fillStyle = '#8e8e8e'; hc.fillRect(wx, y0 + 1, ww, 9);
      mc.fillStyle = '#787878'; mc.fillRect(wx, y0 + 1, ww, 9);
      rc.fillStyle = '#888888'; rc.fillRect(wx, y0 + 1, ww, 9);

      c.fillStyle = '#ddd6ca'; c.fillRect(wx - 1, wy + wh, ww + 2, 3);
      hc.fillStyle = '#ffffff'; hc.fillRect(wx - 1, wy + wh, ww + 2, 3);

      c.fillStyle = '#243340'; c.fillRect(wx, wy, ww, wh);
      c.fillStyle = 'rgba(135,168,195,.24)'; c.fillRect(wx + 1, wy + 1, ww - 2, wh * 0.45);
      c.fillStyle = '#5e6568'; c.fillRect(wx + ww * 0.5 - 1, wy, 1.5, wh);
      c.fillRect(wx, wy + wh * 0.52, ww, 1.5);

      hc.fillStyle = '#202020'; hc.fillRect(wx, wy, ww, wh);
      rc.fillStyle = '#222222'; rc.fillRect(wx, wy, ww, wh);
      mc.fillStyle = '#9a9a9a'; mc.fillRect(wx, wy, ww, wh);

      if (rnd() < bandLit) {
        ec.fillStyle = rnd() > 0.22 ? '#ffcf80' : '#ffe9be';
        ec.fillRect(wx + 1.5, wy + 1.5, ww - 3, wh - 3);
        ec.fillStyle = '#000000';
        ec.fillRect(wx + ww * 0.5 - 1, wy, 1.5, wh);
        ec.fillRect(wx, wy + wh * 0.52, ww, 1.5);
      }
    }
  }
  // Fine stone grain
  for (let i = 0; i < 6000; i++) {
    const x = rnd() * w, y = rnd() * h;
    c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(28,24,20,.08)';
    c.fillRect(x, y, 2, 2);
  }
  return {
    map: toTexture(colC, true),
    normalMap: heightToNormalTexture(hgtC, 3.5),
    roughnessMap: toTexture(rghC, false),
    metalnessMap: toTexture(metC, false),
    emissiveMap: toTexture(emiC, true)
  };
}

// 5. Historic Red-Brick Warehouse PBR (Harbor Field & Golden Bay & Bronx lower blocks)
function buildBrickWallMaps() {
  const w = 512, h = 512, rnd = rng(55213);
  const colC = makeCanvas(w, h), c = colC.getContext('2d');
  const hgtC = makeCanvas(w, h), hc = hgtC.getContext('2d');
  const rghC = makeCanvas(w, h), rc = rghC.getContext('2d');
  const metC = makeCanvas(w, h), mc = metC.getContext('2d');
  const emiC = makeCanvas(w, h), ec = emiC.getContext('2d');

  // Mortar bed
  c.fillStyle = '#8b8278'; c.fillRect(0, 0, w, h);
  hc.fillStyle = '#3c3c3c'; hc.fillRect(0, 0, w, h);
  rc.fillStyle = '#e6e6e6'; rc.fillRect(0, 0, w, h);
  mc.fillStyle = '#0a0a0a'; mc.fillRect(0, 0, w, h);
  ec.fillStyle = '#000000'; ec.fillRect(0, 0, w, h);

  // Running-bond weathered bricks
  const bh = 16, bw = 32;
  for (let row = 0; row < h / bh; row++) {
    const off = (row % 2) * (bw * 0.5);
    for (let col = -1; col <= w / bw; col++) {
      const bx = col * bw + off, by = row * bh;
      const rr = Math.round(148 + (rnd() - 0.5) * 34);
      const gg = Math.round(86 + (rnd() - 0.5) * 20);
      const bb = Math.round(68 + (rnd() - 0.5) * 16);
      c.fillStyle = `rgb(${rr},${gg},${bb})`;
      c.fillRect(bx + 2, by + 2, bw - 3, bh - 3);
      const hv = Math.round(192 + (rnd() - 0.5) * 30);
      hc.fillStyle = `rgb(${hv},${hv},${hv})`;
      hc.fillRect(bx + 2, by + 2, bw - 3, bh - 3);
    }
  }
  // Arched/granite-lintel warehouse windows
  const cols = 4, rows = 4, cw = w / cols, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const wx = k * cw + 28, ww = cw - 56, wy = r * rh + 24, wh = rh - 44;
      // Granite lintel & sill
      c.fillStyle = '#bfb4a2'; c.fillRect(wx - 6, wy - 10, ww + 12, 10);
      c.fillStyle = '#cfc5b4'; c.fillRect(wx - 4, wy + wh, ww + 8, 7);
      hc.fillStyle = '#f4f4f4'; hc.fillRect(wx - 6, wy - 10, ww + 12, 10);
      hc.fillRect(wx - 4, wy + wh, ww + 8, 7);
      // Recessed industrial mullioned glass
      c.fillStyle = '#24333d'; c.fillRect(wx, wy, ww, wh);
      c.fillStyle = 'rgba(130,158,175,.18)'; c.fillRect(wx + 2, wy + 2, ww - 4, wh * 0.45);
      hc.fillStyle = '#1c1c1c'; hc.fillRect(wx, wy, ww, wh);
      rc.fillStyle = '#262626'; rc.fillRect(wx, wy, ww, wh);
      mc.fillStyle = '#888888'; mc.fillRect(wx, wy, ww, wh);
      if (rnd() < 0.34) {
        ec.fillStyle = '#ffc772';
        ec.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
      }
      // Industrial sash bars
      c.fillStyle = '#4e5552'; ec.fillStyle = '#000000';
      for (const bar of [0.33, 0.66]) {
        c.fillRect(wx + ww * bar - 1, wy, 2, wh); ec.fillRect(wx + ww * bar - 1, wy, 2, wh);
        c.fillRect(wx, wy + wh * bar - 1, ww, 2); ec.fillRect(wx, wy + wh * bar - 1, ww, 2);
      }
    }
  }
  return {
    map: toTexture(colC, true),
    normalMap: heightToNormalTexture(hgtC, 3.6),
    roughnessMap: toTexture(rghC, false),
    metalnessMap: toTexture(metC, false),
    emissiveMap: toTexture(emiC, true)
  };
}

// 6. Painted/Weathered Structural Steel PBR (bridges, floodlight trusses, scoreboard frame, railings)
function buildStructSteelMaps() {
  const w = 256, h = 256, rnd = rng(66109);
  const colC = makeCanvas(w, h), c = colC.getContext('2d');
  const hgtC = makeCanvas(w, h), hc = hgtC.getContext('2d');
  const rghC = makeCanvas(w, h), rc = rghC.getContext('2d');

  c.fillStyle = '#e5e7e6'; c.fillRect(0, 0, w, h);
  hc.fillStyle = '#909090'; hc.fillRect(0, 0, w, h);
  rc.fillStyle = '#787878'; rc.fillRect(0, 0, w, h);

  // Welded steel plate seams & rivet lines
  c.fillStyle = 'rgba(20,25,28,.24)'; c.fillRect(0, 126, w, 3); c.fillRect(126, 0, 3, h);
  hc.fillStyle = '#303030'; hc.fillRect(0, 126, w, 3); hc.fillRect(126, 0, 3, h);
  c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(0, 129, w, 2); c.fillRect(129, 0, 2, h);
  for (let i = 16; i < w; i += 24) {
    for (const ry of [118, 138]) {
      hc.fillStyle = '#f5f5f5'; hc.beginPath(); hc.arc(i, ry, 2.8, 0, Math.PI * 2); hc.fill();
      c.fillStyle = 'rgba(255,255,255,.16)'; hc.beginPath(); hc.arc(i - 1, ry - 1, 2.2, 0, Math.PI * 2); c.fill();
    }
  }
  for (let i = 0; i < 2200; i++) {
    const x = rnd() * w, y = rnd() * h;
    c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(18,22,26,.07)';
    c.fillRect(x, y, 6, 1);
    rc.fillStyle = rnd() > 0.5 ? 'rgba(155,155,155,.22)' : 'rgba(80,80,80,.22)';
    rc.fillRect(x, y, 8, 2);
  }
  return {
    map: toTexture(colC, true),
    normalMap: heightToNormalTexture(hgtC, 2.8),
    roughnessMap: toTexture(rghC, false)
  };
}

// 7. World-Scale Architectural Mesh Builder — builds beveled, world-UV-mapped skyscrapers & landmarks
//    so facade textures NEVER stretch and every building corner catches specular bevel highlights!
export class ArchMeshBuilder {
  constructor() {
    this.pos = []; this.norm = []; this.uv = []; this.col = []; this.idx = [];
  }

  _quad(a, b, c, d, uv0, uv1, uv2, uv3, tint, nrm) {
    const base = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) {
      this.norm.push(...nrm);
      this.col.push(tint.r, tint.g, tint.b);
    }
    this.uv.push(...uv0, ...uv1, ...uv2, ...uv3);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Add a beveled architectural block with world-space UVs, per-building UV offset & base AO darkening
  block(cx, cy, cz, sx, sy, sz, hex = '#ffffff', tileM = 20, bevel = 0.28, baseAO = 0.62, uOff = 0, vOff = 0) {
    const topC = new THREE.Color(hex);
    const botC = topC.clone().multiplyScalar(baseAO);
    const edgeC = topC.clone().multiplyScalar(1.10);
    edgeC.r = Math.min(1, edgeC.r); edgeC.g = Math.min(1, edgeC.g); edgeC.b = Math.min(1, edgeC.b);
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const bv = Math.min(bevel, hx * 0.16, hz * 0.16);
    const y0 = cy - hy, y1 = cy + hy;
    const uX = Math.max(0.25, (sx - bv * 2) / tileM);
    const uZ = Math.max(0.25, (sz - bv * 2) / tileM);
    const vY = Math.max(0.25, sy / tileM);

    const addWall = (ax, az, bx, bz, uSpan, nx, nz, colTop, colBot) => {
      const base = this.pos.length / 3;
      this.pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
      for (let i = 0; i < 4; i++) this.norm.push(nx, 0, nz);
      this.col.push(colBot.r, colBot.g, colBot.b, colBot.r, colBot.g, colBot.b, colTop.r, colTop.g, colTop.b, colTop.r, colTop.g, colTop.b);
      this.uv.push(uOff, vOff, uOff + uSpan, vOff, uOff + uSpan, vOff + vY, uOff, vOff + vY);
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const xL = cx - hx, xLi = xL + bv, xR = cx + hx, xRi = xR - bv;
    const zF = cz + hz, zFi = zF - bv, zB = cz - hz, zBi = zB + bv;
    const d45 = 0.70710678;

    // 4 main walls with world-scale UVs
    addWall(xLi, zF, xRi, zF, uX, 0, 1, topC, botC);       // Front (+Z)
    addWall(xRi, zB, xLi, zB, uX, 0, -1, topC, botC);      // Back (-Z)
    addWall(xR, zFi, xR, zBi, uZ, 1, 0, topC, botC);       // Right (+X)
    addWall(xL, zBi, xL, zFi, uZ, -1, 0, topC, botC);      // Left (-X)

    // 4 chamfered 45° vertical bevel corner strips — catch crisp sunlit & floodlight rim bands!
    if (bv > 0.01) {
      const bu = Math.max(0.04, (bv * 1.414) / tileM);
      addWall(xRi, zF, xR, zFi, bu, d45, d45, edgeC, botC);
      addWall(xR, zBi, xRi, zB, bu, d45, -d45, edgeC, botC);
      addWall(xLi, zB, xL, zBi, bu, -d45, -d45, edgeC, botC);
      addWall(xL, zFi, xLi, zF, bu, -d45, d45, edgeC, botC);
    }

    // Roof cap
    const roofC = topC.clone().multiplyScalar(0.86);
    this._quad(
      [xLi, y1, zF], [xRi, y1, zF], [xRi, y1, zB], [xLi, y1, zB],
      [0, 0], [uX, 0], [uX, uZ], [0, uZ], roofC, [0, 1, 0]
    );
  }

  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// 8. Theme-Specific Weathered Metallic Outfield Wall Sponsor Signage Atlas
const SIGNAGE_BY_THEME = {
  harbor: [
    ['HARBOR  FIELD', '#133b42', '#e5d3a0'], ['PORTSIDE  COFFEE', '#a8513c', '#fff0cf'],
    ['NORTH  QUAY', '#d6bc93', '#193c46'], ['TIDEWAY  RAIL', '#275258', '#e5ead2'],
    ['BAY  ATHLETIC', '#a98a4f', '#1c343a'], ['BOSTON  HARBOR', '#214f4a', '#eae5ca'],
    ['DEEPWATER  CO.', '#28455a', '#deece1'], ['UNION  DOCKS', '#bd7b4b', '#1d363c']
  ],
  metro: [
    ['EMPIRE  PARK', '#122640', '#eef2f7'], ['BRONX  ATHLETIC', '#1b385e', '#f2d388'],
    ['HUDSON  TRANSIT', '#26384d', '#e4ecf5'], ['MIDTOWN  TRUST', '#d9dde3', '#132842'],
    ['METROPOLIS  POST', '#182f4c', '#e8edf2'], ['GRAND  CONCOURSE', '#8f2e34', '#f7efe4'],
    ['TRIBORO  STEEL', '#293e54', '#e8c97a'], ['NEW  YORK  CLASSIC', '#142b47', '#f0f3f7']
  ],
  bay: [
    ['GOLDEN  BAY  PARK', '#1c2b30', '#ff9d4a'], ['PACIFIC  ROASTERS', '#b8542a', '#fff1db'],
    ['COVE  MARINE', '#243c42', '#f2dec2'], ['GATEWAY  BRIDGE', '#a63e29', '#fcecd7'],
    ['EMBARCADERO', '#d9c5a7', '#1f3238'], ['SPLASH  COVE', '#1d353b', '#ffb563'],
    ['NORTHERN  PIER', '#2c444a', '#ebe6d8'], ['SUNSET  SAIL', '#c76132', '#1c2a2e']
  ],
  canyon: [
    ['CANYON  STADIUM', '#16457d', '#ffffff'], ['WEST  COAST  AIR', '#1d5696', '#ffd666'],
    ['PALM  VALLEY', '#2e7d78', '#f7f2e4'], ['SIERRA  SUN', '#d97a41', '#1a2f4d'],
    ['PACIFIC  CLUB', '#ebe5d8', '#174275'], ['ELYSIAN  PARK', '#1b4f8c', '#ffe285'],
    ['COASTLINE  AUTO', '#265c99', '#f2f5fa'], ['GOLDEN  STATE', '#cf9338', '#16365e']
  ],
  seoul: [
    ['SEOUL  GRAND  PARK', '#132d57', '#ff6e7c'], ['HAN  RIVER  CLUB', '#1b417a', '#f2f6fc'],
    ['KOREA  SERIES', '#b83240', '#fff2f2'], ['NAMSAN  TOWER', '#1d3866', '#ffd873'],
    ['EAST  GATE  TECH', '#e8edf5', '#142f59'], ['CHAMPIONSHIP', '#183766', '#82dcff'],
    ['SKYLINE  ARENA', '#234a85', '#f5f0e4'], ['SEOUL  ATHLETIC', '#c73e4c', '#ffffff']
  ]
};

export function createThemeSignageTexture(themeId = 'harbor') {
  const labels = SIGNAGE_BY_THEME[themeId] || SIGNAGE_BY_THEME.harbor;
  const canvas = makeCanvas(1536, 512);
  const c = canvas.getContext('2d');
  const rnd = rng(themeId.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 17));
  labels.forEach(([title, bg, fg], i) => {
    const x = (i % 2) * 768, y = Math.floor(i / 2) * 128;
    // Slight vertical gradient & weathered metallic framing
    const grad = c.createLinearGradient(x, y, x, y + 128);
    grad.addColorStop(0, bg); grad.addColorStop(1, bg);
    c.fillStyle = grad; c.fillRect(x, y, 768, 128);
    c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(x, y, 768, 22);
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x, y + 104, 768, 24);
    // Panel trim lines & corner rivets
    c.fillStyle = fg; c.globalAlpha = 0.55;
    c.fillRect(x + 18, y + 13, 732, 2); c.fillRect(x + 18, y + 113, 732, 2);
    c.globalAlpha = 0.25;
    for (const rx of [x + 10, x + 384, x + 758]) for (const ry of [y + 10, y + 118]) {
      c.beginPath(); c.arc(rx, ry, 3, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    // Emblem
    c.save(); c.translate(x + 58, y + 64); c.strokeStyle = fg; c.fillStyle = fg; c.lineWidth = 4;
    if (i % 3 === 0) { c.strokeRect(-18, -18, 36, 36); c.beginPath(); c.moveTo(-10, 8); c.lineTo(-10, -8); c.moveTo(10, 8); c.lineTo(10, -8); c.moveTo(-10, 0); c.lineTo(10, 0); c.stroke(); }
    else if (i % 3 === 1) { c.rotate(Math.PI / 4); c.fillRect(-14, -14, 28, 28); c.fillStyle = bg; c.fillRect(-6, -6, 12, 12); }
    else { c.beginPath(); c.arc(0, 0, 18, 0.30, 2.90); c.arc(0, 0, 18, 3.44, 5.99); c.stroke(); c.fillRect(-10, -2, 20, 4); }
    c.restore();
    // Subtle weathering speckles
    for (let s = 0; s < 35; s++) {
      c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.07)';
      c.fillRect(x + rnd() * 768, y + rnd() * 128, 12, 2);
    }
    c.fillStyle = fg; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = '800 52px Arial, sans-serif';
    c.fillText(title, x + 408, y + 66, 610);
  });
  return toTexture(canvas, true);
}

// Windows and structural finishes are tens of metres away. In the VR profile
// keep the colour and lighting response but prefilter the maps. Three reads
// roughness from G and metalness from B, so both can share one GPU upload.
function compactBuilding(material){
  function reduce(map){
    const output=makeCanvas(256,256);
    const ctx=output.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingQuality='high';ctx.drawImage(map.image,0,0,256,256);
    map.image=output;map.needsUpdate=true;
    return ctx;
  }
  for(const field of ['map','emissiveMap','normalMap'])reduce(material[field]);
  const rough=reduce(material.roughnessMap);
  const metal=reduce(material.metalnessMap);
  const masks=rough.getImageData(0,0,256,256),source=metal.getImageData(0,0,256,256).data;
  for(let i=2;i<source.length;i+=4)masks.data[i]=source[i];
  rough.putImageData(masks,0,0);
  material.metalnessMap.dispose();
  material.metalnessMap=material.roughnessMap;
}
export function createParkMaterials(lightParkMaterial, lightState,tier='high'){
  const wallPad = buildWallPadMaps();
  const concrete = buildConcreteMaps();
  const glass = buildGlassTowerMaps();
  const deco = buildDecoStoneMaps();
  const brick = buildBrickWallMaps();
  const steel = buildStructSteelMaps();
  if(tier==='vr'){
    for(const material of [glass,deco,brick])compactBuilding(material);
    for(const {roughnessMap} of [wallPad,concrete]){
      const baked=makeCanvas(256,256);
      baked.getContext('2d').drawImage(roughnessMap.image,0,0,256,256);
      roughnessMap.image=baked;roughnessMap.needsUpdate=true;
    }
  }
  const wrap = (mat) => lightParkMaterial(mat, lightState);

  const archPBR = wrap(new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide,
    map: concrete.map, normalMap: concrete.normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: concrete.roughnessMap, roughness: 0.92, metalness: 0.04, envMapIntensity: 0.42
  }));

  const padPBR = wrap(new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide,
    map: wallPad.map, normalMap: wallPad.normalMap, normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: wallPad.roughnessMap, roughness: 0.82, metalness: 0.04, envMapIntensity: 0.52
  }));

  const steelPBR = wrap(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: steel.map, normalMap: steel.normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: steel.roughnessMap, roughness: 0.62, metalness: 0.56, envMapIntensity: 0.88
  }));

  const glassTowerMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: glass.map, normalMap: glass.normalMap, normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: glass.roughnessMap, roughness: 0.85,
    metalnessMap: glass.metalnessMap, metalness: 0.82,
    emissive: new THREE.Color('#ffffff'), emissiveMap: glass.emissiveMap, emissiveIntensity: 0.08,
    envMapIntensity: 1.25
  });

  const decoStoneMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: deco.map, normalMap: deco.normalMap, normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: deco.roughnessMap, roughness: 0.92,
    metalnessMap: deco.metalnessMap, metalness: 0.55,
    emissive: new THREE.Color('#ffffff'), emissiveMap: deco.emissiveMap, emissiveIntensity: 0.06,
    envMapIntensity: 0.85
  });

  const brickWallMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: brick.map, normalMap: brick.normalMap, normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: brick.roughnessMap, roughness: 0.94,
    metalnessMap: brick.metalnessMap, metalness: 0.45,
    emissive: new THREE.Color('#ffffff'), emissiveMap: brick.emissiveMap, emissiveIntensity: 0.05,
    envMapIntensity: 0.72
  });

  const signNormal = wallPad.normalMap;

  function setAtmosphere(preset) {
    const night = preset.nightMix || 0;
    const sunset = preset.sunsetMix || 0;
    const rain = preset.rainAmount || 0;
    const overcast = preset.overcastMix || 0;
    const winGlow = 0.06 + sunset * 0.72 + night * 1.48 + rain * 0.55 + overcast * 0.14;
    glassTowerMat.emissiveIntensity = winGlow * 1.05;
    decoStoneMat.emissiveIntensity = winGlow * 0.92;
    brickWallMat.emissiveIntensity = winGlow * 0.85;
    // Rain adds wet specular gleam to concrete, padding, and structural steel!
    archPBR.roughness = 0.92 - rain * 0.28;
    archPBR.envMapIntensity = 0.42 + rain * 0.42;
    padPBR.roughness = 0.82 - rain * 0.24;
    padPBR.envMapIntensity = 0.52 + rain * 0.44;
    steelPBR.roughness = 0.62 - rain * 0.18;
  }

  return {
    archPBR, padPBR, steelPBR,
    glassTowerMat, decoStoneMat, brickWallMat,
    signNormal,
    setAtmosphere
  };
}
