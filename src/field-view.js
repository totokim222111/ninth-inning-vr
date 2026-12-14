import * as T from 'three';
import {clamp} from './physics.js';
import {bags,bagHeightAt,defenderAt,runnerAt} from './field-play.js';
import {runnerLeadPosition,sampleRunningTrack} from './running-game.js';

const tmp=new T.Vector3(),held=new T.Vector3();
const byId=(team,id)=>id===7?team.pitcher:id===8?team.catcher:team.fielders[id];
const moundHeight=(p)=>.255*clamp(1-Math.max(0,Math.hypot(p.x,p.z+18.44)-.8)/2.35,0,1);
function face(actor,point,target){
  const dx=target.x-point.x,dz=target.z-point.z;
  if(Math.hypot(dx,dz)>.035)actor.root.rotation.y=Math.atan2(dx,dz);
}
function place(actor,p,id){
  actor.root.position.set(p.x,id===7?moundHeight(p):0,p.z);
}
function applyDefense(actor,m,id,liveBall){
  place(actor,m.p,id);
  if(Number.isFinite(m.yaw))actor.root.rotation.y=m.yaw;else face(actor,m.p,m.action==='ready'&&liveBall?liveBall:m.target);
  const watch=liveBall&&(m.action==='ready'||m.action==='charge')?liveBall:m.target;
  actor.fieldPose(m.action,m.phase,tmp.copy(watch),
    m.action==='stretch'?Math.max(0,bagHeightAt(m.p.x,m.p.z)-.012):0);
}
function runningDefense(play,id,t){
  const track=play.fielders.find(f=>f.id===id);if(!track)return null;
  if(play.kind==='steal'&&id===8&&t<(play.pitchCatchTime||0)-.15)return null;
  const player=sampleRunningTrack(track.frames,t),p={x:player.x,y:0,z:player.z};
  const ball=sampleRunningTrack(play.ball,t),to=track.target||ball;
  const catchPoint=sampleRunningTrack(play.ball,play.catchTime);
  const tagPoint=sampleRunningTrack(play.ball,play.tagTime);
  if(id===play.receiver){
    if(t>=play.catchTime){
      const contact=play.tagTime,begin=Math.max(play.catchTime,contact-.33);
      if(t>=begin)return {p,action:'tag',phase:.70*clamp((t-begin)/(contact-begin||1),0,1),target:tagPoint};
      return {p,action:'receive',phase:.75,target:catchPoint};
    }
    if(t>=play.catchTime-.48)return {p,action:'receive',phase:.70*clamp((t-play.catchTime+.48)/.48,0,1),target:catchPoint};
    const next=track.frames.find(k=>k.t>t);
    const running=player.pose==='run'&&next&&Math.hypot(next.x-p.x,next.z-p.z)>.1;
    return {p,action:running?'charge':'ready',phase:(t*(running?2.5:.6))%1,target:running?next:to};
  }
  if(id===play.thrower){
    const start=play.kind==='pickoff'?0:play.pitchCatchTime;
    if(t<start+.13&&play.kind==='steal')return {p,action:'receive',phase:.75,target:play.ball[0]};
    const throwing=play.releaseTime-Math.min(.32,play.releaseTime-start);
    if(t<throwing)return {p,action:'transfer',phase:clamp((t-start)/(throwing-start||1),0,1),target:to};
    const phase=clamp((t-throwing)*.66/(play.releaseTime-throwing||1),0,1);
    return {p,action:phase<1?'throw':'ready',phase,target:to};
  }
  return null;
}
export function defenseView(s,id,actor,now,poseDue){
  let m;
  if(id===7&&s.phase==='flight'&&s.field?.primary!==7&&s.fieldTime<.68&&s.armTime>=0)return false;
  if(s.running&&!(s.phase==='result'&&s.recovery))m=runningDefense(s.running,id,s.runTime);
  if(!m&&s.recovery){
    if(id<7||s.recovery.t<s.recovery.arrivals[id]||s.phase==='result'||s.phase==='final')
      m=defenderAt(s.recovery,id,s.recovery.t);
  }else if(!m&&s.field)m=defenderAt(s.field,id,s.fieldTime);
  if(m){
    const ball=s.ball?.p,watch=ball&&Math.hypot(ball.x-m.p.x,ball.z-m.p.z)>.7?ball:null;
    if(poseDue||!['ready','charge'].includes(m.action))applyDefense(actor,m,id,watch);
    else{place(actor,m.p,id);face(actor,m.p,m.action==='ready'&&watch?watch:m.target);}
    return true;
  }
  if(id<7){
    const p=s.alignment?.[id];if(p){place(actor,p,id);face(actor,p,s.phase==='flight'?s.ball.p:bags[3]);}
    if(poseDue)actor.fieldPose('ready',(now*.55+id*.13)%1,s.phase==='flight'?s.ball.p:null);
    return true;
  }
  return false;
}
export function runnerView(s,from,actor,now){
  let m;
  const r=s.field?.runners.find(x=>x.from===from);
  if(r)m=runnerAt(r,s.fieldTime);
  if(!m&&s.running){
    const track=s.running.runners.find(x=>x.from===from);
    if(track){
      const t=s.runTime,k=sampleRunningTrack(track.frames,t);
      const target=s.running.kind==='pickoff'&&s.running.result!=='balk'?bags[from]:bags[Math.min(3,track.to)];
      const slide=track.frames.find(f=>f.pose==='slide'||f.pose==='dive');
      const sliding=slide&&t>=slide.t&&t<Math.max(s.running.touchTime,s.running.tagTime)+.30;
      const action=sliding?s.running.kind==='pickoff'?'dive':'slide':['run','advance'].includes(k.pose)?'sprint':k.pose==='return'?'return':k.pose==='lead'?'lead':'stand';
      const next=track.frames.find(f=>f.t>t&&Math.hypot(f.x-k.x,f.z-k.z)>.04);
      m={p:k,target:next||target,action,phase:sliding?clamp((t-slide.t)/Math.max(.18,s.running.touchTime-slide.t),0,1):(now*2.4)%1,
        visible:!(k.pose==='out'&&t>s.running.decisionTime+.4)&&!(track.to===3&&t>track.frames.at(-1).t+.15)};
    }
  }
  if(!m&&s.animation)return null;
  if(!m&&from>=0&&(s.field?s.field.oldBases:s.g?.bases)?.[from]){
    const p=runnerLeadPosition(from,s.leads?.[from]||0);
    m={p,target:bags[Math.min(3,from+1)],action:'lead',phase:(now*.70+from*.27)%1,visible:true};
  }
  if(!m)return false;
  actor.root.visible=m.visible;
  if(m.visible){
    actor.root.position.set(m.p.x,0,m.p.z);face(actor,m.p,m.target);actor.runnerPose(m.action,m.phase);
    if(m.action==='slide'||m.action==='dive'){
      const tip=actor.runnerTouchWorld(tmp);
      const lead=s.running?(m.action==='dive'?.62:.27):0,weight=clamp(m.phase*1.35,0,1);
      const dx=m.p.x-tip.x+Math.sin(actor.root.rotation.y)*lead,dz=m.p.z-tip.z+Math.cos(actor.root.rotation.y)*lead;
      actor.root.position.x+=dx*weight;actor.root.position.z+=dz*weight;
      const support=bagHeightAt(tip.x+dx*weight,tip.z+dz*weight);
      actor.root.position.y=Math.max(0,support-tip.y)*weight;
    }
  }
  return true;
}
export function attachFieldBall(mesh,s,team,trackedHand=null){
  const sample=s.fieldBall,reset=s.phase==='result'||s.phase==='final'?s.recovery:null,play=reset||s.field;
  if(play&&sample){
    if(sample.owner!=null){
      const a=byId(team,sample.owner);
      mesh.position.copy(sample.hand==='right'?a.rightHandWorld(held):a.glovePocketWorld(held));
    }else if(sample.pass){
      const pass=sample.pass;
      if(!pass.releaseOffset){
        const a=byId(team,pass.from),m=defenderAt(play,pass.from,pass.start);
        applyDefense(a,{...m,action:'throw',phase:.66,target:pass.b},pass.from);
        pass.releaseOffset=a.rightHandWorld(held).clone().sub(pass.a);
        applyDefense(a,defenderAt(play,pass.from,reset?reset.t:s.fieldTime),pass.from);
      }
      mesh.position.addScaledVector(pass.releaseOffset,1-sample.u);
    }
  }else if(s.running&&s.phase==='running'){
    const r=s.running,t=s.runTime;
    if(t<r.releaseTime){
      const a=byId(team,r.thrower);
      if(t>r.releaseTime-.24||r.kind==='pickoff')mesh.position.copy(r.kind==='pickoff'&&trackedHand?trackedHand:a.rightHandWorld(held));
    }else if(t>=r.catchTime)mesh.position.copy(byId(team,r.receiver).glovePocketWorld(held));
    else if(r.to!==3||r.kind==='pickoff'){
      const a=byId(team,r.thrower);
      if(!r.releaseOffset){
        const m=runningDefense(r,r.thrower,r.releaseTime);
        if(m){
          applyDefense(a,{...m,action:'throw',phase:.66},r.thrower);
          const release=r.kind==='pickoff'&&trackedHand?trackedHand:a.rightHandWorld(held);
          r.releaseOffset=release.clone().sub(sampleRunningTrack(r.ball,r.releaseTime));
          applyDefense(a,runningDefense(r,r.thrower,t),r.thrower);
        }
      }
      if(r.releaseOffset)mesh.position.addScaledVector(r.releaseOffset,1-clamp((t-r.releaseTime)/(r.catchTime-r.releaseTime),0,1));
    }
  }
}
