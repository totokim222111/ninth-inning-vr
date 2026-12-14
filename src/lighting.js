import * as T from 'three';
import { WEATHER_PRESETS } from './stadiums.js';

export const QUALITY_TIERS = {
  high: {shadowSize:1536,coarseShadowSize:1024,textureSize:Infinity,uniformTextureSize:Infinity,anisotropy:Infinity,particleDensity:1,clubhouseDpr:1.5},
  vr: {shadowSize:512,coarseShadowSize:512,textureSize:1536,uniformTextureSize:1024,anisotropy:2,particleDensity:.55,clubhouseDpr:1},
};

export async function selectQualityTier() {
  const override=new URLSearchParams(location.search).get('tier');
  if(override==='high'||override==='vr')return override;
  if(/OculusBrowser|Android|iPhone/i.test(navigator.userAgent))return 'vr';
  try{if(await navigator.xr?.isSessionSupported('immersive-vr'))return 'vr';}catch{/* Screen fallback. */}
  return 'high';
}

// Bundle only small uploads during loading. During a session always stage
// one texture per XR frame, even when window rAF is suspended.
export function createTextureWarmup(renderer,tier) {
  const queue=new Map(),ready=new WeakMap();
  const original=tier==='high'?new WeakMap():null;
  let activeTier=tier;
  let scheduled=false;
  function update() {
    const job=queue.entries().next().value;
    if(!job)return;
    const [texture,{resolve,reject}]=job;
    queue.delete(texture);
    try{
      const profile=QUALITY_TIERS[activeTier];
      const saved=original?.get(texture);
      if(activeTier==='high'&&saved){
        texture.image=saved.image;texture.anisotropy=saved.anisotropy;texture.needsUpdate=true;
        original.delete(texture);
      }
      const image=texture.image,anisotropy=texture.anisotropy;
      if(!texture.isDataTexture&&!Array.isArray(image)){
        const maxSize=texture.name.startsWith('body ')?profile.uniformTextureSize:profile.textureSize;
        const ratio=maxSize/Math.max(image.width,image.height);
        if(ratio<1&&!texture.isCanvasTexture){
          const scaled=document.createElement('canvas');
          scaled.width=Math.max(1,Math.round(image.width*ratio));scaled.height=Math.max(1,Math.round(image.height*ratio));
          scaled.getContext('2d').drawImage(image,0,0,scaled.width,scaled.height);
          texture.image=scaled;texture.needsUpdate=true;
        }
        if(texture.anisotropy>profile.anisotropy){
          texture.anisotropy=profile.anisotropy;texture.needsUpdate=true;
        }
        if(original&&!saved&&(image!==texture.image||anisotropy!==texture.anisotropy)){
          original.set(texture,{image,anisotropy});
        }
      }
      renderer.initTexture(texture);ready.set(texture,{version:texture.version,tier:activeTier});resolve();
    }catch(error){reject(error);}
  }
  function preflight(){
    const start=performance.now();
    let pixels=0;
    for(let i=0;i<5&&queue.size;i++){
      const next=queue.keys().next().value;
      const image=next.image,area=(image?.width||512)*(image?.height||512);
      if(i&&(pixels+area>262144||performance.now()-start>1.45))break;
      pixels+=area;update();
    }
  }
  function schedule() {
    if(!queue.size||scheduled||renderer.xr.isPresenting)return;
    scheduled=true;
    requestAnimationFrame(()=>{
      scheduled=false;if(!renderer.xr.isPresenting)preflight();schedule();
    });
  }
  renderer.xr.addEventListener('sessionend',schedule);
  function texture(map) {
    const prior=ready.get(map);
    if(!map?.isTexture||!map.image||map.isRenderTargetTexture||
      prior?.version===map.version&&prior.tier===activeTier)return Promise.resolve();
    if(queue.has(map))return queue.get(map).promise;
    let resolve,reject;
    const promise=new Promise((done,fail)=>{resolve=done;reject=fail;});
    queue.set(map,{promise,resolve,reject});schedule();
    return promise;
  }
  function prepare(root) {
    const maps=new Set();
    root.traverse(object=>{
      if(object.userData.isLookSelected&&!object.userData.isLookSelected())return;
      for(const material of [].concat(object.material||[])){
        for(const value of Object.values(material))if(value?.isTexture)maps.add(value);
        for(const {value} of Object.values(material.uniforms||{}))if(value?.isTexture)maps.add(value);
      }
    });
    return Promise.all([...maps].map(texture));
  }
  function setTier(value,root){
    if(activeTier===value)return Promise.resolve();
    activeTier=value;
    return prepare(root);
  }
  return {prepare,texture,update,setTier};
}

