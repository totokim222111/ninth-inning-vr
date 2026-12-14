import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const faces=['oval','angular','broad'], haircuts=['crop','part','curls','sweep'];
const builds=['lean','balanced','power'], styles=['classic','pinstripe','contrast','road'];
const isColor=value=>typeof value==='string'&&/^#[a-f\d]{6}$/i.test(value);
const pick=(value,choices,fallback)=>choices.includes(value)?value:fallback;
const limit=(value,min,max,fallback)=>Number.isFinite(value)?THREE.MathUtils.clamp(value,min,max):fallback;

export function appearanceDefaults(kit,complexion,number) {
  return {face:'oval',build:'balanced',skin:complexion[0],hair:'crop',hairColor:complexion[2],
    style:'classic',jersey:kit.shirt,trim:kit.trim,pants:kit.pants,number,headwear:'game',faceScale:1,buildScale:1};
}

export function playerLook(changes={},base) {
  return {
    face:pick(changes.face,faces,base.face),hair:pick(changes.hair,haircuts,base.hair),
    build:pick(changes.build,builds,base.build),style:pick(changes.style,styles,base.style),
    skin:isColor(changes.skin)?changes.skin:base.skin,hairColor:isColor(changes.hairColor)?changes.hairColor:base.hairColor,
    jersey:isColor(changes.jersey)?changes.jersey:base.jersey,trim:isColor(changes.trim)?changes.trim:base.trim,
    pants:isColor(changes.pants)?changes.pants:base.pants,number:Math.round(limit(changes.number,0,99,base.number)),
    headwear:pick(changes.headwear,['game','bare'],base.headwear),
    faceScale:limit(changes.faceScale,.92,1.08,base.faceScale),buildScale:limit(changes.buildScale,.92,1.10,base.buildScale)
  };
}

const ink=new THREE.Color('#17232b'), pearl=new THREE.Color('#fff3d4');
function luminance(c) {return .2126*c.r+.7152*c.g+.0722*c.b;}
function uniformInk(jersey,trim) {
  const a=luminance(jersey),b=luminance(trim);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>3?trim:(a>.30?ink:pearl);
}
export function uniformPalette(look) {
  const shirt=new THREE.Color(look.jersey),trim=new THREE.Color(look.trim),pants=new THREE.Color(look.pants);
  const hex=c=>'#'+c.getHexString();
  // Keep hard gear distinct from a light home jersey and use club trim for the shell.
  const light=luminance(shirt)>.42;
  const cap=(light?trim:shirt).clone().lerp(ink,light?.57:.26);
  if(luminance(cap)>.19)cap.multiplyScalar(.19/luminance(cap));
  const shade=cap.clone().multiplyScalar(.53).lerp(ink,.20);
  return {shirt:look.jersey,shade:hex(shade),trim:look.trim,edge:hex(trim.clone().lerp(shirt,.27)),
    pants:look.pants,fold:hex(pants.multiplyScalar(.76)),cap:hex(cap),
    mark:hex(uniformInk(cap,trim)),sock:hex(shirt.clone().lerp(ink,.53))};
}

// A single tightly packed digit atlas serves every shirt number on both teams.
const numeralPaths=[
  ['12,0 44,0 56,12 56,72 44,84 12,84 0,72 0,12','17,16 17,68 39,68 39,16'],
  ['10,12 24,0 42,0 42,68 53,68 53,84 8,84 8,68 24,68 24,22 12,30'],
  ['0,12 12,0 44,0 56,12 56,38 19,68 56,68 56,84 0,84 0,64 39,32 39,16 17,16 17,26 0,26'],
  ['0,12 12,0 44,0 56,12 56,33 47,42 56,51 56,72 44,84 12,84 0,72 0,60 17,60 17,68 39,68 39,52 28,48 18,48 18,35 30,35 39,30 39,16 17,16 17,24 0,24'],
  ['28,0 47,0 47,48 56,48 56,64 47,64 47,84 30,84 30,64 0,64 0,47','29,20 12,48 30,48'],
  ['0,0 56,0 56,16 17,16 17,32 44,32 56,44 56,72 44,84 12,84 0,72 0,61 17,61 17,68 39,68 39,48 0,48'],
  ['12,0 44,0 56,12 56,24 39,24 39,16 17,16 17,33 44,33 56,45 56,72 44,84 12,84 0,72 0,12','17,49 17,68 39,68 39,49'],
  ['0,0 56,0 56,17 27,84 8,84 38,17 17,17 17,27 0,27'],
  ['12,0 44,0 56,12 56,33 48,42 56,50 56,72 44,84 12,84 0,72 0,50 8,42 0,33 0,12','17,16 17,33 39,33 39,16','17,50 17,68 39,68 39,50'],
  ['12,0 44,0 56,12 56,72 44,84 12,84 0,72 0,61 17,61 17,68 39,68 39,51 12,51 0,39 0,12','17,16 17,35 39,35 39,16']
];
let numerals;
function numberAtlas() {
  if(numerals)return numerals;
  const data=document.createElement('canvas');data.width=1024;data.height=128;
  const ctx=data.getContext('2d');
  ctx.lineJoin='round';
  numeralPaths.forEach((loops,i)=>{
    ctx.save();ctx.translate(i*102.4+20,13);ctx.scale(1.12,1.19);
    const path=new Path2D();
    for(const loop of loops){
      loop.split(' ').forEach((xy,k)=>{const [x,y]=xy.split(',').map(Number);if(k)path.lineTo(x,y);else path.moveTo(x,y);});
      path.closePath();
    }
    ctx.lineWidth=5.2;ctx.strokeStyle='rgb(255,0,0)';ctx.stroke(path);
    ctx.fillStyle='rgb(255,255,0)';ctx.fill(path,'evenodd');ctx.restore();
  });
  numerals=new THREE.CanvasTexture(data);
  numerals.colorSpace=THREE.NoColorSpace;numerals.anisotropy=4;numerals.name='Varsity sewn numeral atlas';
  return numerals;
}

