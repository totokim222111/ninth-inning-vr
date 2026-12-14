// The strike-zone diagram, pointer input and current aim share the same transform.
export function courseTransform(w,h,role='pitch'){
  const unit=Math.min(w/1.01,h/1.18),sign=role==='pitch'?-1:1;
  return {
    unit, x:n=>w*.5+n*unit*sign,y:n=>h*.5-(n-.805)*unit,
    pick:(u,v)=>({
      x:(Math.max(0,Math.min(1,u))-.5)*w/unit*sign,
      y:.805+(.5-Math.max(0,Math.min(1,v)))*h/unit,z:-.216,
    }),
  };
}

export function controlState(s,touch){
  const phase=s.phase,pitch=s.role==='pitch';
  const next=s.awaitNext&&s.timer<=0,final=phase==='final';
  const watching=['flight','running','regroup','result'].includes(phase);
  const fast=s.active&&!s.paused&&watching&&!next&&!final;
  const pitchReady=pitch&&phase==='ready';
  let label='',tip='';
  if(final)label=s.round?'6구 다시 도전':s.pro?'구단 복귀':'다음 경기';
  else if(next)label=s.round?'다음 공':pitch?'다음 투구':'다음 타석';
  else if(fast)tip=s.fastForward?'손을 놓으면 정상 속도':touch?'':'F 길게  ·  Space 건너뛰기';
  else if(!watching){
    if(pitchReady){
      label='꾹 눌러 투구';
      tip=touch?'코스판 터치로 조준':'코스판 클릭으로 조준   ·   Space 길게';
    }else if(pitch&&phase==='held'){
      label='놓아서 투구';
    }else if(!pitch){
      if(phase==='lead'&&s.waitForBat){
        label='투구 시작';tip=touch?'준비되면 탭하세요':'준비되면 클릭 또는 Space';
      }else if(phase==='windup'){
        tip=touch?'투수가 공을 놓으면 탭':'투수의 릴리스에 맞춰 준비';
      }else if(phase==='lead'||phase==='pitch'&&!s.deskSwing){
        label=phase==='lead'?'투구 시작':'스윙';
        tip=touch?'드래그로 조준  ·  탭으로 스윙':'마우스로 조준   ·   클릭 또는 Space';
      }
    }
  }
  return {label,tip,fast,watching,pitchReady,showPitches:pitchReady||pitch&&phase==='held'};
}

// A stadium establishing shot from inside the rim of the stands. Hold its
// direction and cut to the player's camera instead of circling the mound.
export function broadcastView(time,portrait,resume,reduceMotion=false){
  const u=reduceMotion?.5:Math.max(0,Math.min(1,time));
  const t=resume?.53+.20*u:u*u*(3-2*u);
  return {
    x:(portrait?6.1:11.3)-(portrait?8.6:16.6)*t,
    y:(portrait?11.2:14.4)-(portrait?3.7:5.6)*t,
    z:(portrait?10.4:12.2)-3.3*t,
    focusZ:(portrait?-33:-36)+13*t,
    focusY:1.4-.8*t, fov:(portrait?64:55)-5*t,
  };
}
export function resumeLine(g){
  const on=g.bases.map((runner,i)=>runner?i+1:0).filter(Boolean);
  const occupied=on.length===3?'만루':on.length?'주자 '+on.join('·')+'루':'주자 없음';
  return {series:g.inning+'회'+(g.half==='top'?'초':'말')+' · 경기 재개',score:g.away+' – '+g.home,
    line:[g.outs?g.outs+'아웃':'무사',g.balls+'볼 '+g.strikes+'스트라이크',occupied].join('  ·  ')};
}
export function finalPlayerLine(m){
  if(!m)return '';
  const parts=[];
  if(m.pa>0)parts.push(m.pa+'타석 '+m.hits+'안타'+(m.hr?' '+m.hr+'홈런':'')+(m.rbi?' '+m.rbi+'타점':''));
  if(m.pitches>0||m.outs>0){
    const rest=m.outs%3,whole=Math.floor(m.outs/3);
    const innings=rest?(whole?whole+' ':'')+rest+'/3':String(whole);
    parts.push(innings+'이닝 '+m.k+'탈삼진 '+m.earned+'자책');
  }
  return parts.join('  /  ');
}
