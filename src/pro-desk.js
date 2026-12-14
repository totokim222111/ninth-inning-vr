import {clubs,players,grades,statLabels,handsLabel} from './league.js';
import {getLook} from './appearance.js';
import {duties,trainingNames,facilities,money,trainingQuality,trainingDay,seasonControls,proPlayer,proSlots,chooseFocus,roadMeeting,setWorkout,trainNext,buyUpgrade,offers,acceptOffer,startingDate,seasonNumbers} from './pro-career.js';
import {contractBoard,declineTrades,delegateSpan,delegateNotice} from './pro-career.js';
import {turnLabel,raceLabel,optionText,windowText,decisionNote,marketNote} from './transfer-market.js';
import {forecastWeek,trainingDays,routineNames,routineKey,trainingAdvice,applyRoutine} from './training-plan.js';
import {developmentStage,referenceReadings,ROOKIE_READINGS} from './player-development.js';
import {clubLabel,dayLabel,divisions,standings,wildcardStandings,playoffBracket,upcoming,weekDay} from './season.js';
import {HEROINES,SPONSOR_CATALOG,MILESTONE_CATALOG,ALL_STAR_CLUBS,allStarClub,ensureMeta,fameTier,leagueLeaders,claimIncentives,signSponsor,acceptWbc,declineWbc,wbcFixture,delegateWbcGame,acceptAllStar,declineAllStar,allStarFixture,delegateAllStarGame,currentRival,playerMomentum,gallerySnapshot,upgradeLocker,setLockerFrame,buyStudioShoot,buyRandomStudioShoot,nextRandomStudioQuote,consumeRecentPinupUnlocks,clubhouseActionCenter,markNewsRead} from './career-meta.js';
import {ALBUM as PINUP_CATALOG,ALBUM_BY_ID as PINUP_BY_ID,TIER_META,lockerTierFor,nextLockerTier,cardProgressInfo,filteredAlbum,photoSequence} from './pinup-catalog.js';
import {ensureMatchBets,selectMatchBet} from './career-meta.js';
import {PERK_CATALOG,perkSummaryList} from './perks.js';
import {getNewsPhotoDataUrl} from './news-photo.js';
import {teamCrestSVG} from './team-crests.js';
import {PITCH_BRANCHES,PITCH_CATALOG,STARTER_BREAKING_CHOICES,ensureArsenal,canLearnPitch,setLearningPitch,assignWheelSlot,strainBadgeText} from './pitches.js';
import {SUB_STAT_KEYS,SUB_STAT_META,xpForNextStat,ensureProgression,progressionSummary,pitchingWorkloadLimits} from './progression.js';

const $=id=>document.getElementById(id);
const sectionNames={schedule:'경기',training:'훈련',contract:'계약·이적',media:'소식·수익',journal:'선수 일지',gallery:'사진첩'};
const artNames={arrival:'첫날의 라커룸',training:'새벽 실내 훈련',bullpen:'등판을 기다리는 불펜',contract:'구단과의 계약 면담',champion:'우승 뒤 마운드',opening:'경기장으로 향하는 터널',press:'경기 후 기자회견실',wbc:'베이스볼 클래식 야간 구장'};
const leaderLabels={mvp:'MVP 레이스',hr:'홈런',avg:'타율',rbi:'타점',k:'탈삼진',era:'평균자책점'};
const sponsorMetricLabels={games:'경기 출장',hr:'시즌 홈런',k:'시즌 탈삼진'};
const merchLabels=[['jersey','유니폼 저지'],['bat','사인 배트'],['glove','시그니처 글러브'],['towel','응원 타월']];

function el(tag,txt,cls){
  const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;
}
function button(label,click,id,primary=false){
  const b=el('button',label,primary?'accent':'');b.type='button';b.onclick=click;if(id)b.id=id;return b;
}
function select(items,value,label){
  const n=el('select');n.setAttribute('aria-label',label);
  for(const [id,name] of items)n.add(new Option(name,id));n.value=value;return n;
}
function field(label,input){const l=el('label',label);l.append(input);return l;}
function art(id){
  const key=artNames[id]?id:'arrival';
  const img=el('img');img.src='./assets/story/'+key+'.webp';img.alt=artNames[key];img.decoding='async';return img;
}
function hero(id,kicker,title,body){
  const figure=el('figure',null,'desk-hero'),cap=el('figcaption');cap.append(el('small',kicker),el('h3',title));
  if(body)cap.append(el('p',body));figure.append(art(id),cap);return figure;
}
function group(title){const box=el('section',null,'desk-group');box.append(el('h3',title));return box;}
function row(parent,label,value){const line=el('div',null,'desk-row');line.append(el('span',label),el('b',value));parent.append(line);return line;}
function pair(){return el('div',null,'desk-pair');}
function actions(){return el('div',null,'desk-actions');}
function battingLine(n){
  const avg=n.ab?(n.hits/n.ab).toFixed(3).replace(/^0/,''):'—';
  return '타율 '+avg+' · '+n.hits+'안타 · '+n.hr+'홈런 · '+n.rbi+'타점';
}
function pitchingLine(n){
  const era=n.outs?(27*n.earned/n.outs).toFixed(2):'—';
  return 'ERA '+era+' · '+Math.floor(n.outs/3)+'.'+n.outs%3+'이닝 · '+n.k+'K · '+(n.saves||0)+'세이브';
}
function dutyHint(c,f,index=0){
  const p=c.pro;
  if(f.wbc)return '대한민국 대표팀 · '+duties[p.duty];
  if(c.game?.proMatch&&f.id===c.game.proMatch.fixture.id&&c.game.proMatch.entered)return duties[p.duty]+' 등판 기록 중';
  if(p.duty==='starter')return startingDate(c,f,index)?'선발 예정':'지명타자';
  return duties[p.duty]+' 대기';
}
function renderLinescore(parent,report){
  const inn=report?.innings;
  if(!inn||(!inn.away?.length&&!inn.home?.length))return;
  const count=Math.max(9,inn.away.length,inn.home.length);
  const awayCode=report.home?report.opp:report.team;
  const homeCode=report.home?report.team:report.opp;
  const wrap=el('div',null,'linescore-wrap');
  const table=el('table',null,'linescore');
  const thead=el('thead'),hr=el('tr');
  hr.append(el('th','구단'));
  for(let i=1;i<=count;i++)hr.append(el('th',String(i)));
  hr.append(el('th','R'),el('th','H'));
  thead.append(hr);
  const tbody=el('tbody');
  function lineRow(code,arr,runs,hits){
    const tr=el('tr');tr.append(el('td',code));
    for(let i=0;i<count;i++){
      const v=arr[i];tr.append(el('td',v==null?'·':String(v)));
    }
    tr.append(el('td',String(runs),'tot'),el('td',String(hits??0)));
    return tr;
  }
  tbody.append(
    lineRow(awayCode,inn.away,report.a,inn.awayHits),
    lineRow(homeCode,inn.home,report.h,inn.homeHits)
  );
  table.append(thead,tbody);wrap.append(table);parent.append(wrap);
  if(report.highlights?.length){
    const ul=el('ul',null,'playlog-list');
    for(const item of report.highlights)ul.append(el('li',item));
    parent.append(ul);
  }
}