const partNames=['torso','pelvis','upperarm','forearm','hand','thigh','shin','shoe'];
// width, depth, bottom and top measured in the existing bone's local metres.
// Feet and contact hands retain the original rest pose and game socket locations.
const fit={
  torso:[.458,.256,-.004,.462,.003],pelvis:[.352,.232,-.138,.086,-.002],
  upperarm:[.149,.146,-.322,.058,0],forearm:[.101,.102,-.274,.036,.001],
  hand:[.090,.060,-.139,.015,.009],thigh:[.188,.198,-.472,.068,0],
  shin:[.142,.142,-.437,.056,.002],shoe:[.121,.261,-.061,.061,.061]
};
const partNumber=Object.fromEntries(partNames.map((name,i)=>[name,i]));
const jointBlend={upperarm:.46,forearm:.39,hand:.18,thigh:.29,shin:.33,shoe:.08};
const templates=new Map(),bodyParts=new Map();
const useLegacyPlayer=typeof location!=='undefined'&&new URLSearchParams(location.search).get('player')==='old';

function findNode(scene,name) {
  const node=scene.getObjectByName(name);
  if(!node)throw new Error('Missing generated player module '+name);
  return node;
}
function asset(stem,tier) {
  return new URL('../assets/players/'+stem+(tier==='vr'?'.vr':'')+'.glb',import.meta.url).href;
}
export function loadPlayerBodyParts(tier='high') {
  if(!bodyParts.has(tier)){
    bodyParts.set(tier,new GLTFLoader().loadAsync(asset('body-parts',tier)).then(body=>{
      body.scene.updateMatrixWorld(true);return Object.fromEntries(partNames.map(n=>[n,findNode(body.scene,n)]));
    }).catch(error=>{bodyParts.delete(tier);throw error;}));
  }
  return bodyParts.get(tier);
}
function loadTemplates(tier) {
  const key=tier+(useLegacyPlayer?'-old':'');
  if(!templates.has(key)){
    const loader=new GLTFLoader();
    // Use the same atlas as the tracked pitching hand. The separate sleeves hold
    // their volume when the lead arm crosses the chest and need no second body file.
    const bodyPromise=loadPlayerBodyParts(tier).then(parts=>({legacy:true,parts}))
      .catch(()=>loader.loadAsync(asset('body-skinned',tier)).then(gltf=>({legacy:false,scene:gltf.scene})));
    const headPromise=useLegacyPlayer
      ? loader.loadAsync(asset('head-parts',tier))
      : loader.loadAsync(asset('head-parts-tripo',tier)).catch(()=>loader.loadAsync(asset('head-parts',tier)));
    templates.set(key,Promise.all([bodyPromise,headPromise]).then(([body,head])=>{
      head.scene.updateMatrixWorld(true);
      return {body,
        face:Object.fromEntries(faces.map(n=>[n,findNode(head.scene,'face-'+n)])),
        hair:Object.fromEntries(haircuts.map(n=>[n,findNode(head.scene,'hair-'+n)]))};
    }).catch(error=>{templates.delete(key);throw error;}));
  }
  return templates.get(key);
}

