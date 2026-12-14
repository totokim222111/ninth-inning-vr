import * as T from 'three';
import {createPark,fenceDistance,checkOutfieldTargetHit,OUTFIELD_TARGETS} from './park.js';
import {configureLighting,createTextureWarmup,QUALITY_TIERS,selectQualityTier} from './lighting.js';
import {createBaseball,createBat,createBattingGrip,createGlove,createPlayer,createPitchingHand} from './actors.js';
import {createSound} from './sound.js';
import {createUI} from './ui.js';
import {createGame} from './game.js';
import {defenseView,runnerView,attachFieldBall} from './field-view.js';
import {createFieldCamera} from './field-camera.js';
import {createBallTrail,createImpactVFX} from './ball-trail.js';
import {createBatReticle} from './bat-reticle.js';
import {contactSwell} from './bat-feedback.js';
import {duelBoard} from './duel.js';
import {createDuelTargets} from './duel-view.js';
import {createXR} from './immersive.js';
import {createVRClubhouse} from './vr-clubhouse.js';
import {resetGripSettings} from './grip-calibration.js';
import {v,add,sub,unit,scale,length,clamp,mix,STEP,RADIUS,PLATE,pitchTypes,fieldingSpots,interpolateBat,batPalm,battingStance,pocketSize} from './physics.js';
import {defaults,getSettings,saveSettings,players,clubs,getCareer,saveCareer,readLocal,writeLocal,opponent,newGame,normalizeHands,playerHands,handsLocked,handForRole,stageName} from './league.js';
import {getLook,saveLook,normalizeLook,defaultLook,rosterLook,clubKit} from './appearance.js';
import {createPro,proPlayer,savePro,loadPro,proControlKeys,seasonControls,startProGame,ledger,money,duties} from './pro-career.js';
import {broadcastView,resumeLine,finalPlayerLine} from './screen-play.js';
import {wbcFixture,startWbcGame,allStarClub,allStarFixture,startAllStarGame,ensureMeta,useBaseballCareer,syncPinupUnlocks,ensureMatchBets} from './career-meta.js';
import {catchballEventReady,catchballRewardReady,completeCatchball,takeCatchballUnlock,CATCHBALL_UNLOCK_NOTICE,CATCHBALL_DEFAULT} from './career-meta.js';
import {activePerksForState,awardPerkXp,perkSummaryList,heroineBondPassives} from './perks.js';
import {upcoming,clubLabel} from './season.js';
import {createLockerPreview} from './locker-preview.js';
import {STADIUM_THEMES,WEATHER_PRESETS,stadiumForClub,resolveWeather,buildIntroAnnouncement} from './stadiums.js';
import {teamCrestMeta} from './team-crests.js';

