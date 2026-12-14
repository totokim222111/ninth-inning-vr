import {v,mix,clamp,inFair,fieldAlignment} from './physics.js';

export const bags=[v(19.4,0,-19.4),v(0,0,-38.8),v(-19.4,0,-19.4),v()];
// The three raised tiers of the rotated bags, as modelled in park.js.
export function bagHeightAt(x,z){
  for(let i=0;i<3;i++){
    const d=(Math.abs(x-bags[i].x)+Math.abs(z-bags[i].z))*Math.SQRT2;
    if(d<=.345)return .124;if(d<=.414)return .112;if(d<=.452)return .0765;
  }
  return 0;
}
const home=bags[3],baseLength=Math.hypot(19.4,19.4);
export const positions=['3루수','유격수','2루수','1루수','좌익수','중견수','우익수','투수','포수'];
export const baseName=i=>i===3?'홈':(i+1)+'루';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const asPos=p=>v(p.x,p.y||0,p.z);
const bag=i=>i<0?home:bags[i];
function between(a,b,metres){return mix(a,b,Math.min(1,metres/(distance(a,b)||1)));}
export function diamondPoint(fraction){
  if(fraction>=3)return asPos(home);
  const n=Math.max(-1,Math.floor(fraction));return mix(bag(n),bag(n+1),fraction-n);
}
function bracket(frames,t){
  let lo=0,hi=frames.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(frames[mid].t<t)lo=mid+1;else hi=mid;}
  return lo;
}
export function sampleFrames(frames,t){
  const i=bracket(frames,t),a=frames[Math.max(0,i-1)],b=frames[i];
  return mix(a.p,b.p,clamp((t-a.t)/(b.t-a.t||1),0,1));
}
const onField=(p)=>v(p.x,0,p.z);
const fieldTrack=(p,speed)=>({route:[{t:0,p:onField(p)}],actions:[],speed});
function runTo(track,p,start,deadline=Infinity){
  const last=track.route.at(-1),finish=Math.max(last.t,start),d=distance(last.p,p);
  if(d<.03)return last.t;
  if(finish>last.t)track.route.push({t:finish,p:last.p});
  // The ball interception predictor already allowed for the first step.
  const t=Math.min(deadline,finish+d/track.speed+.12);
  track.route.push({t:Math.max(finish+.001,t),p:onField(p)});return t;
}
function action(track,name,start,end,target,contact){
  track.actions.push({name,start,end,target,contact});
}
export function defenderAt(play,id,t){
  const track=play.defense[id],i=bracket(track.route,t),end=track.route[i],prev=track.route[Math.max(0,i-1)];
  const p=sampleFrames(track.route,t),moving=t>prev.t&&t<=end.t&&distance(prev.p,end.p)>.02;
  let pose=moving?'charge':'ready',phase=(t*(moving?2.5:.58)+id*.193)%1;
  let target=moving?end.p:play.focus,yaw,priorAction=null;
  for(const a of track.actions){
    if(t<a.start)continue;
    if(t>a.end){priorAction=a;continue;}
    pose=a.name;target=a.target;
    if(a.contact!==undefined){
      phase=t<=a.contact?.70*clamp((t-a.start)/(a.contact-a.start||1),0,1):
        .70+.30*clamp((t-a.contact)/(a.end-a.contact||1),0,1);
    }else phase=clamp((t-a.start)/(a.end-a.start||1),0,1);
    if(a.name==='transfer'&&priorAction){
      const previous=priorAction.target,from=Math.atan2(previous.x-p.x,previous.z-p.z),to=Math.atan2(target.x-p.x,target.z-p.z);
      const turn=Math.atan2(Math.sin(to-from),Math.cos(to-from)),u=phase*phase*(3-2*phase);
      yaw=from+turn*u;
    }
    priorAction=a;
  }
  return {p,action:pose,phase,target,yaw};
}
export function defensePositions(play,t){
  return play.defense.map(track=>sampleFrames(track.route,t));
}
// Keep returning from the actual last positions even when the next hitter is called.
export function resetDefense(from,alignment,owner=null,returnToMound=true){
  const defense=from.map((p,id)=>fieldTrack(p,id===8?5.3:6.4));
  const departures=from.map(()=>0);
  let pass=null;
  if(returnToMound&&owner!=null&&owner!==7){
    const a=between(from[owner],from[7],.38),b=between(from[7],from[owner],.23);
    a.y=1.55;b.y=1.28;
    const start=.56,end=start+Math.max(.16,distance(a,b)/26);
    pass={from:owner,to:7,a,b,start,end,handoff:.23};
    action(defense[owner],'transfer',.08,.32,b);
    action(defense[owner],'throw',.32,start+.12,b);
    action(defense[7],'receive',Math.max(.15,end-.36),end+.13,b,end);
    departures[owner]=start+.13;departures[7]=end+.14;
  }
  const arrivals=defense.map((track,id)=>runTo(track,alignment[id],departures[id]));
  return {defense,focus:home,arrivals,owner,pass,end:Math.max(pass?.end||0,...arrivals)};
}
function progressAt(r,t){
  const i=bracket(r.frames,t),a=r.frames[Math.max(0,i-1)],b=r.frames[i];
  return a.at+(b.at-a.at)*clamp((t-a.t)/(b.t-a.t||1),0,1);
}
export function runnerAt(r,t){
  const stopped=r.out?.time??Infinity,clock=Math.min(stopped,t);
  const at=progressAt(r,clock),p=diamondPoint(at),i=bracket(r.frames,clock);
  const a=r.frames[Math.max(0,i-1)],b=r.frames[i],moving=clock<=b.t&&Math.abs(b.at-a.at)>.0001&&clock>a.t;
  const reverse=b.at<a.at,toward=moving?(reverse?Math.ceil(at)-1:Math.floor(at)+1):Math.min(r.from+1,3);
  const target=bag(clamp(toward,-1,3));
  const sliding=r.slideAt!=null&&t>=r.slideAt-.43&&t<r.slideAt+.34;
  return {p,target,action:sliding?'slide':moving?(reverse?'return':'sprint'):r.from===-1?'stand':'lead',
    phase:sliding?clamp((t-r.slideAt+.43)/.51,0,1):(t*2.5+r.from*.17+1)%1,
    visible:!(r.out&&t>r.out.time+.42)&&!(r.dest===3&&t>r.arrival+.22)};
}
function runnersFor(f,g,options,earliest){
  const fly=f.kind==='fly',hr=f.kind==='home',fielded=f.pickupTime??f.time;
  const rolled=f.kind==='rolling',depth=Math.hypot((f.pickup||f.land).x,(f.pickup||f.land).z);
  const outfield=f.fielder>=4&&f.fielder<=6;
  const tracks=[];let free=3;
  for(let from=2;from>=-1;from--){
    if(from>=0&&!g.bases[from])continue;
    const lead=from<0?0:(options.leads?.[from]||0)/baseLength;
    const initial=from+lead,frames=[{t:0,at:initial}];
    const r={from,dest:from,frames,touches:{},arrival:0,out:null};
    tracks.push(r);
    if(fly&&from===-1){
      const distanceOut=Math.min(.85,fielded*.19);
      frames.push({t:fielded,at:from+distanceOut});continue;
    }
    const force=from===-1||(!fly&&g.bases.slice(0,from+1).every(Boolean));
    const tags=fly&&g.outs<2;
    let read=from===-1?.23:g.outs===2?.04:.15;
    if(rolled&&outfield&&from>=0&&!force&&f.peak>5)read=Math.min(.85,fielded*.27);
    if(tags){
      // Tag-up read: take a secondary, return to the original bag, then break on the catch.
      const secondary=from+Math.min(.20,lead+.040),readAt=Math.min(.43,fielded*.38);
      frames.push({t:readAt,at:secondary});
      const back=Math.max(readAt+(secondary-from)*baseLength/6.8,fielded-.10);
      frames.push({t:back,at:from});r.retouch=back;
      read=Math.max(fielded+.08,back+.08);
    }
    const playerRun=from===-1&&!hr&&Number.isFinite(options.firstBaseTime);
    const firstLeg=playerRun?clamp(options.firstBaseTime-.23,3.4,4.5):from===-1?4.00:3.59;
    const turn=playerRun?3.52*firstLeg/4:3.52;
    const initialAt=tags?from:initial;
    frames.push({t:Math.max(read,frames.at(-1).t),at:initialAt});
    let t=frames.at(-1).t;
    for(let to=from+1;to<=free;to++){
      const travel=to===from+1?firstLeg*(1-(initialAt-from)):turn;
      const arrival=t+travel;
      let take=hr||(force&&!fly&&to===from+1);
      if(fly&&g.outs===2)take=to===from+1;
      if(!take&&tags&&to===from+1){
        const minDepth=to===3?48:to===2?67:87;
        take=depth>minDepth&&arrival<earliest(to)+.31;
      }else if(!take&&!fly){
        const extra=to>from+1;
        const minDepth=extra&&from===-1?(to===1?46:80):to===3?31:23;
        take=depth>minDepth&&arrival<earliest(to)+(g.outs===2?.32:.13);
        if(to>from+2&&from>=0&&depth<67)take=false;
      }
      if(!take)break;
      t=arrival;frames.push({t,at:to});r.touches[to]=t;r.dest=to;r.arrival=t;
    }
    if(r.dest<3)free=Math.min(free,r.dest-1);
  }
  return tracks;
}
export function planFieldPlay(f,g,options={}){
  const starts=fieldAlignment(options.starts);
  const defense=starts.map((p,id)=>fieldTrack(p,id>=4&&id<=6?7.55:id===8?5.5:6.75));
  const focus=f.pickup||f.path.at(-1).p;
  const candidates=f.kind==='home'?[4,5,6]:starts.map((_,id)=>id);
  candidates.sort((a,b)=>distance(starts[a],focus)-distance(starts[b],focus));
  const primary=f.fielder??candidates[0];
  const fielded=f.pickupTime??f.decisionTime??f.time,fly=f.kind==='fly',hr=f.kind==='home';
  const plays=[],events=[],outs=[],sends=[];
  const play={defense,focus,primary,fielded,events,sends,outs,plays,flight:f,oldBases:g.bases.slice(),oldOuts:g.outs};
  // A foul or a ball clearing the wall still gets a visible first step, chase and stop.
  if(f.fielder===undefined){
    const chase=onField(focus);
    chase.z=Math.min(chase.z,10);
    const sideline=Math.max(12,-chase.z+12);chase.x=clamp(chase.x,-sideline,sideline);
    for(const [rank,id] of candidates.slice(0,2).entries()){
      const start=starts[id],reaction=.19+rank*.12;
      const metres=Math.min(Math.max(0,distance(start,chase)-(hr?2.8:1)-rank*6),
        Math.max(0,fielded+.35-reaction)*defense[id].speed);
      runTo(defense[id],between(start,chase,metres),reaction);
      if(hr)runTo(defense[id],start,fielded+.35);
    }
  }
  if(f.kind==='foul'){
    const dead=f.decisionTime??f.time;
    play.end=dead;events.push({t:dead,title:'파울',detail:f.stands?'관중석 파울':'파울 지역'});
    play.runners=g.bases.flatMap((on,from)=>{
      if(!on)return [];
      const at=from+(options.leads?.[from]||0)/baseLength;
      return [{from,dest:from,touches:{},arrival:0,frames:[{t:0,at},{t:play.end,at:at+.04},{t:play.end+.85,at:from}]}];
    });
    return play;
  }
  const outfield=primary>=4&&primary<=6,puller=focus.x<0;
  const coverage=[primary===3?7:3,primary===1?2:primary===2?1:puller?2:1,primary===0?1:0,primary===8?7:8];
  // On a ball fielded by the third baseman, different middle infielders cover second and third.
  if(coverage[1]===coverage[2])coverage[1]=coverage[1]===1?2:1;
  const transfer=outfield?.64:fly?.39:.48;
  let owner=primary,pos=focus,heldAt=fielded;
  function event(t,title,detail='',sound){events.push({t,title,detail,sound});}
  // Lead a cutoff to a glove position he can reach by the time the throw arrives.
  const relays=new Map();
  function cutoffTo(base){
    if(relays.has(base))return relays.get(base);
    const target=bags[base],ideal=onField(mix(focus,target,.5)),direct=distance(focus,target);
    let best=null;
    for(const id of [1,2]){
      if(id===coverage[base]||base===3&&id===coverage[2])continue;
      const start=starts[id],speed=defense[id].speed;
      let lo=0,hi=distance(start,ideal);
      for(let i=0;i<10;i++){
        const m=(lo+hi)*.5,point=between(start,ideal,m);
        const receive=fielded+transfer+distance(focus,point)/34.2;
        if(.19+.12+m/speed<=receive)lo=m;else hi=m;
      }
      const point=onField(between(start,ideal,lo)),leg=distance(focus,point),next=distance(point,target);
      if(leg>=direct-4||next>=direct-4)continue;
      const duration=leg/34.2+.35+next/31.7;
      if(!best||duration<best.duration)best={id,point,duration};
    }
    relays.set(base,best);return best;
  }
  function race(to,from=pos,time=heldAt,thrower=owner,first=true){
    const receiver=coverage[to],d=distance(from,bags[to]);
    const carry=time+.14+d/6.2;
    if(receiver===thrower)return carry;
    const cutoff=first&&outfield&&d>54?cutoffTo(to):null;
    const flight=cutoff?.duration??d/(first&&outfield?34.2:31.7);
    const cover=.19+to*.035+.12+distance(starts[receiver],bags[to])/defense[receiver].speed;
    const thrown=Math.max(cover,time+(first?transfer:.35)+flight);
    return d<=4.2?Math.min(thrown,carry):thrown;
  }
  const runners=runnersFor(f,g,options,to=>race(to));
  play.runners=runners;
  const batter=runners.find(r=>r.from===-1);
  const retired=(r,time,base,method)=>{
    const entry={runner:r.from,time,base,method};r.out=entry;outs.push(entry);
    if(method==='tag')r.slideAt=r.touches[base];
  };
  function positionCoverage(){
    const assigned=new Set([primary]);
    for(const to of [0,1,2,3]){
      const id=coverage[to];if(assigned.has(id))continue;
      runTo(defense[id],bag(to),.19+to*.035);assigned.add(id);
    }
    // Unassigned defenders take an angle behind the ball or the incoming throw.
    for(const [id,track] of defense.entries()){
      if(assigned.has(id))continue;
      const behind=between(focus,starts[id],7.0),backup=id>=4&&id<=6?between(starts[id],behind,Math.min(29,distance(starts[id],behind))):
        between(starts[id],bags[3],Math.min(9,distance(starts[id],bags[3])));
      runTo(track,backup,id===7?.78:.38);
    }
  }
  function send(id,target,point,readyAt,first,relay=false){
    const a=defense[owner],b=defense[id],root=sampleFrames(a.route,readyAt),d=distance(root,point);
    if(id===owner){const arrival=runTo(a,point,readyAt);return {catchTime:arrival,point};}
    const speed=first&&outfield?34.2:31.7,flight=Math.max(.10,d/speed);
    const exchange=first?transfer:.35,cover=b.route.at(-1).t;
    const release=Math.max(readyAt+exchange,cover-flight),caught=release+flight;
    const wind=Math.min(.28,exchange*.61);
    action(a,'transfer',readyAt,release-wind,target);
    action(a,'throw',release-wind,release+wind*(.34/.66),target);
    const source=between(root,point,.45);source.y=Math.max(1.40,root.y+1.63);
    sends.push({from:owner,to:id,start:release,end:caught,handoff:readyAt+.60*(release-wind-readyAt),a:source,b:target,relay});
    action(b,relay?'relay':'stretch',Math.max(.12,caught-.38),caught+.23,target,caught);
    event(release,relay?'중계 송구':positions[owner]+' 송구',positions[owner]+' → '+positions[id]);
    event(caught,relay?'중계 포구':positions[id]+' 포구','', 'catch');
    owner=id;pos=point;heldAt=caught;
    return {catchTime:caught,point:target};
  }
  function throwTo(base){
    const point=bag(base),id=coverage[base],d=distance(pos,point),first=sends.length===0;
    if(id===owner||d<=4.2&&heldAt+.14+d/6.2<=Math.max(defense[id].route.at(-1).t,heldAt+(first?transfer:.35)+d/31.7)){
      const track=defense[owner],depart=heldAt+.10,arrival=runTo(track,point,depart);
      (play.carries??=[]).push({owner,start:heldAt,end:arrival});pos=point;heldAt=arrival;
      event(arrival,positions[owner]+' 베이스 터치',baseName(base));return arrival;
    }
    if(first&&outfield&&d>54){
      const relay=cutoffTo(base);
      if(relay){
        const cut=relay.id,waypoint=relay.point;
        defense[cut].route=[{t:0,p:starts[cut]}];runTo(defense[cut],waypoint,.19);
        const glove={...waypoint,y:1.42};send(cut,glove,waypoint,heldAt,true,true);
      }
    }
    const target=between(point,pos,.25);target.y=1.07;
    return send(id,target,point,heldAt,sends.length===0).catchTime;
  }
  if(!hr){
    positionCoverage();
    const approach=between(focus,starts[primary],.34);
    runTo(defense[primary],approach,.16,fielded);
    action(defense[primary],fly?'fly':'ground',Math.max(0,fielded-.46),fielded+.13,focus,fielded);
    const infieldFly=fly&&g.outs<2&&g.bases[0]&&g.bases[1]&&inFair(focus)&&
      !outfield&&f.peak>7&&distance(starts[primary],focus)<12;
    if(infieldFly)event(Math.max(.16,fielded-.9),'인필드 플라이','타자 아웃 · 주자는 베이스 확인');
    event(fielded,positions[primary]+(fly?' 뜬공 포구':' 땅볼 처리'),'', 'catch');
    if(fly)retired(batter,fielded,-1,'fly');
    function isForce(r,to){
      return !fly&&to===r.from+1&&(r.from===-1||g.bases.slice(0,r.from+1).every(Boolean))&&
        !outs.some(o=>o.runner<r.from);
    }
    function tryPlay(r,base,force,appeal=false){
      const arrival=appeal?r.retouch:r.touches[base],caught=throwTo(base);
      const tag=force||appeal?caught:Math.max(caught+.13,arrival-.08);
      const out=tag<arrival-.00001;
      if(!force&&!appeal){
        const touch=between(bag(base),bag(base-1),.45);touch.y=.36;
        action(defense[owner],'tag',caught,Math.max(caught+.30,tag+.19),touch,tag);
        if(Math.abs(tag-arrival)<.7)r.slideAt=arrival;
      }
      plays.push({base,runner:r.from,out,time:out?tag:Math.max(arrival,caught),arrival,method:appeal?'appeal':force?'force':'tag'});
      event(plays.at(-1).time,baseName(base)+(out?(appeal?' 귀루 아웃':force?' 포스 아웃':' 태그 아웃'):' 세이프'),'',out?'out':null);
      if(out)retired(r,tag,base,appeal?'appeal':force?'force':'tag');
      heldAt=Math.max(heldAt,tag);return out;
    }
    const remaining=()=>g.outs+outs.length<3;
    if(remaining()){
      const candidates=[];
      for(const r of runners){
        if(r.out)continue;
        if(fly&&r.retouch>fielded&&race(r.from)<r.retouch+.18)candidates.push({r,base:r.from,appeal:true,priority:18});
        for(const [k,t] of Object.entries(r.touches)){
          const base=Number(k),force=isForce(r,base),arrival=race(base)+(force?0:.13);
          if(!force&&!(r.dest===base&&t>=arrival-.65))continue;
          if(force&&arrival>t+.25&&(base!==0||outfield||r.dest>0||arrival>t+1.05))continue;
          const turnTwo=force&&base===1&&g.outs<=1&&race(0,bags[1],arrival,coverage[1],false)<(batter.touches[0]||0)+.08;
          const value=(arrival<t?6:0)+(turnTwo?6:0)+(base===3?4:0)+base*.6-(Math.max(0,arrival-t)*2);
          candidates.push({r,base,force,priority:value});
        }
      }
      candidates.sort((a,b)=>b.priority-a.priority);
      const first=candidates[0];
      if(first){
        const out=tryPlay(first.r,first.base,first.force,first.appeal);
        if(out&&remaining()&&!fly&&first.r!==batter&&batter.touches[0]&&race(0,pos,heldAt,owner,false)<batter.touches[0]+.30)
          tryPlay(batter,0,true);
      }else if(outfield&&(!fly||distance(focus,home)>38)){throwTo(1);}
    }
  }else event(f.time,'홈런','담장 너머', 'home');
  const third=outs[g.outs===2?0:g.outs===1?1:2];
  let stop=third?.time??Infinity;
  const nullRuns=third&&(third.method==='force'||third.runner===-1&&third.base<=0);
  let scores=runners.filter(r=>r.dest===3&&!r.out&&r.arrival<stop&&!nullRuns).sort((a,b)=>a.arrival-b.arrival);
  if(!hr&&g.half==='bottom'&&g.inning>=9&&g.home+scores.length>g.away){
    const needed=g.away-g.home+1;
    if(needed>0){scores=scores.slice(0,needed);stop=Math.min(stop,Math.max(scores.at(-1).arrival,batter.touches[0]||0));}
  }
  const bases=[false,false,false],effectiveOuts=outs.filter(o=>o.time<=stop);
  let hitBases=0;
  for(const r of runners){
    const last=r.out&&r.out.time<=stop?null:Math.min(3,Math.floor(progressAt(r,stop)));
    if(last!==null&&last>=0&&last<=2)bases[last]=true;
    if(r===batter)hitBases=hr?4:fly?0:r.out?r.out.base>0?r.out.base:0:Math.max(0,(last??-1)+1);
  }
  // A batter taking first on a play on a preceding forced runner is not credited a hit.
  const choice=!fly&&!hr&&plays.some(p=>p.runner>=0&&p.method==='force'&&p.out)&&!batter.out;
  if(choice)hitBases=0;
  const kind=hr?'home':effectiveOuts.length>1?'doublePlay':fly?'fly':choice?'choice':
    hitBases?['','single','double','triple','home'][hitBases]:'ground';
  for(const r of scores)event(r.arrival,'득점','홈인', 'cheer');
  for(const r of runners)for(const t of Object.values(r.touches)){
    if(t<(r.out?.time??Infinity)&&t<=stop)event(t,'');
  }
  const maxRunner=Math.max(0,...runners.map(r=>r.out?r.out.time:r.frames.at(-1).t));
  const lastBall=Math.max(fielded,heldAt,plays.at(-1)?.time||0);
  play.end=Number.isFinite(stop)?stop:Math.max(lastBall,maxRunner);
  play.events=events.filter(e=>e.t<=play.end+.002).sort((a,b)=>a.t-b.t);
  play.result={kind,completed:true,runs:scores.length,outsMade:effectiveOuts.length,bases,hitBases,
    sacrifice:fly&&g.outs<2&&scores.length>0,rbi:kind==='doublePlay'&&!fly?0:scores.length,
    moves:runners.filter(r=>!r.out&&r.dest!==r.from).map(r=>[r.from,r.dest])};
  return play;
}
export function fieldBallAt(play,t){
  const f=play.flight;
  if(t<play.fielded||f.fielder===undefined){
    return {p:sampleFrames(f.path,Math.min(t,f.path.at(-1).t)),visible:t<f.path.at(-1).t};
  }
  let owner=play.primary,p=f.pickup,prior=play.fielded;
  for(const pass of play.sends){
    if(t<pass.start){
      const carry=play.carries?.some(c=>c.owner===owner&&c.start>=prior&&t>=c.start);
      if(carry)p={...sampleFrames(play.defense[owner].route,t),y:1.02};
      const u=carry?clamp(1-(pass.start-t)/.24,0,1):clamp((t-prior)/(pass.start-prior||1),0,1);
      return {p:mix(p,pass.a,u),owner,hand:t>=pass.handoff?'right':'glove',visible:true};
    }
    if(t<pass.end-1e-8)return thrownBall(pass,t);
    owner=pass.to;p=pass.b;prior=pass.end;
  }
  const held={...sampleFrames(play.defense[owner].route,t),y:1.02};
  return {p:mix(p,held,clamp((t-prior)/.2,0,1)),owner,hand:'glove',visible:true};
}
function thrownBall(pass,t){
  const u=(t-pass.start)/(pass.end-pass.start),p=mix(pass.a,pass.b,u);
  p.y+=4*u*(1-u)*9.81*(pass.end-pass.start)**2/8;
  return {p,pass,u,visible:true};
}
export function resetBallAt(reset,t){
  const pass=reset.pass;
  if(pass&&t>=pass.start&&t<=pass.end)return thrownBall(pass,t);
  const owner=pass&&t>pass.end?7:reset.owner;
  if(owner==null)return null;
  const p=sampleFrames(reset.defense[owner].route,t);p.y=1.14;
  return {p,owner,hand:pass&&t>=pass.handoff&&t<pass.start?'right':'glove',visible:true};
}