function continuousBody(scene,skeleton,rig) {
  scene.updateMatrixWorld(true);
  let src=null;
  scene.traverse(o=>{if(o.isSkinnedMesh&&!src)src=o;});
  if(!src)throw new Error('Missing Tripo skinned player mesh');
  const g=src.geometry.clone();
  const a=g.attributes,count=a.position.count;
  // Map GLB skeleton joint names onto exact target playerSkeleton bone indices
  // (Three.js GLTFLoader sanitizes spaces to underscores in bone names, so normalize both!)
  const normBone = s => String(s || '').replace(/_/g, ' ').trim();
  const targetIdx = new Map(skeleton.bones.map((b, i) => [normBone(b.name), i]));
  const srcBones = src.skeleton?.bones || [];
  const boneMap = srcBones.map(b => targetIdx.get(normBone(b.name)) ?? rig.spine);
  const si=a.skinIndex,sw=a.skinWeight;
  const newSI=new Uint16Array(count*4),newSW=new Float32Array(count*4);
  const coords=new Float32Array(count*3),panels=new Float32Array(count*3);
  const shapes=new Float32Array(count*3),batGrip=new Float32Array(count*3),ballGrip=new Float32Array(count*3);
  const pos=new THREE.Vector3(),cAttr=a.color,uv1=a.uv1;
  const rest=skeleton.boneInverses.map(m=>m.clone().invert());
  for(let i=0;i<count;i++){
    pos.fromBufferAttribute(a.position,i);
    // Remap 4 joint influences cleanly
    let wSum=0;
    for(let k=0;k<4;k++){
      const j=si?si.getComponent(i,k):0,w=sw?sw.getComponent(i,k):0;
      newSI[i*4+k]=boneMap[j]??rig.spine;
      newSW[i*4+k]=w;wSum+=w;
    }
    if(wSum>1e-5){for(let k=0;k<4;k++)newSW[i*4+k]/=wSum;}else{newSI[i*4]=rig.spine;newSW[i*4]=1;}
    const kx=cAttr?cAttr.getX(i)*2-1:0,ky=cAttr?cAttr.getY(i):0,kz=cAttr?cAttr.getZ(i)*2-1:0;
    const partId=cAttr?Math.round((cAttr.itemSize>=4?cAttr.getW(i):0)*15):0;
    const cloth=uv1?uv1.getX(i):1,skin=uv1?uv1.getY(i):0;
    coords[i*3]=kx;coords[i*3+1]=ky;coords[i*3+2]=kz;
    panels[i*3]=partId;panels[i*3+1]=cloth;panels[i*3+2]=skin;
    // Radial build morph (lean <-> power)
    const radial=partId===7?.18:partId===4?.45:.85;
    const refX=partId>=5&&partId<=7?(pos.x>=0?.108:-.108):partId>=2&&partId<=4?(pos.x>=0?.219:-.219):0;
    shapes[i*3]=(pos.x-refX)*radial;shapes[i*3+1]=0;shapes[i*3+2]=pos.z*radial;
    // Hand grip morphs
    if(partId===4){
      const handBone=pos.x>=0?rig.left.hand:rig.right.hand;
      const localY=pos.y-rest[handBone].elements[13];
      const palm=1-THREE.MathUtils.smoothstep(localY,-.052,-.019);
      const b=rest[handBone].elements;
      const fill=(out,radius)=>{
        const reach=Math.max(0,-.052-localY)/radius;
        const t=reach<=2?reach:2+1.25*(1-Math.exp(-(reach-2)/1.25));
        const dz=pos.z-.009;
        const dy=palm*(-.052-radius*Math.sin(t)+dz*Math.sin(t)-Math.min(localY,-.052));
        const dzz=palm*(.024-radius*Math.cos(t)+dz*Math.cos(t)-pos.z);
        out[i*3]=b[4]*dy+b[8]*dzz;out[i*3+1]=b[5]*dy+b[9]*dzz;out[i*3+2]=b[6]*dy+b[10]*dzz;
      };
      fill(batGrip,.020);fill(ballGrip,.040);
    }
  }
  g.deleteAttribute('color');
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(newSI,4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(newSW,4));
  g.setAttribute('kitCoord',new THREE.Float32BufferAttribute(coords,3));
  g.setAttribute('kitPanel',new THREE.Float32BufferAttribute(panels,3));
  g.morphTargetsRelative=true;
  g.morphAttributes.position=[shapes,batGrip,ballGrip].map(data=>new THREE.Float32BufferAttribute(data,3));
  g.computeBoundingSphere();
  g.name='Tripo continuous skinned uniform';
  const materials=Array.isArray(src.material)?src.material:[src.material];
  return {geometry:g,materials};
}