const cv=document.getElementById('field');
const catchballQA=new URLSearchParams(location.search).get('catchball')==='1';
// The archived park is a separate, opt-in demo. A regular career does not
// fetch its actor, dialogue, audio manifest or park construction code.
const [catchballModule,catchballParkModule]=catchballQA?await Promise.all([
 import('./catchball.js'),import('./catchball-park.js'),
]):[null,null];
const CATCHBALL_SPOT=catchballModule?.CATCHBALL_SPOT;
const catchballLegacyScene=new URLSearchParams(location.search).get('scene')==='old';
const catchballLegacyPark=new URLSearchParams(location.search).get('park')==='old';
const catchballQaPartner=new URLSearchParams(location.search).get('partner')||'chatjip';
// Block iOS Safari double-tap zoom, pinch zoom, long-press callout and accidental text selection
// across game & UI controls while keeping text inputs/selects fully usable.
const isEditableTarget=el=>!!el?.closest?.('input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea,select');
document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false});
document.addEventListener('gesturechange',e=>e.preventDefault(),{passive:false});
document.addEventListener('gestureend',e=>e.preventDefault(),{passive:false});
document.addEventListener('dblclick',e=>{if(!isEditableTarget(e.target))e.preventDefault();},{passive:false});
document.addEventListener('contextmenu',e=>{if(!isEditableTarget(e.target))e.preventDefault();});
document.addEventListener('selectstart',e=>{if(!isEditableTarget(e.target))e.preventDefault();});
let lastTouchEndAt=0,usedTouch=false;
document.addEventListener('touchend',e=>{
  usedTouch=true;
  if(isEditableTarget(e.target))return;
  const now=performance.now();
  // Native buttons already suppress double-tap zoom. Cancelling their touchend
  // also swallows the second click when a player opens and picks a pitch.
  const isMenuBtn=!!e.target?.closest?.('button,a,label,summary');
  if(now-lastTouchEndAt<=320&&!isMenuBtn&&e.cancelable)e.preventDefault();
  lastTouchEndAt=now;
},{passive:false});
const isTouchPlay=()=>usedTouch||!!window.matchMedia?.('(pointer: coarse)').matches||innerWidth<=680;
function vibratePattern(pattern){
  if(xr?.presenting||!settings?.haptic||typeof navigator.vibrate!=='function')return;
  const scale=clamp(settings.haptic,.25,1.25);
  try{
    if(Array.isArray(pattern))navigator.vibrate(pattern.map((ms,i)=>i%2===0?Math.max(8,Math.round(ms*scale)):ms));
    else navigator.vibrate(Math.max(8,Math.round(pattern*scale)));
  }catch{}
}
const settings=getSettings(),selection=readLocal('selection',{})||{};
let team=clubs.some(x=>x[0]===selection.team)?selection.team:'BOS';
let player=players.find(x=>x.id===selection.player)||players[0],career=getCareer(team,player.id);
let look=getLook(team,player);
let role=selection.role==='pitch'?'pitch':'bat';
let practiceRole=role;
let mode=selection.mode==='six'?'six':'career';
function adopt(c){
 career=useBaseballCareer(c);team=c.pro.team;player=proPlayer(c);look=normalizeLook(c.pro.look,defaultLook(team,player));
}
const savedPro=loadPro(selection.careerId);
if(savedPro)adopt(savedPro);
const tier=await selectQualityTier();
let startupReady=false,stageReady=false,vrSupported=false;
const snd=createSound(),scene=new T.Scene(),rig=new T.Group();
snd.preload();
const camera=new T.PerspectiveCamera(59,1,.035,520);rig.add(camera);scene.add(rig);
let renderer;
try{
 renderer=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:false,powerPreference:'high-performance'});
}catch(err){
 document.getElementById('loadMsg').textContent='3D 구장을 열려면 브라우저의 WebGL 2 하드웨어 가속을 켜 주세요.';
 throw err;
}
renderer.outputColorSpace=T.SRGBColorSpace;
let pixelRatio=Math.min(window.devicePixelRatio||1,window.matchMedia?.('(pointer: coarse)').matches?1.35:1.55);renderer.setPixelRatio(pixelRatio);
const warmup=createTextureWarmup(renderer,tier);
const scheduledHome=career.game?.homeCode||(career.pro&&(allStarFixture(career)||wbcFixture(career)||upcoming(career)[0])?.home)||team;
const park=createPark(scene,{stadium:stadiumForClub(scheduledHome,settings.stadium),tier,prepareBackdrop:async root=>{
 await warmup.prepare(root);
 if(stageReady)await renderer.compileAsync(root,camera,scene);
}});
const lighting=configureLighting(renderer,scene,park,settings.night,tier,tier==='vr'?warmup:null);
const preview=createLockerPreview(renderer,lighting,park,tier);
const world=new T.Group();scene.add(world);
const squad={};
function addPlayer(kind,tm,x,y,z,yaw=0){
 const actor=createPlayer(kind,tm,tier);actor.root.position.set(x,y,z);actor.root.rotation.y=yaw;world.add(actor.root);
 if(kind==='catcher')park.registerCatcher(actor);
 return actor;
}
for(const tm of ['home','away']){
 const pitcher=addPlayer('pitcher',tm,0,.255,-18.44),catcher=addPlayer('catcher',tm,0,0,.95,Math.PI);
 const batter=addPlayer('batter',tm,-.78,0,-.17,Math.PI/2);
 const fielders=fieldingSpots.slice(0,7).map(([x,z])=>addPlayer('fielder',tm,x,0,z,Math.atan2(-x,-z)));
 const runners=Array.from({length:4},()=>{const r=addPlayer('runner',tm,0,0,0);r.root.visible=false;return r;});
 squad[tm]={pitcher,catcher,batter,fielders,runners};
}
const playerBat=createBat(),ballMesh=createBaseball(),glove=createGlove(true,'high'),pitchingHand=createPitchingHand(tier);
const readyBats={right:battingStance(1),left:battingStance(-1)};
const battingGrip=createBattingGrip();playerBat.add(battingGrip);
world.add(playerBat,ballMesh,glove,pitchingHand);
const calGroup=new T.Group();calGroup.name='VR Grip Calibration Preview';calGroup.visible=false;
const calBat=createBat(),calGlove=createGlove(true,tier);
const calRing=new T.Mesh(new T.TorusGeometry(.115,.0065,10,32),new T.MeshBasicMaterial({color:0xffd369,transparent:true,opacity:.92,toneMapped:false,depthTest:false}));
calRing.renderOrder=940;calRing.visible=false;
calGroup.add(calBat,calGlove,calRing);scene.add(calGroup);
park.lightPlayers(world);
glove.userData.ready.then(()=>park.lightPlayers(world));
calGlove.userData.ready.then(()=>park.lightPlayers(calGroup));
const contactCanvas=document.createElement('canvas');contactCanvas.width=64;contactCanvas.height=64;
const contactContext=contactCanvas.getContext('2d'),gradient=contactContext.createRadialGradient(32,32,0,32,32,32);
gradient.addColorStop(0,'rgba(255,255,255,.85)');gradient.addColorStop(.43,'rgba(255,255,255,.48)');gradient.addColorStop(1,'rgba(255,255,255,0)');
contactContext.fillStyle=gradient;contactContext.fillRect(0,0,64,64);
const groundMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(contactCanvas),color:0x182025,transparent:true,opacity:.48,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
const shadowLean={x:0,z:0,yaw:0,reach:.5};
const shadow=new T.InstancedMesh(new T.CircleGeometry(1,18).rotateX(-Math.PI/2),groundMat,22);shadow.frustumCulled=false;world.add(shadow);
const zone=new T.Group();world.add(zone);
const zx=PLATE.width/2,zb=PLATE.bottom,zt=PLATE.top,zz=-.405;
const corners=[];
for(const x of [-zx,zx])for(const y of [zb,zt]){
 const sx=x>0?-1:1,sy=y===zt?-1:1;
 corners.push(x+sx*.103,y,zz,x,y,zz,x,y,zz,x,y+sy*.12,zz);
}
const zg=new T.BufferGeometry();zg.setAttribute('position',new T.Float32BufferAttribute(corners,3));
zone.add(new T.LineSegments(zg,new T.LineBasicMaterial({color:0xf6ead0,transparent:true,opacity:.68})));
const gridPts=[];for(const x of [-zx,zx])gridPts.push(x,zb,zz,x,zt,zz);for(const y of [zb,zt])gridPts.push(-zx,y,zz,zx,y,zz);
const gridGeom=new T.BufferGeometry();gridGeom.setAttribute('position',new T.Float32BufferAttribute(gridPts,3));zone.add(new T.LineSegments(gridGeom,new T.LineBasicMaterial({color:0xd8eadd,transparent:true,opacity:.23})));
const aimRing=new T.Mesh(new T.RingGeometry(.032,.041,28),new T.MeshBasicMaterial({color:0xffc452,side:T.DoubleSide,transparent:true,opacity:.94,depthTest:false}));aimRing.renderOrder=5;world.add(aimRing);
const batReticle=createBatReticle(world);
const actionEl=document.getElementById('action');
const locRing=new T.Mesh(new T.RingGeometry(.032,.056,30),new T.MeshBasicMaterial({color:0xf3bd62,side:T.DoubleSide,depthTest:false}));locRing.renderOrder=6;world.add(locRing);
const pocketLines=[];
for(let i=0;i<48;i++){
  if(i%12>=7)continue;
  const a=i*Math.PI/24,b=(i+1)*Math.PI/24;
  pocketLines.push(Math.cos(a),Math.sin(a),0,Math.cos(b),Math.sin(b),0);
}
for(const sign of [-1,1])pocketLines.push(sign,0,-.24,sign,0,.24,0,sign,-.24,0,sign,.24);
const pocketGeom=new T.BufferGeometry();pocketGeom.setAttribute('position',new T.Float32BufferAttribute(pocketLines,3));
const pocketGuide=new T.LineSegments(pocketGeom,new T.LineBasicMaterial({color:0xffcf79,transparent:true,opacity:.52,depthWrite:false}));
pocketGuide.scale.set(pocketSize.x,pocketSize.y,pocketSize.z);pocketGuide.visible=false;world.add(pocketGuide);
const ballTrail=createBallTrail(world);
const impactLightParam=new URLSearchParams(location.search).get('impactLight');
const wantImpactLight=renderTier=>impactLightParam==='on'||impactLightParam==='1'?true:impactLightParam==='off'||impactLightParam==='0'?false:renderTier==='high';
const impactVFX=createImpactVFX(world,{pointLight:wantImpactLight(tier)});
function applyRenderTier(){
 const presenting=renderer.xr.isPresenting;
 document.body.classList.toggle('in-xr',presenting);
 const renderTier=presenting?'vr':tier;
 const {particleDensity}=QUALITY_TIERS[renderTier];
 park.setParticleDensity(particleDensity);impactVFX.setDensity(particleDensity);
 impactVFX.setPointLight(wantImpactLight(renderTier));
 void warmup.setTier(renderTier,scene).catch(error=>console.error('VR 텍스처 준비 오류',error));
}
applyRenderTier();
renderer.xr.addEventListener('sessionstart',applyRenderTier);
renderer.xr.addEventListener('sessionend',applyRenderTier);
const duelTargets=createDuelTargets(world);
const metricEl=document.getElementById('metric'),eventsEl=document.getElementById('events');
let coursePinned=false,aim=v(0,.81,-.41),press=null,ffInput=null,touchGesture=null,launchPending=false,ui,xr,vrClubhouse,match,watchBase=null,impactKick=0,twoHandedGrip=false;
let catchball=null,catchballPark=null,savedStadiumEnv=null,catchballPointer=null,catchballReturnTab='training',catchballQaCareer=null;
let prevPose=null,lastFrame=0,remainder=0,animationTime=0,actorTimer=0,lowSample=0,frameSum=0,frames=0;
let guideAt=-Infinity,guideCrossing=null,hitStop=0,fovPunch=0,baseFov=65,clutchLevel=0,heartbeatAt=0,broadcastCam=false;
let matchIntro=null,matchOutro=null;
const tmp=new T.Vector3(),up=new T.Vector3(0,1,0),matrixDummy=new T.Object3D(),camTarget=new T.Vector3(),camDesired=new T.Vector3(),camStance=new T.Vector3(),ray=new T.Raycaster();
const profile=()=>({team,player,career,role,look,mode});
let storageNotice=false;
function save(p){
 const ok=p.career.pro?savePro(p.career):saveCareer(p.team,p.player.id,p.career);
 if(!ok&&p.career.pro){
   const latest=loadPro(p.career.pro.id);
   if(latest?.pro.revision>p.career.pro.revision){
     ui?.notify('다른 창에 더 최근 기록이 있습니다. 재입장하면 그 기록을 불러옵니다.');return;
   }
 }
 if(!ok&&!storageNotice){storageNotice=true;ui?.notify('저장에 실패해 현재 창에서 기록을 유지합니다.');}
}
function saveSelection(){writeLocal('selection',{team,player:player.archetype||player.id,careerId:career.pro?.id,role:practiceRole,mode});}
const sessionBests=new Map();
function roundKey(position){return 'six.'+(career.pro?.practiceKey||career.pro?.id||team+'.'+player.id)+'.'+position;}
function roundBest(position){
 const key=roundKey(position),saved=readLocal(key,0);
 return Math.max(Number.isFinite(saved)?saved:0,sessionBests.get(key)||0);
}
function recordRound(position,points){
 const key=roundKey(position),best=Math.max(roundBest(position),points);
 sessionBests.set(key,best);
 if(!writeLocal(key,best))ui.notify('개인 최고 기록은 이번 창에서 유지됩니다.');
 if(career?.pro){
   syncPinupUnlocks(career,{sixRole:position,sixPoints:points});
   save(profile());
 }
 return best;
}
function syncEnvironment(g=null){
 const gameObj=g||(match?.s.active?match.s.g:null);
 const homeCode=gameObj?.homeCode||(career.game?.homeCode)||(career.pro&&(allStarFixture(career)||wbcFixture(career)||upcoming(career)[0])?.home)||team;
 const daySeed=gameObj?.proMatch?.fixture?.day||career.game?.proMatch?.fixture?.day||(career.pro&&(allStarFixture(career)||wbcFixture(career)||upcoming(career)[0])?.day)||0;
 const activeStadium=stadiumForClub(homeCode,settings.stadium);
 const activeWeather=resolveWeather(settings.weather,settings.night,daySeed);
 park.setStadium?.(activeStadium);
 lighting.setWeather?.(activeWeather);
 snd.setRain?.(activeWeather==='rain');
 if(match?.s.active&&career?.pro){
   const newly=syncPinupUnlocks(career,{stadium:activeStadium,weather:activeWeather});
   if(newly.length)save(profile());
 }
 const sky=WEATHER_PRESETS[activeWeather]||WEATHER_PRESETS.day,diffuse=Math.max(sky.overcastMix,sky.nightMix*.55);
 const away=Math.hypot(sky.sunDir[0],sky.sunDir[2])||1;
 groundMat.opacity=.54-.22*diffuse;
 shadowLean.x=-sky.sunDir[0]/away;shadowLean.z=-sky.sunDir[2]/away;shadowLean.yaw=Math.atan2(-shadowLean.z,shadowLean.x);
 shadowLean.reach=sky.nightMix>=.65||sky.overcastMix>.5?0:sky.sunsetMix>.5?1.05:.5;
}
function applySettings(){
 saveSettings(settings);syncEnvironment();snd.setMix({effects:settings.effects,music:settings.music});
 match?.syncGestureSettings();
 if(match?.s.active){ui?.playControls(match.s);refreshXR();}
 xr?.applyVRVisuals?.();
 vrClubhouse?.applyVRVisuals?.();
 ui?.menu();
}
function getHands(){
 return match?.s.active&&match.s.playerHands?{...match.s.playerHands}:playerHands(career);
}
function setHands(next){
 const clean=normalizeHands(next,getHands());
 settings.throwHand=clean.throwHand;settings.batHand=clean.batHand;
 saveSettings(settings);
 career.hands={...clean};career.handsConfirmed=true;
 if(career.game&&!career.game.done)career.game.playerHands=Object.freeze({...clean});
 save(profile());
 if(match?.s.active){
   match.setPlayerHands(clean);
   const activeHand=handForRole(clean,role);
   ui?.setHand?.(activeHand);
   if(xr?.presenting)xr.bindHand(activeHand);
   else screenStance();
   refreshXR();
 }
 ui?.menu();
 vrClubhouse?.markDirty?.();
 return clean;
}
function isPortraitView(){return innerWidth/Math.max(1,innerHeight)<.88;}
function portraitFov(minHorizDeg,baseFov,maxFov){
 const aspect=innerWidth/Math.max(1,innerHeight);
 if(aspect>=.9)return baseFov;
 const needed=2*Math.atan(Math.tan(minHorizDeg*Math.PI/360)/Math.max(.36,aspect))*180/Math.PI;
 return clamp(needed,baseFov,maxFov);
}
function centerDemo(){
 rig.position.set(0,0,0);rig.rotation.set(0,0,0);
 const tall=isPortraitView();
 camera.fov=tall?portraitFov(52,65,78):54;camera.near=.08;camera.updateProjectionMatrix();
 camera.position.set(tall?3.2:8.3,tall?9.2:12.4,tall?11.8:14.5);
 camera.lookAt(tall?0:-4.5,tall?2.6:2.4,tall?-44:-51);camera.updateMatrixWorld();
}
function screenStance(){
 rig.position.set(0,0,0);rig.rotation.set(0,0,0);camera.near=.035;
 const tall=isPortraitView();
 if(role==='pitch'){
   baseFov=tall?portraitFov(20,40,53):36;
   camStance.set(0,tall?1.90:1.84,-18.44);
   camTarget.set(0,tall?.58:.85,-.22);
 }else{
   const side=match.s.playerHands.batHand==='right'?-1:1;
   baseFov=tall?portraitFov(48,68,79):57;
   // Behind the plate, with space below the strike zone for the controls.
   camStance.set(tall?side*.071:side*.045,tall?1.385:1.46,tall?1.89:1.62);
   if(!match.s.field)camTarget.set(0,tall?-1.10:-.48,-16.5);
 }
 camera.fov=baseFov;camera.position.copy(camStance);
 camera.lookAt(camTarget);camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
function resize(){
 if(xr?.presenting)return;
 renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/Math.max(1,innerHeight);
 if(catchball?.active){
   rig.position.set(0,0,0);rig.rotation.set(0,0,0);
   camera.position.set(CATCHBALL_SPOT.x,1.61,CATCHBALL_SPOT.z);
   camera.lookAt(CATCHBALL_SPOT.x,1.16,CATCHBALL_SPOT.z-10.5);
   camera.fov=portraitFov(36,53,72);camera.near=.035;
   camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 }else if(match?.s.active){screenStance();ui?.playControls(match.s);}else centerDemo();
}
let wardrobeKey='',wardrobeReady=Promise.resolve(true),dressed=false;
const worn=new WeakMap();
function dressRoster(g) {
 const ownCode=g.proMatch?.allStar?allStarClub(team):g.proMatch?.wbc?'KOR':team;
 const ownHome=g.homeCode===ownCode,slot=g.line?.[ownHome?0:1]||0;
 const uniform={...look};
 if(g.proMatch?.wbc||g.proMatch?.allStar){
   Object.assign(uniform,clubKit(ownCode,!ownHome));
 }else if(!ownHome){
   const homeKit=clubKit(team),road=clubKit(team,true);
   for(const k of ['jersey','pants'])if(uniform[k]===homeKit[k])uniform[k]=road[k];
   if(uniform.style==='classic')uniform.style='road';
 }
 const key=[ownCode,team,player.id,g.homeCode,g.awayCode,slot,JSON.stringify(uniform)].join('|');
 if(key===wardrobeKey)return;
 wardrobeKey=key;dressed=false;
 const changes=[];
 function dress(actor,model){
   const sig=JSON.stringify(model);let entry=worn.get(actor);
   if(!entry||entry.sig!==sig){
     const promise=Promise.resolve(actor.setAppearance(model)).then(ok=>{
       if(ok===false)throw new Error('선수 3D 파츠를 불러오지 못했습니다.');
     });
     entry={sig,promise};
     worn.set(actor,entry);
     entry.promise.catch(()=>{if(worn.get(actor)===entry)worn.delete(actor);});
   }
   changes.push(entry.promise);
 }
 for(const [side,tm] of Object.entries(squad)){
   const home=side==='home',club=home?g.homeCode:g.awayCode,own=club===ownCode;
   const member=n=>rosterLook(club,!home,n,own?uniform:null);
   dress(tm.pitcher,own?uniform:member(0));dress(tm.catcher,member(1));
   dress(tm.batter,own?uniform:member(2+slot));
   tm.fielders.forEach((a,i)=>dress(a,member(3+i)));
   tm.runners.forEach((a,i)=>dress(a,own&&i===0?uniform:member(10+i)));
 }
 dress(pitchingHand,uniform);dress(battingGrip,uniform);
 wardrobeReady=Promise.all(changes).then(()=>{
   park.lightPlayers(world);if(key===wardrobeKey)dressed=true;return true;
 }).catch(error=>{
   if(key===wardrobeKey){wardrobeKey='';console.error('선수 외형 로딩 오류',error);ui?.loadError('선수 모델을 불러오지 못했습니다.');}
   return false;
 });
}
function updateScore(g){if(!g)return;syncEnvironment(g);dressRoster(g);ui?.score(g);if(!match?.s.active||!match.s.round)park.updateScore(g);}
function enabledTeams(){
 const ownCode=match?.s.g?.proMatch?.allStar?allStarClub(team):match?.s.g?.proMatch?.wbc?'KOR':team;
 const ownHome=!match?.s.active||match.s.g.homeCode===ownCode;
 const def=(role==='pitch')===ownHome?'home':'away',off=def==='home'?'away':'home';
 return {def:squad[def],off:squad[off]};
}
function pitchOrigin(){
 const pitcher=enabledTeams().def.pitcher;
 pitcher.root.scale.x=match.s.pitcherHand==='left'?-1:1;
 pitcher.root.rotation.y=0;pitcher.root.position.set(0,.255,-18.44);
 pitcher.pose(match.s.stretch?'stretch':'pitch',match.releasePhase());
 const p=pitcher.rightHandWorld(tmp);return v(p.x,p.y,p.z);
}
const smooth01=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
function activeSeriesLabel(g){
 if(match?.s.round)return '6구 승부';
 if(g?.proMatch?.rival)return '라이벌전 · '+g.proMatch.rival.name;
 if(g?.proMatch?.wbc)return g.proMatch.fixture?.stage||'베이스볼 클래식';
 if(g?.proMatch?.allStar)return '올스타전 · 미드서머 클래식';
 if(career?.pro)return stageName(career)+(career.stage?'':' '+Math.min(162,career.seasonGame+1)+'차전');
 return '정규 시즌 경기';
}
function broadcastPayload(){
 if(matchIntro?.active){
   return {kind:'intro',quick:!!matchIntro.quick,round:!!match.s.round,phase:matchIntro.phase,awayCode:matchIntro.awayCode,homeCode:matchIntro.homeCode,
     series:matchIntro.series,venue:matchIntro.venue,quote:matchIntro.announcement,resumeScore:matchIntro.resumeScore};
 }
 if(matchOutro?.active){
   return {kind:'outro',singleSide:!!matchOutro.singleSide,awayCode:matchOutro.awayCode,homeCode:matchOutro.homeCode,
     awayScore:matchOutro.awayScore,homeScore:matchOutro.homeScore,homeWon:!!matchOutro.homeWon,ownWon:!!matchOutro.ownWon,
     resultBadge:matchOutro.resultBadge,series:matchOutro.series,venue:matchOutro.venue,quote:matchOutro.summary,
     actionLabel:matchOutro.actionLabel,hint:matchOutro.hint,pointsText:matchOutro.pointsText,singleTitle:matchOutro.singleTitle};
 }
 return null;
}
function clearBroadcast(){
 matchIntro=null;matchOutro=null;
 ui?.broadcast?.(null);
}
// The lower third can grow with a long name or a narrow phone. Track the
// free space when its size changes, without layout reads during animation.
const lowerThird=document.getElementById('broadcastCard');
let broadcastReserve=0;
new ResizeObserver(([entry])=>{
 broadcastReserve=(entry.borderBoxSize?.[0]?.blockSize??entry.contentRect.height)+
   (parseFloat(getComputedStyle(lowerThird.parentElement).paddingBottom)||0);
}).observe(lowerThird);
function frameBroadcast(z){
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
 const foot=tmp.set(0,0,z).project(camera);
 const safeY=1-1.70*(1-broadcastReserve/Math.max(1,innerHeight));
 if(foot.y<safeY){
   const tan=Math.tan(camera.fov*Math.PI/360);
   camera.rotateX(Math.atan(foot.y*tan)-Math.atan(safeY*tan));
   camera.updateMatrixWorld();
 }
}
function animateIntroCamera(){
 if(!matchIntro?.active||matchIntro.quick||xr.presenting)return;
 const v=broadcastView(matchIntro.time/matchIntro.duration,isPortraitView(),!!matchIntro.resumeScore,matchIntro.reduced);
 camera.position.set(v.x,v.y,v.z);
 camera.fov=v.fov;
 camera.lookAt(0,v.focusY,v.focusZ);frameBroadcast(-18.44);
}
function beginMatchIntro(continueGame=false){
 const s=match?.s,g=s?.g;if(!s?.active||!g)return;
 const quick=!!s.round||!!xr.presenting;
 const stId=park.getStadium?.()||'harbor', wtId=park.getWeather?.()||'day';
 const st=STADIUM_THEMES[stId]||STADIUM_THEMES.harbor, wt=WEATHER_PRESETS[wtId]||WEATHER_PRESETS.day;
 const awayM=teamCrestMeta(g.awayCode), homeM=teamCrestMeta(g.homeCode);
 const series=activeSeriesLabel(g);
 const venue=st.name+' · '+wt.name;
 const rival=g.proMatch?.rival;
 const resume=!quick&&continueGame?resumeLine(g):null;
 const m=g.proMatch;
 const roleNote=m?.scheduled?m.duty==='starter'?'선발 등판':(duties[m.duty]||'불펜')+' 대기':'지명타자';
 const lineup=player.name+'  ·  3번 타자  ·  '+roleNote;
 const announcement=resume?resume.line:rival?rival.name+'의 '+rival.teamName+'과 맞붙습니다. 코너워크와 2스트라이크 변화구에 대비하세요.':
   !quick?lineup:buildIntroAnnouncement({stadiumId:stId,weatherId:wtId,awayName:awayM.name,homeName:homeM.name,quick});
 matchIntro={active:true,quick,time:0,duration:quick?2.8:resume?2.1:3.95,phase:'matchup',
   reduced:!quick&&window.matchMedia('(prefers-reduced-motion: reduce)').matches,resumeScore:resume?.score,
   awayCode:g.awayCode,homeCode:g.homeCode,stadiumId:stId,weatherId:wtId,series:resume?.series||series,venue,announcement,playballFired:false};
 park.celebrate({kind:'intro',awayCode:g.awayCode,homeCode:g.homeCode,kicker:matchIntro.series,title:g.awayCode+'  '+(resume?.score||'VS')+'  '+g.homeCode,sub:rival?'코너워크 · 2스트라이크 변화구':st.name,accent:rival?'#ffad71':'#ffd369',duration:matchIntro.duration});
 park.setCrowdExcitement?.(quick?.38:.62);
 if(!s.round){
   if(!resume)snd.play('intro',xr.presenting?.72:.85);
   if(!quick&&!xr.presenting)animateIntroCamera();
 }
 ui?.broadcast?.(broadcastPayload());
 refreshXR();
}
function finishIntro(skipped=false){
 if(!matchIntro?.active)return false;
 const wasBlocking=!matchIntro.quick;
 if(wasBlocking&&!matchIntro.resumeScore&&!matchIntro.playballFired)snd.play('playball',.85);
 matchIntro=null;
 ui?.broadcast?.(null);
 if(wasBlocking){
   park.celebrate(null);
   if(!xr.presenting)screenStance();
 }
 refreshXR();
 return wasBlocking;
}
function beginMatchOutro(){
 const s=match?.s,g=s?.g;if(!s?.active||!g)return;
 if(matchIntro?.active)finishIntro(true);
 const stId=park.getStadium?.()||'harbor', wtId=park.getWeather?.()||'day';
 const st=STADIUM_THEMES[stId]||STADIUM_THEMES.harbor, wt=WEATHER_PRESETS[wtId]||WEATHER_PRESETS.day;
 const venue=st.name+' · '+wt.name;
 if(s.round){
   const r=s.round;
   matchOutro={active:true,singleSide:true,time:0,awayCode:g.homeCode,homeCode:g.awayCode,awayScore:r.points,homeScore:0,
     homeWon:true,ownWon:true,winCode:g.homeCode,loseCode:g.awayCode,series:'6구 승부 종료',venue,
     singleTitle:teamCrestMeta(g.homeCode).name+' · '+(role==='bat'?'타격 챌린지':'투구 챌린지'),
     pointsText:r.points+'점',summary:'최종 '+r.points+'점 · 개인 최고 '+r.best+'점 ('+st.name+')',
     actionLabel:'6구 다시 도전',hint:'버튼을 눌러 새 6구 승부를 시작하세요',fireworksAt:[]};
   park.setCrowdExcitement?.(.85);
   park.launchFireworks?.('home');
   ui?.broadcast?.(broadcastPayload());
   refreshXR();
   return;
 }
 const homeWon=g.home>=g.away;
 const winSide=homeWon?'home':'away', loseSide=homeWon?'away':'home';
 const winCode=homeWon?g.homeCode:g.awayCode, loseCode=homeWon?g.awayCode:g.homeCode;
 const ownCode=g.proMatch?.allStar?allStarClub(team):g.proMatch?.wbc?'KOR':team;
 const ownWon=ownCode===winCode;
 const winName=teamCrestMeta(winCode).name;
 const winTeam=squad[winSide], loseTeam=squad[loseSide];
 const walkOff=homeWon&&g.half==='bottom'&&g.outs<3&&g.home>g.away;
 // Meet the scoring runner from third. The rest of the home team comes
 // from the first-base side, not from defensive positions.
 const winStartSpots=walkOff?[[-3.9,0,-3.9],[7.6,0,-2.2],[10.8,0,-4],[13.8,0,-5.2],[15,0,-6.6],[17,0,-6.1]]:
   [[0,.255,-18.44],[0,0,-5.2],[8.8,0,-17.8],[5.4,0,-25.4],[-5.8,0,-25.6],[-9.2,0,-18.0],[0,0,-29.2]];
 const winStarts=winStartSpots.map(([x,y,z])=>({x,y,z}));
 const huddleOffsets=[[0,.255,0],[1.22,.12,.82],[-1.24,.12,.88],[1.72,.06,-.66],[-1.76,.06,-.60],[.64,.04,-1.76],[-.68,.04,-1.74]];
 const winTargets=huddleOffsets.map(([dx,dy,dz])=>walkOff?{x:dx*1.05,y:0,z:-.55+dz}:{x:dx,y:dy,z:-18.44+dz});
 const loseSign=homeWon?-1:1;
 const dugoutX=loseSign*26.2, dugoutZ=-10.3;
 const loseStarts=[
   {x:loseSign*4.6,y:0,z:-15.6},
   {x:loseSign*2.4,y:0,z:-4.8},
   {x:loseSign*7.6,y:0,z:-11.2}
 ];
 const bet=betOutcome(g,career);
 const gain=g.proMatch?.fixture?.id===career.pro?.recent[0]?.id?career.pro?.recent[0]?.progress:null;
 const line=finalPlayerLine(g.proMatch);
 matchOutro={active:true,singleSide:false,time:0,homeWon,ownWon,winSide,loseSide,winCode,loseCode,
   awayCode:g.awayCode,homeCode:g.homeCode,awayScore:g.away,homeScore:g.home,
   resultBadge:walkOff?(ownWon?'끝내기 승리':'끝내기 패배'):ownWon?'승리':'패배',series:(walkOff?'끝내기 · ':'경기 종료 · ')+activeSeriesLabel(g),venue,
   summary:[line,bet&&bet.summary+(bet.won?' · '+money(bet.reward.cash)+' 지급':'')].filter(Boolean).join('  ·  '),
   actionLabel:s.pro?'구단 복귀':'다음 경기',
   hint:gain?(gain.promoted?'성장 단계 상승 · ':'')+gain.stage+'   OVR '+gain.ovr.toFixed(1)+'  (+'+gain.delta.toFixed(2)+')':'',
   reduced:window.matchMedia('(prefers-reduced-motion: reduce)').matches,walkOff,winStarts,winTargets,loseStarts,dugout:{x:dugoutX,z:dugoutZ},fireworksAt:walkOff?[.1,1.3,2.7,4.6,7.4]:[.25,2.65,5.25,8.2]};
 park.celebrate({kind:'outro',awayCode:g.awayCode,homeCode:g.homeCode,kicker:walkOff?'WALK-OFF WIN':'FINAL SCORE',
   title:g.awayCode+' '+g.away+'  –  '+g.home+' '+g.homeCode,sub:winName+(walkOff?' 끝내기 승리!':' 승리!'),accent:'#ffd369',duration:28});
 park.setCrowdExcitement?.(ownWon?1.0:.74);
 if(walkOff)park.crowdEvent?.('home',{home:true});
 if(!ownWon)snd.play('outro_loss',.85);
 ui?.broadcast?.(broadcastPayload());
 refreshXR();
}
function handleOutroAction(){
 if(!match?.s.active)return;
 if(match.s.pro)leave();else startCommon();
}
function animateOutroScene(dt){
 const o=matchOutro;if(!o?.active)return;
 const t=o.time;
 let sh=0;actorTimer+=dt;const shouldPose=actorTimer>1/30;if(shouldPose)actorTimer=0;
 const winTeam=squad[o.winSide], loseTeam=squad[o.loseSide];
 const centerZ=o.winTargets[0].z;
 // The six visible teammates gather at the mound or home plate.
 winTeam.pitcher.setFirstPerson(false);
 winTeam.batter.root.visible=false;
 winTeam.runners.forEach(r=>{r.root.visible=false;});
 winTeam.fielders.slice(4).forEach(f=>{f.root.visible=false;});
 const winActors=[winTeam.pitcher,winTeam.catcher,...winTeam.fielders.slice(0,4)];
 for(let i=0;i<winActors.length;i++){
   const a=winActors[i], st=o.winStarts[i], tg=o.winTargets[i];
   a.root.visible=true;a.root.scale.x=1;
   const dist=Math.hypot(tg.x-st.x,tg.z-st.z);
   const travelDur=Math.max(.01,dist/8.2);
   const u=clamp(t/travelDur,0,1);
   const e=smooth01(u);
   const px=T.MathUtils.lerp(st.x,tg.x,e), py=T.MathUtils.lerp(st.y,tg.y,e), pz=T.MathUtils.lerp(st.z,tg.z,e);
   a.root.position.set(px,py,pz);
   if(u<.97&&dist>.45){
     a.root.rotation.y=Math.atan2(tg.x-st.x,tg.z-st.z);
     if(shouldPose||t<.05)a.pose('run',(animationTime*2.4+i*.19)%1);
   }else{
     const toCenter=i===0?0:Math.atan2(-px,centerZ-pz);
     a.root.rotation.y=toCenter;
     if(shouldPose||t<.05)a.pose('celebrate',(animationTime*1.52+i*.17)%1);
   }
   sh=shadowAt(a.root.position,.40,.32,sh);
 }
 // Losing team: 3 visible players hang their heads & trudge slowly toward their dugout!
 // Use lean procedural catcher + 2 fielders so outro stays comfortably under the 150K-tri budget.
 loseTeam.pitcher.setFirstPerson(false);
 loseTeam.pitcher.root.visible=false;
 loseTeam.catcher.root.visible=false;
 loseTeam.batter.root.visible=false;
 loseTeam.fielders.slice(3).forEach(f=>{f.root.visible=false;});
 loseTeam.runners.forEach(r=>{r.root.visible=false;});
 const loseActors=[loseTeam.fielders[0],loseTeam.fielders[1],loseTeam.fielders[2]];
 for(let i=0;i<loseActors.length;i++){
   const a=loseActors[i], st=o.loseStarts[i];
   const walkT=Math.max(0,t-i*.18);
   const dx=o.dugout.x-st.x, dz=o.dugout.z-st.z, totalD=Math.hypot(dx,dz);
   const walked=walkT*1.65;
   if(walked>=totalD-1.15){a.root.visible=false;continue;}
   const frac=totalD>.01?walked/totalD:1;
   a.root.visible=true;a.root.scale.x=1;
   a.root.position.set(st.x+dx*frac,0,st.z+dz*frac);
   a.root.rotation.y=Math.atan2(dx,dz);
   if(shouldPose||t<.05)a.pose('dejected',(animationTime*.74+i*.26)%1);
   sh=shadowAt(a.root.position,.38,.30,sh);
 }
 shadow.count=sh;shadow.instanceMatrix.needsUpdate=true;
 playerBat.visible=false;ballMesh.visible=false;glove.visible=false;pitchingHand.visible=false;
 zone.visible=false;aimRing.visible=false;batReticle.root.visible=false;locRing.visible=false;pocketGuide.visible=false;
 actionEl?.classList.remove('swing-ready');
 duelTargets.call.visible=false;duelTargets.field.visible=false;
 ballTrail.reset();impactVFX.updateLanding(null,0,false);
 impactVFX.update(dt,xr.presenting?renderer.xr.getCamera():camera);
 // Flat/mobile cinematic zoom-out pullback (NEVER moves VR camera!)
 if(!xr.presenting){
   const tall=isPortraitView(), sign=o.homeWon?1:-1;
   const plate=o.walkOff;
   const p0x=sign*(plate?5.7:tall?11.0:13.2), p0y=tall?4.6:4.4, p0z=plate?9.4:tall?-1.5:-2.4;
   const p1x=sign*(plate?7.2:tall?12.6:15.2), p1y=tall?6.8:6.4, p1z=plate?11:tall?4.2:3.6;
   const z0=plate?-.95:-17.2,z1=plate?-1.6:-15.8,z2=plate?-7:-37;
   const clock=o.reduced?2.6:t;
   // Keep even the final drifting view in front of the grandstand canopy.
   const p2x=sign*(tall?4.8:8.5), p2y=tall?13.5:16.5, p2z=tall?10.0:12.2;
   if(clock<2.6){
     const k=smooth01(clock/2.6);
     camera.position.set(T.MathUtils.lerp(p0x,p1x,k),T.MathUtils.lerp(p0y,p1y,k),T.MathUtils.lerp(p0z,p1z,k));
     camTarget.set(plate?0:T.MathUtils.lerp(-sign*1.2,-sign*2.4,k),T.MathUtils.lerp(1.4,1.9,k),T.MathUtils.lerp(z0,z1,k));
     camera.fov=T.MathUtils.lerp(tall?56:47,tall?59:50,k);
   }else if(clock<8.2){
     const k=smooth01((clock-2.6)/5.6);
     camera.position.set(T.MathUtils.lerp(p1x,p2x,k),T.MathUtils.lerp(p1y,p2y,k),T.MathUtils.lerp(p1z,p2z,k));
     camTarget.set(plate?0:T.MathUtils.lerp(-sign*2.4,0,k),T.MathUtils.lerp(1.9,1.1,k),T.MathUtils.lerp(z1,z2,k));
     camera.fov=T.MathUtils.lerp(tall?59:50,tall?66:56,k);
   }else{
     const drift=clock-8.2;
     camera.position.set(p2x+Math.sin(drift*.22)*2.6,p2y+Math.sin(drift*.15)*.8,p2z+Math.sin(drift*.18)*1.5);
     camTarget.set(0,1.1,z2);
     camera.fov=tall?66:56;
   }
   camera.lookAt(camTarget);frameBroadcast(centerZ);
 }
}
function setStatus(phase,title,detail){ui.status(phase,title,detail);if(match){ui.pickoffs(match.s);ui.playControls(match.s);}refreshXR();}
function refreshXR(){
 const s=match?.s;if(!s?.active||!s.g)return;
 const duel=duelBoard(s);ui?.duel(duel,s.phase);
 const tutorial=s.phase!=='final'&&!s.paused&&(!matchIntro?.active||matchIntro.quick)&&!matchOutro?.active?s.tutorial:null;
 ui?.tutorial(xr?.presenting?null:tutorial,match.dismissTutorial);
 const tension=duel.clutch?.level||0;
 clutchLevel=tension;
 snd.setTension?.(tension);park.setCrowdExcitement?.(matchOutro?.active?1:matchIntro?.active?.55:tension);
 if(duel.round)park.updateScore(s.g,duel.round);
 xr?.board({g:s.liveScore||s.g,role:s.role,phase:s.phase==='lead'?'ready':s.phase,gesturePlate:s.gesturePlate,selectedPitch:s.selected,title:s.title,detail:s.detail,metric:s.metricLine,duel,tutorial,
   pitchSpeed:s.metrics?.pitch,exitSpeed:s.metrics?.exit,batAngle:s.metrics?.angle,
   broadcast:broadcastPayload(),
   canFastForward:match.canFastForward(),waitForBat:s.waitForBat,fastForward:!!s.fastForward,
   next:s.phase==='final'?(s.round?'6구 다시 도전':s.pro?'구단 복귀':'다음 경기'):s.awaitNext&&s.timer<=0?(s.round?'다음 공':s.role==='bat'?'다음 타석':'다음 투구'):'',canPick:s.role==='pitch'&&s.phase==='ready'&&s.g.bases.some(Boolean)});
}
function batContact(cue,point,result=null,forceSound=false){
 const ownBat=match.s.role==='bat';
 if(ownBat){
   xr?.haptic(cue.strength,cue.duration,{bothHands:twoHandedGrip,after:cue.after});
   if(!xr.presenting){
     const vib=cue.heavy?[42,20,68]:cue.kind==='barrel'?[28,16,38]:cue.kind==='handle'?[48,18,22]:cue.kind==='end'?[24,14,18]:[16];
     vibratePattern(vib);
     batReticle.flash(cue,result?.barrel??.76);
     impactKick=cue.heavy?.054:cue.kind==='barrel'?.034:cue.kind==='graze'?.011:.020;
     if(cue.heavy){hitStop=.068;fovPunch=-4.8;ui?.flash?.('heavy');}
     else if(cue.kind==='barrel'){hitStop=.042;fovPunch=-2.8;ui?.flash?.('barrel');}
     else if(cue.kind==='handle'||cue.kind==='end'){hitStop=.018;fovPunch=-1.3;}
     else if(cue.kind==='graze'){hitStop=.010;fovPunch=-.7;}
   }
   if(metricEl&&(cue.kind==='barrel'||cue.heavy)){
     metricEl.classList.remove('impact-pop');void metricEl.offsetWidth;metricEl.classList.add('impact-pop');
   }
 }
 let pan=0;
 if(point){
   const viewCam=xr.presenting?renderer.xr.getCamera():camera;
   const local=new T.Vector3().copy(point).applyMatrix4(viewCam.matrixWorldInverse);
   pan=clamp(local.x/Math.max(.7,Math.hypot(local.x,local.z)),-.62,.62);
 }
 snd.contact(cue,pan,ownBat?1:.58,forceSound);
 if(ownBat&&result&&result.exit>=37)snd.play('gasp',clamp((result.exit-33)/18,.35,1));
 // Three-tier crowd swell rewards clean solid contact, gap drives, and deep blasts.
 const swellInfo=result?contactSwell(result.exit,result.angle):null;
 if(swellInfo)snd.play('swell_'+swellInfo.name,swellInfo.power);
 if(point){
   impactVFX.burst(point,result?.ball?.vel,cue);
   // Squared up, the swing kicks lime and clay out of the box.
   if(cue.heavy||cue.kind==='barrel')impactVFX.dustBurst({x:point.x,y:.05,z:point.z+.1},cue.heavy?.44:.30,0xe6dfcb);
 }
}
function positionChanged(next){
 role=next;press=null;prevPose=null;watchBase=null;guideAt=-Infinity;guideCrossing=null;impactKick=0;hitStop=0;fovPunch=0;broadcastCam=false;
 coursePinned=false;aim=v(0,.81,-.41);ballTrail.reset();impactVFX.reset();batReticle.reset();actionEl?.classList.remove('swing-ready');
 const activeHand=handForRole(match.s.playerHands,role);
 ui.playing(true,role,match.s.selected,activeHand);
 if(eventsEl){eventsEl.classList.remove('turn-pulse');void eventsEl.offsetWidth;eventsEl.classList.add('turn-pulse');}
 if(xr.presenting)xr.setRole(role,handForRole(match.s.playerHands,role));else screenStance();
}
// A four-seamer leaves the hand with all four seams crossing the spin, a slider
// with the seams wrapped around it, so each pitch shows the hitter its own flicker.
// Orient the stitched cover relative to the fingers while the ball is held.
const handSeams={};
for(const [id,[x,y,z]] of Object.entries({
  fast:[.12,.70,.05],rising:[.06,.64,.12],twoSeam:[.47,-.10,1.42],shuuto:[.60,-.13,1.06],
  change:[1.48,.26,-.34],curve:[.87,.44,-.76],powerCurve:[1.02,.38,-.71],
  slider:[.25,.58,-1.09],cutter:[.19,.59,-.54],slurve:[.49,.52,-.90],gyro:[.91,.71,-1.39],
  fork:[.31,-.05,.82],splitter:[.38,.09,.91],screwball:[.82,-.76,.97],palm:[1.36,-.17,.19],
  knuckle:[1.47,-.10,.80],eephus:[.18,.62,.03]
})){
  handSeams[id]=[1,-1].map(k=>new T.Quaternion().setFromEuler(new T.Euler(x,k*y,k*z,'YXZ')));
}
const seamSide=new T.Vector3(1,0,0),seamOff=new T.Vector3(0,0,1),seamPole=new T.Vector3(0,1,0);
const seamAxes={slider:seamSide,slurve:seamSide,cutter:seamSide,gyro:seamSide,change:seamOff,splitter:seamOff,fork:seamOff,palm:seamOff,screwball:seamOff};
const PULL_LABELS={
 armStrain:m=>`팔 부담 한계 (${Math.round(m.armStrain)}%) · 감독 강제 교체`,
 stamina:m=>`투수 체력 고갈 (${m.pitches}구) · 감독 강제 교체`,
 pitchCap:m=>`투구 수 한계 도달 (${m.pitches}/${m.pitchCap}구) · 투수 교체`,
 inningCap:m=>`예정 이닝 소화 완료 (${m.inningCap}이닝) · 투수 교체`
};
function seatBall(type){
 const spin=match.s.ball?.spin,n=spin?length(spin):0;
 if(n>0)ballMesh.quaternion.setFromUnitVectors(seamAxes[type]||seamPole,tmp.set(spin.x/n,spin.y/n,spin.z/n));
}
// The house backs the home club in a game and the player in a six-pitch duel.
let pitchHalf='top',zonePresented=false;
function crowdReact(kind,info={}){
 const s=match.s,defensive=kind==='strikeout'||kind==='doublePlay';
 park.crowdEvent?.(kind,{home:s.round?(defensive?s.role==='pitch':s.role==='bat'):((info.half||pitchHalf)==='top')===defensive});
}
function betOutcome(g,c){
 const last=c.pro?.meta?.lastBetOutcome;
 return last&&last.id===g.proMatch?.bet?.id?last:null;
}
function sponsorHit(target){
 const g=match.s.g,m=g.proMatch;
 if(!m||!career.pro)return;
 const awards=m.targetAwards??={};
 const key=g.plateApps;
 if(!Object.hasOwn(awards,key)){
   awards[key]=target.id;
   const meta=ensureMeta(career);
   ledger(career.pro,target.bonus,'외야 후원 표적 · '+target.name,m.fixture.day);
   meta.fame=Math.min(100,meta.fame+target.fame);
   meta.fans+=target.fans;
   park.showTargetHit(target);
   snd.play('target',.92,(target.sector-1)*.45);
   snd.play('charge',.7);
   ui.callout({kind:'sponsor',title:'후원 표적 명중!',sub:target.name+' · '+money(target.bonus)});
 }
}
match=createGame(settings,{score:g=>{updateScore(g);refreshXR();},save,roundFinished:recordRound,status:setStatus,position:positionChanged,
 getActivePerks:(s,ctx)=>activePerksForState(career,s.g,s.role,ctx),
 onPerkXp:(id,xp)=>awardPerkXp(career,id,xp),
 onChallengeChange:refreshXR,
 onSignEffect:refreshXR,
 onTutorialChange:changed=>{if(changed)saveSettings(settings);refreshXR();},
 onChallengeResult:(won,option)=>{
   if(won&&!match.s.g.proMatch?.wbc&&!match.s.g.proMatch?.allStar)career.xp+=option.xp;
   if(won)snd.play('target',.65);
 },
 checkTargetHit:checkOutfieldTargetHit,onTargetHit:sponsorHit,
 onZoneState:state=>{
   ballTrail.setZoneHighlight(state.active);
   if(state.active&&!zonePresented){park.showFocusZone();snd.play('zone_on',.82);}
   zonePresented=state.active;refreshXR();
 },
 onSettled:(g,c)=>{
   const bet=betOutcome(g,c);
   if(!bet)return;
   ui.callout({kind:'bet',title:bet.won?'목표 달성':'목표 미달',
     sub:bet.desc+(bet.won?' · '+money(bet.reward.cash):'')});
 },
 onPitcherPull:(reason,m)=>{
   const msg=(PULL_LABELS[reason]||(() => '투수 한계 도달 · 강제 교체'))(m);
   ui?.callout?.({kind:'over',title:'강제 교체',sub:msg});
   ui?.notify?.(msg);
   snd.play('out',.62);
 },
 banner:b=>{park.celebrate(b);if(b?.kind)crowdReact(b.kind);},crowd:crowdReact,
 metric:(l,n,d)=>{ui.metric(l,n,d);refreshXR();},sound:(...a)=>snd.play(...a),haptic:(...a)=>xr?.haptic(...a),
 fastForward:()=>{ui?.playControls(match.s);refreshXR();},
 release:(pt,type)=>{pitchHalf=match.s.g?.half||pitchHalf;seatBall(type);ballTrail.reset();if(pt)impactVFX.releaseFlash(pt,type);if(!xr.presenting&&role==='pitch')fovPunch=-1.6;},
 callout:data=>{ui?.callout?.(data);if(data?.kind==='strikeout'){ui?.flash?.('strikeout');if(!xr.presenting){fovPunch=-2.3;if(role==='pitch')vibratePattern([36,20,48]);}}else if(data?.kind==='perfect'&&!xr.presenting){fovPunch=-1.9;vibratePattern([22,14,28]);}else if(data?.kind==='home'&&!xr.presenting){vibratePattern([45,24,45,24,92]);}},
 fieldFx:(kind,pt,strong)=>{if(!pt)return;if(kind==='bounce')impactVFX.dustBurst(pt,1.0);else if(kind==='catch'){
   impactVFX.catchBurst(pt,!!strong);
   // Heat pops a puff of leather dust out of the pocket.
   if((match.s.metrics.pitch||0)>=146)impactVFX.dustBurst(pt,.24,0xe9dfc8);
 }},
 contact:(result,cue)=>{batContact(cue,result.ball.p,result);ballTrail.reset(result.ball.p,match.s.clock,cue);},
 spinRotate:(p,q)=>{const w=new T.Vector3(p.x,p.y,p.z);if(q)w.applyQuaternion(q);return v(w.x,w.y,w.z);},
 selected:t=>{ui.pitches(t,match.s.active&&role==='pitch');refreshXR();},isXR:()=>!!xr?.presenting,isTouch:isTouchPlay,pitchOrigin,fenceDistance});
function syncMusicState(){
 if(document.hidden&&!xr?.presenting){snd.setActive?.(false);snd.setLobbyMusic?.('off');return;}
 if(catchball?.active){snd.setActive?.(false);snd.setLobbyMusic?.('off');return;}
 if(!match?.s.active||xr?.inClubhouse){snd.setActive?.(false);snd.setLobbyMusic?.('lobby');}
 else if(match.s.paused){snd.setActive?.(false);snd.setLobbyMusic?.('pause');}
 else{snd.setLobbyMusic?.('off');snd.setActive?.(true);}
}
function pause(on){
 match.s.paused=on;press=null;ffInput=null;match.setFastForward(false);prevPose=null;remainder=0;match.cancel();
 syncMusicState();refreshXR();
}
function startCommon(){
 const saved=mode==='career'&&career.game;
 // The national and all-star buttons create an empty game just before entry.
 const resumed=!!saved&&!saved.done&&(!(saved.proMatch?.allStar||saved.proMatch?.wbc)||
   !!(saved.inning>1||saved.half==='bottom'||saved.plateApps||saved.balls||saved.strikes||saved.outs));
 clearBroadcast();
 watchBase=null;impactKick=0;if(!match.start(role,profile(),mode,roundBest(role)))return;
 role=match.s.role;
 const activeHand=handForRole(match.s.playerHands,role);
 ui.playing(true,role,match.s.selected,activeHand);ui.playControls(match.s);coursePinned=false;aim=v(0,.81,-.41);ballTrail.reset();impactVFX.reset();batReticle.reset();actionEl?.classList.remove('swing-ready');prevPose=null;
 if(xr.presenting)xr.setRole(role,handForRole(match.s.playerHands,role),true);
 ui.menu();updateScore(match.s.g);snd.setLobbyMusic?.('off');snd.setActive?.(true);snd.play('start',.58);
 if(!xr.presenting)screenStance();
 beginMatchIntro(resumed);
 if(xr.presenting)xr.prepareBoard();
}
function readyForEntry(enter){
 if(launchPending||xr.presenting||match.s.active||catchball?.active)return false;
 if(career.pro){if(!storageNotice)adopt(loadPro(career.pro.id)||career);}
 else if(!storageNotice)career=getCareer(team,player.id);
 if(mode==='career'){
   migrateSelection();
   if(!career.pro){ui.openCareer(enter);return false;}
   if(!career.game&&!wbcFixture(career)&&!allStarFixture(career)&&!upcoming(career).length){ui.openCareer(null,'contract');return false;}
 }
 if(career.handsConfirmed)return true;
 ui.chooseHands(enter);return false;
}
function startWbc(vr){
 if(!career.pro||match.s.active||launchPending)return;
 if(!career.game&&wbcFixture(career)){
   startWbcGame(career);save(profile());
 }
 if(vr)void startVR();else startScreen();
}
function startAllStar(vr){
 if(!career.pro||match.s.active||launchPending)return;
 if(!career.game&&allStarFixture(career)){
   startAllStarGame(career);save(profile());
 }
 if(vr)void startVR();else startScreen();
}
function startScreen(){
 if(!startupReady)return;
 if(!readyForEntry(startScreen))return;
 snd.unlock();startCommon();
}
async function startVR(forceClubhouse=false,directMatch=false){
 if(!startupReady||launchPending||xr.presenting||match.s.active||catchball?.active)return;
 if(career.pro){if(!storageNotice)adopt(loadPro(career.pro.id)||career);}
 else if(!storageNotice)career=getCareer(team,player.id);
 if(mode==='career')migrateSelection();
 const enterClubhouse=forceClubhouse||(mode==='career'&&!directMatch&&!(career.game&&!career.game.done));
 if(!enterClubhouse&&!readyForEntry(()=>startVR(false)))return;
 launchPending=true;snd.unlock();
 try{
   await xr.enter(role,handForRole(playerHands(career),role),enterClubhouse,vrClubhouse.roomPos);
   if(enterClubhouse){
     vrClubhouse.enter(career.pro?(career.pro.world.champion?'contract':'match'):'create');
     snd.setActive?.(false);snd.setLobbyMusic?.('lobby');
     ui.menu();
   }else{
     vrClubhouse.leave();
     startCommon();
   }
 }
 catch(err){ui.notify(err.name==='NotAllowedError'?'VR 입장이 취소되었습니다. 다시 입장할 수 있습니다.':'VR 입장을 열 수 없습니다. 헤드셋 연결을 확인하세요.');}
 finally{launchPending=false;}
}
function enterMatchFromVR(opts={}){
 if(!xr.presenting||catchball?.active)return;
 if(opts.mode==='six'){
   mode='six';role=opts.role==='pitch'?'pitch':'bat';practiceRole=role;saveSelection();
 }else{
   mode='career';saveSelection();
   if(!career.pro){vrClubhouse.enter('create');return;}
   if(opts.allStar){
     if(!career.game&&allStarFixture(career)){startAllStarGame(career);save(profile());}
   }else if(opts.wbc){
     if(!career.game&&wbcFixture(career)){startWbcGame(career);save(profile());}
   }else if(!career.game&&!upcoming(career).length){
     vrClubhouse.enter('contract');return;
   }
 }
 vrClubhouse.leave();
 xr.setClubhouse(false);
 snd.unlock();
 startCommon();
}
function returnToVRClubhouse(nextTab=null){
 if(!xr.presenting){leave();return;}
 clearBroadcast();
 if(match.s.active){
   if(!match.s.round)save(profile());
   match.leave();
 }
 const latest=career.pro&&loadPro(career.pro.id);
 if(latest&&latest.pro.revision>career.pro.revision){adopt(latest);saveSelection();}
 role=practiceRole;press=null;prevPose=null;impactKick=0;ballTrail.reset();impactVFX.reset();batReticle.reset();actionEl?.classList.remove('swing-ready');
 snd.setTension?.(0);park.setCrowdExcitement?.(0);snd.setActive?.(false);snd.setLobbyMusic?.('lobby');
 ui.playing(false,role,match.s.selected);ui.menu();updateScore(menuGame());
 vrClubhouse.enter(nextTab||null);
 xr.setClubhouse(true,vrClubhouse.roomPos);
}
function consumeCatchballNotice(){
 if(!takeCatchballUnlock(career))return '';
 save(profile());
 return CATCHBALL_UNLOCK_NOTICE;
}
function catchballParkFeature(){
 return catchballPark??=catchballParkModule.createCatchballPark(scene,{center:{x:CATCHBALL_SPOT.x,y:0,z:CATCHBALL_SPOT.z-3.9},tier,legacyPark:catchballLegacyPark});
}
function applyCatchballEnvironment(usePark){
 if(usePark){
   const cp=catchballParkFeature();
   if(!savedStadiumEnv){
     savedStadiumEnv={fog:scene.fog,background:scene.background,envIntensity:scene.environmentIntensity,exposure:renderer.toneMappingExposure};
   }
   park.captureRoot.visible=false;
   cp.setVisible(true);
   scene.fog=cp.fog;
   scene.background=cp.background;
   scene.environmentIntensity=cp.envIntensity;
   renderer.toneMappingExposure=cp.exposure;
   renderer.shadowMap.needsUpdate=true;
 }else{
   catchballPark?.setVisible(false);
   park.captureRoot.visible=true;
   if(savedStadiumEnv){
     scene.fog=savedStadiumEnv.fog;
     scene.background=savedStadiumEnv.background;
     scene.environmentIntensity=savedStadiumEnv.envIntensity;
     renderer.toneMappingExposure=savedStadiumEnv.exposure;
     savedStadiumEnv=null;
   }
   renderer.shadowMap.needsUpdate=true;
 }
}
function catchballFeature(){
 return catchball??=catchballModule.createCatchball({scene,camera,canvas:cv,glove,ball:ballMesh,pitchingHand,contactMaterial:groundMat,tier,
   sound:(...args)=>snd.play(...args),prepare:model=>warmup.prepare(model),
   onFinish:score=>catchballQaCareer?completeCatchball(catchballQaCareer,score):changeCareer(c=>completeCatchball(c,score),true)});
}
function startCatchball(count,fromTab='training',force=false,partner='chatjip'){
 if(!catchballModule||!startupReady||launchPending||match.s.active||catchball?.active)return false;
 if(force){
   catchballQaCareer=career.pro?structuredClone(career):createPro({id:'qa-catchball',team:'BOS'});
   ensureMeta(catchballQaCareer).catchball.unlocked=true;
 }else{
   if(!career.pro)return false;
   if(!storageNotice)adopt(loadPro(career.pro.id)||career);
   if(!catchballEventReady(career))return false;
 }
 const entryCareer=catchballQaCareer||career;
 const throwHand=playerHands(entryCareer).throwHand;
 catchballReturnTab=fromTab;
 snd.unlock();clearBroadcast();
 if(xr.presenting){
   vrClubhouse.leave();
   xr.setCatchball(CATCHBALL_SPOT,throwHand);
 }
 park.setStadium?.('harbor');
 park.setCrowdExcitement?.(0);
 applyCatchballEnvironment(!catchballLegacyScene);
 fieldCamera.update(match.s,enabledTeams().def,ballMesh,xr.presenting,false);
 catchballFeature().start(count,{vr:xr.presenting,throwHand,rewardReady:catchballRewardReady(entryCareer),partner});
 world.visible=false;
 playerBat.visible=zone.visible=false;
 if(!xr.presenting)resize();
 syncMusicState();
 return true;
}
function stopCatchball(){
 if(!catchball?.active)return false;
 catchball.stop();
 applyCatchballEnvironment(false);
 catchballQaCareer=catchballPointer=null;
 xr.setCatchball(null);
 return true;
}
function exitCatchball(){
 const fromQA=!!catchballQaCareer;
 if(!stopCatchball())return;
 if(xr.presenting){returnToVRClubhouse(catchballReturnTab);return;}
 endToMenu();
 if(!fromQA)ui.openCareer(null,catchballReturnTab);
}
function menuGame(){
 if(career.game)return career.game;
 const f=career.pro&&(allStarFixture(career)||wbcFixture(career)||upcoming(career)[0]);return f?newGame(f.home,f.away):newGame(team,opponent(career,team));
}
function endToMenu(){
 stopCatchball();
 const recap=match.s.pro&&match.s.phase==='final';
 clearBroadcast();
 vrClubhouse?.leave();
 match.leave();
 const latest=career.pro&&loadPro(career.pro.id);
 if(latest&&latest.pro.revision>career.pro.revision){adopt(latest);saveSelection();}
 role=practiceRole;ui.playing(false,role,match.s.selected);press=null;prevPose=null;impactKick=0;ballTrail.reset();impactVFX.reset();batReticle.reset();actionEl?.classList.remove('swing-ready');snd.setTension?.(0);park.setCrowdExcitement?.(0);snd.setActive?.(false);snd.setLobbyMusic?.('lobby');
 ui.menu();updateScore(menuGame());resize();requestAnimationFrame(()=>{if(!match.s.active)resize();});
 if(recap){
   ui.openCareer(null,career.pro.world.champion?'contract':'schedule');
 }
}
function leave(){if(xr.presenting){void xr.end();return;}endToMenu();}
function swapRole(r){if(match.s.active||launchPending)return;role=r;practiceRole=r;saveSelection();ui.menu();}
function swapMode(next){if(match.s.active||launchPending)return;mode=next;role=practiceRole;if(mode==='career')migrateSelection();saveSelection();ui.menu();}
function migrateSelection(){
 if(career.pro||!readLocal('career.'+team+'.'+player.id,null))return;
 const id='legacy-'+team+'-'+player.id,existing=loadPro(id);
 if(existing){adopt(existing);}else{
   const next=createPro({id,team,name:player.name,number:player.number,archetype:player.id,legacyRole:practiceRole,look},career);
   next.pro.practiceKey=team+'.'+player.id;adopt(next);save(profile());
 }
 saveSelection();
}
function createRookie(data){if(match.s.active)return;adopt(createPro(data));mode='career';save(profile());saveSelection();ui.menu();updateScore(menuGame());}
function switchRookie(id){const c=loadPro(id);if(!match.s.active&&c){adopt(c);mode='career';saveSelection();ui.menu();updateScore(menuGame());}}
function changeCareer(action,quiet=false){
 if(match.s.active||!career.pro)return false;
 if(!storageNotice)adopt(loadPro(career.pro.id)||career);
 const oldTeam=team,result=action(career);if(!result)return false;
 if(oldTeam!==career.pro.team&&career.pro.look)Object.assign(career.pro.look,clubKit(career.pro.team));
 adopt(career);save(profile());saveSelection();
 if(!quiet){ui.menu();updateScore(menuGame());}
 return result;
}
function setIdentity(t,id,design,hands){
 if(match.s.active||launchPending)return;
 if(career.pro){
   if(design){look=normalizeLook(design,defaultLook(team,player));career.pro.look=look;save(profile());}
   ui.menu();updateScore(menuGame());return;
 }
 const same=team===t&&player.id===id;
 team=t;player=players.find(x=>x.id===id)||players[0];
 if(!same||!storageNotice)career=getCareer(team,player.id);
 if(!handsLocked(career)&&hands){career.hands=normalizeHands(hands,career.hands);career.handsConfirmed=true;save(profile());}
 look=design?normalizeLook(design,defaultLook(team,player)):getLook(team,player);
 if(design&&!saveLook(team,player,look))ui.notify('선수 외형은 현재 창에서만 유지됩니다.');
 saveSelection();ui.menu();
 updateScore(career.game||newGame(team,opponent(career,team)));
}
function pitchChargeState(heldSec){
 const rawRatio=heldSec/1.05;
 const ratio=clamp(rawRatio,0,1);
 const state=rawRatio>=.98?'over':rawRatio>=.80?'perfect':'normal';
 return {ratio,state};
}
function inputDown(x,y,keyboard=false){
 if(!match.s.active||match.s.paused||xr.presenting)return;
 if(matchIntro?.active&&!matchIntro.quick){if(matchIntro.time>.20){finishIntro(true);snd.ui('tab');}return;}
 if(match.s.phase==='final'){if(!matchOutro||matchOutro.time>.9){handleOutroAction();}return;}
 if(match.nextPlay()){snd.ui('tab');return;}
 if(match.signalReady()){snd.ui('click');return;}
 if(match.canFastForward()){
   ffInput={time:performance.now(),keyboard};
   match.setFastForward(true);snd.ui('click');
   return;
 }
 if(role==='bat'){if(isTouchPlay())vibratePattern(10);match.swing(aim);ui.playControls(match.s);return;}
 if(!press&&match.grab()){press={time:performance.now(),x,y,aim:{...aim},keyboard};snd.play('grip',.55);}
}
function aimedDelivery(p,dx,dy){
 // The marker follows the actual delivery. A forward flick supplies power,
 // small sideways corrections steer, and tremor has a dead zone.
 const guide=u=>Math.sign(u)*Math.max(0,Math.abs(u)-.012);
 return v(clamp(p.aim.x-guide(dx)*.67,-1.02,1.02),clamp(p.aim.y+guide(dy)*.20,.13,1.73),-.216);
}
function inputUp(x,y){
 if(ffInput){
   const heldMs=performance.now()-ffInput.time;
   ffInput=null;
   match.setFastForward(false);
   if(heldMs<240&&match.canFastForward()&&match.skipEvent())snd.ui('tab');
   return;
 }
 if(!press)return;
 const p=press;press=null;
 ui?.pitchPower?.(null);
 const held=clamp((performance.now()-p.time)/1000,0,1.45);
 const dx=p.keyboard?0:(x-p.x)/Math.max(240,innerWidth),dy=p.keyboard?0:(p.y-y)/Math.max(220,innerHeight);
 let raw,quality='normal';
 if(p.keyboard){
   const charge=pitchChargeState(held);
   quality=charge.state;
   raw=quality==='perfect'?10.65:quality==='over'?10.85:clamp(7.2+(charge.ratio/.80)*2.9,7.2,10.1);
 }else{
   const charge=pitchChargeState(held);
   if(Math.hypot(dx,dy)<.035){
     quality=charge.state;
     raw=quality==='perfect'?10.65:quality==='over'?10.85:clamp(7.2+(charge.ratio/.80)*2.9,7.2,10.1);
   }else{
     raw=clamp(6.2+held*1.9+Math.max(0,dy)*4.2+Math.min(1.5,Math.hypot(dx,dy)/Math.max(.10,held)),5.6,10.75);
     if(dy>.22&&raw>=9.6&&raw<=10.65)quality='perfect';
   }
 }
 const target=aimedDelivery(p,dx,dy);
 coursePinned=false;match.releaseScreen(target,raw,quality);
}
function cancelInput(){press=null;ffInput=null;touchGesture=null;ui?.pitchPower?.(null);match.setFastForward(false);match.cancel();}
let fieldCamera=null;
xr=createXR(renderer,scene,rig,settings,{
 previewImpact:cue=>batContact(cue,xr.getBat()?.tip||xr.primary()?.p,null,true),resumeAudio:snd.unlock,
 stats:match.stats,controls:match.controls,managed:k=>mode==='career'&&proControlKeys.includes(k),cyclePitch:match.cycle,selectPitch:match.select,pitchWheel:match.getWheel,pitchName:()=>pitchTypes[match.s.selected].name,grab:match.grab,throwBall:match.releaseVR,weakThrow:match.weakThrow,
 pickoff:base=>match.s.role==='pitch'&&match.pickoff(base),firstMove:match.firstMove,cancel:cancelInput,pause,changed:applySettings,onEnd:endToMenu,resetTracking:()=>{prevPose=null;match.clearTracking();},
 getHands,setHands,placeFieldPanel:pose=>fieldCamera?.placePanel(pose),
 canFastForward:match.canFastForward,setFastForward:match.setFastForward,skipEvent:match.skipEvent,chooseChallenge:match.chooseChallenge,playUI:kind=>{snd.unlock();snd.ui(kind);},
 signalReady:()=>!(matchIntro?.active&&!matchIntro.quick)&&match.signalReady(),
 dismissTutorial:match.dismissTutorial,
 updateZoneHold:match.updateZoneHold,zoneBeat:()=>snd.play('zone_beat',.65),
 skipIntro:()=>matchIntro?.active&&!matchIntro.quick&&matchIntro.time>.20?finishIntro(true):false,
 openClubhouse:()=>returnToVRClubhouse(null),
 catchballHold:now=>catchball?.hold(now),catchballRelease:delivery=>catchball?.releaseVR(delivery),
 catchballCancel:()=>catchball?.cancel(),catchballExit:exitCatchball,
 clubhouseTarget:()=>vrClubhouse?.active?vrClubhouse.interactiveTargets():[],
 clubhouseStationTargets:()=>vrClubhouse?.active?vrClubhouse.stationMeshes:[],
 clubhouseWallTargets:()=>vrClubhouse?.active?vrClubhouse.wallArtMeshes:[ ],
 clubhouseHover:(uv,obj)=>vrClubhouse?.hitTest(uv,obj),
 clubhouseStationHover:id=>vrClubhouse?.hitStation?.(id),
 clubhouseWallHover:slotIdx=>vrClubhouse?.hitWall(slotIdx),
 clubhouseMenuToggle:pose=>vrClubhouse?.toggleMenu?.(pose),
 clubhousePress:()=>vrClubhouse?.press(xr.clubhouseHeadPose),
 onGripCalibrated:(kind,solved)=>{vrClubhouse?.notifyGripCalibrated?.(kind,solved);ui?.refreshSettings?.();},
 onGripCalibrationChange:()=>vrClubhouse?.markDirty?.(),
 nextGame:()=>{if(match.s.phase!=='final')return match.nextPlay();if(match.s.pro){returnToVRClubhouse();return true;}startCommon();return true;}});
vrClubhouse=createVRClubhouse(scene,park,settings,{
 profile,createRookie,switchRookie,changeCareer,equip:setIdentity,changed:applySettings,getHands,setHands,
 enterMatchFromVR,startCatchball,consumeCatchballNotice,recenterVR:()=>xr.recenter(),resetClubhouseWalk:()=>xr.resetClubhouseWalk?.(),
 setGripCalibration:mode=>xr.setGripCalibration?.(mode),getGripCalibration:()=>xr.getGripCalibration?.()||{mode:null,holding:false,hand:null,pose:null},
 resetGrip:kind=>{resetGripSettings(settings,kind);applySettings();},
 appliedVRScale:()=>xr.appliedScaleFactor||0.92,vrResolutionPending:()=>!!xr.resolutionPending,
 exitVR:()=>xr.end(),
 previewImpact:cue=>batContact(cue,null,null,true),
 previewSound:(ev,p=.85)=>{snd.unlock();snd.play(ev,p,0,true);},
 playUI:kind=>{snd.unlock();snd.ui(kind);},
 managed:k=>mode==='career'&&proControlKeys.includes(k),
 careerControls:()=>career.pro?seasonControls(career,player):defaults
},tier,renderer);
fieldCamera=createFieldCamera(renderer,scene,xr.anchor,[playerBat,glove,pitchingHand,zone,aimRing,batReticle.root,locRing,pocketGuide,duelTargets.call,duelTargets.field]);
if(mode==='career')migrateSelection();
ui=createUI({settings,preview,profile,changeRole:swapRole,changeMode:swapMode,roundBest,startVR,startScreen,startWbc,startAllStar,leave,pause,equip:setIdentity,changed:applySettings,getHands,setHands,
 startCatchball,consumeCatchballNotice,
 currentPitch:()=>match.s.selected,getCourse:()=>aim,isCourseLocked:()=>coursePinned,
 setCourse:spot=>{
   if(!match.s.active||xr.presenting||match.s.paused||role!=='pitch'||match.s.phase!=='ready'||press)return;
   coursePinned=true;aim=spot;ui.drawCourse(aim,true);
 },
 resetGrip:kind=>{resetGripSettings(settings,kind);applySettings();},
 createRookie,switchRookie,changeCareer,migrateSelection,playUI:kind=>{snd.unlock();snd.ui(kind);},managed:k=>mode==='career'&&proControlKeys.includes(k),careerControls:()=>career.pro?seasonControls(career,player):defaults,
 skipIntro:()=>{if(finishIntro(true))snd.ui('tab');},outroAction:()=>{snd.ui('confirm');handleOutroAction();},
 buttonDown:()=>inputDown(0,0,true),buttonUp:()=>inputUp(0,0),cancelInput,fastForward:on=>{snd.unlock();match.setFastForward(on);},skipEvent:()=>{snd.unlock();return match.skipEvent();},choosePitch:match.select,pitchWheel:match.getWheel,pitchingLoad:match.getPitchingLoad,choosePickoff:match.pickoff,resetTutorial:match.refreshTutorial,
 chooseChallenge:id=>!matchIntro?.active&&match.chooseChallenge(id),lookAtBase:i=>{watchBase=i;}});
const unlockMenuAudio=()=>{snd.unlock().then(ok=>{if(ok)syncMusicState();});};
window.addEventListener('pointerdown',unlockMenuAudio,{once:true});
window.addEventListener('keydown',unlockMenuAudio,{once:true});
snd.setActive?.(false);snd.setLobbyMusic?.('lobby');
applySettings();ui.menu();ui.support(false);ui.playing(false,role,match.s.selected);resize();
updateScore(menuGame());
document.getElementById('catchballExit').addEventListener('click',exitCatchball);
const screenEntry=document.getElementById('enterScreen');
document.body.dataset.parkBoot='assets';
screenEntry.disabled=!startupReady;
document.getElementById('playerOpen').disabled=true;
if(navigator.xr){
 const probe=()=>navigator.xr.isSessionSupported('immersive-vr').then(b=>{
   vrSupported=b;ui.support(b&&startupReady);
 }).catch(()=>{vrSupported=false;ui.support(false);});probe();
 navigator.xr.addEventListener?.('devicechange',probe);
}
function targetFromPointer(x,y,touch=false){
 if(!match.s.active||match.s.paused||press||xr.presenting)return;
 const py=touch?Math.max(24,y-46):y;
 const nx=x/innerWidth*2-1,ny=1-py/innerHeight*2;
 if(role==='pitch'){
   const xScale=isPortraitView()?(.36+.44*nx*nx):(.29+.55*nx*nx);
   const yCenter=isPortraitView()?.76:.805;
   aim.x=clamp(-nx*xScale,-.96,.96);aim.y=clamp(yCenter+ny*(.48+.26*ny*ny),.15,1.59);ui.drawCourse(aim);return;
 }
 ray.setFromCamera({x:nx,y:ny},camera);
 const z=-.41, dz=ray.ray.direction.z;if(Math.abs(dz)<.005)return;
 const t=(z-ray.ray.origin.z)/dz;
 aim=v(clamp(ray.ray.origin.x+ray.ray.direction.x*t,-.64,.64),clamp(ray.ray.origin.y+ray.ray.direction.y*t,.24,1.49),z);
}
cv.addEventListener('pointermove',e=>{
 if(catchball?.active){
   if(catchballPointer===null||catchballPointer===e.pointerId)catchball.move(e.clientX,e.clientY);
   return;
 }
 if(press&&!press.keyboard&&role==='pitch'&&(e.pointerType!=='touch'||e.pointerId===touchGesture?.id)){
   aim=aimedDelivery(press,(e.clientX-press.x)/Math.max(240,innerWidth),(press.y-e.clientY)/Math.max(220,innerHeight));ui.drawCourse(aim);
   return;
 }
 if(e.pointerType==='touch'){
   usedTouch=true;
   if(!touchGesture||e.pointerId!==touchGesture.id||!match.s.active||match.s.paused||xr.presenting)return;
   const dist=Math.hypot(e.clientX-touchGesture.startX,e.clientY-touchGesture.startY);
   if(dist>22)touchGesture.moved=true;
   if(role==='pitch'){
     const dy=touchGesture.startY-e.clientY;
     if(!press&&dy>30&&['ready','held'].includes(match.s.phase)&&match.grab()){
       press={time:touchGesture.startAt,x:touchGesture.startX,y:touchGesture.startY,aim:{...aim},keyboard:false};
     }else if(!press){
       targetFromPointer(e.clientX,e.clientY,true);
     }
   }else{
     targetFromPointer(e.clientX,e.clientY,true);
   }
   return;
 }
 if(!coursePinned||role!=='pitch')targetFromPointer(e.clientX,e.clientY,false);
});
cv.addEventListener('pointerdown',e=>{
 if(catchball?.active){
   if(!e.isPrimary||e.button!==0)return;
   snd.unlock();e.preventDefault();catchball.move(e.clientX,e.clientY);
   if(catchball.hold(performance.now()))catchballPointer=e.pointerId;
   try{cv.setPointerCapture(e.pointerId);}catch{}
   return;
 }
 if(!match.s.active||match.s.paused||xr.presenting)return;
 if(matchIntro?.active&&!matchIntro.quick){
   snd.unlock();e.preventDefault();
   if(matchIntro.time>.20){finishIntro(true);snd.ui('tab');}
   return;
 }
 if(e.pointerType==='touch'){
   if(!e.isPrimary||touchGesture)return;
   usedTouch=true;
   snd.unlock();e.preventDefault();try{cv.setPointerCapture(e.pointerId);}catch{}
   if(match.s.phase==='final'){if(!matchOutro||matchOutro.time>1.25)handleOutroAction();return;}
   if(match.nextPlay()){snd.ui('tab');return;}
   if(match.canFastForward()&&match.s.phase!=='lead'){
     ffInput={time:performance.now(),keyboard:false};
     match.setFastForward(true);snd.ui('click');return;
   }
   coursePinned=false;touchGesture={id:e.pointerId,startX:e.clientX,startY:e.clientY,startAt:performance.now(),moved:false};
   targetFromPointer(e.clientX,e.clientY,true);
   return;
 }
 if(e.button!==0)return;
 coursePinned=false;snd.unlock();e.preventDefault();targetFromPointer(e.clientX,e.clientY,false);try{cv.setPointerCapture(e.pointerId);}catch{}inputDown(e.clientX,e.clientY);
});
cv.addEventListener('pointerup',e=>{
 if(catchball?.active){
   if(catchballPointer===e.pointerId){
     catchball.move(e.clientX,e.clientY);catchball.releaseWeb(performance.now());catchballPointer=null;
   }
   return;
 }
 if(e.pointerType==='touch'){
   if(ffInput){inputUp(e.clientX,e.clientY);touchGesture=null;return;}
   if(!touchGesture||e.pointerId!==touchGesture.id)return;
   const g=touchGesture;touchGesture=null;
   if(press){inputUp(e.clientX,e.clientY);return;}
   const heldMs=performance.now()-g.startAt;
   if(role==='bat'&&!g.moved&&heldMs<300){
     if(match.signalReady()){snd.ui('click');return;}
     if(match.s.phase!=='pitch')return;
     vibratePattern(10);
     match.swing(aim);ui.playControls(match.s);
   }
   return;
 }
 inputUp(e.clientX,e.clientY);
});
cv.addEventListener('pointercancel',e=>{
 if(!catchball?.active){cancelInput();return;}
 if(catchballPointer===e.pointerId){catchball.cancel();catchballPointer=null;}
});
window.addEventListener('keydown',e=>{
 if(catchball?.active){
   if(e.code==='Escape'&&!xr.presenting){e.preventDefault();exitCatchball();}
   if(e.code==='Space'&&!xr.presenting&&e.target?.tagName!=='BUTTON'){
     e.preventDefault();if(!e.repeat){snd.unlock();catchball.hold(performance.now());}
   }
   return;
 }
 if(vrClubhouse?.active){
   const step=0.22;
   if(e.code==='ArrowUp'||e.code==='KeyW'){e.preventDefault();xr.moveClubhouse(0,-step);return;}
   if(e.code==='ArrowDown'||e.code==='KeyS'){e.preventDefault();xr.moveClubhouse(0,step);return;}
   if(e.code==='ArrowLeft'||e.code==='KeyA'){e.preventDefault();xr.moveClubhouse(-step,0);return;}
   if(e.code==='ArrowRight'||e.code==='KeyD'){e.preventDefault();xr.moveClubhouse(step,0);return;}
   if(e.code==='KeyQ'){e.preventDefault();xr.moveClubhouse(0,0,Math.PI/6);return;}
   if(e.code==='KeyE'){e.preventDefault();xr.moveClubhouse(0,0,-Math.PI/6);return;}
   if(e.code==='KeyR'){e.preventDefault();xr.resetClubhouseWalk();return;}
 }
 if(ui.modal||!match.s.active||xr.presenting)return;
 if(e.defaultPrevented)return;
 if((e.code==='Enter'||e.code==='Space')&&e.target?.closest?.('button:not(#action)')&&(e.code==='Enter'||e.target.matches(':focus-visible')))return;
 if(e.code==='Escape'&&document.querySelector('.pw-mobile-toggle[aria-expanded="true"]')){
   e.preventDefault();document.querySelector('.pw-mobile-toggle')?.click();return;
 }
 if(e.code==='Enter'){snd.unlock();e.preventDefault();if(!e.repeat){if(matchIntro?.active&&!matchIntro.quick&&matchIntro.time>.20){finishIntro(true);snd.ui('tab');}else if(match.s.phase==='final'){handleOutroAction();}}return;}
 if(e.code==='Space'){snd.unlock();e.preventDefault();if(!e.repeat)inputDown(0,0,true);}
 if(e.code==='KeyF'){snd.unlock();e.preventDefault();if(!e.repeat&&match.canFastForward()){match.setFastForward(true);snd.ui('click');}}
 if(e.code.startsWith('Arrow')){
   e.preventDefault();if(press)return;
   const by=e.shiftKey?.01:.035;
   aim.x=clamp(aim.x+(e.code==='ArrowLeft'?-by:e.code==='ArrowRight'?by:0)*(role==='pitch'?-1:1),-.72,.72);
   aim.y=clamp(aim.y+(e.code==='ArrowUp'?by:e.code==='ArrowDown'?-by:0),.19,1.58);
   if(role==='pitch'){coursePinned=true;ui.drawCourse(aim,true);}
 }
 if(/^Digit[1-8]$/.test(e.code)&&role==='pitch'){
   const wheel=match.getWheel?.();
   const slot=wheel?.slots?.[Number(e.code.at(-1))-1];
   if(slot)match.select(slot);
 }
 if(!e.repeat&&role==='pitch'&&['KeyQ','KeyW','KeyE'].includes(e.code))match.pickoff(['KeyQ','KeyW','KeyE'].indexOf(e.code));
 if(e.code==='Escape'){e.preventDefault();ui.openSettings();}
});
window.addEventListener('keyup',e=>{
 if(catchball?.active){
   if(e.code==='Space'&&!xr.presenting&&catchballPointer===null&&e.target?.tagName!=='BUTTON'){
     e.preventDefault();catchball.releaseWeb(performance.now());
   }
   return;
 }
 if(!ui.modal&&!xr.presenting&&e.code==='Space'&&(press?.keyboard||ffInput?.keyboard||!e.target?.closest?.('button:not(#action)'))){e.preventDefault();inputUp(0,0);}
 if(!ui.modal&&!xr.presenting&&e.code==='KeyF'){e.preventDefault();match.setFastForward(false);}
});
window.addEventListener('blur',()=>{if(!xr.presenting){
 if(catchball?.active){catchball.cancel();catchballPointer=null;return;}
 cancelInput();prevPose=null;match.clearTracking();
}});
document.addEventListener('visibilitychange',()=>{if(xr.presenting)return;pause(document.hidden||ui.modal);lastFrame=0;});
window.addEventListener('resize',resize);window.addEventListener('pagehide',()=>{if(match.s.active&&!match.s.round)save(profile());});
const pads=[v(0,0,0),v(19.4,0,-19.4),v(0,0,-38.8),v(-19.4,0,-19.4),v(0,0,0)];
function mapBat(mesh,pose){
 mesh.position.set(pose.grip.x,pose.grip.y,pose.grip.z);
 if(pose.rotation)mesh.quaternion.copy(pose.rotation);
 else {const a=unit(sub(pose.tip,pose.grip));mesh.quaternion.setFromUnitVectors(up,tmp.set(a.x,a.y,a.z));}
}
// Contact shadows stay on the ground while a player leaves it, tighten with his
// height, and lean away from the sun so fielders without a shadow map still sit
// in the same light as the hitter and the pitcher.
function groundHeight(x,z){
 if(Math.hypot(x,z+18)>=2.745)return 0;
 const t=clamp((Math.hypot(x,(z+18.3)*1.07)-.65)/1.77,0,1);
 return .008+.254*(1-t*t*(3-2*t));
}
function shadowAt(pos,w,d,index){
 const floor=groundHeight(pos.x,pos.z),tight=1/(1+Math.max(0,pos.y-floor)*1.6),reach=shadowLean.reach*w;
 matrixDummy.position.set(pos.x+shadowLean.x*reach*.8,floor+.012,pos.z+shadowLean.z*reach*.8);matrixDummy.rotation.set(0,shadowLean.yaw,0);
 matrixDummy.scale.set((w+reach)*tight,1,d*tight);matrixDummy.updateMatrix();shadow.setMatrixAt(index,matrixDummy.matrix);return index+1;
}
function animateActors(dt){
 const s=match.s,playing=s.active;
 if(playing&&matchOutro?.active&&!matchOutro.singleSide){animateOutroScene(dt);return;}
 const {def,off}=enabledTeams(),arms=match.armPhase();
 const selected=career.game?.playerHands||career.hands;
 const pitchHand=playing?s.pitcherHand:role==='pitch'?selected.throwHand:'right';
 const batHand=playing?s.batterHand:role==='bat'?selected.batHand:'right';
 const introBlocking=playing&&!!matchIntro?.active&&!matchIntro.quick;
 const screenPitcher=playing&&role==='pitch'&&!xr.presenting&&!introBlocking;
 const liveFieldCam=playing&&(!!s.running||(s.phase==='flight'&&s.fieldTime>=.36)||(!!s.field&&s.phase!=='flight'));
 const screenBatter=playing&&role==='bat'&&!xr.presenting&&!introBlocking&&!liveFieldCam&&s.phase!=='final';
 const swingMotion=playing&&(screenBatter||role==='pitch')?match.batterMotion():null;
 const screenPose=screenBatter&&swingMotion?.trail?swingMotion.pose:null;
 const defensivePlay=playing&&(!!s.running||!!s.field||!!s.recovery||s.phase==='flight');
 duelTargets.update(s);
 let sh=0;actorTimer+=dt;const shouldPose=actorTimer>1/30;if(shouldPose)actorTimer=0;
 for(const tm of Object.values(squad)){
   const defending=tm===def;
   tm.pitcher.root.visible=defending&&(!playing||role==='bat'||screenPitcher);
   const hideBehindCatcher=playing&&role==='bat'&&!xr.presenting&&!liveFieldCam;
   tm.catcher.root.visible=defending&&!hideBehindCatcher;
   tm.batter.root.visible=!defending&&(screenBatter||(!playing||role==='pitch')&&
     !s.field?.runners.some(r=>r.from===-1)&&!(s.animation?.moves.some(m=>m[0]===-1)));
   if(defending){
     const p=tm.pitcher,throwing=arms>=0&&arms<1;
     p.root.scale.x=pitchHand==='left'?-1:1;p.setFirstPerson(screenPitcher);
     const fielding=defensivePlay&&defenseView(s,7,p,animationTime,shouldPose);
     if(!fielding){
       p.root.position.set(0,.255,-18.44);p.root.rotation.y=0;
       if(p.root.visible){
         const set=playing&&s.stretch;
         p.pose(throwing?(set?'stretch':'pitch'):(set?'set':'idle'),throwing?arms:(animationTime*.52)%1);
       }
     }
     if(playing&&['pitch','flight','running','result','final'].includes(s.phase))p.heldBall.visible=false;
     const autoDefense=fielding&&(s.phase==='running'||!!s.field||!!s.recovery);
     if(autoDefense&&role==='pitch'){
       const away=Math.hypot(p.root.position.x,p.root.position.z+18.44)>1.85;
       p.setFirstPerson(screenPitcher&&!away);p.root.visible=screenPitcher||away;
     }
     if(screenPitcher&&!(s.phase==='flight'&&s.fieldTime>=.36)&&s.phase!=='running'&&!(s.phase==='result'&&s.recovery?.pass)){
       if(autoDefense)camera.position.lerp(tmp.set(0,1.92,-18.44),1-Math.exp(-dt*3.6));
       else{p.head.localToWorld(tmp.set(0,.158,.075));camera.position.set(tmp.x,tmp.y,tmp.z-.035);}
     }
   }
   if(tm.catcher.root.visible){
     if(!(defensivePlay&&defenseView(s,8,tm.catcher,animationTime,shouldPose))){
      tm.catcher.root.position.set(0,0,.95);tm.catcher.root.rotation.y=Math.PI;
      if(shouldPose){tm.catcher.pose(s.phase==='result'?'catch':'idle',s.phase==='result'?clamp((1.55-s.timer)*2,0,1):(animationTime*.65)%1);
       if(s.phase==='pitch'&&s.catchPoint)tm.catcher.trackCatch?.(s.catchPoint,clamp((s.ball.time-.08)*3.6,0,1));
       else if(duelTargets.call.visible)tm.catcher.trackCatch?.(tmp.set(s.call.x,s.call.y,.52));}
     }
   }
   if(tm.batter.root.visible){
     const side=batHand==='left'?-1:1;
     tm.batter.root.position.set(-.78*side,0,-.17);tm.batter.root.rotation.y=side*Math.PI/2;tm.batter.root.scale.x=side;
     const sp=swingMotion?.phase??-1;
     tm.batter.pose(sp>=0&&sp<1?'swing':'idle',sp>=0?clamp(sp,0,1):(animationTime*.55)%1);
     const bp=swingMotion?.pose||readyBats[batHand];
     if(bp)tm.batter.trackBat(bp.grip,bp.tip);
   }
   for(let i=0;i<tm.fielders.length;i++){
     const a=tm.fielders[i];a.root.visible=defending;if(!defending)continue;
     if(playing)defenseView(s,i,a,animationTime,shouldPose);
     else{const [x,z]=fieldingSpots[i];a.root.position.set(x,0,z);a.root.rotation.y=Math.atan2(-x,-z);
       if(shouldPose)a.pose('idle',(animationTime*.42+i*.13)%1);}
     sh=shadowAt(a.root.position,.40,.30,sh);
   }
   const bases=s.g?.bases||[false,false,false],anim=s.animation;
   for(let n=0;n<4;n++){
     const r=tm.runners[n],from=n-1,movement=anim?.moves.find(m=>m[0]===from);
     if(playing&&!defending){
       const tracked=runnerView(s,from,r,animationTime);
       if(tracked!==null){
         const inBox=from===-1&&role==='bat'&&Math.hypot(r.root.position.x,r.root.position.z)<1.55;
         if(!tracked||inBox)r.root.visible=false;
         if(r.root.visible)sh=shadowAt(r.root.position,.33,.27,sh);
         continue;
       }
     }
     const show=playing&&!defending&&(anim?(!!movement||from>=0&&anim.oldBases[from]):from>=0&&bases[from]);
     r.root.visible=!!show;if(!show)continue;
     let p=pads[n+1],heading=0,running=false;
     if(anim&&movement){
       const progress=clamp(anim.time/((movement[1]-from)*anim.perBase),0,1),index=from+1+(movement[1]-from)*progress;
       const a=Math.floor(index),b=Math.min(4,a+1);
       p=mix(pads[a],pads[b],index-a);heading=Math.atan2(pads[b].x-pads[a].x,pads[b].z-pads[a].z);
       running=progress<1;if(progress>=1&&movement[1]===3){r.root.visible=false;continue;}
     }else p=pads[from+1];
     if(from===-1&&role==='bat'&&Math.hypot(p.x,p.z)<1.55){r.root.visible=false;continue;}
     r.root.position.set(p.x,0,p.z);r.root.rotation.y=heading;
     if(shouldPose)r.pose('run',running?(animationTime*2.15+n*.13)%1:.18);if(r.bat)r.bat.visible=false;
     sh=shadowAt(r.root.position,.33,.27,sh);
   }
 }
 playerBat.visible=playing&&role==='bat'&&!introBlocking&&xr.presenting;
 let activeBatPose=screenPose;
 twoHandedGrip=false;
 if(playerBat.visible){
   const pose=xr.getBat();
   if(pose){mapBat(playerBat,pose);activeBatPose=pose;}
   else playerBat.visible=false;
   battingGrip.scale.x=batHand==='left'?-1:1;
   const offHand=xr.presenting?xr.secondary():null;
   const supportPoint=playerBat.localToWorld(tmp.copy(batPalm(batHand,true)));
   twoHandedGrip=xr.supporting||!!offHand&&supportPoint.distanceTo(offHand.p)<.22;
   battingGrip.support.visible=!xr.presenting||twoHandedGrip;
 }
 impactVFX.updateBatTrail(activeBatPose,dt,(screenBatter||playerBat.visible)&&!!activeBatPose);
 impactVFX.update(dt,xr.presenting?renderer.xr.getCamera():camera);
 glove.visible=playing&&role==='pitch'&&xr.presenting&&!!xr.getGlove(pitchHand);
 if(glove.visible){const g=xr.getGlove(pitchHand);glove.position.copy(g.position);glove.quaternion.copy(g.rotation);glove.scale.set(g.scaleX,1,1);}
 const held=playing&&role==='pitch'&&xr.presenting&&['ready','held'].includes(s.phase);
 const primary=playing&&role==='pitch'&&xr.presenting?xr.primary():null;
 pitchingHand.visible=!!primary;
 if(primary){
   xr.ballInHand(pitchingHand.position,primary);pitchingHand.quaternion.copy(primary.q);
   pitchingHand.scale.x=pitchHand==='left'?-1:1;
   const fingers=pitchingHand.morphTargetInfluences;
   fingers[0]=T.MathUtils.damp(fingers[0],held?0:1,30,dt);
 }
 ballMesh.visible=!!s.ball&&!s.ballHidden||held;
 if(s.ball){
   const b=s.ball;ballMesh.position.set(b.p.x,Math.max(RADIUS,b.p.y),b.p.z);
   attachFieldBall(ballMesh,s,def,xr.presenting&&role==='pitch'&&primary?pitchingHand.position:null);
   const spin=b.spin,n=length(spin);if(n>0)ballMesh.rotateOnWorldAxis(tmp.set(spin.x/n,spin.y/n,spin.z/n),Math.min(.7,n*dt));
   if(b.p.z<-30&&b.p.y<1.9)sh=shadowAt(v(b.p.x,0,b.p.z),.14,.11,sh);
 }else if(held){
   if(primary){ballMesh.position.copy(pitchingHand.position);ballMesh.quaternion.copy(primary.q).multiply((handSeams[s.selected]||handSeams.fast)[pitchHand==='left'?1:0]);}
   else ballMesh.visible=false;
 }
 shadow.count=sh;shadow.instanceMatrix.needsUpdate=true;
 zone.visible=playing&&!introBlocking&&settings.zone&&s.phase!=='running'&&s.phase!=='flight'&&!s.field;
 const showBatReticle=playing&&!introBlocking&&!xr.presenting&&role==='bat'&&['lead','windup','pitch','ready','held'].includes(s.phase);
 const reticleState=batReticle.update({visible:showBatReticle,aim,hand:batHand,haloScale:match.batHaloScale(),ball:s.ball,phase:s.phase,dt,time:animationTime});
 if(actionEl)actionEl.classList.toggle('swing-ready',!!reticleState.inWindow);
 aimRing.visible=playing&&!introBlocking&&!xr.presenting&&role==='pitch'&&['lead','windup','ready','held'].includes(s.phase);
 aimRing.material.color.setHex(0xffc452);
 if(aimRing.visible){
   aimRing.position.set(aim.x,aim.y,-.42);
   aimRing.scale.setScalar(1.39);
 }
 pocketGuide.visible=held&&settings.zone&&settings.vrRelease!=='direct'&&match.controls().pitchAssist>0&&!!xr.pocket&&!!primary;
 if(pocketGuide.visible){
   pocketGuide.position.copy(xr.pocket);
   if(animationTime>=guideAt+.05){guideCrossing=match.previewVR(xr.previewPitch(primary));guideAt=animationTime;}
   aimRing.visible=!!guideCrossing&&Math.abs(guideCrossing.x)<1.5&&guideCrossing.y>.04&&guideCrossing.y<2.2;
   if(aimRing.visible){
     aimRing.position.set(guideCrossing.x,guideCrossing.y,-.42);aimRing.scale.setScalar(2.1);
     const inside=Math.abs(guideCrossing.x)<zx&&guideCrossing.y>zb&&guideCrossing.y<zt;
     aimRing.material.color.setHex(inside?0x9de4bd:0xffc452);
   }
   const dx=(pitchingHand.position.x-xr.pocket.x)/pocketSize.x,dy=(pitchingHand.position.y-xr.pocket.y)/pocketSize.y,dz=(pitchingHand.position.z-xr.pocket.z)/pocketSize.z;
   const inPocket=dx*dx+dy*dy+dz*dz<=1.05;
   pocketGuide.material.color.setHex(inPocket&&s.phase==='held'?0x7ef2cb:0xffcf79);
   pocketGuide.material.opacity=s.phase==='held'?(inPocket?.68:.44):.24;
   const sPocket=inPocket&&s.phase==='held'?1.04:1;
   pocketGuide.scale.set(pocketSize.x*sPocket,pocketSize.y*sPocket,pocketSize.z*sPocket);
 }else guideAt=-Infinity;
 // The ball has left the hand in VR: hold a ring where it will cross the plate,
 // mint in the zone and amber off it, so command reads before the mitt pops.
 if(xr.presenting&&playing&&role==='pitch'&&s.phase==='pitch'&&settings.zone){
   const cross=s.metrics.crossing;
   if(cross&&Math.abs(cross.x)<1.5&&cross.y>.04&&cross.y<2.2){
     aimRing.visible=true;aimRing.position.set(cross.x,cross.y,-.42);aimRing.scale.setScalar(2.1*(1+.2*Math.sin(animationTime*18)));
     aimRing.material.color.setHex(Math.abs(cross.x)<zx&&cross.y>zb&&cross.y<zt?0x7ef2cb:0xff9a52);
   }
 }
 locRing.visible=playing&&settings.zone&&!!s.mark&&s.phase==='result'&&!s.field;
 if(locRing.visible)locRing.position.set(s.mark.x,s.mark.y,-.416);
 const freeBall=ballMesh.visible&&s.fieldBall?.owner==null&&(s.phase==='pitch'||s.phase==='flight'||!!s.fieldBall?.pass||(s.phase==='running'&&s.running&&s.runTime>=s.running.releaseTime&&s.runTime<s.running.catchTime));
 const isThrow=!!s.fieldBall?.pass||(s.phase==='running'&&s.running&&s.runTime>=s.running.releaseTime&&s.runTime<s.running.catchTime);
 ballTrail.update(freeBall?ballMesh.position:null,xr.presenting?renderer.xr.getCamera():camera,s.clock,s.phase==='flight',s.type,isThrow);
 const showLand=playing&&s.phase==='flight'&&s.inPlay&&s.inPlay.kind!=='home'&&s.inPlay.kind!=='foul'&&s.inPlay.land&&s.fieldTime<(s.inPlay.pickupTime??s.inPlay.time);
 impactVFX.updateLanding(showLand?s.inPlay.land:null,showLand?s.fieldTime/Math.max(.22,s.inPlay.time||1):0,showLand);
 if(playing&&!xr.presenting&&!s.paused){
   if(introBlocking){animateIntroCamera();return;}
   const tall=isPortraitView();
   const inFieldPlay=s.phase==='flight'&&s.fieldTime>=.36&&!!s.ball;
   const inRunningPlay=s.phase==='running'&&!!s.running;
   const inReturnPass=s.phase==='result'&&!!s.recovery?.pass&&!!s.ball;
   broadcastCam=inFieldPlay||inRunningPlay||inReturnPass;
   if(inFieldPlay){
     const playerRunning=off.runners[0];
     const bPos=s.ballHidden&&s.inPlay?.kind==='home'&&playerRunning.root.visible?playerRunning.root.position:ballMesh.position;
     const pass=s.fieldBall?.pass;
     const isHome=s.inPlay?.kind==='home';
     const isOutfield=s.inPlay?.kind==='fly'||(s.inPlay?.distance||0)>40;
     let lookAt=tmp.set(bPos.x,Math.max(.35,bPos.y),bPos.z);
     if(isHome){
       // Dramatic low-angle hero camera behind home plate watching the HR arc soar over the fence!
       const sideSign=bPos.x>=0?-1:1;
       camDesired.set(sideSign*(tall?3.6:4.8),tall?2.8:2.5,tall?7.8:6.6);
     }else if(pass){
       // Dynamic infield/relay throw camera framing both the laser throw and the receiving bag!
       const recv=pass.to<7?def.fielders[pass.to]:pass.to===7?def.pitcher:def.catcher;
       const rp=recv.root.position;
       lookAt.set(T.MathUtils.lerp(bPos.x,rp.x,.48),Math.max(.9,bPos.y*.65),T.MathUtils.lerp(bPos.z,rp.z,.48));
       const sideSign=rp.x>=0?1:-1;
       camDesired.set(clamp(rp.x*.55+sideSign*(tall?8.5:7.5),-28,28),tall?6.8:5.4,clamp(rp.z+13.5,-24,14));
     }else if(isOutfield){
       // Elevated TV broadcast angle showing the outfielder sprinting into the landing ring!
       const fId=s.field?.primary;
       const fielder=fId!=null&&fId<7?def.fielders[fId]:null;
       if(fielder){
         const fp=fielder.root.position;
         lookAt.set(T.MathUtils.lerp(bPos.x,fp.x,.36),Math.max(.9,bPos.y*.72),T.MathUtils.lerp(bPos.z,fp.z,.36));
       }
       camDesired.set(clamp(bPos.x*.34,-22,22),tall?14.2:11.6,tall?14.5:11.0);
     }else{
       // Crisp infield low-broadcast jib angle following grounders & quick pickups
       camDesired.set(clamp(bPos.x*.52,-16,16),tall?8.0:6.4,clamp(bPos.z*.25+12.2,-4,14.5));
     }
     camera.position.lerp(camDesired,1-Math.exp(-dt*(pass?5.0:3.2)));
     camTarget.lerp(lookAt,1-Math.exp(-dt*(pass?10.5:7.5)));
   }else if(inRunningPlay){
     const bag=pads[Math.min(3,(s.running.to??1)+1)];
     const bPos=ballMesh.position;
     const lookAt=tmp.set(T.MathUtils.lerp(bPos.x,bag.x,.55),1.05,T.MathUtils.lerp(bPos.z,bag.z,.55));
     const sideSign=bag.x>=0?1:-1;
     camDesired.set(clamp(bag.x+sideSign*9.5,-28,28),tall?5.8:4.6,clamp(bag.z+11.5,-24,14));
     camera.position.lerp(camDesired,1-Math.exp(-dt*4.8));
     camTarget.lerp(lookAt,1-Math.exp(-dt*9.0));
   }else if(inReturnPass){
     const target=tmp.set(ballMesh.position.x,Math.max(.5,ballMesh.position.y),ballMesh.position.z);
     camera.position.lerp(camStance,1-Math.exp(-dt*3.0));
     camTarget.lerp(target,1-Math.exp(-dt*7.0));
   }else if(s.phase==='flight'&&s.ball){
     // Launch window (0..0.36s): stay at home plate to savour the barrel crack & launch angle!
     const target=tmp.set(ballMesh.position.x,Math.max(.14,ballMesh.position.y),ballMesh.position.z);
     if(target.distanceToSquared(camera.position)>1.7){
       target.sub(camera.position).setLength(5).add(camera.position);
       camTarget.sub(camera.position).setLength(5).add(camera.position).lerp(target,1-Math.exp(-dt*10));
     }
   }else if(role==='pitch'&&s.phase==='ready'&&watchBase!==null&&s.g.bases[watchBase]){
     const target=pads[watchBase+1];camTarget.lerp(tmp.set(target.x,.90,target.z),1-Math.exp(-dt*6));
   }else{
     if(!screenPitcher)camera.position.lerp(camStance,1-Math.exp(-dt*7.5));
     camTarget.lerp(role==='bat'?tmp.set(0,tall?-1.10:-.48,-16.5):tmp.set(0,tall?.58:.85,-.22),1-Math.exp(-dt*6.2));
   }
   camera.lookAt(camTarget);
   if(impactKick>.0005){
     camera.rotation.x+=impactKick*.72;
     camera.rotation.y+=impactKick*Math.cos(animationTime*72)*.36;
     camera.rotation.z+=impactKick*Math.sin(animationTime*58)*.62;
     impactKick*=Math.exp(-dt*18.5);
   }else impactKick=0;
   const clutchZoom=clutchLevel>=.48&&['windup','held','pitch'].includes(s.phase)&&!broadcastCam?-2.0:0;
   const desiredFov=broadcastCam?Math.max(46,baseFov-(s.inPlay?.kind==='home'?10:8)):(baseFov+clutchZoom+fovPunch);
   if(Math.abs(fovPunch)>.02)fovPunch*=Math.exp(-dt*11);else fovPunch=0;
   if(Math.abs(camera.fov-desiredFov)>.05){
     camera.fov=T.MathUtils.lerp(camera.fov,desiredFov,1-Math.exp(-dt*12));
     camera.updateProjectionMatrix();
   }
 }
}
function loop(ms,frame){
 if(frame)warmup.update();
 const delta=lastFrame?Math.max(0,(ms-lastFrame)*.001):1/60;lastFrame=ms;
 const dt=Math.min(delta,.18);
 if(!document.hidden||xr.presenting){
   if(catchball?.active){
     xr.frame(ms,frame);
     if(!catchball.active)return;
     animationTime+=dt;
     const presenting=xr.presenting;
     const viewer=presenting&&xr.centered&&frame?.getViewerPose(renderer.xr.getReferenceSpace());
     const headPosition=presenting?(viewer?rig.localToWorld(tmp.copy(viewer.transform.position)):null):camera.position;
     if(!presenting||xr.visible)catchball.update(dt,performance.now(),presenting?xr:null,headPosition);
     world.visible=false;
     if(catchballPark?.root.visible){
       catchballPark.update(animationTime,xr.presenting?renderer.xr.getCamera():camera);
       lighting.update(animationTime,true,false);
     }else{
       park.update(animationTime,dt,headPosition||camera.position);
       lighting.update(animationTime,false,false);
     }
     if(presenting)xr.reportFrameTime?.(delta);
     renderer.render(scene,camera);
     return;
   }
   const ff=match.s.fastForward&&match.canFastForward();
   const simDt=ff?dt*5:dt;
   animationTime+=simDt;xr.frame(ms,frame);
   const current=xr.presenting?xr.getBat():null;
   if(!match.s.paused){
     if(match.s.active&&matchIntro?.active){
       matchIntro.time+=dt;
       if(!matchIntro.quick){
         if(!matchIntro.resumeScore&&matchIntro.time>=3.0&&!matchIntro.playballFired){
           matchIntro.phase='playball';matchIntro.playballFired=true;
           snd.play('playball',.90);
           ui?.broadcast?.(broadcastPayload());refreshXR();
         }
         if(matchIntro.time>=matchIntro.duration)finishIntro(false);
       }else{
         if(matchIntro.time>=1.70&&matchIntro.phase!=='playball'){
           matchIntro.phase='playball';ui?.broadcast?.(broadcastPayload());
         }
         if(matchIntro.time>=matchIntro.duration||['flight','delivery','result','final'].includes(match.s.phase)){
           finishIntro(false);
         }
       }
     }
     const holdForIntro=match.s.active&&matchIntro?.active&&!matchIntro.quick;
     if(holdForIntro){
       remainder=0;
     }else if(hitStop>0&&!xr.presenting&&!ff){
       hitStop=Math.max(0,hitStop-dt);
       remainder=0;
     }else{
       if(delta>.09||!current&&prevPose){prevPose=null;match.clearTracking();}
       const carried=remainder;
       remainder=Math.min(remainder+simDt,STEP*(ff?165:33));
       const steps=Math.floor(remainder/STEP);
       for(let i=0;i<steps;i++){
         const sample=current&&prevPose?interpolateBat(prevPose,current,clamp(((i+1)*STEP-carried)/(simDt||STEP),0,1)):current;
         match.tick(STEP,sample);remainder-=STEP;
         if(ff&&!match.canFastForward()){remainder=0;break;}
       }
       prevPose=current;
     }
     if(match.s.active&&match.s.phase==='final'&&!matchOutro)beginMatchOutro();
     if(match.s.active&&matchOutro?.active){
       matchOutro.time+=dt;
       while(matchOutro.fireworksAt?.length&&matchOutro.time>=matchOutro.fireworksAt[0]){
         matchOutro.fireworksAt.shift();
         park.launchFireworks?.('home');
       }
     }
   }else{remainder=0;prevPose=null;hitStop=0;}
   if(press&&role==='pitch'&&match.s.active&&!match.s.paused){
     const held=clamp((performance.now()-press.time)/1000,0,1.45);
     const charge=pitchChargeState(held);
     ui?.pitchPower?.(charge.ratio,charge.state);
   }else{
     ui?.pitchPower?.(null);
   }
   if(match.s.active&&!match.s.paused&&!zonePresented&&clutchLevel>=.48&&['lead','windup','ready','held'].includes(match.s.phase)){
     if(ms-heartbeatAt>=1080){heartbeatAt=ms;snd.play('heartbeat',clutchLevel);}
   }
   const visualDt=ff?Math.min(simDt,.24):dt;
   const inClub=!!vrClubhouse?.active;
   world.visible=!inClub;
   // Input samples start the frame, but field, round and broadcast state
   // settle during the fixed-step loop. Paint that result before either eye.
   if(frame&&!inClub)xr.flushBoard();
   if(!inClub)animateActors(visualDt);
   vrClubhouse?.update(animationTime,dt);
   const cal=xr.presenting?xr.getGripCalibration?.():null;
   if(cal?.mode&&cal.pose){
     calGroup.visible=true;
     calBat.visible=cal.mode==='bat';
     calGlove.visible=cal.mode==='glove';
     if(calBat.visible)mapBat(calBat,cal.pose.bat);
     if(calGlove.visible){
       calGlove.position.copy(cal.pose.glove.position);
       calGlove.quaternion.copy(cal.pose.glove.rotation);
       calGlove.scale.set(cal.pose.glove.scaleX,1,1);
     }
     calRing.visible=!!cal.holding;
     if(calRing.visible){
       calRing.position.copy(cal.pose.position);
       calRing.quaternion.copy(cal.pose.rotation);
       calRing.scale.setScalar(1+.08*Math.sin(animationTime*10));
     }
   }else{calGroup.visible=false;}
   const camWorldPos=xr.presenting?tmp.setFromMatrixPosition(renderer.xr.getCamera().matrixWorld):camera.position;
   park.update(animationTime,visualDt,camWorldPos);
   lighting.update(animationTime,match.s.active&&!match.s.paused,inClub);
   if(xr.presenting&&delta>0&&delta<.25)xr.reportFrameTime?.(delta);
   if(!xr.presenting&&delta>0&&delta<.30){
     frameSum+=delta;frames++;if(frames>=110){
       const avg=frameSum/frames;lowSample=avg>.032?lowSample+1:0;
       if(lowSample>=2&&pixelRatio>.80){pixelRatio=Math.max(.80,pixelRatio-.16);renderer.setPixelRatio(pixelRatio);lowSample=0;}
       frames=0;frameSum=0;
     }
   }
   if(!startupReady)return;
   if(!xr.presenting)preview.render();
   const teams=enabledTeams();fieldCamera.update(match.s,teams.def,ballMesh,xr.presenting,xr.menuOpen,teams.off);
   renderer.render(scene,camera);
   if(!xr.presenting)fieldCamera.drawFlat();
 }
}
renderer.setAnimationLoop(loop);
async function warmPrograms(){
 const vr=tier==='vr';
 const roots={park:park.captureRoot,room:vrClubhouse.root};
 const extra=scene.children.filter(object=>![rig,roots.park,world,roots.room].includes(object));
 const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 // Issue a few small shader batches while images upload. Keep the lighting
 // configurations separate so that a material's pending program stays valid.
 const compile=async (sources,clubhouse,impact=false,feed=false)=>{
   const objects=[];
   for(const source of sources)source[feed?'traverseVisible':'traverse'](object=>{
     if(object.userData.isLookSelected&&!object.userData.isLookSelected())return;
     if(object.isMesh||object.isLine||object.isPoints||object.isSprite)objects.push(object);
   });
   const jobs=[];
   for(let offset=0;offset<objects.length;offset+=24){
     await nextFrame();
     const proxy=new T.Group();
     proxy.children=objects.slice(offset,offset+24);
     // compileAsync collects light defines synchronously, then polls for completion.
     const visibility=roots.room.visible,flash=impactVFX.impactLight.visible;
     roots.room.visible=clubhouse;impactVFX.impactLight.visible=impact;
     let compiled;
     try{compiled=feed?fieldCamera.compile(proxy,camera):renderer.compileAsync(proxy,camera,scene);}
     finally{roots.room.visible=visibility;impactVFX.impactLight.visible=flash;}
     jobs.push(compiled);
     if(jobs.length===2)await Promise.all(jobs.splice(0));
   }
   await Promise.all(jobs);
 };
 if(vr)vrClubhouse.prepareRoom();
 async function queueShaders(){
   await compile([scene],false,impactVFX.pointLightEnabled,true);
   if(vr)await compile([roots.park,roots.room,...extra],true,false);
   // Finish on the field. The first depth pass below inherits this light
   // count, including the two room lamps if the clubhouse is compiled last.
   await compile([roots.park,world,...extra],false,impactVFX.pointLightEnabled);
 }
 await Promise.all([vr?warmup.prepare(scene):null,queueShaders()]);
 ui.loading('camera','경기 시점 맞추는 중');
 if(!vr)return;
 // Exercise driver-side pipeline creation and geometry uploads on a tiny
 // target before the first session. XR render targets use display color space.
 const target=new T.WebGLRenderTarget(96,64,{colorSpace:T.SRGBColorSpace});
 target.isXRRenderTarget=true;
 const lens=new T.PerspectiveCamera(78,1.4,.035,520);
 const props=[playerBat,glove,pitchingHand],positions=props.map(prop=>prop.position.clone());
 const toggled=[world,roots.room,xr.anchor,...props,zone,duelTargets.field,duelTargets.call];
 try{
   for(const view of ['pitch','bat','room']){
     await nextFrame();
     const previousVisibility=toggled.map(object=>object.visible),room=view==='room',bat=view==='bat';
     const previous=renderer.getRenderTarget(),shadows=renderer.shadowMap.needsUpdate;
     try{
       world.visible=!room;roots.room.visible=room;xr.anchor.visible=!room;
       if(room){
         lens.position.copy(vrClubhouse.roomPos).add(tmp.set(0,1.65,0));
         lens.lookAt(lens.position.x,lens.position.y,lens.position.z-2);
       }else if(bat){
         lens.position.set(-.76,1.64,.15);lens.lookAt(0,1.27,-16.5);
         playerBat.visible=zone.visible=duelTargets.field.visible=true;
         playerBat.position.set(-.60,1.1,-.62);
       }else{
         lens.position.set(0,1.84,-18.44);lens.lookAt(0,.85,-.22);
         glove.visible=pitchingHand.visible=duelTargets.call.visible=true;
         glove.position.set(-.35,1.46,-17.8);pitchingHand.position.set(.35,1.46,-17.8);
       }
       renderer.shadowMap.needsUpdate=!room;
       renderer.setRenderTarget(target);renderer.render(scene,lens);
     }finally{
       renderer.setRenderTarget(previous);renderer.shadowMap.needsUpdate=shadows;
       toggled.forEach((object,i)=>{object.visible=previousVisibility[i];});
       props.forEach((prop,i)=>prop.position.copy(positions[i]));
     }
   }
 }finally{target.dispose();vrClubhouse.finishRoomWarmup();}
}
Promise.all([park.ready,lighting.ready,wardrobeReady,glove.userData.ready,pitchingHand.ready,vrClubhouse.previewReady]).then(async ([,,ok])=>{
 if(!ok)return;
 ui.loading('lighting','구장 조명 준비 중');
 await warmPrograms();
 if(!match.s.active&&!xr.presenting)fieldCamera.warm(camera);
 stageReady=startupReady=true;screenEntry.disabled=false;document.getElementById('playerOpen').disabled=false;ui.support(vrSupported);
 ui.loaded();
 if(catchballQA)startCatchball(CATCHBALL_DEFAULT,'training',true,catchballQaPartner);
}).catch(error=>{
 console.error('구장 자산 준비 오류',error);
 ui.loadError('구장 자산을 불러오지 못했습니다. 새로고침해 주세요.');
});
if(new URLSearchParams(location.search).has('qa')){
 const lastBallDraw={};
 ballMesh.onAfterRender=(display,worldView,eye)=>{
   let view='screen';
   if(xr.presenting){
     if(!display.xr.enabled)return;
     const index=display.xr.getCamera().cameras.indexOf(eye);
     if(index<0)return;view=index===0?'left':'right';
   }else if(eye!==camera)return;
   const p=new T.Vector3().setFromMatrixPosition(ballMesh.matrixWorld);
   lastBallDraw[view]={frame:lastFrame,phase:match.s.phase,p,screen:p.clone().project(eye)};
 };
 Object.defineProperty(window,'ninthTelemetry',{get:()=>{const s=match.s,hands=s.active?s.playerHands:playerHands(career);
  const hitter=!xr.presenting&&s.active&&role==='bat'?enabledTeams().off.batter:null;
  const actualBat=playerBat.visible?playerBat:hitter?.root.visible?hitter.bat:null;
  const palm=actualBat?.visible?actualBat.localToWorld(new T.Vector3().copy(batPalm(actualBat===playerBat?hands.batHand:'right'))):null;
    return {active:s.active,phase:s.phase,role,tier,paused:s.paused,hudFraction:xr.hudFraction,foveation:xr.foveation,
  duel:s.active?structuredClone(duelBoard(s)):null,fieldTarget:duelTargets.field.visible,catcherTarget:duelTargets.call.visible,
  clock:s.clock,game:s.g?structuredClone(s.g):null,title:s.title,detail:s.detail,outcome:s.lastOutcome,
  metrics:{...s.metrics},flight:s.inPlay?{kind:s.inPlay.kind,fielder:s.inPlay.fielder,distance:s.inPlay.distance,stands:!!s.inPlay.stands,decision:s.inPlay.decisionTime}:null,ball:s.ball?{p:{...s.ball.p},v:{...s.ball.vel},time:s.ball.time}:null,
  ballDraw:lastBallDraw,fieldTime:s.fieldTime,ballVisible:ballMesh.visible,
  recovery:s.recovery?{t:s.recovery.t,pass:s.recovery.pass?{from:s.recovery.pass.from,to:7,start:s.recovery.pass.start,end:s.recovery.pass.end}:null,
    returningBall:!!s.fieldBall?.pass&&s.fieldBall.pass===s.recovery.pass}:null,
  fielding:s.field?{t:s.fieldTime,end:s.field.end,primary:s.field.primary,throws:s.field.sends.map(({from,to,start,end})=>({from,to,start,end})),outs:s.field.outs,plays:s.field.plays,ballOwner:s.fieldBall?.owner??null,batterVisible:enabledTeams().off.runners[0].root.visible}:null,
  defenseView:s.field?fieldCamera.sample():null,awaitNext:!!s.awaitNext,batReady:settings.batReady,waitForBat:s.waitForBat,releaseGuide:pocketGuide.visible?{pocket:{...xr.pocket},target:aimRing.visible?aimRing.position.clone():null}:null,
  primaryFielder:s.field?(s.field.primary<7?enabledTeams().def.fielders[s.field.primary]:s.field.primary===7?enabledTeams().def.pitcher:enabledTeams().def.catcher).root.position.clone():null,
  running:s.running?{t:s.runTime,kind:s.running.kind,result:s.running.result,from:s.running.from,to:s.running.to,receiver:s.running.receiver,releaseTime:s.running.releaseTime,catchTime:s.running.catchTime,tagTime:s.running.tagTime,scored:!!s.running.scored}:null,
  coursePinned,pose:xr.getBat(),supporting:xr.supporting,twoHandedGrip,lastThrow:xr.primary()?.lastThrow,gripController:xr.primary()?.p,immersive:xr.presenting,menu:xr.menuOpen,aim:{...aim},pitchPhase:match.armPhase(),stretch:!!s.stretch,
  hand:handForRole(hands,role),hands:{...hands},pitcherHand:s.pitcherHand,batterHand:s.batterHand,controllerHand:xr.primary()?.src.handedness,
  batVisible:!!actualBat?.visible,batPalm:palm,batPalmScreenX:palm&&!xr.presenting?palm.clone().project(camera).x:null,impactVFX:impactVFX.active,
  reflections:scene.environment?.name,shadows:!!park.keyLight.shadow.map,dressed,look:{...look},
  clubhouse:vrClubhouse?{active:vrClubhouse.active,tab:vrClubhouse.tab,lockerLevel:vrClubhouse.lockerLevel,wallFrameCount:vrClubhouse.wallFrameCount,hovered:vrClubhouse.hovered,buttons:vrClubhouse.buttons,walk:xr.clubhouseWalk}:null,
  vrScaleFactor:xr.appliedScaleFactor,
  moveClubhouse:(dx,dz,dyaw=0)=>xr.moveClubhouse(dx,dz,dyaw),
  vrClick:id=>vrClubhouse?.clickById(id),
  audio:snd.getState?.()||null,
  stadium:park.getStadium?.()||null,
  weather:park.getWeather?.()||null,
  lookMode:park.getLookMode?.()||null,
  setEnvironment:(st,wt)=>{if(st)settings.stadium=st;if(wt){settings.weather=wt;settings.night=wt==='night';}applySettings();},
  setLookMode:m=>park.setLookMode?.(m),
  setCamera:(px,py,pz,tx,ty,tz,fov=54)=>{camera.fov=fov;camera.position.set(px,py,pz);camera.lookAt(tx,ty,tz);camera.updateProjectionMatrix();camera.updateMatrixWorld();},
  intro:matchIntro?{active:matchIntro.active,quick:matchIntro.quick,phase:matchIntro.phase,time:matchIntro.time,awayCode:matchIntro.awayCode,homeCode:matchIntro.homeCode,series:matchIntro.series,venue:matchIntro.venue}:null,
  outro:matchOutro?{active:matchOutro.active,singleSide:!!matchOutro.singleSide,time:matchOutro.time,homeWon:!!matchOutro.homeWon,ownWon:!!matchOutro.ownWon,winCode:matchOutro.winCode,loseCode:matchOutro.loseCode,awayScore:matchOutro.awayScore,homeScore:matchOutro.homeScore}:null,
  skipIntro:()=>finishIntro(true),
  setIntroTime:sec=>{if(matchIntro){matchIntro.time=sec;if(sec>=3.0&&!matchIntro.quick&&!matchIntro.resumeScore){matchIntro.phase='playball';matchIntro.playballFired=true;ui?.broadcast?.(broadcastPayload());refreshXR();}animateIntroCamera();}},
  triggerOutroPreview:(homeWon=true,awayScore=2,homeScore=5,walkOff=false)=>{
    if(!match.s.active){
      mode='career';
      if(!career.pro)createRookie({team:'BOS',name:'한도윤',number:17,archetype:'han'});
      career.handsConfirmed=true;startCommon();
    }
    if(matchIntro?.active)finishIntro(true);
    match.s.round=null;
    match.s.g.away=homeWon?Math.min(awayScore,homeScore-1):Math.max(awayScore,homeScore+1);
    match.s.g.home=homeWon?Math.max(homeScore,awayScore+1):Math.min(homeScore,awayScore-1);
    if(walkOff)Object.assign(match.s.g,{inning:9,half:'bottom',outs:1});
    match.s.g.done=true;match.s.phase='final';
    updateScore(match.s.g);matchOutro=null;beginMatchOutro();
  },
  setOutroTime:sec=>{if(matchOutro){matchOutro.time=sec;animateOutroScene(.016);}},
  broadcastCam,
  zoneVisible:zone.visible,worldVisible:world.visible,
  rigPos:rig.position.toArray(),rigRotY:rig.rotation.y,xrCalibrated:xr.calibrated,
  batterPos:enabledTeams().off.batter.root.position.toArray(),
  draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,
  textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,
  catchball:catchball?.snapshot()??null,
  catchballScene:catchballPark?.root.visible?'romantic-park':'stadium',
  catchballParkReady:!!catchballPark?.isReady,
  setCatchballPose:(clip,normTime,opts)=>catchball?.setPosePreview(clip,normTime,opts),
  clearCatchballPose:()=>catchball?.clearPosePreview(),
  setCatchballSceneMode:mode=>applyCatchballEnvironment(mode!=='old')};}});
}

// QA capture hook: the snapshot runner injects this exact block as a module suffix.
if(new URLSearchParams(location.search).has('qa')){
 let frozen=false,override=null,normalCamera=null,measuring=null,pendingHold=null,captureFrame=null,profiling=null,visibilityPair=null,prepared=false,installed=false;
 const context=renderer.getContext(),targets=new Set(),knownTextures=new Map();
 const debug=context.getExtension('WEBGL_debug_renderer_info');
 const gpu=debug?context.getParameter(debug.UNMASKED_RENDERER_WEBGL):context.getParameter(context.RENDERER);
 const setTarget=renderer.setRenderTarget,initTexture=renderer.initTexture;
 const rememberTarget=target=>{
   if(!target||targets.has(target))return;
   targets.add(target);
   target.addEventListener('dispose',()=>targets.delete(target),{once:true});
 };
 function cameraPose(){
   return {pos:camera.position.clone(),rotation:camera.quaternion.clone(),fov:camera.fov};
 }
 function fixedCamera(){
   if(!override)return;
   camera.position.fromArray(override.pos);camera.lookAt(...override.target);
   camera.fov=override.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
 function draw(dx=0,dy=0){
   fixedCamera();
   if(catchballPark?.root.visible)catchballPark.update(animationTime,camera);
   if(dx||dy)camera.setViewOffset(cv.width,cv.height,dx,dy,cv.width,cv.height);
   renderer.render(scene,camera);
   if(dx||dy)camera.clearViewOffset();
 }
 function profileDraw(){
   const direct=renderer.renderBufferDirect,summary=new Map();
   renderer.renderBufferDirect=function(view,stage,geometry,material,object,group){
     const stats=renderer.info.render,beforeCalls=stats.calls,beforeTriangles=stats.triangles;
     direct.call(this,view,stage,geometry,material,object,group);
     let entry=summary.get(object.id);
     if(!entry){
       entry={name:object.name||geometry.name||material.name||material.type,
         group:object.parent?.name||'',calls:0,triangles:0};
       summary.set(object.id,entry);
     }
     entry.calls+=stats.calls-beforeCalls;entry.triangles+=stats.triangles-beforeTriangles;
   };
   try{draw();}finally{renderer.renderBufferDirect=direct;}
   return [...summary.values()].sort((a,b)=>b.triangles-a.triangles);
 }
 function addTexture(texture,label){
   if(!texture?.isTexture)return;
   if(!knownTextures.has(texture)){
     knownTextures.set(texture,label);
     texture.addEventListener('dispose',()=>knownTextures.delete(texture));
   }else if(knownTextures.get(texture)==='Preuploaded texture')knownTextures.set(texture,label);
 }
 function recordTextures(){
   const add=addTexture;
   add(scene.environment,'Environment');
   for(const target of targets){
     target.textures.forEach(t=>add(t,'Render target'));add(target.depthTexture,'Render target depth');
   }
   scene.traverse(object=>{
     const shadow=object.shadow?.map;
     if(shadow){add(shadow.texture,'Shadow map');add(shadow.depthTexture,'Shadow depth');}
     for(const material of [].concat(object.material||[])){
       const name=object.name||material.name||material.type;
       for(const [key,value] of Object.entries(material))add(value,name+'.'+key);
       for(const [key,value] of Object.entries(material.uniforms||{}))add(value.value,name+'.'+key);
       for(const [key,{value}] of Object.entries(renderer.properties.get(material).uniforms||{})){
         for(const uniform of [].concat(value||[]))add(uniform,name+'.'+key);
       }
     }
   });
   const seen=new Set(),resident=[];
   for(const [texture,label] of knownTextures){
     const properties=renderer.properties.get(texture),handle=properties.__webglTexture;
     if(!handle||seen.has(handle))continue;
     seen.add(handle);
     const images=[].concat(texture.image||[]).map(i=>i.image||i);
     const {width,height}=images[0]||{};
     if(!width||!height)continue;
     const layers=images.length*(images[0].depth||1);
     const mipmaps=texture.generateMipmaps&&!([T.NearestFilter,T.LinearFilter].includes(texture.minFilter));
     resident.push({name:texture.name||label,width,height,layers,mipmaps,bytes:width*height*layers*4*(mipmaps?1.33:1)});
   }
   return resident;
 }
 function info(){
   const {calls,triangles}=renderer.info.render,eyes=xr.presenting?renderer.xr.getCamera().cameras.length||1:1;
   const resident=recordTextures();
   const viewports=xr.presenting?renderer.xr.getCamera().cameras.map(eye=>eye.viewport.toArray()):[];
   return {draws:calls/eyes,triangles:triangles/eyes,stereoTotals:{calls,triangles},eyes,viewports,
     ...renderer.info.memory,programs:renderer.info.programs.length,renderer:gpu,
     vramMB:resident.reduce((sum,t)=>sum+t.bytes,0)/1e6,resident};
 }
 function prepare(){
   if(prepared)return;
   prepared=true;
   if(matchIntro?.active)finishIntro(true);
   park.celebrate(null);
   animationTime=.5;actorTimer=0;
   if(!vrClubhouse.active)animateActors(.05);
   vrClubhouse.update(animationTime,0);
   const eye=renderer.xr.getCamera().matrixWorld;
   park.update(animationTime,0,xr.presenting?tmp.setFromMatrixPosition(eye):camera.position);
   // Transient spectator flashes have elapsed-time cooldowns independent of the pose.
   park.captureRoot.getObjectByName('Stadium crowd camera flashes').visible=false;
   lighting.update(animationTime,!match.s.paused,vrClubhouse.active);
 }
 function qaLoop(ms,frame){
   const start=performance.now(),sample=measuring;
   if(frozen){
     if(frame){xr.frame(ms,frame);xr.flushBoard();}
     prepare();
     if(visibilityPair){
       // Render the exact same pose twice, without advancing particles, the
       // controller ray, the simulation clock or the headset between views.
       const finish=visibilityPair;visibilityPair=null;
       const shot=full=>{
         park.setFullView(full);draw();
         const {draws,triangles}=info();
         return {draws,triangles,png:cv.toDataURL('image/png')};
       };
       try{finish([shot(true),shot(false)]);}finally{park.setFullView(false);}
     }else if(profiling){const finish=profiling;profiling=null;finish(profileDraw());}
     else if(sample||captureFrame||frame)draw();
   }else{
     loop(ms,frame);
     if(pendingHold&&dressed&&(
       pendingHold==='title'&&!document.getElementById('loadMsg').textContent||
       pendingHold==='clubhouse'&&vrClubhouse.active||
       pendingHold==='pitch'&&match.s.active&&role==='pitch'&&match.s.phase==='ready'||
       pendingHold==='bat'&&match.s.active&&role==='bat'&&match.s.phase==='lead')){
       frozen=true;prepared=false;pendingHold=null;
     }
   }
   if(sample){
     sample.frames.push(Math.max(0,start-sample.last));
     sample.js.push(performance.now()-start);sample.last=start;
     if(sample.frames.length===sample.count){
       measuring=null;sample.resolve({frames:sample.frames,js:sample.js});
     }
   }
   if(captureFrame&&frozen){
     const finish=captureFrame;captureFrame=null;
     finish(cv.toDataURL('image/png'));
   }
 }
 function install(){
   if(installed)return;
   installed=true;
   renderer.setRenderTarget=function(target,...args){
     rememberTarget(target);return setTarget.call(this,target,...args);
   };
   renderer.initTexture=function(texture){
     addTexture(texture,'Preuploaded texture');
     return initTexture.call(this,texture);
   };
   renderer.setAnimationLoop(qaLoop);
 }
 window.__qaHook={
   freeze(value){install();frozen=!!value;pendingHold=null;prepared=true;lastFrame=0;},
   step(dtSec){lastFrame||=performance.now();loop(lastFrame+dtSec*1000);if(override)draw();},
   setCamera(pos,target,fov=54){normalCamera??=cameraPose();override={pos,target,fov};fixedCamera();},
   clearCamera(){
     if(!normalCamera)return;
     camera.position.copy(normalCamera.pos);camera.quaternion.copy(normalCamera.rotation);
     camera.fov=normalCamera.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
     override=normalCamera=null;
   },
   render:draw,info,
   broadcastFocus:()=>{
     const z=matchOutro?.winTargets?.[0].z??-18.44;
     const ground=new T.Vector3(0,0,z).project(camera);
     const head=new T.Vector3(0,2.35,z).project(camera);
     return {x:innerWidth*(1+ground.x)/2,top:innerHeight*(1-head.y)/2,bottom:innerHeight*(1-ground.y)/2,z};
   },
   projectBatAim:(x,y)=>{
     const p=new T.Vector3(x,y,-.41).project(camera);
     return {x:innerWidth*(1+p.x)/2,y:innerHeight*(1-p.y)/2};
   },
   projectedZone:()=>{
     const points=[-zx,zx].flatMap(x=>[zb,zt].map(y=>new T.Vector3(x,y,zz).project(camera)));
     const xs=points.map(p=>innerWidth*(p.x+1)/2),ys=points.map(p=>innerHeight*(1-p.y)/2);
     return {left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
   },
   compareVisibility:()=>new Promise(resolve=>{visibilityPair=resolve;}),
   enterClubhouseQA:(tab=null)=>{for(const sel of ['#clubhouse','#menuShade','.mast','#titleOverlay']){const el=document.querySelector(sel);if(el){el.hidden=true;el.style.display='none';}}vrClubhouse.enter(tab);},
   clubhouseQA:(cmd,arg)=>{
     if(cmd==='list')return vrClubhouse.stationList?.()||[];
     if(cmd==='open')return vrClubhouse.openStation?.(arg);
     if(cmd==='close')return vrClubhouse.closePanel?.();
     if(cmd==='click')return vrClubhouse.clickById(arg);
     if(cmd==='clickAlarm')return vrClubhouse.clickAlarmById?.(arg);
     if(cmd==='state')return {pose:vrClubhouse.panelPose,cal:xr.getGripCalibration().mode,panelOpen:vrClubhouse.panelOpen,deviceMode:vrClubhouse.deviceMode,station:vrClubhouse.activeStationId,tab:vrClubhouse.tab,alarms:vrClubhouse.alarmButtons};
     if(cmd==='panelPng')return vrClubhouse.panelMesh?.material?.map?.image?.toDataURL?.('image/png')||null;
     if(cmd==='career')return structuredClone(career);
     if((cmd==='match'||cmd==='training')&&career.pro){
       const meta=ensureMeta(career),panel={tab:vrClubhouse.tab,buttons:vrClubhouse.buttons,version:vrClubhouse.panelTextureVersion};
       const fixture=career.game?.proMatch?.fixture||allStarFixture(career)||wbcFixture(career)||upcoming(career)[0];
       return structuredClone(cmd==='match'?{...panel,bets:fixture?ensureMatchBets(career,fixture):[],
         active:meta.matchBet.active,last:meta.lastBetOutcome}:{...panel,coTrain:meta.coTrain,
         perks:perkSummaryList(career),bonds:heroineBondPassives(career)});
     }
     return null;
   },
   gameQA:(cmd,arg,value)=>{
     if(cmd==='catchball')return catchballFeature().snapshot();
     if(cmd==='vr_gestures'&&arg==='zone'&&match.s.active){
       match.addZoneCharge(100);match.activateZone();
       return {board:duelBoard(match.s),timeScale:match.s.zone.timeScale('pitch')};
     }
     if(cmd==='hudPng')return xr.hudInfo();
     if(cmd==='hud')return match.s.active?structuredClone({...duelBoard(match.s),autoLeft:match.s.challenge?.autoLeft,version:xr.hudTextureVersion}):null;
     if(cmd==='choose')return match.chooseChallenge(arg);
     if(cmd==='targets'){
       const meshes=[];
       scene.traverse(obj=>{if(obj.isMesh&&obj.name==='Outfield sponsor targets')meshes.push(obj);});
       return {targets:structuredClone(OUTFIELD_TARGETS),meshes:meshes.length,
         triangles:meshes.reduce((total,mesh)=>total+mesh.geometry.index.count/3,0),version:meshes[0]?.material.map.version};
     }
     if(cmd==='clutch'&&!match.s.active){
       if(!career.pro)createRookie({team:'BOS',name:'한도윤',number:17,archetype:'han'});
       vrClubhouse.leave();mode='career';career.handsConfirmed=true;
       awardPerkXp(career,'clutch_risp',80);
       const g=startProGame(career);
       if(!g||g.done)return false;
       const side=g.proMatch.ownSide;
       Object.assign(g,{inning:8,half:side?'bottom':'top',outs:2,balls:0,strikes:0,bases:[false,true,false]});
       g.line[side]=2;
       startCommon();finishIntro(true);
       return true;
     }
     return null;
   },
   matchState:()=>({phase:match.s.phase,role:match.s.role,ball:match.s.ball?{p:{...match.s.ball.p},vel:{...match.s.ball.vel}}:null,aim:{...aim},hotCombo:match.s.hotCombo,metrics:{...match.s.metrics},batReticleVisible:batReticle.root.visible,haloScale:match.batHaloScale()}),
   setAim:(x,y)=>{aim=v(clamp(x,-.64,.64),clamp(y,.24,1.49),-.41);},
   swingNow:()=>match.swing(aim),
   measure(count,{hold=null,trigger=null}={}){
     install();
     if(measuring)throw Error('Frame sampling already active');
     const begin=resolve=>{
       frozen=!hold;
       pendingHold=hold;
       if(hold)prepared=false;
       measuring={count,frames:[],js:[],last:performance.now(),resolve};
     };
     return new Promise(resolve=>{
       if(trigger)document.querySelector(trigger).addEventListener('click',()=>begin(resolve),{once:true,capture:true});
       else begin(resolve);
     });
   },
   image(){return new Promise(resolve=>{captureFrame=resolve;});},
   profile(){return new Promise(resolve=>{profiling=resolve;});},
   subject(name){
     if(name==='ball'){
       ballMesh.position.set(0,1.15,-.38);ballMesh.rotation.set(.4,.4,.2);ballMesh.visible=true;
     }
     if(name==='roar'){
       // Home-side homer, two seconds in: the house is up and the wave has started.
       park.crowdEvent('home',{home:true});for(let i=0;i<120;i++)park.update(40+i/60,1/60,null);
     }
     if(name==='hero'){
       const hero=enabledTeams().def.pitcher;
       hero.setFirstPerson(false);hero.pose('set',.5);
     }
   },
 };
 if(window.__qaCapture){
   const start=match.start;
   match.start=(...args)=>{
     // Asset UUID generation also consumes Math.random. Restart the match
     // stream after asset loading so the same six-pitch targets are used.
     window.__qaCapture.resetRandom?.();
     return start(...args);
   };
   install();
   if(window.__qaCapture.hold==='title')window.__qaEntry=window.__qaHook.measure(120,{hold:'title'});
 }
}
if(!window.gameQA)window.gameQA=cmd=>cmd==='catchball'?catchballFeature().snapshot():null;

