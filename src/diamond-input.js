// Metres in the recentered game space. From the mound the plate is +Z,
// from the batter's box the pitcher is -Z. Never move the tracked grip.
import {v,add,sub,scale,mix,dot,length,unit,clamp} from './physics.js';

export const HANDLING = {auto:'자동',precision:'실전',relaxed:'여유'};
export const handlingKeys=Object.keys(HANDLING);
export const RELEASE_MODES=Object.freeze({standard:'표준',light:'약하게',direct:'직접'});
export const releaseKeys=Object.keys(RELEASE_MODES);
export function cycleRelease(mode,step=1){
  return releaseKeys[(Math.max(0,releaseKeys.indexOf(mode))+step+releaseKeys.length)%releaseKeys.length];
}
// This is the strength *before* the soft release cone in playerPitch.
// A direct pitch bypasses that cone, its speed floor and Zone aim assistance.
// Pitch selection, fatigue, spin and the player's velocity rating still apply.
export function releaseAssist(mode,amount){
  const n=clamp(amount,0,1);
  return mode==='direct'?0:mode==='light'?.62*n:n;
}
export function optionForRole(key,role){
  if(/^(bat|swing)/.test(key)||['impact','vrHandling','pitchPace','calBat'].includes(key))return role==='bat';
  if(/^(throw|glove)/.test(key)||['type','vrRelease','pitchAssist','calGlove'].includes(key))return role==='pitch';
  return true;
}
// Pitcher looks along +Z. An increase in world X therefore moves *left*
// on the mound, even when the throwing hand or the batter changes sides.
export function courseMiss(entry){
  if(!Number.isFinite(entry?.distance))return '';
  const {mark,requested:t}=entry,cm=Math.round(entry.distance*100);
  if(!mark||!t||!Number.isFinite(mark.x-t.x)||!Number.isFinite(mark.y-t.y)||cm<=4)return '오차 '+cm+' cm';
  const x=t.x-mark.x,y=mark.y-t.y;
  const headings=['오른쪽','오른쪽 위','위','왼쪽 위','왼쪽','왼쪽 아래','아래','오른쪽 아래'];
  const dir=headings[(Math.round(Math.atan2(y,x)*4/Math.PI)+8)%8];
  return (entry.projected?'예상 ':'')+dir+' '+cm+' cm';
}

export const BAT_READY=Object.freeze({auto:'자동',plate:'타석 첫 공',pitch:'매 공'});
export const batReadyKeys=Object.keys(BAT_READY);
export const cycleBatReady=(mode,step=1)=>batReadyKeys[(Math.max(0,batReadyKeys.indexOf(mode))+step+batReadyKeys.length)%batReadyKeys.length];
export function timingAdvice(ms){
  if(Math.abs(ms)<=24)return '타이밍 양호';
  if(ms<-85)return '공을 더 기다리세요';
  if(ms>85)return '스윙을 더 일찍 시작하세요';
  return ms<0?'조금 빠른 스윙':'조금 늦은 스윙';
}
export function battingAssist(mode,practice){
  if(mode==='precision')return {reach:.055,time:.10};
  if(mode==='relaxed'||(mode!=='precision'&&practice))return {reach:1,time:1};
  return {reach:.29,time:.37};
}

// Fit only consecutive observations. A late trigger event can contain the
// same sample as the last frame. It mustn't flatten the entire throwing arc.
export function fitVelocity(samples,now,windowMs=88){
  const end=samples.length-1;
  if(end<1||!Number.isFinite(now)||now-samples[end].t>58)return v();
  let wt=0,ts=0,tx=0,ty=0,tz=0,t2=0,x=0,y=0,z=0;
  const last=samples[end],origin=last.p;
  for(let i=end;i>=0;i--){
    const s=samples[i],age=last.t-s.t;
    if(age>windowMs||age<0||s.t>now+4)break;
    if(i!==end){
      const dt=samples[i+1].t-s.t;
      if(dt<=0||dt>65||length(sub(samples[i+1].p,s.p))>.48)break;
    }
    const w=1-.65*(age/windowMs),t=age*-.001;
    const dx=s.p.x-origin.x,dy=s.p.y-origin.y,dz=s.p.z-origin.z;
    wt+=w;ts+=t*w;t2+=t*t*w;
    x+=dx*w;y+=dy*w;z+=dz*w;tx+=dx*t*w;ty+=dy*t*w;tz+=dz*t*w;
  }
  const d=t2*wt-ts*ts;
  if(d<.000026)return v();
  return v((tx*wt-ts*x)/d,(ty*wt-ts*y)/d,(tz*wt-ts*z)/d);
}

