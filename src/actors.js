import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makePitchSample, samplePitch, sampleStretchPitch, PITCH_DURATION, PITCH_RELEASE,
  PITCH_STRETCH_DURATION, PITCH_STRETCH_RELEASE } from './pitch-motion.js';
import { appearanceDefaults, installPlayerModel, playerLook, uniformPalette } from './player-model.js';
import { createFieldMotion, FIELD_THROW_RELEASE } from './field-poses.js';
import { batPalm } from './physics.js';
import { fingerPoses, installThrowingHand } from './throwing-hand.js';

const PI = Math.PI;
const TAU = PI * 2;
const BAT_END = .84;
const Y_UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
// Every kit uses one skinned draw, with distinct physical finishes on its parts.
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true });
cloth.onBeforeCompile = shader => {
  shader.vertexShader = 'attribute vec2 kitSurface; varying vec2 vKitSurface;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKitSurface = kitSurface;');
  shader.fragmentShader = 'varying vec2 vKitSurface;\n' + shader.fragmentShader
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vKitSurface.x;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = vKitSurface.y;');
};
cloth.customProgramCacheKey = () => 'baseball-kit-finish-1';
const skinTones = [
  ['#b67b59', '#8c563e', '#302627'], ['#9f684b', '#774936', '#252027'],
  ['#d59a71', '#a66c4e', '#43302b'], ['#a86642', '#79472f', '#2b2220'],
  ['#d8a180', '#af775e', '#45322e'], ['#87563e', '#633e32', '#252025'],
];
const uniforms = {
  home: { shirt: '#15525a', shade: '#153f49', trim: '#f6c78a', edge: '#c27746', pants: '#ede7d5', fold: '#d5cfba', cap: '#15454c', mark: '#f5d49e', sock: '#244d53' },
  away: { shirt: '#e2e6dd', shade: '#9faeac', trim: '#253d4b', edge: '#aa583e', pants: '#c6cfca', fold: '#aebcb8', cap: '#263945', mark: '#e7a46e', sock: '#334653' },
};
const sharedShapes = {
  oval: new THREE.SphereGeometry(1, 8, 6),
  round: new THREE.SphereGeometry(1, 7, 5),
  distant: new THREE.SphereGeometry(1, 6, 4),
  pipe: new THREE.CylinderGeometry(1, 1, 1, 6),
};

function v(x, y, z) { return new THREE.Vector3(x, y, z); }

// Wrap a set of elliptical cross-sections in quads. Rows contain height,
// half-width, half-depth and an optional offset toward the face.
function profile(rows, sides = 12) {
  const points = [], indices = [];
  for (const [y, rx, rz, dz = 0] of rows) {
    for (let i = 0; i < sides; i++) {
      const a = TAU * i / sides;
      points.push(rx * Math.sin(a), y, dz + rz * Math.cos(a));
    }
  }
  for (let j = 1; j < rows.length; j++) {
    for (let i = 0; i < sides; i++) {
      const a = (j - 1) * sides + i, b = (j - 1) * sides + (i + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    indices.push(0, i + 1, i);
    const a = (rows.length - 1) * sides;
    indices.push(a, a + i, a + i + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// The athlete is one skinned draw. Rigid weights preserve the ink-like folds
// on a uniform, and moving joints overlap just like the layers of the kit.
class Form {
  constructor(bones = null) {
    this.bones = bones;
    this.points = []; this.normals = []; this.colors = [];
    this.indices = []; this.joints = []; this.weights = []; this.finishes = [];
    this.surface(.9);
    this.scratchP = new THREE.Vector3(); this.scratchN = new THREE.Vector3();
    this.scratchC = new THREE.Color();
  }
  surface(roughness, metalness = 0) {
    this.rough = Math.round(255 * roughness);
    this.metal = Math.round(255 * metalness);
  }
  add(bone, shape, color, position = [0, 0, 0], scale = [1, 1, 1], rotation = null) {
    const quaternion = rotation?.isQuaternion ? rotation : new THREE.Quaternion();
    if (Array.isArray(rotation)) quaternion.setFromEuler(new THREE.Euler(...rotation));
    const matrix = new THREE.Matrix4().compose(v(...position), quaternion, v(...scale));
    if (this.bones) matrix.premultiply(this.bones[bone].matrixWorld);
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const rgb = this.scratchC.set(color);
    const p = shape.getAttribute('position'), n = shape.getAttribute('normal');
    const offset = this.points.length / 3;
    for (let i = 0; i < p.count; i++) {
      const pos = this.scratchP.fromBufferAttribute(p, i).applyMatrix4(matrix);
      const norm = this.scratchN.fromBufferAttribute(n, i).applyNormalMatrix(normalMatrix);
      this.points.push(pos.x, pos.y, pos.z); this.normals.push(norm.x, norm.y, norm.z);
      this.colors.push(rgb.r, rgb.g, rgb.b);
      this.finishes.push(this.rough, this.metal);
      if (this.bones) { this.joints.push(bone, 0, 0, 0); this.weights.push(1, 0, 0, 0); }
    }
    if (shape.index) {
      for (const index of shape.index.array) this.indices.push(index + offset);
    } else {
      for (let i = 0; i < p.count; i++) this.indices.push(i + offset);
    }
  }
  oval(b, pos, scale, color, rotation, fine = false) {
    this.add(b, fine ? sharedShapes.oval : sharedShapes.round, color, pos, scale, rotation);
  }
  shell(b, rows, color, pos, sides = 10) {
    const geometry = profile(rows, sides);
    this.add(b, geometry, color, pos);
    geometry.dispose();
  }
  rod(b, start, end, radius, color, depthRadius = radius) {
    const a = v(...start), d = v(...end).sub(a), length = d.length();
    if (length < .000001) return;
    const q = new THREE.Quaternion().setFromUnitVectors(Y_UP, d.normalize());
    const mid = a.addScaledVector(d, length * .5).toArray();
    this.add(b, sharedShapes.pipe, color, mid, [radius, length, depthRadius], q);
  }
  path(b, points, radius, color) {
    for (let i = 1; i < points.length; i++) this.rod(b, points[i - 1], points[i], radius, color);
  }
  finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute('kitSurface', new THREE.Uint8BufferAttribute(this.finishes, 2, true));
    geo.setIndex(this.indices);
    if (this.bones) {
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.joints, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weights, 4));
    }
    geo.computeBoundingSphere();
    return geo;
  }
}

let batGeometry;
export function createBat() {
  if (!batGeometry) {
    const f = new Form();
    f.surface(.30);
    const rows = [
      [-.051,.009],[-.050,.0208],[-.045,.0246],[-.038,.0242],[-.033,.019],[-.027,.0141],
      [.028,.0129],[.145,.0126],[.230,.0133],[.316,.0151],[.405,.0182],[.505,.0237],
      [.623,.0307],[.690,.0328],[.801,.033],[.826,.0319],[.835,.0285],[BAT_END,.022],
    ];
    const body = profile(rows.map(([h,r]) => [h,r,r]), 18);
    f.add(0, body, '#d69c62');
    const p = body.getAttribute('position');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const angle = Math.atan2(p.getX(i), p.getZ(i));
      const y = p.getY(i);
      const grain = .6*Math.sin(angle*8 + y*2.1) + .4*Math.sin(angle*3 - y*2.9);
      // Pro MLB two-tone finish: warm natural maple handle blending smoothly into glossy dark walnut barrel
      const barrelMix = THREE.MathUtils.smoothstep(y, .445, .515);
      c.set('#e5b27c').lerp(new THREE.Color('#6a3b24'), barrelMix).multiplyScalar(.94 + .12*grain);
      f.colors.splice(i*3, 3, c.r, c.g, c.b);
      f.finishes[i*2] = Math.round(255*(.22 + .04*grain));
    }
    body.dispose();
    f.surface(.84);
    f.shell(0,[[-.028,.0148,.0148],[.014,.0146,.0146],[.154,.0136,.0136]],'#253238',undefined,16);
    for (let i = 0; i < 11; i++) {
      const h=-.018+i*.0154, r=.0147-i*.00009;
      f.shell(0,[[h,r,r],[h+.002,r,r]],'#46575c',undefined,16);
    }
    f.surface(.22, .68);
    for (const [h,r,w,color] of [[.162,.0139,.007,'#f2c567'],[.466,.0219,.007,'#f5ca6e'],[.478,.0225,.011,'#184a50']]) {
      f.shell(0,[[h,r,r],[h+w,r+.0004,r+.0004]],color,undefined,18);
    }
    f.surface(.28);
    f.shell(0,[[.834,.0282,.0282],[BAT_END,.0223,.0223]],'#522d1c',undefined,18);
    for (const s of [-1,1]) {
      f.path(0,[[0,.603,s*.0299],[-.007,.622,s*.0301],[0,.639,s*.0313],[.007,.622,s*.0301],[0,.603,s*.0299]],.0012,'#f2cb72');
    }
    batGeometry = f.finish();
  }
  const group = new THREE.Group(); group.name = 'Maple bat';
  const bat = new THREE.Mesh(batGeometry, cloth);
  bat.castShadow = true; bat.receiveShadow = true; group.add(bat);
  return group;
}

let ballMaterial, ballGeometry;
function ballCover() {
  const cv = document.createElement('canvas');
  cv.width = 768; cv.height = 384;
  const ctx = cv.getContext('2d');
  const relief = document.createElement('canvas');
  relief.width=cv.width; relief.height=cv.height;
  const height=relief.getContext('2d');
  height.fillStyle='#888';height.fillRect(0,0,relief.width,relief.height);
  ctx.fillStyle = '#fbf6e4'; ctx.fillRect(0, 0, cv.width, cv.height);
  let state = 175;
  const random = () => ((state = (Math.imul(1664525,state)+1013904223) >>> 0) / 4294967296);
  for (let i=0; i<9000; i++) {
    ctx.fillStyle = random() > .5 ? 'rgba(96,81,61,.10)' : 'rgba(255,255,254,.24)';
    const x=random()*cv.width,y=random()*cv.height;
    ctx.fillRect(x,y,1.3,1.1);
    height.fillStyle=i%2?'#a4a4a4':'#707070';height.fillRect(x,y,1.3,1.1);
  }
  function point(t) {
    return [cv.width*(t/TAU + .083*Math.sin(2*t)), cv.height*(.5-.30*Math.cos(2*t))];
  }
  ctx.lineJoin='round'; ctx.lineCap='round';
  function track(color,width,brush=ctx) {
    brush.strokeStyle=color; brush.lineWidth=width; brush.beginPath();
    for (let i=-2;i<=258;i++) {
      const [x,y]=point(i/256*TAU);
      if (i===-2) brush.moveTo(x,y); else brush.lineTo(x,y);
    }
    brush.stroke();
  }
  // A soft red bed under the stitches survives the mip chain, so the seams still
  // tint the spinning ball at sixty feet instead of averaging to plain white.
  track('rgba(198,58,46,.13)',6); track('#dbc9ad',3.2); track('#b69176',.9);
  height.lineCap='round'; track('#414141',3,height);
  for (let i=-1;i<=108;i++) {
    const t=i/108*TAU;
    const [x,y]=point(t), [nx,ny]=point(t+.001);
    const d=Math.hypot(nx-x,ny-y), dx=(nx-x)/d, dy=(ny-y)/d;
    for (const sign of [-1,1]) {
      for (const brush of [ctx,height]) {
        brush.beginPath(); brush.strokeStyle=brush===ctx?'#c42824':'#efefef'; brush.lineWidth=brush===ctx?2.5:2.1;
        brush.moveTo(x-dx*1.7-sign*dy*1.4,y-dy*1.7+sign*dx*1.4);
        brush.lineTo(x+dx*1.5-sign*dy*4.4,y+dy*1.5+sign*dx*4.4); brush.stroke();
      }
    }
  }
  const texture=new THREE.CanvasTexture(cv);
  texture.colorSpace=THREE.SRGBColorSpace; texture.wrapS=THREE.RepeatWrapping;
  texture.anisotropy=4;
  const bumpMap=new THREE.CanvasTexture(relief);bumpMap.wrapS=THREE.RepeatWrapping;bumpMap.anisotropy=4;
  return {map:texture,bumpMap};
}
export function createBaseball() {
  if (!ballMaterial) {
    ballMaterial=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.56,bumpScale:.0011,
      ...(typeof document==='undefined'?{}:ballCover())});
    ballGeometry=new THREE.SphereGeometry(.0366,32,22);
  }
  const ball=new THREE.Mesh(ballGeometry,ballMaterial);
  ball.name='Stitched baseball'; ball.castShadow=true;
  return ball;
}

