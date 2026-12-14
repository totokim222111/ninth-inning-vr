import * as THREE from 'three';
import {add,scale,sub,length,unit,mix,v,clamp,calibratedSpeed,batPalm,releasePocket,pitchTypes} from './physics.js';
import {applyBatGrip,applyGloveGrip,solveGripFromHold,createSupportGrip} from './grip-calibration.js';
import {directionFromStick,strainTier} from './pitches.js';
import {sliderGroups,statValue,VR_RESOLUTION_LIST,VR_RESOLUTION_PRESETS,VR_FOVEATION_LIST,VR_FOVEATION_PRESETS,VR_DISTANCE_LIST,VR_DISTANCE_PRESETS} from './league.js';
import {createFrameBudget} from './vr-frame-budget.js';
import {hudPose,fieldPanelPose} from './diamond-hud.js';
import {batContactKinds,batCue} from './bat-feedback.js';
import {drawDiamondHUD} from './diamond-hud-view.js';
import {STADIUM_LIST,STADIUM_THEMES,WEATHER_LIST,WEATHER_PRESETS} from './stadiums.js';
import {drawTeamCrest,teamCrestMeta} from './team-crests.js';
const rad=Math.PI/180;
const vector=(a)=>new THREE.Vector3(a.x,a.y,a.z);
function trackedTransform(transform){
 const p=transform?.position,q=transform?.orientation;
 return p&&q&&Number.isFinite(p.x+p.y+p.z+q.x+q.y+q.z+q.w)&&q.x*q.x+q.y*q.y+q.z*q.z+q.w*q.w>.1;
}
function rotation(s,prefix){
 return new THREE.Quaternion().setFromEuler(new THREE.Euler(s[prefix+'X']*rad,s[prefix+'Y']*rad,s[prefix+'Z']*rad,'ZXY'));
}
import {fitVelocity,releaseVelocity,releaseContinuation,throwEffort,HANDLING,handlingKeys,BAT_READY,cycleBatReady,RELEASE_MODES,cycleRelease,optionForRole} from './diamond-input.js';
export {fitVelocity};
export function createXR(renderer,scene,rig,settings,handlers){
 renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local-floor');
 function resolveScaleFactor(xrSession=null){
   const preset=VR_RESOLUTION_PRESETS[settings.vrResolution]||VR_RESOLUTION_PRESETS.perf;
   if(preset.scale==='native'){
     try{
       if(xrSession&&typeof XRWebGLLayer!=='undefined'&&typeof XRWebGLLayer.getNativeFramebufferScaleFactor==='function'){
         return clamp(XRWebGLLayer.getNativeFramebufferScaleFactor(xrSession),0.92,1.25);
       }
     }catch{}
     return 1.15;
   }
   return clamp(Number(preset.scale)||0.92,0.85,1.25);
 }
 renderer.xr.setFramebufferScaleFactor(resolveScaleFactor());
 const maxAniso=Math.min(4,renderer.capabilities?.getMaxAnisotropy?.()||4);
 const UI_FONT='"Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
 const anchor=new THREE.Group();scene.add(anchor);anchor.visible=false;
 let pocket=null;
 function panel(w,h,width,height,dpr=1.5,transparent=false){
   const c=document.createElement('canvas');c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
   const ctx=c.getContext('2d',{willReadFrequently:true,alpha:transparent});ctx.setTransform(dpr,0,0,dpr,0,0);
   const texture=new THREE.CanvasTexture(c);
   texture.colorSpace=THREE.SRGBColorSpace;
   texture.minFilter=THREE.LinearMipmapLinearFilter;
   texture.magFilter=THREE.LinearFilter;
   texture.generateMipmaps=true;
   texture.anisotropy=maxAniso;
   const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,toneMapped:false,transparent,depthWrite:!transparent}));
   anchor.add(mesh);return {c,ctx,w,h,dpr,texture,mesh};
 }
 // Keep this panel legible at its peripheral angle without adding another mesh.
 const hud=panel(832,536,.98,.631,1.25), menu=panel(850,620,1.18,.86,1.25);
 const wheel=panel(512,512,.44,.44,1.5,true);
 hud.mesh.name='Dugout HUD';menu.mesh.name='Session menu';wheel.mesh.name='Pitch wheel';
 let eyeLevel=1.62,boardDirty=true,hudHeight=1;
 menu.mesh.position.set(0,1.44,-1.24);menu.mesh.visible=false;
 wheel.mesh.position.set(.36,1.22,-1.18);wheel.mesh.rotation.y=-.22;wheel.mesh.renderOrder=22;wheel.mesh.visible=false;
 const fadeMat=new THREE.MeshBasicMaterial({color:0x07171c,transparent:true,opacity:0,depthTest:false,depthWrite:false,side:THREE.BackSide,fog:false,toneMapped:false});
 const fadeShell=new THREE.Mesh(new THREE.SphereGeometry(.42,10,8),fadeMat);
 fadeShell.name='View transition';fadeShell.visible=false;fadeShell.renderOrder=999;scene.add(fadeShell);
 let fadeLeft=0,fadeTotal=.38,lastFadeNow=0;
 const supportGrip=createSupportGrip();
 let supportRequest=null;
 let session=null,tracked=new Map(),bat=null,held=false,cancelUntil=0,menuOpen=false,needsCenter=true,chosen=0,audioSynced=false;
 let calibrated={yaw:0,x:0,z:0},recalibratePose=false,boundRefSpace=null;
 let menuGrip=null,menuStickDown=false,leftMenuDown=false,inClubhouse=false,clubhousePos=new THREE.Vector3(0,4.55,15.6);
 let walkOffset=new THREE.Vector3(0,0,0),walkYaw=0,snapArmed=true,walkResetDown=false,lastWalkNow=0;
 const headRoomPose={x:0,y:1.55,z:0,yaw:0};
 let appliedScaleFactor=resolveScaleFactor();
 const frameBudget=createFrameBudget();
 let appliedFoveation=1.0,xrFovBoost=0;
 let ffSource=null,ffDownAt=0,faceSkipDown=false;
 let catchballSpot=null,catchballInput=null,catchballExitDown=false;
 let calMode=null,calFrozen=null,calLivePose=null;
 let lastStick=0,lastMenuDraw='',lastBoard='',lastWheelDraw='',data=null,role='bat',primaryHand='right',pickArmed=true;
 let challengeStickArmed=false;
 let wheelActive=false,wheelHoverDir=-1,wheelVisibleUntil=0,wheelConfirmUntil=0;
 const walkFwd=new THREE.Vector3(),walkRight=new THREE.Vector3(),walkCamQ=new THREE.Quaternion();
 function applyFoveationNow(){
   const fov=VR_FOVEATION_PRESETS[settings.vrFoveation]||VR_FOVEATION_PRESETS.high;
   const target=clamp((inClubhouse?fov.club:fov.game)+xrFovBoost,0,1);
   appliedFoveation=target;
   if(session)renderer.xr.setFoveation?.(target);
 }
 function reportFrameTime(dt){
   if(!session||session.visibilityState!=='visible')return;
   const profile=VR_FOVEATION_PRESETS[settings.vrFoveation]||VR_FOVEATION_PRESETS.high;
   const extra=frameBudget.sample(dt,inClubhouse?profile.club:profile.game,settings.vrFoveation!=='off');
   if(extra!==xrFovBoost){xrFovBoost=extra;applyFoveationNow();}
 }
 function placePanels(dist,level){
   const offset=hudPose(dist,primaryHand,level);eyeLevel=offset.level;
   handlers.placeFieldPanel?.(fieldPanelPose(offset,dist.hudScale,role));
   hud.mesh.position.set(offset.x,offset.y,offset.z);
   hud.mesh.rotation.set(offset.tilt,offset.yaw,0,'YXZ');
   hud.mesh.scale.set(dist.hudScale,dist.hudScale*hudHeight,dist.hudScale);
   if(hudHeight<1)hud.mesh.translateY(.631*dist.hudScale*(1-hudHeight)*.5);
   const hSign=primaryHand==='left'?-1:1;
   wheel.mesh.position.set(.57*hSign,eyeLevel-.22,dist.hudZ+.30);
   wheel.mesh.rotation.y=-.22*hSign;
   wheel.mesh.scale.setScalar(dist.hudScale);
   menu.mesh.position.set(0,eyeLevel-.09,dist.menuZ);
   menu.mesh.scale.setScalar(dist.menuScale);
 }
 let lastDistance=settings.vrDistance,lastFoveation=settings.vrFoveation;
 function applyVRVisuals(){
   const move=lastDistance!==settings.vrDistance;
   const dist=VR_DISTANCE_PRESETS[settings.vrDistance]||VR_DISTANCE_PRESETS.balanced;
   placePanels(dist,eyeLevel);
   boardDirty=true;
   if(lastFoveation!==settings.vrFoveation){xrFovBoost=0;frameBudget.reset();}
   applyFoveationNow();
   if(move&&session&&!inClubhouse)needsCenter=true;
   lastDistance=settings.vrDistance;lastFoveation=settings.vrFoveation;
 }
 applyVRVisuals();
 function clampClubhouseWalk(off){
   off.z=clamp(off.z,-2.52,2.08);
   const maxX=off.z<0.65?2.55:2.92;
   off.x=clamp(off.x,-maxX,maxX);
   // Keep player from clipping through left avatar stand, right heroine stand, and front window desks
   for(const [px,pz,r] of [[-2.18,-2.12,0.72],[2.18,-2.08,0.72],[-0.84,-2.52,0.68],[0.84,-2.52,0.66]]){
     const dx=off.x-px,dz=off.z-pz,d=Math.hypot(dx,dz);
     if(d<r&&d>1e-4){off.x=px+(dx/d)*r;off.z=pz+(dz/d)*r;}
   }
 }
 function applyClubhouseRig(){
   rig.rotation.set(0,walkYaw-calibrated.yaw,0);
   const offset=new THREE.Vector3(calibrated.x,0,calibrated.z).applyQuaternion(rig.quaternion);
   rig.position.copy(clubhousePos).add(walkOffset).sub(offset);
   rig.updateMatrixWorld(true);
 }
 function moveClubhouse(dx,dz,yawDelta=0){
   if(!inClubhouse)return false;
   if(yawDelta)walkYaw+=yawDelta;
   if(dx||dz){
     walkOffset.x+=dx;walkOffset.z+=dz;
     clampClubhouseWalk(walkOffset);
   }
   applyClubhouseRig();
   return true;
 }
 function resetClubhouseWalk(){
   walkOffset.set(0,0,0);walkYaw=0;
   if(inClubhouse)applyClubhouseRig();
 }
 const raycaster=new THREE.Raycaster(),rayOrigin=new THREE.Vector3(),rayDir=new THREE.Vector3(),rayQuat=new THREE.Quaternion();
 const laserGroup=new THREE.Group();scene.add(laserGroup);laserGroup.visible=false;
 function makeLaser(){
   const geom=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0),new THREE.Vector3(0,0,-3.2)]);
   const line=new THREE.Line(geom,new THREE.LineBasicMaterial({color:0xffd479,transparent:true,opacity:.86,depthTest:false}));
   line.renderOrder=950;line.frustumCulled=false;
   const dot=new THREE.Mesh(new THREE.SphereGeometry(.016,12,10),new THREE.MeshBasicMaterial({color:0xfff4cc,depthTest:false,toneMapped:false}));
   dot.renderOrder=951;dot.visible=false;
   laserGroup.add(line,dot);
   return {line,dot,geom};
 }
 const lasers={left:makeLaser(),right:makeLaser()};
 const previews=batContactKinds.map(kind=>batCue(kind,.76));
 let selectedImpact=0;
 const options=[['resume','경기 계속'],['impact','타격감 테스트'],['type','구종'],['vrRelease','VR 투구 보정'],['vrHandling','VR 타격 보정'],['batReady','타석 준비 신호'],['calBat','배트 그립 맞춤'],['calGlove','글러브 그립 맞춤'],['clubhouse','VR 클럽하우스로 이동'],['center','위치·정면 재설정'],['batHand','타자 타석'],['throwHand','투수 투구 손'],['zone','스트라이크존'],['vrGestures','VR 집중 존'],['vrResolution','VR 해상도'],['vrFoveation','VR 주변 선명도'],['vrDistance','VR 시야 거리'],['stadium','구장 테마'],['weather','하늘 · 날씨']];
 let gesturePlate=null,gestureAt=null,zoneBeatAt=null,zoneSqueezing=false;
 for(const group of sliderGroups)for(const row of group.rows)if(row[0]!=='voice')options.push([row[0],row[1],row]);
 options.push(['exit','VR 세션 종료']);let choices=options;
 function text(ctx,txt,x,y,size,color='#f8f6ea',bold=true,maxWidth){
   ctx.fillStyle=color;ctx.font=(bold?'700 ':'600 ')+size+'px '+UI_FONT;
   if(maxWidth)ctx.fillText(txt,x,y,maxWidth);else ctx.fillText(txt,x,y);
 }
 function surface(p){
   const {ctx,w,h,dpr}=p;
   ctx.setTransform(dpr,0,0,dpr,0,0);
   const bg=ctx.createLinearGradient(0,0,0,h);
   bg.addColorStop(0,'#0c2830');bg.addColorStop(1,'#07181d');
   ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
   const bar=ctx.createLinearGradient(0,0,w,0);
   bar.addColorStop(0,'#ffc258');bar.addColorStop(.6,'#ffe196');bar.addColorStop(1,'#7ed6c0');
   ctx.fillStyle=bar;ctx.fillRect(0,0,w,9);
   ctx.strokeStyle='rgba(232,240,224,.28)';ctx.lineWidth=3;ctx.strokeRect(1.5,1.5,w-3,h-3);
 }
 function drawWrapped(ctx,txt,x,y,maxW,lineH,maxLines=3){
   const words=String(txt||'').split(/\s+/);
   let line='',lines=[];
   for(const w of words){
     const test=line?line+' '+w:w;
     if(ctx.measureText(test).width>maxW&&line){lines.push(line);line=w;if(lines.length>=maxLines)break;}
     else line=test;
   }
   if(line&&lines.length<maxLines)lines.push(line);
   lines.forEach((ln,i)=>ctx.fillText(ln,x,y+i*lineH));
 }
 function drawHUD(){
   if(!session||inClubhouse||!data||menuOpen||!boardDirty)return;
   boardDirty=false;
   const g=data.g,base=g.bases.map((x,i)=>x?i+1:'').filter(Boolean).join('·');
   const duel=data.duel,bc=data.broadcast||null;
   const gestures=settings.vrGestures!==false&&data.phase!=='final';
   const zone=gestures?duel.zone:null,tutorial=data.tutorial;
   const badge=data.role==='pitch'&&duel.batteryStreak&&data.phase!=='final'?'배터리 호흡 ×'+duel.batteryStreak+' · 체력 절감':'';
   const signature=JSON.stringify([data.phase,g.inning,g.half,g.away,g.home,g.awayCode,g.homeCode,g.balls,g.strikes,g.outs,base,data.title,data.detail,data.metric,data.pitchSpeed,data.exitSpeed,data.batAngle,data.role,data.selectedPitch,settings.vrRelease,data.canPick,data.next,data.canFastForward,data.waitForBat,data.fastForward,g.disengagements,duel,bc,gestures,tutorial]);
   if(signature===lastBoard)return;lastBoard=signature;
   surface(hud);const c=hud.ctx;
   const showBroadcast=bc&&(bc.kind==='outro'||(bc.kind==='intro'&&(!bc.quick||!bc.round&&!badge&&!zone?.ready&&!zone?.active&&!tutorial)));
   const height=!showBroadcast&&data.phase==='flight'?164/hud.h:1;
   if(height!==hudHeight){
     hudHeight=height;hud.texture.repeat.y=height;hud.texture.offset.y=1-height;
     placePanels(VR_DISTANCE_PRESETS[settings.vrDistance]||VR_DISTANCE_PRESETS.balanced,eyeLevel);
   }
   if(showBroadcast){
     const awayM=teamCrestMeta(bc.awayCode), homeM=teamCrestMeta(bc.homeCode);
     c.fillStyle='rgba(16,44,50,.92)';c.fillRect(24,22,784,56);
     c.fillStyle='#ffc258';c.fillRect(24,22,6,56);
     text(c,(bc.series||'').slice(0,22),42,59,26,'#ffd369');
     c.textAlign='right';text(c,(bc.venue||'').slice(0,28),792,59,24,'#c7dfd6',false);c.textAlign='left';
     if(bc.kind==='intro'){
       drawTeamCrest(c,awayM.code,156,192,72);
       drawTeamCrest(c,homeM.code,676,192,72);
       c.textAlign='center';
       text(c,awayM.name.slice(0,12),156,292,25,'#f7f4e4');
       text(c,homeM.name.slice(0,12),676,292,25,'#f7f4e4');
       if(bc.phase==='playball'){
         text(c,'PLAY BALL!',416,204,64,'#ffe488');
       }else{
         text(c,'VS',416,196,58,'#ffc857');
         text(c,awayM.code+'  AT  '+homeM.code,416,246,24,'#a8d2c6');
       }
       c.textAlign='left';
       c.fillStyle='rgba(15,43,49,.86)';c.fillRect(28,322,776,126);
       c.fillStyle='#ffc258';c.fillRect(28,322,5,126);
       c.fillStyle='#ebf4ee';c.font='bold 24px Arial, "Malgun Gothic", sans-serif';
       drawWrapped(c,bc.quote||'',48,360,736,34,3);
       c.fillStyle='#193c41';c.fillRect(24,468,784,48);
       c.strokeStyle='#ffc258';c.lineWidth=2;c.strokeRect(24,468,784,48);
       c.textAlign='center';text(c,bc.quick?'경기 준비 완료 · 곧 투구 시작':'검지 트리거  ·  바로 플레이볼',416,501,25,'#ffe08a');c.textAlign='left';
     }else{
       if(!bc.singleSide){
         drawTeamCrest(c,awayM.code,148,186,68);
         drawTeamCrest(c,homeM.code,684,186,68);
         c.textAlign='center';
         text(c,awayM.name.slice(0,12),148,284,24,'#f7f4e4');
         text(c,homeM.name.slice(0,12),684,284,24,'#f7f4e4');
         text(c,String(bc.awayScore??0)+'  –  '+String(bc.homeScore??0),416,194,74,'#ffe084');
         text(c,'FINAL  ·  '+(bc.resultBadge||(bc.ownWon?'승리':'패배')),416,256,28,bc.ownWon?'#94f2d6':'#c8dce0');
         c.textAlign='left';
       }else{
         drawTeamCrest(c,awayM.code,156,194,72);
         text(c,bc.pointsText||'',270,192,72,'#ffe084');
         text(c,bc.singleTitle||awayM.name,270,256,30,'#d7ebe3');
       }
       c.fillStyle='rgba(15,43,49,.86)';c.fillRect(28,318,776,126);
       c.fillStyle=bc.ownWon?'#ffc258':'#88b8c2';c.fillRect(28,318,5,126);
       c.fillStyle='#ebf4ee';c.font='bold 24px Arial, "Malgun Gothic", sans-serif';
       drawWrapped(c,bc.quote||'',48,358,736,34,3);
       c.fillStyle='#ffc258';c.fillRect(24,468,784,48);
       c.textAlign='center';text(c,'검지 트리거  ·  '+(bc.actionLabel||'구단 복귀'),416,501,26,'#112a2e');c.textAlign='left';
     }
     hud.texture.needsUpdate=true;
     return;
   }
   drawDiamondHUD(c,text,{...data,vrRelease:settings.vrRelease},gestures);
   hud.texture.needsUpdate=true;
 }
 function menuValue(ch){
   const [k,,r]=ch;
   if(r){
     if(k==='pitchAssist'&&settings.vrRelease==='direct')return '직접 투구 중';
     return statValue(settings[k],r[5]);
   }
   if(k==='zone'||k==='night')return settings[k]?'켜짐':'꺼짐';
   if(k==='batReady')return BAT_READY[settings.batReady]||BAT_READY.auto;
   if(k==='vrRelease')return RELEASE_MODES[settings.vrRelease]||RELEASE_MODES.standard;
   if(k==='vrHandling')return HANDLING[settings.vrHandling]||HANDLING.auto;
   if(k==='vrGestures')return settings.vrGestures!==false?'켜짐':'꺼짐';
   if(k==='throwHand')return (handlers.getHands?.().throwHand||settings.throwHand)==='left'?'좌완':'우완';
   if(k==='batHand')return (handlers.getHands?.().batHand||settings.batHand)==='left'?'좌타':'우타';
   if(k==='stadium'){const id=settings.stadium||'auto';return id==='auto'?'자동 (연동)':(STADIUM_THEMES[id]?.name||id);}
   if(k==='weather'){const id=settings.weather||(settings.night?'night':'auto');return id==='auto'?'자동 (연동)':(WEATHER_PRESETS[id]?.name||id);}
   if(k==='vrResolution')return (VR_RESOLUTION_PRESETS[settings.vrResolution]||VR_RESOLUTION_PRESETS.perf).label.split(' ·')[0];
   if(k==='vrFoveation')return (VR_FOVEATION_PRESETS[settings.vrFoveation]||VR_FOVEATION_PRESETS.high).label.split(' (')[0];
   if(k==='vrDistance')return (VR_DISTANCE_PRESETS[settings.vrDistance]||VR_DISTANCE_PRESETS.balanced).label.split(' (')[0];
   if(k==='type')return handlers.pitchName();
   if(k==='impact')return previews[selectedImpact].label;
   if(k==='calBat')return calMode==='bat'?(calFrozen?'고정 중 · 놓으면 확정':'진행 중 (트리거 홀드)'):'시작';
   if(k==='calGlove')return calMode==='glove'?(calFrozen?'고정 중 · 놓으면 확정':'진행 중 (트리거 홀드)'):'시작';
   return '';
 }
 function drawMenu(){
   if(!menuOpen)return;
   const sig=chosen+'|'+choices.map(menuValue).join('|');
   if(sig===lastMenuDraw)return;lastMenuDraw=sig;
   surface(menu);const c=menu.ctx;text(c,'경기 설정',34,77,47,'#ffc258');
   text(c,'스틱 위·아래로 선택, 좌·우로 조절, 트리거로 실행',34,123,26,'#c0d7c8');
   const start=clamp(chosen-3,0,choices.length-7);
   for(let n=0;n<7;n++){
     const i=start+n,ch=choices[i],y=147+n*60;
     if(i===chosen){c.fillStyle='#33544f';c.fillRect(22,y,806,53);}
     text(c,ch[1],45,y+37,30,i===chosen?'#ffc258':'#f1f0e4');c.textAlign='right';text(c,menuValue(ch),803,y+37,30,'#c3dfcd',true,358);c.textAlign='left';
   }
   text(c,(chosen+1)+' / '+choices.length+'     왼손 Y · 스틱 클릭 · 보조 손 그립으로 닫기',34,597,23,'#a8c7bc');menu.texture.needsUpdate=true;
 }
 function drawWheel(now=performance.now()){
   const show=!!session&&!inClubhouse&&!menuOpen&&role==='pitch'&&(wheelActive||now<wheelConfirmUntil);
   wheel.mesh.visible=show;
   if(!show)return;
   const cur=handlers.pitchWheel?.()||{center:null,slots:Array(8).fill(null)};
   const sel=data?.selectedPitch||cur.slots.find(Boolean)||'fast';
   const confirming=now<wheelConfirmUntil&&!wheelActive;
   const sig=JSON.stringify([cur.slots,sel,wheelHoverDir,wheelActive,confirming,held]);
   if(sig===lastWheelDraw)return;lastWheelDraw=sig;
   const {ctx:c,w,h,dpr}=wheel;
   c.setTransform(dpr,0,0,dpr,0,0);
   c.clearRect(0,0,w,h);
   const cx=w*.5,cy=h*.47,rOut=212,rIn=66;
   c.fillStyle='rgba(7,24,30,.92)';
   c.beginPath();c.arc(cx,cy,rOut+8,0,Math.PI*2);c.fill();
   c.strokeStyle=held?'rgba(150,242,204,.55)':'rgba(255,212,118,.38)';c.lineWidth=3;c.stroke();
   for(let i=0;i<8;i++){
     const a0=(i*45-90-22.5)*rad,a1=(i*45-90+22.5)*rad,am=(i*45-90)*rad;
     const id=cur.slots[i],info=id?pitchTypes[id]:null;
     const hovered=wheelActive&&wheelHoverDir===i;
     const active=!!id&&sel===id;
     c.beginPath();
     c.arc(cx,cy,rOut,a0,a1);
     c.arc(cx,cy,rIn,a1,a0,true);
     c.closePath();
     c.fillStyle=hovered?(info?info.color:'rgba(52,82,88,.45)'):active?(held?'rgba(130,235,190,.36)':'rgba(255,198,88,.34)'):info?'rgba(17,50,56,.88)':'rgba(10,30,36,.52)';
     c.fill();
     c.strokeStyle=hovered?'#fff6d1':active?(held?'#96f2cc':'#ffc857'):'rgba(164,205,194,.26)';
     c.lineWidth=hovered?3.5:active?2.5:1.5;
     c.stroke();
     const lx=cx+Math.cos(am)*142,ly=cy+Math.sin(am)*142;
     c.textAlign='center';
     if(info){
       const darkText=hovered;
       c.fillStyle=darkText?'#0e2428':(info.color||'#ffc258');
       c.beginPath();c.arc(lx,ly-20,5.5,0,Math.PI*2);c.fill();
       text(c,info.shortName||info.name,lx,ly+6,21,darkText?'#0c2125':'#f4f6ec',true,102);
       const tier=strainTier(info);
       const sCol=darkText?'#143034':(tier==='high'?'#ff8674':tier==='low'?'#8bf0c3':'#ffd987');
       text(c,tier==='high'?'부담↑':tier==='low'?'저부담':'보통',lx,ly+26,14,sCol,false);
     }else{
       text(c,'·',lx,ly+6,24,'rgba(155,190,182,.35)',false);
     }
   }
   const focusedId=(wheelActive&&wheelHoverDir>=0?cur.slots[wheelHoverDir]:null)||sel;
   const focusedInfo=focusedId?pitchTypes[focusedId]:null;
   c.beginPath();c.arc(cx,cy,rIn-4,0,Math.PI*2);
   c.fillStyle=held?'rgba(24,68,62,.96)':'rgba(12,34,40,.96)';
   c.fill();
   c.strokeStyle=held?'#96f2cc':'rgba(255,204,102,.46)';
   c.lineWidth=held?3.5:2;c.stroke();
   c.textAlign='center';
   text(c,focusedInfo?(focusedInfo.shortName||focusedInfo.name):'—',cx,cy+6,22,held?'#a8f8d6':'#fff7dd',true,112);
   text(c,held?'구종 고정':'현재 구종',cx,cy+26,13,held?'#8ef0c8':'#b8d8cc',false);
   c.fillStyle='rgba(10,30,36,.94)';c.fillRect(36,464,440,40);
   c.strokeStyle=held?'rgba(150,242,204,.55)':'rgba(255,204,102,.35)';c.lineWidth=1.5;c.strokeRect(36,464,440,40);
   const banner=held?(focusedInfo?focusedInfo.name+' 고정 · 릴리즈로 투구':'구종 고정')
     :confirming?(focusedInfo?focusedInfo.name+' 선택됨':'구종 선택됨')
     :(wheelActive&&wheelHoverDir>=0&&!cur.slots[wheelHoverDir])?'빈 슬롯 · 이전 구종 유지'
     :focusedInfo?(focusedInfo.name+' · 트리거 꾹 쥐어 고정'):'방향을 밀어 구종 선택';
   text(c,banner,cx,491,20,(held||confirming)?'#96f2cc':'#ffe59b',true,420);
   c.textAlign='left';
   wheel.texture.needsUpdate=true;
 }
 function resetWheel(){
   wheelActive=false;wheelHoverDir=-1;wheelVisibleUntil=0;wheelConfirmUntil=0;wheel.mesh.visible=false;lastWheelDraw='';
 }
 function setMenu(on){
   releaseSupport();resetGestureTracking();resetWheel();
   if(!on&&calMode)setGripCalibration(null);
   if(on)chosen=0;
   menuOpen=on;menuGrip=null;held=false;cancelUntil=0;ffSource=null;handlers.setFastForward?.(false);handlers.cancel();handlers.pause(on);menu.mesh.visible=on;hud.mesh.visible=!on;lastMenuDraw='';drawMenu();
 }
 function adjust(dir,activate=false){
   const [k,,r]=choices[chosen];
   if(k==='resume'){if(activate)setMenu(false);return;}
   if(k==='calBat'||k==='calGlove'){
     if(activate){
       const next=k==='calBat'?'bat':'glove';
       setGripCalibration(calMode===next?null:next);
       lastMenuDraw='';drawMenu();
     }
     return;
   }
   if(k==='impact'){
     if(activate)handlers.previewImpact(previews[selectedImpact]);
     else selectedImpact=(selectedImpact+dir+previews.length)%previews.length;
     drawMenu();return;
   }
   if(k==='clubhouse'){if(activate){setMenu(false);handlers.openClubhouse?.();}return;}
   if(k==='exit'){if(activate)void session?.end();return;}
   if(k==='center'){if(activate){recalibratePose=true;needsCenter=true;setMenu(false);}return;}
   if(k==='type'){handlers.cyclePitch(dir);drawMenu();return;}
   if(k==='stadium'){
     const cur=STADIUM_LIST.includes(settings.stadium)?settings.stadium:'auto';
     const step=activate?1:(dir||1);
     settings.stadium=STADIUM_LIST[(STADIUM_LIST.indexOf(cur)+step+STADIUM_LIST.length)%STADIUM_LIST.length];
   }else if(k==='weather'){
     const cur=WEATHER_LIST.includes(settings.weather)?settings.weather:(settings.night?'night':'auto');
     const step=activate?1:(dir||1);
     settings.weather=WEATHER_LIST[(WEATHER_LIST.indexOf(cur)+step+WEATHER_LIST.length)%WEATHER_LIST.length];
     settings.night=(settings.weather==='night');
   }else if(k==='vrResolution'){
     const cur=VR_RESOLUTION_LIST.includes(settings.vrResolution)?settings.vrResolution:'perf';
     const step=activate?1:(dir||1);
     settings.vrResolution=VR_RESOLUTION_LIST[(VR_RESOLUTION_LIST.indexOf(cur)+step+VR_RESOLUTION_LIST.length)%VR_RESOLUTION_LIST.length];
   }else if(k==='vrFoveation'){
     const cur=VR_FOVEATION_LIST.includes(settings.vrFoveation)?settings.vrFoveation:'high';
     const step=activate?1:(dir||1);
     settings.vrFoveation=VR_FOVEATION_LIST[(VR_FOVEATION_LIST.indexOf(cur)+step+VR_FOVEATION_LIST.length)%VR_FOVEATION_LIST.length];
   }else if(k==='vrDistance'){
     const cur=VR_DISTANCE_LIST.includes(settings.vrDistance)?settings.vrDistance:'balanced';
     const step=activate?1:(dir||1);
     settings.vrDistance=VR_DISTANCE_LIST[(VR_DISTANCE_LIST.indexOf(cur)+step+VR_DISTANCE_LIST.length)%VR_DISTANCE_LIST.length];
   }else if(k==='throwHand'||k==='batHand'){
     const cur=handlers.getHands?.()||{throwHand:settings.throwHand||'right',batHand:settings.batHand||'right'};
     const next={...cur,[k]:cur[k]==='left'?'right':'left'};
     handlers.setHands?.(next);
     lastMenuDraw='';drawMenu();return;
   }else if(k==='batReady'){
     settings.batReady=cycleBatReady(settings.batReady,dir||1);
   }else if(k==='vrRelease'){
     settings.vrRelease=cycleRelease(settings.vrRelease,dir||1);
   }else if(k==='pitchAssist'&&settings.vrRelease==='direct'){
     return;
   }else if(k==='vrHandling'){
     settings.vrHandling=handlingKeys[(handlingKeys.indexOf(settings.vrHandling)+(dir||1)+handlingKeys.length)%handlingKeys.length];
   }else if(k==='vrGestures')settings.vrGestures=settings.vrGestures===false;
   else if(k==='zone'||k==='night')settings[k]=!settings[k];
   else if(r){const step=r[5]==='°'?5:r[4];settings[k]=+clamp(settings[k]+dir*step,r[2],r[3]).toFixed(3);}
   handlers.changed();drawMenu();
 }
 function bindRefReset(ref){
   if(!ref||ref===boundRefSpace)return;
   boundRefSpace=ref;
   ref.addEventListener?.('reset',()=>{
     calibrated={yaw:0,x:0,z:0};recalibratePose=false;needsCenter=true;
   });
 }
 // Keep the physical room forward fixed to Quest Guardian's configured front (calibrated={yaw:0,x:0,z:0})
 // across all mission/inning/clubhouse transitions so players never lose real-world orientation.
 // Only explicit user "위치·정면 재설정" (recalibratePose=true) updates the locked forward direction & spot.
 function center(frame){
   const ref=renderer.xr.getReferenceSpace();
   bindRefReset(ref);
   const view=ref&&frame.getViewerPose(ref);if(!trackedTransform(view?.transform))return;
   resetGestureTracking();
   const {position,orientation}=view.transform;
   if(recalibratePose){
     const localQ=new THREE.Quaternion(orientation.x,orientation.y,orientation.z,orientation.w);
     const front=new THREE.Vector3(0,0,-1).applyQuaternion(localQ);
     calibrated={yaw:Math.atan2(-front.x,-front.z),x:position.x,z:position.z};
     recalibratePose=false;
   }
   const dist=VR_DISTANCE_PRESETS[settings.vrDistance]||VR_DISTANCE_PRESETS.balanced;
   const desiredYaw=inClubhouse?walkYaw:catchballSpot?0:(role==='pitch'?Math.PI:0);
   const eyeBack=inClubhouse?0:(dist.eyeBack||0);
   const spot=inClubhouse
     ? clubhousePos.clone().add(walkOffset)
     : catchballSpot ? new THREE.Vector3().copy(catchballSpot)
       : (role==='pitch'?new THREE.Vector3(0,.255,-18.3-eyeBack):new THREE.Vector3(primaryHand==='right'?-.74:.74,0,-.11+eyeBack));
   rig.rotation.set(0,desiredYaw-calibrated.yaw,0);
   const offset=new THREE.Vector3(calibrated.x,0,calibrated.z).applyQuaternion(rig.quaternion);
   rig.position.copy(spot).sub(offset);rig.updateMatrixWorld(true);
   pocket=inClubhouse||catchballSpot?null:releasePocket(new THREE.Vector3(spot.x,spot.y+position.y,spot.z),primaryHand);
   if(!inClubhouse)placePanels(dist,position.y);
   anchor.position.copy(spot);anchor.rotation.set(0,desiredYaw,0);needsCenter=false;tracked.clear();bat=null;supportGrip.end();supportRequest=null;handlers.resetTracking();
 }
 function updateClubhouseLocomotion(now,xrFrame){
   const dt=lastWalkNow?clamp((now-lastWalkNow)*.001,0,.05):0;
   lastWalkNow=now;
   if(!session||!xrFrame||session.visibilityState!=='visible')return;
   const ref=renderer.xr.getReferenceSpace();
   const view=ref&&xrFrame.getViewerPose(ref);
   if(trackedTransform(view?.transform)){
     const t=view.transform;
     const hp=rig.localToWorld(new THREE.Vector3(t.position.x,t.position.y,t.position.z)).sub(clubhousePos);
     walkCamQ.copy(rig.quaternion).multiply(new THREE.Quaternion(t.orientation.x,t.orientation.y,t.orientation.z,t.orientation.w));
     walkFwd.set(0,0,-1).applyQuaternion(walkCamQ);walkFwd.y=0;
     headRoomPose.x=hp.x;headRoomPose.y=hp.y;headRoomPose.z=hp.z;
     if(walkFwd.lengthSq()>1e-5)headRoomPose.yaw=Math.atan2(-walkFwd.x,-walkFwd.z);
   }else{
     headRoomPose.x=walkOffset.x;headRoomPose.y=1.55;headRoomPose.z=walkOffset.z;headRoomPose.yaw=walkYaw;
   }
   let moved=false,resetPressed=false,leftMenuPressed=false,leftGp=null;
   for(const s of session.inputSources){
     const axes=s.gamepad?.axes||[];
     const ax=axes.length>=4?axes[2]:(axes[0]||0);
     const ay=axes.length>=4?axes[3]:(axes[1]||0);
     if(s.handedness==='left'){
       leftGp=s.gamepad;
       if(s.gamepad?.buttons[3]?.pressed)resetPressed=true;
       if(s.gamepad?.buttons[5]?.pressed||s.gamepad?.buttons[6]?.pressed)leftMenuPressed=true;
       if(Math.hypot(ax,ay)>0.15&&dt>0){
         if(trackedTransform(view?.transform)){
           const o=view.transform.orientation;
           walkCamQ.copy(rig.quaternion).multiply(new THREE.Quaternion(o.x,o.y,o.z,o.w));
         }else{
           walkCamQ.copy(rig.quaternion);
         }
         walkFwd.set(0,0,-1).applyQuaternion(walkCamQ);walkFwd.y=0;
         if(walkFwd.lengthSq()<1e-5)walkFwd.set(0,0,-1);else walkFwd.normalize();
         walkRight.set(1,0,0).applyQuaternion(walkCamQ);walkRight.y=0;
         if(walkRight.lengthSq()<1e-5)walkRight.set(1,0,0);else walkRight.normalize();
         const speed=1.95*dt;
         // Stick forward is negative Y; right is positive X
         walkOffset.addScaledVector(walkFwd,-ay*speed);
         walkOffset.addScaledVector(walkRight,ax*speed);
         clampClubhouseWalk(walkOffset);
         moved=true;
       }
     }else if(s.handedness==='right'){
       if(Math.abs(ax)<0.28)snapArmed=true;
       else if(snapArmed&&Math.abs(ax)>0.72){
         snapArmed=false;
         walkYaw+=(ax>0?-Math.PI/6:Math.PI/6);
         moved=true;
         pulseGamepad(s.gamepad,clamp(.10*settings.haptic,0,.20),12);
       }
     }
   }
   if(leftMenuPressed&&!leftMenuDown){
     handlers.clubhouseMenuToggle?.(headRoomPose);
     pulseGamepad(leftGp||gamepadFor('left'),clamp(.16*settings.haptic,0,.32),16);
   }
   leftMenuDown=leftMenuPressed;
   if(resetPressed&&!walkResetDown){
     resetClubhouseWalk();
     pulseGamepad(gamepadFor('left'),clamp(.16*settings.haptic,0,.30),16);
     moved=false;
   }
   walkResetDown=resetPressed;
   if(moved)applyClubhouseRig();
 }
 function updateClubhouseLasers(xrFrame){
   const rawMain=handlers.clubhouseTarget?.();
   const mainTargets=(Array.isArray(rawMain)?rawMain:(rawMain?[rawMain]:[])).filter(o=>o&&o.visible&&o.parent?.visible!==false);
   const stationTargets=(handlers.clubhouseStationTargets?.()||[]).filter(o=>o&&o.visible);
   const wallTargets=(handlers.clubhouseWallTargets?.()||[]).filter(o=>o&&o.visible&&o.parent?.visible!==false);
   const allTargets=[...mainTargets,...stationTargets,...wallTargets];
   if(!inClubhouse||!allTargets.length){
     laserGroup.visible=false;
     return;
   }
   laserGroup.visible=true;
   const ref=renderer.xr.getReferenceSpace();
   let activeHit=null,hitHand=null;
   for(const hand of ['left','right']){lasers[hand].line.visible=false;lasers[hand].dot.visible=false;}
   if(ref){
     for(const src of session.inputSources){
       const hand=src.handedness==='left'?'left':src.handedness==='right'?'right':null;
       if(!hand||hand===calibrationControllerHand())continue;
       let pose=null;
       try{pose=(src.targetRaySpace&&xrFrame.getPose(src.targetRaySpace,ref))||(src.gripSpace&&xrFrame.getPose(src.gripSpace,ref));}catch{pose=null;}
       if(!trackedTransform(pose?.transform))continue;
       const t=pose.transform;
       rayOrigin.set(t.position.x,t.position.y,t.position.z);
       rig.localToWorld(rayOrigin);
       rayQuat.copy(rig.quaternion).multiply(new THREE.Quaternion(t.orientation.x,t.orientation.y,t.orientation.z,t.orientation.w));
       rayDir.set(0,0,-1).applyQuaternion(rayQuat).normalize();
       raycaster.set(rayOrigin,rayDir);
       const hits=raycaster.intersectObjects(allTargets,false);
       const laser=lasers[hand];
       laser.line.visible=true;
       const endDist=hits.length?hits[0].distance:4.6;
       const posArr=laser.geom.attributes.position;
       posArr.setXYZ(0,rayOrigin.x,rayOrigin.y,rayOrigin.z);
       posArr.setXYZ(1,rayOrigin.x+rayDir.x*endDist,rayOrigin.y+rayDir.y*endDist,rayOrigin.z+rayDir.z*endDist);
       posArr.needsUpdate=true;
       if(hits.length){
         laser.dot.visible=true;
         laser.dot.position.copy(hits[0].point);
         if(!activeHit||hand==='right'){activeHit=hits[0];hitHand=hand;}
       }
     }
   }
   const hitMain=!!(activeHit&&mainTargets.includes(activeHit.object));
   const hitStation=!hitMain&&activeHit&&typeof activeHit.object?.userData?.stationId==='string'?activeHit.object.userData.stationId:null;
   const hitWallSlot=!hitMain&&!hitStation&&activeHit&&Number.isInteger(activeHit.object?.userData?.wallSlotIdx)?activeHit.object.userData.wallSlotIdx:-1;
   const hover=handlers.clubhouseHover?.(hitMain?activeHit.uv:null,hitMain?activeHit.object:null);
   const stationHover=handlers.clubhouseStationHover?.(hitStation);
   const wallHover=handlers.clubhouseWallHover?.(hitWallSlot);
   if(((hover?.changed&&hover.hovered)||(stationHover?.changed&&stationHover.hovered)||(wallHover?.changed&&wallHover.hovered>=0))&&hitHand){
     pulseGamepad(gamepadFor(hitHand),clamp(.07*settings.haptic,0,.15),10);
   }
 }
 function sample(src,frame,now){
   const ref=renderer.xr.getReferenceSpace();
   if(!ref||!src.gripSpace||!frame)return null;
   let pose;try{pose=frame.getPose(src.gripSpace,ref);}catch{pose=null;}
   if(!trackedTransform(pose?.transform)){
     if(mainSource(src)||supportSource(src))releaseSupport();
     if(tracked.delete(src)&&mainSource(src)){
       if(catchballSpot)cancelCatchballInput();
       else{bat=null;held=false;cancelUntil=0;handlers.cancel();handlers.resetTracking();}
     }
     return null;
   }
   const a=pose.transform.position,q=pose.transform.orientation;
   const point=rig.localToWorld(new THREE.Vector3(a.x,a.y,a.z));
   const worldQ=rig.quaternion.clone().multiply(new THREE.Quaternion(q.x,q.y,q.z,q.w));
   const p=v(point.x,point.y,point.z);
   let item=tracked.get(src);if(!item){item={samples:[]};tracked.set(src,item);}
   const prev=item.samples.at(-1);
   // RAF and select use different time origins on some runtimes. Record
   // both observations on the same monotonic clock.
   now=performance.now();
   item.continuation=null;
   if(prev&&(now-prev.t>90||length(sub(p,prev.p))>0.48)){
     if(window.__qaHook)item.lastGap={interval:now-prev.t,distance:length(sub(p,prev.p)),t:now,previous:item.samples.slice(-6)};
     if(mainSource(src)||supportSource(src))releaseSupport();
     if(role==='pitch'&&held&&mainSource(src))item.continuation=releaseContinuation(item.samples,p,now);
     item.samples=[];
     if(mainSource(src))handlers.resetTracking();
   }
   const tail=item.samples.at(-1);
   if(!tail||now-tail.t>0.4)item.samples.push({p,t:now});
   if(item.samples.length>22)item.samples.shift();
   item.p=p;item.q=worldQ;item.stamp=now;item.src=src;
   const u=pose.linearVelocity;item.native=u&&Number.isFinite(u.x+u.y+u.z)?new THREE.Vector3(u.x,u.y,u.z).applyQuaternion(rig.quaternion):null;
   return item;
 }
 function mainSource(src){return src.handedness===primaryHand;}
 function supportSource(src){return src.handedness===(primaryHand==='right'?'left':'right');}
 function bindHand(next){
   if(primaryHand===next)return;
   releaseSupport();primaryHand=next;held=false;bat=null;cancelUntil=0;tracked.clear();needsCenter=true;
   applyVRVisuals();
 }
 function primary(){for(const [s,o] of tracked)if(mainSource(s))return o;return null;}
 function secondary(){for(const [s,o] of tracked)if(supportSource(s))return o;return null;}
 function releaseSupport(){
   supportRequest=null;
   // Never sweep a discontinuous jump back to the one-handed pose.
   if(supportGrip.end())handlers.resetTracking();
 }
 function requestSupport(src){
   if(role!=='bat'||!supportSource(src)||!['ready','windup','pitch'].includes(data?.phase))return false;
   const main=primary(),other=secondary();
   if(!main||other?.src!==src)return false;
   const spacing=length(sub(main.p,other.p));
   if(spacing<.105||spacing>.32)return false;
   // Bind *both* hands from the next XRFrame, never a stale event pose.
   supportRequest=src;return true;
 }
 function updateBatGrip(main){
   bat=applyBatGrip(main.p,main.q,settings,primaryHand);
   if(!supportRequest&&!supportGrip.active)return;
   const other=secondary();
   if(!other||menuOpen||calMode||session.visibilityState!=='visible'){releaseSupport();return;}
   if(supportRequest){
     if(other.src===supportRequest&&supportGrip.begin(bat,main.p,other.p,primaryHand,main.stamp))
       pulseGamepad(other.src.gamepad,clamp(.18*settings.haptic,0,.34),18);
     supportRequest=null;
   }
   if(supportGrip.active&&!supportGrip.steer(bat,main.p,other.p,main.stamp))releaseSupport();
 }
 function trackedForHand(handName){for(const [s,o] of tracked)if(s.handedness===handName)return o;return null;}
 function calibrationHands(){
   const h=handlers.getHands?.()||{batHand:settings.batHand||'right',throwHand:settings.throwHand||'right'};
   return {batHand:h.batHand==='left'?'left':'right',throwHand:h.throwHand==='left'?'left':'right'};
 }
 function calibrationControllerHand(){
   if(!calMode)return null;
   const h=calibrationHands();
   if(calMode==='bat')return h.batHand;
   return h.throwHand==='left'?'right':'left';
 }
 function getGlove(throwHandOverride=null){
   const throwH=throwHandOverride||calibrationHands().throwHand;
   const gloveHand=throwH==='left'?'right':'left';
   const item=trackedForHand(gloveHand)||secondary();
   if(!item)return null;
   return applyGloveGrip(item.p,item.q,settings,throwH);
 }
 function computeCalibrationLivePose(item){
   if(!calMode||!item)return null;
   const h=calibrationHands();
   if(calMode==='bat'){
     const res=applyBatGrip(item.p,item.q,settings,h.batHand);
     return {kind:'bat',hand:h.batHand,bat:res,position:res.grip.clone(),rotation:res.rotation.clone()};
   }
   const res=applyGloveGrip(item.p,item.q,settings,h.throwHand);
   return {kind:'glove',hand:h.throwHand,glove:res,position:res.position.clone(),rotation:res.rotation.clone()};
 }
 function setGripCalibration(mode){
   const next=(mode==='bat'||mode==='glove')?mode:null;
   calMode=next;
   calFrozen=null;
   calLivePose=null;
   lastMenuDraw='';
   handlers.onGripCalibrationChange?.(calMode);
   return calMode;
 }
 function updateGripCalibrationFrame(now,xrFrame){
   if(!calMode||!session)return;
   const targetHand=calibrationControllerHand();
   let item=null;
   for(const src of session.inputSources){
     const sampled=sample(src,xrFrame,now);
     if(sampled&&src.handedness===targetHand)item=sampled;
   }
   if(calFrozen){
     calLivePose=calFrozen.pose;
     return;
   }
   calLivePose=computeCalibrationLivePose(item);
 }
 function startGripHold(ev){
   if(!calMode||session?.visibilityState!=='visible')return false;
   const targetHand=calibrationControllerHand();
   if(ev.inputSource.handedness!==targetHand)return false;
   const item=sample(ev.inputSource,ev.frame,performance.now())||trackedForHand(targetHand);
   const pose=computeCalibrationLivePose(item);
   if(!pose)return false;
   calFrozen={source:ev.inputSource,hand:targetHand,pose};
   calLivePose=pose;
   handlers.playUI?.('click');
   pulseGamepad(gamepadFor(targetHand),clamp(.22*settings.haptic,0,.45),20);
   lastMenuDraw='';drawMenu();
   return true;
 }
 function commitGripHold(ev){
   if(!calMode||!calFrozen||ev.inputSource!==calFrozen.source)return false;
   const targetHand=calFrozen.hand;
   const frozenPose=calFrozen.pose;
   calFrozen=null;
   const item=sample(ev.inputSource,ev.frame,performance.now())||trackedForHand(targetHand);
   if(item){
     const h=calibrationHands();
     const solved=solveGripFromHold(
       frozenPose.position,frozenPose.rotation,item.p,item.q,calMode,calMode==='bat'?h.batHand:h.throwHand
     );
     Object.assign(settings,solved);
     handlers.changed();
     calLivePose=computeCalibrationLivePose(item);
     handlers.playUI?.('confirm');
     pulseGamepad(gamepadFor(targetHand),clamp(.38*settings.haptic,0,.65),36);
     handlers.onGripCalibrated?.(calMode,solved);
   }
   lastMenuDraw='';drawMenu();
   return true;
 }
 function ballInHand(out,item=primary()){
   if(!item)return null;
   return out.set(primaryHand==='left'?.008:-.008,.018,-.045).applyQuaternion(item.q).add(item.p);
 }
 function throwAdjustment(item){
   return item.q.clone().multiply(rotation(settings,'throw')).multiply(item.q.clone().invert());
 }
 function motion(item,now){
   return item.continuation||releaseVelocity(item.samples,Math.max(now,item.stamp),item.native);
 }
 function pitchSample(item,now,preview=false){
   const velocity=motion(item,now),raw=length(velocity),q=throwAdjustment(item);
   const resting=preview&&(!held||raw<.60);
   const direction=resting?v(0,0,1):vector(unit(velocity)).applyQuaternion(q).normalize();
   const controls=handlers.controls();
   const speed=calibratedSpeed(throwEffort(resting?6:raw),controls.throwGain,controls.throwPower,handlers.stats()[2],true);
   return {origin:ballInHand(new THREE.Vector3(),item),direction,speed,raw,spinQ:q,pocket};
 }
 function release(src,frame){
   if(!held||!mainSource(src)||menuOpen)return;
   cancelUntil=0;
   const now=performance.now(), item=sample(src,frame,now)||primary();
   held=false;
   if(!item||now-item.stamp>70){handlers.cancel();return;}
   const delivery=pitchSample(item,now);
   if(window.__qaHook)item.lastThrow={gap:item.lastGap,continued:!!item.continuation,raw:delivery.raw,direction:delivery.direction,samples:item.samples.slice(-6)};
   if(delivery.raw<.60||delivery.direction.z<.16){handlers.weakThrow(delivery.raw>=.60);return;}
   handlers.throwBall(delivery);
 }
 function gamepadFor(hand){
   const item=hand===primaryHand?primary():secondary();
   if(item?.src?.gamepad)return item.src.gamepad;
   if(!session)return null;
   for(const src of session.inputSources)if(src.handedness===hand&&src.gamepad)return src.gamepad;
   return null;
 }
 function pulseGamepad(gp,amp,ms){
   if(!gp||!amp||ms<=0)return;
   try{
     const touch=gp.hapticActuators?.[0];
     const motor=typeof touch?.pulse==='function'?touch:gp.vibrationActuator||touch;
     const result=typeof motor?.pulse==='function'?motor.pulse(amp,ms):
       motor?.playEffect?.('dual-rumble',{duration:ms,weakMagnitude:amp,strongMagnitude:amp});
     result?.catch?.(()=>{});
   }catch{}
 }
 // A Touch motor restarts on every pulse, so the aftershock is queued to begin
 // once the first one has run its length, on the XR frame clock rather than a timer.
 let aftershock=null;
 function buzz(hand,amp,ms,bothHands){
   pulseGamepad(gamepadFor(hand),amp,ms);
   if(bothHands)pulseGamepad(gamepadFor(hand==='right'?'left':'right'),clamp(amp*.65,0,1),Math.round(ms*.85));
 }
 function haptic(strength,ms,options={}){
   const amp=clamp(strength*settings.haptic,0,1);
   aftershock=null;
   if(!amp||session?.visibilityState!=='visible')return;
   buzz(primaryHand,amp,ms,options.bothHands);
   const after=options.after,echo=after?clamp(after.strength*settings.haptic,0,amp*.9):0;
   if(echo>.02)aftershock={at:performance.now()+Math.max(after.delay,ms),hand:primaryHand,amp:echo,ms:after.duration,bothHands:!!options.bothHands};
 }
 function pulseGlove(strength,ms){
   if(session?.visibilityState==='visible')pulseGamepad(secondary()?.src.gamepad,clamp(strength*settings.haptic,0,1),ms);
 }
 function catchGrip(ev,kind){
   if(!mainSource(ev.inputSource)||session?.visibilityState!=='visible')return;
   if(catchballInput){
     if(catchballInput.source===ev.inputSource)catchballInput.kinds.add(kind);
     return;
   }
   const now=performance.now();
   if(!sample(ev.inputSource,ev.frame,now)||!handlers.catchballHold?.(now))return;
   catchballInput={source:ev.inputSource,kinds:new Set([kind])};
 }
 function catchRelease(ev,kind){
   if(!catchballInput||catchballInput.source!==ev.inputSource||!catchballInput.kinds.has(kind))return;
   const now=performance.now(), item=sample(ev.inputSource,ev.frame,now)||primary();
   const velocity=item?motion(item,now):null;
   const raw=velocity?length(velocity):0;
   catchballInput.kinds.delete(kind);
   // If both trigger & grip were squeezed together and hand is still stationary, keep holding until release motion or final finger opens.
   if(catchballInput.kinds.size>0&&raw<.35)return;
   catchballInput=null;
   if(!item||now-item.stamp>120){handlers.catchballCancel?.();return;}
   handlers.catchballRelease?.({origin:ballInHand(new THREE.Vector3(),item),
     direction:vector(unit(velocity)).applyQuaternion(throwAdjustment(item)),raw});
 }
 function cancelCatchballInput(){
   catchballInput=null;handlers.catchballCancel?.();
 }
 function blink(duration=.38){
   if(!session)return;
   fadeTotal=duration;fadeLeft=duration;lastFadeNow=performance.now();fadeMat.opacity=.88;fadeShell.visible=true;
 }
 function resetGestureTracking(){
   gesturePlate=null;gestureAt=null;zoneBeatAt=null;zoneSqueezing=false;
   handlers.updateZoneHold?.(false,0,false);
 }
 function canSampleGestures(){
   const broadcast=data?.broadcast;
   return !inClubhouse&&!menuOpen&&(!broadcast||broadcast.kind==='intro'&&broadcast.quick)&&data?.phase&&data.phase!=='final'&&
     settings.vrGestures!==false&&session?.visibilityState==='visible';
 }
 function updateGestures(now,supportPad){
   if(!canSampleGestures()){resetGestureTracking();return;}
   if(gesturePlate!==data.gesturePlate){resetGestureTracking();gesturePlate=data.gesturePlate;}
   const nowSec=now*.001,elapsed=gestureAt==null?0:nowSec-gestureAt;
   gestureAt=nowSec;
   if(elapsed>.12||elapsed<0)handlers.updateZoneHold?.(false,0,false);
   const grip=supportPad?.buttons?.[1];
   const squeezing=!!grip&&(grip.pressed||grip.value>.65);
   const zoneReady=data.duel.zone?.ready;
   const holdDt=zoneSqueezing&&elapsed<=.12?elapsed:0;
   zoneSqueezing=squeezing&&zoneReady;
   if(handlers.updateZoneHold?.(squeezing,holdDt,zoneReady)){
     menuGrip=null;
     pulseGamepad(supportPad,clamp(.76*settings.haptic,0,1),85);
     zoneBeatAt=now+550;
   }
   if(data.duel.zone?.active){
     zoneBeatAt??=now+550;
     if(now>=zoneBeatAt){
       pulseGamepad(supportPad,clamp(.22*settings.haptic,0,1),55);
       handlers.zoneBeat?.();
       zoneBeatAt=now+550;
     }
   }else zoneBeatAt=null;
 }
 function frame(now,xrFrame){
   if(!session||!xrFrame){fadeShell.visible=false;aftershock=null;return;}
   if(aftershock&&performance.now()>=aftershock.at){
     const echo=aftershock;aftershock=null;
     if(session.visibilityState==='visible')buzz(echo.hand,echo.amp,echo.ms,echo.bothHands);
   }
   if(!audioSynced&&session.visibilityState==='visible'){audioSynced=true;handlers.resumeAudio();}
   if(needsCenter)center(xrFrame);
   if(fadeLeft>0){
     const dt=clamp((now-lastFadeNow)*.001,0,.08);lastFadeNow=now;
     fadeLeft=Math.max(0,fadeLeft-dt);
     const u=fadeLeft/fadeTotal;
     fadeMat.opacity=u*u*.88;
     fadeShell.position.setFromMatrixPosition(renderer.xr.getCamera().matrixWorld);
     fadeShell.visible=fadeLeft>0;
   }else fadeShell.visible=false;
   if(inClubhouse){
     bat=null;held=false;cancelUntil=0;
     updateClubhouseLocomotion(now,xrFrame);
     if(calMode)updateGripCalibrationFrame(now,xrFrame);
     updateClubhouseLasers(xrFrame);
     return;
   }
   laserGroup.visible=false;
   if(catchballSpot){
     let exitDown=false;
     for(const src of session.inputSources){
       sample(src,xrFrame,now);
       if(supportSource(src))exitDown=!!src.gamepad?.buttons[3]?.pressed;
     }
     if(exitDown&&!catchballExitDown&&session.visibilityState==='visible')handlers.catchballExit?.();
     catchballExitDown=exitDown;
     return;
   }
   let main=null,supportPad=null,anyFaceSkip=false,leftMenuPressed=false,leftMenuGp=null,toggledMenuThisFrame=false;
   for(const s of session.inputSources){
     const x=sample(s,xrFrame,now);if(x&&mainSource(s))main=x;
     if(supportSource(s))supportPad=s.gamepad;
     if(s.handedness==='left'){
       leftMenuGp=s.gamepad;
       // Left Y button (buttons[5]), hardware menu button (buttons[6]), or left thumbstick click (buttons[3])
       if(s.gamepad?.buttons[5]?.pressed||s.gamepad?.buttons[6]?.pressed||s.gamepad?.buttons[3]?.pressed)leftMenuPressed=true;
     }
     if(mainSource(s)&&s.handedness!=='left'){
       const pressed=!!s.gamepad?.buttons[3]?.pressed;
       if(pressed&&!menuStickDown&&session.visibilityState==='visible'){
         setMenu(!menuOpen);toggledMenuThisFrame=true;
         pulseGamepad(s.gamepad,clamp(.14*settings.haptic,0,.28),14);
       }
       menuStickDown=pressed;
     }
     if(!menuOpen&&session.visibilityState==='visible'&&s.gamepad?.buttons[4]?.pressed){
       anyFaceSkip=true;
       if(!faceSkipDown&&handlers.canFastForward?.()){
         if(handlers.skipEvent?.()){
           handlers.playUI?.('tab');
           pulseGamepad(s.gamepad,clamp(.20*settings.haptic,0,.38),20);
         }
       }
     }
     const axes=s.gamepad?.axes||[],h=axes.length>=4?axes[2]:(axes[0]||0),k=axes.length>=4?axes[3]:(axes[1]||0);
     if(role==='bat'&&supportSource(s)&&!menuOpen&&!leftMenuPressed&&!toggledMenuThisFrame&&session.visibilityState==='visible'){
       if(Math.max(Math.abs(h),Math.abs(k))<.30)challengeStickArmed=true;
       else if(challengeStickArmed&&Math.max(Math.abs(h),Math.abs(k))>.76){
         challengeStickArmed=false;
         const challenge=data?.duel.challenge;
         if(challenge&&!challenge.chosen&&!challenge.resolved){
           const id=Math.abs(h)>Math.abs(k)?h<0?'safe':'bold':k<0?'normal':null;
           if(id&&handlers.chooseChallenge?.(id))pulseGamepad(s.gamepad,clamp(.14*settings.haptic,0,.28),14);
         }
       }
     }
     const isPitchWheelStick=role==='pitch'&&!menuOpen&&(s.handedness==='right'||(mainSource(s)&&!gamepadFor('right')));
     const isPickoffStick=role==='pitch'&&!menuOpen&&!isPitchWheelStick&&(supportSource(s)||s.handedness==='left');
     if(isPickoffStick){
       if(Math.max(Math.abs(h),Math.abs(k))<.30)pickArmed=true;
       else if(pickArmed&&Math.max(Math.abs(h),Math.abs(k))>.76){
         pickArmed=false;
         if(Math.abs(h)>Math.abs(k))handlers.pickoff(h>0?0:2);
         else if(k<0)handlers.pickoff(1);
       }
     }
     if(isPitchWheelStick&&session.visibilityState==='visible'&&!held&&['ready','regroup'].includes(data?.phase)){
       const dir=directionFromStick(h,k);
       if(dir>=0){
         const cur=handlers.pitchWheel?.()||{center:null,slots:Array(8).fill(null)};
         if(!wheelActive||dir!==wheelHoverDir){
           wheelHoverDir=dir;
           const slotPitch=cur.slots[dir];
           if(slotPitch&&slotPitch!==data?.selectedPitch)handlers.selectPitch?.(slotPitch);
           pulseGamepad(s.gamepad,clamp(.14*settings.haptic,0,.26),12);
         }
         wheelActive=true;
         wheelVisibleUntil=now+1800;
       }else if(wheelActive){
         wheelHoverDir=-1;
         if(now>wheelVisibleUntil)wheelActive=false;
       }
     }
     if(now>lastStick&&(Math.abs(h)>.68||Math.abs(k)>.68)){
       if(menuOpen){if(Math.abs(k)>Math.abs(h))chosen=(chosen+(k>0?1:-1)+choices.length)%choices.length;else adjust(h>0?1:-1);drawMenu();lastStick=now+220;}
     }
   }
   faceSkipDown=anyFaceSkip;
   if(leftMenuPressed&&!leftMenuDown&&!toggledMenuThisFrame&&session.visibilityState==='visible'){
     setMenu(!menuOpen);
     pulseGamepad(leftMenuGp||gamepadFor('left'),clamp(.14*settings.haptic,0,.28),14);
   }
   leftMenuDown=leftMenuPressed;
   if(ffSource&&!handlers.canFastForward?.()){ffSource=null;handlers.setFastForward?.(false);}
   if(menuGrip){
     const support=secondary();
     if(!support||!main||length(sub(support.p,main.p))<.26)menuGrip=null;
     else if(performance.now()-menuGrip.at>=600)setMenu(true);
   }
   if(main&&held&&role==='pitch'&&!menuOpen&&main.samples.length>=3&&length(fitVelocity(main.samples,main.stamp))>.52)handlers.firstMove();
   if(main&&role==='bat')updateBatGrip(main);
   else{releaseSupport();bat=null;}
   if(calMode&&!inClubhouse)updateGripCalibrationFrame(now,xrFrame);
   if(held&&cancelUntil&&now>cancelUntil){held=false;handlers.cancel();cancelUntil=0;}
   updateGestures(now,supportPad);
   if(role!=='pitch'||held||!['ready','regroup'].includes(data?.phase))wheelActive=false;
   drawMenu();drawWheel(now);
 }
 function setRole(nextRole,hand,forceCenter=false){
   const changed=role!==nextRole||primaryHand!==hand;
   role=nextRole;bindHand(hand);
   choices=options.filter(([key])=>optionForRole(key,role)&&!handlers.managed(key));
   chosen=0;lastMenuDraw='';
   if(session&&!inClubhouse){anchor.visible=true;hud.mesh.visible=!menuOpen;}
   if(changed||forceCenter){
     releaseSupport();resetGestureTracking();resetWheel();
     needsCenter=true;held=false;bat=null;pocket=null;tracked.clear();cancelUntil=0;menuGrip=null;pickArmed=false;challengeStickArmed=false;menuStickDown=false;leftMenuDown=false;
     applyVRVisuals();
     handlers.resetTracking();
     if(session&&changed){blink(.38);handlers.resumeAudio();}
   }
 }
 function setCatchball(spot,hand){
   catchballSpot=spot;
   cancelCatchballInput();
   catchballExitDown=false;
   if(spot){
     setClubhouse(false);
     bindHand(hand);
     anchor.visible=false;
   }
 }
 function setClubhouse(on,pos=null){
   releaseSupport();resetGestureTracking();resetWheel();
   inClubhouse=!!on;
   if(pos)clubhousePos.copy(pos);
   walkOffset.set(0,0,0);walkYaw=0;snapArmed=true;walkResetDown=false;leftMenuDown=false;lastWalkNow=0;
   menuOpen=false;menu.mesh.visible=false;hud.mesh.visible=!inClubhouse;
   anchor.visible=!!session&&!inClubhouse;
   laserGroup.visible=!!session&&inClubhouse;
   held=false;bat=null;pocket=null;cancelUntil=0;menuGrip=null;ffSource=null;faceSkipDown=false;handlers.setFastForward?.(false);needsCenter=true;
   if(session){
     xrFovBoost=0;frameBudget.reset();
     applyFoveationNow();
     blink(.34);handlers.resumeAudio();
   }
 }
 async function enter(nextRole,hand,startInClubhouse=false,roomPos=null){
   const s=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['local-floor'],optionalFeatures:['bounded-floor']});
   appliedScaleFactor=resolveScaleFactor(s);
   renderer.xr.setFramebufferScaleFactor(appliedScaleFactor);
   inClubhouse=!!startInClubhouse;if(roomPos)clubhousePos.copy(roomPos);
   walkOffset.set(0,0,0);walkYaw=0;snapArmed=true;walkResetDown=false;lastWalkNow=0;
   calibrated={yaw:0,x:0,z:0};recalibratePose=false;boundRefSpace=null;
   setRole(nextRole,hand);session=s;needsCenter=true;audioSynced=false;anchor.visible=!inClubhouse;hud.mesh.visible=!inClubhouse;laserGroup.visible=inClubhouse;menuGrip=null;menuStickDown=false;ffSource=null;faceSkipDown=false;
   s.addEventListener('selectstart',ev=>{
     handlers.resumeAudio();
     if(catchballSpot){catchGrip(ev,'trigger');return;}
     if(calMode&&startGripHold(ev))return;
     if(inClubhouse){
       updateClubhouseLasers(ev.frame);
       if(handlers.clubhousePress?.()){
         const handName=ev.inputSource.handedness==='left'?'left':'right';
         pulseGamepad(gamepadFor(handName),clamp(.22*settings.haptic,0,.45),22);
       }
       return;
     }
     if(menuOpen){adjust(1,true);return;}
     if(handlers.skipIntro?.()){
       handlers.playUI?.('tab');
       const handName=ev.inputSource.handedness==='left'?'left':'right';
       pulseGamepad(gamepadFor(handName),clamp(.18*settings.haptic,0,.35),18);
       return;
     }
     if(supportSource(ev.inputSource)){
       const dismissed=data?.tutorial&&handlers.dismissTutorial?.();
       if(requestSupport(ev.inputSource)||dismissed)return;
     }
     if(mainSource(ev.inputSource)&&handlers.nextGame())return;
     if(role==='bat'&&mainSource(ev.inputSource)&&handlers.signalReady?.()){
       handlers.playUI?.('click');
       pulseGamepad(gamepadFor(ev.inputSource.handedness==='left'?'left':'right'),clamp(.18*settings.haptic,0,.35),18);
       return;
     }
     if(handlers.canFastForward?.()){
       ffSource=ev.inputSource;ffDownAt=performance.now();
       handlers.setFastForward?.(true);
       handlers.playUI?.('click');
       const handName=ev.inputSource.handedness==='left'?'left':'right';
       pulseGamepad(gamepadFor(handName),clamp(.15*settings.haptic,0,.30),16);
       return;
     }
     if(role==='pitch'&&!menuOpen){
       const nowT=performance.now();
       if(wheelActive&&wheelHoverDir>=0&&!held){
         const cur=handlers.pitchWheel?.()||{center:null,slots:Array(8).fill(null)};
         const chosenPitch=cur.slots[wheelHoverDir];
         if(chosenPitch){
           handlers.selectPitch?.(chosenPitch);
           handlers.playUI?.('click');
         }
       }
       if(!mainSource(ev.inputSource)){
         if(supportSource(ev.inputSource)&&!held){
           if(wheelActive&&wheelHoverDir>=0){
             wheelActive=false;wheelHoverDir=-1;wheelConfirmUntil=nowT+700;
             pulseGamepad(gamepadFor(ev.inputSource.handedness==='left'?'left':'right'),clamp(.20*settings.haptic,0,.38),18);
           }else{
             wheelActive=true;wheelHoverDir=-1;wheelVisibleUntil=nowT+1800;
           }
           drawWheel(nowT);
         }
         return;
       }
       wheelActive=false;wheelHoverDir=-1;
       const grip=sample(ev.inputSource,ev.frame,nowT);
       if(grip&&handlers.grab()){
         grip.samples=grip.samples.slice(-1);
         held=true;cancelUntil=0;
         wheelConfirmUntil=nowT+650;
         pulseGamepad(gamepadFor(primaryHand),clamp(.22*settings.haptic,0,.40),20);
       }
       drawWheel(nowT);
       return;
     }
     if(!mainSource(ev.inputSource))return;
     sample(ev.inputSource,ev.frame,performance.now());
     if(role==='pitch'&&handlers.grab()){held=true;cancelUntil=0;}
   });
   s.addEventListener('select',ev=>{
     if(catchballSpot){catchRelease(ev,'trigger');return;}
     if(calMode&&commitGripHold(ev))return;
     if(!inClubhouse&&ev.inputSource!==ffSource)release(ev.inputSource,ev.frame);
   });
   s.addEventListener('selectend',ev=>{
     if(supportSource(ev.inputSource))releaseSupport();
     if(catchballSpot){
       if(catchballInput?.source===ev.inputSource&&catchballInput.kinds.has('trigger'))catchRelease(ev,'trigger');
       return;
     }
     if(calMode&&calFrozen?.source===ev.inputSource){commitGripHold(ev);return;}
     if(!inClubhouse&&ffSource&&ev.inputSource===ffSource){
       const heldMs=performance.now()-ffDownAt;
       ffSource=null;
       handlers.setFastForward?.(false);
       if(heldMs<240&&!menuOpen&&handlers.canFastForward?.()){
         if(handlers.skipEvent?.()){
           handlers.playUI?.('tab');
           const handName=ev.inputSource.handedness==='left'?'left':'right';
           pulseGamepad(gamepadFor(handName),clamp(.20*settings.haptic,0,.38),20);
         }
       }
       return;
     }
     if(!inClubhouse&&mainSource(ev.inputSource)&&held)cancelUntil=performance.now()+55;
   });
   s.addEventListener('squeezestart',ev=>{
     handlers.resumeAudio();
     if(catchballSpot){catchGrip(ev,'grip');return;}
     if(inClubhouse)return;
     if(!supportSource(ev.inputSource))return;
     if(canSampleGestures()&&data.duel.zone?.ready)return;
     if(role==='bat'&&!menuOpen){
       const hand=sample(ev.inputSource,ev.frame,performance.now())||secondary(),grip=primary();
       if(hand&&grip&&length(sub(hand.p,grip.p))>=.26)menuGrip={at:performance.now()};
       return;
     }
     setMenu(!menuOpen);
   });
   s.addEventListener('squeeze',ev=>{if(catchballSpot)catchRelease(ev,'grip');});
   s.addEventListener('squeezeend',ev=>{
     if(catchballSpot){
       if(catchballInput?.source===ev.inputSource&&catchballInput.kinds.has('grip'))catchRelease(ev,'grip');
       return;
     }
     if(supportSource(ev.inputSource))menuGrip=null;
   });
   s.addEventListener('inputsourceschange',ev=>{
     for(const src of ev.removed){
       if(mainSource(src)||supportSource(src))releaseSupport();
       tracked.delete(src);menuGrip=null;
       if(calFrozen?.source===src)calFrozen=null;
       if(catchballInput?.source===src)cancelCatchballInput();
       if(src===ffSource){ffSource=null;handlers.setFastForward?.(false);}
       if(mainSource(src))menuStickDown=false;
       if(mainSource(src)){held=false;bat=null;cancelUntil=0;handlers.cancel();handlers.resetTracking();}
     }
   });
   s.addEventListener('visibilitychange',()=>{menuGrip=null;if(s.visibilityState!=='visible'){releaseSupport();tracked.clear();bat=null;handlers.resetTracking();if(catchballSpot)cancelCatchballInput();held=false;ffSource=null;handlers.setFastForward?.(false);handlers.cancel();handlers.pause(true);}else{handlers.resumeAudio();handlers.pause(menuOpen||inClubhouse);}});
   s.addEventListener('end',()=>{releaseSupport();session=null;calMode=null;calFrozen=null;calLivePose=null;resetGestureTracking();resetWheel();inClubhouse=false;audioSynced=false;fadeLeft=0;fadeShell.visible=false;menuOpen=false;menu.mesh.visible=false;hud.mesh.visible=true;anchor.visible=false;laserGroup.visible=false;held=false;bat=null;ffSource=null;faceSkipDown=false;boundRefSpace=null;recalibratePose=false;handlers.setFastForward?.(false);tracked.clear();handlers.onEnd();},{once:true});
   try{await renderer.xr.setSession(s);}catch(err){await s.end().catch(()=>{});throw err;}
   // Hardware Fixed Foveated Rendering defaults to Quest 2 72Hz-safe profile ('high': 0.55 club / 1.00 game).
   xrFovBoost=0;frameBudget.reset();
   applyVRVisuals();
   handlers.resumeAudio();
   // Set the standalone frame budget only when the runtime advertises it.
   if(s.frameRate!==72&&s.supportedFrameRates?.includes(72)&&typeof s.updateTargetFrameRate==='function'){
     void s.updateTargetFrameRate(72).catch(()=>{});
   }
 }
 return {enter,bindHand,setRole,setClubhouse,setCatchball,setGripCalibration,frame,haptic,pulseGlove,applyVRVisuals,reportFrameTime,moveClubhouse,resetClubhouseWalk,
   getBat:()=>bat,get supporting(){return supportGrip.active;},getGlove,getGripCalibration:()=>({mode:calMode,holding:!!calFrozen,hand:calibrationControllerHand(),pose:calLivePose}),primary,secondary,ballInHand,previewPitch:item=>pitchSample(item,performance.now(),true),
   anchor,get pocket(){return pocket;},get calibrated(){return {...calibrated};},
   get clubhouseWalk(){return {x:walkOffset.x,z:walkOffset.z,yaw:walkYaw};},
   get clubhouseHeadPose(){return {...headRoomPose};},
   get appliedScaleFactor(){return appliedScaleFactor;},
   get resolutionPending(){return Math.abs(resolveScaleFactor(session)-appliedScaleFactor)>0.015;},
   get hudTextureVersion(){return hud.texture.version;},get hudFraction(){return hudHeight;},
   hudInfo:()=>({png:hud.c.toDataURL('image/png'),hand:primaryHand,eyeLevel,hudHeight,position:hud.mesh.position.toArray(),version:hud.texture.version}),
   board:obj=>{data=obj;boardDirty=true;},
   flushBoard:drawHUD,
   prepareBoard(){
     if(!session||inClubhouse||!data)return;
     drawHUD();renderer.initTexture(hud.texture);
   },
   recenter:()=>{walkOffset.set(0,0,0);walkYaw=0;recalibratePose=true;needsCenter=true;},
   get foveation(){return appliedFoveation;},get presenting(){return !!session;},get visible(){return session?.visibilityState==='visible';},get centered(){return !needsCenter;},get inClubhouse(){return inClubhouse;},get menuOpen(){return menuOpen;},end:()=>session?.end()};
}