export function releaseVelocity(samples,now,native){
  const slow=fitVelocity(samples,now),fast=fitVelocity(samples,now,48);
  if(!length(slow))return slow;
  // Favour the most recent path on acceleration. If the player brakes
  // while letting go, retain some speed but never turn a return into a throw.
  const f=length(fast),s=length(slow);
  let velocity=f>.2?mix(slow,fast,f>s?.76:.51):slow;
  if(fast.z<-.2&&slow.z>0)velocity=fast;
  if(native){
    const n=length(native),speed=length(velocity);
    if(n>.25&&n<Math.max(2,1.75*speed)&&dot(unit(velocity),unit(native))>.65)
      velocity=mix(velocity,native,.25);
  }
  return velocity;
}

// Some runtimes coalesce the last poses before a select event. Only carry
// a proven forward path through a single, short, collinear discontinuity.
// Never use the jump distance to calculate ball speed.
export function releaseContinuation(samples,p,now){
  const prev=samples.at(-1);
  if(!prev||samples.length<3||now-prev.t>65||now<=prev.t)return null;
  const offset=sub(p,prev.p),distance=length(offset);
  if(distance>.72||distance<=.48)return null;
  const velocity=releaseVelocity(samples,prev.t);
  if(velocity.z<2.4||dot(unit(velocity),unit(offset))<.975)return null;
  return velocity;
}

// Moderate arm travel can still reach the plate. The upper range stays
// responsive to release effort, ability and the user's gain settings.
export function throwEffort(raw){
  const r=clamp(raw,0,20);
  return r<=.6?r:r+4.25*(1-Math.exp(-1.35*(r-.6)))*Math.max(0,1-r/10);
}

export function batMotion(a,b,dt){
  if(!a||!b||dt<=0)return null;
  const before=mix(a.grip,a.tip,.76),barrel=mix(b.grip,b.tip,.76);
  const velocity=scale(sub(barrel,before),1/dt),speed=length(velocity);
  const committed=speed>=3.15&&velocity.z< -1.15&&barrel.z<.23&&
    Math.abs(barrel.x)<1.05&&barrel.z> -1.38&&barrel.y<1.7;
  return {barrel,velocity,speed,committed};
}

// Measure the closest point ON the real bat at the front of the plate.
// Only a genuine reading is shown, never an inferred timing from an aid.
export function crossingRead(a,b,point,f){
  if(!a||!b||!point)return null;
  const grip=mix(a.grip,b.grip,f),tip=mix(a.tip,b.tip,f);
  const shaft=sub(tip,grip);
  const t=clamp(dot(sub(point,grip),shaft)/(dot(shaft,shaft)||1),.05,1);
  const nearest=add(grip,scale(shaft,t));
  return {heightCm:Math.round((nearest.y-point.y)*100),barrelCm:Math.round(t*84),
    gapCm:Math.round(length(sub(point,nearest))*100)};
}

export function swingReadout(metrics){
  const at=metrics.swingTiming,read=metrics.pathAtPlate;
  if(Number.isFinite(at)&&Math.abs(at)>24)
    return Math.abs(at)+' ms '+(at<0?'빠름':'늦음');
  if(read&&Math.abs(read.heightCm)>=6)
    return '배트가 '+Math.abs(read.heightCm)+' cm '+(read.heightCm>0?'높음':'낮음');
  if(read&&read.barrelCm>=83&&read.gapCm>=9)return '배트 끝을 벗어난 공';
  if(Number.isFinite(at))return '타이밍 양호 · 코스를 확인하세요';
  return '';
}
