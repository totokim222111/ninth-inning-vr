import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeLighting, floodBanks, groundMaterials, lightParkMaterial, lightTarget, playerLighting, sunDirection } from './park-lighting.js';
import { STADIUM_THEMES, WEATHER_PRESETS } from './stadiums.js';
import { drawTeamCrest } from './team-crests.js';
import { createThemeBackdrops } from './park-backdrops.js';
import { createParkMaterials, createThemeSignageTexture } from './park-materials.js';
import { createDugoutCrew, DUGOUT_LIGHTS } from './park-dugout.js';
import {parkVisibility} from './park-visibility.js';
import {fenceDistance,parkRing,wallPanels} from './park-boundary.js';
export {fenceDistance};

const PI = Math.PI;
const DEG = PI / 180;
const TARGET_WIDTH=8.8,TARGET_HEIGHT=3.6,TARGET_DEPTH=.24;
export const OUTFIELD_TARGETS=[
  ['atlas','아틀라스 배트',-27,1800,1,260,'#c06e45'],
  ['harbor','하버 스포츠',0,2800,1.5,400,'#378a86'],
  ['marine','마린 기어',27,1800,1,260,'#50779e']
].map(([id,name,angle,bonus,fame,fans,color],sector)=>{
  const a=angle*DEG, distance=fenceDistance(a)-.65;
  const x=Math.sin(a)*distance,z=-Math.cos(a)*distance;
  return {id,name,sector,bonus,fame,fans,color,x,y:4.45,z,
    tangent:{x:Math.cos(a),z:Math.sin(a)},outward:{x:Math.sin(a),z:-Math.cos(a)},
    width:TARGET_WIDTH,height:TARGET_HEIGHT,depth:TARGET_DEPTH};
});

export function checkOutfieldTargetHit(prev,cur){
  if(!prev||!cur||Math.hypot(cur.x,cur.z)<96)return null;
  for(const target of OUTFIELD_TARGETS){
    const local=p=>{
      const x=p.x-target.x,z=p.z-target.z;
      return [x*target.tangent.x+z*target.tangent.z,p.y-target.y,x*target.outward.x+z*target.outward.z];
    };
    const from=local(prev),to=local(cur);
    if(to[2]<=from[2])continue;
    let enter=0,exit=1;
    const half=[target.width/2,target.height/2,target.depth/2];
    for(let axis=0;axis<3&&enter<=exit;axis++){
      const delta=to[axis]-from[axis],h=half[axis];
      if(Math.abs(delta)<1e-9){
        if(Math.abs(from[axis])>h)enter=Infinity;
      }else{
        const a=(-h-from[axis])/delta,b=(h-from[axis])/delta;
        enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
      }
    }
    if(enter<=exit)return target;
  }
  return null;
}

const UP = new THREE.Vector3(0, 1, 0);
const ZERO_ROTATION = new THREE.Quaternion();
const asset = (file) => new URL(`../assets/park/${file}`, import.meta.url).href;
const palette = new Map();

function color(hex) {
  if (!palette.has(hex)) palette.set(hex, new THREE.Color(hex));
  return palette.get(hex);
}

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function transform(x, y, z, sx, sy, sz, q = ZERO_ROTATION) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x,y,z), q, new THREE.Vector3(sx,sy,sz));
}

function yaw(radians) {
  return new THREE.Quaternion().setFromAxisAngle(UP, radians);
}

class Instances {
  constructor(geometry, material, name) {
    this.geometry = geometry;
    this.material = material;
    this.name = name;
    this.matrices = [];
    this.colors = [];
  }

  shape(x,y,z,sx,sy,sz,tint,rotation = ZERO_ROTATION) {
    this.matrices.push(transform(x,y,z,sx,sy,sz,rotation));
    this.colors.push(color(tint));
  }

  beam(a,b,w,d,tint) {
    const v = new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length = v.length();
    if (length < .0001) return;
    const rotation = new THREE.Quaternion().setFromUnitVectors(UP,v.divideScalar(length));
    this.shape((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,w,length,d,tint,rotation);
  }

  mount(parent) {
    if (!this.matrices.length) return null;
    const object = new THREE.InstancedMesh(this.geometry,this.material,this.matrices.length);
    object.name = this.name;
    this.matrices.forEach((m,i) => { object.setMatrixAt(i,m); object.setColorAt(i,this.colors[i]); });
    object.computeBoundingSphere();
    parent.add(object);
    return object;
  }
}

// Static, vertex-colored surfaces share one draw call per material. Four positions per
// quad make the hard silhouettes at risers, parapets and the padded wall deliberate.
class Surfaces {
  constructor() {
    this.positions = []; this.colors = []; this.uvs = []; this.indices = [];
    this.tagged = [];
  }

