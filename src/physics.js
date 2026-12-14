import {foulWallCrossing} from './park-boundary.js';
import {PITCH_CATALOG} from './pitches.js';
export const v = (x=0,y=0,z=0) => ({x,y,z});
export const add = (a,b) => v(a.x+b.x,a.y+b.y,a.z+b.z);
export const sub = (a,b) => v(a.x-b.x,a.y-b.y,a.z-b.z);
export const scale = (a,k) => v(a.x*k,a.y*k,a.z*k);
export const dot = (a,b) => a.x*b.x+a.y*b.y+a.z*b.z;
export const length = a => Math.hypot(a.x,a.y,a.z);
export const unit = a => scale(a,1/(length(a)||1));
export const mix = (a,b,t) => add(a,scale(sub(b,a),t));
export const clamp = (x,l,h) => Math.max(l,Math.min(h,x));
export const deg = 180 / Math.PI;
export const STEP = 1 / 180;
export const RADIUS = 0.0366;
// Palm centres in the bat's local coordinates. The dominant hand is above the
// support hand on a two-handed grip. Both positions mirror for a lefty.
export const batPalm=(hand,support=false)=>v((support?.025:-.025)*(hand==='left'?-1:1),support?.039:.107,.026);
export const PLATE = {width:0.4318,front:-0.4318,back:0,bottom:0.51,top:1.10};
export const pitchTypes=PITCH_CATALOG;
export function makeBall(pos,vel,spin=v(),meta){
  const ball={p:{...pos},vel:{...vel},spin:v(spin.x,spin.y,spin.z),time:0};
  if(meta)ball.meta={...meta};
  return ball;
}
// Quadratic air resistance and Magnus acceleration in metres and radians per second.
export function advance(b,dt){
  const u=b.vel,w=b.spin,speed=length(u);
  const drag=(0.00505+0.0008/(1+Math.exp((speed-32)/3)))*speed;
  const m=0.00069;
  let ax=-drag*u.x+m*(w.y*u.z-w.z*u.y);
  let ay=-9.80665-drag*u.y+m*(w.z*u.x-w.x*u.z);
  const az=-drag*u.z+m*(w.x*u.y-w.y*u.x);
  if(b.meta?.flutter){
    // Low-spin seam orientation changes the asymmetric wake throughout flight.
    const phase=b.meta.phase??0,t=b.time,force=b.meta.flutter*(speed/30)**2;
    ax+=force*(.66*Math.sin(18*t+phase)+.34*Math.sin(32*t+2*phase))*(b.meta.hand??1);
    ay+=force*(.55*Math.cos(13*t+phase)+.45*Math.sin(25*t+phase));
  }
  const h=dt*dt*0.5;
  b.p.x+=u.x*dt+ax*h; b.p.y+=u.y*dt+ay*h; b.p.z+=u.z*dt+az*h;
  u.x+=ax*dt; u.y+=ay*dt; u.z+=az*dt;
  const decay=1-0.035*dt; w.x*=decay; w.y*=decay; w.z*=decay;
  b.time+=dt;
}
export function spinFor(type,hand=1,grade=55){
  const t=pitchTypes[type], a=unit(t.axis);
  const spin=scale(v(a.x,a.y*hand,a.z*hand),t.rpm*(2*Math.PI/60)*(0.91+grade*0.00155));
  if(t.special.eephusArc)spin.eephusArc=true;
  return spin;
}
export function atPlane(a,b,z){
  if((a.z-z)*(b.z-z)>0 || Math.abs(b.z-a.z)<1e-9) return null;
  return mix(a,b,clamp((z-a.z)/(b.z-a.z),0,1));
}
export function zoneTouch(a,b){
  // The supported strike zone follows the pentagonal plate footprint. Check the
  // entire crossing, including the rear taper and the radius of a grazing ball.
  const near=Math.max(Math.min(a.z,b.z),PLATE.front-RADIUS), far=Math.min(Math.max(a.z,b.z),PLATE.back+RADIUS);
  if(near>far) return false;
  for(const z of [near,(near+far)/2,far,clamp(-0.2159,near,far)]){
    const p=atPlane(a,b,z) || b;
    const hw= z<=-0.2159 ? PLATE.width/2 : Math.max(0,-z);
    const dx=Math.max(0,Math.abs(p.x)-hw), dy=Math.max(0,PLATE.bottom-p.y,p.y-PLATE.top);
    const dz=Math.max(0,PLATE.front-z,z-PLATE.back);
    if(dx*dx+dy*dy+dz*dz<=RADIUS*RADIUS) return true;
  }
  return false;
}
export function prediction(b,z=PLATE.front,dt=1/120,stopAtGround=true){
  const s=makeBall(b.p,b.vel,b.spin,b.meta),start=s.time=b.time;
  for(let i=0;i<360;i++){
    const old={...s.p}; advance(s,dt); const p=atPlane(old,s.p,z);
    // A plane behind the first ground contact is not a pitch location.
    // aimedPitch deliberately opts out while solving the initial direction.
    if(p&&(!stopAtGround||p.y>=RADIUS))return {...p,time:s.time-start-dt+dt*clamp((z-old.z)/(s.p.z-old.z),0,1)};
    if((stopAtGround&&s.p.y<=RADIUS&&s.vel.y<0)||s.vel.z<.1)break;
  }
  return null;
}
// Shoot toward a specified plate crossing under the same aerodynamics used in play.
export function aimedPitch(origin,target,speed,spin,meta){
  // A lob uses a lower release speed so gravity can trace a high arc within the short mound-to-plate distance.
  if(meta?.eephusArc??spin.eephusArc)speed=clamp(speed*.73,18.5,19);
  const range=Math.hypot(target.x-origin.x,target.z-origin.z),dy=target.y-origin.y,g=9.80665,s2=speed*speed;
  const disc=s2*s2-g*(g*range*range+2*dy*s2);
  const rise=(g*range*range+2*dy*s2)/(s2+Math.sqrt(Math.max(0,disc))||1);
  const guess=v(target.x,origin.y+rise,target.z);
  let ball;
  for(let i=0;i<10;i++){
    ball=makeBall(origin,scale(unit(sub(guess,origin)),speed),spin,meta);
    const cross=prediction(ball,target.z,1/120,false);
    if(!cross) { guess.y+=0.65; continue; }
    if(Math.hypot(target.x-cross.x,target.y-cross.y)<.002)break;
    guess.x+=target.x-cross.x; guess.y+=target.y-cross.y;
  }
  return ball;
}
// A front-facing release pocket relative to the recentered throwing shoulder.
export const pocketSize={x:.46,y:.39,z:.60};
export function releasePocket(eye,hand){
  return v(eye.x+(hand==='left'?.32:-.32),eye.y+.025,eye.z+.64);
}
export function releaseIntent(origin,direction,pocket,grade=65){
  const dx=(origin.x-pocket.x)/pocketSize.x,dy=(origin.y-pocket.y)/pocketSize.y,dz=(origin.z-pocket.z)/pocketSize.z;
  const yaw=Math.atan2(direction.x,direction.z),tilt=Math.atan2(direction.y,Math.hypot(direction.x,direction.z));
  const corner=n=>n*(1+1.7*Math.max(0,Math.abs(n)-.85));
  const command=1-(grade-65)*.002;
  const x=corner((.71*dx+1.95*yaw)*command),y=corner((.70*dy-.22*dz+1.60*tilt)*command);
  const fade=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
  const weight=fade((direction.z-.38)/.40)*fade((3.25-Math.hypot(dx,dy,dz))/1.25);
  return {target:v(.21*x,.805+.29*y,-.216),weight};
}
export function playerPitch(origin,direction,speed,spin,kind,pocket,grade,assist){
  const d=unit(direction),factor=pitchTypes[kind].mph/91,intent=releaseIntent(origin,d,pocket,grade);
  // Preserve the release cone and manual setting while compensating enough drop
  // for a low-speed throw at ordinary career assist levels.
  const weight=(1-(1-clamp(assist,0,1))**2.5)*intent.weight;
  const playable=Math.max(speed,18.0+.16*speed);
  const launchSpeed=weight>0?Math.max(18.5,(speed+(playable-speed)*weight)*factor):speed*factor;
  const direct=makeBall(origin,scale(d,launchSpeed),spin);
  if(weight<=0)return direct;
  // Compensate most of the drop and break; each grip still finishes differently.
  const target={...intent.target};
  target.x+=clamp(spin.y*.00035,-.075,.075);target.y+=clamp(-spin.x*.00030,-.08,.08);
  const guided=aimedPitch(origin,target,launchSpeed,spin,pitchTypes[kind].special.eephusArc?pitchTypes[kind].special:undefined);
  direct.vel=scale(unit(mix(d,unit(guided.vel),weight)),length(guided.vel));
  return direct;
}
function softCap(value,knee,ceil){
  if(value<=knee)return value;
  const span=Math.max(.001,ceil-knee);
  return knee+span*Math.tanh((value-knee)/(span*1.75));
}
export function calibratedSpeed(raw,gain,power,stat,throwing=false,vrBat=false){
  const vRaw=Math.max(0,raw);
  const statFactor=0.94+0.0011*stat;
  if(throwing){
    // Quest 2 / Screen scale: raw 10 = 100% (~148 km/h), MLB realistic ceiling 167 km/h (46.4 m/s).
    const physical=40.5*(vRaw/10)*gain*power*statFactor;
    return clamp(softCap(physical,44.4,46.4),0,46.4);
  }
  if(vrBat){
    // Quest 2 VR bat: raw 10 = 100% (~104 km/h), MLB elite swing ceiling 137.5 km/h (38.2 m/s).
    const physical=28.5*(vRaw/10)*gain*power*statFactor;
    return clamp(softCap(physical,35.6,38.2),0,38.2);
  }
  // Screen / AI swing pose velocity normalized into realistic MLB Statcast bat speed (108-137.5 km/h).
  const normalized=vRaw>24?24+(vRaw-24)*0.28:vRaw;
  const physical=normalized*gain*power*statFactor;
  return clamp(softCap(physical,34.8,38.2),0,38.2);
}
const profile=[[0,.0146],[.20,.0136],[.38,.0151],[.48,.0182],[.60,.0237],[.74,.0307],[.82,.0328],[.95,.0330],[1,.025]];
function batRadius(t){
  for(let i=1;i<profile.length;i++){
    const [b,rb]=profile[i];if(t>b)continue;
    const [a,ra]=profile[i-1];return ra+(rb-ra)*(t-a)/(b-a);
  }
  return profile.at(-1)[1];
}
export function sweetSpot(t){ return Math.exp(-Math.pow((t-0.76)/0.24,2)); }
// Sweep the rendered, moving bat against the moving ball. Both endpoints include
// angular motion. Spatial subdivisions are smaller than the narrowest contact.
export function sweptContact(prev,now,a,b,dt,forgiveness=0){
  if(!prev||!now||dt<=0) return null;
  const baseDelta=sub(now.grip,prev.grip), tipDelta=sub(now.tip,prev.tip);
  const travel=Math.max(length(baseDelta),length(tipDelta))+length(sub(b,a));
  const count=clamp(Math.ceil(travel/0.024),1,48);
  let assisted=null;
  for(let i=0;i<=count;i++){
    const f=i/count, grip=mix(prev.grip,now.grip,f), tip=mix(prev.tip,now.tip,f);
    const p=mix(a,b,f), shaft=sub(tip,grip);
    const rawT=dot(sub(p,grip),shaft)/(dot(shaft,shaft)||1);
    const t=clamp(rawT,0.035,1);
    const center=add(grip,scale(shaft,t)), delta=sub(p,center);
    const radius=RADIUS+batRadius(t),d2=dot(delta,delta);
    if(d2<=radius*radius){
      // The coarse sweep is just a bracket. Resolving the first touch
      // avoids turning the last 2 cm of a step into extra launch angle.
      let lo=Math.max(0,f-1/count),hi=f,along=t,radial=delta,axis=shaft;
      for(let j=0;i>0&&j<5;j++){
        const mid=.5*(lo+hi),start=mix(prev.grip,now.grip,mid);
        const dir=sub(mix(prev.tip,now.tip,mid),start),relative=sub(mix(a,b,mid),start);
        const u=clamp(dot(relative,dir)/(dot(dir,dir)||1),.035,1);
        const side=sub(relative,scale(dir,u));
        if(dot(side,side)<=(RADIUS+batRadius(u))**2){
          hi=mid;along=u;radial=side;axis=dir;
        }else lo=mid;
      }
      return {p:mix(a,b,hi),normal:unit(radial),velocity:scale(mix(baseDelta,tipDelta,along),1/dt),t:along,f:hi,axis:unit(axis),edge:0};
    }
    if(forgiveness>0&&!assisted){
      // Generous "oversized bat" envelope: extends both barrel radius and tip reach.
      const tExt=clamp(rawT,0.035,1.18),tPhys=clamp(tExt,0.035,1);
      const extCenter=add(grip,scale(shaft,tExt)), extDelta=sub(p,extCenter);
      const extD2=dot(extDelta,extDelta);
      if(extD2>(radius+forgiveness*1.75)**2)continue;
      const velocity=scale(mix(baseDelta,tipDelta,tPhys),1/dt);
      const extra=forgiveness*clamp((length(velocity)-.55)/1.45,0,1)*(.68+.32*clamp((tPhys-.10)/.42,0,1));
      if(!extra)continue;
      const axis=unit(shaft),incoming=sub(scale(sub(b,a),1/dt),velocity);
      const face=unit(sub(scale(axis,dot(incoming,axis)),incoming));
      const front=dot(extDelta,face),offset=sub(extDelta,scale(face,front)),miss=length(offset);
      // Wait until the ball reaches the front of the barrel. A concentric inflated
      // cylinder would take a well-timed square hit early and turn it into a foul.
      if((miss<=radius&&tExt<=1)||miss>radius+extra||front>radius+.18*extra||front<-.32*extra)continue;
      const radialEdge=miss<=radius?0:(miss-radius)/extra;
      const tipEdge=Math.max(0,(tExt-1)/.18)*.45;
      const edge=clamp(Math.max(radialEdge,tipEdge,(miss-radius)/.22),0,1);
      const normal=miss>1e-5?unit(add(face,scale(offset,(.20+.28*edge)/miss))):face;
      if(dot(incoming,normal)<-.08)assisted={p,normal,velocity,t:tPhys,f,axis,edge,assisted:true};
    }
  }
  return assisted;
}
// A timing save is evaluated on the live pitch near the middle of the plate,
// after a normal strike on the front of the barrel would already have happened.
// Past poses are measured. Future poses rotate a rigid bat using measured motion.
export function timingContact(previous,now,history,a,b,dt,margin,window){
  const plateZ=-.2159;
  if(!window||a.z>plateZ||b.z<=plateZ||dt<=0)return null;
  const f=(plateZ-a.z)/(b.z-a.z),p=mix(a,b,f),pitchVelocity=scale(sub(b,a),1/dt);
  let best=null,bestScore=Infinity;
  function tryPose(pose,before,after,offset,projected=false){
    const shaft=sub(pose.tip,pose.grip),axis=unit(shaft),len=length(shaft);
    const rawT=dot(sub(p,pose.grip),axis)/(len||1);
    const tExt=clamp(rawT,.035,margin>0?1.18:1),t=clamp(tExt,.035,1);
    if(projected&&Math.abs(pose.grip.y+t*shaft.y-(now.grip.y+t*(now.tip.y-now.grip.y)))>.26)return;
    const delta=sub(p,add(pose.grip,scale(shaft,tExt))),miss=length(delta);
    const reach=RADIUS+batRadius(t)+margin*(.68+.32*clamp((t-.10)/.42,0,1));
    if(miss>reach)return;
    const velocity=scale(mix(sub(after.grip,before.grip),sub(after.tip,before.tip),t),1/dt);
    if(length(velocity)<1.15||velocity.z>-.35)return;
    const incoming=sub(pitchVelocity,velocity),face=unit(sub(scale(axis,dot(incoming,axis)),incoming));
    if(length(face)<.85)return;
    const score=.58*miss/reach+.42*offset/window;
    if(score>=bestScore)return;
    const lateral=sub(delta,scale(face,dot(delta,face)));
    const normal=unit(add(face,scale(lateral,.26/reach)));
    if(dot(incoming,normal)>=-.08)return;
    bestScore=score;
    best={p,normal,velocity,t,f,axis,edge:clamp(Math.max(.14+.68*score,(miss-RADIUS-batRadius(t))/.22),0,1),assisted:true,timed:true};
  }
  for(let i=history.length-1;i>0;i--){
    const offset=(history.length-i+f)*dt;
    if(offset>window)break;
    tryPose(history[i],history[i-1],history[i],offset);
  }
  const dir=unit(sub(now.tip,now.grip)),last=unit(sub(previous.tip,previous.grip));
  const cosine=clamp(dot(dir,last),-1,1),angularSpeed=Math.acos(cosine)/dt;
  const tangent=unit(sub(scale(dir,cosine),last)),gripVelocity=scale(sub(now.grip,previous.grip),1/dt);
  const batLength=length(sub(now.tip,now.grip));
  for(let age=0;age<=window+1e-8;age+=dt){
    const angle=Math.min(1.05,angularSpeed*age);
    const axis=add(scale(dir,Math.cos(angle)),scale(tangent,Math.sin(angle)));
    const grip=add(now.grip,scale(gripVelocity,Math.min(age,.34/(length(gripVelocity)||1))));
    tryPose({grip,tip:add(grip,scale(axis,batLength))},previous,now,age,true);
  }
  return best;
}
// Shared 1:1 geometry for the screen/mobile bat-shaped hitting zone and its
// surrounding forgiveness halo. Local X=0 aligns with the sweet spot (t=0.76),
// handle extends toward -X and barrel tip toward +X (mirrored for lefty).
export const BAT_ZONE_GEOM={
  handleX:-0.34,taperStart:-0.18,barrelStart:-0.05,tipX:0.20,
  handleY:0.036,barrelY:0.068,
  sweetMinX:-0.10,sweetMaxX:0.11,sweetY:0.052,
  haloX:0.078,haloY:0.086
};
export function batZoneHalfY(lx){
  const g=BAT_ZONE_GEOM;
  if(lx<=g.taperStart)return g.handleY;
  if(lx>=g.barrelStart)return g.barrelY;
  const u=(lx-g.taperStart)/(g.barrelStart-g.taperStart),s=u*u*(3-2*u);
  return g.handleY+(g.barrelY-g.handleY)*s;
}
export function batShapeContact(sw,crossPoint,crossClock,{haloScale=1,timingWindow=.128,touchAssist=false,f=.5}={}){
  if(!sw||!crossPoint||timingWindow<=0)return null;
  const peakClock=sw.start+.1075/(sw.pace||1.18);
  const timingErr=peakClock-crossClock; // <0 early swing, >0 late swing
  if(Math.abs(timingErr)>timingWindow)return null;
  const g=BAT_ZONE_GEOM,side=sw.side||1;
  const lx=(crossPoint.x-sw.aim.x)*side,ly=crossPoint.y-sw.aim.y;
  const padY=touchAssist?.011:0;
  const clampedX=clamp(lx,g.handleX,g.tipX);
  const halfY=batZoneHalfY(clampedX)+padY;
  let zoneKind=null,t=.76,edge=.5;
  const timingRatio=Math.abs(timingErr)/timingWindow;
  if(lx>=g.sweetMinX&&lx<=g.sweetMaxX&&Math.abs(ly)<=g.sweetY+padY&&timingRatio<=.50){
    zoneKind='sweet';
    t=clamp(.76+lx*.85,.65,.87);
    edge=clamp(.05+.17*(Math.abs(ly)/(g.sweetY+padY))+.15*(timingRatio/.50),.04,.26);
  }else if(lx>=g.handleX&&lx<=g.tipX&&Math.abs(ly)<=halfY){
    zoneKind='body';
    t=clamp(.76+lx/.84,.20,.99);
    edge=clamp(.18+.30*(Math.abs(ly)/halfY)+.26*timingRatio,.14,.56);
  }else if(haloScale>0){
    const effX=g.haloX*haloScale,effY=g.haloY*haloScale;
    const dxOut=Math.abs(lx-clampedX),dyOut=Math.max(0,Math.abs(ly)-halfY);
    const u=Math.hypot(dxOut/effX,dyOut/effY);
    if(u>1)return null;
    zoneKind='halo';
    t=clamp(.76+clampedX/.84,.14,.99);
    edge=clamp(.64+.32*u+.10*timingRatio,.64,.96);
  }else return null;
  const spread=zoneKind==='halo'?.84:zoneKind==='body'?.58:.42;
  const sprayYaw=clamp(side*(timingErr/timingWindow)*spread,-.92,.92);
  const ny=clamp(.16+(ly/Math.max(.055,halfY))*(zoneKind==='halo'?.42:.30),-.44,.66);
  const normal=unit(v(Math.sin(sprayYaw),ny,-Math.cos(sprayYaw)));
  const batSpeed=(19.8+9.2*sweetSpot(t))*(sw.pace||1.18)*(zoneKind==='halo'?.78:zoneKind==='body'?.95:1.04);
  const velocity=scale(unit(v(Math.sin(sprayYaw*.65),.09,-Math.cos(sprayYaw*.65))),batSpeed);
  const axis=unit(v(side*Math.cos(sprayYaw*.45),.05,Math.sin(sprayYaw*.45)));
  return {p:{...crossPoint},normal,velocity,t,f,axis,edge,assisted:zoneKind!=='sweet',timed:timingRatio>.26,batZone:zoneKind,timingMs:Math.round(timingErr*1000)};
}
export function impact(ball,contact,gain=1,power=1,grade=55,vrBat=false){
  const raw=length(contact.velocity), speed=calibratedSpeed(raw,gain,1,grade,false,vrBat);
  const bat=scale(unit(contact.velocity),speed);
  let n=contact.normal;
  if(contact.assisted&&contact.axis){
    // The edge of the enlarged envelope is not a physical contact normal.
    // On a forward swing across the plate, bias it toward the incoming ball
    // so a near miss does not systematically deflect behind the batter.
    const across=clamp((Math.abs(contact.axis.x)-.32)/.55,0,1);
    const forward=clamp((-bat.z-.6)/3,0,1);
    n=unit(mix(n,unit(sub(bat,ball.vel)),.56*across*forward));
  }
  const incoming=sub(ball.vel,bat), approaching=-dot(incoming,n);
  if(approaching<=0.08) return null;
  const sweet=sweetSpot(contact.t)*(1-.28*(contact.edge||0)), drive=clamp(power,.45,2);
  const e=clamp((0.36+0.18*sweet)*Math.sqrt(drive),.23,.66);
  const effectiveMass=(0.31+0.64*sweet)*drive;
  const normalImpulse=(1+e)*approaching/(1+0.145/effectiveMass);
  const tangent=add(incoming,scale(n,approaching));
  const slip=length(tangent);
  const friction=slip>0 ? Math.min(0.16,normalImpulse*0.16/slip) : 0;
  let outgoing=sub(add(ball.vel,scale(n,normalImpulse)),scale(tangent,friction));
  if(contact.assisted)outgoing=scale(outgoing,.96-.14*contact.edge);
  const maxExit=53.4; // ~192.2 km/h (119.4 mph MLB Statcast max exit velocity)
  if(length(outgoing)>maxExit) outgoing=scale(unit(outgoing),maxExit);
  const spin=add(scale(ball.spin,0.14),scale(v(n.y*tangent.z-n.z*tangent.y,n.z*tangent.x-n.x*tangent.z,n.x*tangent.y-n.y*tangent.x),-friction*2.5/RADIUS));
  return {ball:makeBall(add(contact.p,scale(n,0.003)),outgoing,spin),sweet,raw,speed,
    impulse:normalImpulse,square:approaching/Math.hypot(approaching,slip),
    exit:length(outgoing),angle:Math.atan2(outgoing.y,Math.hypot(outgoing.x,outgoing.z))*deg,barrel:contact.t,assisted:!!contact.assisted,edge:contact.edge||0,batZone:contact.batZone||null};
}
export function swingPose(time,aim,side=1,pace=1){
  const t=clamp((time*pace-0.020)/0.175,0,1), e=t*t*(3-2*t);
  const theta=1.56-3.26*e, lift=0.125*(e-0.50);
  const grip=v(aim.x-side*0.64,aim.y-0.048+lift,aim.z+0.19*(1-2*e));
  const axis=unit(v(side*Math.cos(theta),0.046+0.10*(e-0.50),Math.sin(theta)));
  return {grip,tip:add(grip,scale(axis,0.84))};
}
// Keep the load beside the rear shoulder. Both hands follow the physical contact arc.
export function battingStance(side){
  const grip=v(-.355*side,1.225,.255),axis=unit(v(.32*side,.92,.11));
  return {grip,tip:add(grip,scale(axis,.84))};
}
export function screenSwingPose(time,aim,side,pace){
  const pose=swingPose(time,aim,side,pace),u=clamp(time*pace/.068,0,1);
  if(u===1)return pose;
  return interpolateBat(battingStance(side),pose,u*u*(3-2*u));
}
// The rendered swing shares the contact segment with collision detection.
// Only the finish is animated separately, so a returning bat never hits twice.
export function batterMotion(time,aim,side,pace){
  const t=time*pace;
  if(t<0||t>=.63)return null;
  if(t<=.195)return {pose:screenSwingPose(time,aim,side,pace),phase:t/.195*.69,trail:true};
  const ease=x=>x*x*(3-2*x);
  const grip=v(-.612*side,1.356,-.566),axis=unit(v(-.77*side,.60,.16));
  const finish={grip,tip:add(grip,scale(axis,.84))};
  if(t<.34){
    const u=ease((t-.195)/.145);
    return {pose:interpolateBat(swingPose(.195,aim,side),finish,u),phase:.69+u*.16,trail:t<.255};
  }
  const u=ease((t-.34)/.29);
  return {pose:interpolateBat(finish,battingStance(side),u),phase:.85+u*.15,trail:false};
}
export function interpolateBat(a,b,f){
  // A rigid barrel travels on an arc. Interpolating its endpoints
  // independently shortens it whenever an XR frame contains a fast turn.
  const grip=mix(a.grip,b.grip,f),prev=sub(a.tip,a.grip),next=sub(b.tip,b.grip);
  const r=length(prev),s=length(next),cosine=clamp(dot(prev,next)/(r*s||1),-1,1);
  let dir;
  if(cosine<.99995&&cosine>-.99995){
    const angle=Math.acos(cosine);
    dir=unit(add(scale(prev,Math.sin((1-f)*angle)),scale(next,Math.sin(f*angle))));
  }else dir=cosine<0?(f<.5?unit(prev):unit(next)):unit(mix(prev,next,f));
  return {grip,tip:add(grip,scale(dir,r+(s-r)*f))};
}
export const fieldingSpots=[[-23,-25],[-13,-37],[13,-38],[21,-23],[-58,-70],[0,-90],[57,-70],[0,-18.44],[0,.95]];
export function fieldAlignment(positions){
  return fieldingSpots.map(([x,z],id)=>{
    const spot=positions?.[id],px=Array.isArray(spot)?spot[0]:spot?.x,pz=Array.isArray(spot)?spot[1]:spot?.z;
    return Number.isFinite(px)&&Number.isFinite(pz)?v(px,Number.isFinite(spot.y)?spot.y:0,pz):v(x,0,z);
  });
}
export function inFair(p){return -p.z>=Math.abs(p.x)-.022;}
// The fielding forecast runs this same integrator on a copy. The game steps
// the pitched baseball itself from contact until a catch or dead ball.
export function createBattedFlight(b,wallDistance,alignment=fieldingSpots){
  const origin=makeBall(b.p,b.vel,b.spin),path=[{t:0,p:{...b.p}}];
  const starts=fieldAlignment(alignment);
  let peak=b.p.y,land=null,landTime=0,wallHit=false,fairSet=null,outcome=null;
  function result(kind,extra={}){
    const position=land||b.p;
    outcome={kind,land:{...position},time:land?landTime:b.time,peak,path,
      distance:Math.hypot(position.x,position.z),wallHit,...extra};
    return outcome;
  }
  function reachable(air){
    let best=-1,margin=-Infinity;
    for(let id=0;id<starts.length;id++){
      const start=starts[id],outfield=id>=4&&id<=6;
      const reaction=id===7?.33:id===8?.39:outfield?.36:.21;
      const elapsed=Math.max(0,b.time-reaction),speed=outfield?7.55:id===8?5.5:6.75;
      // Accelerate out of the ready stance first. A ball at the defender can
      // still be caught before the first running step, at a reachable height.
      const reach=(air?.65:.58)+speed*(elapsed-.24*(1-Math.exp(-elapsed/.24)));
      const room=reach-Math.hypot(b.p.x-start.x,b.p.z-start.z);
      if(room>=0&&room>margin){margin=room;best=id;}
    }
    return best;
  }
  function rebound(){
    const angle=Math.atan2(b.p.x,-b.p.z),r=Math.hypot(b.p.x,b.p.z),fence=wallDistance(angle);
    if(!inFair(b.p)||r<fence)return false;
    if(!land&&!wallHit&&b.p.y>2.65+RADIUS)return true;
    const nx=b.p.x/r,nz=b.p.z/r,d=b.vel.x*nx+b.vel.z*nz;
    if(d>0){
      b.vel.x-=1.37*d*nx;b.vel.z-=1.37*d*nz;b.vel.y*=.74;
      b.p.x=(fence-.045)*nx;b.p.z=(fence-.045)*nz;wallHit=true;
    }
    return false;
  }
  function step(dt){
    if(outcome||dt<=0)return outcome;
    const previous={...b.p},start=b.time;
    if(!land)advance(b,dt);
    else{ b.time+=dt;b.p.x+=b.vel.x*dt;b.p.z+=b.vel.z*dt; }
    const crossing=foulWallCrossing(previous,b.p);
    if(crossing!==null){
      b.p=mix(previous,b.p,crossing);
      if(fairSet!==true){
        b.time=start+dt*crossing;peak=Math.max(peak,b.p.y);
        path.push({t:b.time,p:{...b.p}});
        return result('foul',{stands:true,decisionTime:b.time});
      }
      // A ball already ruled fair can be picked up against the padding.
      b.vel.x=0;b.vel.z=0;
    }
    if(!land){
      peak=Math.max(peak,b.p.y);
      if(b.p.y<=RADIUS&&b.vel.y<=0){
        b.p.y=RADIUS;land={...b.p};landTime=b.time;
        b.vel.x*=.63;b.vel.z*=.63;b.vel.y=0;
        if(b.p.z<=-19.4)fairSet=inFair(b.p);
      }
    }else{
      const drag=Math.exp(-.55*dt);b.vel.x*=drag;b.vel.z*=drag;
      const crossing=atPlane(previous,b.p,-19.4);
      if(fairSet===null&&crossing)fairSet=inFair(crossing);
    }
    if(rebound()){
      path.push({t:b.time,p:{...b.p}});
      return result('home',{wall:true,distance:projectCarry(origin)});
    }
    path.push({t:b.time,p:{...b.p}});
    if(fairSet===false)return result('foul',{decisionTime:b.time});
    const air=!land;
    if(air&&(wallHit||b.p.y<.22||b.p.y>2.47||b.time<.16))return null;
    const id=reachable(air);
    if(id<0){
      if(!air&&fairSet===null&&!inFair(b.p)&&Math.hypot(b.vel.x,b.vel.z)<.25)
        return result('foul',{decisionTime:b.time});
      return null;
    }
    if(!air&&fairSet===null&&!inFair(b.p))return result('foul',{decisionTime:b.time});
    return result(air?'fly':'rolling',{fielder:id,pickup:{...b.p},pickupTime:b.time,
      distance:air?Math.hypot(b.p.x,b.p.z):Math.hypot(land.x,land.z)});
  }
  return {step};
}
export function analyzeFlight(ball,wallDistance,alignment=fieldingSpots){
  const forecast=createBattedFlight(makeBall(ball.p,ball.vel,ball.spin),wallDistance,alignment);
  let outcome;
  // Offline play analysis retains the 90 Hz sampling of the fielding tools.
  do{outcome=forecast.step(1/90);}while(!outcome);
  return outcome;
}
function projectCarry(ball){
  const s=makeBall(ball.p,ball.vel,ball.spin);
  for(let i=0;i<1100&&s.p.y>RADIUS;i++)advance(s,1/90);
  return Math.hypot(s.p.x,s.p.z);
}