function mergedBody(parts,skeleton,rig,tier) {
  const positions=[],normals=[],uv=[],panel=[],coordinates=[],shapes=[],batGrip=[],ballGrip=[],joints=[],weights=[],indices=[],handTriangles=[];
  const materialList=[],materialIndices=[],rest=skeleton.boneInverses.map(m=>m.clone().invert());
  const pos=new THREE.Vector3(),normal=new THREE.Vector3(),delta=new THREE.Vector3();
  const center=new THREE.Vector3(),size=new THREE.Vector3(),normalMat=new THREE.Matrix3(),box=new THREE.Box3();
  const modules=[['torso',rig.spine,false],['pelvis',rig.pelvis,false]];
  for(const side of ['right','left']){
    const b=rig[side],mirror=side==='left';
    modules.push(['upperarm',b.upper,mirror],['forearm',b.fore,mirror],['hand',b.hand,mirror],
      ['thigh',b.thigh,mirror],['shin',b.shin,mirror],['shoe',b.foot,mirror]);
  }
  for(const [name,bone,mirror] of modules){
    const root=parts[name],inv=root.matrixWorld.clone().invert(),meshes=[];
    box.makeEmpty();
    root.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const local=inv.clone().multiply(mesh.matrixWorld),geometry=mesh.geometry;
      if(!geometry.boundingBox)geometry.computeBoundingBox();
      box.union(geometry.boundingBox.clone().applyMatrix4(local));
      meshes.push({mesh,geometry,local});
    });
    if(box.isEmpty())throw new Error('Empty generated player module '+name);
    box.getSize(size);box.getCenter(center);
    const [width,depth,bottom,top,front]=fit[name],height=top-bottom;
    const parentBone=skeleton.bones.indexOf(skeleton.bones[bone].parent);
    const scale=new THREE.Vector3((mirror?-1:1)*width/size.x,height/size.y,depth/size.z);
    const target=new THREE.Matrix4().makeScale(scale.x,scale.y,scale.z);
    target.setPosition(-center.x*scale.x,bottom-box.min.y*scale.y,front-center.z*scale.z);
    for(const {mesh,geometry,local} of meshes){
      const a=geometry.attributes,base=positions.length/3;
      const socket=target.clone().multiply(local),matrix=rest[bone].clone().multiply(socket);
      normalMat.getNormalMatrix(matrix);
      for(let i=0;i<a.position.count;i++){
        pos.fromBufferAttribute(a.position,i).applyMatrix4(socket);
        const x=pos.x/(width*.5),y=(pos.y-bottom)/height,z=(pos.z-front)/(depth*.5);
        if(name==='forearm'||name==='upperarm'){
          const taper=name==='forearm'?(.86+.14*THREE.MathUtils.smoothstep(y,.04,.66)-.13*THREE.MathUtils.smoothstep(y,.79,.97))
            :(.875+.125*THREE.MathUtils.smoothstep(y,.029,.28));
          pos.x*=taper;pos.z=front+(pos.z-front)*taper;
        }
        if(name==='upperarm'){
          const seam=THREE.MathUtils.smoothstep(y,.63,.98);
          pos.x+=(mirror?-.014:.014)*seam;pos.y-=.013*seam;
        }
        coordinates.push(x,y,z);
        // Source TEXCOORD_1 is a pair of independent clothing and skin masks.
        const masks=a.uv1;
        panel.push(partNumber[name],masks?masks.getX(i):Number(['torso','pelvis','thigh','shin','upperarm'].includes(name)),
          masks?masks.getY(i):Number(['forearm','hand'].includes(name)));
        const radial=name==='shoe'?.24:name==='hand'?.53:1;
        delta.set(pos.x*radial,0,(pos.z-front)*radial);
        const b=rest[bone].elements;
        shapes.push(b[0]*delta.x+b[8]*delta.z,b[1]*delta.x+b[9]*delta.z,b[2]*delta.x+b[10]*delta.z);
        if(name==='hand'){
          // Follow the bat handle or baseball surface from the knuckles to the
          // tips. The tracked wrist/socket stays untouched for both grasp shapes.
          const ring=(output,radius)=>{
            const palm=1-THREE.MathUtils.smoothstep(pos.y,-.052,-.019);
            const reach=Math.max(0,-.052-pos.y)/radius;
            const t=reach<=2?reach:2+1.25*(1-Math.exp(-(reach-2)/1.25));
            const thickness=pos.z-.009;
            const dy=palm*(-.052-radius*Math.sin(t)+thickness*Math.sin(t)-Math.min(pos.y,-.052));
            const dz=palm*(.024-radius*Math.cos(t)+thickness*Math.cos(t)-pos.z);
            output.push(b[4]*dy+b[8]*dz,b[5]*dy+b[9]*dz,b[6]*dy+b[10]*dz);
          };
          ring(batGrip,.020);ring(ballGrip,.040);
        }else{batGrip.push(0,0,0);ballGrip.push(0,0,0);}
        pos.applyMatrix4(rest[bone]);positions.push(pos.x,pos.y,pos.z);
        normal.fromBufferAttribute(a.normal,i).applyNormalMatrix(normalMat);normals.push(normal.x,normal.y,normal.z);
        uv.push(a.uv?.getX(i)??0,a.uv?.getY(i)??0);
        const blend=name==='torso'?(1-THREE.MathUtils.smoothstep(y,0,.12))*.29:
          (jointBlend[name]||0)*THREE.MathUtils.smoothstep(y,.81,1);
        joints.push(bone,Math.max(0,parentBone),0,0);weights.push(1-blend,blend,0,0);
      }
      const order=geometry.index,total=order?order.count:a.position.count;
      const groups=geometry.groups.length?geometry.groups:[{start:0,count:total,materialIndex:0}];
      for(const g of groups){
        const material=Array.isArray(mesh.material)?mesh.material[g.materialIndex]:mesh.material;
        let slot=materialList.indexOf(material);
        if(slot<0){slot=materialList.length;materialList.push(material);materialIndices.push([]);}
        const list=name==='hand'&&slot===0?handTriangles:materialIndices[slot],end=Math.min(total,g.start+g.count);
        for(let i=g.start;i<end;i+=3){
          const a0=order?order.getX(i):i,a1=order?order.getX(i+1):i+1,a2=order?order.getX(i+2):i+2;
          list.push(base+a0,base+(mirror?a2:a1),base+(mirror?a1:a2));
        }
      }
    }
  }
  // A thin continuous underlayer covers the cut faces of modular sleeves and
  // trouser knees at full flexion. These surfaces share the scanned body's draw.
  const shell=tier==='vr'?new THREE.SphereGeometry(1,8,5):new THREE.SphereGeometry(1,14,10);
  const hipShell=tier==='vr'?new THREE.SphereGeometry(1,12,8):shell;
  function insert(shape,bone,center,extent,part,blend=.25,yaw=0) {
    const base=positions.length/3,par=Math.max(0,skeleton.bones.indexOf(skeleton.bones[bone].parent));
    const transform=new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(...extent));
    transform.setPosition(...center);
    const binding=rest[bone].clone().multiply(transform),a=shape.attributes;
    normalMat.getNormalMatrix(binding);
    for(let i=0;i<a.position.count;i++){
      pos.fromBufferAttribute(a.position,i).applyMatrix4(transform);
      shapes.push(pos.x,0,pos.z);batGrip.push(0,0,0);ballGrip.push(0,0,0);
      pos.applyMatrix4(rest[bone]);normal.fromBufferAttribute(a.normal,i).applyNormalMatrix(normalMat);
      positions.push(pos.x,pos.y,pos.z);normals.push(normal.x,normal.y,normal.z);
      coordinates.push(a.position.getX(i),a.position.getY(i),a.position.getZ(i));panel.push(part,0,0);
      uv.push(a.uv.getX(i),a.uv.getY(i));joints.push(bone,par,0,0);weights.push(1-blend,blend,0,0);
    }
    for(const i of shape.index.array)materialIndices[0].push(base+i);
  }
  for(const side of [rig.left,rig.right]){
    insert(shell,side.upper,[0,-.008,0],[.058,.048,.058],8,.48);
    insert(shell,side.fore,[0,.004,0],[.038,.041,.037],11,.47);
    insert(shell,side.hand,[0,.000,.002],[.028,.035,.027],9,.47);
    insert(hipShell,side.thigh,[0,-.022,0],[.061,.059,.066],10,.48);
    insert(shell,side.shin,[0,.004,-.002],[.058,.062,.052],10,.48);
  }
  shell.dispose();
  if(hipShell!==shell)hipShell.dispose();
  const result=new THREE.BufferGeometry();
  result.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  result.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  result.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  result.setAttribute('kitCoord',new THREE.Float32BufferAttribute(coordinates,3));
  result.setAttribute('kitPanel',new THREE.Float32BufferAttribute(panel,3));
  result.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
  result.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  result.morphTargetsRelative=true;
  result.morphAttributes.position=[shapes,batGrip,ballGrip].map(data=>new THREE.Float32BufferAttribute(data,3));
  for(let m=0;m<materialIndices.length;m++){
    const list=materialIndices[m];if(materialIndices.length>1)result.addGroup(indices.length,list.length,m);
    for(const i of list)indices.push(i);
  }
  // The batter wears closed gloves on the tracked wrist bones. Share the
  // position, skin, morph and index buffers and draw up to the bare fingers.
  const bodyCount=indices.length;
  if(materialList.length>1)result.addGroup(bodyCount,handTriangles.length,0);
  result.setIndex(indices.concat(handTriangles));result.computeBoundingSphere();result.name='TRELLIS articulated uniform';
  const batting=new THREE.BufferGeometry();
  for(const [key,attribute] of Object.entries(result.attributes))batting.setAttribute(key,attribute);
  batting.index=result.index;batting.groups=result.groups;batting.boundingSphere=result.boundingSphere;
  batting.morphAttributes=result.morphAttributes;batting.morphTargetsRelative=true;
  batting.setDrawRange(0,bodyCount);batting.name='Uniform under batting gloves';
  return {geometry:result,batting,materials:materialList};
}