// Transport an oval cross section along the finger, tapering at the fingertip.
// The two throwing-hand poses use identical topology for the release morph.
function formedFinger(form,points,radius,color,reference,bone=0) {
  const path=new THREE.CatmullRomCurve3(points.map(p=>v(...p)));
  const vertices=[],indices=[],segments=10,sides=8;
  const previous=path.getTangent(0),n=reference.clone().addScaledVector(previous,-reference.dot(previous)).normalize();
  const b=v(),q=new THREE.Quaternion(),axis=v(),center=v(),point=v();
  for(let row=0;row<=segments;row++){
    const t=row/segments,along=Math.min(t/.88,1);
    path.getPoint(along,center);path.getTangent(along,axis);
    n.applyQuaternion(q.setFromUnitVectors(previous,axis)).normalize();
    b.crossVectors(axis,n).normalize();previous.copy(axis);
    const cap=Math.max(0,(t-.88)/.12);
    const thickness=radius*(1-.22*along)*(.91+.09*Math.sin(Math.PI*Math.min(1,along*2))+
      .052*Math.exp(-Math.pow((along-.55)/.10,2)))*Math.max(.014,Math.sqrt(Math.max(0,1-cap*cap)));
    center.addScaledVector(axis,radius*.72*cap);
    for(let col=0;col<sides;col++){
      const a=TAU*col/sides;
      point.copy(center).addScaledVector(n,thickness*Math.cos(a)).addScaledVector(b,thickness*.86*Math.sin(a));
      vertices.push(point.x,point.y,point.z);
      if(row<segments){const i=row*sides+col,j=row*sides+(col+1)%sides;indices.push(i,j,i+sides,j,j+sides,i+sides);}
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();form.add(bone,geometry,color);geometry.dispose();
}

// Coordinates are relative to the centre of a 73.2 mm baseball. The same mesh
// opens at the fingertips after release, following the tracked grip throughout.
function pitchingHandGeometry(open) {
  const f=new Form(),skin=skinTones[1][0],sleeve=uniforms.home.shade;
  f.surface(.58);
  f.oval(0,[.007,-.009,.061],[.041,.024,.046],skin,[.07,0,-.17],true);
  f.oval(0,[-.014,-.016,.046],[.023,.020,.030],skin,[0,-.22,-.18]);
  f.oval(0,[.015,-.018,.105],[.032,.022,.032],skin,[.14,0,-.13]);
  (open?fingerPoses.open:fingerPoses.closed).forEach((joints,finger)=>{
    formedFinger(f,joints,[.0105,.011,.0104,.0084,.0125][finger],skin,v(1,0,0));
  });
  const skinVertices=f.points.length/3;
  f.surface(.90);
  f.oval(0,[.018,-.022,.134],[.036,.026,.035],sleeve,[.15,0,-.13],true);
  const geometry=f.finish();geometry.userData.skinVertices=skinVertices;
  return geometry;
}
export function createPitchingHand(tier='high') {
  const closed=pitchingHandGeometry(false),open=pitchingHandGeometry(true);
  closed.morphAttributes.position=[open.attributes.position];
  closed.morphAttributes.normal=[open.attributes.normal];
  const hand=new THREE.Mesh(closed,cloth);
  hand.name='Throwing hand';hand.castShadow=true;hand.receiveShadow=true;
  const sleeve=new Form();sleeve.surface(.92);
  sleeve.shell(0,[[-.030,.024,.019],[-.025,.030,.023],[.026,.036,.028],[.032,.033,.025]],uniforms.home.shade,undefined,16);
  sleeve.surface(.64);
  sleeve.shell(0,[[-.018,.0316,.0244],[-.013,.032,.025]],uniforms.home.trim,undefined,16);
  sleeve.shell(0,[[-.009,.0326,.0254],[-.007,.0328,.0256]],uniforms.home.mark,undefined,16);
  sleeve.shell(0,[[.024,.0364,.0285],[.028,.0356,.0276]],uniforms.home.cap,undefined,16);
  const band=kitColors(sleeve.finish(),uniforms.home,skinTones[0]);
  const cuff=new THREE.Mesh(band.geometry,cloth);
  cuff.rotation.x=Math.PI/2;cuff.rotation.z=-.06;cuff.position.set(.015,-.015,.135);
  cuff.castShadow=true;cuff.receiveShadow=true;cuff.name='Throwing sleeve';
  const generated=installThrowingHand(hand,cuff,tier);
  hand.ready=generated.ready;
  const base=appearanceDefaults(uniforms.home,skinTones[1],17),c=new THREE.Color();
  let look=base;
  hand.setAppearance=changes=>{
    look=playerLook(changes,look);
    const colors=closed.attributes.color,skinCount=closed.userData.skinVertices;
    c.set(look.skin);for(let i=0;i<skinCount;i++)colors.setXYZ(i,c.r,c.g,c.b);
    c.set(uniformPalette(look).shade);
    for(let i=skinCount;i<colors.count;i++)colors.setXYZ(i,c.r,c.g,c.b);
    band.paint(look,uniformPalette(look));
    colors.needsUpdate=true;generated.skin.value.set(look.skin);return hand;
  };
  return hand.setAppearance(look);
}

function battingGlove(primary) {
  const f=new Form(),parts=[];
  // The palm is behind the handle; the fingertips curl around its front.
  const leather='#e9e4cf',grip='#555a56',trim='#b88b4f',skin='#b47b61',sleeve='#184750';
  function layer(key,build){const start=f.points.length/3;build();parts.push([key,start,f.points.length/3]);}
  const palm=batPalm('right',!primary),side=Math.sign(palm.x);
  const p=(x,y,z)=>[palm.x+side*(x-.025),palm.y+y,palm.z+z-.026];
  layer('skin',()=>{
    f.surface(.58);f.oval(0,p(.074,-.012,.040),[.035,.022,.029],skin,[.23,0,side*.44],true);
  });
  const wristAxis=new THREE.Quaternion().setFromUnitVectors(Y_UP,v(side,-.34,.47).normalize());
  function cuffBand(rows,color){
    const shape=profile(rows,14);
    f.add(0,shape,color,p(.089,-.016,.050),[1,1,1],wristAxis);shape.dispose();
  }
  layer('sleeve',()=>{
    f.surface(.81);
    cuffBand([[-.026,.028,.023],[-.021,.031,.025],[.028,.036,.029],[.033,.033,.026]],sleeve);
  });
  layer('trim',()=>{
    f.surface(.66);
    cuffBand([[-.013,.0326,.0266],[-.008,.033,.027]],trim);
  });
  layer('leather',()=>{
    cuffBand([[-.002,.0335,.0273],[.0005,.034,.0276]],leather);
  });
  layer('palm',()=>{
    f.surface(.78);
    cuffBand([[.022,.0361,.0293],[.030,.035,.0287],[.035,.029,.023]],grip);
  });
  layer('leather',()=>{
    f.surface(.56);f.oval(0,p(.025,.000,.026),[.030,.035,.017],leather,[.10,side*.36,-side*.18],true);
    f.oval(0,p(.049,-.003,.032),[.028,.024,.022],leather,[.08,side*.08,-side*.37],true);
    for(let finger=0;finger<4;finger++){
      const y=.024-finger*.015, r=.0082-finger*.00028;
      const arc=[p(.021,y,.022),p(.005,y+.001,.024),p(-.010,y,.021),p(-.017,y-.001,.009),p(-.016,y-.002,-.005)];
      formedFinger(f,arc,r,leather,Y_UP);
    }
    const thumb=[p(.034,.014,.016),p(.024,.027,.002),p(.016,.026,-.014),p(.003,.018,-.019)];
    formedFinger(f,thumb,.0110,leather,Y_UP);
  });
  layer('palm',()=>{
    f.surface(.76);
    for(let finger=0;finger<4;finger++)
      f.oval(0,p(-.013,.024-finger*.015,-.002),[.006,.006,.011],grip,[0,side*.31,0]);
    f.oval(0,p(.053,-.002,.032),[.017,.026,.023],grip,[.14,side*.04,-side*.36],true);
  });
  layer('trim',()=>{
    f.surface(.63);
    f.oval(0,p(.058,.002,.053),[.014,.017,.003],trim,[.10,side*.18,-side*.45],true);
    for(let k=0;k<3;k++)f.path(0,[p(.014,.022-k*.013,.040),p(.026,.018-k*.012,.043),p(.037,.011-k*.010,.044)],.0011,trim);
  });
  const geometry=f.finish(),mesh=new THREE.Mesh(geometry,cloth),c=new THREE.Color(),dark=new THREE.Color('#243037');
  mesh.castShadow=true;mesh.receiveShadow=true;
  mesh.name=primary?'Upper batting glove':'Lower batting glove';
  mesh.userData.recolor=look=>{
    const swatches={skin:look.skin,sleeve:uniformPalette(look).cap,trim:look.trim,palm:dark,
      leather:new THREE.Color(look.pants).lerp(new THREE.Color('#eeeadd'),.65)};
    const colors=geometry.attributes.color;
    for(const [key,start,end] of parts){c.set(swatches[key]);for(let i=start;i<end;i++)colors.setXYZ(i,c.r,c.g,c.b);}
    colors.needsUpdate=true;
  };
  return mesh;
}

export function createBattingGrip(){
  const group=new THREE.Group(),support=new THREE.Group(),lead=battingGlove(true),lower=battingGlove(false);
  group.name='Tracked batting grip';support.name='Support batting hand';support.add(lower);group.add(lead,support);
  group.support=support;
  let look=appearanceDefaults(uniforms.home,skinTones[1],17);
  group.setAppearance=changes=>{
    look=playerLook(changes,look);lead.userData.recolor(look);lower.userData.recolor(look);return group;
  };
  return group.setAppearance(look);
}

let fallbackGeometry;
function sewnMitt() {
  if (fallbackGeometry) return fallbackGeometry;
  const f = new Form(), warm='#aa653b', dark='#573a2a', raw='#d29a63';
  f.surface(.64);
  f.oval(0,[.004,-.048,0],[.092,.104,.046],warm,[-.10,0,-.16],true);
  f.oval(0,[.019,-.026,.026],[.067,.071,.026],'#925333',null,true);
  for (let i=0; i<4; i++) {
    const x=-.026+i*.029;
    const tilt=-.22+i*.09;
    const bottom=['#9e603a','#a96940','#aa693e','#9b5f39'][i];
    f.oval(0,[x,.038-Math.abs(i-1)*.005,.003],[.023,.069-i*.0045,.030],bottom,[-.15,0,tilt]);
    for (let j=0; j<3; j++) {
      const y=.059+j*.010-i*.003;
      f.rod(0,[x-.012,y,.026],[x+.003,y+.005,.027],.002,raw);
    }
  }
  f.oval(0,[-.081,-.008,.012],[.031,.075,.032],warm,[-.1,-.1,.46],true);
  for (let i=0;i<3;i++) {
    const t=i*.014;
    f.rod(0,[-.097+t*.4,.032-t,.027],[-.039,.073-t,.025],.0066,dark);
  }
  f.rod(0,[-.078,.050,.028],[-.054,.010,.042],.0076,raw);
  f.oval(0,[-.001,-.105,.014],[.069,.027,.044],dark,[0,0,-.13]);
  for (let i=0;i<6;i++) {
    const a=.2+i*.51;
    const x=Math.cos(a)*.073, y=-.039-Math.sin(a)*.066;
    f.rod(0,[x-.004,y-.005,.040],[x+.003,y+.007,.044],.0026,raw);
  }
  fallbackGeometry=f.finish();
  return fallbackGeometry;
}

const loadedMitt=new Map();
function mittModel(tier) {
  if (!loadedMitt.has(tier)) {
    const file=tier==='vr'?'field-mitt.vr.glb':'field-mitt.glb';
    loadedMitt.set(tier,new GLTFLoader().loadAsync(new URL('../assets/players/'+file,import.meta.url).href)
      .then(({scene}) => {
        scene.traverse(node => {
          if (!node.isMesh) return;
          node.castShadow=true;node.receiveShadow=true;
          if (node.material.isMeshStandardMaterial) node.material.roughness=.64;
        });
        return scene;
      }).catch(() => {loadedMitt.delete(tier);return null;}));
  }
  return loadedMitt.get(tier);
}

export function createGlove(highDetail = true,tier='high') {
  const group=new THREE.Group(); group.name='Fielding glove';
  const fallback=new THREE.Mesh(sewnMitt(),cloth);
  fallback.castShadow=highDetail; group.add(fallback);
  if (!highDetail) {
    group.userData.ready=Promise.resolve(true);
    return group;
  }
  // Field-mitt.glb is centered and sized in metres by actor_prepare_mitt.py.
  group.userData.ready=typeof document==='undefined' ? Promise.resolve(false) : mittModel(tier).then(model=>{
    if (!model) return false;
    group.remove(fallback); group.add(model.clone(true)); return true;
  });
  return group;
}

const segments={
  a:[[0,2],[1,2]], b:[[1,2],[1,1]], c:[[1,1],[1,0]], d:[[1,0],[0,0]],
  e:[[0,0],[0,1]], f:[[0,1],[0,2]], g:[[0,1],[1,1]],
};
const digitSegments=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abfgcd'];
function knitDigit(f,b,digit,x,y,z,size,color,back=false) {
  for (const letter of digitSegments[digit]) {
    const ends=segments[letter].map(([u,w])=>[x+u*size*(back?-1:1),y+w*size,z]);
    f.rod(b,ends[0],ends[1],size*.12,color,size*.065);
  }
}

function buildHead(f,id,kit,complexion,role) {
  const [skin,shadow,hair]=complexion;
  f.surface(.59);
  f.shell(id,[[.000,.055,.051],[.044,.061,.060],[.083,.073,.067]],skin);
  f.shell(id,[[.048,.043,.050,.009],[.064,.068,.070,.006],[.094,.087,.083,.002],
    [.136,.100,.092,.000],[.185,.102,.090,-.003],[.227,.095,.079,-.003],[.260,.064,.058,-.003],[.268,.018,.021]],skin,undefined,14);
  f.oval(id,[0,.20,-.044],[.104,.092,.071],hair,null,true);
  f.oval(id,[0,.180,-.072],[.089,.071,.038],hair);
  for (const s of [-1,1]) {
    f.oval(id,[s*.100,.138,.004],[.020,.030,.017],skin,[0,0,s*.16]);
    f.oval(id,[s*.112,.137,.013],[.007,.016,.007],shadow);
    f.oval(id,[s*.094,.170,.020],[.009,.030,.024],hair);
    f.oval(id,[s*.044,.154,.082],[.026,.0095,.011],'#ede2cc',[0,s*.33,s*.026]);
    f.oval(id,[s*.042,.155,.091],[.009,.009,.005],'#332b2a',[0,s*.30,0]);
    f.rod(id,[s*.020,.173,.088],[s*.067,.178,.076],.0054,hair);
    f.rod(id,[s*.025,.152,.092],[s*.060,.155,.087],.0014,shadow);
  }
  f.oval(id,[0,.135,.092],[.013,.028,.013],skin,[-.20,0,0]);
  f.oval(id,[0,.120,.103],[.019,.012,.014],skin);
  f.rod(id,[-.021,.096,.083],[0,.094,.088],.0034,shadow);
  f.rod(id,[0,.094,.088],[.020,.096,.083],.0029,shadow);
  if(role!=='preview')buildHeadwear(f,id,kit,role);
}

function buildHeadwear(f,id,kit,role) {
  const helmet=role==='batter'||role==='catcher';
  const c=kit.cap;
  f.surface(helmet?.23:.88);
  f.shell(id,[[.192,.100,.087,-.002],[.201,.109,.097,.000],[.233,.108,.095,-.001],
    [.257,.099,.089,-.003],[.282,.067,.066,-.001],[.291,.024,.024]],c,undefined,14);
  f.shell(id,[[.194,.105,.094],[.201,.109,.097]],kit.shade,undefined,14);
  f.oval(id,[0,.199,.082],[.104,.009,.074],role==='catcher'?c:kit.shade,[.083,0,0],true);
  f.oval(id,[0,.201,.085],[.101,.006,.070],c,[.083,0,0],true);
  f.oval(id,[0,.291,0],[.012,.005,.010],kit.edge);
  if (helmet) {
    f.oval(id,[-.099,.182,-.002],[.020,.057,.046],c,[.05,0,.1],true);
    f.oval(id,[-.118,.165,.005],[.003,.010,.013],kit.shade);
    f.oval(id,[-.120,.165,.005],[.002,.006,.008],'#151b25');
    for(const s of [-1,1]){
      f.oval(id,[s*.101,.240,.027],[.003,.004,.018],kit.shade,[.04,0,0]);
      f.oval(id,[s*.101,.239,-.022],[.003,.004,.018],kit.shade,[-.04,0,0]);
    }
    f.path(id,[[-.083,.202,-.066],[-.049,.202,-.087],[0,.202,-.098],[.049,.202,-.087],[.083,.202,-.066]],.0028,kit.edge);
    if (role==='catcher') f.oval(id,[.100,.172,-.001],[.018,.043,.043],c);
  } else {
    for (const s of [-1,1]) f.path(id,[[0,.286,-.002],[s*.052,.274,.043],[s*.068,.250,.066],[s*.075,.212,.070]],.0016,kit.shade);
  }
  // A small stitched diamond reads from the plate without using a real crest.
  f.path(id,[[-.017,.234,.095],[0,.252,.092],[.017,.234,.095],[0,.215,.098],[-.017,.234,.095]],.0032,kit.mark);
  if (role==='catcher') {
    f.surface(.30,.78);
    for (const [height,width,depth] of [[.191,.099,.108],[.151,.104,.134],[.121,.097,.138],[.087,.079,.123]]) {
      f.path(id,[[-width,height,.050],[-width*.89,height,depth*.90],[-width*.38,height-.005,depth],
        [width*.38,height-.005,depth],[width*.89,height,depth*.90],[width,height,.050]],.0044,'#59696c');
    }
    for (const s of [-1,1]) f.path(id,[[s*.075,.201,.095],[s*.079,.179,.123],[s*.050,.115,.140],[s*.041,.080,.118]],.0045,'#415255');
    f.surface(.69);f.oval(id,[0,.067,.102],[.065,.021,.027],kit.shade);
  }
}

function chestProtection(f,spine,kit) {
  f.surface(.63);
  f.shell(spine,[[.082,.106,.014,.121],[.136,.151,.019,.129],[.252,.175,.028,.128],
    [.336,.169,.023,.135],[.382,.125,.019,.13],[.398,.094,.013,.118]],kit.shade,undefined,12);
  for(const s of [-1,1]){
    f.oval(spine,[s*.133,.364,.103],[.061,.076,.043],kit.cap,[.24,0,s*.41]);
    f.path(spine,[[s*.076,.398,.131],[s*.065,.366,.156],[0,.333,.165]],.005,kit.mark);
    f.path(spine,[[s*.142,.313,.137],[s*.157,.246,.133],[s*.131,.135,.136]],.006,kit.trim);
  }
  f.oval(spine,[0,.249,.107],[.181,.185,.043],kit.shade,null,true);
  for(let j=0;j<5;j++){
    const y=.126+j*.048,width=.115+Math.sin((j+1)/6*PI)*.046;
    f.shell(spine,[[y-.021,width*.84,.010,.146],[y-.013,width,.020,.146],
      [y+.013,width,.020,.146],[y+.020,width*.84,.012,.146]],j%2?kit.cap:kit.shade,undefined,10);
  }
  for(const s of [-1,1])f.path(spine,[[s*.124,.330,.128],[s*.156,.391,.103],[s*.161,.429,.028],[s*.155,.410,-.049]],.014,'#4b5350');
}
function shinProtection(f,shin,kit){
  f.surface(.42);
  f.oval(shin,[0,-.088,.059],[.074,.138,.041],kit.shade,null,true);
  f.oval(shin,[0,-.203,.049],[.061,.109,.030],kit.cap);
  f.oval(shin,[0,-.007,.080],[.067,.065,.025],kit.cap);
  for(const s of [-1,1]){
    f.path(shin,[[s*.064,.005,.084],[s*.058,-.063,.084],[s*.034,-.096,.094],[0,-.102,.096]],.004,kit.mark);
    f.path(shin,[[s*.047,-.115,.088],[s*.041,-.186,.081],[s*.029,-.256,.071]],.006,kit.trim);
  }
}

function buildKit(f,b,kit,complexion,role,number) {
  const spine=b.spine, pelvis=b.pelvis, [skin,shadow]=complexion;
  f.shell(pelvis,[[-.099,.098,.076],[-.070,.151,.108],[.010,.166,.111],[.079,.146,.105]],kit.pants);
  f.shell(spine,[[-.014,.151,.103],[.021,.163,.110],[.122,.175,.111,-.006],[.232,.193,.123],
    [.323,.218,.126,.010],[.390,.238,.118,.008],[.425,.199,.103],[.454,.100,.083]],kit.shirt,undefined,14);
  f.shell(spine,[[-.006,.158,.110],[.016,.164,.113]],'#3a4141',undefined,14);
  for (const x of [-.105,-.047,.047,.105]) {
    const z=.108*Math.sqrt(1-(x/.159)**2);
    f.rod(spine,[x,-.009,z],[x,.020,z],.005,kit.fold);
  }
  f.surface(.32,.78);
  f.oval(spine,[0,.005,.114],[.024,.013,.004],'#aeb3a6');
  f.oval(spine,[0,.005,.118],[.016,.008,.003],'#424a49');
  f.surface(.90);
  f.path(spine,[[-.066,.443,.062],[-.034,.421,.098],[.003,.397,.111],[.040,.423,.096],[.065,.446,.061]],.009,kit.trim);
  f.path(spine,[[.003,.397,.115],[.006,.334,.139],[.006,.249,.128],[.007,.136,.112],[.006,.028,.112]],.0036,kit.edge);
  for (const [y,z] of [[.360,.139],[.301,.138],[.240,.131],[.175,.121],[.110,.113],[.043,.114]]) {
    f.oval(spine,[.011,y,z],[.0042,.0042,.0023],kit.trim);
  }
  f.path(spine,[[.082,.322,.130],[.111,.352,.117],[.139,.322,.110],[.110,.293,.122],[.082,.322,.130]],.0065,kit.trim);
  f.path(spine,[[.103,.325,.131],[.111,.336,.128],[.124,.323,.124]],.003,kit.edge);
  const n=String(number).padStart(2,'0');
  knitDigit(f,spine,Number(n[0]),-.121,.241,.116,.015,kit.trim);
  knitDigit(f,spine,Number(n[1]),-.097,.241,.124,.015,kit.trim);
  for (let i=0;i<2;i++) {
    const at=i===0?.055:-.015;
    knitDigit(f,spine,Number(n[i]),at,.189,-.123,.051,kit.trim,true);
  }
  if (role==='catcher') chestProtection(f,spine,kit);
  for (const s of [-1,1]) {
    const side=s<0?b.right:b.left, arm=side.upper, fore=side.fore, hand=side.hand;
    f.surface(.89);
    f.oval(arm,[0,-.016,0],[.088,.080,.091],kit.shirt,null,true);
    f.shell(arm,[[-.191,.072,.069],[-.169,.079,.075],[-.099,.084,.077],[-.043,.087,.082],[.003,.083,.083]],kit.shirt);
    f.shell(arm,[[-.190,.073,.070],[-.178,.075,.072]],kit.trim);
    f.shell(arm,[[-.175,.076,.073],[-.170,.077,.074]],kit.edge);
    f.shell(arm,[[-.291,.053,.052],[-.248,.063,.064],[-.181,.070,.068]],(role==='pitcher'||role==='catcher')?kit.shade:skin);
    f.oval(fore,[0,-.007,.001],[.055,.054,.055],(role==='pitcher'||role==='catcher')?kit.shade:skin);
    f.surface(.59);
    f.shell(fore,[[-.263,.035,.032],[-.203,.041,.038],[-.121,.052,.052],[-.044,.058,.059],[.001,.054,.053]],skin);
    f.surface(.86);
    if (role==='pitcher'||role==='catcher') f.shell(fore,[[-.076,.056,.056],[-.043,.060,.061],[.001,.056,.056]],kit.shade);
    if (role==='batter') f.shell(fore,[[-.264,.036,.035],[-.201,.043,.042]],kit.sock);
    const handColor=role==='batter'?kit.pants:skin;
    const battingGlove=role==='batter';
    f.surface(battingGlove?.65:.59);
    f.oval(hand,[0,-.037,.004],[.039,battingGlove?.043:.054,.029],handColor,[0,0,-s*.09]);
    for (let k=0;k<4;k++) {
      f.oval(hand,[(k-1.5)*.015,(battingGlove?-.062:-.071)+Math.abs(k-1.4)*.002,battingGlove?.020:.013],
        [.009,battingGlove?.013:.021,.015],handColor,[-.25,0,0]);
    }
    f.oval(hand,[-s*.028,-.036,.026],[.013,.031,.015],handColor,[-.23,0,s*.46]);
    const leg=side.thigh,shin=side.shin,foot=side.foot;
    f.surface(.91);
    f.oval(leg,[0,-.008,0],[.107,.115,.106],kit.pants,null,true);
    f.shell(leg,[[-.455,.071,.067],[-.394,.076,.077],[-.320,.082,.079],[-.165,.098,.104],[-.056,.108,.111],[.012,.102,.100]],kit.pants);
    f.path(leg,[[s*.105,-.018,.009],[s*.096,-.178,.009],[s*.081,-.329,.013],[s*.072,-.430,.015]],.0047,kit.edge);
    f.path(leg,[[s*.104,-.018,0],[s*.096,-.178,0],[s*.081,-.329,.004],[s*.072,-.430,.006]],.0027,kit.shade);
    f.oval(shin,[0,-.006,.005],[.072,.071,.072],kit.pants);
    f.shell(shin,[[-.257,.054,.056],[-.228,.061,.058],[-.189,.063,.062],[-.080,.074,.073],[.001,.068,.071]],kit.pants);
    f.shell(shin,[[-.252,.056,.056],[-.240,.061,.058]],kit.fold);
    f.shell(shin,[[-.412,.040,.040],[-.350,.046,.045],[-.260,.054,.054],[-.234,.055,.055]],kit.sock);
    f.shell(shin,[[-.290,.052,.052],[-.279,.054,.053]],kit.trim,undefined,14);
    f.shell(shin,[[-.309,.051,.051],[-.304,.052,.052]],kit.edge,undefined,14);
    if (role==='catcher') shinProtection(f,shin,kit);
    f.surface(.44);
    f.oval(foot,[0,-.013,.039],[.055,.046,.102],'#303a3b',[-.04,0,0],true);
    f.surface(.78);
    f.oval(foot,[0,-.042,.051],[.058,.017,.113],'#acae9e',null,true);
    f.oval(foot,[0,-.052,.053],[.056,.010,.111],'#384043');
    for (const [zp,yt] of [[.029,.026],[.046,.024],[.064,.022]]) {
      f.rod(foot,[-.020,yt,zp],[.019,yt,zp+.011],.0031,'#c8c4af');
    }
    f.path(foot,[[s*.048,-.017,-.011],[s*.050,.002,.025],[s*.049,-.010,.056]],.0045,kit.edge);
  }
}

function playerSkeleton() {
  const bones=[];
  function birth(name,parent,x,y,z) {
    const bone=new THREE.Bone(); bone.name=name; bone.position.set(x,y,z);
    if (parent!==null) bones[parent].add(bone);
    bones.push(bone); return bones.length-1;
  }
  const pelvis=birth('hips',null,0,.958,0);
  const spine=birth('jersey',pelvis,0,.038,0);
  const head=birth('head',spine,0,.450,.006);
  const rig={pelvis,spine,head};
  for (const [name,s] of [['right',-1],['left',1]]) {
    const upper=birth(name+' upper arm',spine,s*.219,.381,.006);
    const fore=birth(name+' elbow',upper,0,-.300,0);
    const hand=birth(name+' hand',fore,0,-.263,0);
    const thigh=birth(name+' thigh',pelvis,s*.108,-.022,0);
    const shin=birth(name+' knee',thigh,0,-.450,0);
    const foot=birth(name+' ankle',shin,0,-.424,0);
    rig[name]={upper,fore,hand,thigh,shin,foot};
  }
  bones[0].updateMatrixWorld(true);
  return {bones,rig};
}

function distantFielder(bones,b,kit,complexion) {
  const f=new Form(bones), [skin,,hair]=complexion, pos=[0,0,0];
  const ball=(bone,at,size,color)=>f.add(bone,sharedShapes.distant,color,at,size);
  f.shell(b.pelvis,[[-.083,.14,.097],[.025,.161,.103],[.060,.148,.098]],kit.pants,pos,10);
  f.shell(b.spine,[[0,.15,.106],[.25,.193,.120],[.385,.233,.117],[.448,.095,.072]],kit.shirt,pos,12);
  f.shell(b.spine,[[.001,.162,.109],[.018,.163,.109]],kit.shade,pos,12);
  f.path(b.spine,[[.078,.32,.110],[.11,.346,.104],[.14,.32,.101],[.11,.29,.115],[.078,.32,.110]],.007,kit.trim);
  ball(b.head,[0,.044,.001],[.064,.074,.056],skin);
  f.shell(b.head,[[.057,.060,.059],[.113,.095,.090],[.215,.100,.088],[.249,.071,.069]],skin,pos,10);
  ball(b.head,[0,.180,-.054],[.093,.085,.057],hair);
  f.shell(b.head,[[.197,.106,.095],[.239,.105,.092],[.279,.063,.059],[.290,.015,.019]],kit.cap,pos,12);
  ball(b.head,[0,.197,.085],[.103,.009,.068],kit.cap);
  for(const s of [-1,1]) {
    const a=s<0?b.right:b.left;
    ball(a.upper,[0,-.02,0],[.087,.083,.086],kit.shirt);
    f.shell(a.upper,[[-.195,.063,.068],[-.045,.087,.079],[.002,.080,.077]],kit.shirt,pos,9);
    f.shell(a.upper,[[-.190,.074,.069],[-.173,.077,.072]],kit.trim,pos,9);
    f.shell(a.upper,[[-.299,.052,.050],[-.177,.066,.064]],skin,pos,8);
    f.shell(a.fore,[[-.260,.032,.033],[-.052,.056,.058],[.021,.050,.051]],skin,pos,8);
    if(s<0) ball(a.hand,[0,-.042,.008],[.039,.057,.032],skin);
    else {
      ball(a.hand,[.01,.002,.026],[.093,.128,.048],'#a96940');
      ball(a.hand,[-.065,.014,.040],[.035,.083,.035],'#a5653f');
    }
    ball(a.thigh,[0,-.012,0],[.103,.101,.099],kit.pants);
    f.shell(a.thigh,[[-.448,.068,.066],[-.255,.087,.089],[-.033,.106,.108]],kit.pants,pos,9);
    ball(a.shin,[0,-.004,.003],[.070,.066,.070],kit.pants);
    f.shell(a.shin,[[-.249,.055,.055],[-.072,.073,.070],[.003,.069,.069]],kit.pants,pos,9);
    f.shell(a.shin,[[-.412,.039,.039],[-.234,.055,.055]],kit.sock,pos,9);
    ball(a.foot,[0,-.021,.040],[.058,.041,.105],'#333f41');
  }
  return f.finish();
}

const scratchDirection=v(), scratchBend=v(), scratchElbow=v(), scratchFore=v();
const scratchLower=new THREE.Quaternion(), scratchParent=new THREE.Quaternion();
const bendRight=v(-1,-.40,.095), bendLeft=v(1,-.40,.095);
const portraitRight=v(-.24,-.07,-1),portraitLeft=v(.25,-.06,-1);
const kneeRight=v(-.36,0,1), kneeLeft=v(.36,0,1);
const desiredHand=new THREE.Quaternion(), desiredFoot=new THREE.Quaternion();
const scratchEuler=new THREE.Euler();
function solveLimb(upper,lower,tip,target,bend,L1,L2,orientation) {
  const dir=scratchDirection.copy(target).sub(upper.position);
  const len=THREE.MathUtils.clamp(dir.length(),Math.abs(L1-L2)+.001,L1+L2-.0001);
  if (!dir.lengthSq()) dir.copy(DOWN); else dir.normalize();
  const normal=scratchBend.copy(bend).addScaledVector(dir,-dir.dot(bend));
  if (normal.lengthSq()<.00001) normal.set(0,1,0).addScaledVector(dir,-dir.y);
  normal.normalize();
  const along=(L1*L1-L2*L2+len*len)/(2*len);
  const height=Math.sqrt(Math.max(0,L1*L1-along*along));
  const elbow=scratchElbow.copy(dir).multiplyScalar(along).addScaledVector(normal,height);
  const fore=scratchFore.copy(dir).multiplyScalar(len).sub(elbow);
  upper.quaternion.setFromUnitVectors(DOWN,elbow.normalize());
  scratchLower.setFromUnitVectors(DOWN,fore.normalize());
  lower.quaternion.copy(upper.quaternion).invert().multiply(scratchLower);
  tip.quaternion.copy(scratchLower).invert().multiply(orientation);
}

// Swing keys have uneven spacing. Cubic tangents preserve speed through contact.
function readTrack(keys,p,out) {
  let k=0;
  while (k<keys.length-2 && p>keys[k+1][0]) k++;
  const a=keys[k],b=keys[k+1],before=keys[Math.max(0,k-1)],after=keys[Math.min(keys.length-1,k+2)];
  const span=b[0]-a[0], t=THREE.MathUtils.clamp((p-a[0])/span,0,1);
  const t2=t*t,t3=t2*t;
  const h0=2*t3-3*t2+1, h1=t3-2*t2+t,h2=-2*t3+3*t2,h3=t3-t2;
  for (let j=1;j<a.length;j++) {
    const slopeA=(b[j]-before[j])/(b[0]-before[0]);
    const slopeB=(after[j]-a[j])/(after[0]-a[0]);
    out[j-1]=h0*a[j]+h1*span*slopeA+h2*b[j]+h3*span*slopeB;
  }
  return out;
}

const swingKeys=[
  // phase | handle xyz | direction of barrel | pelvis xyz | hip yaw/chest yaw/lean
  [0,    -.23,.34,.20, -.54,.83,-.10, 0,.891,-.016, -.04,-.08,.03],
  [.20,  -.29,.38,.14, -.70,.68,-.21, -.042,.886,-.03, -.21,-.19,.03],
  [.34,  -.30,.36,.16, -.88,.37,-.30, -.025,.872,-.04, -.09,-.20,.05],
  [.44,  -.24,.29,.28, -.84,.18,.50, .009,.871,-.026, .10,-.10,.08],
  [.53,  -.015,.25,.40, .02,-.08,.996, .039,.880,.01, .25,.15,.10],
  [.64,   .184,.27,.31, .83,.10,.54, .065,.890,.022, .34,.26,.08],
  [.78,   .216,.42,.23, .76,.51,-.38, .065,.900,.025, .37,.33,.05],
  [.89,   .184,.47,.13, .23,.64,-.73, .055,.901,.02, .33,.28,.04],
  [1,    -.13,.37,.20, -.31,.91,-.15, .010,.892,-.005, .05,.02,.03],
];

function createPitcherMotion(bones, rig, heldBall) {
  const data=makePitchSample(), pelvis=bones[rig.pelvis], chest=bones[rig.spine], head=bones[rig.head];
  const toRad=Math.PI/180, euler=new THREE.Euler(0,0,0,'YXZ');
  const hipQ=new THREE.Quaternion(),chestQ=new THREE.Quaternion(),headQ=new THREE.Quaternion();
  const hipInv=new THREE.Quaternion(),chestInv=new THREE.Quaternion(),orientation=new THREE.Quaternion();
  const palmQ=new THREE.Quaternion(), closedQ=new THREE.Quaternion(), basis=new THREE.Matrix4();
  const pivot=v(),lead=v(),origin=v(),target=v(),pole=v(), upperDir=v(),foreDir=v();
  const xAxis=v(),yAxis=v(),zAxis=v(),gatherPoint=v(),palmOffset=v();
  const driveKnee=v(),leadKnee=v(),fingers=v(),across=v();
  const smooth=THREE.MathUtils.smoothstep;

  function rotation(q,row,i) {
    return q.setFromEuler(euler.set(row[i+1]*toRad,row[i]*toRad,row[i+2]*toRad,'YXZ'));
  }
  // park.js raises the rubber 0.255 m. Work in the pitcher's local coordinates
  // so the same delivery can be mirrored or turned around with its parent.
  function mound(x,z) {
    const radius=Math.hypot(x,(z-.14)*1.07);
    return .008+.254*(1-THREE.MathUtils.smoothstep(radius,.65,2.42))-.255;
  }
  function ankle(index,out,time) {
    const k=data.feet,angle=k[index+3]*toRad,yaw=k[index+4]*toRad;
    let x=k[index],z=k[index+2];
    const sy=Math.sin(yaw),cy=Math.cos(yaw),sa=Math.sin(angle),ca=Math.cos(angle);
    // The rear shoe pivots on its forefoot as the hips leave the rubber.
    if(index===0&&time<=1.16){
      const forefoot=.159,heel=.056,flatYaw=-65*toRad,hold=1-smooth(time,1.061,1.16);
      const reach=forefoot*ca-heel*sa;
      x+=( -.125+forefoot*Math.sin(flatYaw)-reach*sy-x)*hold;
      z+=( -.05+forefoot*Math.cos(flatYaw)-reach*cy-z)*hold;
    }
    // Put the heel or toe on the actual slope as the foot rolls through it.
    let floor=-Infinity;
    for(const along of soleContacts) {
      const horiz=along*ca-.056*sa;
      const floorAt=mound(x+horiz*sy,z+horiz*cy)+.056*ca+along*sa;
      floor=Math.max(floor,floorAt);
    }
    out.set(x,floor+.006+k[index+1],z);
  }
  function limitHips(side,goal) {
    origin.copy(bones[side.thigh].position).applyQuaternion(hipQ);
    const dx=goal.x-pelvis.position.x-origin.x,dz=goal.z-pelvis.position.z-origin.z;
    const maxRise=Math.sqrt(Math.max(.01,.865*.865-dx*dx-dz*dz));
    const limit=goal.y+maxRise-origin.y, overlap=Math.max(0,.046-Math.abs(pelvis.position.y-limit));
    pelvis.position.y=Math.min(pelvis.position.y,limit)-overlap*overlap/.184;
  }
  function foot(side,goal,knee,index) {
    target.copy(goal).sub(pelvis.position).applyQuaternion(hipInv);
    pole.copy(knee).applyQuaternion(hipInv);
    const k=data.feet;
    orientation.setFromEuler(euler.set(k[index+3]*toRad,k[index+4]*toRad,0,'YXZ')).premultiply(hipInv);
    solveLimb(bones[side.thigh],bones[side.shin],bones[side.foot],target,pole,.450,.424,orientation);
  }
  function placeArm(side,frame,isThrower,grip,hubHeight,time) {
    upperDir.fromArray(frame,0).normalize().applyQuaternion(chestInv);
    foreDir.fromArray(frame,3).normalize();
    yAxis.fromArray(frame,6).normalize();
    xAxis.fromArray(frame,9).normalize();
    if(isThrower && data.wristWeight>0){
      // The flexing wrist trails the forearm into the arm slot and rolls over
      // the ball at release. Its across-axis then turns with pronation.
      fingers.copy(foreDir).applyAxisAngle(pitchAcross,data.arm[6]*toRad);
      across.set(-1,0,0).addScaledVector(fingers,fingers.x).normalize()
        .applyAxisAngle(fingers,data.arm[7]*toRad);
      yAxis.lerp(fingers,data.wristWeight).normalize();
      xAxis.lerp(across,data.wristWeight).normalize();
    }
    yAxis.negate();foreDir.applyQuaternion(chestInv);
    target.copy(bones[side.upper].position).addScaledVector(upperDir,.300).addScaledVector(foreDir,.263);
    xAxis.addScaledVector(yAxis,-xAxis.dot(yAxis));
    if(xAxis.lengthSq()<.0001) {
      xAxis.set(1,0,0).addScaledVector(yAxis,-yAxis.x);
      if(xAxis.lengthSq()<.0001)xAxis.set(0,0,1).addScaledVector(yAxis,-yAxis.z);
    }
    xAxis.normalize();zAxis.crossVectors(xAxis,yAxis).normalize();
    palmQ.setFromRotationMatrix(basis.makeBasis(xAxis,yAxis,zAxis)).premultiply(chestInv);
    if(grip>0) {
      closedQ.setFromEuler(isThrower?euler.set(-1.06,.22,-.15,'YXZ'):euler.set(-.22,-.20,.29,'YXZ'));
      palmQ.slerp(closedQ,grip);
      gatherPoint.set(isThrower?-.007:.012,hubHeight+(isThrower?0:.008),isThrower?.249:.263);
      palmOffset.copy(isThrower?handOffset:pocketOffset).applyQuaternion(palmQ);
      target.lerp(gatherPoint.sub(palmOffset),grip);
    }
    if (!isThrower) {
      // The capture was ungloved. The lead elbow folds by the ribs as the
      // chest comes through, giving a weighted glove its own close pocket.
      const tuck=smooth(time,1.065,1.218)*(1-smooth(time,1.66,2.05));
      if (tuck>0) {
        target.lerp(gatherPoint.set(.132,.212,.137),tuck*.96);
        upperDir.lerp(pole.set(.75,-.68,-.13),tuck*.79).normalize();
        closedQ.setFromEuler(euler.set(-.27,-.11,.46,'YXZ'));
        palmQ.slerp(closedQ,tuck*.86);
      }
    }
    solveLimb(bones[side.upper],bones[side.fore],bones[side.hand],target,upperDir,.300,.263,palmQ);
  }
  return function setPitch(phase,active,idlePhase,stretch=false) {
    const time=stretch?sampleStretchPitch(phase,data):samplePitch(phase,data),body=data.body;
    rotation(hipQ,body,3); rotation(chestQ,body,6); rotation(headQ,body,9);
    hipInv.copy(hipQ).invert();chestInv.copy(chestQ).invert();
    pelvis.position.fromArray(body);pelvis.quaternion.copy(hipQ);
    ankle(0,pivot,time);ankle(5,lead,time);limitHips(rig.right,pivot);limitHips(rig.left,lead);
    chest.quaternion.copy(hipInv).multiply(chestQ);head.quaternion.copy(chestInv).multiply(headQ);
    driveKnee.fromArray(data.knees,0);leadKnee.fromArray(data.knees,3);
    foot(rig.right,pivot,driveKnee,0);foot(rig.left,lead,leadKnee,5);
    const seconds=phase*PITCH_STRETCH_DURATION;
    const grip=stretch?1-smooth(seconds,.23,.425)+smooth(seconds,1.57,1.99):
      1-smooth(time,.62,.85)+smooth(time,1.98,2.40);
    const gather=stretch?.280+.047*smooth(seconds,.05,.24)*(1-smooth(seconds,.42,.60)):
      .248+.210*smooth(time,.10,.54)*(1-smooth(time,.84,1.94));
    const breath=active?0:.0022*Math.sin(idlePhase*TAU);
    placeArm(rig.right,data.right,true,grip,gather+breath,time);
    placeArm(rig.left,data.left,false,grip,gather+breath,time);
    heldBall.visible=!active||phase<(stretch?PITCH_STRETCH_RELEASE:PITCH_RELEASE);
  };
}
const soleContacts=[-.058,0,.157];
const pitchAcross=v(1,0,0);

const geometryCache=new Map();
const bodyGeometryCache=new WeakMap();
const gearCache=new Map(),paletteCache=new WeakMap();
// Distant uniforms and helmets share their original position/skin/index buffers.
// Their small per-player colour buffer is updated in place as a palette changes.
function kitColors(geometry,baseKit,baseSkin) {
  const swatches={...baseKit,skin:baseSkin[0],skinShade:baseSkin[1],hair:baseSkin[2]};
  let slots=paletteCache.get(geometry);
  if(!slots) {
    const keys=Object.keys(swatches),map=new Map(),c=new THREE.Color(),source=geometry.attributes.color;
    const value=(r,g,b)=>(Math.round(r*1023)*1024+Math.round(g*1023))*1024+Math.round(b*1023);
    keys.forEach((key,i)=>{c.set(swatches[key]);map.set(value(c.r,c.g,c.b),i);});
    const ids=new Uint8Array(source.count);ids.fill(255);
    for(let i=0;i<source.count;i++)ids[i]=map.get(value(source.getX(i),source.getY(i),source.getZ(i)))??255;
    slots={keys,ids};paletteCache.set(geometry,slots);
  }
  const view=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(geometry.attributes))view.setAttribute(name,attribute);
  const colors=geometry.attributes.color.clone();view.setAttribute('color',colors);
  view.index=geometry.index;view.boundingSphere=geometry.boundingSphere;view.boundingBox=geometry.boundingBox;
  let last='';
  function paint(look,kit) {
    const key=[look.jersey,look.trim,look.pants,look.skin,look.hairColor].join('');
    if(last===key)return;last=key;
    const tones={...kit,skin:look.skin,skinShade:new THREE.Color(look.skin).multiplyScalar(.66),hair:look.hairColor};
    const palette=slots.keys.map(k=>new THREE.Color(tones[k]));
    for(let i=0;i<slots.ids.length;i++){
      const c=palette[slots.ids[i]];if(c)colors.setXYZ(i,c.r,c.g,c.b);
    }
    colors.needsUpdate=true;
  }
  return {geometry:view,paint};
}
// In wrist space the handle centre is (0,-.052,.024); its long axis is X.
// Mirror the index finger and thumb, leaving both palms on opposing faces.
function fittedGlove(f,hand,sign,kit) {
  const hide='#e6e4d9',seam='#a8b3b5',axis=v(1,0,0);
  f.surface(.69);
  f.shell(hand,[[-.062,.027,.008,.001],[-.052,.034,.012,.001],[-.036,.036,.013,.002],
    [-.019,.031,.014,.001],[-.006,.028,.017,.001],[.008,.025,.019]],hide,undefined,14);
  // Reinforced thenar pad joins the cuff to the thumb and knuckle row.
  f.oval(hand,[0,-.024,.008],[.032,.023,.016],hide,[-.13,0,0],true);
  f.oval(hand,[sign*.019,-.021,.015],[.016,.020,.013],hide,[.10,0,-.18*sign],true);
  f.oval(hand,[0,-.029,-.011],[.028,.022,.005],hide,[-.08,0,0],true);
  f.surface(.50);
  for(let j=0;j<4;j++){
    const x=sign*(.025-j*.0165),lo=.0007*j;
    formedFinger(f,[[x,-.042,.002],[x,-.057,.002],[x,-.071+lo,.010],
      [x,-.075+lo,.024],[x,-.070+lo,.039],[x,-.056-lo,.045],[x,-.047-lo,.044]],.0105-.00021*j,hide,axis,hand);
    f.rod(hand,[x,-.047,-.009],[x*.80,-.025,-.0115],.0013,seam);
  }
  formedFinger(f,[[.018*sign,-.014,.010],[.026*sign,-.023,.024],[.024*sign,-.030,.038],
    [.013*sign,-.035,.047],[0,-.039,.047]],.0128,hide,axis,hand);
  f.surface(.80);
  f.shell(hand,[[-.017,.031,.020],[-.013,.034,.024],[.006,.035,.027],[.019,.034,.027]],kit.cap,undefined,14);
  f.shell(hand,[[.012,.035,.028],[.025,.034,.027]],hide,undefined,14);
  f.shell(hand,[[.004,.0356,.0278],[.009,.0354,.0278]],kit.trim,undefined,14);
  f.oval(hand,[0,-.013,-.020],[.017,.009,.0035],kit.mark);
  f.oval(hand,[0,-.013,-.022],[.012,.005,.0025],kit.cap);
}
function modularGear(role,bones,b,model) {
  const key=role==='catcher'?'catcher':role==='batter'?'batter':'cap';
  let geometry=gearCache.get(key);
  if(!geometry){const f=new Form();buildHeadwear(f,0,uniforms.home,role);geometry=f.finish();gearCache.set(key,geometry);}
  const paints=[],headColors=kitColors(geometry,uniforms.home,skinTones[0]);
  const head=new THREE.Mesh(headColors.geometry,cloth);
  head.name=role==='catcher'?'Catcher helmet and cage':role==='batter'?'Batting helmet':'Stitched field cap';
  const castsHeadShadow=role==='pitcher'||role==='catcher'||role==='batter'||role==='preview';
  head.castShadow=castsHeadShadow;head.receiveShadow=true;paints.push(headColors.paint);
  let body=null;
  if(role==='batter'){
    let gloves=gearCache.get('closed-gloves');
    if(!gloves){
      const f=new Form(bones);
      fittedGlove(f,b.right.hand,1,uniforms.home);fittedGlove(f,b.left.hand,-1,uniforms.home);
      gloves=f.finish();gearCache.set('closed-gloves',gloves);
    }
    const colors=kitColors(gloves,uniforms.home,skinTones[0]);
    body=new THREE.SkinnedMesh(colors.geometry,cloth);body.bind(model.skeleton,model.bindMatrix);
    body.name='Fitted batting gloves';body.boundingSphere=model.boundingSphere;
    body.castShadow=false;body.receiveShadow=true;paints.push(colors.paint);
  }else if(role==='catcher'){
    let protection=gearCache.get('catcher-protection');
    if(!protection){
      const f=new Form(bones);chestProtection(f,b.spine,uniforms.home);
      shinProtection(f,b.left.shin,uniforms.home);shinProtection(f,b.right.shin,uniforms.home);
      protection=f.finish();gearCache.set('catcher-protection',protection);
    }
    const colors=kitColors(protection,uniforms.home,skinTones[0]);
    body=new THREE.SkinnedMesh(colors.geometry,cloth);body.bind(model.skeleton,model.bindMatrix);
    body.name='Catcher chest and shin guards';body.boundingSphere=model.boundingSphere;
    body.castShadow=false;body.receiveShadow=true;paints.push(colors.paint);
  }
  return {head,body,paint:(look,kit)=>paints.forEach(p=>p(look,kit))};
}
function firstPersonBody(geometry,rig) {
  let body=bodyGeometryCache.get(geometry);
  if (body) return body;
  const indices=geometry.index.array,skin=geometry.attributes.skinIndex,visible=[],head=[];
  for(let i=0;i<indices.length;i+=3) {
    const list=skin.getX(indices[i])===rig.head?head:visible;
    list.push(indices[i],indices[i+1],indices[i+2]);
  }
  body=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(geometry.attributes)) body.setAttribute(name,attribute);
  body.setIndex(visible.concat(head));body.boundingSphere=geometry.boundingSphere;
  body.userData.bodyCount=visible.length;
  body.setDrawRange(0,visible.length);bodyGeometryCache.set(geometry,body);
  return body;
}
let serial=0;
const handOffset=v(.001,-.052,.023);
const pocketOffset=v(.005,.035,.062);
export function createPlayer(role,team='home',tier='high') {
  const {bones,rig:b}=playerSkeleton();
  const uniformRole=role==='runner'?'batter':role;
  const group=new THREE.Group(); group.name=team+' '+role;
  const identity=serial++, kit=uniforms[team]||uniforms.home;
  const variant=role==='pitcher'?1:role==='catcher'?3:role==='batter'?2:identity%3;
  const complexion=skinTones[(variant+(team==='away'?2:0))%skinTones.length];
  const number=role==='pitcher'?17:role==='catcher'?22:role==='batter'?8:[6,12,34][variant];
  let look=appearanceDefaults(kit,complexion,number);
  if(role==='preview')look.headwear='bare';
  const cacheKey=role+'-'+team+'-'+variant;
  let geometry=geometryCache.get(cacheKey);
  if (!geometry) {
    const f=new Form(bones);
    buildKit(f,b,kit,complexion,uniformRole,number); buildHead(f,b.head,kit,complexion,uniformRole);
    geometry=f.finish(); geometryCache.set(cacheKey,geometry);
  }
  // Keep full modular TRELLIS GLB faces & uniforms on hero roles (preview/pitcher/batter),
  // while catcher/fielder/runner use the lean articulated procedural mesh (full eyes/nose/mouth/gear in 1 draw, ~3.6K tris)
  // to stay comfortably inside Quest 2's 130K-145K tris/eye 72Hz budget with ZERO missing faces.
  const usesModularGLB=role==='preview'||role==='pitcher'||role==='batter';
  const procColors=usesModularGLB?null:kitColors(geometry,kit,complexion);
  const model=new THREE.SkinnedMesh(procColors?procColors.geometry:geometry,cloth);
  model.name='Articulated uniform';
  const castsFieldShadow=role==='pitcher'||role==='catcher'||role==='batter'||role==='preview';
  model.castShadow=castsFieldShadow; model.receiveShadow=true;
  function setFirstPerson(enabled) {
    if(role!=='pitcher')return;
    visual.setHideHead(enabled);
    if(!visual.state.loaded)model.geometry=enabled?firstPersonBody(geometry,b):geometry;
  }
  if(role==='pitcher') {
    // The lens sits inside the face, while the sun still sees the whole player.
    model.onBeforeShadow=()=>{if(model.geometry.userData.bodyCount!==undefined)model.geometry.setDrawRange(0,Infinity);};
    model.onAfterShadow=()=>{if(model.geometry.userData.bodyCount!==undefined)model.geometry.setDrawRange(0,model.geometry.userData.bodyCount);};
  }
  model.add(bones[0]); model.bind(new THREE.Skeleton(bones));
  model.boundingSphere=role==='pitcher'?new THREE.Sphere(v(0,.98,.69),1.63):new THREE.Sphere(v(0,1.0,.14),1.45);
  const gear=usesModularGLB?modularGear(uniformRole,bones,b,model):null;
  const visual=usesModularGLB
    ? installPlayerModel(model,b,bones[b.head],role,look,gear,tier)
    : {ready:Promise.resolve(true),apply:()=>{},setHideHead:()=>{},state:{loaded:false,hideHead:false},throwingGrip:()=>{}};
  let distantColors=null;
  if (role==='fielder'||role==='runner') {
    let farGeometry=geometryCache.get(cacheKey+'-distant');
    if (!farGeometry) {farGeometry=distantFielder(bones,b,kit,complexion);geometryCache.set(cacheKey+'-distant',farGeometry);}
    distantColors=kitColors(farGeometry,kit,complexion);
    const distant=new THREE.SkinnedMesh(distantColors.geometry,cloth);
    distant.bind(model.skeleton,model.bindMatrix); distant.boundingSphere=model.boundingSphere;
    distant.castShadow=false;
    distant.receiveShadow=true;
    const lod=new THREE.LOD(); lod.name='Player distance detail';
    lod.addLevel(model,0); lod.addLevel(distant,12,.12); group.add(lod);
  } else group.add(model);
  const rightHand=bones[b.right.hand],leftHand=bones[b.left.hand];
  const mitt = (role==='batter'||role==='runner'||role==='preview') ? null : createGlove(false);
  if (mitt) { mitt.position.set(0,.040,.027); leftHand.add(mitt); }
  const heldBall=role==='pitcher'?createBaseball():null;
  if (heldBall) { heldBall.position.copy(handOffset); rightHand.add(heldBall); }
  const pitcherMotion=(role==='pitcher'||role==='preview')?createPitcherMotion(bones,b,heldBall||{visible:false}):null;
  const gameBat=(role==='batter'||role==='preview')?createBat():null;
  if (gameBat) { if (role==='preview') gameBat.visible=false; bones[b.spine].add(gameBat); }
  const pelvis=bones[b.pelvis],chest=bones[b.spine],head=bones[b.head];
  const R=v(),L=v(),Rf=v(),Lf=v(),handle=v(),direction=v(),fixed=v();
  const S=new Array(20).fill(0), pitchOrigin=v(), swingOrigin=v();
  const untrackedPelvis=v(), chestInverse=new THREE.Matrix4(), wristBasis=new THREE.Matrix4();
  const axisX=v(),axisY=v(),axisZ=v(),anchor=v(),offset=v(),gripKnuckles=v(0,-.052,.024);
  const rightQ=new THREE.Quaternion(),leftQ=new THREE.Quaternion(),bodyQ=new THREE.Quaternion();
  const leanToward=v(), limbGap=v();
  const trackingHands=[[b.right,R],[b.left,L]];
  const baseLeft=v(), baseLeftQ=new THREE.Quaternion(), pocketWorld=v(), pocketLocal=v(), pocketResult=v();
  const pocketTilt=new THREE.Quaternion(), cheerRight=v(-.72,-.12,.68), cheerLeft=v(.72,-.12,.68);
  let savedFlexR=0,savedFlexL=0;
  const leg=(side,ankle,bend,footPitch=0,footYaw=0)=>{
    fixed.copy(ankle).sub(pelvis.position);
    scratchParent.copy(pelvis.quaternion).invert();
    fixed.applyQuaternion(scratchParent);
    desiredFoot.setFromEuler(scratchEuler.set(footPitch,footYaw,0)).premultiply(scratchParent);
    solveLimb(bones[side.thigh],bones[side.shin],bones[side.foot],fixed,bend,.450,.424,desiredFoot);
  };
  const arm=(side,point,bend,rx,ry,rz)=>{
    desiredHand.setFromEuler(scratchEuler.set(rx,ry,rz));
    solveLimb(bones[side.upper],bones[side.fore],bones[side.hand],point,bend,.300,.263,desiredHand);
  };
  const fieldMotion=createFieldMotion({root:group,bones,rig:b,solveLimb,pocketOffset,handOffset});
  function fieldPose(action='ready',phase=0,targetWorld,plantLift=0) {
    if(gameBat) gameBat.visible=false;
    if(heldBall) heldBall.visible=false;
    if(visual.state.loaded && model.morphTargetInfluences) {
      if(role==='fielder')model.morphTargetInfluences[1]=.13;
      model.morphTargetInfluences[2]=action==='throw'?1-THREE.MathUtils.smoothstep(phase,FIELD_THROW_RELEASE-.04,FIELD_THROW_RELEASE+.055):
        action==='transfer'?THREE.MathUtils.smoothstep(phase,.46,.64):.04;
    }
    return fieldMotion.fieldPose(action,phase,targetWorld,plantLift);
  }
  function runnerPose(action='stand',phase=0) {
    if(gameBat) gameBat.visible=false;
    if(heldBall) heldBall.visible=false;
    if(visual.state.loaded && model.morphTargetInfluences) {
      model.morphTargetInfluences[1]=action==='sprint'||action==='return'?.30:.08;
      model.morphTargetInfluences[2]=0;
    }
    return fieldMotion.runnerPose(action,phase);
  }
  function pose(kind,progress=0) {
    const p=THREE.MathUtils.clamp(Number.isFinite(progress)?progress:0,0,1);
    if(kind==='celebrate'||kind==='dejected') {
      if(gameBat) gameBat.visible=false;
      if(heldBall) heldBall.visible=false;
      if(visual.state.loaded && model.morphTargetInfluences) {
        model.morphTargetInfluences[1]=kind==='celebrate'?.65:.10;
        model.morphTargetInfluences[2]=0;
      }
      if(kind==='celebrate') {
        const hop=Math.abs(Math.sin(p*TAU)), pump=Math.sin(p*TAU*2), sway=Math.sin(p*TAU);
        pelvis.position.set(sway*.025,.905+hop*.24,0);
        pelvis.rotation.set(0,sway*.14,sway*.055);
        chest.rotation.set(-.08-hop*.06,sway*.10,0);
        head.rotation.set(-.17-hop*.08,sway*.16,0);
        Rf.set(-.21,.061+hop*.20,-.03); Lf.set(.21,.061+hop*.20,.03);
        leg(b.right,Rf,kneeRight,hop*.32,-.09); leg(b.left,Lf,kneeLeft,hop*.32,.09);
        R.set(-.30-pump*.045,.72+pump*.09+hop*.06,.14);
        L.set(.30+pump*.045,.72-pump*.07+hop*.06,.14);
        arm(b.right,R,cheerRight,-.14,0,-.06);
        arm(b.left,L,cheerLeft,-.14,.04,.08);
      } else {
        const stride=Math.sin(p*TAU);
        const liftR=Math.max(0,Math.cos(p*TAU)), liftL=Math.max(0,-Math.cos(p*TAU));
        pelvis.position.set(stride*.018,.848-Math.abs(stride)*.024,0);
        pelvis.rotation.set(0,-stride*.05,stride*.032);
        chest.rotation.set(.25,stride*.04,0);
        head.rotation.set(.38,stride*.06,0);
        Rf.set(-.155,.061+liftR*.065,stride*.24); Lf.set(.155,.061+liftL*.065,-stride*.24);
        leg(b.right,Rf,kneeRight,liftR*.24,-.06); leg(b.left,Lf,kneeLeft,liftL*.24,.06);
        R.set(-.235,-.195,.055-stride*.09);
        L.set(.235,-.195,.055+stride*.09);
        arm(b.right,R,portraitRight,-.14,0,-.06);
        arm(b.left,L,portraitLeft,-.14,.04,.06);
      }
      baseLeft.copy(L); baseLeftQ.copy(desiredHand);
      untrackedPelvis.copy(pelvis.position); savedFlexR=0; savedFlexL=0;
      return group;
    }
    if(kind==='run')return role==='batter'||role==='runner'?runnerPose('sprint',progress):fieldPose('charge',progress);
    if(role==='runner')return runnerPose(kind==='idle'?'stand':kind,progress);
    if(role==='fielder'&&kind!=='portrait')return fieldPose(kind==='idle'?'ready':kind==='catch'?'receive':kind,progress);
    if(pitcherMotion&&((role==='pitcher'&&kind!=='run')||(role==='preview'&&(kind==='pitch'||kind==='set'||kind==='stretch')))) {
      if(gameBat)gameBat.visible=false;
      const stretch=kind==='set'||kind==='stretch',active=kind==='pitch'||kind==='stretch';
      const fingerPhase=stretch?(p*PITCH_STRETCH_DURATION+PITCH_DURATION-PITCH_STRETCH_DURATION)/PITCH_DURATION:p;
      visual.throwingGrip(active?
        1-.86*THREE.MathUtils.smoothstep(fingerPhase,PITCH_RELEASE-.009,PITCH_RELEASE+.042)*(1-THREE.MathUtils.smoothstep(fingerPhase,.88,1)):1);
      pitcherMotion(active?p:0,active,p,stretch);return group;
    }
    const wave=Math.sin(p*TAU), bob=wave*.008;
    let hipYaw=0,chestYaw=0,lean=.085,tilt=0,flexR=0,flexL=0;
    let headYaw=0,headPitch=-.025,gloveRoll=-.35;
    R.set(-.245,.032,.141); L.set(.222,.078,.151);
    Rf.set(-.18,.061,-.026); Lf.set(.18,.061,.056);
    pelvis.position.set(0,.905+bob,0);
    if ((role==='batter'&&kind!=='run')||(role==='preview'&&kind==='swing')) {
      if(visual.state.loaded && model.morphTargetInfluences) model.morphTargetInfluences[1]=1;
      readTrack(swingKeys,kind==='swing'?p:0,S);
      handle.set(S[0],S[1]+(kind==='idle'?bob:0),S[2]);
      direction.set(S[3],S[4],S[5]).normalize();
      pelvis.position.set(S[6],S[7]+(kind==='idle'?bob:0),S[8]);
      hipYaw=S[9]; chestYaw=S[10]; lean=S[11];
      R.copy(handle).addScaledVector(direction,.097); R.y+=.033;
      L.copy(handle); L.y+=.040;
      Rf.set(-.27,.061,-.055); Lf.set(.28,.061,.063);
      if (kind==='swing') flexR=.28*Math.sin(PI*p);
      gameBat.position.copy(handle); gameBat.scale.set(1,1,1);
      gameBat.quaternion.setFromUnitVectors(Y_UP,direction);
      gameBat.visible=true;
      headYaw=.93-(hipYaw+chestYaw)*.45;
      headPitch=-.01;
    } else if (role==='preview'||kind==='portrait') {
      if(gameBat)gameBat.visible=false;
      pelvis.position.set(.026+wave*.003,.927+bob*.32,-.017);
      Rf.set(-.156,.061,-.034);Lf.set(.134,.061,.060);
      R.set(-.274,-.166,.063);L.set(.284,-.165,.052);
      lean=.029;tilt=-.025;chestYaw=-.032;headYaw=.024+wave*.021;gloveRoll=.07;headPitch=-.016;
    } else if (role==='catcher') {
      const reach=kind==='catch'?Math.sin(PI*p):0;
      pelvis.position.set(.025*reach,.500+bob,-.152);
      Rf.set(-.29,.062,.035); Lf.set(.29,.062,.030);
      lean=.19; tilt=.025*reach;
      R.set(-.133,.074,.126);
      L.set(.122-reach*.067,.33+reach*.05,.35+reach*.12);
      gloveRoll=.08; headPitch=-.10;
    } else {
      const reach=kind==='catch'?Math.sin(PI*p):0;
      pelvis.position.set(-.035*reach,.775+bob-.077*reach,-.050);
      lean=.27-.12*reach; Rf.set(-.26,.061,-.006); Lf.set(.25,.061,.055);
      L.set(.145-.13*reach,.025+.31*reach,.26+.16*reach);
      R.set(-.17,.006+.12*reach,.23+.025*reach);
      gloveRoll=.11+.22*reach; headPitch=-.16;
    }
    pelvis.rotation.set(0,hipYaw,tilt);
    chest.rotation.set(lean,chestYaw,0);
    head.rotation.set(headPitch-lean*.40,headYaw,0);
    leg(b.right,Rf,kneeRight,flexR,-.09); leg(b.left,Lf,kneeLeft,flexL,.09);
    const portrait=role==='preview'||kind==='portrait';
    arm(b.right,R,portrait?portraitRight:bendRight,-.18,0,role==='batter'?.18:-.10);
    arm(b.left,L,portrait?portraitLeft:bendLeft,role==='catcher'?-.10:-.20,.04,gloveRoll);
    baseLeft.copy(L); baseLeftQ.copy(desiredHand);
    untrackedPelvis.copy(pelvis.position); savedFlexR=flexR; savedFlexL=flexL;
    if (heldBall) heldBall.visible=true;
    return group;
  }
  function rightHandWorld(out=pitchOrigin) {
    rightHand.updateWorldMatrix(true,false);
    return out.copy(handOffset).applyMatrix4(rightHand.matrixWorld);
  }
  function batTipWorld(out=swingOrigin) {
    if (!gameBat) return rightHandWorld(out);
    gameBat.updateWorldMatrix(true,false);
    return out.set(0,BAT_END,0).applyMatrix4(gameBat.matrixWorld);
  }
  function glovePocketWorld(out=pocketResult) {
    leftHand.updateWorldMatrix(true,false);
    return out.copy(pocketOffset).applyMatrix4(leftHand.matrixWorld);
  }
  // The knuckle row crosses the handle, with opposing palms and both wrists
  // on the shoulder side of the grip. IK solves to the wrist, not the palm's centre.
  function wristAt(side,along,sign,point,orientation,from=bones[side.upper].position) {
    anchor.copy(handle).addScaledVector(direction,along);
    axisX.copy(direction).multiplyScalar(sign);
    axisY.copy(from).sub(anchor);
    axisY.addScaledVector(axisX,-axisY.dot(axisX));
    if (axisY.lengthSq()<.00005) {
      axisY.set(0,1,0).addScaledVector(axisX,-axisX.y);
      if (axisY.lengthSq()<.00005) axisY.set(0,0,1).addScaledVector(axisX,-axisX.z);
    }
    axisY.normalize(); axisZ.crossVectors(axisX,axisY).normalize();
    orientation.setFromRotationMatrix(wristBasis.makeBasis(axisX,axisY,axisZ));
    point.copy(anchor).sub(offset.copy(gripKnuckles).applyQuaternion(orientation));
  }
  const wristGuide=v();
  function fitForearm(side,hand,point,bend,rotation,along,sign){
    const upper=bones[side.upper],fore=bones[side.fore];
    solveLimb(upper,fore,hand,point,bend,.300,.263,rotation);
    // Orient the heel of the glove towards the elbow while the fingers stay
    // perpendicular to the handle. Use the solved elbow, in chest space.
    wristGuide.copy(fore.position).applyQuaternion(upper.quaternion).add(upper.position);
    wristAt(side,along,sign,point,rotation,wristGuide);
    solveLimb(upper,fore,hand,point,bend,.300,.263,rotation);
  }
  function trackBat(worldGrip,worldTip) {
    if (!gameBat || !worldGrip || !worldTip || !Number.isFinite(
        worldGrip.x+worldGrip.y+worldGrip.z+worldTip.x+worldTip.y+worldTip.z)) return false;
    pelvis.position.copy(untrackedPelvis);
    let span=0;
    for (let step=0;step<4;step++) {
      chest.updateWorldMatrix(true,false);
      chestInverse.copy(chest.matrixWorld).invert();
      handle.copy(worldGrip).applyMatrix4(chestInverse);
      direction.copy(worldTip).applyMatrix4(chestInverse).sub(handle);
      span=direction.length();
      if (span<.001) return false;
      direction.multiplyScalar(1/span);
      wristAt(b.right,.103,1,R,rightQ); wristAt(b.left,.031,-1,L,leftQ);
      if (step===3) break;
      leanToward.set(0,0,0);
      for (const [side,point] of trackingHands) {
        limbGap.copy(point).sub(bones[side.upper].position);
        const distance=limbGap.length(), excess=distance-.554;
        if (excess>0 && excess*excess>leanToward.lengthSq()) leanToward.copy(limbGap).multiplyScalar(excess/distance);
      }
      if (leanToward.lengthSq()<.000001) break;
      bodyQ.copy(pelvis.quaternion).multiply(chest.quaternion);
      pelvis.position.add(leanToward.applyQuaternion(bodyQ));
      pelvis.position.x=THREE.MathUtils.clamp(pelvis.position.x,untrackedPelvis.x-.39,untrackedPelvis.x+.39);
      pelvis.position.y=THREE.MathUtils.clamp(pelvis.position.y,.305,1.012);
      pelvis.position.z=THREE.MathUtils.clamp(pelvis.position.z,untrackedPelvis.z-.38,untrackedPelvis.z+.38);
    }
    leg(b.right,Rf,kneeRight,savedFlexR,-.09); leg(b.left,Lf,kneeLeft,savedFlexL,.09);
    fitForearm(b.right,rightHand,R,bendRight,rightQ,.103,1);
    fitForearm(b.left,leftHand,L,bendLeft,leftQ,.031,-1);
    gameBat.visible=true; gameBat.position.copy(handle); gameBat.scale.set(1,span/BAT_END,1);
    gameBat.quaternion.setFromUnitVectors(Y_UP,direction);
    return true;
  }
  function trackCatch(worldPoint,amount=1) {
    if (role!=='catcher'||!worldPoint||!Number.isFinite(worldPoint.x+worldPoint.y+worldPoint.z)) return false;
    const blend=THREE.MathUtils.clamp(Number.isFinite(amount)?amount:1,0,1);
    pelvis.position.copy(untrackedPelvis);
    chest.updateWorldMatrix(true,false);
    chestInverse.copy(chest.matrixWorld).invert();
    pocketLocal.copy(worldPoint).applyMatrix4(chestInverse);
    // Turn the pocket out toward the incoming pitch and roll the thumb on a
    // low or backhand catch. The tracking target is the pocket, not the wrist.
    const roll=THREE.MathUtils.clamp(.16+.59*(pocketLocal.x-.12)+.39*(.26-pocketLocal.y),-.58,.62);
    const yaw=THREE.MathUtils.clamp((pocketLocal.x-.12)*.40,-.26,.28);
    pocketTilt.setFromEuler(scratchEuler.set(-chest.rotation.x+.035,yaw,roll));
    leftQ.copy(baseLeftQ).slerp(pocketTilt,blend);
    pocketWorld.copy(pocketOffset).applyQuaternion(baseLeftQ).add(baseLeft).applyMatrix4(chest.matrixWorld).lerp(worldPoint,blend);
    for (let step=0;step<4;step++) {
      chest.updateWorldMatrix(true,false);
      chestInverse.copy(chest.matrixWorld).invert();
      L.copy(pocketWorld).applyMatrix4(chestInverse).sub(offset.copy(pocketOffset).applyQuaternion(leftQ));
      limbGap.copy(L).sub(bones[b.left.upper].position);
      const distance=limbGap.length();
      if (step===3||distance<=.554) break;
      bodyQ.copy(pelvis.quaternion).multiply(chest.quaternion);
      pelvis.position.add(limbGap.multiplyScalar((distance-.554)/distance).applyQuaternion(bodyQ));
      pelvis.position.x=THREE.MathUtils.clamp(pelvis.position.x,untrackedPelvis.x-.29,untrackedPelvis.x+.29);
      pelvis.position.y=THREE.MathUtils.clamp(pelvis.position.y,.34,.83);
      pelvis.position.z=THREE.MathUtils.clamp(pelvis.position.z,untrackedPelvis.z-.12,untrackedPelvis.z+.24);
    }
    leg(b.right,Rf,kneeRight,savedFlexR,-.09); leg(b.left,Lf,kneeLeft,savedFlexL,.09);
    solveLimb(bones[b.left.upper],bones[b.left.fore],leftHand,L,bendLeft,.300,.263,leftQ);
    return true;
  }
  pose('idle',0);
  function setAppearance(changes={}){
    look=playerLook(changes??{},look);
    const palette=uniformPalette(look);
    procColors?.paint(look,palette);gear?.paint(look,palette);distantColors?.paint(look,palette);visual.apply(look);
    return visual.ready;
  }
  setAppearance(look);
  return {root:group,pose,fieldPose,runnerPose,runnerTouchWorld:fieldMotion.runnerTouchWorld,trackBat,trackCatch,rightHand,leftHand,rightHandWorld,batTipWorld,glovePocketWorld,
    bat:gameBat,glove:mitt,heldBall,head,setFirstPerson,get firstPerson(){return !!visual.state.hideHead;},setAppearance,
    ready:Promise.all([visual.ready,mitt?mitt.userData.ready:Promise.resolve(true)]).then(([parts,glove])=>Boolean(parts&&glove))};
}
