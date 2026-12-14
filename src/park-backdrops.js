import * as THREE from 'three';
import { STADIUM_THEMES } from './stadiums.js';
import { fenceDistance, parkRing } from './park-boundary.js';
import { ArchMeshBuilder } from './park-materials.js';

const PI = Math.PI;
const UP = new THREE.Vector3(0, 1, 0);
const ZERO_Q = new THREE.Quaternion();
const parkAsset = (file) => new URL(`../assets/park/${file}`, import.meta.url).href;

// High-Resolution 360° Painted WebP Horizon Panorama Band (Rule §3: GLSL sky + layered WebP distant skyline)
// Maps (vUv.x - 0.5) * uRepeatX + 0.5 so panorama center (u = 0.5) ALWAYS sits dead-center behind center field (-Z),
// and uRepeatX = 2.0 delivers ~22.7 px/deg angular sharpness with natural unstretched architectural proportions!
function makeHorizonCylinder(parent, texUrl, horizonUniforms, name, radius = 272, height = 148, yBase = -14, repeatX = 2.0) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: null },
      uReady: { value: 0 },
      uRepeatX: { value: repeatX },
      uNight: horizonUniforms.uNight,
      uSunset: horizonUniforms.uSunset,
      uOvercast: horizonUniforms.uOvercast,
      uRain: horizonUniforms.uRain,
      uFogCol: horizonUniforms.uFogCol
    },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    fog: false,
    vertexShader: `varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `uniform sampler2D uMap;
      uniform float uReady, uRepeatX, uNight, uSunset, uOvercast, uRain;
      uniform vec3 uFogCol;
      varying vec2 vUv;
      void main(){
        if (uReady < .5) discard;
        vec2 suv = vec2(fract((vUv.x - .5) * uRepeatX + .5), vUv.y);
        vec4 tex = texture2D(uMap, suv);
        if (tex.a < .06) discard;
        vec3 base = tex.rgb;
        float lum = dot(base, vec3(.299, .587, .114));
        vec3 dayCol = base * vec3(.98, 1.00, 1.02);
        vec3 sunCol = base * vec3(1.16, .74, .54) + vec3(.16, .06, .02) * smoothstep(.22, .75, vUv.y);
        vec3 nightBase = base * vec3(.16, .23, .35);
        float winMask = smoothstep(.52, .80, lum) * smoothstep(.08, .66, vUv.y) * (1. - smoothstep(.74, .92, vUv.y));
        nightBase += vec3(1.15, .82, .46) * winMask * .82;
        vec3 overCol = mix(vec3(lum), base, .48) * vec3(.78, .84, .88);
        vec3 rainCol = mix(vec3(lum), base, .35) * vec3(.38, .48, .54) + vec3(.85, .68, .40) * winMask * .34;

        vec3 col = mix(dayCol, nightBase, uNight);
        col = mix(col, sunCol, uSunset * .86);
        col = mix(col, overCol, uOvercast * (1. - uRain) * .78);
        col = mix(col, rainCol, uRain * .90);
        float hazeAmt = mix(.14, .42, uOvercast) + uRain * .22;
        col = mix(col, uFogCol, hazeAmt * (1. - smoothstep(.04, .65, vUv.y) * .55));
        gl_FragColor = vec4(col, tex.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const geo = new THREE.CylinderGeometry(radius, radius, height, 64, 1, true);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, yBase + height * 0.5, -24);
  mesh.rotation.y = 0;
  mesh.name = name;
  mesh.renderOrder = -20;
  parent.add(mesh);

  const loader = new THREE.TextureLoader();
  const ready = new Promise((resolve) => {
    loader.load(texUrl, (t) => {
      t.name = name;
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 4;
      mat.uniforms.uMap.value = t;
      mat.uniforms.uReady.value = 1;
      resolve(true);
    }, undefined, () => resolve(false));
  });
  return { mesh, mat, ready };
}

// 1B. EMPIRE PARK SEMI-REAL PILOT (S2) — Framed Beveled PBR Glass & Art-Deco Skyscrapers +
//     Bronx Brick Neighborhood + Panoramic 4096x1024 Painted Manhattan/Bridge Horizon!
function buildMetroSemiReal(cube, pbr, neonMat, horizonUniforms) {
  const g = new THREE.Group();
  g.name = 'Empire Park semi-real skyline';
  const rnd = rngFor(202501), next = (a, b) => a + (b - a) * rnd();

  // Far Painted 360° Manhattan / Bronx / George Washington Bridge Horizon Band (u=0.5 aligned to center field!)
  const horizon = makeHorizonCylinder(g, parkAsset('horizon-metro.webp'), horizonUniforms, 'Empire Park WebP horizon', 274, 152, -14);

  const glassB = new ArchMeshBuilder();
  const decoB = new ArchMeshBuilder();
  const brickB = new ArchMeshBuilder();
  const steel = new Batch(cube, pbr.steelPBR, 'Metro steel spires & water tanks');
  const beacons = new Batch(cube, neonMat, 'Metro crowns & aviation beacons');

  // Foreground Bronx Red-Brick Mid-Rise Row (framing left/right outfield while leaving center-right vista open!)
  const brickTints = ['#d8c4b6', '#cfb8aa', '#c6b2a6', '#dfc9ba'];
  for (let i = 0; i < 14; i++) {
    const a = -PI * .47 + (i / 13) * PI * .94 + next(-.01, .01);
    if (a > -0.06 && a < 0.24) continue; // Open sightline window to distant Empire State & Hudson bridge!
    const r = next(152, 166);
    const x = Math.sin(a) * r, z = -26 - Math.cos(a) * r * .92;
    const w = next(13, 19), d = next(9, 13), h = next(11, 18);
    brickB.block(x, h * .5, z, w, h, d, brickTints[i % brickTints.length], 11, 0.22, 0.56, rnd(), rnd());
    steel.box(x, h + .35, z, w + .45, .7, d + .45, '#b8b2a6');
    if (i % 3 === 1) {
      const tx = x + w * .22, tz = z + d * .1;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) steel.beam([tx + sx * .9, h + .4, tz + sz * .9], [tx + sx * .75, h + 3.2, tz + sz * .75], .16, .16, '#485058');
      steel.box(tx, h + 4.4, tz, 2.5, 2.8, 2.5, '#7a5f49');
      steel.box(tx, h + 6.1, tz, 2.8, .7, 2.8, '#4e565e');
    }
  }

  // Deliberately Framed Mid-Ground 3D Skyscrapers (flanking left & right clusters so distant 4096px WebP Manhattan skyline shines cleanly in center-right!)
  const towerSpecs = [
    [-0.45, 186, 15, 13, 38, false, false],
    [-0.38, 198, 17, 15, 58, true, true],
    [-0.31, 184, 13, 12, 34, false, false],
    [-0.25, 206, 18, 16, 66, false, true],
    [-0.17, 192, 14, 12, 42, true, false],
    // Center vista (-0.12 .. +0.24) intentionally kept clear for painted Empire State / Chrysler / Hudson Bridge panorama!
    [0.26, 194, 15, 14, 44, true, false],
    [0.33, 208, 19, 16, 70, true, true],
    [0.40, 188, 15, 13, 46, false, false],
    [0.47, 196, 16, 14, 54, false, true],
    [-0.53, 178, 14, 12, 30, true, false],
    [0.53, 182, 14, 12, 34, false, false]
  ];
  const glassTints = ['#d4e4f2', '#c0d6e8', '#b4cadc', '#dce7f0', '#a9c0d6'];
  const decoTints = ['#e2dad0', '#d6cec4', '#ccc4ba', '#e8dfd2', '#c8c2ba'];
  towerSpecs.forEach(([a, r, w, d, h, isGlass, hero], i) => {
    const x = Math.sin(a) * r, z = -34 - Math.cos(a) * r * .92;
    const target = isGlass ? glassB : decoB;
    const tint = isGlass ? glassTints[i % glassTints.length] : decoTints[i % decoTints.length];
    const uo = rnd(), vo = rnd();

    target.block(x, h * .5, z, w, h, d, tint, isGlass ? 21 : 19, hero ? 0.55 : 0.36, 0.50, uo, vo);
    if (h > 34) steel.box(x, h * .66, z, w + .55, .9, d + .55, isGlass ? '#55697a' : '#c9c1b4');
    steel.box(x, h + .45, z, w + .5, .9, d + .5, isGlass ? '#586e82' : '#d2c9bc');

    if (hero) {
      const t1h = 10.2, t2h = 6.0;
      target.block(x, h + t1h * .5, z, w * .68, t1h, d * .68, tint, 18, 0.42, 0.85, uo + .2, vo);
      steel.box(x, h + t1h + .3, z, w * .72, .65, d * .72, '#cfd6dc');
      beacons.box(x, h + t1h + .82, z, w * .66, .38, d * .66, isGlass ? '#a8ddff' : '#ffe0a3');

      target.block(x, h + t1h + t2h * .5, z, w * .38, t2h, d * .38, '#e8e4dc', 15, 0.28, 0.90, uo + .5, vo);
      beacons.box(x, h + t1h + t2h + .3, z, w * .40, .44, d * .40, isGlass ? '#cdeaff' : '#ffebb8');

      steel.beam([x, h + t1h + t2h, z], [x, h + t1h + t2h + 18, z], .36, .36, '#ced8e0');
      beacons.box(x, h + t1h + t2h + 18.4, z, .78, .78, .78, '#ff4545');
    } else if (i % 2 === 0) {
      steel.box(x, h + 2.0, z, w * .42, 3.2, d * .42, '#5e6b75');
    }
  });

  // Classic Yankee-inspired Limestone Colonnade Pillars flanking Left & Right Outfield Concourse
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    const ang = -PI * .34 + t * PI * .68;
    const r = fenceDistance(ang) + 16.5;
    const x = Math.sin(ang) * r, z = -Math.cos(ang) * r;
    if (x > -42 && x < -1) continue;
    if (x > 21 && x < 59) continue;
    const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-x, -z));
    steel.box(x, 4.4, z, 1.35, 8.8, 1.35, '#cfd8e0', q);
    steel.box(x, 9.1, z, 6.4, .95, 1.65, '#e6edf2', q);
    beacons.box(x, 9.75, z, 5.2, .16, .24, '#ffe6b3', q);
  }

  const glassMesh = new THREE.Mesh(glassB.finish(), pbr.glassTowerMat); glassMesh.name = 'Metro PBR glass towers'; g.add(glassMesh);
  const decoMesh = new THREE.Mesh(decoB.finish(), pbr.decoStoneMat); decoMesh.name = 'Metro PBR deco stone towers'; g.add(decoMesh);
  const brickMesh = new THREE.Mesh(brickB.finish(), pbr.brickWallMat); brickMesh.name = 'Metro PBR Bronx brick row'; g.add(brickMesh);
  steel.mount(g); beacons.mount(g);
  return { group: g, ready: horizon.ready };
}

