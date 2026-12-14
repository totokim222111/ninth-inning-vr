import * as THREE from 'three';
import {loadPlayerBodyParts} from './player-model.js';

// Ball-centred control points for the throwing hand in controller space.
// The actor and its fallback share the same grip and release contacts.
export const fingerPoses={
  closed:[
    [[-.021,.001,.043],[-.022,.026,.029],[-.017,.040,.006],[-.015,.035,-.014]],
    [[-.001,.005,.047],[.002,.033,.029],[.004,.043,.003],[.005,.035,-.018]],
    [[.020,-.002,.044],[.034,.003,.027],[.041,-.011,.006],[.029,-.025,-.002]],
    [[.035,-.008,.048],[.044,-.018,.035],[.040,-.030,.019],[.027,-.032,.014]],
    [[-.012,-.019,.058],[-.030,-.025,.037],[-.031,-.029,.014],[-.021,-.034,-.009]]
  ],
  open:[
    [[-.021,.001,.043],[-.025,.012,.015],[-.029,.015,-.008],[-.031,.014,-.025]],
    [[-.001,.005,.047],[-.003,.019,.018],[-.004,.024,-.006],[-.005,.024,-.027]],
    [[.020,-.002,.044],[.023,.008,.018],[.025,.012,-.004],[.026,.011,-.020]],
    [[.035,-.008,.048],[.040,-.004,.027],[.043,-.003,.008],[.043,-.004,-.005]],
    [[-.012,-.019,.058],[-.034,-.025,.042],[-.048,-.026,.028],[-.057,-.024,.014]]
  ]
};