const fabricFunctions=`
uniform vec3 jerseyTone,trimTone,pantsTone,skinTone,numberTone;
uniform float shirtStyle,shirtNumber,batGloves;
uniform sampler2D varsityAtlas;
varying vec3 vKitCoord,vKitPanel;
float narrow(float distanceToLine,float radius){
  float aa=max(.001,fwidth(distanceToLine)*.85);
  return 1.-smoothstep(radius-aa,radius+aa,abs(distanceToLine));
}
float regularStripe(float value,float radius){
  float d=abs(fract(value+.5)-.5),aa=max(.003,fwidth(value)*.78);
  return (1.-smoothstep(radius-aa,radius+aa,d))*(1.-smoothstep(.24,.78,aa));
}
vec3 sewnNumber(vec3 base,vec2 rect,float number){
  bool two=number>=10.;float slots=two?2.:1.;
  vec2 dx=dFdx(rect)*vec2(.1,1.),dy=dFdy(rect)*vec2(.1,1.);
  if(rect.y<=0.||rect.y>=1.||abs(rect.x)>.5*slots)return base;
  float column=floor(rect.x+.5*slots);
  float digit=two&&column<.5?floor(number*.1):mod(number,10.);
  vec2 sampleAt=vec2((digit+rect.x+.5*slots-column)*.1,rect.y);
  vec4 sewn=textureGrad(varsityAtlas,sampleAt,dx,dy);
  vec2 stamp=sewn.rg*sewn.a;
  vec3 outline=mix(vec3(.035,.044,.051),vec3(.95,.90,.72),
    step(dot(numberTone,vec3(.2126,.7152,.0722)),.24));
  return mix(mix(base,outline,stamp.r),numberTone,stamp.g);
}
vec3 dyeUniform(vec3 source){
  float part=vKitPanel.x;vec3 p=vKitCoord;float cloth=clamp(vKitPanel.y,0.,1.);
  float skin=clamp(vKitPanel.z,0.,1.-cloth);
  // Prevent non-adjacent part_id interpolation (pelvis 1 <-> thigh 5, torso 0 <-> arm 2) from falsely hitting arm/skin rules!
  float partJump=fwidth(part);
  if(partJump>.18&&part>.5&&part<5.5&&skin<.35)part=part<1.8?0.:5.;
  float lightness=dot(source,vec3(.2126,.7152,.0722));
  float tone=clamp(.22+1.02*sqrt(max(0.,lightness)),.29,1.14);
  vec3 jersey=jerseyTone,trousers=pantsTone,trim=trimTone;
  vec3 baseLayer=mix(vec3(.009,.017,.026),trim,.12);
  if(part>7.5){
    if(part>10.5)return batGloves>.5?baseLayer:skinTone*.91;
    if(part<8.5)return shirtStyle>1.5?mix(jersey,trim,shirtStyle>2.5?.52:.81):jersey;
    if(part<9.5)return skinTone*.91;
    if(shirtStyle>.5&&shirtStyle<1.5)
      return mix(trousers,mix(trim,trousers,.50),regularStripe(atan(p.x,p.z)*2.387,.045)*.48)*.98;
    return trousers*.98;
  }
  if(part<.5){
    if(vKitPanel.z<.01){
      cloth=1.;skin=0.;
      float rim=length(vec2(p.x/.30,(p.z-.025)/.56));
      if(rim<1.&&p.y>.945)discard;
    }
  }
  if(abs(part-2.)<.45&&vKitPanel.y+vKitPanel.z>.5){cloth=smoothstep(.442,.478,p.y);skin=1.-cloth;}
  if(part>2.5&&part<4.5&&vKitPanel.z>.5){cloth=0.;skin=1.;}
  if(abs(part-5.)<.45&&vKitPanel.z<.5){cloth=1.;skin=0.;}
  float front=smoothstep(.28,.59,p.z),back=smoothstep(.28,.59,-p.z);
  float angular=atan(p.x,p.z)/6.2831853;
  vec3 dye=(part<.5||abs(part-2.)<.45||abs(part-3.)<.45)?jersey:trousers;
  if(part<.5){
    if(shirtStyle>.5&&shirtStyle<1.5)dye=mix(dye,trim,regularStripe(angular*33.,.043)*.63);
    if(shirtStyle>1.5){
      float shoulder=smoothstep(.76,.80,p.y+abs(p.x)*(shirtStyle>2.5?.25:.11));
      dye=mix(dye,mix(jersey,trim,shirtStyle>2.5?.47:.84),shoulder);
      if(shirtStyle>2.5)dye=mix(dye,trim,narrow(p.y+abs(p.x)*.25-.745,.008));
    }
    float neck=.83+.18*abs(p.x);
    dye=mix(dye,trim,front*narrow(p.y-neck,.014)*step(abs(p.x),.48));
    dye=mix(dye,mix(trim,jersey,.29),front*narrow(p.x-.009,.011)*(1.-smoothstep(.82,.85,p.y)));
    float button=narrow(length(vec2((p.x-.015)*1.9,fract((p.y-.057)*7.+.5)-.5)*vec2(1.,.24)),.013);
    dye=mix(dye,mix(trim,vec3(.88),.50),front*button*smoothstep(.04,.1,p.y)*(1.-smoothstep(.77,.83,p.y)));
    if(front>.55){
      float crest=abs(p.x-.46)*.57+abs(p.y-.688);
      dye=mix(dye,numberTone,narrow(crest-.077,.009));
      dye=mix(dye,numberTone,narrow((p.x-.46)*.40-(p.y-.688),.016)*step(crest,.059));
      dye=sewnNumber(dye,vec2((p.x+.40)/.168,(p.y-.49)/.139),shirtNumber);
    }
    if(back>.55)dye=sewnNumber(dye,vec2(-p.x/.385,(p.y-.395)/.347),shirtNumber);
  }else if(abs(part-1.)<.45){
    float belt=smoothstep(.76,.82,p.y)*(1.-smoothstep(.93,.98,p.y));
    vec3 leather=mix(jersey*.34,vec3(.07,.08,.09),.58);
    dye=mix(dye,leather,belt);
    float buckle=front*belt*smoothstep(.17,.12,abs(p.x));
    dye=mix(dye,mix(vec3(.78,.79,.81),trim,.28),buckle*.9);
  }else if(abs(part-2.)<.45){
    if(shirtStyle>1.5)dye=mix(jersey,trim,shirtStyle>2.5?.52:.81);
    dye=mix(dye,trim,max(narrow(p.y-.44,.024),narrow(p.y-.51,.008)));
  }else if(part>4.5&&part<6.5){
    if(shirtStyle>.5&&shirtStyle<1.5)dye=mix(dye,mix(trim,trousers,.42),regularStripe(angular*15.,.045)*.53);
    float piping=narrow(p.z-.045,.050)*smoothstep(.75,.9,abs(p.x));
    dye=mix(dye,trim,piping);
  }
  vec3 skinBase=skinTone;
  if(batGloves>.5&&part>1.5&&part<3.5){
    float arm=part<2.5?1.:smoothstep(.245,.266,p.y);
    skinBase=mix(skinTone,baseLayer,arm);
    if(part>2.5)skinBase*=1.-.24*narrow(p.y-.826,.022);
    if(part>2.5)skinBase=mix(skinBase,trim,max(narrow(p.y-.275,.012),narrow(p.y-.318,.004))*.89);
  }
  if(abs(part-4.)<.45&&batGloves>.5)skinBase=mix(vec3(.86,.83,.74),trim,smoothstep(.57,.85,p.y)*.75);
  float weave=.97+.03*sin(p.x*140.+p.y*90.)*cos(p.z*120.-p.y*70.);
  vec3 tinted=source*(1.-cloth-skin)+tone*(cloth*dye*weave+skin*skinBase);
  if(abs(part-6.)<.45){
    float sock=(1.-cloth-skin)*(1.-smoothstep(.42,.58,p.y));
    tinted=mix(tinted,mix(jersey,vec3(.023,.037,.047),.50)*(.68+.54*tone),sock*.86);
    tinted=mix(tinted,trim,sock*max(narrow(p.y-.29,.016),narrow(p.y-.355,.008)));
  }
  return tinted;
}
`;