function rngFor(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function mat4(x, y, z, sx, sy, sz, q = ZERO_Q) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}

class Batch {
  constructor(geo, mat, name) {
    this.geo = geo; this.mat = mat; this.name = name;
    this.m = []; this.c = [];
  }
  box(x, y, z, sx, sy, sz, hex, q = ZERO_Q) {
    this.m.push(mat4(x, y, z, sx, sy, sz, q));
    this.c.push(new THREE.Color(hex));
  }
  beam(a, b, w, d, hex) {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dir.length();
    if (len < 1e-4) return;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.divideScalar(len));
    this.box((a[0] + b[0]) * .5, (a[1] + b[1]) * .5, (a[2] + b[2]) * .5, w, len, d, hex, q);
  }
  mount(parent) {
    if (!this.m.length) return null;
    const mesh = new THREE.InstancedMesh(this.geo, this.mat, this.m.length);
    mesh.name = this.name;
    this.m.forEach((mtx, i) => { mesh.setMatrixAt(i, mtx); mesh.setColorAt(i, this.c[i]); });
    mesh.computeBoundingSphere();
    parent.add(mesh);
    return mesh;
  }
}

// Animated water plane shared by Waterfront Bay (SF) & Han River (Seoul)
function makeWaterPlane(parent, zCenter, width, depth, y, waterUniforms, name) {
  const mat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: false,
    vertexShader: `varying vec3 wPos;
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.); wPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uTime, uNight, uSunset, uOvercast, uRain;
      varying vec3 wPos;
      void main(){
        vec2 p = wPos.xz * .085;
        float w1 = sin(p.x * 1.9 + uTime * 1.4 + sin(p.y * 1.3)) * .5 + .5;
        float w2 = sin(p.y * 2.7 - uTime * 1.8 + p.x * .9) * .5 + .5;
        float ripple = (w1 + w2) * .5;
        vec3 dayCol = mix(vec3(.07, .31, .45), vec3(.14, .47, .59), ripple);
        vec3 sunCol = mix(vec3(.24, .21, .28), vec3(.78, .44, .28), ripple * .85);
        vec3 nightCol = mix(vec3(.02, .06, .11), vec3(.06, .14, .24), ripple);
        vec3 overCol = mix(vec3(.16, .25, .30), vec3(.28, .37, .42), ripple);
        vec3 col = mix(dayCol, nightCol, uNight);
        col = mix(col, sunCol, uSunset * .82);
        col = mix(col, overCol, uOvercast * .55);
        float glint = pow(max(0., sin(p.x * 5.2 + uTime * 2.4) * sin(p.y * 4.8 - uTime * 1.9)), 6.);
        vec3 glintCol = mix(vec3(.95, .96, .88), vec3(1., .76, .42), uSunset);
        glintCol = mix(glintCol, vec3(.65, .82, 1.), uNight);
        col += glintCol * glint * mix(.55, .28, uOvercast);
        float dist = length(wPos.xz);
        vec3 haze = mix(vec3(.62, .74, .73), vec3(.13, .22, .30), uNight);
        haze = mix(haze, vec3(.78, .53, .40), uSunset * .75);
        col = mix(col, haze, smoothstep(145., 320., dist) * .84);
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth, 1, 1), mat);
  mesh.rotation.x = -PI / 2;
  mesh.position.set(0, y, zCenter);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

// 1. EMPIRE PARK — Manhattan Skyscrapers, Art Deco Spires & Classic White Frieze
function buildMetroBackdrop(cube, paintedMat, windowMat, neonMat, ring) {
  const g = new THREE.Group();
  g.name = 'Empire Park skyline';
  const rnd = rngFor(202501), next = (a, b) => a + (b - a) * rnd();
  const boxes = new Batch(cube, paintedMat, 'Metro skyscrapers');
  const wins = new Batch(cube, windowMat, 'Metro windows');
  const beacons = new Batch(cube, neonMat, 'Metro aviation beacons');

  const stone = ['#6e7a86', '#7b8792', '#5b6875', '#878f96', '#616c78', '#96938c', '#4c5b6b'];
  // Dense dramatic skyline arc across left, center and right outfield
  for (let i = 0; i < 42; i++) {
    const a = -PI * .52 + (i / 41) * PI * 1.04 + next(-.018, .018);
    const r = next(168, 232);
    const x = Math.sin(a) * r, z = -34 - Math.cos(a) * r * .92;
    const hero = (i % 7 === 2 || i % 11 === 4);
    const w = hero ? next(12, 18) : next(7, 14);
    const d = hero ? next(11, 16) : next(7, 13);
    const h = hero ? next(44, 78) : next(18, 44);
    const col = stone[i % stone.length];
    boxes.box(x, h * .5, z, w, h, d, col);
    boxes.box(x, h + .4, z, w + .5, .8, d + .5, '#9ea7af');
    if (hero) {
      // Art-Deco stepped crown & spire
      boxes.box(x, h + 4.2, z, w * .68, 8.4, d * .68, '#8d98a3');
      boxes.box(x, h + 10.2, z, w * .38, 4.6, d * .38, '#a6afb7');
      boxes.beam([x, h + 12.2, z], [x, h + 25.5, z], .32, .32, '#cfd6dc');
      beacons.box(x, h + 25.8, z, .75, .75, .75, '#ff4c4c');
    }
    const faceZ = z + d * .5 + .06;
    const stepY = hero ? 3.8 : 4.2;
    for (let py = 5; py < h - 3; py += stepY) {
      for (let px = -w * .42; px <= w * .42; px += 2.8) {
        if (rnd() > .28) wins.box(x + px, py, faceZ, 1.35, 1.75, .08, rnd() > .55 ? '#dce7f2' : '#7b95ad');
      }
    }
  }
  // Iconic Yankee-inspired Classic Stone Colonnade flanking Left-Center & Right-Center Concourse
  for (let i = 0; i < 20; i++) {
    const t = i / 19;
    const ang = -PI * .34 + t * PI * .68;
    const r = fenceDistance(ang) + 16.5;
    const x = Math.sin(ang) * r, z = -Math.cos(ang) * r;
    if (x > -42 && x < -1) continue; // Keep clear of main outfield scoreboard
    if (x > 21 && x < 59) continue;  // Keep clear of right-field pavilion canopy
    const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-x, -z));
    boxes.box(x, 4.4, z, 1.35, 8.8, 1.35, '#cfd8e0', q);
    boxes.box(x, 9.1, z, 6.4, .95, 1.65, '#e6edf2', q);
    beacons.box(x, 9.75, z, 5.2, .16, .24, '#ffe6b3', q);
  }
  boxes.mount(g); wins.mount(g); beacons.mount(g);
  return g;
}

// All sail yaw angles and individual hull positions are retained. Six
// independent calls for the same six-triangle sail cost more than the mesh.
function addSails(group,geometry,material,positions,height,next) {
  const sails=new THREE.InstancedMesh(geometry,material,positions.length),pose=new THREE.Matrix4();
  sails.name='Bay sailboats';
  positions.forEach(([x,z],i)=>{
    pose.makeRotationY(next(0,PI)).setPosition(x,height,z);
    sails.setMatrixAt(i,pose);
  });
  group.add(sails);
}

// 2. GOLDEN BAY PARK — Pacific Waterfront Cove, Iconic Red Suspension Bridge, Sailboats & Lighthouse
function buildBayBackdrop(cube, paintedMat, windowMat, neonMat, waterUniforms) {
  const g = new THREE.Group();
  g.name = 'Golden Bay waterfront';
  const rnd = rngFor(30491), next = (a, b) => a + (b - a) * rnd();
  const boxes = new Batch(cube, paintedMat, 'Bay landmarks');
  const wins = new Batch(cube, windowMat, 'Bay lights');
  const beacons = new Batch(cube, neonMat, 'Bay beacons');

  // Shimmering Bay Water cleanly beyond the outfield concourse (above ground plane at y = -0.006)
  makeWaterPlane(g, -264, 560, 224, .09, waterUniforms, 'Golden Bay water');
  // Waterfront promenade seawall along the shoreline edge
  boxes.box(0, .55, -152, 340, 1.15, 2.2, '#b9aa92');
  boxes.box(0, 1.25, -151.4, 340, .28, .45, '#d9cdb6');

  // Grand International-Orange Suspension Bridge spanning across center-right bay
  const bridgeZ = -212, startX = -115, span = 250, deckY = 17.5;
  boxes.box(startX + span * .5, deckY, bridgeZ, span + 30, 1.5, 6.2, '#b84830');
  const towerXs = [startX + span * .28, startX + span * .72];
  for (const tx of towerXs) {
    for (const s of [-1, 1]) {
      boxes.box(tx + s * 3.8, 30, bridgeZ, 2.2, 60, 2.6, '#c84b31');
      boxes.box(tx + s * 3.5, 52, bridgeZ, 1.8, 18, 2.1, '#d3563a');
    }
    for (const cy of [12, 26, 40, 53, 59.5]) boxes.box(tx, cy, bridgeZ, 9.6, 1.9, 2.4, '#bd452d');
    beacons.box(tx, 61.8, bridgeZ, 1.2, 1.2, 1.2, '#ff5c42');
  }
  // Catenary main suspension cables & vertical suspender ropes
  const cablePts = (x0, x1, y0, y1, sag, segs) => {
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs, u1 = (i + 1) / segs;
      const xa = x0 + (x1 - x0) * u0, xb = x0 + (x1 - x0) * u1;
      const ya = y0 + (y1 - y0) * u0 - Math.sin(u0 * PI) * sag;
      const yb = y0 + (y1 - y0) * u1 - Math.sin(u1 * PI) * sag;
      boxes.beam([xa, ya, bridgeZ], [xb, yb, bridgeZ], .42, .42, '#c84b31');
      if (i > 0 && i % 2 === 0 && ya > deckY + 1) boxes.beam([xa, deckY + .6, bridgeZ], [xa, ya, bridgeZ], .14, .14, '#d9785f');
    }
  };
  cablePts(startX - 10, towerXs[0], deckY + 1, 59, 10, 10);
  cablePts(towerXs[0], towerXs[1], 59, 59, 34, 18);
  cablePts(towerXs[1], startX + span + 10, 59, deckY + 1, 10, 10);

  // Bridge deck road lights
  for (let x = startX; x <= startX + span; x += 12) {
    wins.box(x, deckY + 1.4, bridgeZ + 3.1, .7, .7, .4, '#ffe2a6');
  }

  // Waterfront sailboats anchored in the cove
  const sailGeo = new THREE.ConeGeometry(2.2, 7.6, 3);
  const sailMat = new THREE.MeshLambertMaterial({ color: '#f6f3e8' });
  const boatCoords = [[-62, -158], [-28, -168], [16, -162], [48, -152], [78, -164], [96, -150], [-88, -172]];
  for (const [bx, bz] of boatCoords) {
    boxes.box(bx, .55, bz, 4.6, 1.0, 1.7, '#d9d3c5');
    boxes.box(bx, .15, bz, 4.2, .45, 1.6, '#264452');
  }
  addSails(g,sailGeo,sailMat,boatCoords,4.8,next);

  // Iconic Striped Waterfront Lighthouse on right-field breakwater
  const lx = 88, lz = -138;
  boxes.box(lx, 1.2, lz, 12, 2.4, 9, '#697273');
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.4, 15, 12), paintedMat);
  lhBase.position.set(lx, 9.5, lz);
  const lhBand = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 2.18, 4.2, 12), new THREE.MeshLambertMaterial({ color: '#cf4c38' }));
  lhBand.position.set(lx, 9.8, lz);
  const lhDome = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.6, 12), new THREE.MeshLambertMaterial({ color: '#263842' }));
  lhDome.position.set(lx, 19.6, lz);
  beacons.box(lx, 17.7, lz, 1.9, 1.6, 1.9, '#fff1b8');
  g.add(lhBase, lhBand, lhDome);

  // Warm Brick Wharf Warehouses along left-field shoreline
  for (let i = 0; i < 8; i++) {
    const wx = -142 + i * 18 + next(-2, 2), wz = -156 - next(0, 12);
    const wh = next(8, 15), ww = next(11, 15);
    boxes.box(wx, wh * .5, wz, ww, wh, 9, i % 2 ? '#9c5c46' : '#8a5544');
    boxes.box(wx, wh + .35, wz, ww + .5, .7, 9.4, '#c7a480');
    for (let px = -ww * .38; px <= ww * .38; px += 3.0) {
      wins.box(wx + px, wh * .65, wz + 4.6, 1.3, 2.0, .08, '#ffdca3');
    }
  }
  boxes.mount(g); wins.mount(g); beacons.mount(g);
  return g;
}

// Smooth continuous undulating mountain ridge ribbon (avoids pointy pyramid cones!)
function makeMountainRidge(parent, radius, baseH, amp, segs, colHex, seed, name) {
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = -PI * .70 + u * PI * 1.40;
    const wave = Math.sin(ang * 3.1 + seed) * .48
      + Math.sin(ang * 6.7 - seed * 1.4) * .28
      + Math.sin(ang * 13.3 + seed * .7) * .14
      + Math.cos(ang * 2.2 + seed * .5) * .22;
    const h = Math.max(8, baseH + wave * amp);
    const r = radius + Math.sin(ang * 5.0 + seed) * 14;
    const x = Math.sin(ang) * r, z = -32 - Math.cos(ang) * r * .88;
    pos.push(x, -2, z, x, h, z);
    if (i < segs) {
      const k = i * 2;
      idx.push(k, k + 2, k + 3, k, k + 3, k + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: colHex, side: THREE.DoubleSide }));
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

// 3. CANYON STADIUM — Southern California Rolling Hills, 62 Lush Palm Trees & Mid-Century Pavilions
function buildCanyonBackdrop(cube, paintedMat, foliageMat, neonMat) {
  const g = new THREE.Group();
  g.name = 'Canyon Stadium hills & palms';
  const rnd = rngFor(40819), next = (a, b) => a + (b - a) * rnd();
  const boxes = new Batch(cube, paintedMat, 'Canyon architecture');
  const palms = new Batch(cube, foliageMat, 'Palm fronds');
  const accents = new Batch(cube, neonMat, 'Canyon accents');

  // Sweeping multi-layered Southern California Elysian Park & San Gabriel mountain ridges
  makeMountainRidge(g, 248, 34, 21, 72, '#8b7075', 1.3, 'Far San Gabriel ridge');
  makeMountainRidge(g, 206, 22, 13, 64, '#a67b63', 4.1, 'Mid Canyon ridge');
  makeMountainRidge(g, 174, 13, 7, 56, '#798562', 7.2, 'Near chaparral foothills');

  // Iconic California Palm Tree Promenade ringing the outfield concourse!
  for (let i = 0; i < 62; i++) {
    const a = -PI * .52 + (i / 61) * PI * 1.04 + next(-.012, .012);
    const r = next(134, 162);
    const x = Math.sin(a) * r, z = -18 - Math.cos(a) * r * .90;
    const h = next(12.5, 21);
    const leanX = next(-1.6, 1.6), leanZ = next(-1.4, 1.4);
    const mid = [x + leanX * .38, h * .52, z + leanZ * .38];
    const top = [x + leanX, h, z + leanZ];
    boxes.beam([x, 0, z], mid, .48, .48, '#8a6b51');
    boxes.beam(mid, top, .34, .34, '#9e7d5f');
    // 8 lush arched palm fronds radiating from crown
    const frondCol = i % 3 === 0 ? '#4f8c44' : i % 3 === 1 ? '#649e4d' : '#407b40';
    for (let f = 0; f < 8; f++) {
      const fa = (f / 8) * PI * 2 + i * .4;
      const fx = top[0] + Math.cos(fa) * 3.3, fz = top[2] + Math.sin(fa) * 3.3;
      palms.beam(top, [fx, top[1] + .75, fz], .82, .16, frondCol);
      palms.beam([fx, top[1] + .75, fz], [top[0] + Math.cos(fa) * 5.4, top[1] - 1.25, top[2] + Math.sin(fa) * 5.4], .68, .13, frondCol);
    }
  }

  // Mid-Century Dodger-inspired Zigzag Wave Roofs in Left Outfield Pavilion (anchored cleanly)
  for (let k = 0; k < 5; k++) {
    const ang = -(.36 + k * .058);
    const r = fenceDistance(ang) + 14.5;
    const px = Math.sin(ang) * r, pz = -Math.cos(ang) * r;
    const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-px, -pz));
    boxes.box(px, 10.6, pz, 8.2, .55, 5.8, '#f4efe2', q);
    boxes.box(px, 5.2, pz, .55, 10.4, .55, '#dcd4c4', q);
    accents.box(px, 10.95, pz, 8.2, .20, .38, '#388cf0', q);
  }
  boxes.mount(g); palms.mount(g); accents.mount(g);
  return g;
}

// 4. SEOUL GRAND PARK — Han River, Iconic 123-Story Tapered Supertall Tower, Namsan Tower & Modern Skyline
function buildSeoulBackdrop(cube, paintedMat, windowMat, neonMat, waterUniforms) {
  const g = new THREE.Group();
  g.name = 'Seoul Grand Park skyline';
  const rnd = rngFor(50977), next = (a, b) => a + (b - a) * rnd();
  const boxes = new Batch(cube, paintedMat, 'Seoul towers');
  const wins = new Batch(cube, windowMat, 'Seoul tower windows');
  const neon = new Batch(cube, neonMat, 'Seoul neon rings');

  // Han River gleaming cleanly beyond the stadium riverside park
  makeWaterPlane(g, -264, 560, 220, .09, waterUniforms, 'Han River water');
  boxes.box(0, .52, -154, 350, 1.05, 2.4, '#a2adb5');

  // Iconic Lotte-style Tapered Glass Supertall Landmark (framed cleanly within center-right skyline)
  const sx = 50, sz = -222;
  const tiers = [
    [0, 18, 14.5, 13.5, '#7e9bb0'],
    [18, 37, 12.2, 11.4, '#8ba9be'],
    [37, 56, 9.8, 9.2, '#9ab7cb'],
    [56, 73, 7.2, 6.8, '#adc7d8'],
    [73, 86, 4.8, 4.6, '#c5dae8']
  ];
  for (const [y0, y1, w, d, col] of tiers) {
    boxes.box(sx, (y0 + y1) * .5, sz, w, y1 - y0, d, col);
    for (let py = y0 + 2.8; py < y1 - 1; py += 3.2) {
      wins.box(sx, py, sz + d * .5 + .08, w * .84, .88, .08, '#dff0ff');
    }
  }
  // Crown light bands & split lantern top (clearly visible in sky!)
  neon.box(sx, 86.6, sz, 5.2, 1.2, 5.0, '#7ef0ff');
  neon.box(sx, 73.2, sz, 7.6, .85, 7.2, '#ffcf6e');
  boxes.beam([sx - 1.2, 86, sz], [sx - .85, 93, sz], .68, .68, '#dce8f2');
  boxes.beam([sx + 1.2, 86, sz], [sx + .85, 93, sz], .68, .68, '#dce8f2');
  neon.box(sx, 93.4, sz, 1.0, 1.0, 1.0, '#a6f4ff');

  // Iconic Namsan Seoul Tower on left-center hillside
  const nx = -66, nz = -205;
  const hill = new THREE.Mesh(new THREE.ConeGeometry(42, 26, 8), new THREE.MeshLambertMaterial({ color: '#456b52' }));
  hill.position.set(nx, 12, nz);
  g.add(hill);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 34, 12), paintedMat);
  shaft.position.set(nx, 38, nz);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.4, 5.8, 14), new THREE.MeshLambertMaterial({ color: '#d8dfe6' }));
  pod.position.set(nx, 56, nz);
  const podRing = new THREE.Mesh(new THREE.TorusGeometry(4.9, .45, 8, 24), neonMat);
  podRing.rotation.x = PI / 2; podRing.position.set(nx, 56.2, nz);
  const podRingMat = new THREE.MeshBasicMaterial({ color: '#ff5268' });
  podRing.material = podRingMat;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(.22, .65, 16, 8), paintedMat);
  spire.position.set(nx, 66.5, nz);
  g.add(shaft, pod, podRing, spire);
  neon.box(nx, 75, nz, .9, .9, .9, '#ff5c72');

  // Modern Gangnam / Yeouido glass skyline along the riverfront
  const palette = ['#6c8396', '#7b92a3', '#5c7285', '#8fa3b0', '#607a8e'];
  for (let i = 0; i < 32; i++) {
    const x = -165 + i * 10.6 + next(-2.5, 2.5);
    if (Math.abs(x - sx) < 15 || Math.abs(x - nx) < 16) continue;
    const z = next(-228, -182), w = next(6, 13), d = next(6, 11), h = next(16, 48);
    boxes.box(x, h * .5, z, w, h, d, palette[i % palette.length]);
    if (i % 4 === 0) neon.box(x, h + .55, z, w * .92, .65, d * .92, i % 8 === 0 ? '#5ad8ff' : '#ff667a');
    for (let py = 4; py < h - 2; py += 4.2) {
      for (let px = -w * .36; px <= w * .36; px += 2.8) {
        if (rnd() > .32) wins.box(x + px, py, z + d * .5 + .06, 1.35, 1.5, .08, '#d9ecff');
      }
    }
  }

  // Cable-stayed Han River Bridge across center background
  boxes.box(-10, 9.5, -178, 170, 1.1, 4.4, '#8b9ba6');
  for (const bx of [-42, 22]) {
    boxes.beam([bx - 2.6, 0, -178], [bx, 29, -178], .85, .85, '#dbe4eb');
    boxes.beam([bx + 2.6, 0, -178], [bx, 29, -178], .85, .85, '#dbe4eb');
    for (let k = 1; k <= 5; k++) {
      boxes.beam([bx, 27 - k * 1.4, -178], [bx - k * 8.5, 10, -178], .14, .14, '#c7d5de');
      boxes.beam([bx, 27 - k * 1.4, -178], [bx + k * 8.5, 10, -178], .14, .14, '#c7d5de');
    }
  }
  boxes.mount(g); wins.mount(g); neon.mount(g);
  return g;
}

// 0B. HARBOR FIELD SEMI-REAL — Beveled PBR Red-Brick Boston Warehouses, Oxidized-Copper Civic Clock Tower,
//     Riveted Steel Arch Freight Bridge, Maritime Port Cranes & 4K Painted Boston Harbor Horizon!
function buildHarborSemiReal(cube, pbr, foliageMat, neonMat, horizonUniforms) {
  const g = new THREE.Group();
  g.name = 'Harbor Field semi-real waterfront';
  const rnd = rngFor(89441), next = (a, b) => a + (b - a) * rnd();
  const horizon = makeHorizonCylinder(g, parkAsset('horizon-harbor.webp'), horizonUniforms, 'Harbor Field WebP horizon', 274, 146, -14, 2.0);

  const brickB = new ArchMeshBuilder();
  const decoB = new ArchMeshBuilder();
  const steel = new Batch(cube, pbr.steelPBR, 'Harbor riveted steel structures');
  const beacons = new Batch(cube, neonMat, 'Harbor lights');
  const trees = new Batch(new THREE.IcosahedronGeometry(.5, 0), foliageMat, 'Harbor park trees');

  // Foreground Historic Red-Brick Port Warehouses (real mortar normal map + stone lintels + night loft glow)
  const brickTints = ['#e6d2c3', '#dcc4b3', '#d4bfb0', '#ebd7c7'];
  for (let i = 0; i < 12; i++) {
    const x = -130 + i * 24 + next(-3, 3);
    if (x > -24 && x < 26) continue; // Keep center sightline open to painted Boston harbor panorama
    const z = next(-172, -158), w = next(14, 20), d = next(8, 12), h = next(10, 17);
    brickB.block(x, h * .5, z, w, h, d, brickTints[i % brickTints.length], 11, 0.24, 0.56, rnd(), rnd());
    steel.box(x, h + .35, z, w + .5, .7, d + .5, '#c4b89f');
  }
  // Mid-Ground Brick & Granite Mill Buildings
  for (let i = 0; i < 10; i++) {
    const x = -148 + i * 32 + next(-4, 4);
    if (x > -34 && x < 34) continue;
    const z = next(-206, -184), w = next(13, 19), d = next(10, 14), h = next(18, 30);
    (i % 3 === 0 ? decoB : brickB).block(x, h * .5, z, w, h, d, i % 3 === 0 ? '#dcd4c8' : '#d8c0b0', 14, 0.34, 0.52, rnd(), rnd());
    steel.box(x, h + .4, z, w + .5, .8, d + .5, '#9ea398');
  }

  // Iconic Stepped Civic Clock Turret (beveled stone masonry + oxidized copper spire + glowing dial!)
  const tx = -54, tz = -182;
  decoB.block(tx, 10, tz, 12.2, 20, 10, '#dfd4c4', 12, 0.36, 0.62, .2, 0);
  decoB.block(tx, 24.5, tz, 7.6, 10, 6.8, '#e6dccb', 10, 0.28, 0.78, .4, .2);
  steel.box(tx, 29.8, tz, 8.2, .9, 7.4, '#cfc3ae');
  decoB.block(tx, 33.2, tz, 5.8, 6.4, 5.4, '#e0d3be', 9, 0.22, 0.85, .1, .3);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(4.3, 8.2, 4), new THREE.MeshStandardMaterial({ color: '#587c72', roughness: .52, metalness: .44 }));
  spire.rotation.y = PI * .25; spire.position.set(tx, 40.4, tz); g.add(spire);
  steel.beam([tx, 43.2, tz], [tx, 47.4, tz], .16, .16, '#9ba394');
  // Glowing Vintage Clock Dial
  const face = document.createElement('canvas'); face.width = 128; face.height = 128; const ck = face.getContext('2d');
  ck.fillStyle = '#f5e4bc'; ck.beginPath(); ck.arc(64, 64, 54, 0, 2 * PI); ck.fill();
  ck.strokeStyle = '#3d3930'; ck.lineWidth = 7; ck.stroke();
  for (let tick = 0; tick < 12; tick++) { const r = tick * PI / 6; ck.beginPath(); ck.moveTo(64 + 42 * Math.sin(r), 64 - 42 * Math.cos(r)); ck.lineTo(64 + 48 * Math.sin(r), 64 - 48 * Math.cos(r)); ck.stroke(); }
  ck.lineWidth = 6; ck.beginPath(); ck.moveTo(44, 51); ck.lineTo(64, 65); ck.lineTo(76, 32); ck.stroke();
  const ckTex = new THREE.CanvasTexture(face); ckTex.colorSpace = THREE.SRGBColorSpace;
  const ckMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: ckTex, transparent: true, alphaTest: .15, toneMapped: false }));
  ckMesh.position.set(tx, 33.4, tz + 2.82); g.add(ckMesh);

  // Riveted Steel Freight Tied-Arch Railway Bridge on Right Field
  const bridgeZ = -174, startX = 56, span = 68;
  steel.box(startX + span * .5, 11.4, bridgeZ, span + 10, 1.0, 3.8, '#5f7a76');
  for (let side = -1; side <= 1; side += 2) {
    const z = bridgeZ + side * 1.5;
    for (let i = 0; i < 12; i++) {
      const a = i / 12, b = (i + 1) / 12, ya = 11.6 + Math.sin(PI * a) * 13.5, yb = 11.6 + Math.sin(PI * b) * 13.5;
      steel.beam([startX + a * span, ya, z], [startX + b * span, yb, z], .56, .50, '#62837f');
      if (i > 0) steel.beam([startX + a * span, 11.6, z], [startX + a * span, ya, z], .18, .18, '#6f8a85');
      if (i % 3 === 0) steel.beam([startX + a * span, ya, z], [startX + b * span, yb, bridgeZ - side * 1.5], .14, .14, '#7d948a');
    }
  }
  // Two Maritime Quay Cranes on Left Field
  for (const [x, z, h] of [[-102, -166, 30], [-74, -184, 27]]) {
    for (const s of [-1, 1]) steel.beam([x + s * 3.1, 0, z], [x + s * 1.45, h, z], .64, .64, '#a66b52');
    steel.beam([x - 7, h, z], [x + 16, h + 1.8, z], .58, .76, '#bd815a');
    steel.beam([x - 3, h + 3.8, z], [x + 16, h + 1.8, z], .30, .34, '#c48f68');
    steel.beam([x - 3, h + 3.8, z], [x - 8, h, z], .26, .30, '#b57b60');
    steel.box(x - 4, h - .95, z, 2.8, 2.8, 2.5, '#b38062');
    beacons.box(x + 16, h + 2.3, z, .6, .6, .6, '#ff594a');
  }
  // Elevated Municipal Water Tank
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.1, 6.6, 14), pbr.steelPBR);
  tank.position.set(42, 20, -175); g.add(tank);
  const tankCap = new THREE.Mesh(new THREE.ConeGeometry(4.75, 2.2, 14), new THREE.MeshStandardMaterial({ color: '#58746c', roughness: .52, metalness: .42 }));
  tankCap.position.set(42, 24.4, -175); g.add(tankCap);
  for (const ax of [-1, 1]) for (const az of [-1, 1]) steel.beam([42 + ax * 3, 0, -175 + az * 3], [42 + ax * 2.7, 17.4, -175 + az * 2.7], .45, .45, '#5f6b64');

  // Keep left/right framing clean so the painted 4K Boston harbor trees, cranes, and seawall shine without faceted 3D blobs!
  const bMesh = new THREE.Mesh(brickB.finish(), pbr.brickWallMat); bMesh.name = 'Harbor PBR brick warehouses'; g.add(bMesh);
  const dMesh = new THREE.Mesh(decoB.finish(), pbr.decoStoneMat); dMesh.name = 'Harbor PBR stone clock tower'; g.add(dMesh);
  steel.mount(g); beacons.mount(g);
  return { group: g, ready: horizon.ready };
}

// 2B. GOLDEN BAY PARK SEMI-REAL — Shimmering Pacific Bay Water, Riveted PBR International-Orange
//     Golden Gate Suspension Bridge, Red-Brick Embarcadero Wharves, Striped Lighthouse & 4K Bay Panorama!
function buildBaySemiReal(cube, pbr, neonMat, waterUniforms, horizonUniforms) {
  const g = new THREE.Group();
  g.name = 'Golden Bay semi-real waterfront';
  const rnd = rngFor(30491), next = (a, b) => a + (b - a) * rnd();
  const horizon = makeHorizonCylinder(g, parkAsset('horizon-bay.webp'), horizonUniforms, 'Golden Bay WebP horizon', 274, 144, -14, 2.0);

  // Shimmering Pacific Bay Water & Granite Promenade Seawall
  makeWaterPlane(g, -264, 560, 224, .09, waterUniforms, 'Golden Bay semi-real water');
  const brickB = new ArchMeshBuilder();
  const steel = new Batch(cube, pbr.steelPBR, 'Golden Bay PBR steel bridge');
  const beacons = new Batch(cube, neonMat, 'Golden Bay lights & lighthouse beam');
  steel.box(0, .58, -152, 340, 1.2, 2.4, '#b5a68e');
  steel.box(0, 1.32, -151.3, 340, .30, .48, '#d9ccb4');

  // Grand Riveted PBR International-Orange Suspension Bridge spanning the Bay
  const bridgeZ = -214, startX = -118, span = 256, deckY = 18.2;
  steel.box(startX + span * .5, deckY, bridgeZ, span + 34, 1.8, 6.4, '#bf462d');
  steel.box(startX + span * .5, deckY - 1.1, bridgeZ, span + 34, .65, 5.4, '#8f3422');
  const towerXs = [startX + span * .28, startX + span * .72];
  for (const tx of towerXs) {
    for (const s of [-1, 1]) {
      // Art-Deco stepped tower legs with steel rivets & vertical bevel highlight
      steel.box(tx + s * 4.0, 22, bridgeZ, 2.8, 44, 3.2, '#cc4b30');
      steel.box(tx + s * 3.8, 48, bridgeZ, 2.2, 22, 2.5, '#d65539');
      steel.box(tx + s * 3.6, 60, bridgeZ, 1.6, 9, 1.9, '#de6246');
    }
    for (const cy of [12, 26, 40, 53, 62.5]) steel.box(tx, cy, bridgeZ, 10.2, 2.1, 2.7, '#bd4229');
    beacons.box(tx, 65.2, bridgeZ, 1.25, 1.25, 1.25, '#ff5a42');
  }
  const cablePts = (x0, x1, y0, y1, sag, segs) => {
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs, u1 = (i + 1) / segs;
      const xa = x0 + (x1 - x0) * u0, xb = x0 + (x1 - x0) * u1;
      const ya = y0 + (y1 - y0) * u0 - Math.sin(u0 * PI) * sag;
      const yb = y0 + (y1 - y0) * u1 - Math.sin(u1 * PI) * sag;
      steel.beam([xa, ya, bridgeZ], [xb, yb, bridgeZ], .48, .48, '#cf4d33');
      if (i > 0 && i % 2 === 0 && ya > deckY + 1) steel.beam([xa, deckY + .8, bridgeZ], [xa, ya, bridgeZ], .15, .15, '#dd7b62');
    }
  };
  cablePts(startX - 12, towerXs[0], deckY + 1, 63, 10, 10);
  cablePts(towerXs[0], towerXs[1], 63, 63, 36, 18);
  cablePts(towerXs[1], startX + span + 12, 63, deckY + 1, 10, 10);
  for (let x = startX; x <= startX + span; x += 14) beacons.box(x, deckY + 1.5, bridgeZ + 3.2, .7, .7, .4, '#ffe1a1');

  // Waterfront Sailboats on the Cove
  const sailGeo = new THREE.ConeGeometry(2.3, 8.2, 3);
  const sailMat = new THREE.MeshStandardMaterial({ color: '#f7f4ea', roughness: .72, metalness: 0 });
  const boatCoords = [[-58, -162], [-22, -172], [18, -164], [52, -158], [80, -168], [-86, -174]];
  for (const [bx, bz] of boatCoords) {
    steel.box(bx, .62, bz, 4.8, 1.0, 1.8, '#e3ddd0');
    steel.box(bx, .20, bz, 4.4, .45, 1.7, '#223e4d');
  }
  addSails(g,sailGeo,sailMat,boatCoords,5.1,next);

  // Striped Coastal Lighthouse on Right-Field Breakwater
  const lx = 88, lz = -139;
  steel.box(lx, 1.3, lz, 13, 2.6, 9.5, '#687375');
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.45, 15.5, 14), pbr.steelPBR); lhBase.position.set(lx, 9.8, lz);
  const lhBand = new THREE.Mesh(new THREE.CylinderGeometry(1.96, 2.22, 4.4, 14), new THREE.MeshStandardMaterial({ color: '#cf4834', roughness: .54, metalness: .12 })); lhBand.position.set(lx, 10.1, lz);
  const lhDome = new THREE.Mesh(new THREE.ConeGeometry(2.25, 2.7, 14), new THREE.MeshStandardMaterial({ color: '#22343e', roughness: .42, metalness: .55 })); lhDome.position.set(lx, 20.1, lz);
  beacons.box(lx, 18.2, lz, 2.0, 1.6, 2.0, '#fff2ba');
  g.add(lhBase, lhBand, lhDome);

  // Historic Embarcadero Red-Brick Pier Warehouses (Left Shoreline)
  for (let i = 0; i < 6; i++) {
    const wx = -138 + i * 21 + next(-2, 2), wz = -156 - next(0, 10);
    const wh = next(9, 15), ww = next(13, 17);
    brickB.block(wx, wh * .5, wz, ww, wh, 9.5, i % 2 ? '#e3c8b8' : '#d6bcac', 10, 0.24, 0.58, rnd(), rnd());
    steel.box(wx, wh + .35, wz, ww + .5, .7, 10.0, '#c8ab87');
  }

  const bMesh = new THREE.Mesh(brickB.finish(), pbr.brickWallMat); bMesh.name = 'Bay PBR brick wharves'; g.add(bMesh);
  steel.mount(g); beacons.mount(g);
  return { group: g, ready: horizon.ready };
}

// 3B. CANYON STADIUM SEMI-REAL — 4K Painted San Gabriel Mountains & Elysian Park Panorama +
//     Lush California Fan Palm Promenade & Anchored Mid-Century Dodger Wave Pavilions!
function buildCanyonSemiReal(cube, pbr, foliageMat, neonMat, horizonUniforms) {
  const g = new THREE.Group();
  g.name = 'Canyon Stadium semi-real hills & palms';
  const rnd = rngFor(40819), next = (a, b) => a + (b - a) * rnd();
  const horizon = makeHorizonCylinder(g, parkAsset('horizon-canyon.webp'), horizonUniforms, 'Canyon Stadium WebP horizon', 274, 152, -16, 2.0);

  const steel = new Batch(cube, pbr.steelPBR, 'Canyon mid-century pavilions & trunks');
  const palms = new Batch(cube, foliageMat, 'California palm fronds');
  const accents = new Batch(cube, neonMat, 'Canyon pavilion accents');

  // Subtle low textured chaparral embankment grounding the stadium base into the 4K mountain panorama
  makeMountainRidge(g, 178, 11, 5.5, 48, '#6e7b5a', 7.2, 'Near Elysian chaparral berm');

  // Curated Flanking California Palm Promenade (framing left & right concourses while leaving center Elysian Park & San Gabriel vista open!)
  for (let i = 0; i < 28; i++) {
    const a = -PI * .52 + (i / 27) * PI * 1.04 + next(-.01, .01);
    if (Math.abs(a) < 0.25) continue;
    const r = next(136, 158);
    const x = Math.sin(a) * r, z = -18 - Math.cos(a) * r * .90;
    const h = next(13.5, 21);
    const leanX = next(-1.6, 1.6), leanZ = next(-1.3, 1.3);
    const mid = [x + leanX * .38, h * .52, z + leanZ * .38];
    const top = [x + leanX, h, z + leanZ];
    steel.beam([x, 0, z], mid, .46, .46, '#8c6d52');
    steel.beam(mid, top, .32, .32, '#a28162');
    const frondCol = i % 3 === 0 ? '#4e8d44' : i % 3 === 1 ? '#64a14d' : '#3d793e';
    for (let f = 0; f < 6; f++) {
      const fa = (f / 6) * PI * 2 + i * .45;
      const fx = top[0] + Math.cos(fa) * 3.1, fz = top[2] + Math.sin(fa) * 3.1;
      palms.beam(top, [fx, top[1] + .75, fz], .78, .15, frondCol);
      palms.beam([fx, top[1] + .75, fz], [top[0] + Math.cos(fa) * 5.0, top[1] - 1.15, top[2] + Math.sin(fa) * 5.0], .64, .12, frondCol);
    }
  }

  // Anchored Mid-Century Dodger-inspired Zigzag Wave Roof Pavilion (Left Outfield)
  for (let k = 0; k < 5; k++) {
    const ang = -(.35 + k * .058);
    const r = fenceDistance(ang) + 14.5;
    const px = Math.sin(ang) * r, pz = -Math.cos(ang) * r;
    const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-px, -pz));
    steel.box(px, 10.8, pz, 8.4, .55, 6.0, '#f5f0e3', q);
    steel.box(px, 5.3, pz, .58, 10.6, .58, '#d4ccbc', q);
    accents.box(px, 11.15, pz, 8.4, .22, .40, '#368cf2', q);
  }
  steel.mount(g); palms.mount(g); accents.mount(g);
  return { group: g, ready: horizon.ready };
}

// 4B. SEOUL GRAND PARK SEMI-REAL — Animated Han River, Beveled Reflective Glass 123-Story Supertall Tower,
//     Namsan Seoul Tower, Gangnam/Yeouido PBR Glass Skyline, Cable-Stayed Bridge & 4K Bukhansan/Seoul Panorama!
function buildSeoulSemiReal(cube, pbr, neonMat, waterUniforms, horizonUniforms) {
  const g = new THREE.Group();
  g.name = 'Seoul Grand Park semi-real skyline';
  const rnd = rngFor(50977), next = (a, b) => a + (b - a) * rnd();
  const horizon = makeHorizonCylinder(g, parkAsset('horizon-seoul.webp'), horizonUniforms, 'Seoul Grand Park WebP horizon', 274, 150, -14, 2.0);

  // Gleaming Animated Han River & Riverside Embankment
  makeWaterPlane(g, -264, 560, 220, .09, waterUniforms, 'Han River semi-real water');
  const glassB = new ArchMeshBuilder();
  const decoB = new ArchMeshBuilder();
  const steel = new Batch(cube, pbr.steelPBR, 'Seoul steel towers & Han River bridge');
  const neon = new Batch(cube, neonMat, 'Seoul illuminated crowns & beacons');
  steel.box(0, .54, -154, 350, 1.1, 2.5, '#9eaab2');

  // Curated Flanking Reflective Gangnam / Yeouido PBR Glass & Limestone High-Rises
  // (Center vista kept cleanly open so the painted 4K Bukhansan, Lotte World Tower, Namsan Tower & Han River panorama shines with zero double-tower clash!)
  const seoulTowers = [
    [-148, -194, 15, 13, 38, true], [-126, -204, 16, 14, 52, false], [-104, -190, 14, 12, 34, true],
    [88, -200, 16, 14, 52, true], [112, -192, 14, 12, 40, false],
    [134, -204, 17, 14, 58, true], [156, -192, 14, 12, 36, false]
  ];
  seoulTowers.forEach(([x, z, w, d, h, isGlass], i) => {
    const tgt = isGlass ? glassB : decoB;
    tgt.block(x, h * .5, z, w, h, d, isGlass ? '#cde0ee' : '#dde4ec', 19, 0.38, 0.54, rnd(), rnd());
    steel.box(x, h + .4, z, w + .45, .8, d + .45, '#8a9eab');
    if (i % 2 === 0) neon.box(x, h + .95, z, w * .88, .55, d * .88, i % 4 === 0 ? '#5ad8ff' : '#ff667a');
  });

  // Sleek PBR Steel Cable-Stayed Han River Bridge framing foreground riverside
  steel.box(-10, 9.6, -176, 176, 1.2, 4.6, '#879aa6');
  for (const bx of [-44, 24]) {
    steel.beam([bx - 2.6, 0, -176], [bx, 28, -176], .86, .86, '#dfe8ef');
    steel.beam([bx + 2.6, 0, -176], [bx, 28, -176], .86, .86, '#dfe8ef');
    neon.box(bx, 28.6, -176, .85, .85, .85, '#7de6ff');
    for (let k = 1; k <= 5; k++) {
      steel.beam([bx, 26 - k * 1.4, -176], [bx - k * 8.6, 10.2, -176], .14, .14, '#c7d5de');
      steel.beam([bx, 26 - k * 1.4, -176], [bx + k * 8.6, 10.2, -176], .14, .14, '#c7d5de');
    }
  }

  const gMesh = new THREE.Mesh(glassB.finish(), pbr.glassTowerMat); gMesh.name = 'Seoul PBR glass towers'; g.add(gMesh);
  const dMesh = new THREE.Mesh(decoB.finish(), pbr.decoStoneMat); dMesh.name = 'Seoul PBR stone towers'; g.add(dMesh);
  steel.mount(g); neon.mount(g);
  return { group: g, ready: horizon.ready };
}

export function createThemeBackdrops(parent, { buildHarborFlat, paintedMat, windowMat, foliageMat, ring, pbr, prepare }) {
  const cube = new THREE.BoxGeometry();
  const neonMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const waterUniforms = {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uSunset: { value: 0 },
    uOvercast: { value: 0 },
    uRain: { value: 0 }
  };
  const horizonUniforms = {
    uNight: { value: 0 },
    uSunset: { value: 0 },
    uOvercast: { value: 0 },
    uRain: { value: 0 },
    uFogCol: { value: new THREE.Color('#acc2ba') }
  };

  const groupsFlat = {
    harbor: buildHarborFlat,
    metro: () => buildMetroBackdrop(cube, paintedMat, windowMat, neonMat, ring),
    bay: () => buildBayBackdrop(cube, paintedMat, windowMat, neonMat, waterUniforms),
    canyon: () => buildCanyonBackdrop(cube, paintedMat, foliageMat, neonMat),
    seoul: () => buildSeoulBackdrop(cube, paintedMat, windowMat, neonMat, waterUniforms)
  };
  const groupsSemi = {
    harbor: () => buildHarborSemiReal(cube, pbr, foliageMat, neonMat, horizonUniforms),
    metro: () => buildMetroSemiReal(cube, pbr, neonMat, horizonUniforms),
    bay: () => buildBaySemiReal(cube, pbr, neonMat, waterUniforms, horizonUniforms),
    canyon: () => buildCanyonSemiReal(cube, pbr, foliageMat, neonMat, horizonUniforms),
    seoul: () => buildSeoulSemiReal(cube, pbr, neonMat, waterUniforms, horizonUniforms)
  };
  const shared = new Set([cube, paintedMat, windowMat, foliageMat, neonMat, ...Object.values(pbr || {})]);
  let active, previous, loading, requested;
  function dispose(entry) {
    const resources=new Set();
    entry.group.traverse(object=>{
      if(object.isInstancedMesh)object.dispose();
      if(object.geometry&&!shared.has(object.geometry))resources.add(object.geometry);
      const material=object.material;
      if(!material||shared.has(material))return;
      resources.add(material);
      if(material.map)resources.add(material.map);
      if(material.uniforms?.uMap?.value)resources.add(material.uniforms.uMap.value);
    });
    for(const resource of resources)resource.dispose();
  }
  function commit(entry, request) {
    if(active!==entry){
      if(active)parent.remove(active.group);
      previous=active;
      active=entry;
      parent.add(active.group);
    }
    request.apply();
    request.resolve(true);
  }
  function showRequested() {
    const request=requested;
    if(request.key===active?.key)return commit(active,request);
    if(request.key===previous?.key)return commit(previous,request);
    if(loading)return;
    // Leave room for the incoming theme while the current skyline stays live.
    if(previous){dispose(previous);previous=null;}
    const {id,key,mode}=request;
    const built=mode==='flat'?{group:groupsFlat[id](cube),ready:true}:groupsSemi[id]();
    const entry={key,group:built.group};
    loading=entry;
    Promise.resolve(built.ready).then(async ok=>{
      if(ok&&requested===request&&prepare)await prepare(entry.group);
      return ok;
    }).catch(()=>false).then(ok=>{
      loading=null;
      if(ok&&requested===request)commit(entry,request);
      else{
        dispose(entry);
        if(requested===request){requested=null;request.resolve(false);}
        else showRequested();
      }
    });
  }
  function select(id,mode,apply) {
    const key=id+'/'+mode;
    if(requested?.key===key)return requested.promise;
    requested?.resolve(false);
    let resolve;
    const promise=new Promise(done=>{resolve=done;});
    requested={id,mode,key,apply,promise,resolve};
    showRequested();
    return promise;
  }
  function setAtmosphere(preset) {
    waterUniforms.uNight.value = preset.nightMix;
    waterUniforms.uSunset.value = preset.sunsetMix;
    waterUniforms.uOvercast.value = preset.overcastMix;
    waterUniforms.uRain.value = preset.rainAmount;
    horizonUniforms.uNight.value = preset.nightMix;
    horizonUniforms.uSunset.value = preset.sunsetMix;
    horizonUniforms.uOvercast.value = preset.overcastMix;
    horizonUniforms.uRain.value = preset.rainAmount;
    horizonUniforms.uFogCol.value.set(preset.fogColor);
    const glow = 0.72 + preset.nightMix * 0.95 + preset.sunsetMix * 0.45;
    neonMat.color.setScalar(glow);
  }
  function update(time) {
    waterUniforms.uTime.value = time;
  }
  return { select, setAtmosphere, update };
}