// Knuckle, two interphalangeal joints and tip measured on the reconstructed
// right hand. Its thumb points +X, fingertips -Y, and dorsal surface +Z.
const sourceFingers=[
  [[.018,-.083,.009],[.018,-.102,.014],[.016,-.121,.003],[.015,-.134,-.020]],
  [[.002,-.085,.015],[-.002,-.106,.014],[-.003,-.128,.002],[-.005,-.146,-.023]],
  [[-.022,-.083,.013],[-.020,-.104,.018],[-.022,-.124,-.001],[-.022,-.138,-.018]],
  [[-.036,-.080,.014],[-.036,-.098,.010],[-.037,-.113,.004],[-.039,-.124,-.007]],
  [[.028,-.061,-.009],[.035,-.075,-.006],[.039,-.091,-.011],[.041,-.103,-.015]]
];
const curve=line=>new THREE.CatmullRomCurve3(line.map(p=>new THREE.Vector3(...p)));
function palmDirection(p,out){
  return out.set(-p.x*.94,p.z*.76-p.y*.04,p.y*.96+p.z*.10);
}
function landmarks(target) {
  return sourceFingers.map((line,f)=>{
    const native=curve(line),posed=curve(target[f]),segments=[];
    for(let i=0;i<14;i++){
      const t=i/14,p=native.getPoint(t),d=native.getPoint((i+1)/14).sub(p);
      segments.push({p,d,inv:1/d.lengthSq()});
    }
    return {native,posed,segments,base:line[0][1],radius:[.0103,.0106,.0099,.0084,.0121][f]};
  });
}
function retarget(mesh,target,nails) {
  const original=mesh.geometry,src=original.attributes.position,local=mesh.matrixWorld;
  const tracks=landmarks(target),output=new Float32Array(src.count*3);
  const p=new THREE.Vector3(),openPalm=new THREE.Vector3(),sum=new THREE.Vector3();
  const v=new THREE.Vector3(),d=new THREE.Vector3(),bestPoint=new THREE.Vector3(),posed=new THREE.Vector3();
  const n=new THREE.Vector3(),tangent=new THREE.Vector3(),q=new THREE.Quaternion();
  for(let i=0;i<src.count;i++){
    p.fromBufferAttribute(src,i).applyMatrix4(local);
    palmDirection(p,openPalm);openPalm.x-=.002;openPalm.y-=.014;openPalm.z+=.121;
    sum.set(0,0,0);let total=0,nail=0;
    for(const finger of tracks){
      const flex=1-THREE.MathUtils.smoothstep(p.y,finger.base-.006,finger.base+.021);
      if(!flex)continue;
      let near=Infinity,u=0;
      for(let j=0;j<finger.segments.length;j++){
        const {p:start,d:step,inv}=finger.segments[j];
        const h=THREE.MathUtils.clamp(v.copy(p).sub(start).dot(step)*inv,0,1);
        d.copy(start).addScaledVector(step,h);
        const squared=d.distanceToSquared(p);
        if(squared<near){near=squared;u=(j+h)/finger.segments.length;}
      }
      const distance=Math.sqrt(near);
      const w=flex*(1-THREE.MathUtils.smoothstep(distance,.013,.034))/Math.pow(.004+distance,4);
      if(!w)continue;
      finger.native.getPoint(u,bestPoint);
      finger.native.getTangent(u,n);
      if(nails&&u>.68){
        tangent.set(0,0,1).addScaledVector(n,-n.z).normalize();
        d.copy(p).sub(bestPoint);const dorsal=d.dot(tangent);
        v.crossVectors(tangent,n).normalize();
        const across=d.dot(v)/(finger.radius*.73),along=(u-.85)/.135;
        const mask=1-THREE.MathUtils.smoothstep(across*across+along*along,.64,1.05);
        nail+=w*mask*THREE.MathUtils.smoothstep(dorsal,.001,.005);
      }
      palmDirection(n,d).normalize();
      finger.posed.getTangent(u,tangent);q.setFromUnitVectors(d,tangent);
      palmDirection(v.copy(p).sub(bestPoint),d).applyQuaternion(q);
      const along=d.dot(tangent),limit=finger.radius*(1-.19*u);
      d.addScaledVector(tangent,-along);
      const radius=d.length();
      if(radius>limit)d.multiplyScalar((limit+.18*limit*(1-Math.exp(-(radius-limit)/limit)))/radius);
      d.addScaledVector(tangent,THREE.MathUtils.clamp(along,-.004,.004));
      finger.posed.getPoint(u,posed).add(d);
      v.copy(openPalm).lerp(posed,flex);sum.addScaledVector(v,w);total+=w;
    }
    if(total)sum.divideScalar(total);else sum.copy(openPalm);
    if(nails)nails[i]=total?nail/total:0;
    sum.toArray(output,i*3);
  }
  return new THREE.Float32BufferAttribute(output,3);
}
// Subdivide the near-hand scan across welded 3D edges while retaining its UV
// islands.  At controller distance this rounds the outline of the finger pads.
function subdivide(source) {
  const g=source.geometry,a=g.attributes,vertex=[],weld=[],points=new Map(),edges=new Map(),neighbors=[];
  for(let i=0;i<a.position.count;i++){
    const p=new THREE.Vector3().fromBufferAttribute(a.position,i),key=p.toArray().map(x=>Math.round(x*1e6)).join('/');
    if(!points.has(key)){points.set(key,vertex.length);vertex.push(p);neighbors.push(new Set());}
    weld.push(points.get(key));
  }
  const key=(a,b)=>a<b?a+'/'+b:b+'/'+a,order=g.index.array;
  function record(u,v,o) {
    const i=weld[u],j=weld[v],k=key(i,j);
    if(!edges.has(k))edges.set(k,[]);
    edges.get(k).push(weld[o]);neighbors[i].add(j);neighbors[j].add(i);
  }
  for(let t=0;t<order.length;t+=3){
    const i=order[t],j=order[t+1],k=order[t+2];record(i,j,k);record(j,k,i);record(k,i,j);
  }
  const p=[],uv=[],ids=[],mid=new Map();
  const smooth=vertex.map((v,i)=>{
    const n=neighbors[i].size,beta=n===3?3/16:3/(8*Math.max(1,n));
    const at=v.clone().multiplyScalar(1-n*beta);for(const j of neighbors[i])at.addScaledVector(vertex[j],beta);
    return at;
  });
  for(let i=0;i<weld.length;i++){p.push(...smooth[weld[i]].toArray());uv.push(a.uv.getX(i),a.uv.getY(i));}
  function middle(i,j){
    const k=key(i,j);if(mid.has(k))return mid.get(k);
    const s=weld[i],t=weld[j],opposite=edges.get(key(s,t)),v=vertex[s].clone().add(vertex[t]);
    if(opposite.length===2)v.multiplyScalar(.375).addScaledVector(vertex[opposite[0]],.125).addScaledVector(vertex[opposite[1]],.125);
    else v.multiplyScalar(.5);
    const index=p.length/3;mid.set(k,index);p.push(...v.toArray());
    uv.push((a.uv.getX(i)+a.uv.getX(j))*.5,(a.uv.getY(i)+a.uv.getY(j))*.5);return index;
  }
  for(let t=0;t<order.length;t+=3){
    const i=order[t],j=order[t+1],k=order[t+2],ij=middle(i,j),jk=middle(j,k),ki=middle(k,i);
    ids.push(i,ij,ki,ij,j,jk,ki,jk,k,ij,jk,ki);
  }
  const detail=new THREE.BufferGeometry();detail.setIndex(ids);
  detail.setAttribute('position',new THREE.Float32BufferAttribute(p,3));detail.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return {geometry:detail,matrixWorld:source.matrixWorld};
}
function smoothNormals(geometry,position,seams){
  const temp=new THREE.BufferGeometry();temp.index=geometry.index;temp.setAttribute('position',position);temp.computeVertexNormals();
  const n=temp.attributes.normal,normal=new THREE.Vector3(),t=new THREE.Vector3();
  for(const group of seams){
    normal.set(0,0,0);
    for(const i of group)normal.add(t.fromBufferAttribute(n,i));
    normal.normalize();for(const i of group)n.setXYZ(i,normal.x,normal.y,normal.z);
  }
  return n;
}
let shared;
function prepareHand(root){
  let source;root.traverse(node=>{if(!source&&node.isMesh)source=node;});
  if(!source)throw new Error('Missing rendered throwing hand');
  // Use the scanned hand directly without 4x Loop subdivision (~12K tris/eye saved on Quest 2 while keeping smooth normals & nail beds).
  const closeScan={geometry:source.geometry,matrixWorld:source.matrixWorld},original=closeScan.geometry,nails=new Float32Array(original.attributes.position.count);
  const closed=retarget(closeScan,fingerPoses.closed,nails),open=retarget(closeScan,fingerPoses.open);
  const geometry=new THREE.BufferGeometry();geometry.index=original.index;
  for(const name of ['uv','uv1'])if(original.attributes[name])geometry.setAttribute(name,original.attributes[name]);
  const seams=new Map(),p=original.attributes.position;
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e6)).join('/');
    if(!seams.has(key))seams.set(key,[]);seams.get(key).push(i);
  }
  const joined=[...seams.values()].filter(a=>a.length>1);
  geometry.setAttribute('position',closed);geometry.setAttribute('normal',smoothNormals(geometry,closed,joined));
  geometry.setAttribute('nailBed',new THREE.Float32BufferAttribute(nails,1));
  geometry.morphAttributes.position=[open];geometry.morphAttributes.normal=[smoothNormals(geometry,open,joined)];
  geometry.computeBoundingSphere();geometry.name='TRELLIS hand with baseball grip';
  return {geometry,material:source.material};
}