// The PNG stores a prefiltered, linear HDR CubeUV atlas. Log encoding keeps
// floodlight reflections brighter than white without shipping float images.
const LOG_RANGE=Math.log1p(32*64);
const halfRadiance=Uint16Array.from({length:256},(_,i)=>T.DataUtils.toHalfFloat(Math.expm1(LOG_RANGE*i/255)/32));
const one=T.DataUtils.toHalfFloat(1);
async function loadReflection(mode) {
  const response=await fetch(new URL('../assets/park/'+mode+'-reflections.png',import.meta.url));
  if(!response.ok) throw new Error('구장 반사 맵을 열 수 없습니다. '+mode);
  const bitmap=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
  const {width,height}=bitmap,canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(bitmap,0,0);bitmap.close();
  const pixels=context.getImageData(0,0,width,height).data,linear=new Uint16Array(pixels.length);
  for(let i=0;i<pixels.length;i+=4) {
    linear[i]=halfRadiance[pixels[i]];linear[i+1]=halfRadiance[pixels[i+1]];linear[i+2]=halfRadiance[pixels[i+2]];linear[i+3]=one;
  }
  const texture=new T.DataTexture(linear,width,height,T.RGBAFormat,T.HalfFloatType);
  texture.name=mode+' stadium reflections';texture.mapping=T.CubeUVReflectionMapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;texture.colorSpace=T.LinearSRGBColorSpace;
  texture.generateMipmaps=false;texture.needsUpdate=true;
  return texture;
}

export function configureLighting(renderer,scene,park,initialNight=false,tier='high',warmup=null) {
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const key=park.keyLight,shadow=key.shadow,camera=shadow.camera;
  key.castShadow=true;
  const coarse=window.matchMedia?.('(pointer: coarse)').matches;
  const shadowSize=()=>QUALITY_TIERS[renderer.xr.isPresenting?'vr':tier][coarse?'coarseShadowSize':'shadowSize'];
  shadow.mapSize.setScalar(shadowSize());
  camera.left=-15;camera.right=15;camera.top=13;camera.bottom=-13;camera.near=.4;
  shadow.normalBias=.012;shadow.bias=-.00018;
  const maps={};
  let active=null,activeWeather=null,lastShadow=-Infinity,xrShadowActive=false;
  function applyReflection() {
    const texture=maps[active];
    if(!texture)return;
    const intensity=WEATHER_PRESETS[activeWeather].envIntensity;
    scene.environment=texture;
    park.setEnvironmentMap?.(texture,intensity);
  }
  const ready=Promise.all(['day','night'].map(async mode=>{
    const texture=await loadReflection(mode);
    if(warmup)await warmup.texture(texture);
    maps[mode]=texture;
    if(active===mode) applyReflection();
  }));
  function setWeather(presetId='day') {
    const p=WEATHER_PRESETS[presetId]||WEATHER_PRESETS.day;
    if(activeWeather===p.id) return;
    activeWeather=p.id;
    active=p.envMode;
    park.setWeather(p.id);
    applyReflection();
    scene.environmentIntensity=p.envIntensity;
    renderer.toneMappingExposure=p.exposure;
    camera.far=key.position.distanceTo(key.target.position)+28;
    camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate=true;lastShadow=-Infinity;
  }
  function setNight(night) {
    setWeather(night?'night':'day');
  }
  function update(time,moving,skipShadows=false) {
    const presenting=!!renderer.xr.isPresenting;
    if(presenting!==xrShadowActive) {
      xrShadowActive=presenting;
      const sz=shadowSize();
      if(shadow.mapSize.x!==sz) {
        shadow.mapSize.set(sz,sz);
        if(shadow.map){shadow.map.dispose();shadow.map=null;}
        renderer.shadowMap.needsUpdate=true;lastShadow=-Infinity;
      }
    }
    if(skipShadows) return;
    const rate=presenting?1/12:(moving?1/40:1/12);
    if(time-lastShadow>=rate) {
      renderer.shadowMap.needsUpdate=true;lastShadow=time;
    }
  }
  setWeather(initialNight?'night':'day');
  let studio;
  function studioEnvironment(){
    if(!studio)studio=loadReflection('studio').catch(error=>{studio=null;throw error;});
    return studio;
  }
  return {ready,setNight,setWeather,update,dayEnvironment:()=>maps.day||scene.environment,
    studioEnvironment};
}