function shirtMaterial(source,uniforms){
  const m=source.clone();m.name='TRELLIS uniform PBR';m.color.set(0xffffff);m.vertexColors=false;
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='attribute vec3 kitCoord,kitPanel;varying vec3 vKitCoord,vKitPanel;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vKitCoord=kitCoord;vKitPanel=kitPanel;');
    shader.fragmentShader=fabricFunctions+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb=dyeUniform(diffuseColor.rgb);');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <normal_fragment_maps>','vec3 jointNormal=normal;\n#include <normal_fragment_maps>\n if(vKitPanel.x>7.5)normal=jointNormal;')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n if(vKitPanel.x>7.5)roughnessFactor=vKitPanel.x>11.5?.34:.80;')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n if(vKitPanel.x>7.5)metalnessFactor=vKitPanel.x>11.5?.69:0.;');
  };
  m.customProgramCacheKey=()=> 'modular-baseball-fabric-3';
  return m;
}

const compressedHair=new WeakMap(),loweredNecks=new WeakMap();
function seatedNeck(geometry) {
  let seated=loweredNecks.get(geometry);if(seated)return seated;
  seated=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(geometry.attributes))seated.setAttribute(name,attribute);
  seated.index=geometry.index;seated.groups=geometry.groups;
  const pos=geometry.attributes.position.clone();
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i),t=1-THREE.MathUtils.smoothstep(y,.004,.074);
    pos.setXYZ(i,pos.getX(i)*(1+.09*t),y-.038*t,pos.getZ(i)*(1+.08*t)+.024*t);
  }
  seated.setAttribute('position',pos);seated.computeBoundingSphere();loweredNecks.set(geometry,seated);return seated;
}
function underCap(geometry){
  let fit=compressedHair.get(geometry);
  if(fit)return fit;
  fit=new THREE.BufferGeometry();
  for(const [key,value] of Object.entries(geometry.attributes))fit.setAttribute(key,value);
  fit.index=geometry.index;fit.groups=geometry.groups;
  const position=geometry.attributes.position.clone();
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),t=THREE.MathUtils.smoothstep(y,.166,.236);
    position.setXYZ(i,position.getX(i)*(1-.16*t),y-Math.max(0,y-.181)*.34,
      position.getZ(i)*(1-.16*t));
  }
  fit.setAttribute('position',position);fit.computeBoundingSphere();compressedHair.set(geometry,fit);
  return fit;
}