export function installThrowingHand(hand,cuff,tier='high') {
  const skin={value:new THREE.Color('#ac785b')};
  const ready=typeof document==='undefined'?Promise.resolve(false):loadPlayerBodyParts(tier).then(parts=>{
    shared??=prepareHand(parts.hand);
    const previous=hand.morphTargetInfluences[0],material=shared.material.clone();
    material.name='TRELLIS throwing hand skin';material.color.set(0xffffff);
    material.onBeforeCompile=shader=>{
      shader.uniforms.throwingSkin=skin;
      shader.vertexShader='attribute float nailBed;varying float vNail;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n vNail=nailBed;');
      shader.fragmentShader='uniform vec3 throwingSkin;varying float vNail;\n'+shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n float handDetail=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));\n diffuseColor.rgb=mix(throwingSkin,vec3(.78,.54,.46),vNail*.32)*clamp(.22+1.02*sqrt(max(0.,handDetail)),.29,1.14);')
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.31,vNail);');
    };
    material.customProgramCacheKey=()=> 'tracked-trellis-pitching-skin-1';
    hand.geometry=shared.geometry;hand.material=material;hand.updateMorphTargets();
    hand.morphTargetInfluences[0]=previous;hand.add(cuff);hand.userData.generated=true;return true;
  }).catch(error=>{console.warn('Tracked hand could not load',error);return false;});
  return {ready,skin};
}