export function createProDesk(app){
  const dialog=$('careerDialog'),body=$('deskBody'),tabs=$('deskTabs'),notice=$('deskNotice');
  let tab='schedule',creating=false,afterCreate=null,chosenEntry=null,reviewOffer=null;
  let divisionIndex=0,standingView='division',batterMetric='avg',pitcherMetric='era',animateNext=false;
  let galHeroine='all',galTier='all',galOwn='all',galPage=0,galSlot=0,galViewing=null;
  let galleryNew=new Set();
  let wheelDirIdx=2,freshNewsIds=new Set();
  const dirLabels=[['북','↑'],['북동','↗'],['동','→'],['남동','↘'],['남','↓'],['남서','↙'],['서','←'],['북서','↖']];
  const dirAngles=[0,45,90,135,180,225,270,315];

  function navigate(id){
    if(id==='training'&&tab!=='training')trainingView='week';
    reviewOffer=null;
    if(tab!==id)app.playUI?.('tab');
    const c=app.profile().career;
    if(id==='media')consumeUnreadNews(c);
    else freshNewsIds=new Set();
    if(id==='gallery'){
      if(tab!=='gallery'){galHeroine=galTier=galOwn='all';galPage=0;}
      markPhotos(c);
    }
    tab=id;galViewing=null;refresh('',true);dialog.scrollTop=0;body.scrollTop=0;
    $('tab-'+id)?.focus({preventScroll:true});
  }
  function markPhotos(c){
    galleryNew=new Set(ensureMeta(c).gallery.recentUnlocks.map(r=>r.id));
    if(galleryNew.size)app.changeCareer(save=>{consumeRecentPinupUnlocks(save);return true;},true);
  }
  function closePhoto(){
    const old=galViewing;galViewing=null;refresh();
    const selected=body.querySelector('[data-photo="'+old+'"]');
    (selected||$('tab-gallery'))?.focus({preventScroll:true});
    selected?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  dialog.addEventListener('cancel',e=>{
    if(galViewing){e.preventDefault();closePhoto();}
    else if(reviewOffer){e.preventDefault();$('offerBack')?.click();}
  });
  dialog.addEventListener('keydown',e=>{
    if(!galViewing)return;
    // Native dialog cancellation can be non-cancelable after repeated
    // Escapes. Close the photo itself before the containing career dialog.
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!e.repeat)closePhoto();return;}
    if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.closest('select')&&
       (e.key==='ArrowLeft'||e.key==='ArrowRight')){
      const step=$(e.key==='ArrowLeft'?'photo-prev':'photo-next');
      if(step){e.preventDefault();e.stopPropagation();if(!e.repeat)step.click();}
      return;
    }
    if(e.key!=='Tab')return;
    const targets=body.querySelectorAll('.pinup-modal :is(select,button):not(:disabled)');
    if(!targets.length)return;
    if(e.shiftKey&&document.activeElement===targets[0]){e.preventDefault();targets[targets.length-1].focus();}
    else if(!e.shiftKey&&document.activeElement===targets[targets.length-1]){e.preventDefault();targets[0].focus();}
  });
  function refresh(msg='',animate=false){
    const scroller=body.scrollHeight>body.clientHeight?body:dialog;
    const active=document.activeElement;
    const id=active?.id,aria=active?.getAttribute?.('aria-label');
    const top=scroller.scrollTop;animateNext=animate;render();
    (body.scrollHeight>body.clientHeight?body:dialog).scrollTop=top;
    notice.textContent=msg;
    const photoFocus=id==='photo-prev'||id==='photo-next'?$(id):null;
    const target=galViewing?(photoFocus||$('pinupModalClose')):id?$(id):aria?body.querySelector('[aria-label="'+CSS.escape(aria)+'"]'):null;
    target?.focus({preventScroll:true});
  }
  function mutate(fn,message,sndKind='confirm'){
    const ok=app.changeCareer(fn);if(ok)app.playUI?.(sndKind);refresh(ok?message:'현재 일정에서는 실행할 수 없습니다.');return ok;
  }
  function matchBets(c,fixture,rival){
    const meta=ensureMeta(c),box=group('오늘의 경기 목표');
    box.id='matchBets';
    if(rival)box.append(el('p','◆ 라이벌전 · '+rival.name+' · 코너와 변화구를 조심하세요','stage-warning'));
    if(c.game){
      const bet=c.game.proMatch?.bet;
      box.append(el('p',bet?bet.desc:'이번 경기에는 따로 정한 목표가 없습니다.','desk-muted'));
    }else{
      const choices=el('div',null,'stage-bets');
      for(const offer of ensureMatchBets(c,fixture)){
        const b=button('',()=>{
          mutate(save=>selectMatchBet(save,offer.id,fixture),'이번 경기 목표를 바꿨습니다.');
        },'desk-bet-'+offer.heroineId);
        b.dataset.bet=offer.id;
        b.setAttribute('aria-pressed',String(meta.matchBet.active?.id===offer.id));
        b.append(el('strong',offer.desc),el('small',money(offer.reward.cash)+' · '+PERK_CATALOG[offer.reward.perkId].name+' +'+offer.reward.perkXp));
        choices.append(b);
      }
      box.append(choices);
    }
    const last=meta.lastBetOutcome;
    if(last?.fixtureId===meta.matchBet.lastSettledFixtureId&&last)box.append(el('p','직전 경기 · '+(last.won?'달성':'미달')+' · '+last.desc,last.won?'goal-done':'desk-muted'));
    return box;
  }
  function perkProgress(c){
    const perks=group('경기 특성');perks.id='perkProgress';
    for(const perk of perkSummaryList(c)){
      const line=row(perks,perk.name,'단계 '+perk.level+' · '+(perk.nextXp?perk.xp+'/'+perk.nextXp+' 경험치':'최고 단계'));
      line.classList.add('stage-progress');
      line.append(el('small',perk.description,'desk-muted'));
    }
    return perks;
  }
  function open(callback=null,next='schedule'){
    trainingView='week';
    if(document.body.classList.contains('in-game'))return;
    app.migrateSelection();const c=app.profile().career;
    creating=!c.pro;afterCreate=callback;tab=sectionNames[next]?next:'schedule';
    reviewOffer=null;chosenEntry=null;galViewing=null;animateNext=true;
    if(c.pro){
      if(tab==='gallery')markPhotos(c);
      divisionIndex=Math.max(0,divisions.findIndex(d=>d.teams.includes(c.pro.team)));
      if(tab==='media')consumeUnreadNews(c);
      else freshNewsIds=new Set();
    }
    render();notice.textContent='';if(!dialog.open)dialog.showModal();dialog.scrollTop=0;body.scrollTop=0;
  }
  $('deskClose').onclick=()=>{app.playUI?.('back');dialog.close();};
  dialog.addEventListener('close',()=>{afterCreate=null;galViewing=null;});

  function drawSlots(parent){
    const all=proSlots();if(!all.length)return;
    const box=el('div',null,'desk-slots'),active=app.profile().career.pro;
    const choices=select(all.map(s=>[s.pro.id,s.pro.name+' · '+s.pro.team]),active?.id||all[0].pro.id,'저장된 선수');
    box.append(field('저장된 선수',choices),button('불러오기',()=>{app.switchRookie(choices.value);open();},'loadRookie'));
    if(!creating)box.append(button('새 선수',()=>{creating=true;afterCreate=null;refresh();},'newSlot'));
    box.append(button('시즌 안내',()=>{dialog.close();app.openCinematic?.();},'replayOpening'));
    parent.append(box);
  }

  function creation(){
    $('deskHeading').textContent='신인 선수 등록';$('deskClub').textContent='하버 필드 · 입단 사무실';tabs.hidden=true;
    const layout=el('div',null,'debut-layout'),scene=hero('opening','첫 계약','타석과 마운드에서','3번 타자로 출전합니다. 투수 보직은 등판 순서와 이닝을 결정합니다.');
    const form=el('form',null,'debut-form'),d=app.profile(),name=el('input'),no=el('input');
    name.name='name';name.id='rookieName';name.maxLength=18;name.required=true;name.value=d.career.pro?'':d.player.name;name.placeholder='등록할 이름';
    no.type='number';no.name='number';no.min=0;no.max=99;no.required=true;no.value=17;
    const team=select(clubs,d.team,'입단 구단'),type=select(players.map(p=>[p.id,p.style]),'han','선수 유형');
    const duty=select(Object.entries(duties),'starter','투수 보직');duty.id='rookieDuty';
    const starterPitch=select(STARTER_BREAKING_CHOICES.map(id=>[id,PITCH_CATALOG[id].name]),'slider','초기 변화구');starterPitch.id='rookieStarterPitch';
    const bat=select([['right','우타'],['left','좌타']],'right','타석'),arm=select([['right','우완'],['left','좌완']],'right','투구 손');
    const grid=el('div',null,'desk-fields');
    grid.append(field('선수 이름',name),field('등번호',no),field('입단 구단',team),field('선수 유형',type),field('타석',bat),field('투구 손',arm),field('투수 보직',duty),field('초기 변화구 (포심 + 1구종)',starterPitch));
    const report=el('aside',null,'scout-note');
    const dutyText={
      starter:'선발 로테이션에 맞춰 경기 초반부터 던집니다.',
      middle:'경기 중반, 선발투수가 내려올 때 등판합니다.',
      setup:'박빙인 후반에 마무리 투수에게 리드를 넘깁니다.',
      closer:'경기 막판 근소한 리드를 지키는 임무를 맡습니다.'
    };
    function updateRole(){
      report.replaceChildren(el('b',duties[duty.value]+' · '+(bat.value==='left'?'좌타':'우타')+' · '+(arm.value==='left'?'좌완':'우완')),
        el('p',dutyText[duty.value]+' 첫 구종은 포심과 '+PITCH_CATALOG[starterPitch.value].name+'입니다.'));
    }
    [duty,arm,bat,starterPitch].forEach(input=>input.addEventListener('change',updateRole));updateRole();
    const submit=el('button','계약하고 선수 등록','accent');submit.type='submit';submit.id='signRookie';
    form.append(grid,report,el('p','계약금 $12,000 · 첫해 연봉 $780,000. 타석과 투구 손은 설정에서 바꿀 수 있습니다.','desk-muted'),submit);
    form.onsubmit=e=>{e.preventDefault();if(!name.value.trim()){name.focus();return;}
      const enter=afterCreate;afterCreate=null;
      app.createRookie({name:name.value,number:no.value,team:team.value,archetype:type.value,duty:duty.value,starterPitch:starterPitch.value,hands:{batHand:bat.value,throwHand:arm.value}});
      creating=false;tab='schedule';divisionIndex=Math.max(0,divisions.findIndex(d=>d.teams.includes(team.value)));
      if(enter){dialog.close();enter();}else{refresh('신인 계약금 $12,000을 받았습니다.');body.scrollTop=dialog.scrollTop=0;}
    };
    layout.append(scene,form);body.append(layout);drawSlots(body);
  }

  function schedule(c){
    const p=c.pro,meta=ensureMeta(c),wbc=meta.wbc,asg=meta.allStar,sn=seasonNumbers(c);
    const activeWbc=wbcFixture(c),activeAsg=allStarFixture(c);
    const rival=currentRival(c),mom=playerMomentum(c);
    const next=c.game?.proMatch?.fixture||upcoming(c)[0],recent=p.recent[0];
    const unclaimed=Math.round((meta.merch.unclaimed||0)+(meta.sponsors.unclaimed||0));
    const canTrain=!c.game&&next&&!next.wbc&&!next.allStar&&(p.trainedThrough+1)<=next.day;
    const deals=offers(c),deadline=deals[0]?.left===0;

    // 1. Front-and-Center Broadcast Stat Banner (AVG / HR / RBI / ERA / K / Record & Momentum)
    const avgTxt=sn.ab?(sn.hits/sn.ab).toFixed(3).replace(/^0/,''):'.000';
    const eraTxt=sn.outs?(27*sn.earned/sn.outs).toFixed(2):'—';
    const front=el('div',null,'front-stats');
    const momSub=mom.hitStreak>=2?mom.label+' · '+mom.hitStreak+'G 연속안타':'컨디션 '+mom.label+' · 신뢰 '+Math.round(meta.trust);
    for(const [lbl,val,sub] of [
      ['시즌 타율 (AVG)',avgTxt,sn.hits+'안타 / '+sn.ab+'타수'],
      ['홈런 (HR)',String(sn.hr),'통산 '+c.totals.hr+'홈런'],
      ['타점 (RBI)',String(sn.rbi),'출장 '+sn.games+'경기'],
      ['평균자책 (ERA)',eraTxt,Math.floor(sn.outs/3)+'.'+sn.outs%3+'이닝 투구'],
      ['탈삼진 (K)',String(sn.k),(sn.saves||0)+'세이브 · 피로 '+Math.round(p.arm)],
      ['팀 전적',p.world.records[p.team][0]+'승 '+p.world.records[p.team][1]+'패',momSub]
    ]){
      const card=el('div',null,'front-stat');card.append(el('span',lbl),el('strong',val),el('small',sub));front.append(card);
    }
    // All-Star Game Midsummer Classic Invitation or Showcase Card
    if(asg.status==='invited'){
      body.append(hero('champion',asg.tournamentYear+' 올스타전 · 미드서머 클래식','올스타 명단 발탁',ALL_STAR_CLUBS[allStarClub(p.team)].name+' 대표로 올스타전에 출전하시겠습니까? 출전 시 $15,000, MVP 선정 시 $25,000 보너스와 트로피가 주어집니다.'));
      const act=actions();
      act.append(
        button('올스타전 출전 수락',()=>mutate(c=>acceptAllStar(c),'올스타 명단에 합류했습니다!'),'acceptAllStarBtn',true),
        button('후반기 준비 집중(고사)',()=>mutate(c=>declineAllStar(c),'올스타전을 고사하고 후반기를 준비합니다.'),'declineAllStarBtn')
      );
      body.append(act);
    }else if(activeAsg){
      body.append(hero('champion',dayLabel(activeAsg.day,true)+' · '+activeAsg.stage,ALL_STAR_CLUBS[activeAsg.home].name+' vs '+ALL_STAR_CLUBS[activeAsg.away].name,
        '별들의 축제 · 투타겸업 출전 · MVP 달성 시 $25,000 보너스 & 올스타 MVP 트로피'));
      const act=actions();
      const vrDis=$('enterVR').disabled;
      const asgVr=button('올스타전 VR 출전',()=>{dialog.close();app.startAllStar?.(true);},'allStarEnterVR',!vrDis);asgVr.disabled=vrDis;
      act.append(asgVr,button('올스타전 화면 출전',()=>{dialog.close();app.startAllStar?.(false);},'allStarEnterScreen',vrDis));
      if(!c.game){
        act.append(button('올스타전 위임',()=>mutate(c=>delegateAllStarGame(c),'올스타전 경기 결과를 반영했습니다.'),'delegateAllStarBtn'));
      }
      body.append(act);
    }

    // Baseball Classic Invitation or Active Tournament Card
    if(wbc.status==='invited'){
      body.append(hero('wbc',wbc.tournamentYear+' 베이스볼 클래식 · 대표팀 차출','대한민국 국가대표 발탁','조별 본선 · 준결승 · 결승 3라운드 국제대회 소집장이 도착했습니다. 태극마크를 달고 세계 강호들과 맞붙으시겠습니까?'));
      const act=actions();
      act.append(
        button('대한민국 대표팀 합류',()=>mutate(c=>acceptWbc(c),'베이스볼 클래식 대표팀에 합류했습니다!'),'acceptWbcBtn',true),
        button('이번 대회 고사',()=>mutate(c=>declineWbc(c),'이번 베이스볼 클래식은 소속팀 일정에 집중합니다.'),'declineWbcBtn')
      );
      body.append(act);
    }else if(activeWbc){
      const opp=activeWbc.home==='KOR'?activeWbc.away:activeWbc.home;
      body.append(hero('wbc',dayLabel(activeWbc.day,true)+' · '+activeWbc.stage,'대한민국 vs '+clubLabel(opp),
        '대표팀 '+(wbc.wins)+'승 '+(wbc.losses)+'패 · 3전 전승 시 베이스볼 클래식 우승 & $50,000 보너스'));
      const act=actions();
      const vrDis=$('enterVR').disabled;
      const wbcVr=button('대표팀 VR 출전',()=>{dialog.close();app.startWbc?.(true);},'wbcEnterVR',!vrDis);wbcVr.disabled=vrDis;
      act.append(wbcVr,button('대표팀 화면 출전',()=>{dialog.close();app.startWbc?.(false);},'wbcEnterScreen',vrDis));
      if(!c.game){
        act.append(button('대표팀 경기 위임',()=>mutate(c=>delegateWbcGame(c),'베이스볼 클래식 경기 결과를 반영했습니다.'),'delegateWbcBtn'));
      }
      body.append(act);
    }
    // A single ticket is the starting point on desktop and touch screens.
    if(next&&!activeAsg&&!activeWbc&&!next.wbc&&!next.allStar){
      const home=next.home===p.team,opp=home?next.away:next.home;
      const ticket=el('section',null,'fixture-ticket');
      const label=el('div',null,'ticket-kicker');
      const debut=recent&&recent.team!==p.team?' · 이적 첫 경기':'';
      label.append(el('strong',(deadline?'다음 경기 · ':'')+dayLabel(next.day,true)+'  '+next.stage+debut),el('span',home?'홈 경기':'원정 경기'));
      const matchup=el('div',null,'ticket-matchup');
      for(const code of [next.away,next.home]){
        const side=el('div',null,'ticket-team'+(code===p.team?' ours':''));
        const crest=el('span',null,'ticket-crest');crest.innerHTML=teamCrestSVG(code,76);crest.setAttribute('aria-hidden','true');
        const [w,l]=p.world.records[code]||[0,0];
        const club=el('div');club.append(el('b',clubLabel(code)),el('small',w+'승 '+l+'패'));
        side.append(crest,club);matchup.append(side);
        if(code===next.away)matchup.append(el('strong',c.game?[c.game.away,c.game.home].join('  –  '):'VS','match-versus'));
      }
      const duty=c.game?'진행 중 · '+c.game.inning+'회':'3번 타자 · '+dutyHint(c,next);
      const state=el('div',null,'ticket-state');
      state.append(el('strong',duty),el('span','어깨 피로 '+Math.round(p.arm)+' / 100'+(p.arm>=60?' · 회복 권장':'')));
      const enter=actions();enter.classList.add('ticket-actions');
      function start(vr){dialog.close();if(vr)app.startVR(false,true);else app.startScreen();}
      const vrReady=!$('enterVR').disabled;
      const vr=button(c.game?'VR로 이어하기':'VR 출전',()=>start(true),'deskEnterVR',vrReady);vr.disabled=!vrReady;
      const screen=button(c.game?'경기 이어하기':vrReady?'화면 출전':'경기 출전',()=>start(false),'deskEnterScreen',!vrReady);
      if(vrReady)enter.append(vr,screen);else enter.append(screen);
      if(!c.game){
        const span=select([[1,'1경기'],[3,'3경기'],[7,'7경기'],[15,'15경기'],[30,'30경기']],'1','위임할 경기 수');
        if(deadline){
          span.replaceChildren(new Option('1경기','1'));
          span.title='위임하면 이적 마감일을 넘깁니다.';
        }
        const sim=button('경기 위임',()=>{
          let result;
          const ok=mutate(save=>{result=delegateSpan(save,Number(span.value));return result.played;},'');
          if(ok||result?.reason)notice.textContent=delegateNotice(result);
        },'delegateGames');
        const simBox=el('div',null,'delegate-box');simBox.append(span,sim);enter.append(simBox);
      }
      if(deadline){
        const reminder=button('',()=>navigate('contract'),'brief-offers');
        reminder.classList.add('deadline-action');
        reminder.append(el('strong','이적 제안 '+deals.length+'건 · '+windowText(deals[0])),el('small','출전하거나 위임하면 제안이 만료됩니다.'),el('b','제안 비교  ›'));
        body.append(reminder);
      }
      ticket.append(label,matchup,state,enter);body.append(ticket);
    }else if(!activeWbc&&!activeAsg&&p.world.champion){
      body.append(hero(p.world.champion===p.team?'champion':'contract','시즌 종료','다음 시즌 계약','새 시즌을 시작할 구단과 보직을 선택하세요.'));
    }
    const shortcuts=actions();shortcuts.classList.add('season-shortcuts');
    if(deals.length&&!deadline){
      const deal=deals[0];
      const dealsButton=button((deal.winter?'다음 시즌 계약':'이적')+' '+deals.length+'건 · '+windowText(deal)+'  ›',()=>navigate('contract'),'brief-offers',!!deal.winter||deal.left<=3);
      shortcuts.append(dealsButton);
    }
    if(!deals.length&&p.contractTerm&&!p.world.champion&&!p.world.post){
      shortcuts.append(button('계약 옵션 · '+optionText(p.contractTerm,true)+'  ›',()=>navigate('contract'),'brief-option'));
    }
    if(canTrain&&p.arm>=55)shortcuts.append(button('회복 훈련 배정  ›',()=>navigate('training'),'brief-train'));
    if(unclaimed>0&&!c.game)shortcuts.append(button('수익 '+money(unclaimed)+' 받기',()=>mutate(save=>claimIncentives(save)?.ok,'수익을 정산했습니다.'),'brief-claim'));
    if(shortcuts.childElementCount)body.append(shortcuts);
    if(recent?.progress){
      const progress=recent.progress;
      const changes=progress.changes.slice(0,2).map(r=>SUB_STAT_META[r.key].name+' +'+r.gain.toFixed(2)).join(' · ');
      const strip=button('',()=>{navigate('training');trainerNavigate('growth');},'recentGrowth');
      strip.append(el('b',(progress.promoted?'단계 상승 · ':'')+progress.stage+'   OVR '+progress.ovr.toFixed(1)+'  (+'+progress.delta.toFixed(2)+')'),
        el('span',changes+'   ›'));
      body.append(strip);
    }
    body.append(front);
    const betFixture=c.game?.proMatch?.fixture||activeAsg||activeWbc||next;
    if(betFixture)body.append(matchBets(c,betFixture,!betFixture.wbc&&!betFixture.allStar&&rival?.nextIsRival?rival:null));

    // Recent Game Inning-by-Inning Linescore & Non-Played Inning Highlights
    if(recent){
      const result=group('직전 경기 박스스코어 & 중계 요약');
      const pitchSummary=recent.pitches?' · '+Math.floor(recent.outs/3)+'.'+recent.outs%3+'이닝 '+recent.k+'K'+(recent.save?' 세이브':''):'';
      row(result,(recent.win?'승리':'패배')+' · '+clubLabel(recent.team)+' vs '+clubLabel(recent.opp),recent.pa+'타석 '+recent.hits+'안타'+pitchSummary);
      renderLinescore(result,recent);
      row(result,'직전 경기 보상',money(recent.pay)+' + 성과급 '+money(recent.bonus));
      for(const r of p.recent.slice(1,4))row(result,dayLabel(r.day)+' · '+r.team+' vs '+r.opp+' · '+(r.win?'승':'패'),
        r.hits+'안타 · '+r.k+'K · '+money(r.pay+r.bonus));
      body.append(result);
    }

    // Schedule + Standings / Wildcard / Bracket
    const cols=pair(),calendar=group('다가오는 일정'),table=group('순위 · 대진표');
    if(next?.number){
      const series=p.world.post.series.find(s=>s.high===p.team||s.low===p.team);
      const ours=series.high===p.team;
      row(calendar,next.stage+' '+next.number+'차전',(ours?series.highWins:series.lowWins)+'승 '+(ours?series.lowWins:series.highWins)+'패 · '+series.need+'승 선취');
    }
    for(const [i,f] of upcoming(c,6).entries())row(calendar,dayLabel(f.day)+' · '+(f.home===p.team?'홈 ':'원정 ')+(f.home===p.team?f.away:f.home),dutyHint(c,f,i));
    if(!upcoming(c).length)calendar.append(el('p','계약 후 다음 일정이 열립니다.','desk-muted'));

    const viewPills=el('div',null,'sub-pills league-views');
    for(const [id,label] of [['division','지구 순위'],['al','AL 와일드카드'],['nl','NL 와일드카드'],['bracket','포스트시즌']]){
      const b=button(label,()=>{standingView=id;refresh();});b.setAttribute('aria-pressed',String(standingView===id));viewPills.append(b);
    }
    table.append(viewPills);
    if(standingView==='division'){
      const pick=select(divisions.map((d,i)=>[i,d.name]),divisionIndex,'순위 지구');
      pick.onchange=()=>{divisionIndex=Number(pick.value);refresh();};table.append(pick);
      const d=divisions[divisionIndex]||divisions[0];
      standings(p.world,d.teams).forEach((id,i)=>{
        const [w,l,diff]=p.world.records[id];
        const n=row(table,(i+1)+'  '+clubLabel(id),w+'승 '+l+'패 ('+(diff>=0?'+':'')+diff+')');
        if(id===p.team)n.classList.add('own');
      });
    }else if(standingView==='al'||standingView==='nl'){
      const list=wildcardStandings(p.world,standingView==='al'?0:1).slice(0,8);
      list.forEach((id,i)=>{
        const [w,l]=p.world.records[id];
        const tag=i<3?'지구선두':i<6?'WC '+String(i-2):'추격';
        const n=row(table,(i+1)+'  '+clubLabel(id)+' · '+tag,w+'승 '+l+'패');
        if(id===p.team)n.classList.add('own');
      });
    }else{
      const br=playoffBracket(p.world);
      if(!br.length)table.append(el('p','정규 시즌 종료 후 12팀 포스트시즌 및 월드시리즈 대진표가 열립니다.','desk-muted'));
      for(const rd of br){
        const box=el('div',null,'bracket-round');box.append(el('strong',rd.stage));
        for(const s of rd.series){
          const line=row(box,clubLabel(s.high)+' vs '+clubLabel(s.low),s.highWins+' – '+s.lowWins+(s.winner?' · '+s.winner+' 진출':''));
          if(s.high===p.team||s.low===p.team)line.classList.add('own');
        }
        table.append(box);
      }
    }
    cols.append(calendar,table);body.append(cols);

    // Rival Showdown Strip
    if(rival){
      const rBox=el('div',null,'rival-banner');rBox.id='rivalBanner';
      const rLeft=el('div');
      const rStat=rival.hr?('타율 '+(rival.avg?rival.avg.toFixed(3).replace(/^0/,''):'.000')+' · '+rival.hr+'HR · '+rival.rbi+'타점'):('ERA '+(rival.era!=null?rival.era.toFixed(2):'—')+' · '+rival.k+'K');
      rLeft.append(
        el('strong','리그 최대 라이벌 · '+rival.name+' ('+rival.teamName+') · MVP #'+rival.rank),
        el('small',rStat+'  |  라이벌전 통산 '+rival.wins+'승 '+rival.losses+'패'+(rival.nextIsRival?'  ·  🔥 다음 경기가 라이벌 맞대결!':''))
      );
      rBox.append(rLeft,el('span',rival.nextIsRival?'🔥 라이벌전 보너스 +$3,000':'라이벌전 '+rival.showdowns+'회','rival-badge'));
      body.append(rBox);
    }

    // Side-by-Side League Batter Rankings & Pitcher Rankings
    const boards=leagueLeaders(c);
    const rankPair=el('div',null,'rank-pair');rankPair.id='leagueRankPair';
    function renderRankCard(title,metrics,currentKey,setKey){
      const card=el('section',null,'rank-card');card.append(el('h3',title));
      const pills=el('div',null,'sub-pills');
      for(const [k,lbl] of metrics){
        const b=button(lbl,()=>{app.playUI?.('click');setKey(k);refresh();});
        b.setAttribute('aria-pressed',String(currentKey===k));pills.append(b);
      }
      card.append(pills);
      const board=boards[currentKey]||[];
      const fmt=r=>currentKey==='avg'?(r.avg!=null?r.avg.toFixed(3).replace(/^0/,''):'—'):
        currentKey==='era'?(r.era!=null?r.era.toFixed(2):'—'):
        currentKey==='mvp'?(r.mvp.toFixed(1)+'점'):String(Math.round(r.value||0));
      const shown=board.slice(0,5);
      const me=board.find(r=>r.player);
      if(me&&!shown.includes(me))shown.push(me);
      for(const r of shown){
        const n=row(card,'#'+r.rank+'  '+r.name+' ('+r.team+')'+(r.player?' ★ 나':''),fmt(r)+(!r.eligible&&(currentKey==='avg'||currentKey==='era')?' (규정 미달)':''));
        if(r.player)n.classList.add('own');
      }
      return card;
    }
    rankPair.append(
      renderRankCard(p.world.year+' 리그 타자 순위',[['avg','타율'],['hr','홈런'],['rbi','타점'],['mvp','MVP']],batterMetric,k=>{batterMetric=k;}),
      renderRankCard(p.world.year+' 리그 투수 순위',[['era','평균자책점'],['k','탈삼진']],pitcherMetric,k=>{pitcherMetric=k;})
    );
    body.append(rankPair);

    // Season & Career Personal Stats
    const season=group(p.world.year+' 시즌 개인 기록'),line=seasonNumbers(c);
    row(season,'정규시즌 타격',battingLine(line));row(season,'정규시즌 투구',pitchingLine(line));
    if(p.octoberBase){const oct=seasonNumbers(c,true);if(oct.games||oct.pa||oct.pitches){
      row(season,'포스트시즌 타격',battingLine(oct));row(season,'포스트시즌 투구',pitchingLine(oct));}}
    if(wbc.stats.games){
      row(season,'베이스볼 클래식 ('+wbc.wins+'승 '+wbc.losses+'패)',wbc.stats.hits+'안타 · '+wbc.stats.hr+'홈런 · '+wbc.stats.rbi+'타점 · '+wbc.stats.k+'K');
    }
    body.append(season);
    const t=c.totals,stats=group('통산 기록');row(stats,'타격',t.pa+'타석 · '+t.hits+'안타 · '+t.hr+'홈런 · '+t.rbi+'타점');
    row(stats,'투구',p.appearances+'등판 · '+p.starts+'선발 · '+Math.floor(t.outs/3)+'.'+t.outs%3+'이닝 · '+t.k+'K');
    row(stats,'세이브 / 우승',(p.saves||0)+'세이브 · '+c.titles+'회 우승 · 수상 '+meta.awards.length+'회');body.append(stats);
  }

  function stats10Panel(c,controls){
    ensureProgression(c,proPlayer(c).stats);
    const p=c.pro,sum=progressionSummary(c),limits=pitchingWorkloadLimits(c,p.duty);
    const stage=developmentStage(sum.ovr),pct=stage.pct*100;
    const box=group('세부 능력치');
    box.id='stats10Panel';
    const top=el('div',null,'ovr-summary');
    const progBlock=el('div',null,'ovr-prog');
    const progHead=el('div',null,'meter-top');
    progHead.append(el('span',stage.title+'  →  '+stage.next+' (OVR '+stage.goal+')'),el('b',limits.pitchCap+'구 · '+limits.inningCap+'이닝 한도'));
    const progBar=el('div',null,'meter-bar'),progFill=el('i');progFill.style.width=pct+'%';progBar.append(progFill);
    progBlock.append(progHead,progBar,el('small','배합 예측 '+Math.round(controls.readChance*100)+'% · 득점권 타격 여유 +'+(controls.clutchBoost*100).toFixed(1)+'% · 제구 보정 '+Math.round(controls.pitchAssist*100)+'%','desk-muted'));
    top.append(progBlock);
    box.append(top);
    const cols=pair();
    for(const [title,keys] of [['타격 세부 능력',SUB_STAT_KEYS.slice(0,5)],['투구 세부 능력',SUB_STAT_KEYS.slice(5)]]){
      const card=el('div',null,'stat10-col');
      card.append(el('h4',title));
      for(const key of keys){
        const level=p.stats10[key],xp=p.statXp[key]||0,need=xpForNextStat(level);
        const fillPct=level>=96?100:Math.min(100,Math.round(xp/need*100));
        const item=el('div',null,'stat10-row');
        const head=el('div',null,'stat10-head');
        head.append(el('span',SUB_STAT_META[key].name),el('strong',String(level)));
        const bar=el('div',null,'stat10-bar'),fill=el('i');fill.style.width=fillPct+'%';bar.append(fill);
        const meta=el('small',level>=96?'MAX':`${Math.floor(xp)} / ${Math.ceil(need)} XP`);
        item.append(head,bar,meta);
        card.append(item);
      }
      cols.append(card);
    }
    box.append(cols);
    return box;
  }
  function pitchWheelAllocator(c,sectionId='wheelAllocator'){
    const arsenal=ensureArsenal(c),locked=!!c.game;
    const filledCount=arsenal.slots.filter(Boolean).length;
    const box=group('8방향 구종 배치');
    box.id=sectionId;
    const layout=el('div',null,'locker-wheel-layout');
    const dial=el('div',null,'locker-wheel-dial');
    dial.setAttribute('role','group');dial.setAttribute('aria-label','8방향 구종 슬롯');
    const ring=el('div',null,'lw-ring');ring.setAttribute('aria-hidden','true');
    const center=el('div',null,'lw-node lw-center');
    center.append(el('strong','구종'),el('small',filledCount+' / 8'));
    dial.append(ring,center);
    for(let i=0;i<8;i++){
      const id=arsenal.slots[i],info=id?PITCH_CATALOG[id]:null;
      const rad=(dirAngles[i]-90)*Math.PI/180;
      const b=document.createElement('button');b.type='button';
      b.className='lw-node lw-dir'+(info?' is-filled':'');
      b.style.left=(50+Math.cos(rad)*37.5).toFixed(1)+'%';
      b.style.top=(50+Math.sin(rad)*37.5).toFixed(1)+'%';
      if(info)b.style.setProperty('--pitch-col',info.color);
      b.setAttribute('aria-pressed',String(i===wheelDirIdx));
      b.setAttribute('aria-label',`${i+1}번 ${dirLabels[i][0]}쪽 · ${info?info.name:'비어 있음'}`);
      b.append(el('span',dirLabels[i][1]+' '+(i+1),'lw-arrow'),el('strong',info?info.shortName:'빈 슬롯'));
      b.onclick=()=>{app.playUI?.('click');wheelDirIdx=i;refresh();};
      dial.append(b);
    }
    const inspector=el('div',null,'lw-inspector');
    const currentId=arsenal.slots[wheelDirIdx],currentInfo=currentId?PITCH_CATALOG[currentId]:null;
    const [dName,dArrow]=dirLabels[wheelDirIdx];
    inspector.append(
      el('h4',`${dArrow} ${wheelDirIdx+1}번 · ${currentInfo?currentInfo.name:'비어 있음'}`),
      el('p',currentInfo?`${currentInfo.mph} mph · ${currentInfo.breakLabel} · 체력 ${currentInfo.staminaCost.toFixed(2)} · ${strainBadgeText(currentInfo)}`:'배운 구종을 이 방향에 배치하세요. 경기 중에는 오른쪽 스틱이나 숫자키 1~8로 구종을 고릅니다.','desk-muted')
    );
    const list=el('div',null,'lw-pitch-picks');
    for(const id of arsenal.learned){
      const info=PITCH_CATALOG[id],slotAt=arsenal.slots.indexOf(id);
      const b=button('',()=>{
        const notice=slotAt>=0&&currentInfo&&slotAt!==wheelDirIdx
          ?(slotAt+1)+'번과 '+(wheelDirIdx+1)+'번 구종을 맞바꿨습니다.'
          :(wheelDirIdx+1)+'번에 '+info.name+' 배치';
        mutate(c2=>assignWheelSlot(c2,wheelDirIdx,id),notice);
      },sectionId+'-pick-'+id,slotAt===wheelDirIdx);
      b.classList.add('lw-pick');b.setAttribute('aria-pressed',String(slotAt===wheelDirIdx));
      b.disabled=locked;
      b.style.setProperty('--pitch-col',info.color);
      const dot=el('i',null,'lw-dot');dot.setAttribute('aria-hidden','true');
      const label=el('span',info.name);
      const tag=el('small',slotAt===wheelDirIdx?'배치됨':slotAt>=0?(slotAt+1)+(currentInfo?'번과 교환':'번에서 이동'):strainBadgeText(info));
      b.append(dot,label,tag);
      list.append(b);
    }
    if(currentId){
      const clr=button('슬롯 비우기',()=>{
        mutate(c2=>assignWheelSlot(c2,wheelDirIdx,null),`${dName}쪽 슬롯을 비웠습니다.`);
      },sectionId+'-clear');
      clr.disabled=locked||filledCount<=1;
      list.append(clr);
    }
    inspector.append(list);
    if(locked)inspector.append(el('small','진행 중인 경기를 마치면 슬롯을 변경할 수 있습니다.','desk-muted'));
    layout.append(dial,inspector);
    box.append(layout);
    return box;
  }
  function pitchTreePanel(c){
    const arsenal=ensureArsenal(c),locked=!!c.game;
    const box=group(`구종 계통 트리 · 구종 훈련 (습득 ${arsenal.learned.length}/${Object.keys(PITCH_CATALOG).length})`);
    box.id='pitchTreePanel';
    const curId=arsenal.learning,curInfo=curId?PITCH_CATALOG[curId]:null;
    const banner=el('div',null,'pt-learning-banner');
    if(curInfo){
      const xp=Math.round(arsenal.learnXp[curId]||0),req=curInfo.learnXp;
      const pct=Math.min(100,Math.round(xp/Math.max(1,req)*100));
      const head=el('div',null,'meter-top');
      head.append(el('span',`현재 습득 훈련 중 · ${curInfo.name}`),el('b',`${xp} / ${req} XP (${pct}%)`));
      const bar=el('div',null,'meter-bar'),fill=el('i');fill.style.width=pct+'%';bar.append(fill);
      banner.append(head,bar,button('구종 습득 계획 적용',()=>{
        if(mutate(save=>applyRoutine(save,'learn'),'주 2회 구종 훈련을 배정했습니다.'))trainerNavigate('week');
      },'plan-pitch',true));
    }else{
      banner.append(el('p','목표 구종을 고른 뒤 주 2회 훈련 계획을 적용할 수 있습니다.','desk-muted'));
    }
    box.append(banner);
    const branches=el('div',null,'pt-branches');
    for(const br of PITCH_BRANCHES){
      const col=el('div',null,'pt-branch');
      col.append(el('h4',br.name));
      const items=Object.values(PITCH_CATALOG).filter(p=>p.branch===br.id).sort((a,b)=>a.tier-b.tier);
      for(const info of items){
        const owned=arsenal.learned.includes(info.id);
        const learning=arsenal.learning===info.id;
        const canLearn=canLearnPitch(c,info.id);
        const xp=Math.round(arsenal.learnXp[info.id]||0);
        const card=el('div',null,'pt-node'+(owned?' is-owned':learning?' is-learning':canLearn?' is-open':' is-locked'));
        card.style.setProperty('--pitch-col',info.color);
        const top=el('div',null,'pt-node-head');
        top.append(el('strong',info.name),el('span',`${info.mph} mph`));
        const meta=el('small',`${info.breakLabel} · 체력 ${info.staminaCost.toFixed(2)} · ${strainBadgeText(info)}`,'pt-meta');
        card.append(top,meta);
        if(owned){
          card.append(el('span',info.id==='fast'?'★ 기본 구종 (8슬롯 배치)':'✓ 습득 완료','pt-state is-owned'));
        }else if(learning||canLearn){
          const pct=Math.min(100,Math.round(xp/Math.max(1,info.learnXp)*100));
          const bar=el('div',null,'stat10-bar'),fill=el('i');fill.style.width=pct+'%';bar.append(fill);
          const foot=el('div',null,'pt-foot');
          foot.append(el('small',`${xp}/${info.learnXp} XP`));
          if(learning){
            foot.append(el('span','훈련 중','pt-state is-learning'));
          }else{
            const pick=button('습득 목표 설정',()=>{
              if(mutate(save=>setLearningPitch(save,info.id),info.name+' 습득을 시작합니다.'))body.scrollTop=0;
            },'learn-'+info.id);
            pick.disabled=locked;
            foot.append(pick);
          }
          card.append(bar,foot);
        }else{
          const missing=info.prereq.filter(req=>!arsenal.learned.includes(req)).map(req=>PITCH_CATALOG[req]?.name||req);
          card.append(el('span','선행: '+missing.join(', '),'pt-state is-locked'));
        }
        col.append(card);
      }
      branches.append(col);
    }
    box.append(branches);
    return box;
  }

  let trainingView='week';
  const trainerTabs={week:'주간 계획',growth:'성장·목표',learn:'구종 습득',wheel:'구종 배치'};
  function trainerNavigate(page){
    trainingView=page;refresh();body.scrollTop=0;dialog.scrollTop=0;
    $('trainer-'+page)?.focus({preventScroll:true});
  }
  function trainingOverview(c){
    const {stats,ovr}=progressionSummary(c),stage=developmentStage(ovr);
    const readings=referenceReadings(stats);
    const box=el('section',null,'skillboard');
    const stamp=el('div',null,'skill-level');
    stamp.append(el('small',stage.title),el('strong','OVR '+ovr.toFixed(1)));
    const bar=el('div',null,'meter-bar'),fill=el('i');fill.style.width=stage.pct*100+'%';bar.append(fill);
    stamp.append(bar,el('small',stage.next+'까지 '+Math.max(0,stage.goal-ovr).toFixed(1)));
    box.append(stamp);
    const refs=[['fastball','포심','km/h',1],['exit','타구 속도','km/h',1],['sprint','1루 도달','초',2]];
    for(const [key,name,unit,precision] of refs){
      const card=el('div');
      const change=readings[key]-ROOKIE_READINGS[key],n=Math.abs(change).toFixed(precision);
      const val=el('strong',readings[key].toFixed(precision));val.append(el('small',' '+unit));
      card.append(el('small',name),val,el('small',Number(n)>0?'입단 대비 '+(change>0?'+':'−')+n+unit:'입단 기준'));
      box.append(card);
    }
    return box;
  }
  function weeklyTraining(c,locked){
    const p=c.pro,key=routineKey(p),advice=trainingAdvice(c),projection=forecastWeek(c),head=projection.days[0];
    const taskId=trainingDay(c),learn=p.arsenal.learning;
    const box=group('주간 계획'),title=box.querySelector('h3');
    box.id='routineEditor';
    title.textContent='훈련 효율 ×'+trainingQuality(p).toFixed(2);
    title.append(el('span','어깨 피로 '+Math.round(p.arm)+' / 100',p.arm>=48?'tired':''));
    const presets=el('div',null,'routine-presets');
    const change=(id,msg)=>mutate(save=>applyRoutine(save,id),msg);
    const coach=button('추천 적용 · '+routineNames[advice.id],()=>change('coach',advice.reason),'routine-coach');
    coach.title=advice.reason;coach.disabled=locked;presets.append(coach);
    for(const [id,label] of Object.entries(routineNames)){
      const b=button(label,()=>{
        if(id==='learn'&&!learn){trainerNavigate('learn');return;}
        change(id,label+' 계획을 적용했습니다.');
      },'routine-'+id);
      b.setAttribute('aria-pressed',String(id===key&&(id!=='learn'||!!learn)));b.disabled=locked;
      if(id==='learn'&&!learn)b.textContent='구종 선택 ›';
      presets.append(b);
    }
    box.append(presets);
    const week=el('div',null,'training-days');
    for(const day of projection.days){
      const i=day.weekday,dayName=trainingDays[i];
      const label=el('label',null,day===head?'upcoming':'');
      const caption=el('span',dayName);
      if(day.fixture)caption.append(el('small',day.fixture.home===p.team?day.fixture.away:day.fixture.home));
      const labels=['파워','컨택','구속','제구','변화구','회복','구종'];
      const menu=select(trainingNames.map((n,id)=>[id,labels[id]]),p.week[i],dayName+'요일 훈련');
      menu.id='weekday-'+i;menu.disabled=locked;
      menu.onchange=()=>mutate(save=>setWorkout(save,i,Number(menu.value)),dayName+'요일에 '+trainingNames[Number(menu.value)]+' 훈련을 배정했습니다.');
      label.append(caption,menu);week.append(label);
    }
    box.append(week);
    const row=el('div',null,'routine-tools');
    for(const [id,label,msg,off] of [
      ['autoRest','자동 회복 '+(p.autoRest?'켜짐':'꺼짐'),p.autoRest?'요일별 계획을 그대로 따릅니다.':'어깨 피로 48부터 그날만 회복으로 바꿉니다.'],
      ['save','내 계획 저장','현재 계획을 저장했습니다.'],['load','불러오기','저장한 계획을 적용했습니다.',!p.savedRoutine],
      ['undo','되돌리기','바로 전 계획으로 돌아갔습니다.',!p.previousRoutine]]){
      const b=button(label,()=>change(id,msg),'routine-'+id);
      b.disabled=locked||!!off;
      if(id==='autoRest'){b.setAttribute('aria-pressed',String(!!p.autoRest));b.title='피로가 48 이상인 날은 훈련 대신 회복합니다.';}
      row.append(b);
    }
    box.append(row);
    const projectionLabel=el('div',null,'training-projection');
    const {growth}=projection;
    const gains=growth.changes.map(r=>SUB_STAT_META[r.key].name+' +'+r.gain.toFixed(2)).join(' · ');
    projectionLabel.append(el('b','7일 훈련 예상   OVR +'+growth.delta.toFixed(2)),el('span',gains||'모든 능력치가 최고 수준입니다.'));
    if(learn){
      const id=learn,info=PITCH_CATALOG[id];
      projectionLabel.append(el('small',info.name+'   '+Math.floor(p.arsenal.learnXp[id]||0)+' → '+Math.floor(projection.arsenal.learnXp[id]||0)+' / '+info.learnXp+' XP'));
    }
    box.append(projectionLabel);
    const run=el('div',null,'routine-run');
    const task=trainingNames[head.task];
    const btn=button(taskId!=null?dayLabel(taskId)+' '+task+' 진행':locked?'경기 진행 중':'다음 일정까지 훈련 완료',()=>mutate(trainNext,task+' 훈련을 마쳤습니다.'),'trainDay',true);
    btn.disabled=taskId==null;run.append(btn);
    const hint=key==='learn'&&!learn?'목표 구종을 익혔습니다. 새 구종을 고르면 계획을 이어갑니다.':head.rest?'피로가 48 이상이어서 이번 훈련만 회복합니다.':head.planned===6&&!learn?'목표 구종이 없어 변화구를 훈련합니다.':locked?'현재 경기를 마치면 계획을 변경할 수 있습니다.':'출전하면 경기일까지 자동으로 훈련합니다.';
    run.append(el('small',hint+' 예상치에는 경기 결과가 포함되지 않습니다.'));box.append(run);
    if(p.lastTraining){
      const t=p.lastTraining,delta=t.progress?.changes[0],recent=t.learned?PITCH_CATALOG[t.learned].name+' 습득':
        delta?SUB_STAT_META[delta.key].name+' +'+delta.gain.toFixed(2):'훈련 완료';
      box.append(el('p',dayLabel(t.day)+' · '+trainingNames[t.task]+' · '+recent,'desk-muted'));
    }
    return box;
  }
  function training(c){
    const p=c.pro,meta=ensureMeta(c),locked=!!c.game,controls=seasonControls(c,proPlayer(c));
    const nav=el('div',null,'trainer-tabs');
    for(const [id,label] of Object.entries(trainerTabs)){
      const b=button(label,()=>trainerNavigate(id),'trainer-'+id);
      b.setAttribute('aria-pressed',String(trainingView===id));nav.append(b);
    }
    body.append(nav);
    if(trainingView==='learn'){body.append(pitchTreePanel(c));return;}
    if(trainingView==='wheel'){body.append(pitchWheelAllocator(c,'trainingWheelAllocator'));return;}
    body.append(trainingOverview(c),el('small','같은 힘으로 던지고 같은 속도로 정타를 쳤을 때의 기준 기록입니다.','assessment-note'));
    if(trainingView==='week'){
      body.append(weeklyTraining(c,locked));
      body.append(investments(c));return;
    }
    body.append(stats10Panel(c,controls));
    // Manager Trust & Season Goals
    const goalBox=group(p.world.year+' 시즌 목표 · 감독 신뢰도');
    const trustCard=el('div',null,'meter-card');
    const tTop=el('div',null,'meter-top');tTop.append(el('span','감독 신뢰도 (출장·중요 상황 기용 반영)'),el('b',Math.round(meta.trust)+' / 100'));
    const tBar=el('div',null,'meter-bar'),tFill=el('i');tFill.style.width=Math.min(100,meta.trust)+'%';tBar.append(tFill);
    trustCard.append(tTop,tBar);goalBox.append(trustCard);
    for(const g of meta.goals){
      const mc=el('div',null,'meter-card');
      const top=el('div',null,'meter-top');
      top.append(el('span',g.title),el('b',g.done?'달성 완료!':Math.round(g.progress)+' / '+g.target,g.done?'goal-done':''));
      const bar=el('div',null,'meter-bar'),fill=el('i');fill.style.width=Math.min(100,Math.round(g.progress/Math.max(1,g.target)*100))+'%';bar.append(fill);
      const sub=el('div',null,'meter-meta');
      sub.append(el('span','인센티브 '+money(g.rewardCash)+' · 신뢰 +'+g.rewardTrust+' · 지명도 +'+g.rewardFame),el('span',g.done?'정산 풀 반영됨':'진행 중'));
      mc.append(top,bar,sub);goalBox.append(mc);
    }
    body.append(goalBox,perkProgress(c));
  }
  function investments(c){
    const p=c.pro,locked=!!c.game;
    const invest=group('코치와 시설 · 보유금 '+money(p.cash));
    for(const [id,levels] of Object.entries(facilities)){
      const level=p[id],next=levels[level+1],line=el('div',null,'investment');
      line.append(el('strong',levels[level][0]),el('small',id==='trainer'?'코칭 스태프':'개인 훈련 시설'));
      if(next){
        const canBuy=!locked&&p.cash>=next[1];
        if(canBuy){
          line.append(button(next[0]+' 구매 · '+money(next[1]),()=>mutate(c=>buyUpgrade(c,id),'다음 훈련부터 새 효율을 적용합니다.'),'buy-'+id,false));
        }else{
          line.append(el('p',`다음 단계: ${next[0]} (${money(next[1])} 필요 · 보유금 ${money(p.cash)})`,'desk-muted'));
        }
        line.append(el('small','업그레이드 후 훈련 '+trainingQuality({...p,[id]:level+1}).toFixed(2)+'배'));
      }else{
        line.append(el('small','최고 단계 완료'));
      }
      invest.append(line);
    }
    return invest;
  }

  function consumeUnreadNews(c){
    if(!c?.pro)return;
    const unread=ensureMeta(c).news.filter(n=>!n.read);
    if(!unread.length)return;
    freshNewsIds=new Set(unread.map(n=>n.id));
    app.changeCareer(c2=>{
      let changed=false;
      for(const n of ensureMeta(c2).news){if(markNewsRead(c2,n.id))changed=true;}
      return changed;
    },true);
  }

  function media(c){
    const p=c.pro,meta=ensureMeta(c),tier=fameTier(meta.fame),center=clubhouseActionCenter(c);
    const unclaimed=Math.round((meta.merch.unclaimed||0)+(meta.sponsors.unclaimed||0));
    const look=getLook(p.team,proPlayer(c));
    const playerCtx={team:p.team,name:p.name,number:p.number,look,hands:c.hands};
    body.append(hero('press',tier.name+' · 지명도 '+Math.round(meta.fame)+'/100',p.name+' 브랜드 & 미디어',
      '팬 '+meta.fans.toLocaleString('ko-KR')+'명 · 굿즈 누적 판매 '+meta.merch.totalSales.toLocaleString('ko-KR')+'개 · 핫 스트릭 배수 ×'+meta.merch.hotFactor.toFixed(2)));

    const kpis=el('div',null,'kpi-strip');
    for(const [label,val,sub] of [
      ['지명도 등급',tier.name,'지명도 '+Math.round(meta.fame)+' / 100'],
      ['누적 팬 수',meta.fans.toLocaleString('ko-KR')+'명','굿즈 수요 ×'+tier.demand.toFixed(2)],
      ['누적 굿즈 수익',money(meta.merch.totalRevenue),'최근 정산 +'+money(meta.merch.lastWeekRevenue)],
      ['미수령 인센티브',money(unclaimed),'굿즈 '+money(meta.merch.unclaimed)+' + 스폰서 '+money(meta.sponsors.unclaimed)]
    ]){
      const box=el('div',null,'kpi-box');box.append(el('span',label),el('strong',val),el('small',sub));kpis.append(box);
    }
    body.append(kpis);

    const cols=pair();
    // Merch & Claim
    const merchBox=group('내 굿즈 판매 & 로열티 정산');
    for(const [key,label] of merchLabels){
      row(merchBox,label,(meta.merch[key]||0).toLocaleString('ko-KR')+'개 판매');
    }
    row(merchBox,'미수령 로열티·보너스',money(unclaimed));
    if(unclaimed>0&&!c.game){
      const claimBtn=button(money(unclaimed)+' 인센티브 정산 받기',()=>{
        let paid=null;
        mutate(c=>{paid=claimIncentives(c);return paid?.ok;},'');
        if(paid?.ok)refresh(money(paid.amount)+' 인센티브를 계좌로 정산받았습니다.');
      },'claimIncentivesBtn',true);
      const cAct=actions();cAct.append(claimBtn);merchBox.append(cAct);
    }else{
      merchBox.append(el('p','현재 수령 대기 중인 인센티브가 없습니다.','desk-muted'));
    }

    // Sponsors — ONLY show active contracts + ACTUALLY signable offers! Zero un-signable trap buttons!
    const spBox=group('스폰서 계약');
    const activeSponsors=SPONSOR_CATALOG.filter(sp=>meta.sponsors.active.includes(sp.id));
    if(center.signableSponsors.length){
      for(const sp of center.signableSponsors){
        const line=el('div',null,'investment signable-offer');
        line.append(el('strong','★ '+sp.name+' · 즉시 계약 가능'),
          el('small','로열티 +'+Math.round(sp.royaltyBoost*100)+'% · 계약금 '+money(sp.signingBonus)),
          el('p','달성 보너스('+sponsorMetricLabels[sp.metric]+' '+sp.target+'): '+money(sp.milestoneBonus),'desk-muted'));
        line.append(button('스폰서 계약 체결',()=>mutate(c=>signSponsor(c,sp.id).ok,sp.name+'와 스폰서 계약을 맺었습니다!'),'sponsor-'+sp.id,true));
        spBox.append(line);
      }
    }
    for(const sp of activeSponsors){
      const done=!!meta.sponsors.milestones?.[p.world.year+'-'+sp.id];
      const line=el('div',null,'investment');
      line.append(el('strong',sp.name+' · 계약 중'),
        el('small','로열티 +'+Math.round(sp.royaltyBoost*100)+'% · '+(done?'마일스톤 달성 완료':'마일스톤 진행 중')));
      spBox.append(line);
    }
    if(!center.signableSponsors.length&&!activeSponsors.length){
      spBox.append(el('p','현재 체결 가능한 스폰서 제안이 없습니다.','desk-muted'));
    }
    if(center.lockedNextSponsor){
      const lk=center.lockedNextSponsor;
      spBox.append(el('p',`다음 스폰서 해금 목표: ${lk.name} (지명도 ${Math.round(lk.curFame)}/${lk.needFame} · 팬 ${lk.curFans.toLocaleString('ko-KR')}/${lk.needFans.toLocaleString('ko-KR')})`,'desk-muted next-unlock-hint'));
    }
    cols.append(merchBox,spBox);body.append(cols);

    // Sports Newspaper with Custom Player Sports Photos (8 dynamic templates!)
    const newsBox=group('하버 스포츠 데일리 · 내 선수 보도사진 & 팬 반응');
    newsBox.id='desk-news-box';
    if(!meta.news.length){
      newsBox.append(el('p','첫 경기를 치르면 내 선수의 경기 보도사진과 팬 반응이 실립니다.','desk-muted'));
    }else{
      const ordered=[
        ...meta.news.filter(n=>freshNewsIds.has(n.id)),
        ...meta.news.filter(n=>!freshNewsIds.has(n.id))
      ];
      for(const n of ordered.slice(0,12)){
        const isFresh=freshNewsIds.has(n.id);
        const artBox=el('article',null,'news-article'+(isFresh?' unread':''));
        const photoUrl=getNewsPhotoDataUrl(n,{...playerCtx,opponent:n.opponent});
        if(photoUrl){
          const fig=el('div',null,'news-photo-wrap');
          const img=el('img',null,'news-photo');img.src=photoUrl;img.alt=n.headline;img.loading='lazy';
          fig.append(img);
          if(isFresh)fig.append(el('span','NEW','news-new-badge'));
          artBox.append(fig);
        }
        const head=el('div',null,'news-head');
        head.append(el('span',n.tag,'news-tag'),el('span',dayLabel(n.day)+' · '+n.reporter,'news-date'));
        artBox.append(head,el('h4',n.headline),el('p',n.lead+' '+n.body));
        if(n.comments?.length){
          const cm=el('div',null,'fan-comments');
          for(const txt of n.comments)cm.append(el('span','💬 '+txt));
          artBox.append(cm);
        }
        newsBox.append(artBox);
      }
    }
    body.append(newsBox);

    // Trophy, Awards & Career Milestones Cabinet
    const aw=group('수상 · 커리어 마일스톤 트로피실 ('+meta.milestones.length+' / '+MILESTONE_CATALOG.length+')');
    if(meta.awards.length){
      const list=el('div');
      for(const a of meta.awards)list.append(el('span','★ '+a.year+' '+a.title+' ('+a.detail+')','award-pill'));
      aw.append(list);
    }
    const mGrid=el('div',null,'milestone-grid');
    const unlockedIds=new Set(meta.milestones.map(m=>m.id));
    for(const m of MILESTONE_CATALOG){
      const done=unlockedIds.has(m.id);
      const card=el('div',null,'milestone-card'+(done?' unlocked':''));
      card.append(el('strong',(done?'★ ':'○ ')+m.title),el('small',done?m.detail+' (+'+money(m.rewardCash)+')':m.detail));
      mGrid.append(card);
    }
    aw.append(mGrid);body.append(aw);
  }

  function contract(c){
    const p=c.pro,choices=contractBoard(c),term=p.contractTerm;
    const first=choices[0],winter=first?.winter;
    if(first){
      const head=el('div',null,'market-head');
      const info=el('div');
      info.append(el('h3',winter?'다음 시즌 협상':'트레이드 제안'),
        el('p',winter?'지난 시즌 순위와 새 계약을 비교하세요.':'연봉 '+money(p.salary)+'은 유지됩니다. 세 구단 모두 3번 타자로 출전합니다.'));
      head.append(info,el('strong',windowText(first)));body.append(head);
      const grid=el('div',null,'contract-grid');
      for(const o of choices){
        const chosen=reviewOffer===o.key,id=o.stay?'stayTeam':'offer-'+o.team;
        const box=el('article',null,'market-choice'+(chosen?' reviewing':''));
        const heading=el('div',null,'market-club');
        const crest=el('span');crest.innerHTML=teamCrestSVG(o.team,46);crest.setAttribute('aria-hidden','true');
        const label=el('div'),race=o.race;
        label.append(el('small',o.current?winter?'재계약':'현재 구단':winter?'FA 제안':'이적 제안'),el('strong',clubLabel(o.team)));
        heading.append(crest,label);box.append(heading);
        const record=el('div',null,'market-race');
        record.append(el('strong',race.division+' '+race.rank+'위 · '+raceLabel(race)),el('span',race.wins+'승 '+race.losses+'패  ·  득실 '+(race.diff>0?'+':'')+race.diff));
        box.append(record);
        const detail=el('div',null,'market-detail');
        row(detail,'보직',duties[o.duty]+' · '+o.remaining+'경기');
        row(detail,'등판',turnLabel(o));
        row(detail,winter?'연봉':'잔여 급여',money(o.pay));
        if(winter)row(detail,'계약금',money(o.bonus));
        const option=el('div',null,'market-incentive');
        option.append(el('small',o.stay?'현 계약 옵션':'계약 후 정규 시즌'),el('b',optionText(o.term,o.stay)));
        box.append(detail,option);
        const action=button(chosen?o.stay?'이번 시즌 잔류 확정':o.team+(o.current?' 재계약 확정':' 이적 확정'):o.stay?'잔류 검토':'제안 검토',()=>{
          if(!chosen){
            reviewOffer=o.key;refresh();
            // The same Enter that opened the review must not sign a contract.
            const back=$('offerBack'),choice=back.closest('.market-choice');
            back.focus({preventScroll:true});
            const reveal=choice.offsetHeight<=body.clientHeight?choice:back.closest('.contract-sign');
            reveal.scrollIntoView({block:'center',inline:'nearest'});return;
          }
          reviewOffer=null;
          const ok=mutate(save=>o.stay?declineTrades(save,o.key):acceptOffer(save,o.team,o.key),clubLabel(o.team)+(o.stay?' 잔류를 확정했습니다.':'과 계약했습니다.'));
          if(ok){
            divisionIndex=Math.max(0,divisions.findIndex(d=>d.teams.includes(o.team)));
            body.scrollTop=0;$('contractNext')?.focus({preventScroll:true});
          }
        },id,chosen);
        action.setAttribute('aria-label',clubLabel(o.team)+' '+action.textContent);
        if(chosen){
          const review=el('div',null,'contract-sign');
          const detail=el('p',decisionNote(o,p));detail.id='decisionNote';detail.setAttribute('role','status');
          action.setAttribute('aria-describedby',detail.id);
          const back=button('취소',()=>{reviewOffer=null;refresh();$(id)?.focus();},'offerBack');
          back.setAttribute('aria-describedby','decisionNote');
          review.append(detail,back,action);box.append(review);
        }else box.append(action);
        grid.append(box);
      }
      body.append(grid);
    }
    const cash=group('수입과 지출');row(cash,'보유금',money(p.cash));row(cash,'누적 수입',money(p.income));
    for(const l of p.ledger.slice(0,6))row(cash,dayLabel(l.day)+' · '+l.reason,(l.amount>0?'+':'−')+money(Math.abs(l.amount)));
    const career=group(clubLabel(p.team)+' · '+duties[p.duty]);
    if(!first)career.append(el('p',marketNote(c),'desk-muted'));
    row(career,'시즌 연봉',money(p.salary));
    if(term)row(career,p.world.post&&!term.paid?'미달성':'계약 옵션',optionText(term,true));
    for(const t of (p.transactions||[]).slice(0,4))row(career,t.year+'년 '+t.kind,t.from===t.to?t.to:t.from+' → '+t.to);
    if(!first)career.append(button('경기 일정으로',()=>navigate('schedule'),'contractNext',true));
    const columns=pair();columns.append(career,cash);body.append(columns);
    if(p.history.length){const old=group('지난 시즌 연대기');for(const h of p.history){
      row(old,h.year+' · '+clubLabel(h.team)+' · '+h.w+'승 '+h.l+'패','우승 '+clubLabel(h.champion));
      if(h.line){row(old,'타격',battingLine(h.line));row(old,'투구',pitchingLine(h.line));}
      if(h.awards?.length){row(old,'시즌 수상',h.awards.map(a=>a.title).join(' · '));}
    }body.append(old);}
  }

  function gallery(c){
    const p=c.pro,meta=ensureMeta(c),gal=meta.gallery,snap=gallerySnapshot(c);
    const tier=lockerTierFor(gal.lockerLevel),next=nextLockerTier(gal.lockerLevel);
    const owned=new Set(gal.unlocked);
    // A studio purchase may have come from the unowned list, or from
    // a different grade. Keep every filter that still matches the photo.
    const viewing=PINUP_BY_ID[galViewing];
    if(viewing&&owned.has(viewing.id)){
      if(galOwn==='locked')galOwn='owned';
      if(galTier!=='all'&&galTier!==viewing.tier)galTier='all';
      if(galHeroine!=='all'&&galHeroine!==viewing.heroine)galHeroine='all';
    }
    const filtered=filteredAlbum(owned,galleryNew,galHeroine,galTier,galOwn);
    const perPage=12,totalPages=Math.max(1,Math.ceil(filtered.length/perPage));
    const shownIndex=galViewing?filtered.findIndex(card=>card.id===galViewing):-1;
    if(shownIndex>=0)galPage=Math.floor(shownIndex/perPage);
    galPage=Math.min(totalPages-1,galPage);
    const slice=filtered.slice(galPage*perPage,(galPage+1)*perPage);

    // 1. Locker Room 4-Tier Upgrade & Wall Poster Frame Slots
    const lockerBox=group(`개인 라커룸 · Lv.${tier.level} ${tier.name} (액자 ${tier.slots}개 · 보유금 ${money(p.cash)})`);
    lockerBox.append(el('p',tier.sub+' · 사진을 열어 전시할 액자를 고르세요.','desk-muted'));
    const upActs=actions();
    if(next){
      const bonus=next.bonusCard?PINUP_BY_ID[next.bonusCard]:null;
      const b=button('',()=>{
        let res=null;
        mutate(c=>{res=upgradeLocker(c);return res?.ok;},'');
        if(res?.ok)refresh(`Lv.${next.level} ${next.name} 오픈! 벽면 액자 ${next.slots}개 확장${bonus?' + 특전 화보 ['+bonus.title+'] 해금!':''}`);
        else refresh(res?.reason||'업그레이드할 수 없습니다.');
      },'upgradeLockerBtn',true);
      b.classList.add('studio-cta');
      b.append(el('strong',`라커룸 Lv.${next.level} ${next.name} 업그레이드`),el('small',`${money(next.cost)} · 액자 ${next.slots}개 확장`));
      b.disabled=p.cash<next.cost;
      upActs.append(b);
    }else{
      upActs.append(el('span','★ 최고 등급 프랜차이즈 로열 VIP 라커룸 (벽면 8액자 풀 확장 완료)','desk-muted'));
    }
    const quote=nextRandomStudioQuote(c,galHeroine==='all'?null:galHeroine);
    const scopeName=galHeroine==='all'?'전체 인물':HEROINES.find(h=>h.id===galHeroine)?.name;
    const randBtn=button('',()=>{
      let res=null;
      mutate(c=>{res=buyRandomStudioShoot(c,galHeroine==='all'?null:galHeroine);return res?.ok;},'');
      if(res?.ok){galViewing=res.card.id;refresh(`새 스튜디오 화보 해금! [${res.card.heroineName}] ${res.card.title} (${money(res.price)})`);}
      else refresh(res?.reason||'촬영할 수 없습니다.');
    },'studioRandomBtn');
    randBtn.classList.add('studio-cta');
    if(quote.available){
      randBtn.append(
        el('strong',`📸 포토 스튜디오 랜덤 촬영 · ${money(quote.price)}`),
        el('small',`정가 ${money(quote.regularPrice)} · 15% 할인 · SP 유료 전용 · ${scopeName}`)
      );
    }else{
      randBtn.append(
        el('strong',quote.minLockerNeeded>gal.lockerLevel?`🔒 라커룸 Lv.${quote.minLockerNeeded} 업그레이드 필요`:'✓ 포토 스튜디오 SP 화보 모두 보유'),
        el('small','경기와 훈련으로 175장 수집')
      );
    }
    randBtn.disabled=!quote.available||!!c.game||p.cash<quote.price;
    upActs.append(randBtn);
    lockerBox.append(upActs);
    lockerBox.append(el('p','경기와 훈련 기록으로 175장을 모을 수 있습니다. SP 사진 35장은 게임 속 연봉으로 구매할 수 있습니다.','desk-muted'));

    // Wall Frame Slot Strip (2 / 4 / 6 / 8 slots)
    const slotStrip=el('div',null,'locker-slots');
    if(galSlot>=tier.slots)galSlot=0;
    for(let i=0;i<tier.slots;i++){
      const cid=gal.frames[i],card=PINUP_BY_ID[cid];
      const sb=document.createElement('button');sb.type='button';sb.className='locker-slot';
      sb.setAttribute('aria-pressed',String(i===galSlot));
      const thumb=el('img');if(card)thumb.src=card.thumbUrl;thumb.alt=card?card.title:'빈 슬롯';thumb.loading='lazy';
      thumb.onerror=()=>{thumb.style.opacity='.2';};
      const tag=i===6?'★ 중앙 초대형':'슬롯 '+(i+1);
      sb.append(thumb,el('small',tag),el('strong',card?card.title:'비어 있음'));
      sb.onclick=()=>{app.playUI?.('click');galSlot=i;refresh(`${tag} 선택`);};
      slotStrip.append(sb);
    }
    lockerBox.append(slotStrip);
    if(gal.frames[galSlot])lockerBox.append(button('선택한 액자 비우기',()=>mutate(save=>setLockerFrame(save,galSlot,null),'액자를 비웠습니다.'),'clearPhoto'));

    // 2. Full-size photo and frame controls
    if(galViewing&&PINUP_BY_ID[galViewing]){
      const card=PINUP_BY_ID[galViewing],isOwned=owned.has(card.id),tm=TIER_META[card.tier]||TIER_META.N;
      const backdrop=el('div',null,'pinup-modal-backdrop');backdrop.id='pinupModalBackdrop';
      backdrop.onclick=e=>{if(e.target===backdrop)closePhoto();};
      const modal=el('div',null,'pinup-modal');modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label',card.title);
      const head=el('div',null,'pinup-modal-head');
      const headCopy=el('div');headCopy.setAttribute('aria-live','polite');
      headCopy.append(el('small',`#${String(card.no).padStart(3,'0')} · ${tm.label} · ${card.heroineName}`),el('h4',card.title));
      const closeX=button('×',()=>{app.playUI?.('back');closePhoto();},'pinupModalClose');
      closeX.className='pinup-modal-close';closeX.setAttribute('aria-label','화보 닫기');
      head.append(headCopy,closeX);
      const wrap=el('div',null,'pinup-lightbox');
      if(isOwned){
        const img=el('img');img.src=card.fullUrl;img.alt=card.heroineName+' · '+card.title;
        img.draggable=false;
        // Leave vertical scrolling and two-finger zoom to the browser.
        let swipe=null;
        img.onpointerdown=e=>{
          if(e.pointerType!=='touch'||!e.isPrimary){swipe=null;return;}
          swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
        };
        img.onpointercancel=()=>{swipe=null;};
        img.onpointerup=e=>{
          if(!swipe||e.pointerId!==swipe.id)return;
          const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;swipe=null;
          if(Math.abs(dx)>46&&Math.abs(dx)>Math.abs(dy)*1.5)$(dx<0?'photo-next':'photo-prev')?.click();
        };
        wrap.append(img);
      }else{
        const locked=el('div',null,'pinup-locked-stage');
        const progress=cardProgressInfo(card,snap);
        if(card.rule?.kind==='studio'){
          locked.append(el('strong','스튜디오 촬영'),el('p','게임 내 보유금 '+money(p.cash)));
        }else{
          locked.append(el('strong','획득 조건'),el('p',card.hint));
          if(progress.text&&progress.text!==card.hint)locked.append(el('small',progress.text));
        }
        wrap.append(locked);
      }
      const info=el('div',null,'pinup-lightbox-info');
      const sequence=photoSequence(filtered,owned,card.id);
      if(sequence){
        const pager=el('div',null,'photo-steps');
        const move=id=>{app.playUI?.('tab');galViewing=id;refresh();};
        const number=el('span',sequence.number+' / '+sequence.total);
        number.setAttribute('aria-label','보유 사진 '+sequence.total+'장 중 '+sequence.number+'번째');
        pager.append(button('‹ 이전',()=>move(sequence.prev),'photo-prev'),number,button('다음 ›',()=>move(sequence.next),'photo-next'));
        info.append(pager);
      }
      if(isOwned)info.append(el('small',card.hint));
      const act=actions();
      if(isOwned){
        const dest=select(Array.from({length:tier.slots},(_,i)=>[i,'액자 '+(i+1)+(gal.frames[i]?' · '+PINUP_BY_ID[gal.frames[i]]?.title:' · 빈 자리')]),galSlot,'사진을 걸 액자');
        const mount=button('',()=>{
          const current=gal.frames[galSlot]===card.id;
          mutate(c=>setLockerFrame(c,galSlot,current?null:card.id),
            current?'액자를 비웠습니다.':(galSlot+1)+'번 액자에 사진을 걸었습니다.');
        },'mountPinupBtn',true);
        const update=()=>{
          galSlot=Number(dest.value);
          mount.textContent=gal.frames[galSlot]===card.id?'액자 비우기':gal.frames[galSlot]?'사진 교체':'액자에 걸기';
        };
        dest.onchange=update;update();
        act.append(dest,mount);
      }else if(card.rule?.kind==='studio'){
        const buy=button(`촬영 의뢰 · ${money(card.price)}`,()=>{
          let res=null;
          mutate(c=>{res=buyStudioShoot(c,card.id);return res?.ok;},'');
          if(res?.ok)refresh(`[${card.title}] 촬영 완료! 바로 라커룸 벽면에 걸 수 있습니다.`);
          else refresh(res?.reason||'촬영할 수 없습니다.');
        },'buyPinupBtn',true);
        buy.disabled=!!c.game||p.cash<card.price||gal.lockerLevel<card.lockerMin;
        if(buy.disabled)info.append(el('small',c.game?'경기 후 구매할 수 있습니다.':gal.lockerLevel<card.lockerMin?'라커룸 Lv.'+card.lockerMin+' 필요':'보유금이 부족합니다.'));
        act.append(buy);
      }
      if(act.childElementCount)info.append(act);
      if(info.childElementCount)wrap.append(info);
      else wrap.classList.add('photo-condition');
      modal.append(head,wrap);backdrop.append(modal);body.append(backdrop);
    }

    // 3. 210-Card Collectible Pin-Up Album with Heroine / Tier / Ownership Filters & Pagination
    const album=group('사진첩   '+owned.size+' / '+PINUP_CATALOG.length);
    const people=[['all','전체 인물'],...HEROINES.map(h=>[h.id,h.name])];
    const grades=[['all','전체 등급'],['N','N 구장'],['R','R 누적'],['SR','SR 스카우트'],['SSR','SSR 대기록'],['LOVE','EX 기념'],['SP','SP 스튜디오']];
    const kept=[['all','전체'],['owned','보유'],['locked','미보유']];
    const narrow=el('div',null,'album-compact');
    for(const [id,items,selected,label,choose] of [
      ['person',people,galHeroine,'사진 인물',v=>galHeroine=v],['grade',grades,galTier,'사진 등급',v=>galTier=v]]){
      const pick=select(items,selected,label);pick.id='album-'+id;
      pick.onchange=()=>{choose(pick.value);galPage=0;refresh();};narrow.append(pick);
    }
    const wide=el('div',null,'album-wide');
    for(const [items,selected,choose] of [[people,galHeroine,v=>galHeroine=v],[grades,galTier,v=>galTier=v]]){
      const bar=el('div',null,'pinup-filters');
      for(const [id,label] of items){
        const b=button(label,()=>{choose(id);galPage=0;refresh();});
        b.setAttribute('aria-pressed',String(selected===id));bar.append(b);
      }
      wide.append(bar);
    }
    const own=el('div',null,'pinup-filters album-ownership');
    for(const [id,label] of kept){
      const b=button(label,()=>{galOwn=id;galPage=0;refresh();},'album-'+id);
      b.setAttribute('aria-pressed',String(galOwn===id));own.append(b);
    }
    const filters=el('div',null,'album-tools');filters.append(wide,narrow,own);album.append(filters);

    const grid=el('div',null,'pinup-grid');
    for(const card of slice){
      const isOwned=owned.has(card.id),tm=TIER_META[card.tier]||TIER_META.N;
      const mountedAt=gal.frames.indexOf(card.id);
      const item=document.createElement('button');item.type='button';
      item.className='pinup-card'+(isOwned?' owned':' locked');
      item.dataset.photo=card.id;
      const media=el('div',null,'pinup-thumb-wrap');
      const img=el('img');img.src=card.thumbUrl;img.alt='';img.loading='lazy';
      img.onerror=()=>{img.style.display='none';};
      const badge=el('span',tm.short,'pinup-tier-tag');badge.style.color=tm.color;badge.style.background=tm.bg;
      media.append(img,badge);
      if(galleryNew.has(card.id))media.append(el('span','새 사진','new-photo'));
      if(mountedAt>=0)media.append(el('span','전시 #'+(mountedAt+1),'pinup-mounted-tag'));
      if(!isOwned)media.append(el('span','🔒','pinup-lock-icon'));
      const prog=cardProgressInfo(card,snap);
      item.append(media,el('strong',card.title),el('small',isOwned?card.heroineName+' · #'+String(card.no).padStart(3,'0'):card.hint+(prog.text&&prog.text!==card.hint?' ('+prog.text+')':'')));
      item.onclick=()=>{app.playUI?.('click');galViewing=card.id;refresh();};
      grid.append(item);
    }
    album.append(grid);
    if(totalPages>1){
      const pager=actions();
      const move=by=>{
        galPage=Math.max(0,Math.min(totalPages-1,galPage+by));refresh();
        const photo=body.querySelector('.pinup-grid button');
        photo?.focus({preventScroll:true});body.scrollTop=0;
      };
      const prev=button('← 이전',()=>move(-1),'album-prev');prev.disabled=galPage<=0;
      const nextB=button('다음 →',()=>move(1),'album-next');nextB.disabled=galPage>=totalPages-1;
      pager.append(prev,el('span',`${galPage+1} / ${totalPages} 페이지`,'desk-muted'),nextB);
      album.append(pager);
    }
    if(!slice.length)album.append(el('p','선택한 조건에 맞는 사진이 없습니다.','desk-muted'));
    body.append(album,lockerBox);
  }

  function journal(c){
    const p=c.pro,e=p.journal.find(e=>e.key===chosenEntry)||p.journal[0];if(!e)return;
    body.append(hero(e.art,dayLabel(e.day,true),e.title),el('p',e.body,'journal-copy'));
    if(!p.planChoice||p.seen.roadtalk&&!p.seen.roadreply){
      const opening=!p.planChoice,choice=group(opening?'첫 코치 면담 · 어느 훈련에 시간을 쓸까?':'원정 열 경기째 · 오늘 밤의 선택');
      const opts=opening?[['balance','투타 균형'],['bat','타격 집중'],['arm','투구 집중']]:[['rest','팔 휴식 · 피로 −16'],['video','영상 분석 · 컨택·제구 +0.7']];
      for(const [id,label] of opts){const b=button(label,()=>{chosenEntry=null;mutate(c=>opening?chooseFocus(c,id):roadMeeting(c,id),'선택이 선수 기록에 남았습니다.');},'story-'+id);b.disabled=!!c.game;choice.append(b);}
      body.append(choice);
    }
    const archive=group('일지 다시 보기');for(const entry of p.journal){
      const b=button(dayLabel(entry.day)+'   '+entry.title,()=>{chosenEntry=entry.key;refresh();dialog.scrollTop=0;});b.className='entry-link';b.setAttribute('aria-pressed',String(e.key===entry.key));archive.append(b);
    }body.append(archive);drawSlots(body);
  }

  function render(){
    body.replaceChildren();tabs.replaceChildren();
    if(creating){creation();return;}
    const c=app.profile().career,p=c.pro;if(!p){creating=true;creation();return;}
    const meta=ensureMeta(c),tier=fameTier(meta.fame);
    $('deskHeading').textContent=p.name+'의 커리어';
    $('deskClub').textContent=p.world.year+' · '+clubLabel(p.team)+' · '+tier.name+' · 팬 '+meta.fans.toLocaleString('ko-KR')+'명 · '+handsLabel(c.hands);
    tabs.hidden=false;
    const badges={
      media:meta.news.some(news=>!news.read)?'•':0,
      contract:offers(c).length,
      gallery:meta.gallery.recentUnlocks.length
    };
    if(!Object.hasOwn(sectionNames,tab))tab='schedule';
    for(const [id,label] of Object.entries(sectionNames)){
      const b=button('',()=>navigate(id),'tab-'+id);
      b.append(el('span',label));
      if(badges[id]){
        b.classList.add('has-alert');
        b.append(el('span',String(badges[id]),'tab-badge pulse-badge'));
      }
      b.setAttribute('aria-pressed',String(id===tab));tabs.append(b);
    }
    const activeTabBtn=tabs.querySelector('[aria-pressed=true]');
    if(activeTabBtn&&dialog.open)activeTabBtn.scrollIntoView({inline:'center',block:'nearest',behavior:'auto'});
    ({schedule,gallery,training,media,contract,journal})[tab](c);
    if(tab==='schedule'&&$('enterScreen').disabled){
      for(const b of body.querySelectorAll('#deskEnterScreen,#wbcEnterScreen,#allStarEnterScreen')){
        b.disabled=true;b.textContent='구장 준비 중';
      }
    }
    if(animateNext){
      animateNext=false;
      body.classList.remove('tab-enter');void body.offsetWidth;body.classList.add('tab-enter');
    }
  }
  // A player can browse a season or sign a rookie while the field loads.
  // Refresh only the launch controls' page, preserving the selected batch.
  function ready(){
    if(!dialog.open||creating||tab!=='schedule')return;
    const batch=body.querySelector('[aria-label="위임할 경기 수"]')?.value;
    const focus=document.activeElement?.id,y=body.scrollTop;
    render();
    const select=body.querySelector('[aria-label="위임할 경기 수"]');
    if(batch&&select)select.value=batch;
    if(focus)$(focus)?.focus({preventScroll:true});
    body.scrollTop=y;
  }
  return {open,ready,get visible(){return dialog.open;}};
}