export function installPlayerModel(model,rig,head,role,defaultLook,gear,tier='high') {
  const state={look:defaultLook,loaded:false,hideHead:false,ballGrip:1},facesByName={},hairByName={},hairMeshes=[];
  const skinMats=[],tripoFaceMats=[],hairMats=[],tripoHairMats=[],materialCopies=new Map(),headGroup=new THREE.Group();
  const colorUniform=()=>({value:new THREE.Color()});
  const uniforms={jerseyTone:colorUniform(),trimTone:colorUniform(),pantsTone:colorUniform(),
    skinTone:colorUniform(),numberTone:colorUniform(),shirtStyle:{value:0},shirtNumber:{value:0},
    batGloves:{value:Number(role==='batter')},varsityAtlas:{value:null}};
  const neutralSkin=new THREE.Color('#deb398'),neutralHair=new THREE.Color('#4a2f22'),tintTmp=new THREE.Color();
  function detailMaterial(m) {
    if(materialCopies.has(m))return materialCopies.get(m);
    let result=m;
    if(m.name.startsWith('face-skin')||m.name.startsWith('hair-tint')||m.name.startsWith('face-tripo')||m.name.startsWith('hair-tripo')){
      result=m.clone();
      if(m.name.startsWith('face-tripo'))tripoFaceMats.push(result);
      else if(m.name.startsWith('hair-tripo'))tripoHairMats.push(result);
      else (m.name.startsWith('face-skin')?skinMats:hairMats).push(result);
    }
    materialCopies.set(m,result);return result;
  }
  function detailNode(source,isHair) {
    const object=source.clone(true);object.traverse(mesh=>{
      if(!mesh.isMesh)return;
      // Keep other looks available to the locker without uploading every
      // face and haircut to the headset before the player's first at bat.
      mesh.userData.isLookSelected=()=>object.visible;
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(detailMaterial):detailMaterial(mesh.material);
      // Cap/helmet already casts crisp head shadow silhouette; skipping shadow pass on high-poly face/hair saves shadow cost on Quest 2 72Hz.
      mesh.castShadow=role==='preview';mesh.receiveShadow=true;
      const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      const isTripoFace=mats.some(m=>m?.name?.startsWith('face-tripo'));
      if(isHair)hairMeshes.push({mesh,bare:mesh.geometry,capped:underCap(mesh.geometry)});
      else if(!isTripoFace)mesh.geometry=seatedNeck(mesh.geometry);
    });
    headGroup.add(object);return object;
  }
  function setHideHead(enabled) {
    state.hideHead=Boolean(enabled);
    headGroup.visible=!state.hideHead;
  }
  function apply(look) {
    state.look=look;
    if(!state.loaded)return;
    uniforms.jerseyTone.value.set(look.jersey);uniforms.trimTone.value.set(look.trim);
    uniforms.pantsTone.value.set(look.pants);uniforms.skinTone.value.set(look.skin);
    uniforms.numberTone.value.copy(uniformInk(uniforms.jerseyTone.value,uniforms.trimTone.value));
    uniforms.shirtStyle.value=styles.indexOf(look.style);uniforms.shirtNumber.value=look.number;
    const build=look.build==='lean'?.91:look.build==='power'?1.11:1;
    model.morphTargetInfluences[0]=build*look.buildScale-1;
    model.morphTargetInfluences[1]=role==='batter'?1:role==='pitcher'?0:role==='preview'?.19:.30;
    model.morphTargetInfluences[2]=role==='pitcher'?state.ballGrip:0;
    headGroup.scale.setScalar(look.faceScale);
    headGroup.visible=!state.hideHead;
    const capped=role!=='preview'||look.headwear==='game';
    gear.head.visible=capped;
    for(const name of faces)facesByName[name].visible=name===look.face;
    for(const name of haircuts)hairByName[name].visible=name===look.hair;
    for(const {mesh,bare,capped:cut} of hairMeshes)mesh.geometry=capped?cut:bare;
    for(const m of skinMats)m.color.set(look.skin);
    for(const m of tripoFaceMats){
      // Gently shift Tripo photorealistic skin toward chosen skin tone without washing out eyes/brows
      tintTmp.set(look.skin);
      m.color.setRGB(
        THREE.MathUtils.clamp(.52 + .48*(tintTmp.r/Math.max(.08,neutralSkin.r)), .48, 1.32),
        THREE.MathUtils.clamp(.52 + .48*(tintTmp.g/Math.max(.08,neutralSkin.g)), .44, 1.32),
        THREE.MathUtils.clamp(.52 + .48*(tintTmp.b/Math.max(.08,neutralSkin.b)), .40, 1.32)
      );
    }
    for(const m of hairMats)m.color.set(look.hairColor);
    for(const m of tripoHairMats){
      tintTmp.set(look.hairColor);
      m.color.setRGB(
        THREE.MathUtils.clamp(tintTmp.r/Math.max(.06,neutralHair.r), .28, 2.2),
        THREE.MathUtils.clamp(tintTmp.g/Math.max(.06,neutralHair.g), .28, 2.2),
        THREE.MathUtils.clamp(tintTmp.b/Math.max(.06,neutralHair.b), .28, 2.2)
      );
    }
  }
  const ready=typeof document==='undefined'?Promise.resolve(false):loadTemplates(tier).then(parts=>{
    if(!parts.merged){
      parts.merged=parts.body.legacy
        ? mergedBody(parts.body.parts,model.skeleton,rig,tier)
        : continuousBody(parts.body.scene,model.skeleton,rig);
    }
    const body=parts.merged;
    uniforms.varsityAtlas.value=numberAtlas();
    const mats=body.materials.map(m=>shirtMaterial(m,uniforms));
    const fittedGloves=role==='batter'&&!!body.batting;
    model.geometry=fittedGloves?body.batting:body.geometry;model.material=mats.length===1?mats[0]:mats;model.updateMorphTargets();
    for(const n of faces)facesByName[n]=detailNode(parts.face[n],false);
    for(const n of haircuts)hairByName[n]=detailNode(parts.hair[n],true);
    headGroup.name='Modular head and fitted equipment';headGroup.position.y=tripoFaceMats.length?-.020:-.012;
    headGroup.add(gear.head);head.add(headGroup);
    if(gear.body&&(role!=='batter'||fittedGloves))model.add(gear.body);
    state.loaded=true;model.userData.generated=true;apply(state.look);return true;
  }).catch(error=>{console.warn('Player modules could not load',error);return false;});
  function throwingGrip(amount) {
    state.ballGrip=amount;if(state.loaded)model.morphTargetInfluences[2]=amount;
  }
  return {ready,apply,state,throwingGrip,setHideHead};
}
