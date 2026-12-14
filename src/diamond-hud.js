import {courseMiss,RELEASE_MODES} from './diamond-input.js';
import {PITCH_CATALOG} from './pitches.js';

// Local to the calibrated plate or rubber. The panel does not follow the player's head.
export function hudPose(dist,hand,eyes){
  const x=(hand==='left'?1:-1)*dist.hudX*1.16;
  const z=dist.hudZ+.08,rise=.505*dist.hudScale;
  const level=Number.isFinite(eyes)&&eyes>.48&&eyes<2.65?eyes:1.62;
  return {x,y:level+rise,z,yaw:Math.atan2(-x,-z),tilt:Math.atan2(rise,Math.hypot(x,z)),level};
}

// A clear strip through the horizon is important for live drives and
// throws. Stay away from the bat at the plate or the mitt on the mound.
export function fieldPanelPose(score,scale,role){
  const {x,z,yaw,level}=score,drop=.51*scale;
  const side=role==='pitch'?-1:1;
  return {x:x*side,y:level-drop,z,scale,yaw:yaw*side,tilt:-Math.atan2(drop,Math.hypot(x,z))};
}

const nameOf=id=>PITCH_CATALOG[id]?.shortName||PITCH_CATALOG[id]?.name||'';
const compact=parts=>parts.filter(Boolean).join('  ·  ');
export function hudAction(d,zone){
  if(d.waitForBat&&d.phase==='ready'&&d.role==='bat')return '준비되면 배트 손의 트리거로 투구 시작';
  if(d.tutorial&&d.phase==='ready'&&d.title!=='다시 쥐세요')return '보조손 트리거로 안내 닫기';
  if(d.fastForward)return '5배속 진행 중    트리거를 놓으면 정상 속도';
  if(d.next)return (d.role==='pitch'?'투구 손':'배트 손')+' 트리거    '+d.next;
  if(d.canFastForward&&d.phase==='ready'&&d.role==='bat')return '트리거   바로 투구       왼손 Y   메뉴';
  if(d.canFastForward)return 'A / X   건너뛰기      트리거 길게   5배속';
  if(d.canPick)return '왼쪽 스틱   견제 '+(d.g.disengagements||0)+'/2      ← 3루    ↑ 2루    → 1루';
  if(zone?.ready)return '보조손 그립 0.35초    집중 존 사용';
  if(d.role==='pitch'){
    if(d.phase==='held')return '미트 쪽으로 뻗으며 검지 트리거를 놓으세요';
    if(d.phase==='ready')return '오른쪽 스틱   구종 선택       트리거   쥐기';
  }
  return '왼손 Y   메뉴';
}