  // shade: per-corner occlusion baked into the vertex colour (a,b,c,d order).
  // seed: one value shared by the four corners, for per-quad shader animation.
  quad(a,b,c,d,tint = '#ffffff',uv = [0,0,1,1],tag = null,shade = null,seed = null) {
    const index = this.positions.length / 3;
    this.positions.push(...a,...b,...c,...d);
    const ink = color(tint);
    for (let i=0; i<4; i++) { const k = shade ? shade[i] : 1; this.colors.push(ink.r*k,ink.g*k,ink.b*k); }
    this.uvs.push(uv[0],uv[1],uv[2],uv[1],uv[2],uv[3],uv[0],uv[3]);
    this.indices.push(index,index+1,index+2,index,index+2,index+3);
    if (tag !== null) this.tagged.push([index, tag, shade]);
    if (seed !== null) { this.seeds ??= []; for (let i=0; i<4; i++) this.seeds.push(seed,0); }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uvs,2));
    if (this.seeds) g.setAttribute('fanSeed',new THREE.Float32BufferAttribute(this.seeds,2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

const _recolorTmp = new THREE.Color();
function recolorTagged(mesh, tagged, resolveHex) {
  if (!mesh || !tagged?.length) return;
  const attr = mesh.geometry.getAttribute('color');
  if (!attr) return;
  for (let i = 0; i < tagged.length; i++) {
    const [index, tag, shade] = tagged[i];
    const hex = resolveHex(tag);
    if (!hex) continue;
    _recolorTmp.set(hex);
    for (let k = 0; k < 4; k++) {
      const s = shade ? shade[k] : 1;
      attr.setXYZ(index + k, _recolorTmp.r*s, _recolorTmp.g*s, _recolorTmp.b*s);
    }
  }
  attr.needsUpdate = true;
}

function darkenHex(hex, mult) {
  const c = new THREE.Color(hex).multiplyScalar(mult);
  c.r = Math.min(1, c.r); c.g = Math.min(1, c.g); c.b = Math.min(1, c.b);
  return '#' + c.getHexString();
}

function addSurface(parent, layer, material, name) {
  if (!layer.indices.length) return null;
  const obj = new THREE.Mesh(layer.geometry(),material);
  obj.name = name;
  parent.add(obj);
  return obj;
}

function makeSponsorTargets(parent){
  const layer=new Surfaces(),canvas=document.createElement('canvas');
  const tile=256;
  canvas.width=1024;canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#344e4e';ctx.fillRect(768,0,256,128);
  for(const [i,target] of OUTFIELD_TARGETS.entries()){
    const x=i*tile;
    ctx.fillStyle='#122f35';ctx.fillRect(x,0,tile,128);
    ctx.strokeStyle=target.color;ctx.lineWidth=5;ctx.strokeRect(x+4,4,tile-8,120);
    for(const [radius,fill] of [[42,'#f5e8c3'],[32,target.color],[22,'#f5e8c3'],[11,target.color]]){
      ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(x+63,64,radius*.82,radius,0,0,2*PI);ctx.fill();
    }
    ctx.fillStyle='#f5e8c3';ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.font='800 27px "Malgun Gothic", sans-serif';ctx.fillText(target.name,x+108,52,134);
    ctx.font='700 22px Arial, sans-serif';ctx.fillText('+$'+target.bonus.toLocaleString('en-US'),x+108,84,134);
    const point=(u,v,d=0)=>[target.x+u*target.tangent.x+d*target.outward.x,target.y+v,
      target.z+u*target.tangent.z+d*target.outward.z];
    const w=target.width/2,h=target.height/2;
    layer.quad(point(-w,-h),point(w,-h),point(w,h),point(-w,h),'#ffffff',[(x+.5)/1024,0,(x+tile-.5)/1024,1]);
    for(const u of [-w*.68,w*.68]){
      layer.quad(point(u-.13,-h-.33,.3),point(u+.13,-h-.33,.3),point(u+.13,-h+.18),point(u-.13,-h+.18),'#ffffff',[.8,0,.99,1]);
    }
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  return addSurface(parent,layer,new THREE.MeshBasicMaterial({map}),'Outfield sponsor targets');
}

const corner = (p,r,h) => [p.x+p.nx*r,h,p.z+p.nz*r];
const inwardAngle = (p) => Math.atan2(p.nx,p.nz);

function makeSky(parent, cloudMap, skyUniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      cloudMap:{value:cloudMap},noiseField:{value:skyUniforms.noiseField},
      sunDir:skyUniforms.sunDir,
      night:skyUniforms.night,
      sunset:skyUniforms.sunset,
      overcast:skyUniforms.overcast,
      rain:skyUniforms.rain,
      semiReal:skyUniforms.semiReal
    },
    side:THREE.BackSide,depthWrite:false,depthTest:true,
    vertexShader:`varying vec3 dir;
      void main(){ dir=position; vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww; }`,
    fragmentShader:`uniform sampler2D cloudMap,noiseField; uniform float night, sunset, overcast, rain, semiReal; uniform vec3 sunDir; varying vec3 dir;
      float hash(vec2 p){return fract(sin(dot(p,vec2(137.13,71.79)))*18712.32);}
      void main(){
        vec3 d=normalize(dir); float h=clamp(d.y,0.,1.);
        float az=atan(d.x,-d.z)*.15915494+.5;
        float elev=asin(h)*.63661977;
        vec2 cloudUV=vec2(az,elev),dx=dFdx(cloudUV),dy=dFdy(cloudUV);
        dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
        vec3 mask=textureGrad(cloudMap,cloudUV,dx,dy).rgb;
        // Shared packed, periodic noise is filtered by the lens footprint. Three
        // samples give density, edge erosion and sunward optical depth. No
        // trigonometric octave loop on either eye or on a mobile screen.
        vec2 skyP=d.xz/(max(h,.045)+.135)*.223+vec2(.29,-.17);
        float base=texture2D(noiseField,skyP).b;
        float fine=texture2D(noiseField,mat2(1.74,-2.12,2.12,1.74)*skyP+vec2(.42,.19)).b;
        float lit=texture2D(noiseField,skyP+sunDir.xz*.031).b;
        float coverage=mix(.51,.33,overcast);
        float wisps=smoothstep(coverage,coverage+.175,base*.72+fine*.28+(mask.b-.5)*.075);
        wisps*=smoothstep(.11,.45,h)*(1.-smoothstep(.76,1.,h)*.52);
        float bank=mask.r*(.92+.08*mask.b);
        float procMask=max(bank,wisps*.86);
        float procLight=clamp(mix(.49+(base-lit)*1.88+.23*h,mask.g,bank)+(fine-.5)*.69,.05,1.);
        float cloudAmt=mix(mask.r,procMask,semiReal);
        float cloudLit=mix(mask.g,procLight,semiReal);

        float sunAngle=max(dot(d,sunDir),0.);
        vec3 day=mix(vec3(.66,.84,.91),vec3(.046,.278,.645),pow(h,.35));
        day=mix(day,vec3(.032,.161,.395),smoothstep(.15,1.,h));
        day+=vec3(.54,.32,.155)*pow(sunAngle,13.);
        vec3 cloud=mix(vec3(.285,.418,.585),vec3(1.25,1.18,1.04),cloudLit);
        day=mix(day,cloud,cloudAmt*.95);
        day+=vec3(1.9,1.24,.56)*pow(sunAngle,750.)*(1.-cloudAmt*.82);
        day+=vec3(32.,24.,12.)*smoothstep(.99984,.999975,sunAngle)*(1.-cloudAmt*.86);
        vec3 dusk=mix(vec3(.049,.083,.117),vec3(.004,.011,.034),pow(h,.28));
        dusk=mix(dusk,vec3(.0018,.0042,.016),smoothstep(.25,1.,h));
        float moon=max(dot(d,normalize(vec3(.40,.58,-.72))),0.);
        dusk+=vec3(.075,.103,.14)*pow(moon,35.)+vec3(.74,.82,.88)*smoothstep(.99989,.99997,moon);
        vec2 grid=vec2(az,elev)*vec2(730.,235.);
        float star=(1.-smoothstep(.018,.15,length(fract(grid)-.5)))*step(.983,hash(floor(grid)))*smoothstep(.12,.7,h);
        dusk+=vec3(.63,.69,.73)*star*(1.-cloudAmt*.85);
        dusk=mix(dusk,vec3(.011,.021,.047)+vec3(.026,.037,.053)*cloudLit,cloudAmt*.77);
        // Golden cloud rims cool to violet above the amber coastal horizon.
        vec3 sunSky=mix(vec3(1.22,.56,.215),vec3(.675,.209,.235),smoothstep(.01,.44,h));
        sunSky=mix(sunSky,vec3(.082,.097,.263),smoothstep(.13,.81,h));
        sunSky+=vec3(.91,.39,.124)*pow(sunAngle,9.);
        vec3 sunCloud=mix(vec3(.196,.101,.201),vec3(1.38,.687,.297),cloudLit);
        sunSky=mix(sunSky,sunCloud,cloudAmt*.93);
        sunSky+=vec3(2.8,1.35,.42)*pow(sunAngle,320.)*(1.-cloudAmt*.72);
        sunSky+=vec3(22.,12.,4.5)*smoothstep(.99972,.99994,sunAngle)*(1.-cloudAmt*.80);
        // Marine overcast & stormy rain sky presets (silky procedural storm clouds)
        float softCloud=mix(smoothstep(.04,.82,mask.r),clamp(procMask*1.25+.18,0.,1.),semiReal);
        vec3 overSky=mix(vec3(.62,.70,.74),vec3(.38,.48,.55),pow(h,.44));
        vec3 overCloud=mix(vec3(.38,.46,.52),vec3(.78,.84,.87),cloudLit);
        overSky=mix(overSky,overCloud,mix(.22,.88,softCloud));
        vec3 rainSky=mix(vec3(.22,.30,.36),vec3(.11,.17,.24),pow(h,.42));
        vec3 rainCloud=mix(vec3(.14,.21,.27),vec3(.34,.42,.48),cloudLit);
        rainSky=mix(rainSky,rainCloud,mix(.26,.92,softCloud));
        float coast=az*6.2831853;
        float farRidge=.040+.012*sin(coast*4.+.7)+.008*sin(coast*9.)+.003*sin(coast*27.)+.0025*sin(coast*77.);
        float nearRidge=.015+.006*sin(coast*5.-.8)+.004*sin(coast*13.)+.0019*sin(coast*43.);
        float ridge1=(1.-smoothstep(farRidge-.0018,farRidge+.0024,d.y))*mix(1.,.42,semiReal);
        float ridge2=(1.-smoothstep(nearRidge-.0017,nearRidge+.0018,d.y))*mix(1.,.45,semiReal);
        day=mix(day,vec3(.43,.55,.49),ridge1*.92);day=mix(day,vec3(.32,.45,.38),ridge2*.83);
        dusk=mix(dusk,vec3(.037,.063,.073),ridge1);dusk=mix(dusk,vec3(.024,.044,.050),ridge2);
        sunSky=mix(sunSky,vec3(.25,.15,.22),ridge1*.92);sunSky=mix(sunSky,vec3(.17,.10,.17),ridge2*.85);
        overSky=mix(overSky,vec3(.30,.38,.41),ridge1*.90);overSky=mix(overSky,vec3(.22,.30,.33),ridge2*.84);
        rainSky=mix(rainSky,vec3(.10,.15,.18),ridge1*.94);rainSky=mix(rainSky,vec3(.07,.11,.14),ridge2*.88);
        vec3 col=mix(day,dusk,night);
        col=mix(col,sunSky,sunset);
        col=mix(col,overSky,overcast*(1.-rain));
        col=mix(col,rainSky,rain);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1,24,14),material);
  sky.name='Sea air and coastal cloud banks';sky.frustumCulled=false;sky.renderOrder=998;
  parent.add(sky);
}

function makeField(parent,mats,boxes,cleat,lightState) {
  const field=new THREE.Mesh(new THREE.PlaneGeometry(380,370),mats.grass);
  field.rotation.x=-PI/2; field.position.set(0,-.006,-39);field.name='Mown diamond';field.receiveShadow=true;parent.add(field);
  // A raised 18-foot earthen mound. The forward face descends gently toward home.
  const mound=new Surfaces(); const count=32; const rings=8;
  function moundPoint(theta,i) {
    const r=2.745*i/rings; const x=Math.cos(theta)*r, z=Math.sin(theta)*r-18.0;
    const centerDist=Math.hypot(x,(z+18.30)*1.07);
    const h=.254*(1-THREE.MathUtils.smoothstep(centerDist,.65,2.42));
    return [x,.008+h,z];
  }
  for(let i=0;i<count;i++) for (let j=0;j<rings;j++) {
    const a=i*2*PI/count,b=(i+1)*2*PI/count;
    mound.quad(moundPoint(a,j),moundPoint(b,j),moundPoint(b,j+1),moundPoint(a,j+1));
  }
  addSurface(parent,mound,mats.clay,'Regulation pitching mound').receiveShadow=true;
  boxes.shape(0,.265,-18.44,.61,.029,.152,'#e7e1c6');
  const chalk=new Surfaces();
  function stripe(x1,z1,x2,z2,width,h=.010) {
    const dx=x2-x1,dz=z2-z1,l=Math.hypot(dx,dz),tx=-dz/l*width*.5,tz=dx/l*width*.5;
    chalk.quad([x1-tx,h,z1-tz],[x2-tx,h,z2-tz],[x2+tx,h,z2+tz],[x1+tx,h,z1+tz]);
  }
  for(const side of [-1,1]){
    const d=fenceDistance(PI/4)/Math.sqrt(2);
    stripe(side*.205,-.195,side*d,-d,.075);
    const a=side*.37,b=side*1.59,z1=-.926,z2=.906;
    stripe(a,z1,b,z1,.051);stripe(a,z2,b,z2,.051);stripe(a,z1,a,z2,.051);stripe(b,z1,b,z2,.051);
    stripe(side*.55,.96,side*.55,2.61,.038);
    const u=new THREE.Vector2(side*.7071,-.7071),v=new THREE.Vector2(side*.7071,.7071);
    const coach=new THREE.Vector2(side*18.1,-12.85);
    const c1=coach.clone().addScaledVector(u,-3),c2=coach.clone().addScaledVector(u,4),c3=c1.clone().addScaledVector(v,1.35),c4=c2.clone().addScaledVector(v,1.35);
    stripe(c1.x,c1.y,c2.x,c2.y,.065);stripe(c1.x,c1.y,c3.x,c3.y,.065);stripe(c2.x,c2.y,c4.x,c4.y,.065);
  }
  stripe(-.55,2.61,.55,2.61,.038);
  addSurface(parent,chalk,mats.chalk,'Chalk foul lines and batter boxes').receiveShadow=true;
  const plate=new THREE.Shape();
  [[-.216,.216],[.216,.216],[.216,0],[0,-.216],[-.216,0]].forEach(([x,s],i)=>i?plate.lineTo(x,s):plate.moveTo(x,s));
  plate.closePath();
  const home=new THREE.Mesh(new THREE.ExtrudeGeometry(plate,{depth:.018,bevelEnabled:true,bevelSegments:1,bevelSize:.004,bevelThickness:.003}),mats.chalk);
  home.rotation.x=-PI/2;home.position.y=.012;home.name='Home plate';home.receiveShadow=true;parent.add(home);
  const locations=[[19.394,-19.394],[0,-38.789],[-19.394,-19.394]];
  for(const [x,z] of locations){
    boxes.shape(x,.04,z,.452,.073,.452,'#cfcab3',yaw(PI/4));
    boxes.shape(x,.076,z,.414,.072,.414,'#eee5cd',yaw(PI/4));
    boxes.shape(x,.107,z,.345,.034,.345,'#f4ebd6',yaw(PI/4));
  }
  const marks=new Surfaces(); const baked=randomSource(2511);
  for(const side of [-1,1])for(let i=0;i<9;i++){
    const x=side*(.81+(baked()-.5)*.55),z=(i%2===0?-.34:.42)+(baked()-.5)*.42;
    const angle=side*(.5+baked()*.65),w=.09,l=.162;
    const p=(u,v)=>[x+Math.cos(angle)*u-Math.sin(angle)*v,.008,z+Math.sin(angle)*u+Math.cos(angle)*v];
    marks.quad(p(-w,l),p(w,l),p(w,-l),p(-w,-l));
  }
  addSurface(parent,marks,new THREE.MeshBasicMaterial({map:cleat,transparent:true,opacity:.77,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true}), 'Batter cleat impressions');
}

function facadeAtlas() {
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=512;
  const c=canvas.getContext('2d');
  const labels=[
    ['HARBOR  FIELD','#133b42','#e5d3a0'],['PORTSIDE  COFFEE','#b35b45','#fff0cf'],
    ['NORTH  QUAY','#dfc49b','#193c46'],['TIDEWAY  RAIL','#2e5c62','#e5ead2'],
    ['BAY  ATHLETIC','#b69759','#203c42'],['HARBOR  FIELD','#275a54','#eae5ca'],
    ['DEEPWATER','#304f65','#deece1'],['UNION  DOCKS','#c78555','#203a41']
  ];
  labels.forEach(([title,bg,fg],i)=>{
    const x=(i%2)*768,y=Math.floor(i/2)*128;
    c.fillStyle=bg;c.fillRect(x,y,768,128);
    c.fillStyle=fg;c.globalAlpha=.55;c.fillRect(x+18,y+13,732,2);c.fillRect(x+18,y+113,732,2);c.globalAlpha=1;
    c.save();c.translate(x+58,y+64);c.strokeStyle=fg;c.fillStyle=fg;c.lineWidth=4;
    if(i%3===0){c.strokeRect(-19,-19,38,38);c.beginPath();c.moveTo(-11,8);c.lineTo(-11,-8);c.moveTo(11,8);c.lineTo(11,-8);c.moveTo(-11,0);c.lineTo(11,0);c.stroke();}
    else if(i%3===1){c.rotate(PI/4);c.fillRect(-15,-15,30,30);c.fillStyle=bg;c.fillRect(-7,-7,14,14);}
    else {c.beginPath();c.arc(0,0,19,.30,2.90);c.arc(0,0,19,3.44,5.99);c.stroke();c.fillRect(-11,-2,22,4);}
    c.restore();
    c.fillStyle=fg;c.textBaseline='middle';c.textAlign='center';c.font='800 55px Arial, sans-serif';
    c.fillText(title,x+408,y+67,617);
  });
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}

function signUV(i) {
  return [(i%2)*.5+.001,1-(Math.floor(i/2)+1)*.25+.003,(i%2+1)*.5-.001,1-Math.floor(i/2)*.25-.003];
}

function makeBowl(parent,ring,mats,architecture,boxes,peopleMap,fanMaterial,lightState) {
  const colorLayer=new Surfaces(),people=new Surfaces(),track=new Surfaces(),ads=new Surfaces();
  const padLayer=new Surfaces(),glassLayer=new Surfaces();
  const canopyMatrices=[],dugoutMatrices=[];
  const random=randomSource(42701),fanRandom=randomSource(9917);
  const sectors=Math.round(ring.total/10.65),pitch=ring.total/sectors;
  const pads=wallPanels.length;
  const fanTints=['#ffffff','#eef0eb','#fff4de','#f0f3ef','#eff0e8'];
  const seats=['#216662','#316d66','#477c73','#345f66','#567d73'];
  const padsColor=['#296754','#286451','#2d6e59','#296955','#33735e'];
  const net=[];
  const isFair=(p)=>p.z < -50 && Math.abs(Math.atan2(p.x,-p.z))<PI*.2515;
  const height=(p)=>isFair(p)?2.65:1.28;
  // Poured concrete is surveyed in metres so the formwork bands keep one scale on
  // every riser and tread, and each step darkens into the corner it meets.
  const POUR=3.3,riserShade=[.64,.64,1,1],treadShade=[1,1,.70,.70];
  function pourUV(a,b,r,v0,v1){
    const ax=a.x+a.nx*r,az=a.z+a.nz*r,u=(ax*a.tx+az*a.tz)/POUR;
    return [u,v0/POUR,u+Math.hypot(b.x+b.nx*r-ax,b.z+b.nz*r-az)/POUR,v1/POUR];
  }
  function face(layer,a,b,r,y0,y1,tint,uv,tag=null) {
    const poured=layer===colorLayer&&!uv;
    layer.quad(corner(a,r,y0),corner(b,r,y0),corner(b,r,y1),corner(a,r,y1),tint,poured?pourUV(a,b,r,y0,y1):uv,tag,poured?riserShade:null);
  }
  function top(layer,a,b,r0,r1,y,tint,tag=null,uv){
    const poured=layer===colorLayer;
    layer.quad(corner(a,r0,y),corner(b,r0,y),corner(b,r1,y),corner(a,r1,y),tint,poured?pourUV(a,b,r0,r0,r1):uv,tag,poured?treadShade:null);
  }
  // Trim strips sample a clean patch of the vinyl sheet instead of squeezing the
  // whole quilted panel, seams and clay splash included, into a hand-high band.
  const trimUV=[.36,.60,.39,.63];
  for(let j=0;j<pads;j++) {
    const a=wallPanels[j],b=wallPanels[(j+1)%pads],m=ring.at(ring.total*(j+.5)/pads);
    const wall=height(m),fair=isFair(m);
    face(padLayer,a,b,0,0,wall,padsColor[j%padsColor.length],undefined,'pad:'+(j%5));
    face(padLayer,a,b,-.045,.11,.21,'#245745',trimUV,'padDark');
    const seam=ring.at(ring.total*(j+.975)/pads);
    face(padLayer,seam,b,-.015,.12,wall-.1,'#205641',undefined,'padSeam');
    face(padLayer,a,b,-.055,wall-.14,wall+.045,fair?'#ffda3d':'#486d5c',trimUV,fair?'fairTop':'foulTrim');
    top(padLayer,a,b,-.065,.34,wall+.048,fair?'#ffe566':'#396954',fair?'fairTop':'foulTrim',trimUV);
    top(track,a,b,fair?-4.6:-1.15,.3,.013,'#ffffff');
  }
  function rows(start,count,front,base,section,sectionIndex,occupancy) {
    const sectorCurve=Array.from({length:3},(_,k)=>ring.at(start+pitch*k/2));
    const sittingCurve=Array.from({length:3},(_,k)=>ring.at(start+.53+(pitch-1.)*k/2));
    const entireA=sectorCurve[0],entireB=sectorCurve.at(-1);
    const seatColor=seats[sectionIndex%seats.length];
    for(let j=0;j<count;j++){
      const r=front+j*.79,h=base+j*.416;
      let width=0;
      for(let k=0;k<2;k++){
        const a=sectorCurve[k],b=sectorCurve[k+1],sa=sittingCurve[k],sb=sittingCurve[k+1];
        top(colorLayer,a,b,r,r+.81,h,j%3===0?'#aea491':'#a49b88');
        face(colorLayer,a,b,r,h-.416,h,'#737b71');
        face(colorLayer,sa,sb,r+.54,h+.07,h+.40,seatColor,undefined,'seat:'+(sectionIndex%5));
        top(colorLayer,sa,sb,r+.27,r+.60,h+.16,'#3c756e','seat:'+((sectionIndex+1)%5));
        width+=Math.hypot(sa.x-sb.x+(sa.nx-sb.nx)*r,sa.z-sb.z+(sa.nz-sb.nz)*r);
      }
      const seatsAcross=Math.max(2,Math.round(width/.60));
      for(let s=0;s<seatsAcross;s++){
        const draw=random(); if(draw>occupancy)continue;
        const across=start+.67+(s+.5+(random()-.5)*.17)*(pitch-1.32)/seatsAcross;
        const place=ring.at(across),p=corner(place,r+.36,h+.10);
        const w=.52+random()*.11,lev=1.01+random()*.15;
        const xx=place.tx*w,zz=place.tz*w;
        const cell=Math.floor(random()*32),u=cell%8/8,vt=1-Math.floor(cell/8)/4;
        const high=section==='upper'&&j>1,tint=high?'#cad3ce':fanTints[cell%fanTints.length];
        // A share of the house wears the home club's colours; the rest stay neutral.
        const fan=fanRandom(),club=fan<.34?'fan:p':fan<.47?'fan:s':'fan:n';
        people.quad([p[0]-xx,p[1],p[2]-zz],[p[0]+xx,p[1],p[2]+zz],[p[0]+xx,p[1]+lev,p[2]+zz],[p[0]-xx,p[1]+lev,p[2]-zz],tint,[u+.001,vt-.248,u+.124,vt-.002],
          club+(high?':u':''),null,fanRandom());
      }
    }
    const last=front+count*.79,topY=base+(count-1)*.416;
    top(colorLayer,entireA,entireB,last,last+1.05,topY,'#a69e8a');
    face(colorLayer,entireA,entireB,last+1.03,.02,topY,'#515f5e');
    const aEdge=corner(entireA,last+.7,topY+1.04),bEdge=corner(entireB,last+.7,topY+1.04);
    boxes.beam(aEdge,bEdge,.055,.061,'#bac1aa');
    boxes.beam(corner(entireA,last+.7,topY+.12),aEdge,.073,.073,'#668084');
    return {last,topY};
  }
  for(let i=0;i<sectors;i++) {
    const start=i*pitch, a=ring.at(start+.04),b=ring.at(start+pitch-.04),p=ring.at(start+pitch*.5);
    const fair=isFair(p),h=height(p);
    const eye=(Math.abs(p.x)<12.9&&p.z< -113);
    const club=!fair && Math.hypot(p.x,p.z)<68;
    const pavilion=fair && p.x>23 && p.x<57;
    if(eye){
      face(colorLayer,a,b,1.04,h-.02,10.15,'#224b40',undefined,'eye');
      top(colorLayer,a,b,1.04,2.0,10.16,'#36574b','eyeTop');
      for(let y=3.05;y<10.05;y+=.54)face(colorLayer,a,b,.997,y,y+.055,'#294f42',undefined,'eyeTrim');
      continue;
    }
    const lowerCount=fair?10:14;
    const {last,topY}=rows(start,lowerCount,.40,h+.13,fair?'garden':'terrace',i,fair?.80:.86);
    if(club||pavilion){
      const suite=last+1.18;
      face(colorLayer,a,b,suite,topY+.03,topY+2.72,'#557777');
      face(colorLayer,a,b,suite-.03,topY+.09,topY+.45,'#43645e');
      face(colorLayer,a,b,suite-.02,topY+2.22,topY+2.75,'#666658');
      for(let k=0;k<5;k++){
        const wa=ring.at(start+pitch*(k+.10)/5),wb=ring.at(start+pitch*(k+.90)/5);
        face(glassLayer,wa,wb,suite-.04,topY+.5,topY+2.21,k%2?'#304e54':'#3d6266');
        face(colorLayer,wa,wb,suite-.07,topY+1.82,topY+1.86,'#a6a999');
      }
      const beyond=rows(start,club?6:4,suite+.04,topY+2.79,'upper',i+2,.78);
      face(ads,a,b,suite-.09,topY+2.17,topY+2.76,'#ffffff',signUV(i%8));
      const v=corner(p,beyond.last-.45,beyond.topY+.035);
      const spine=beyond.last-.45;
      const span=Math.hypot(a.x-b.x+(a.nx-b.nx)*spine,a.z-b.z+(a.nz-b.nz)*spine);
      canopyMatrices.push(transform(v[0],v[1]+(i%3)*.045,v[2],span*.982/10.7,1,1,yaw(inwardAngle(p))));
    } else if(i%3!==0){
      face(ads,a,b,-.07,.42,h-.25,'#ffffff',signUV(i%8));
    }
    if(p.z>5.9){
      const topH=7.8;
      boxes.beam(corner(a,.30,h),corner(a,.30,topH),.078,.078,'#5a6a60');
      for(let y=h+.24;y<topH;y+=.30)net.push(...corner(a,.18,y),...corner(b,.18,y));
      for(let s=start+.14;s<start+pitch;s+=.31){const t=ring.at(s);net.push(...corner(t,.18,h+.05),...corner(t,.18,topH));}
    }
  }
  for(const side of [-1,1]){
    dugoutMatrices.push(transform(side*26.0,.00,-10.3,1,1,1,yaw(side*PI/4)));
  }
  const bowlMesh=addSurface(parent,colorLayer,architecture,'Terraced bowl');
  const padding=lightParkMaterial(new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.57,metalness:.015,envMapIntensity:.31}),lightState);
  const padMesh=addSurface(parent,padLayer,padding,'Vinyl fence padding');
  const glass=lightParkMaterial(new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.205,metalness:.13}),lightState);
  addSurface(parent,glassLayer,glass,'Club suite glazing');
  addSurface(parent,track,mats.clay,'Warning track').receiveShadow=true;
  const flatSignTex=facadeAtlas();
  const signageFlatMat=lightParkMaterial(new THREE.MeshLambertMaterial({map:flatSignTex,side:THREE.DoubleSide}),lightState);
  const signageMesh=addSurface(parent,ads,signageFlatMat,'Outfield signage');
  fanMaterial.map=peopleMap;
  const peopleMesh=addSurface(parent,people,fanMaterial,'Spectators');
  const netGeometry=new THREE.BufferGeometry();netGeometry.setAttribute('position',new THREE.Float32BufferAttribute(net,3));
  const backstop=new THREE.LineSegments(netGeometry,new THREE.LineBasicMaterial({color:'#35423e',transparent:true,opacity:.18,depthWrite:false}));
  backstop.name='Backstop net'; parent.add(backstop);
  return {canopyMatrices,dugoutMatrices,suiteGlass:glass,bowlMesh,bowlTags:colorLayer.tagged,padMesh,padTags:padLayer.tagged,paddingFlat:padding,signageMesh,signageFlatMat,flatSignTex,
    peopleMesh,peopleTags:people.tagged};
}

async function placeBlenderAsset(parent,url,matrices,name,lightState) {
  if(!matrices.length)return null;
  const gltf=await new GLTFLoader().loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const colored=[],partSlots=[];
  const finishes={'Deep marine steel':[.41,.48],'Painted rib':[.43,.33],
    'Weathered copper':[.49,.53],'Roof sunlight':[.40,.54],'Edge enamel':[.34,.25],
    'Underside teal':[.68,.18],'Blackened fixtures':[.39,.62],Cedar:[.76,.015],
    'Padded teal':[.62,.01],'Padded seam':[.51,.012],Window:[.20,.20],Bulb:[.23,.10],Limestone:[.95,.0]};
  const recolorable=new Set(['Underside teal','Padded teal','Padded seam','Weathered copper','Roof sunlight','Edge enamel','Deep marine steel','Painted rib']);
  let vCursor=0;
  gltf.scene.traverse((piece)=>{
    if(!piece.isMesh)return;
    const geometry=piece.geometry.clone().applyMatrix4(piece.matrixWorld);
    const count=geometry.getAttribute('position').count,colors=new Float32Array(count*3),finish=new Float32Array(count*2);
    const tint=piece.material.color;
    const matName=piece.material.name||'';
    const rm=finishes[matName]||[.72,.04];
    for(let i=0;i<count;i++){
      colors[i*3]=tint.r;colors[i*3+1]=tint.g;colors[i*3+2]=tint.b;finish[i*2]=rm[0];finish[i*2+1]=rm[1];
    }
    if(recolorable.has(matName))partSlots.push({start:vCursor,count,matName});
    vCursor+=count;
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    geometry.setAttribute('finishRM',new THREE.BufferAttribute(finish,2));colored.push(geometry);
  });
  const joined=mergeGeometries(colored,false);
  const origColors=new Float32Array(joined.getAttribute('color').array);
  const material=lightParkMaterial(new THREE.MeshStandardMaterial({vertexColors:true,envMapIntensity:.63}),lightState,{finish:true});
  const mesh=new THREE.InstancedMesh(joined,material,matrices.length);mesh.name=name;
  matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.computeBoundingSphere();parent.add(mesh);
  colored.forEach(g=>g.dispose());
  mesh.userData.recolor=(theme,semi)=>{
    const attr=joined.getAttribute('color');
    if(!semi||!theme||theme.id==='harbor'){
      attr.array.set(origColors);attr.needsUpdate=true;return;
    }
    const pri=new THREE.Color(theme.padColors[0]);
    const dark=pri.clone().multiplyScalar(.72);
    const trim=new THREE.Color(theme.padFoulTrim||theme.padColors[1]);
    const roof=pri.clone().lerp(new THREE.Color('#6f7b82'),.48);
    const edge=new THREE.Color(theme.boardAccent||'#e8e4d8').lerp(new THREE.Color('#b8c2c8'),.55);
    attr.array.set(origColors);
    for(const {start,count,matName} of partSlots){
      const col=matName==='Padded teal'?pri:matName==='Padded seam'?dark:matName==='Underside teal'?dark:
        matName==='Edge enamel'?edge:(matName==='Weathered copper'||matName==='Roof sunlight')?roof:trim;
      for(let i=0;i<count;i++)attr.setXYZ(start+i,col.r,col.g,col.b);
    }
    attr.needsUpdate=true;
  };
  return mesh;
}

function canvasScreen(canvas) {
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;return t;
}

function textSign(text,options={}) {
  const canvas=document.createElement('canvas');canvas.width=options.width||1024;canvas.height=options.height||128;
  const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  if(options.bg){g.fillStyle=options.bg;g.fillRect(0,0,w,h);}
  g.textAlign='center';g.textBaseline='middle';g.font=`900 ${Math.round(h*.79)}px ${options.font||'Georgia, serif'}`;
  if(options.outline){g.lineWidth=h*.055;g.lineJoin='round';g.strokeStyle=options.outline;g.strokeText(text,w/2,h*.54,w*.97);}
  g.fillStyle=options.color||'#f0db9d';g.fillText(text,w/2,h*.54,w*.97);
  return canvasScreen(canvas);
}

function panelMesh(parent,texture,w,h,x,y,z,rotation=0,transparent=false) {
  const material=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,transparent,forceSinglePass:true,alphaTest:transparent?.12:0,toneMapped:false});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
  mesh.position.set(x,y,z);mesh.rotation.y=rotation;parent.add(mesh);return mesh;
}

function makeScoreboard(parent,boxes,tier) {
  const x=-21.3,z=-132.1,y=16.6,angle=Math.atan2(-x,-z);const q=yaw(angle);
  const local=(u,h,d)=>[x+u*Math.cos(angle)+d*Math.sin(angle),y+h,z-u*Math.sin(angle)+d*Math.cos(angle)];
  const frame=(u,h,d,w,hh,depth,tint)=>boxes.shape(...local(u,h,d),w,hh,depth,tint,q);
  frame(0,.05,-.56,32.95,9.95,1.22,'#293f42');frame(0,-.1,.025,32.55,9.48,.18,'#b9a37c');
  frame(0,-.12,.14,32.22,9.20,.13,'#1e3736');frame(0,-4.82,.14,33.0,.26,.55,'#6a836f');
  frame(0,4.9,.10,33.0,.20,.48,'#8f9c7e');
  for(const u of [-13.4,-7.0,7.0,13.4]){
    frame(u,-8.0,-.4,.43,11.8,.45,'#526768');
    boxes.beam(local(u,-12,-2.25),local(u,-4.8,-.5),.22,.25,'#6b7c71');
  }
  for(const u of [-12,-4,4,12]){
    boxes.beam(local(u-3.95,-9.2,-.4),local(u+3.95,-5,-.4),.13,.13,'#617872');
    boxes.beam(local(u+3.95,-9.2,-.4),local(u-3.95,-5,-.4),.13,.13,'#617872');
  }
  frame(0,5.56,-.03,19.2,1.54,.5,'#2b4b4b');
  let activeTheme=STADIUM_THEMES.harbor;
  const crest=textSign(activeTheme.boardTitle,{color:activeTheme.boardAccent,outline:'#263338'});
  const crestMesh=panelMesh(parent,crest,18.8,1.43,...local(0,5.59,.238),angle,true);

  // At the plate this sign covers ~17 degrees. Even at 2x eye resolution
  // a 768px feed oversamples the sign. Keep the full canvas on high-tier PCs.
  const w=1536,h=432,scale=tier==='vr'?.5:1;
  const canvas=document.createElement('canvas');
  canvas.width=w*scale;canvas.height=h*scale;
  const t=canvasScreen(canvas),ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  ctx.scale(scale,scale);
  t.name='Live scoreboard';
  const display=panelMesh(parent,t,31.91,8.94,...local(0,-.11,.235),angle);
  display.material.dispose();
  display.material=new THREE.MeshStandardMaterial({color:'#293539',map:t,emissive:'#ffffff',emissiveMap:t,
    emissiveIntensity:.86,roughness:.32,metalness:.11});
  const dots=(x0,y0,count,max,col)=>{
    for(let k=0;k<max;k++){
      ctx.fillStyle=k<count?col:'#41535a';ctx.beginPath();ctx.arc(x0+k*36,y0,9,0,2*PI);ctx.fill();
    }
  };
  const text=(word,x0,y0,font,fill,align='left',maxWidth)=>{
    ctx.fillStyle=fill;ctx.font=font;ctx.textAlign=align;ctx.textBaseline='middle';
    if(maxWidth)ctx.fillText(word,x0,y0,maxWidth);else ctx.fillText(word,x0,y0);
  };
  let last='',lastG={},lastRound=null,banner=null,bannerLeft=0,bannerTotal=0;
  function drawScanlines(w,h){
    ctx.fillStyle='rgba(13,28,26,.14)';for(let i=0;i<h;i+=7)ctx.fillRect(0,i,w,1);
  }
  function drawBanner(){
    const isHome=banner.kind==='home';
    const isMatchCard=(banner.kind==='intro'||banner.kind==='outro')&&banner.awayCode&&banner.homeCode;
    ctx.fillStyle=isHome||banner.kind==='outro'?activeTheme.boardCrestBg:activeTheme.boardBg;ctx.fillRect(0,0,w,h);
    ctx.fillStyle=banner.accent||activeTheme.boardAccent||'#f5c85b';
    ctx.fillRect(0,0,w,14);ctx.fillRect(0,h-14,w,14);
    ctx.save();ctx.strokeStyle=isHome||banner.kind==='outro'?'rgba(255,212,102,.16)':'rgba(148,220,199,.12)';ctx.lineWidth=14;
    for(let i=-4;i<16;i++){ctx.beginPath();ctx.moveTo(i*140,0);ctx.lineTo(i*140-260,h);ctx.stroke();}
    ctx.restore();
    if(isMatchCard){
      drawTeamCrest(ctx,banner.awayCode,182,216,106);
      drawTeamCrest(ctx,banner.homeCode,w-182,216,106);
      text(banner.kicker||activeTheme.boardTitle.replace(/\s+/g,' '),w/2,84,'800 34px Arial, "Malgun Gothic", sans-serif','#b8ded0','center',880);
      const titlePx=banner.kind==='outro'?92:102;
      text(banner.title,w/2,216,'italic 900 '+titlePx+'px Arial, "Malgun Gothic", sans-serif',banner.accent||'#ffd369','center',860);
      if(banner.sub)text(banner.sub,w/2,344,'700 44px Arial, "Malgun Gothic", sans-serif','#f4f1df','center',880);
    }else{
      text(banner.kicker||activeTheme.boardTitle.replace(/\s+/g,' '),w/2,86,'800 34px Arial, "Malgun Gothic", sans-serif','#b8ded0','center');
      text(banner.title,w/2,216,'italic 900 '+(isHome?168:142)+'px Arial, "Malgun Gothic", sans-serif',banner.accent||'#ffd369','center');
      if(banner.sub)text(banner.sub,w/2,344,'700 46px Arial, "Malgun Gothic", sans-serif','#f4f1df','center');
    }
    drawScanlines(w,h);
    t.needsUpdate=true;
  }
  // The score, six-pitch progress and intro can all change in a single tick.
  // Paint the final visible state once, before the next main pass.
  let pendingScore=false;
  function updateScore(g={},round=null){
    lastG=g;lastRound=round;pendingScore=true;
  }
  function paintScore(g,round){
    pendingScore=false;
    if(banner&&bannerLeft>0)return;
    const away=g.awayCode||'NYY',home=g.homeCode||'BOS',bases=g.bases||[];
    const key=(round?['six',round.number,round.played,round.points,round.streak,round.last,round.done].join('/'):
      [away,home,g.away,g.home,g.inning,g.half,g.balls,g.strikes,g.outs,...bases].join('/'))+'@'+activeTheme.id;
    if(last===key)return;last=key;
    ctx.fillStyle=activeTheme.boardBg||'#172e33';ctx.fillRect(0,0,w,h);
    if(round){
      const accent=activeTheme.boardAccent||'#f2cc77';
      ctx.fillStyle=activeTheme.boardCrestBg||'#214342';ctx.fillRect(0,0,452,h);
      ctx.fillStyle=accent;ctx.fillRect(452,0,6,h);ctx.fillRect(1172,0,5,h);
      text('6구 승부',226,95,'800 70px sans-serif','#e6edda','center');
      text(round.number+' / 6',226,238,'900 132px Arial',accent,'center');
      for(let i=0;i<6;i++){
        ctx.fillStyle=i<round.played?'#92eed3':i===round.played?accent:'#50716e';
        ctx.fillRect(49+i*61,350,49,19);
      }
      text(round.points+'점',815,186,'900 204px sans-serif','#ffdc87','center',628);
      const ribbon=round.done?'개인 최고 '+round.best+'점':round.streak?round.streak+'연속 성공'+(round.streak>=3?'   ×2':''):round.played?'직전 '+round.last+'점':'';
      if(ribbon)text(ribbon,815,345,'bold 59px sans-serif','#a3ead2','center',622);
      else {ctx.fillStyle=accent;ctx.fillRect(630,340,367,6);}
      drawTeamCrest(ctx,home,1356,202,135);
      text(home,1356,367,'900 52px Arial','#ffecbf','center');
      drawScanlines(w,h);
      t.needsUpdate=true;return;
    }
    ctx.fillStyle=activeTheme.boardCrestBg||'#1e4344';ctx.fillRect(0,0,456,h);
    ctx.save();ctx.beginPath();ctx.rect(0,0,456,h);ctx.clip();
    ctx.lineWidth=3;ctx.strokeStyle='rgba(255,255,255,.10)';
    for(let i=-6;i<8;i++){ctx.beginPath();ctx.moveTo(i*100,-8);ctx.lineTo(i*100-240,h+8);ctx.stroke();}
    ctx.restore();
    ctx.strokeStyle=activeTheme.boardAccent||'#e2ca91';ctx.lineWidth=5;ctx.beginPath();
    ctx.moveTo(224,53);ctx.lineTo(335,150);ctx.lineTo(224,257);ctx.lineTo(114,150);ctx.closePath();ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='rgba(255,232,178,.58)';ctx.beginPath();ctx.arc(224,150,68,0,PI*2);ctx.stroke();
    ctx.save();ctx.translate(227,153);ctx.transform(1,0,-.12,1,0,0);
    text(activeTheme.boardMonogram||'H',0,0,'bold 120px Georgia, serif',activeTheme.boardAccent||'#f5db9c','center');ctx.restore();
    const crestWord=activeTheme.boardTitle.trim().split(/\s+/)[0].split('').join(' ');
    text(crestWord,224,306,'bold 43px Arial, sans-serif','#e9d8a2','center');
    text(activeTheme.boardSub||'B A S E B A L L   C L U B',224,363,'bold 18px Arial, sans-serif','#b0bca5','center');
    ctx.fillStyle=activeTheme.boardAccent||'#d9ae6e';ctx.fillRect(455,0,5,h);
    text('CLUB',513,54,'700 24px Arial, sans-serif','#97ae9e');text('RUNS',879,54,'700 24px Arial, sans-serif','#97ae9e','center');
    ctx.fillStyle='rgba(176,204,200,.24)';ctx.fillRect(506,83,459,3);ctx.fillRect(506,231,459,2);
    text(away,512,164,'900 96px Arial, sans-serif','#eaecd6');text(home,512,316,'900 96px Arial, sans-serif','#eaecd6');
    text(String(g.away||0),879,164,'bold 99px monospace',activeTheme.boardAccent||'#f2cc77','center');
    text(String(g.home||0),879,316,'bold 99px monospace',activeTheme.boardAccent||'#f2cc77','center');
    ctx.fillStyle='rgba(176,204,200,.24)';ctx.fillRect(996,34,3,h-68);
    text('INNING',1045,55,'700 24px Arial, sans-serif','#acc0ac');
    text((g.half==='bottom'?'▼ ':'▲ ')+(g.inning||1),1045,127,'bold 66px Arial, sans-serif','#f1d99d');
    [['B',g.balls,3,'#94c988'],['S',g.strikes,2,'#f9cf7b'],['O',g.outs,2,'#ed8e72']].forEach(([label,count,max,c],i)=>{
      const row=213+i*59;text(label,1046,row,'bold 34px Arial, sans-serif','#d4dfca');dots(1131,row,count||0,max,c);
    });
    [[1411,201,0],[1355,146,1],[1299,201,2]].forEach(([px,py,i])=>{
      ctx.save();ctx.translate(px,py);ctx.rotate(PI/4);ctx.strokeStyle='#b4baa4';ctx.lineWidth=4;
      ctx.fillStyle=bases[i]?'#e7bd72':'#304547';ctx.fillRect(-19,-19,38,38);ctx.strokeRect(-19,-19,38,38);ctx.restore();
    });
    ctx.fillStyle=activeTheme.boardAccent||'#bd9a64';ctx.fillRect(504,385,953,3);
    // Fine horizontal LED rows remain stable in mipmaps at the plate.
    drawScanlines(w,h);
    t.needsUpdate=true;
  }
  function setTheme(nextTheme){
    if(!nextTheme||activeTheme===nextTheme)return;
    activeTheme=nextTheme;
    const oldMap=crestMesh.material.map;
    crestMesh.material.map=textSign(activeTheme.boardTitle,{color:activeTheme.boardAccent,outline:'#263338'});
    crestMesh.material.needsUpdate=true;
    oldMap?.dispose?.();
    last='';
    if(banner&&bannerLeft>0)drawBanner();else updateScore(lastG,lastRound);
  }
  function celebrate(next){
    if(!next){if(banner){banner=null;bannerLeft=0;last='';updateScore(lastG,lastRound);}return;}
    banner=next;bannerTotal=next.duration||2.6;bannerLeft=bannerTotal;last='';drawBanner();
  }
  function tickBanner(dt,baseLevel){
    const base=typeof baseLevel==='number'?baseLevel:(baseLevel?1.48:.91);
    if(!banner||bannerLeft<=0){
      if(pendingScore)paintScore(lastG,lastRound);
      display.material.emissiveIntensity=base;return 0;
    }
    bannerLeft-=dt;
    if(bannerLeft<=0){banner=null;bannerLeft=0;last='';display.material.emissiveIntensity=base;paintScore(lastG,lastRound);return 0;}
    const pulse=.5+.5*Math.sin((bannerTotal-bannerLeft)*(banner.kind==='home'?14:8));
    display.material.emissiveIntensity=base+(banner.kind==='home'?.65:.32)*pulse;
    return banner.kind==='home'?pulse:0;
  }
  paintScore({},null);
  return {updateScore,setTheme,celebrate,tickBanner,display,flagAnchors:[local(-15.8,5.0,0),local(15.8,5.0,0)]};
}

function foulPoles(parent,boxes) {
  const s=fenceDistance(PI/4)/Math.sqrt(2);
  for(const side of [-1,1]){
    const x=side*s,z=-s;
    boxes.beam([x,.0,z],[x,17.6,z],.18,.18,'#efbf4b');
    const width=1.02,offX=-side*width*.71,offZ=-width*.71;
    boxes.beam([x+offX,5.6,z+offZ],[x+offX,17.45,z+offZ],.074,.074,'#e6ab39');
    for(let y=5.6;y<17.5;y+=.49)boxes.beam([x,y,z],[x+offX,y,z+offZ],.038,.038,'#f0bd47');
    for(let j=1;j<4;j++)boxes.beam([x+offX*j*.25,5.6,z+offZ*j*.25],[x+offX*j*.25,17.5,z+offZ*j*.25],.03,.03,'#edbb41');
  }
  // The five fence distances use three different signs. Pad each cell
  // against mip bleed and submit the set together to both lenses.
  const angles=[-44.65,-23,0,23,44.65];
  const labels=angles.map(a=>Math.round(fenceDistance(a*DEG)*3.28084));
  const unique=[...new Set(labels)],canvas=document.createElement('canvas');
  const stride=288;
  canvas.width=unique.length*stride;canvas.height=110;
  const ctx=canvas.getContext('2d');
  unique.forEach((n,i)=>{
    const sign=textSign(String(n),{width:256,height:110,color:'#e9dcb4',font:'Arial, sans-serif'});
    ctx.drawImage(sign.image,i*stride+16,0);sign.dispose();
  });
  const parts=angles.map((a,i)=>{
    const angle=a*DEG,r=fenceDistance(angle)-.24;
    const px=Math.sin(angle)*r,pz=-Math.cos(angle)*r;
    const mesh=new THREE.PlaneGeometry(2.18,.88).rotateY(Math.atan2(-px,-pz)).translate(px,1.79,pz);
    const offset=unique.indexOf(labels[i])*stride+16,uv=mesh.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setX(j,(offset+uv.getX(j)*256)/canvas.width);
    return mesh;
  });
  const marks=new THREE.Mesh(mergeGeometries(parts,false),new THREE.MeshBasicMaterial({
    map:canvasScreen(canvas),side:THREE.DoubleSide,transparent:true,forceSinglePass:true,alphaTest:.12,toneMapped:false
  }));
  marks.name='Fence distances';parent.add(marks);
}

function towers(boxes,lamps,parent) {
  const glareLayer=new Surfaces();
  for (const bank of floodBanks){
    const [x,h,z]=bank.position;
    const angle=Math.atan2(bank.aim[0]-x,bank.aim[1]-z),rot=yaw(angle),ca=Math.cos(angle),sa=Math.sin(angle);
    const p=(u,y,n=0)=>[x+u*ca+n*sa,y,z-u*sa+n*ca];
    for(const u of [-1.0,1.0])for(const d of [-.68,.68])
      boxes.beam(p(u*2,0,d*2),p(u,h-.9,d),.23,.23,'#647877');
    for(let k=0;k<7;k++){
      const b=k*(h-2.5)/7,e=(k+1)*(h-2.5)/7,s1=2.-k*.14,s2=s1-.14;
      boxes.beam(p(-s1,b,.75),p(s2,e,.75),.11,.11,'#7c8b80');
      boxes.beam(p(s1,b,.75),p(-s2,e,.75),.11,.11,'#738781');
      boxes.beam(p(-s2,e,.75),p(s2,e,.75),.13,.13,'#6e8079');
    }
    boxes.shape(...p(0,h,-.15),8.15,2.93,.39,'#394749',rot);
    boxes.shape(...p(0,h-1.66,.03),8.65,.20,1.14,'#6a7e7a',rot);
    for(let ix=0;ix<7;ix++)for(let iy=0;iy<3;iy++){
      const u=(ix-3)*1.07,v=h+(iy-1)*.82;
      boxes.shape(...p(u,v,.12),.94,.66,.34,'#53625e',rot);
      lamps.shape(...p(u,v,.31),.78,.49,.055,(ix+iy)%4?'#fbecd1':'#f3e2bc',rot);
    }
    glareLayer.quad(p(-10.6,h-5.7,.37),p(10.6,h-5.7,.37),p(10.6,h+5.7,.37),p(-10.6,h+5.7,.37));
  }
  const halo=document.createElement('canvas');halo.width=256;halo.height=128;
  const draw=halo.getContext('2d');draw.scale(1,.5);
  const haloGradient=draw.createRadialGradient(128,128,0,128,128,126);
  [[0,'rgba(255,244,201,.79)'],[.16,'rgba(255,238,195,.59)'],[.34,'rgba(235,219,167,.35)'],[.65,'rgba(205,226,241,.10)'],[1,'rgba(190,215,255,0)']].forEach(([k,v])=>haloGradient.addColorStop(k,v));
  draw.fillStyle=haloGradient;draw.fillRect(0,0,256,256);
  const glowMaterial=new THREE.MeshBasicMaterial({map:canvasScreen(halo),color:new THREE.Color(1.8,1.93,2.12),transparent:true,opacity:.55,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,fog:false});
  const glare=addSurface(parent,glareLayer,glowMaterial,'Floodlight haze');glare.renderOrder=2;

  // Volumetric stadium floodlight shafts (1 merged draw call, Fresnel-faded for Quest 2 72Hz)
  const beamGeos=[];
  const upVec=new THREE.Vector3(0,1,0);
  for(const bank of floodBanks){
    const start=new THREE.Vector3(...bank.position);
    const end=new THREE.Vector3(bank.aim[0],2.5,bank.aim[1]);
    const dir=new THREE.Vector3().subVectors(end,start);
    const len=dir.length();
    const shaftLen=Math.min(len*.78,56);
    const mid=start.clone().addScaledVector(dir.normalize(),shaftLen*.5);
    const cone=new THREE.CylinderGeometry(3.4,13.5,shaftLen,12,1,true);
    const q=new THREE.Quaternion().setFromUnitVectors(upVec,dir.clone().negate());
    cone.applyMatrix4(new THREE.Matrix4().compose(mid,q,new THREE.Vector3(1,1,1)));
    beamGeos.push(cone);
  }
  const beamUniforms={uNight:{value:0},uSunset:{value:0},uStrength:{value:.04},uBoost:{value:0}};
  const beamMat=new THREE.ShaderMaterial({
    uniforms:beamUniforms,
    transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,fog:false,
    vertexShader:`varying vec2 vUv; varying vec3 vNormalV; varying vec3 vViewPos;
      void main(){
        vUv=uv;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        vViewPos=-mv.xyz;
        vNormalV=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`uniform float uNight,uSunset,uStrength,uBoost; varying vec2 vUv; varying vec3 vNormalV; varying vec3 vViewPos;
      void main(){
        float fresnel=pow(abs(dot(normalize(vNormalV),normalize(vViewPos))),1.35);
        float along=smoothstep(0.,.22,vUv.y)*smoothstep(1.,.28,vUv.y);
        float alpha=fresnel*along*uStrength*(1.+uBoost*.95);
        vec3 col=mix(vec3(1.0,.91,.70),vec3(.84,.94,1.12),uNight);
        col=mix(col,vec3(1.16,.76,.42),uSunset*.75);
        col=mix(col,vec3(1.22,.92,.44),uBoost*.60);
        gl_FragColor=vec4(col*alpha,alpha);
      }`
  });
  const beams=new THREE.Mesh(mergeGeometries(beamGeos,false),beamMat);
  beams.name='Volumetric floodlight shafts';beams.renderOrder=1;beams.frustumCulled=false;
  parent.add(beams);

  const anchors=[];
  for(const side of [-1,1]){
    const a=side*31*DEG,r=fenceDistance(a)+13.2;
    anchors.push([Math.sin(a)*r,8.3,-Math.cos(a)*r]);
  }
  return {anchors,glare,beams,beamUniforms};
}

function makeFireworks(parent) {
  const MAX=180;
  const geo=new THREE.OctahedronGeometry(.44,0);
  const mat=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  const mesh=new THREE.InstancedMesh(geo,mat,MAX);
  mesh.name='Home run fireworks';mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=4;
  parent.add(mesh);
  const sparks=Array.from({length:MAX},()=>({p:new THREE.Vector3(),v:new THREE.Vector3(),life:0,max:1,size:1,color:new THREE.Color()}));
  const palette=['#ffd868','#ff9b42','#6ef0d2','#ff6d7c','#fff8de','#87c4ff'];
  const queue=[];
  const dummy=new THREE.Object3D();
  let cursor=0;

  function explode(cx,cy,cz,count,hexA,hexB){
    const colA=new THREE.Color(hexA),colB=new THREE.Color(hexB);
    for(let i=0;i<count;i++){
      const s=sparks[cursor];cursor=(cursor+1)%MAX;
      const theta=Math.random()*PI*2;
      const phi=Math.acos(2*Math.random()-1);
      const spd=9+Math.random()*15;
      s.p.set(cx,cy,cz);
      s.v.set(Math.sin(phi)*Math.cos(theta)*spd,Math.cos(phi)*spd+4.5,Math.sin(phi)*Math.sin(theta)*spd);
      s.max=.95+Math.random()*.85;
      s.life=s.max;
      s.size=.65+Math.random()*.9;
      s.color.copy(i%2?colA:colB);
      mesh.setColorAt(cursor===0?MAX-1:cursor-1,s.color);
    }
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.visible=true;
  }

  function launch(kind='home'){
    const bursts=kind==='home'?6:2;
    for(let i=0;i<bursts;i++){
      queue.push({
        delay:i*(kind==='home'?.36:.28),
        x:(i%2?1:-1)*(10+Math.random()*28)+(Math.random()-.5)*12,
        y:31+Math.random()*22,
        z:-128-Math.random()*14,
        count:kind==='home'?30:20,
        hexA:palette[(i*2)%palette.length],
        hexB:palette[(i*2+1)%palette.length]
      });
    }
  }

  function update(dt){
    if(queue.length){
      for(let i=queue.length-1;i>=0;i--){
        queue[i].delay-=dt;
        if(queue[i].delay<=0){
          const b=queue.splice(i,1)[0];
          explode(b.x,b.y,b.z,b.count,b.hexA,b.hexB);
        }
      }
    }
    if(!mesh.visible)return;
    let alive=0;
    const drag=Math.exp(-dt*1.35);
    for(let i=0;i<MAX;i++){
      const s=sparks[i];
      if(s.life<=0){
        dummy.position.set(0,-90,0);dummy.scale.setScalar(0);dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
        continue;
      }
      s.life-=dt;
      if(s.life<=0){
        dummy.position.set(0,-90,0);dummy.scale.setScalar(0);dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
        continue;
      }
      alive++;
      s.v.multiplyScalar(drag);
      s.v.y-=9.8*dt;
      s.p.addScaledVector(s.v,dt);
      const u=s.life/s.max;
      const sc=s.size*(.35+u*.95);
      dummy.position.copy(s.p);
      dummy.scale.set(sc,sc*(1+Math.min(1.6,s.v.length()*.06)),sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(!alive&&!queue.length)mesh.visible=false;
  }

  return {launch,update};
}

function makeStadiumRibbon(parent,ring){
  const c=document.createElement('canvas');c.width=1024;c.height=64;
  const ctx=c.getContext('2d');
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=THREE.RepeatWrapping;tex.repeat.set(6,1);
  let mode='normal',activeTheme=STADIUM_THEMES.harbor;

  function drawRibbon(nextMode){
    mode=nextMode;
    ctx.fillStyle=mode==='home'?'#291d07':mode==='clutch'?'#1a2d2d':(activeTheme.boardBg||'#0d262b');
    ctx.fillRect(0,0,1024,64);
    ctx.fillStyle=mode==='home'?'#ffd460':mode==='clutch'?'#ffc253':(activeTheme.boardAccent||'#78c9b8');
    ctx.fillRect(0,0,1024,5);ctx.fillRect(0,59,1024,5);
    ctx.font='900 31px Arial, "Malgun Gothic", sans-serif';
    ctx.textBaseline='middle';ctx.textAlign='center';
    const msg=mode==='home'?(activeTheme.ribbonHome||'★  HOME RUN  ★'):mode==='outro'?'★  FINAL SCORE  ·  THANK YOU FANS  ★':mode==='intro'?('★  WELCOME TO '+(activeTheme.boardTitle||'HARBOR FIELD').replace(/\s+/g,' ')+'  ·  PLAY BALL  ★'):mode==='clutch'?'◆  CLUTCH MOMENT  ·  MAKE SOME NOISE  ◆':(activeTheme.ribbonIdle||'PLAY BALL');
    ctx.fillStyle=mode==='home'||mode==='outro'?'#ffe38a':mode==='intro'||mode==='clutch'?'#ffd67a':'#e8eedc';
    ctx.fillText(msg,512,34,980);
    tex.needsUpdate=true;
  }
  drawRibbon('normal');

  const layer=new Surfaces();
  const segs=44;
  for(let i=0;i<segs;i++){
    const a=ring.at(i*ring.total/segs),b=ring.at((i+1)*ring.total/segs);
    const mid=ring.at((i+.5)*ring.total/segs);
    if(Math.abs(mid.x)<14&&mid.z<-110)continue;
    const fair=mid.z<-50&&Math.abs(Math.atan2(mid.x,-mid.z))<PI*.2515;
    const club=!fair&&Math.hypot(mid.x,mid.z)<68;
    const pavilion=fair&&mid.x>23&&mid.x<57;
    if(!club&&!pavilion)continue;
    const r=fair?9.36:12.48;
    const y0=fair?6.62:6.84,y1=y0+.48;
    const u0=i/segs,u1=(i+1)/segs;
    layer.quad(corner(a,r,y0),corner(b,r,y0),corner(b,r,y1),corner(a,r,y1),'#ffffff',[u0,0,u1,1]);
  }
  const mat=new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide,toneMapped:false});
  const mesh=addSurface(parent,layer,mat,'Stadium LED ribbon');
  return {
    mesh,
    setTheme(nextTheme){
      if(!nextTheme||activeTheme===nextTheme)return;
      activeTheme=nextTheme;
      drawRibbon(mode);
    },
    update(dt,bannerKind,clutch,isNight){
      const want=bannerKind==='home'?'home':bannerKind==='outro'?'outro':bannerKind==='intro'?'intro':clutch>=.55?'clutch':'normal';
      if(want!==mode)drawRibbon(want);
      tex.offset.x=(tex.offset.x+dt*(want==='home'||want==='outro'?.38:want==='intro'||want==='clutch'?.16:.06))%1;
      const gain=isNight?(want==='home'||want==='outro'?1.35:1.05):(want==='home'||want==='outro'?1.1:.78);
      mat.color.setScalar(gain);
    }
  };
}

// Rain is drawn as camera-facing streaks placed entirely in the vertex shader:
// one draw, 1,760 triangles, no per-frame matrix upload.
function makeRain(parent){
  const COUNT=880,rnd=randomSource(77321);
  const drop=new Float32Array(COUNT*16),corner=new Float32Array(COUNT*8),index=new Uint16Array(COUNT*6);
  for(let i=0;i<COUNT;i++){
    const a=rnd()*PI*2,r=2.2+Math.sqrt(rnd())*30,streak=[Math.cos(a)*r,rnd()*26,Math.sin(a)*r,21+rnd()*9];
    for(let k=0;k<4;k++){drop.set(streak,i*16+k*4);corner.set([k===0||k===3?-.5:.5,k<2?0:1],i*8+k*2);}
    index.set([i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3],i*6);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(COUNT*12),3));
  geo.setAttribute('drop',new THREE.BufferAttribute(drop,4));
  geo.setAttribute('corner',new THREE.BufferAttribute(corner,2));
  geo.setIndex(new THREE.BufferAttribute(index,1));
  const uniforms={uTime:{value:0},uAnchor:{value:new THREE.Vector3(0,0,-8)},uAmount:{value:0},uLit:{value:0}};
  const mat=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,fog:false,side:THREE.DoubleSide,
    vertexShader:`attribute vec4 drop; attribute vec2 corner; uniform float uTime; uniform vec3 uAnchor;
      varying vec2 vEdge; varying float vFade;
      void main(){
        const vec3 slant=vec3(-.105,-1.,.048);
        float fallen=uTime*drop.w;
        vec3 at=vec3(mod(drop.x+slant.x*fallen+32.,64.)-32.,mod(drop.y-fallen,26.)-1.,mod(drop.z+slant.z*fallen+32.,64.)-32.);
        vec3 world=uAnchor+at,fall=normalize(slant),toEye=cameraPosition-world;
        float range=length(toEye);
        world+=fall*(-corner.y*drop.w*.027*mix(.38,1.,smoothstep(2.5,12.,range)))+normalize(cross(fall,toEye))*corner.x*(.011+range*.00042);
        vEdge=corner;vFade=smoothstep(1.6,5.5,range)*(1.-smoothstep(24.,33.,range));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`uniform float uAmount,uLit; varying vec2 vEdge; varying float vFade;
      void main(){
        float body=(1.-abs(vEdge.x)*2.)*smoothstep(0.,.18,vEdge.y)*smoothstep(1.,.55,vEdge.y);
        gl_FragColor=vec4(mix(vec3(.74,.82,.88),vec3(.90,.95,1.),uLit),body*vFade*uAmount*mix(.40,.58,uLit));
      }`});
  const mesh=new THREE.Mesh(geo,mat);
  mesh.name='Stadium rainfall';mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=7;
  parent.add(mesh);
  function update(dt,rainAmount,anchor,lit=0){
    const on=rainAmount>.05;
    mesh.visible=on;
    if(!on){uniforms.uTime.value=0;return;}
    uniforms.uTime.value+=dt;uniforms.uAmount.value=rainAmount;uniforms.uLit.value=lit;
    if(anchor)uniforms.uAnchor.value.set(anchor.x,0,anchor.z);
  }
  return {update,setDensity:amount=>geo.setDrawRange(0,Math.round(COUNT*amount)*6)};
}

// A band of air standing between the grandstand and the skyline. It thickens
// toward the ground, takes the low sun on one side at dusk, carries the spill
// of the banks at night and closes in when it rains.
function makeAirBand(parent){
  const geo=new THREE.CylinderGeometry(160,160,72,48,1,true);geo.translate(0,36,-24);
  const uniforms={uTint:{value:new THREE.Color('#acc2ba')},uGlow:{value:new THREE.Color('#000000')},
    uSun:{value:new THREE.Vector2(-1,0)},uDensity:{value:.16},uDepth:{value:15}};
  const mat=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,fog:false,side:THREE.BackSide,
    vertexShader:`varying vec3 vAir;
      void main(){vAir=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vAir,1.);}`,
    fragmentShader:`uniform vec3 uTint,uGlow; uniform vec2 uSun; uniform float uDensity,uDepth; varying vec3 vAir;
      void main(){
        float low=exp(-max(vAir.y,0.)/uDepth)*(1.-smoothstep(56.,71.,vAir.y));
        float sunward=pow(max(0.,dot(normalize(vAir.xz-vec2(0.,-24.)),uSun)),3.);
        gl_FragColor=vec4(uTint+uGlow*(.30+.70*sunward),uDensity*low);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const band=new THREE.Mesh(geo,mat);
  band.name='Air between stand and skyline';band.frustumCulled=false;band.renderOrder=-10;parent.add(band);
  return {band,uniforms};
}

function makeCrowdFlashes(parent, ring) {
  const COUNT = 36;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const g = cv.getContext('2d');
  const rad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rad.addColorStop(0, 'rgba(255,255,255,1)');
  rad.addColorStop(.22, 'rgba(255,248,224,.92)');
  rad.addColorStop(.52, 'rgba(255,224,158,.28)');
  rad.addColorStop(1, 'rgba(255,210,120,0)');
  g.fillStyle = rad; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,245,.82)'; g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(32, 4); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(60, 32); g.stroke();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1.45, 1.45);
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, opacity: .94, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass:true, toneMapped: false
  });
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.name = 'Stadium crowd camera flashes'; mesh.frustumCulled = false; mesh.renderOrder = 6;
  parent.add(mesh);
  const rnd = randomSource(51923);
  const flashes = Array.from({ length: COUNT }, () => {
    const p = ring.at(rnd() * ring.total);
    const tier = rnd() > .45 ? 1 : 0;
    const dist = (tier ? 14 : 5) + rnd() * 11;
    const y = (tier ? 10.5 : 3.2) + rnd() * 6.5;
    return {
      x: p.x + p.nx * dist, y, z: p.z + p.nz * dist,
      yaw: Math.atan2(-p.nx, -p.nz),
      life: 0, max: .16, cooldown: rnd() * 2.4
    };
  });
  const dummy = new THREE.Object3D();
  for (let i = 0; i < COUNT; i++) {
    dummy.position.set(0, -80, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  function update(dt, energy, isNight) {
    const rate = (isNight ? .55 : .14) + energy * (isNight ? 4.4 : 2.6);
    let any = false;
    for (let i = 0; i < COUNT; i++) {
      const f = flashes[i];
      if (f.life > 0) {
        f.life -= dt;
        const u = Math.max(0, f.life / f.max);
        const s = u > .65 ? (1 - (u - .65) / .35) * 1.15 : u / .65;
        dummy.position.set(f.x, f.y, f.z);
        dummy.rotation.set(0, f.yaw, 0);
        dummy.scale.setScalar(Math.max(.001, s * (isNight ? 1.25 : .92)));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        any = true;
      } else {
        f.cooldown -= dt * rate;
        if (f.cooldown <= 0) {
          f.max = .13 + Math.random() * .11;
          f.life = f.max;
          f.cooldown = .75 + Math.random() * 2.8;
        }
        dummy.position.set(0, -80, 0); dummy.scale.setScalar(0); dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
    }
    mesh.visible = any;
    if (any) mesh.instanceMatrix.needsUpdate = true;
  }
  return { update };
}

function makeSkyBirds(parent){
  const COUNT=8;
  const shape=new THREE.BufferGeometry();
  const verts=new Float32Array([
    -1.1,.08,.18,  0,0,-.22,  0,0,.22,
     1.1,.08,.18,  0,0,.22,   0,0,-.22
  ]);
  shape.setAttribute('position',new THREE.BufferAttribute(verts,3));
  shape.computeVertexNormals();
  const mesh=new THREE.InstancedMesh(shape,new THREE.MeshBasicMaterial({color:'#f4f1e4',side:THREE.DoubleSide}),COUNT);
  mesh.name='Harbor seabirds';mesh.frustumCulled=false;parent.add(mesh);
  const birds=Array.from({length:COUNT},(_,i)=>({
    angle:i*(PI*2/COUNT),speed:.055+(i%3)*.016,radius:102+(i%4)*14,
    height:46+(i%3)*9,phase:i*1.37
  }));
  const dummy=new THREE.Object3D();
  function update(time,isNight){
    mesh.visible=!isNight;
    if(isNight)return;
    for(let i=0;i<COUNT;i++){
      const b=birds[i],a=b.angle+time*b.speed;
      const x=Math.cos(a)*b.radius,z=-58+Math.sin(a)*b.radius*.78;
      const y=b.height+Math.sin(time*1.3+b.phase)*2.1;
      dummy.position.set(x,y,z);
      dummy.rotation.set(0,-a+PI/2,Math.sin(time*4.8+b.phase)*.22);
      dummy.scale.set(1,1+Math.sin(time*5.4+b.phase)*.35,1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  return {update};
}

function outerCity(parent,boxes,foliage,conifers,windows) {
  const rnd=randomSource(89441),next=(a,b)=>a+(b-a)*rnd();
  const brick=['#8e7769','#af8c71','#a28272','#947c72','#b69c82','#97938a','#7e8984'];
  for(let i=0;i<35;i++){
    const x=-159+i*9.6+next(-3.5,3.5),z=next(-212,-171),h=next(9,28),w=next(5,16),d=next(5,14);
    boxes.shape(x,h*.5,z,w,h,d,brick[i%brick.length]);
    boxes.shape(x,h+.23,z,w+.44,.48,d+.44,'#9c9c89');
    if(i%3===0)boxes.shape(x+w*.18,h+1,z,2.2,1.7,2.7,'#828d87');
    if(i%8===1){boxes.shape(x,h+2.7,z,w*.72,5.1,d*.74,brick[(i+1)%brick.length]);boxes.beam([x,h+5,z],[x,h+9.8,z],.18,.18,'#697877');}
    for(let py=2.7;py<h-1;py+=3.25){
      for(let px=-w*.5+1.15;px<w*.5-.5;px+=2.55){
        windows.shape(x+px,py,z+d*.5+.025,1.05,1.31,.05,rnd()>.76?'#acaaa0':'#597576');
      }
    }
  }
  // Masonry cornices, historic port buildings and a stepped civic clock turret.
  for(let i=0;i<11;i++){
    const x=-118+i*23+next(-4,4),h=next(7,14),w=next(10,19),d=next(6,12),z=next(-167,-156);
    boxes.shape(x,h*.5,z,w,h,d,i%2?'#aa7d61':'#a08872');
    boxes.shape(x,h-.1,z,w+.45,.37,d+.48,'#c6ac87');
    boxes.shape(x,h+.36,z,w+.15,.54,d+.1,'#8f7a67');
    for(let px=-w*.5+1;px<w*.5;px+=2.38){
      boxes.shape(x+px,h*.66,z+d*.5+.025,1.1,h*.34,.07,'#546b6b');
      boxes.shape(x+px,h*.83,z+d*.5+.12,1.37,.16,.23,'#c0a780');
    }
  }
  const tx=-52,tz=-183;
  boxes.shape(tx,10,tz,11.8,20,9.4,'#ab947d');
  boxes.shape(tx,21.8,tz,7.3,9.5,6.3,'#b3a18a');boxes.shape(tx,27.15,tz,7.9,1.15,6.86,'#c3b29a');
  boxes.shape(tx,30.45,tz,5.65,6.6,5.25,'#af9277');boxes.shape(tx,34.08,tz,6.10,.78,5.75,'#c9b395');
  const spire=new THREE.Mesh(new THREE.ConeGeometry(4.28,7.55,4),new THREE.MeshLambertMaterial({color:'#647f77'}));
  spire.rotation.y=PI*.25;spire.position.set(tx,38.0,tz);parent.add(spire);
  boxes.beam([tx,40.4,tz],[tx,43.8,tz],.15,.15,'#8f8d73');
  const face=document.createElement('canvas');face.width=128;face.height=128;const clock=face.getContext('2d');
  clock.fillStyle='#ddc49b';clock.beginPath();clock.arc(64,64,54,0,2*PI);clock.fill();clock.strokeStyle='#544e42';clock.lineWidth=6;clock.stroke();
  for(let tick=0;tick<12;tick++){const r=tick*PI/6;clock.beginPath();clock.moveTo(64+44*Math.sin(r),64-44*Math.cos(r));clock.lineTo(64+48*Math.sin(r),64-48*Math.cos(r));clock.stroke();}
  clock.lineWidth=6;clock.beginPath();clock.moveTo(44,51);clock.lineTo(64,65);clock.lineTo(74,33);clock.stroke();
  panelMesh(parent,canvasScreen(face),3.25,3.25,tx,30.7,tz+2.64,0,true);
  // A tied arch carries the freight railway over the cut near the right-field wall.
  const bridgeZ=-173,startX=57,span=64;
  boxes.shape(startX+span*.5,11.3,bridgeZ,span+8,.87,3.5,'#6d8581');
  for(let side=-1;side<=1;side+=2){
    const z=bridgeZ+side*1.43;
    for(let i=0;i<12;i++){
      const a=i/12,b=(i+1)/12,ya=11.5+Math.sin(PI*a)*12.5,yb=11.5+Math.sin(PI*b)*12.5;
      boxes.beam([startX+a*span,ya,z],[startX+b*span,yb,z],.53,.47,'#6e8e8a');
      if(i>0)boxes.beam([startX+a*span,11.6,z],[startX+a*span,ya,z],.17,.17,'#718d88');
      if(i%3===0)boxes.beam([startX+a*span,ya,z],[startX+b*span,yb,bridgeZ-side*1.43],.13,.14,'#81988e');
    }
  }
  // An elevated municipal water tank and two working quay cranes beyond left field.
  const reservoir=new THREE.Mesh(new THREE.CylinderGeometry(4.35,4.05,6.4,14),new THREE.MeshLambertMaterial({color:'#b29472'}));
  reservoir.position.set(42,19.7,-174);parent.add(reservoir);
  const cap=new THREE.Mesh(new THREE.ConeGeometry(4.68,2.1,14),new THREE.MeshLambertMaterial({color:'#657d75'}));
  cap.position.set(42,23.85,-174);parent.add(cap);
  for(const ax of [-1,1])for(const az of [-1,1])boxes.beam([42+ax*3,0,-174+az*3],[42+ax*2.70,17.4,-174+az*2.70],.44,.44,'#67716a');
  for(const [x,z,h] of [[-102,-167,29],[-73,-182,26]]){
    for(const s of [-1,1])boxes.beam([x+s*3,0,z],[x+s*1.45,h,z],.61,.63,'#ad7760');
    boxes.beam([x-7,h,z],[x+15,h+1.6,z],.55,.73,'#be8964');
    boxes.beam([x-3,h+3.5,z],[x+15,h+1.6,z],.29,.34,'#c49671');
    boxes.beam([x-3,h+3.5,z],[x-8,h,z],.25,.30,'#b78369');
    boxes.beam([x+13,h+1.4,z],[x+13,h-5.2,z],.055,.055,'#6e796c');
    boxes.shape(x-4,h-.95,z,2.6,2.8,2.4,'#b58567');
  }
  const leaves=['#658450','#779159','#5c7a4f','#768b5b','#52765a','#75885a'];
  for(let i=0;i<132;i++){
    const a=next(-PI,PI),r=next(145,174);
    const x=Math.sin(a)*r,z=-37-Math.cos(a)*r*.75;
    const h=next(7.6,14),s=next(2.0,4.7);
    boxes.shape(x,h*.37,z,.5,h*.70,.50,'#75654e');
    if(i%7===0){
      conifers.shape(x,h*.80,z,s*2.4,h*.97,s*2.4,leaves[i%leaves.length]);
    }else{
      foliage.shape(x,h*.80,z,s*2.07,s*2.25,s*1.82,leaves[i%leaves.length]);
      foliage.shape(x+s*.54,h*.76,z+s*.24,s*1.42,s*1.68,s*1.55,leaves[(i+1)%leaves.length]);
      if(i%3===0)foliage.shape(x-s*.47,h*.82,z+s*.16,s*1.45,s*1.47,s*1.33,leaves[(i+4)%leaves.length]);
    }
  }
}

function flags(parent,boxes,anchors) {
  const layer=new Surfaces(),phases=[],originals=[];
  anchors.forEach(([x,y,z],i)=>{
    const h=i<2?3.45:5.1,w=i<2?2.40:2.75;
    boxes.beam([x,y,z],[x,y+h+.28,z],.058,.058,'#a9ac92');
    const tones=i%2?['#dfd8b6','#42766e','#c6935f']:['#e7dfbf','#a65a4a','#d4b575'];
    for(let row=0;row<3;row++)for(let j=0;j<8;j++){
      const a=j/8,b=(j+1)/8;
      const vertex=(u,v)=>[x+u*w,y+h-v-.10*u*u,z-.15*u];
      const q=[vertex(a,(row+1)*.35),vertex(b,(row+1)*.35),vertex(b,row*.35),vertex(a,row*.35)];
      layer.quad(...q,tones[row]);phases.push([a,i],[b,i],[b,i],[a,i]);
      originals.push(...q);
    }
  });
  const mesh=addSurface(parent,layer,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}), 'Harbor pennants');
  const buffer=mesh.geometry.getAttribute('position');buffer.setUsage(THREE.DynamicDrawUsage);
  return(time)=>{
    for(let i=0;i<phases.length;i++){
      const [u,k]=phases[i],base=originals[i];
      const t=time*2.2-u*6.4+k*1.59;
      buffer.setY(i,base[1]+Math.sin(t*.88)*u*.075);
      buffer.setZ(i,base[2]+(Math.sin(t)*.23+Math.sin(t*1.8+.35)*.054)*u);
    }
    buffer.needsUpdate=true;
  };
}

/** Build Harbor Field once and share it between the lobby, plate and mound. */
export function createPark(scene,{stadium='harbor',tier='high',prepareBackdrop}={}) {
  const parent=new THREE.Group();parent.name='Harbor Field';scene.add(parent);
  const initialLook=(typeof location!=='undefined'&&new URLSearchParams(location.search).get('look')==='flat')?'flat':'semireal';
  const night={value:0},sunset={value:0},overcast={value:0},rain={value:0},semiRealU={value:initialLook==='flat'?0:1},sunDirU={value:sunDirection.clone()};
  const load=new THREE.TextureLoader(),textures=[];
  function loadTexture(file){
    let result;
    textures.push(new Promise((resolve,reject)=>{result=load.load(asset(file),resolve,undefined,reject);}));
    return result;
  }
  const tile=loadTexture('turf-clay.webp');tile.wrapS=tile.wrapT=THREE.RepeatWrapping;tile.anisotropy=4;
  const wear=loadTexture('infield-wear.png');wear.anisotropy=4;wear.name='Home plate, mound and bag wear';
  const cloud=loadTexture('cloudbank.webp');cloud.wrapS=THREE.RepeatWrapping;
  const people=loadTexture('spectators.webp');people.colorSpace=THREE.SRGBColorSpace;people.anisotropy=4;
  const cleat=loadTexture('cleat.webp');cleat.colorSpace=THREE.SRGBColorSpace;
  makeSky(parent,cloud,{night,sunset,overcast,rain,noiseField:tile,semiReal:semiRealU,sunDir:sunDirU});
  const lightState={night,sunset,overcast,rain,semiReal:semiRealU,map:{value:null},sunMask:{value:null},receiverWeight:{value:1},
    crowdTime:{value:0},crowdEnergy:{value:.06},crowdShare:{value:1},crowdWave:{value:0},sunDir:{value:sunDirection.clone()}};
  const ground=groundMaterials(tile,lightState,wear),ring=parkRing;
  const architecture=lightParkMaterial(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),lightState);
  const painted=lightParkMaterial(new THREE.MeshLambertMaterial({color:'#ffffff'}),lightState);
  const enamel=lightParkMaterial(new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.43,metalness:.38,envMapIntensity:.58}),lightState);
  const pbr=createParkMaterials(lightParkMaterial,lightState,tier);
  const signagePBRMat=lightParkMaterial(new THREE.MeshStandardMaterial({map:null,normalMap:pbr.signNormal,normalScale:new THREE.Vector2(.35,.35),roughness:.58,metalness:.14,envMapIntensity:.45,side:THREE.DoubleSide}),lightState);
  const signageCache=new Map();
  const fanMaterial=lightParkMaterial(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,alphaTest:.34,color:'#e2e3d3'}),lightState,{crowd:true});
  const lampMaterial=new THREE.MeshBasicMaterial({color:'#f2ebd8'});
  const cityWindows=new THREE.MeshBasicMaterial({color:'#a0b4ae'});
  const cube=new THREE.BoxGeometry();const boxes=new Instances(cube,painted,'Park architecture');
  const railSteel=new Instances(cube,enamel,'Painted frames and structural steel');
  const lamps=new Instances(cube,lampMaterial,'Floodlight lenses');
  function buildHarborFlat(sharedCube){
    const group=new THREE.Group();group.name='Harbor outer city';
    const harborBoxes=new Instances(sharedCube,painted,'Harbor port buildings');
    const windows=new Instances(sharedCube,cityWindows,'Port windows');
    const foliage=new Instances(new THREE.IcosahedronGeometry(.50,0),painted,'Harbor tree crowns');
    const conifers=new Instances(new THREE.ConeGeometry(.50,1,6),painted,'Evergreens');
    outerCity(group,harborBoxes,foliage,conifers,windows);
    for(const batch of [harborBoxes,windows,foliage,conifers])batch.mount(group);
    return group;
  }
  makeField(parent,ground,boxes,cleat,lightState);
  const placements=makeBowl(parent,ring,ground,architecture,railSteel,people,fanMaterial,lightState);
  makeSponsorTargets(parent);
  function paintCrowd(t){
    const blend=(hex,k)=>'#'+new THREE.Color('#ffffff').lerp(new THREE.Color(hex),k).getHexString();
    const tones={p:blend(t.crowdPrimary||'#ffffff',.42),s:blend(t.crowdSecondary||'#ffffff',.34)};
    recolorTagged(placements.peopleMesh,placements.peopleTags,tag=>{
      const [,club,upper]=tag.split(':');
      return club==='n'?null:upper?darkenHex(tones[club],.82):tones[club];
    });
  }
  paintCrowd(STADIUM_THEMES.harbor);
  // Strip-light lenses under each dugout roof share the floodlight lens batch.
  for(const [i,m] of placements.dugoutMatrices.entries())for(const lx of DUGOUT_LIGHTS){
    const at=new THREE.Vector3(lx,2.076,-.18).applyMatrix4(m);
    lamps.shape(at.x,at.y,at.z,.94,.014,.22,'#fff4d8',yaw((i?1:-1)*PI/4));
  }
  const dugoutCrew=createDugoutCrew(parent,placements.dugoutMatrices,lightParkMaterial,lightState);
  // Noon's bake serves every sky but dusk, whose low sun throws the grandstand
  // across the infield. The dusk bake is made the first time it is asked for.
  const bakes=new Map([['day',bakeLighting(placements,ring)]]);
  function castShadows(p){
    const key=p.sunsetMix>.5?'dusk':'day';
    if(!bakes.has(key))bakes.set(key,bakeLighting(placements,ring,new THREE.Vector3(...p.sunDir).normalize(),bakes.get('day').packed));
    const baked=bakes.get(key);
    lightState.map.value=baked.texture;lightState.sunMask.value=baked.sunMask;lightState.sunDir.value.copy(baked.sun);
  }
  castShadows(WEATHER_PRESETS.day);
  const board=makeScoreboard(parent,railSteel,tier);foulPoles(parent,railSteel);
  const lighting=towers(railSteel,lamps,parent);
  const fireworks=makeFireworks(parent);
  const ribbon=makeStadiumRibbon(parent,ring);
  const crowdFlashes=makeCrowdFlashes(parent,ring);
  const birds=makeSkyBirds(parent);
  const rainFx=makeRain(parent);
  const air=makeAirBand(parent);
  const flagAnchors=board.flagAnchors.concat(lighting.anchors);
  const moveFlags=flags(parent,boxes,flagAnchors);
  boxes.mount(parent);const railSteelMesh=railSteel.mount(parent),lampMesh=lamps.mount(parent);
  const visibility=parkVisibility(scene,parent,tier);
  visibility.surface(placements.peopleMesh,96);
  visibility.surface(placements.bowlMesh,72);
  visibility.surface(placements.padMesh,24);
  visibility.surface(dugoutCrew.crewMesh,100,1.35);
  visibility.surface(dugoutCrew.propMesh,60);
  visibility.instances(railSteelMesh);visibility.instances(lampMesh);
  const backdrops=createThemeBackdrops(parent,{buildHarborFlat,paintedMat:painted,windowMat:cityWindows,foliageMat:painted,ring,pbr,prepare:prepareBackdrop});
  const hemi=new THREE.HemisphereLight();
  const sun=new THREE.DirectionalLight();sun.name='Park key';sun.target.position.copy(lightTarget);
  const rim=new THREE.DirectionalLight();rim.name='Field fill';
  parent.add(hemi,sun,sun.target,rim,rim.target);
  const fog=new THREE.Fog('#b7c9bc',123,315);scene.fog=fog;
  const bgColor=new THREE.Color('#8dc1d8');scene.background=bgColor;
  const airWhite=new THREE.Color('#ffffff'),airLamp=new THREE.Color();
  let activeStadium='harbor',activeWeather='day',activePreset=WEATHER_PRESETS.day,lookMode=initialLook,canopyMesh=null,dugoutMesh=null;
  let requestedStadium=STADIUM_THEMES[stadium]?stadium:'harbor',requestedLook=initialLook,backdropReady,backdropsStarted=false;

  function applyLookMaterials(){
    const semi=lookMode==='semireal';
    const t=STADIUM_THEMES[activeStadium]||STADIUM_THEMES.harbor;
    semiRealU.value=semi?1:0;
    if(placements.bowlMesh)placements.bowlMesh.material=semi?pbr.archPBR:architecture;
    if(placements.padMesh)placements.padMesh.material=semi?pbr.padPBR:placements.paddingFlat;
    if(railSteelMesh)railSteelMesh.material=semi?pbr.steelPBR:enamel;
    if(placements.signageMesh){
      if(semi){
        const sign=signageCache.get(activeStadium)||createThemeSignageTexture(activeStadium);
        signageCache.delete(activeStadium);signageCache.set(activeStadium,sign);
        if(signageCache.size>2){
          const oldest=signageCache.keys().next().value;
          signageCache.get(oldest).dispose();signageCache.delete(oldest);
        }
        signagePBRMat.map=sign;
        placements.signageMesh.material=signagePBRMat;
      }else{
        placements.signageMesh.material=placements.signageFlatMat;
      }
    }
    canopyMesh?.userData?.recolor?.(t,semi);
    dugoutMesh?.userData?.recolor?.(t,semi);
    pbr.archPBR.color.set(t.bowlTint||'#ffffff');
    architecture.color.set(t.bowlTint||'#ffffff');
    tuneAir(activePreset);
  }
  function setLookMode(mode){
    requestedLook=mode==='flat'?'flat':'semireal';
    return backdropsStarted?selectBackdrop():firstBackdrop;
  }
  function setStadium(themeId){
    requestedStadium=STADIUM_THEMES[themeId]?themeId:'harbor';
    return backdropsStarted?selectBackdrop():firstBackdrop;
  }
  function selectBackdrop(){
    const next=requestedStadium,mode=requestedLook;
    return backdropReady=backdrops.select(next,mode,()=>{
      lookMode=mode;
      if(next===activeStadium)applyLookMaterials();
      else commitStadium(next);
    });
  }
  function commitStadium(next){
    activeStadium=next;
    const t=STADIUM_THEMES[next];
    if(ground.shared){
      ground.shared.turfDark.value.set(t.turfDark);
      ground.shared.turfLight.value.set(t.turfLight);
      ground.shared.clayDark.value.set(t.clayDark);
      ground.shared.clayLight.value.set(t.clayLight);
    }
    const padDark=darkenHex(t.padColors[0],.84),padSeam=darkenHex(t.padColors[1],.78);
    const eyeHex=t.eyeColor||t.padColors[0],eyeTop=darkenHex(eyeHex,1.22),eyeTrim=darkenHex(eyeHex,1.12);
    recolorTagged(placements.padMesh,placements.padTags,(tag)=>{
      if(tag.startsWith('pad:'))return t.padColors[Number(tag.slice(4))%t.padColors.length];
      if(tag==='padDark')return padDark;
      if(tag==='padSeam')return padSeam;
      if(tag==='fairTop')return t.padFairTop;
      if(tag==='foulTrim')return t.padFoulTrim;
      return null;
    });
    recolorTagged(placements.bowlMesh,placements.bowlTags,(tag)=>{
      if(tag.startsWith('seat:'))return t.seatColors[Number(tag.slice(5))%t.seatColors.length];
      if(tag==='eye')return eyeHex;
      if(tag==='eyeTop')return eyeTop;
      if(tag==='eyeTrim')return eyeTrim;
      return null;
    });
    paintCrowd(t);
    board.setTheme(t);
    ribbon.setTheme(t);
    applyLookMaterials();
  }
  function tuneAir(p){
    const au=air.uniforms,flat=1-semiRealU.value;
    au.uTint.value.set(p.fogColor).lerp(airWhite,.10*(1-p.nightMix));
    au.uGlow.value.set(p.sunColor).multiplyScalar(.34*p.sunsetMix).add(airLamp.set(p.lampHex).multiplyScalar(.13*p.nightMix));
    au.uSun.value.set(sunDirU.value.x,sunDirU.value.z).normalize();
    // Under the banks the far city should stay crisp and dark, so the band thins out
    // as night comes on and is gone entirely for a night game.
    const dark=THREE.MathUtils.smoothstep(p.nightMix,.55,.95);
    au.uDensity.value=(.10+.20*p.sunsetMix+.14*p.overcastMix+.10*p.rainAmount)*(1-dark)*(1-flat);
    au.uDepth.value=15+9*p.sunsetMix+8*p.nightMix+10*p.overcastMix+12*p.rainAmount;
    air.band.visible=au.uDensity.value>.001;
  }
  function setWeather(presetId){
    const p=WEATHER_PRESETS[presetId]||WEATHER_PRESETS.day;
    activeWeather=p.id;activePreset=p;
    night.value=p.nightMix;sunset.value=p.sunsetMix;overcast.value=p.overcastMix;rain.value=p.rainAmount;
    sunDirU.value.set(...p.sunDir).normalize();
    castShadows(p);
    if(ground.shared){
      ground.shared.sunDir.value.copy(sunDirU.value);
      ground.shared.hazeColor.value.set(p.fogColor);
    }
    lighting.glare.visible=!!p.glare;
    lighting.beamUniforms.uNight.value=p.nightMix;
    lighting.beamUniforms.uSunset.value=p.sunsetMix;
    lighting.beamUniforms.uStrength.value=p.beamStrength;
    bgColor.set(p.bgColor);scene.background=bgColor;
    fog.color.set(p.fogColor);fog.near=p.fogNear;fog.far=p.fogFar;
    hemi.color.set(p.hemiSky);hemi.groundColor.set(p.hemiGround);hemi.intensity=p.hemiIntensity;
    sun.color.set(p.sunColor);sun.intensity=p.sunIntensity;
    sun.target.position.copy(lightTarget);
    if(p.nightMix>=.65)sun.position.fromArray(floodBanks[6].position);
    else sun.position.copy(lightTarget).addScaledVector(sunDirU.value,125);
    rim.color.set(p.rimColor);rim.intensity=p.rimIntensity;
    if(p.nightMix>=.65){rim.position.fromArray(floodBanks[5].position);rim.target.position.set(-6,0,-17);}
    else {rim.position.set(68,54,-63);rim.target.position.set(0,0,-20);}
    sun.updateMatrixWorld();sun.target.updateMatrixWorld();rim.updateMatrixWorld();rim.target.updateMatrixWorld();
    lampMaterial.color.set(p.lampHex).multiplyScalar(p.lampScalar);
    fanMaterial.color.set(p.fanTint);
    cityWindows.color.set(p.cityWinHex).multiplyScalar(p.cityWinScalar);
    placements.suiteGlass.emissive.set(p.suiteEmissive);placements.suiteGlass.emissiveIntensity=p.suiteIntensity;
    board.display.material.emissiveIntensity=p.boardEmissive;
    pbr.setAtmosphere(p);
    backdrops.setAtmosphere(p);
    tuneAir(p);
  }
  function setNight(enabled) {
    setWeather(enabled?'night':'day');
  }
  function setEnvironmentMap(texture,intensity){
    for(const [material,boost] of [[placements.suiteGlass,1.10],[board.display.material,1.08]]){
      if(!material.envMap)material.needsUpdate=true;
      material.envMap=texture;
      material.envMapIntensity=intensity*boost;
    }
  }
  async function initialBackdrop(){
    backdropsStarted=true;
    let pending=selectBackdrop();
    for(;;){
      const ok=await pending;
      if(pending===backdropReady){
        if(!ok)throw Error('Stadium backdrop unavailable: '+requestedStadium);
        return;
      }
      pending=backdropReady;
    }
  }
  setWeather('day');
  applyLookMaterials();
  // Allow the boot-time career/environment selection to settle before the
  // first request. Saved away fixtures can choose a different home stadium.
  const firstBackdrop=Promise.resolve().then(initialBackdrop);
  const ready=Promise.all([
    ...textures,
    firstBackdrop,
    placeBlenderAsset(parent,asset('canopy.glb'),placements.canopyMatrices,'Cantilever canopy',lightState).then(m=>{
      canopyMesh=m;
      visibility.oneSided(m);visibility.instances(m,2.4);
      applyLookMaterials();return m;
    }),
    placeBlenderAsset(parent,asset('dugout.glb'),placements.dugoutMatrices,'Club dugout',lightState).then(m=>{
      dugoutMesh=m;visibility.instances(m,1.6);applyLookMaterials();return m;
    })
  ]);
  let lastFlag=-1,crowdTarget=.06,crowdHold=0,activeBannerKind=null,clutchTension=0;
  function celebrate(next){
    board.celebrate(next);
    activeBannerKind=next?.kind||null;
    if(next){
      crowdTarget=next.kind==='home'?1.0:.68;
      crowdHold=Math.max(crowdHold,next.kind==='home'?4.8:2.2);
      if(next.kind==='home'||next.kind==='xbh'||next.kind==='doublePlay'||next.kind==='sponsor')
        fireworks.launch(next.kind==='sponsor'?'xbh':next.kind);
    }
  }
  function showTargetHit(target){
    celebrate({kind:'sponsor',kicker:target.name,title:'후원 표적 명중!',
      sub:'+$'+target.bonus.toLocaleString('en-US')+'  ·  팬 +'+target.fans,accent:'#ffd369',duration:3.8});
  }
  function showFocusZone(){
    board.celebrate({kind:'focusZone',kicker:'승부처',title:'★ 집중 존',
      sub:'투구가 느리게 날아갑니다',accent:'#ffd369',duration:2.2});
  }
  function setCrowdExcitement(level){
    clutchTension=THREE.MathUtils.clamp(level||0,0,1);
    if(crowdHold<=0)crowdTarget=.06+clutchTension*.30;
  }
  // A play the home side enjoys lifts the whole house; one that goes against it
  // moves only the travelling fans. A home-side homer also starts a lap of the wave.
  const CROWD_PLAYS={home:[1,5.2],score:[.92,3.4],doublePlay:[.82,2.4],xbh:[.80,2.6],strikeout:[.72,2.0],hit:[.56,1.4]};
  let waveHold=0;
  function crowdEvent(kind,{home=true}={}){
    const play=CROWD_PLAYS[kind];if(!play)return;
    lightState.crowdShare.value=home?1:.22;
    crowdTarget=Math.max(crowdHold>0?crowdTarget:0,play[0]*(home?1:.86));
    crowdHold=Math.max(crowdHold,play[1]);
    if(kind==='home'&&home)waveHold=6.5;
  }
  function update(time,dt=.016,camPos=null) {
    if(time<lastFlag||time-lastFlag>1/20){moveFlags(time);lastFlag=time;}
    const isNight=night.value>.5;
    const homePulse=board.tickBanner(dt,activePreset.boardEmissive);
    if(homePulse===0&&crowdHold<=0)activeBannerKind=null;
    lighting.beamUniforms.uBoost.value=homePulse;
    if(lighting.glare.visible)lighting.glare.material.opacity=.55+homePulse*.32;
    fireworks.update(dt);
    ribbon.update(dt,activeBannerKind,clutchTension,isNight);
    crowdFlashes.update(dt,Math.max(lightState.crowdEnergy.value,homePulse),isNight);
    birds.update(time,!activePreset.birds);
    backdrops.update(time);
    rainFx.update(dt,rain.value,camPos,night.value);
    dugoutCrew.update(time,Math.max(lightState.crowdEnergy.value,homePulse));
    lightState.crowdTime.value=time;
    if(crowdHold>0){crowdHold=Math.max(0,crowdHold-dt);if(crowdHold===0){crowdTarget=.06+clutchTension*.30;lightState.crowdShare.value=1;}}
    lightState.crowdEnergy.value+=(crowdTarget-lightState.crowdEnergy.value)*(1-Math.exp(-dt*3.5));
    waveHold=Math.max(0,waveHold-dt);
    lightState.crowdWave.value+=((waveHold>0?1:0)-lightState.crowdWave.value)*(1-Math.exp(-dt*1.6));
  }
  function updateScore(g,round){
    if(g?.homeCode||g?.awayCode)dugoutCrew.setTeams(g.homeCode||'BOS',g.awayCode||'NYY');
    board.updateScore(g,round);
  }
  return {setNight,setWeather,setStadium,setLookMode,setEnvironmentMap,setParticleDensity:rainFx.setDensity,getStadium:()=>activeStadium,getWeather:()=>activeWeather,getLookMode:()=>lookMode,
    updateScore,celebrate,showTargetHit,showFocusZone,setCrowdExcitement,crowdEvent,launchFireworks:k=>fireworks.launch(k),update,ready,keyLight:sun,captureRoot:parent,
    setFullView:visibility.setFullView,registerCatcher:visibility.registerCatcher,
    receiverWeight:lightState.receiverWeight,lightPlayers:playerLighting(lightState)};
}