// Display only the current task and the most recent, already adjudicated pitch.
// Never read the computer's planned pitch or future location from a round.
export function hudReadout(d,gestures=true){
  const {duel:b,phase}=d;
  const pitch=d.role==='pitch',r=b.round,last=b.entries.at(-1);
  const zone=gestures&&phase!=='final'?b.zone:null;
  const ready=['ready','held','windup','delivery'].includes(phase);
  const goal=b.goal||'',target=b.target,load=b.pitchingLoad;
  const choice=b.challenge?.options.find(o=>o.id===b.challenge.chosen);
  let headline=d.title,main='',note='',minor='',map=!!(last||target),sector='';
  const selected=nameOf(d.selectedPitch);
  const focus=zone?.active?'집중 존 발동':zone?.ready?'집중 존 준비':zone&&!zone.used&&zone.charge>0?'집중 '+Math.floor(zone.charge)+'%':'';
  const edge=focus||b.clutch?.label||(!r&&b.rival?'라이벌전':'');
  const review=last?compact([nameOf(last.type),last.projected?'예상 '+last.location:last.location]):'';
  const diff=courseMiss(last);
  const action=hudAction(d,zone);
  const invalid=phase==='ready'&&d.title==='다시 쥐세요';
  const planned=b.bet?.desc?'경기 목표  '+b.bet.desc:b.paSummary?.entries?.length?b.paSummary.line:'';
  if(d.tutorial&&phase==='ready'&&!invalid){
    const heading=pitch&&target?'사인  '+nameOf(target.type)+'   '+target.label:d.tutorial.title;
    const bullets=pitch?['오른쪽 스틱으로 구종 선택   ·   현재 '+selected,'던지는 손의 검지 트리거를 쥐세요','미트로 손을 뻗으며 검지를 놓으세요']:
      ['공 높이에 맞춰 몸 앞에서 스윙하세요','양손 타격은 보조손 트리거를 쥔 채로',d.waitForBat?'트리거를 놓으면 한 손 타격으로 복귀':gestures?'집중 100%에서 보조손 그립 0.35초':'왼손 Y로 설정 열기'];
    return {tutorial:{title:heading,vrBullets:bullets},action,edge,zone};
  }
  if(invalid){
    main=d.detail;
    note=target?compact([nameOf(target.type),target.label]):selected;
  }else if(pitch&&ready){
    headline=target?nameOf(target.type)+'   '+target.label:goal||d.title;
    main=(phase==='held'?'고정  ':'선택  ')+selected;
    if(target)main+=target.type===d.selectedPitch?'   ·   사인 일치':'   ·   사인과 다름';
    if(load){
      note=compact([(load.pitches||0)+' / '+load.pitchCap+'구','체력 '+Math.round(load.stamina)+'%','팔 부하 '+Math.round(load.armStrain)+'%']);
      minor=load.pulledReason||((b.batteryStreak?'사인 '+b.batteryStreak+'연속':'')||planned);
    }else if(last){
      note=compact(['직전 '+nameOf(last.type),diff])||last.note;
    }else note=r&&target?'사인 구종으로 코스에 던지면 +50점':PITCH_CATALOG[d.selectedPitch]?.breakLabel;
    if(load&&diff&&!load.pulledReason)minor='직전 '+diff;
    if(d.vrRelease==='direct'||d.vrRelease==='light'){
      const mode=d.vrRelease==='direct'?'직접 투구':'보정 '+RELEASE_MODES.light;
      if(!load?.pulledReason)minor=compact([mode,minor]);
    }
  }else if(!pitch&&ready){
    const direction=/^(좌익|중견|우익) 방향/.exec(goal)?.[1];
    if(direction){
      sector=direction;map=false;
      headline=direction+' 방향 타격';
      main='볼은 골라내세요';
      note=last?compact(['직전 '+nameOf(last.type),last.note]):'배럴을 공 높이에 맞춰 스윙하세요';
    }else{
      headline=goal.replace(/^타석 목표 · /,'')||d.title;
      main=b.pitchHint||d.detail;
      note=last?compact([review,last.note]):planned;
    }
    if(choice)minor=(b.challenge.resolved?b.challenge.won?'도전 성공   ':'도전 종료   ':'도전   ')+choice.label;
    else if(b.bet&&planned!==note)minor=planned;
  }else if(phase==='pitch'){
    // Keep the sign / assigned field sector visible at release.
    headline=pitch?selected+'   투구':d.title;
    main=goal||d.detail;
    note=pitch?d.metric:'';
    if(!pitch){sector=/^(좌익|중견|우익) 방향/.exec(goal)?.[1]||'';if(sector)map=false;}
  }else{
    const fields=(d.metric||'').split(/\s*·\s*/);
    main=fields[0]?.includes('km/h')?compact(fields.slice(0,2)):d.detail;
    if((phase==='flight'||phase==='result')&&d.exitSpeed){
      main=compact([pitch&&d.pitchSpeed?'구속 '+Math.round(d.pitchSpeed):'', '타구 '+Math.round(d.exitSpeed)+' km/h',
        !pitch&&Number.isFinite(d.batAngle)?Math.round(d.batAngle)+'°':'']);
    }
    note=d.detail&&d.detail!==main?d.detail:last?.note||'';
    if(pitch&&diff&&note.includes('오차'))note=last.note;
    minor=last?compact([pitch&&diff?'사인 기준':last.location,diff||(!note.includes(last.note)&&!note.includes('헛스윙')?last.note:'')]):'';
    if(!pitch&&d.exitSpeed&&phase==='result'&&fields[1]?.startsWith('배트'))minor=compact([fields[1],minor]);
    if(!minor&&fields.length>2)minor=compact(fields.slice(2,4));
    if(choice&&b.challenge.resolved)minor=(b.challenge.won?'도전 성공   ':'도전 종료   ')+choice.label;
  }
  const warn=pitch&&ready&&load&&(load.stamina<=25||load.armStrain>=80);
  return {headline,main,note,minor,map,sector,zone,edge,action,invalid,warn};
}
