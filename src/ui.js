import {clubs,players,sliderGroups,statLabels,statValue,grades,stageName,seasonLine,salary,getCareer,playerHands,handsLabel,opponent,defaults,VR_RESOLUTION_LIST,VR_RESOLUTION_PRESETS,VR_FOVEATION_LIST,VR_FOVEATION_PRESETS,VR_DISTANCE_LIST,VR_DISTANCE_PRESETS} from './league.js';
import {HANDLING,handlingKeys,batReadyKeys,RELEASE_MODES,releaseKeys,courseMiss} from './diamond-input.js';
import {resetTutorials,TUTORIAL_CARDS} from './tutorial.js';
import {clubKit} from './appearance.js';
import {pitchTypes} from './physics.js';
import {strainTier} from './pitches.js';
import {createLocker} from './locker.js';
import {drawPitchMap} from './duel-view.js';
import {controlState,courseTransform} from './screen-play.js';
import {createProDesk} from './pro-desk.js';
import {createOpening} from './opening.js';
import {upcoming,dayLabel,clubLabel} from './season.js';
import {duties,money} from './pro-career.js';
import {marketWindow} from './transfer-market.js';
import {ensureMeta,fameTier,wbcFixture,allStarFixture} from './career-meta.js';
import {STADIUM_LIST,STADIUM_LABELS,STADIUM_THEMES,WEATHER_LIST,WEATHER_LABELS,WEATHER_PRESETS,stadiumForClub,resolveWeather} from './stadiums.js';
import {teamCrestMeta,teamCrestSVG} from './team-crests.js';
const $=id=>document.getElementById(id);
const nameOf=code=>clubLabel(code);
function node(tag,content,cls){const n=document.createElement(tag);if(content!==undefined)n.textContent=content;if(cls)n.className=cls;return n;}
export function createUI(app){
 let tab=0,timer,vr=false,activeDialog=null,selecting=null,afterEquip=null;
 const settings=app.settings;
 const tutorialBanner=node('aside');
 tutorialBanner.id='firstTurnTutorial';
 tutorialBanner.hidden=true;
 tutorialBanner.setAttribute('aria-live','polite');
 tutorialBanner.className='first-guide';
 $('gameDock').prepend(tutorialBanner);
 let shownTutorial=null;
 function tutorial(card,onDismiss){
   if(card===shownTutorial)return;
   shownTutorial=card;tutorialBanner.hidden=!card;tutorialBanner.replaceChildren();
   document.body.classList.toggle('has-guide',!!card);
   if(!card)return;
   const title=node('strong',card.title);
   const list=node('ul');
   const lines=card===TUTORIAL_CARDS.bat
     ?[isTouchUI()?'드래그로 조준하고 공에 맞춰 탭하세요.':'마우스로 조준하고 공에 맞춰 클릭하세요.','승부처에서는 타석 목표를 고를 수 있어요.']
     :['민트색 마름모가 포수의 사인입니다.','코스판에서 조준한 뒤 투구 버튼을 눌렀다 놓으세요.'];
   list.append(...lines.map(line=>node('li',line)));
   const confirm=node('button','확인','glass');
   confirm.type='button';confirm.onclick=()=>onDismiss();
   confirm.style.minHeight='44px';
   tutorialBanner.append(title,list,confirm);
 }

 const sDialog=$('settingsDialog'), pDialog=$('playerDialog');
 const locker=createLocker(app.preview);
 const office=createProDesk(app);
 const opening=createOpening({...app,openCareer:office.open});
 app.openCinematic=opening.openCinematic;
 const roleButtons={bat:$('roleBat'),pitch:$('rolePitch')};
 for(const [id,role] of Object.entries(roleButtons))role.onclick=()=>{app.playUI?.('click');app.changeRole(id);};
 const modeButtons={career:$('modeCareer'),six:$('modeSix')};
 for(const [mode,button] of Object.entries(modeButtons))button.onclick=()=>{app.playUI?.('tab');app.changeMode(mode);};
 $('enterVR').onclick=()=>{app.playUI?.('confirm');app.startVR();}; $('enterScreen').onclick=()=>{app.playUI?.('confirm');app.startScreen();};
 $('returnHome').onclick=()=>{app.playUI?.('back');app.leave();};
 $('openingOpen')?.addEventListener('click',()=>{app.playUI?.('tab');opening.openCinematic();});
 $('settingsOpen').onclick=()=>{app.playUI?.('click');openSettings();}; $('playerOpen').onclick=()=>{
   app.playUI?.('click');
   const p=app.profile();if(p.mode==='career'&&!p.career.pro)office.open(()=>openPlayer('look'));else openPlayer('look');
 };
 $('recordOpen').onclick=()=>{app.playUI?.('click');app.profile().mode==='career'?office.open(null,'journal'):openPlayer('stats');};
 $('careerDeskOpen').onclick=()=>{
   app.playUI?.('tab');
   office.open(null,$('careerDeskOpen').dataset.decision==='contract'?'contract':'schedule');
 };
 for(const d of [sDialog,pDialog]){
   d.querySelector('.close').onclick=()=>d.close();
   d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});
   d.addEventListener('close',()=>{if(d===pDialog){locker.close();afterEquip=null;}activeDialog=null;app.pause(false);});
 }
 sDialog.querySelector('.close-action').onclick=()=>sDialog.close();
 const restoreDialog=$('restoreDialog');
 function confirmReset(kind){
   const grip=kind==='glove'?'글러브':kind==='bat'?'배트':null;
   $('restoreTitle').textContent=grip?grip+' 그립을 초기화할까요?':'설정을 초기화할까요?';
   $('restoreNote').textContent=grip
     ?grip+' 각도와 위치만 기본값으로 되돌립니다.'
     :'그립 보정, 소리, 화질 등 모든 설정을 처음 값으로 되돌립니다. 우타와 우완으로 바뀌며 선수 기록은 유지됩니다.';
   $('restoreConfirm').onclick=()=>{
     restoreDialog.close();
     if(grip)app.resetGrip?.(kind);
     else{
       Object.assign(settings,defaults);
       // A reset before first play must not skip the hand selection screen.
       if(app.profile().career.handsConfirmed)app.setHands?.({batHand:defaults.batHand,throwHand:defaults.throwHand});
       app.changed();
     }
     renderTab();
     const target=grip?$('restore-'+kind):$('restore');
     target?.focus({preventScroll:true});
     app.playUI?.('confirm');
   };
   restoreDialog.showModal();
   $('restoreCancel').focus();
 }
 $('restoreCancel').onclick=()=>restoreDialog.close();
 $('restore').onclick=()=>confirmReset(null);
 const tabs=['환경','배트','투구','그립','피드백'];
 let selectedGrip='bat';
 const batGripKeys=new Set(['batX','batY','batZ','batPosX','batPosY','batPosZ']);
 const gripGroups={
   bat:sliderGroups[0].rows.filter(([key])=>batGripKeys.has(key)),
   glove:sliderGroups[3].rows
 };
 tabs.forEach((label,i)=>{
   const b=node('button',label);
   b.onclick=()=>{app.playUI?.('tab');tab=i;renderTab();$('settingsContent').scrollTop=0;};
   $('settingsTabs').append(b);
 });
 function addSlider(parent,[key,title,lo,hi,step,unit],grip=false){
   const axis=key.at(-1);
   const field=grip?(key.includes('Pos')?{X:'좌우 위치',Y:'높이',Z:'앞뒤 위치'}[axis]:axis+'축 회전'):title;
   const row=node('div',undefined,'range'),label=node('label',field),out=node('output');
   const direct=key==='pitchAssist'&&settings.vrRelease==='direct';
   if(direct||app.managed(key)){
     row.classList.add('managed-range');
     out.textContent=direct?'직접 투구 · 꺼짐':statValue(app.careerControls()[key],unit);
     row.append(node('span',title),out);parent.append(row);
     return;
   }
   const input=node('input');input.type='range';
   input.min=lo;input.max=hi;input.step=step;input.value=settings[key];
   input.id=(grip?'range-grip-':'range-')+key;label.htmlFor=input.id;out.htmlFor=input.id;
   if(grip)input.setAttribute('aria-label',(key.startsWith('bat')?'배트 ':'글러브 ')+field);
   const update=()=>{
     out.textContent=statValue(settings[key],unit);
     input.setAttribute('aria-valuetext',out.textContent);
   };
   update();
   input.oninput=()=>{settings[key]=Number(input.value);update();app.changed();};
   row.append(label,out,input);parent.append(row);
 }
 function renderTab(){
   [...$('settingsTabs').children].forEach((b,i)=>{
     const on=i===tab;
     b.setAttribute('aria-pressed',String(on));
     b.classList.toggle('is-active',on);
     b.style.background=on?'var(--gold)':'';
     b.style.color=on?'#10272a':'';
     b.style.borderColor=on?'var(--gold)':'';
   });
   const box=$('settingsContent');box.replaceChildren();
   const touch=isTouchUI();
   if(!tab){
     const makeSelect=(parent,title,list,labels,value,onChange)=>{
       const l=node('label',undefined,'choice choice-select');l.append(node('span',title));
       const sel=document.createElement('select');
       for(const id of list)sel.add(new Option(labels[id]||id,id));
       sel.value=list.includes(value)?value:list[0];
       sel.onchange=()=>{app.playUI?.('click');onChange(sel.value);};
       l.append(sel);parent.append(l);
     };
     const curHands=app.getHands?.()||{throwHand:settings.throwHand||'right',batHand:settings.batHand||'right'};
     makeSelect(box,'투수 투구 손',['right','left'],{right:'우완',left:'좌완'},curHands.throwHand,v=>app.setHands?.({throwHand:v}));
     makeSelect(box,'타자 타석',['right','left'],{right:'우타',left:'좌타'},curHands.batHand,v=>app.setHands?.({batHand:v}));
     makeSelect(box,'타석 준비 신호',batReadyKeys,{auto:'자동으로 투구',plate:'타석 첫 공만 직접 시작',pitch:'매 공 직접 시작'},settings.batReady,v=>{
       settings.batReady=v;app.changed();
     });
     makeSelect(box,'구장 테마',STADIUM_LIST,STADIUM_LABELS,settings.stadium||'auto',v=>{settings.stadium=v;app.changed();});
     makeSelect(box,'하늘 · 날씨',WEATHER_LIST,WEATHER_LABELS,settings.weather||(settings.night?'night':'auto'),v=>{
       settings.weather=v;settings.night=(v==='night');app.changed();
     });
     const l=node('label',undefined,'choice');l.append('스트라이크존 표시');const inp=node('input');inp.type='checkbox';inp.checked=settings.zone;inp.onchange=()=>{settings.zone=inp.checked;app.changed();};l.append(inp);box.append(l);
     const vrResLabels=Object.fromEntries(VR_RESOLUTION_LIST.map(k=>[k,VR_RESOLUTION_PRESETS[k].label]));
     const vrFovLabels=Object.fromEntries(VR_FOVEATION_LIST.map(k=>[k,VR_FOVEATION_PRESETS[k].label]));
     const vrDistLabels=Object.fromEntries(VR_DISTANCE_LIST.map(k=>[k,VR_DISTANCE_PRESETS[k].label]));
     let vrHost=box;
     if(!vr){
       const det=document.createElement('details');det.className='vr-advanced';
       det.append(node('summary','VR 조작 · 화질 · 시야 설정'));
       box.append(det);
       vrHost=det;
     }
     makeSelect(vrHost,'VR 렌더 해상도',VR_RESOLUTION_LIST,vrResLabels,settings.vrResolution||'perf',v=>{settings.vrResolution=v;app.changed();});
     makeSelect(vrHost,'VR 주변부 화질 절약',VR_FOVEATION_LIST,vrFovLabels,settings.vrFoveation||'high',v=>{settings.vrFoveation=v;app.changed();});
     makeSelect(vrHost,'VR 시야 · 화면 거리',VR_DISTANCE_LIST,vrDistLabels,settings.vrDistance||'balanced',v=>{settings.vrDistance=v;app.changed();});
     makeSelect(vrHost,'VR 타격 보정',handlingKeys,{...HANDLING,auto:'자동 · 6구 승부는 여유',precision:'실전 · 최소 보정',relaxed:'여유 · 넓은 판정'},settings.vrHandling,v=>{
       settings.vrHandling=v;app.changed();
     });
     makeSelect(vrHost,'VR 투구 보정',releaseKeys,{...RELEASE_MODES,standard:'표준 · 제구와 피로 반영',light:'약하게 · 손 방향 중시',direct:'직접 · 자동 조준 끔'},settings.vrRelease,v=>{
       settings.vrRelease=v;app.changed();
     });
     makeSelect(vrHost,'VR 집중 존',['on','off'],{on:'켜짐',off:'꺼짐'},settings.vrGestures===false?'off':'on',v=>{
       settings.vrGestures=v==='on';app.changed();
     });
     const replay=node('button','튜토리얼 다시 보기','glass');
     replay.type='button';replay.onclick=()=>{
       resetTutorials(settings);app.changed();app.resetTutorial?.();
       replay.textContent='다음 타석과 투구에 가이드 표시';
     };
     box.append(replay);
     if(vr){
       box.append(node('p','해상도는 VR에 다시 들어올 때 적용됩니다. 주변부 화질과 메뉴 거리는 바로 바뀝니다.','help'));
       box.append(node('p','타격은 한 손으로 바로 휘두릅니다. 보조 손의 검지 트리거를 쥐면 두 손으로 배트 방향을 조절합니다.','help'));
       box.append(node('p','오른쪽 스틱으로 구종을 고릅니다. 검지 트리거를 쥐고 포수에게 손을 뻗으면서 놓으세요.','help'));
     }else if(touch){
       box.append(node('p','타격은 끌어서 조준하고 탭합니다. 투구는 코스판을 찍은 뒤 투구 버튼을 길게 눌렀다 놓으세요.','help'));
       vrHost.append(node('p','해상도는 VR에 다시 들어올 때 적용됩니다. 헤드셋에서도 타격과 투구 보정을 바꿀 수 있습니다.','help'));
     }else{
       box.append(node('p','마우스나 방향키로 조준합니다. 타격은 클릭이나 Space로, 투구는 길게 눌렀다 놓는 동작으로 합니다.','help'));
       vrHost.append(node('p','VR 해상도는 VR 입장 시 적용되며, 주변 선명도와 시야 거리는 헤드셋 안에서 즉시 반영됩니다.','help'));
     }
   }else if(tab===3){
     const head=node('div',undefined,'grip-head');
     head.setAttribute('role','group');head.setAttribute('aria-label','그립 선택');
     const content=node('div',undefined,'grip-section');
     const reset=node('button','초기화…','linkbutton');
     reset.type='button';reset.onclick=()=>confirmReset(selectedGrip);
     const choose=key=>{
       selectedGrip=key;
       const title=key==='bat'?'배트':'글러브';
       for(const b of head.querySelectorAll('[data-grip]'))b.setAttribute('aria-pressed',String(b.dataset.grip===key));
       reset.id='restore-'+key;
       reset.setAttribute('aria-label',title+' 그립 초기화');
       content.replaceChildren();
       for(const row of gripGroups[key])addSlider(content,row,true);
       box.scrollTop=0;
     };
     for(const [key,title] of [['bat','배트'],['glove','글러브']]){
       const b=node('button',title);
       b.type='button';b.dataset.grip=key;b.setAttribute('aria-label',title+' 그립');
       b.onclick=()=>{app.playUI?.('tab');choose(key);};head.append(b);
     }
     head.append(reset);
     box.append(head,content,node('p','회전은 Z, X, Y축 순으로 적용합니다. VR 라커룸의 그립 맞춤에서는 손을 움직여 조절할 수 있습니다.','help'));
     choose(selectedGrip);
   }else{
     const group=sliderGroups[tab===4?2:tab-1];
     let angleHost=null;
     for(const row of group.rows){
       const key=row[0];
       if(key==='voice'||batGripKeys.has(key))continue;
       if(/^throw[XYZ]$/.test(key)){
         if(!angleHost){
           angleHost=document.createElement('details');angleHost.className='vr-advanced';
           angleHost.append(node('summary','VR 투구 방향 조정'));
           box.append(angleHost);
         }
         addSlider(angleHost,row);
       }else addSlider(box,row);
     }
     if(angleHost)angleHost.append(node('p','릴리스 방향을 컨트롤러의 Z, X, Y축 순서로 회전합니다.','help'));
     if(tab<3&&app.profile().mode==='career')box.append(node('p',tab===1
       ?'타격 판정과 파워는 훈련과 경기 경험에 따라 달라집니다.'
       :'구속과 제구는 훈련과 경기 경험에 따라 달라집니다.','help'));
     if(tab===2&&settings.vrRelease==='direct')box.append(node('p','릴리스 보정을 사용하려면 환경에서 VR 투구 보정을 표준이나 약하게로 바꾸세요.','help'));
   }
 }
 function openSettings(){renderTab();activeDialog=sDialog;app.pause(true);sDialog.showModal();}
 for(const [code,name] of clubs)$('clubSelect').add(new Option(name,code));
 for(const p of players)$('playerSelect').add(new Option(p.name+' · '+p.style,p.id));
 function drawReport(){
   const active=app.profile(),team=$('clubSelect').value,p=active.career.pro?active.player:players.find(x=>x.id===$('playerSelect').value);
   const isActive=active.team===team&&active.player.id===p.id,c=isActive?active.career:getCareer(team,p.id);
   selecting={team,p};$('reportNo').textContent=p.number;$('reportName').textContent=p.name+' · '+p.style;
   locker.selectPlayer(team,p,isActive?active.look:null,c);
   if(afterEquip&&!c.handsConfirmed)$('playerSaveNote').textContent='첫 출전 전 투구 손과 타석을 정하세요.';
   $('reportSeason').textContent=seasonLine(c)+' · '+c.wins+'승 '+c.losses+'패';
   const host=$('grades');host.replaceChildren();grades(p,c).forEach((n,i)=>{const row=node('div',undefined,'grade'),bar=node('div'),fill=node('i');fill.style.width=n+'%';bar.append(fill);row.append(node('span',statLabels[i]),bar,node('b',n));host.append(row);});
   const t=c.totals,stats=$('careerStats');stats.replaceChildren();
   for(const [k,val] of [['몸값','$'+Math.round(salary(c)/1000).toLocaleString()+'K'],['우승',c.titles+'회'],['타율',t.ab?(t.hits/t.ab).toFixed(3).replace(/^0/,''):'.000'],['홈런',t.hr],['탈삼진',t.k],['최고 구속',Math.round(t.fastest)+' km/h']]){
     const wrap=node('span',k);wrap.append(node('strong',val));stats.append(wrap);
   }
   $('careerLast').textContent=c.last||'첫 출전을 준비하고 있습니다.';
 }
 function openPlayer(section,onEquip=null){
   if(document.body.classList.contains('in-game'))return;
   afterEquip=onEquip;
   const {team,player,career}=app.profile();
   $('playerSelect').querySelectorAll('[data-rookie]').forEach(o=>o.remove());
   if(career.pro){const opt=new Option(player.name,player.id);opt.dataset.rookie='true';$('playerSelect').add(opt);}
   $('clubSelect').disabled=$('playerSelect').disabled=!!career.pro;
   $('clubSelect').value=team;$('playerSelect').value=player.id;
   activeDialog=pDialog;app.pause(true);pDialog.showModal();drawReport();locker.open(section);
 }
 $('clubSelect').onchange=drawReport;$('playerSelect').onchange=drawReport;
 $('equip').onclick=()=>{
   const enter=afterEquip;afterEquip=null;
   app.equip(selecting.team,selecting.p.id,locker.look,locker.hands);pDialog.close();enter?.();
 };
 for(const [key,max] of [['balls',3],['strikes',2],['outs',2]]){
   for(let i=0;i<max;i++)$(key).append(node('i'));
 }
 const action=$('action');
 action.onpointerdown=e=>{e.preventDefault();try{action.setPointerCapture(e.pointerId);}catch{}app.buttonDown();};
 action.onpointerup=e=>{e.preventDefault();app.buttonUp();};
 action.onpointercancel=()=>app.cancelInput();
 action.onclick=e=>{if(e.detail===0){app.buttonDown();app.buttonUp();}};
 const ffBtn=$('fastForwardBtn'),skipBtn=$('skipEventBtn');
 if(ffBtn){
   ffBtn.onpointerdown=e=>{e.preventDefault();try{ffBtn.setPointerCapture(e.pointerId);}catch{}app.playUI?.('click');app.fastForward?.(true);};
   ffBtn.onpointerup=e=>{e.preventDefault();app.fastForward?.(false);};
   ffBtn.onpointercancel=()=>app.fastForward?.(false);
   ffBtn.onkeydown=e=>{if(['Enter','Space'].includes(e.code)){e.preventDefault();if(!e.repeat)app.fastForward?.(true);}};
   ffBtn.onkeyup=e=>{if(['Enter','Space'].includes(e.code)){e.preventDefault();app.fastForward?.(false);}};
   ffBtn.onblur=()=>{if(ffBtn.dataset.active==='true')app.fastForward?.(false);};
 }
 if(skipBtn){
   skipBtn.onclick=e=>{e.preventDefault();if(app.skipEvent?.())app.playUI?.('tab');};
 }
 const gameDock=$('gameDock'),eventsBox=$('events'),scoreBug=$('scorebug');
 if(typeof ResizeObserver!=='undefined'){
   if(gameDock&&eventsBox){
     const syncDockHeight=()=>{
       const h=Math.ceil(gameDock.getBoundingClientRect().height);
       if(h>0)document.documentElement.style.setProperty('--dock-height',h+'px');
     };
     new ResizeObserver(syncDockHeight).observe(gameDock);
   }
   if(scoreBug){
     const syncScoreBottom=()=>{
       const b=Math.ceil(scoreBug.getBoundingClientRect().bottom);
       if(b>0)document.documentElement.style.setProperty('--scorebug-bottom',b+'px');
     };
     new ResizeObserver(syncScoreBottom).observe(scoreBug);
   }
 }
 const pitchBox=$('pitchTypes');
 const paBanner=$('paSummaryBanner');
 const wheelArrows=['↑','↗','→','↘','↓','↙','←','↖'];
 let wheelOpenMobile=false,lastWheelSig='',lastLoadSig='',lastPaSig='';
 const picks=$('pickoffs'),pickCount=node('span','');
 picks.append(pickCount);
 const pickButtons=['1루','2루','3루'].map((name,i)=>{
   const b=node('button',name+' 견제');b.dataset.base=i;b.title=name+' 견제 ('+['Q','W','E'][i]+')';
   b.onclick=()=>app.choosePickoff(i);b.onpointerenter=e=>{if(e.pointerType==='mouse')app.lookAtBase(i);};
   b.onfocus=()=>app.lookAtBase(i);b.onpointerleave=b.onblur=()=>app.lookAtBase(null);picks.append(b);return b;
 });
 function pickoffs(s){
   const visible=s.active&&s.role==='pitch'&&s.phase==='ready'&&s.g?.bases.some(Boolean);
   picks.hidden=!visible;if(!visible){app.lookAtBase(null);return;}
   const used=s.g.disengagements||0;
   pickCount.textContent=used===2?'다음 견제 실패 시 보크':'견제 '+used+'/2';
   pickButtons.forEach((b,i)=>{b.hidden=!s.g.bases[i];});
 }
 function teamColor(code,fallback){
   const k=clubKit(code);
   const c=k?.trim||k?.jersey||fallback;
   return (c&&c.toLowerCase()!=='#ede7d5'&&c.toLowerCase()!=='#f3f1e6')?c:(k?.cap||fallback);
 }
 function breakGlyph(hint,hand='right'){
   if(!hint)return '•';
   const [dx,dy]=hint;
   if(Math.hypot(dx,dy)<.22)return '•';
   const sx=-dx*(hand==='left'?-1:1);
   const deg=Math.atan2(sx,dy)*180/Math.PI;
   const idx=(Math.round(deg/45)+8)%8;
   return wheelArrows[idx];
 }
 function renderPitchLoad(load){
   const box=pitchBox.querySelector('.pitch-load-bar');
   if(!box)return;
   if(!load){box.hidden=true;return;}
   box.hidden=false;
   const stam=Math.max(0,Math.min(100,Math.round(load.stamina??100)));
   const strain=Math.max(0,Math.min(100,Math.round(load.armStrain??0)));
   const danger=stam<=22||strain>=80||load.finished;
   const sig=`${stam}|${strain}|${load.pitches}|${load.pitchCap}|${load.inningCap}|${load.pulledReason||''}`;
   if(sig===lastLoadSig)return;
   lastLoadSig=sig;
   box.classList.toggle('is-danger',danger);
   box.replaceChildren();
   const meta=node('div',undefined,'pl-meta');
   const countTxt=`${load.pitches??0}/${load.pitchCap??90}구 · ${load.inningCap??6}이닝 한도`;
   meta.append(node('span',load.pulledReason?'강제 교체':danger?'교체 임박':countTxt,danger?'pl-warn':''));
   if(danger&&!load.pulledReason)meta.append(node('small',countTxt));
   const meters=node('div',undefined,'pl-meters');
   const addMeter=(label,val,kind)=>{
     const row=node('div',undefined,'pl-row');
     const track=node('div',undefined,'pl-track'),fill=node('i');
     fill.style.width=val+'%';
     fill.className=kind;
     track.append(fill);
     row.append(node('span',label),track,node('b',val+'%'));
     meters.append(row);
   };
   addMeter('체력',stam,stam<=25?'low':stam<=50?'mid':'ok');
   addMeter('팔 부담',strain,strain>=80?'high':strain>=55?'mid':'calm');
   box.append(meta,meters);
 }
 function pitches(type,visible){
   if(!visible){pitchBox.replaceChildren();lastWheelSig='';lastLoadSig='';wheelOpenMobile=false;return;}
   const wheel=app.pitchWheel?.()||{center:null,slots:Object.keys(pitchTypes).slice(0,8)};
   const load=app.pitchingLoad?.()||null;
   const activeInfo=pitchTypes[type]||pitchTypes[wheel.slots.find(Boolean)]||pitchTypes.fast;
   const touch=isTouchUI();
   const throwHand=playerHands(app.profile().career).throwHand;
   const sig=JSON.stringify([wheel.slots,touch,wheelOpenMobile,throwHand]);
   if(sig!==lastWheelSig){
     lastWheelSig=sig;
     lastLoadSig='';
     pitchBox.replaceChildren();
     const wrap=node('div',undefined,'pitch-wheel-wrap'+(touch&&!wheelOpenMobile?' is-collapsed':''));
     if(touch){
       const toggle=node('button',undefined,'pw-mobile-toggle');
       toggle.type='button';
       toggle.setAttribute('aria-expanded',String(wheelOpenMobile));
       toggle.setAttribute('aria-label','구종 목록 열기 또는 닫기');
       const dot=node('i',undefined,'pitch-dot');dot.setAttribute('aria-hidden','true');
       const nameEl=node('strong','');nameEl.className='pw-active-name';
       const hintEl=node('small',wheelOpenMobile?'접기':'구종 선택');
       toggle.append(dot,nameEl,hintEl);
       toggle.onclick=e=>{
         e.stopPropagation();wheelOpenMobile=!wheelOpenMobile;app.playUI?.('click');pitches(app.currentPitch?.()||type,true);
         if(!e.detail)pitchBox.querySelector(wheelOpenMobile?'[aria-pressed=true]':'.pw-mobile-toggle')?.focus();
       };
       wrap.append(toggle);
     }
     const dial=node('div',undefined,'pitch-wheel');
     dial.setAttribute('role','group');
     dial.setAttribute('aria-label','구종 선택');
     for(let i=0;i<8;i++){
       const id=wheel.slots[i];
       const b=node('button',undefined,'pw-slot pw-dir'+(id?'':' is-empty'));
       b.type='button';
       b.dataset.dir=String(i);
       if(id&&pitchTypes[id]){
         const info=pitchTypes[id],tier=strainTier(info);
         b.dataset.type=id;
         b.dataset.strain=tier;
         b.style.setProperty('--pitch-col',info.color||'#ffc253');
         b.setAttribute('aria-label',info.name+' ('+(i+1)+') · '+(info.breakLabel||''));
         b.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault();};
         b.title=info.name+'   '+(info.breakLabel||'')+'   ['+(i+1)+']';
         b.setAttribute('aria-keyshortcuts',String(i+1));
         const top=node('span',undefined,'pw-top');
         const dot=node('i',undefined,'pitch-dot');dot.setAttribute('aria-hidden','true');
         top.append(dot,node('em',breakGlyph(info.breakHint,throwHand)));
         if(!touch)top.prepend(node('kbd',String(i+1)));
         b.append(top,node('b',info.shortName||info.name));
         b.onclick=e=>{
           e.stopPropagation();app.choosePitch(id);
           if(touch&&wheelOpenMobile){
             wheelOpenMobile=false;pitches(app.currentPitch?.()||id,true);
             if(!e.detail)pitchBox.querySelector('.pw-mobile-toggle')?.focus();
           }
         };
       }else{
         b.disabled=true;
         b.setAttribute('aria-hidden','true');
         b.append(node('span','·','pw-empty-dot'));
       }
       dial.append(b);
     }
     const loadBox=node('div',undefined,'pitch-load-bar');loadBox.hidden=true;
     wrap.append(dial,loadBox);
     pitchBox.append(wrap);
   }
   const toggle=pitchBox.querySelector('.pw-mobile-toggle');
   if(toggle){
     toggle.style.setProperty('--pitch-col',activeInfo.color||'#f9bd58');
     const nm=toggle.querySelector('.pw-active-name');
     if(nm)nm.textContent=`${activeInfo.name} · ${activeInfo.breakLabel||''}`;
   }
   for(const b of pitchBox.querySelectorAll('.pw-slot[data-type]')){
     b.setAttribute('aria-pressed',String(b.dataset.type===type));
     b.dataset.requested=String(b.dataset.type===currentBoard?.target?.type);
   }
   renderPitchLoad(load);
 }
 function paTone(entry){
   if(entry.kind==='home')return 'hr';
   if(entry.hitBases>=2)return 'xbh';
   if(entry.hitBases===1)return 'hit';
   if(entry.kind==='walk'||entry.kind==='intentionalWalk'||entry.kind==='hitByPitch')return 'walk';
   return 'out';
 }
 function renderPaSummary(board,phase){
   if(!paBanner)return;
   const pa=board?.paSummary;
   const hidden=!pa||board.round||phase==='final';
   if(hidden){paBanner.hidden=true;lastPaSig='';return;}
   const dimmed=phase==='pitch'||phase==='flight'||phase==='running';
   const prof=app.profile();
   const isBat=board.role==='bat';
   const batterName=isBat?(prof?.player?.name||'타자'):'상대 타자';
   const sig=JSON.stringify([batterName,pa.line,pa.detail,dimmed,isBat]);
   if(sig===lastPaSig)return;
   lastPaSig=sig;
   paBanner.hidden=false;
   paBanner.classList.toggle('is-dimmed',dimmed);
   paBanner.replaceChildren();
   const head=node('div',undefined,'pa-head');
   head.append(node('strong',batterName,'pa-name'),node('b',pa.pa?pa.line:'오늘 첫 타석','pa-line'));
   paBanner.append(head);
   if(pa.entries.length){
     const strip=node('div',undefined,'pa-chips');
     for(const entry of pa.entries.slice(-5)){
       const chip=node('span',undefined,'pa-chip is-'+paTone(entry));
       chip.append(node('em',entry.inning+'회'),document.createTextNode(' '+entry.label));
       strip.append(chip);
     }
     paBanner.append(strip);
   }
 }
 function menu(){
   const {team,player,career,role,mode}=app.profile(),pro=career.pro,season=mode==='career';
   const activeWbc=pro&&wbcFixture(career),activeAllStar=pro&&allStarFixture(career);
   const f=pro&&(career.game?.proMatch?.fixture||activeAllStar||activeWbc||upcoming(career)[0]),opp=career.game?.homeCode===team?career.game.awayCode:career.game?.homeCode||opponent(career,team);
   const awayCode=season&&f?f.away:opp, homeCode=season&&f?f.home:team;
   const stTheme=STADIUM_THEMES[stadiumForClub(homeCode,settings.stadium)]||STADIUM_THEMES.harbor;
   const wtPreset=WEATHER_PRESETS[resolveWeather(settings.weather,settings.night,f?.day||0)]||WEATHER_PRESETS.day;
   if($('stadiumHeroTop'))$('stadiumHeroTop').textContent=stTheme.heroTop||'HARBOR';
   if($('stadiumHeroBottom'))$('stadiumHeroBottom').textContent=stTheme.heroBottom||'FIELD';
   if($('bugStadium'))$('bugStadium').textContent=(stTheme.boardTitle||'HARBOR FIELD').replace(/\s+/g,' ');
   $('fixture').textContent=season?(pro?(f?.wbc?f.stage:seasonLine(career)):'신인 계약'):'6구 승부';
   $('timeOfDay').textContent=(season&&f?dayLabel(f.day)+' · ':'')+stTheme.name+' · '+wtPreset.name;
   $('awayName').textContent=nameOf(awayCode);$('homeName').textContent=nameOf(homeCode);
   $('awayName').style.setProperty('--team-col',teamColor(awayCode,'#c38267'));
   $('homeName').style.setProperty('--team-col',teamColor(homeCode,'#74bba9'));
   $('roleBat').parentElement.hidden=season;$('careerDeskOpen').hidden=!season;
   const meta=pro?ensureMeta(career):null;
   const cover='./assets/story/'+(activeWbc?'wbc':pro?.journal[0]?.art||'arrival')+'.webp';
   if($('deskCover').getAttribute('src')!==cover)$('deskCover').src=cover;
   const invitation=meta?.allStar?.status==='invited'?'올스타 출전 결정':meta?.wbc?.status==='invited'?'대표팀 출전 결정':'';
   const market=season&&pro?marketWindow(career):null;
   const urgent=market?.left<=3&&!invitation;
   const decision=invitation||(urgent?'이적 제안 비교':'');
   $('careerDeskOpen').dataset.decision=urgent?'contract':'schedule';
   document.body.classList.toggle('new-career',season&&!pro);
   $('recordOpen').textContent=season?'선수 일지':'개인 기록';
   $('deskLabel').textContent=pro?(decision||'커리어 관리'):'신인 선수 등록';
   const [wins,losses]=pro?.world.records[pro.team]||[0,0];
   $('deskSummary').textContent=urgent?(market.left===0?'7월 31일 마감 · 다음 경기 전':'7월 31일 마감 · '+market.left+'일 남음'):pro?duties[pro.duty]+' · '+wins+'승 '+losses+'패 · '+money(pro.cash):'구단과 보직 선택 · 첫 계약';
   $('enterVR').textContent=season&&!career.game?'VR 라커룸':'VR 출전';
   $('enterScreen').textContent=season&&pro?.world.champion?'다음 시즌 계약':season&&career.game?'경기 이어하기':vr?'화면 출전':'경기 시작';
   $('playerClub').textContent=season&&!pro?'입단 구단과 보직 선택':nameOf(team)+' · '+handsLabel(playerHands(career));
   $('playerLabel').textContent=season&&!pro?'신인 선수':player.name;$('jersey').textContent=season&&!pro?'—':player.number;
   for(const [k,b] of Object.entries(roleButtons))b.setAttribute('aria-pressed',String(role===k));
   for(const [k,b] of Object.entries(modeButtons))b.setAttribute('aria-pressed',String(mode===k));
   const best=app.roundBest(role);
   $('modeHint').hidden=mode!=='six';
   $('modeHint').textContent=(role==='bat'?'볼을 고르면 100점. 외야의 56 m 표식을 넘기면 추가 100점.':'포수 사인에서 12 cm 안이면 100점, 23 cm 안이면 50점. 요구 구종이면 추가 50점.')+' 3연속 성공부터 2배.'+(best?' 개인 최고 '+best+'점.':'');
 }
 const pitchMap=$('pitchMap'),mapCtx=pitchMap.getContext('2d'),pad=$('coursePad');
 const chart=courseTransform(pitchMap.width,pitchMap.height);
 let currentBoard=null,currentPhase='',spotPointer=null,lastCursor='';
 function drawCourse(aim,locked=false,force=false){
   if(!currentBoard||pad.hidden)return;
   const cursor=currentBoard.role==='pitch'&&['ready','held'].includes(currentPhase)?aim:null;
   const key=cursor?[Math.round(chart.x(cursor.x)),Math.round(chart.y(cursor.y)),locked].join('|'):'';
   if(!force&&key===lastCursor)return;
   lastCursor=key;
   drawPitchMap(mapCtx,0,0,pitchMap.width,pitchMap.height,currentBoard,cursor);
   pad.classList.toggle('pinned',!!cursor&&locked);
   if(cursor)pad.setAttribute('aria-label','코스판  '+(locked?'위치 지정됨  ':'')+'중앙에서 '+(cursor.x>0?'왼쪽 ':'오른쪽 ')+Math.abs(Math.round(cursor.x*100))+'cm  높이 '+Math.round(cursor.y*100)+'cm');
   else pad.setAttribute('aria-label','최근 투구 위치');
 }
 function chooseSpot(e){
   const b=pitchMap.getBoundingClientRect();
   if(!b.width||!b.height||pad.disabled)return;
   app.setCourse?.(chart.pick((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height));
 }
 pad.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0||pad.disabled)return;
   e.preventDefault();spotPointer=e.pointerId;try{pad.setPointerCapture(e.pointerId);}catch{}
   chooseSpot(e);
 };
 pad.onpointermove=e=>{if(spotPointer===e.pointerId)chooseSpot(e);};
 pad.onpointerup=e=>{if(spotPointer===e.pointerId){chooseSpot(e);spotPointer=null;}};
 pad.onlostpointercapture=pad.onpointercancel=()=>{spotPointer=null;};
 pad.onclick=e=>{if(e.detail===0)app.setCourse?.(chart.pick(.5,.5));};
 const perkStrip=node('div',undefined,'live-perks'),challengeBar=node('div',undefined,'live-challenge');
 perkStrip.id='perkStrip';perkStrip.hidden=true;
 challengeBar.id='challengeBar';challengeBar.hidden=true;
 challengeBar.setAttribute('role','group');challengeBar.setAttribute('aria-label','승부처 타석 도전');
 $('scorebug').append(perkStrip,challengeBar);
 let lastDuel='',lastChallenge='';
 function duel(board,phase='ready'){
   renderPaSummary(board,phase);
   renderPitchLoad(board?.pitchingLoad||null);
   const key=phase+JSON.stringify(board);if(lastDuel===key)return;lastDuel=key;
   currentBoard=board;currentPhase=phase;
   const r=board.round,train=!!r,map=!!(board.entries.length||board.target);
   document.body.classList.toggle('in-six',train);
   const clutchLevel=board.clutch?.level||0;
   $('scorebug').classList.toggle('clutch',clutchLevel>=.55);
   document.body.classList.toggle('clutch-mode',clutchLevel>=.48);
   $('roundScore').hidden=!train;
   if(r){
     $('roundPitch').textContent=r.done?'6구 종료':r.number+' / '+r.total+'구';
     $('roundPoints').textContent=r.points+'점';
     $('roundStreak').textContent=r.done?'개인 최고 '+r.best+'점':
       r.streak>=3?r.streak+'연속 · 2배':r.streak?r.streak+'연속':'3연속부터 2배';
   }
   $('duelPanel').hidden=!map&&!board.goal;
   pad.hidden=!map;pad.disabled=board.role!=='pitch'||phase!=='ready';
   if(map)drawCourse(app.getCourse?.(),app.isCourseLocked?.(),true);
   for(const slot of pitchBox.querySelectorAll('[data-type]'))slot.dataset.requested=String(slot.dataset.type===board.target?.type);
   $('duelGoal').textContent=board.target?'포수 사인\n'+(pitchTypes[board.target.type]?.shortName||'')+'\n'+board.target.label:board.goal;
   const last=board.entries.at(-1),bonus=r&&r.last!=null?'  +'+r.last+'점':'';
   const prior=phase==='ready'&&board.target?last?.distance!=null?'직전 '+courseMiss(last):'':board.review?'직전 '+board.review:'';
   $('duelReview').textContent=prior+bonus;
   const extras=[];
   if(board.rival)extras.push(node('b','◆ 라이벌전','live-rival'));
   for(const perk of board.activePerks.slice(0,3))extras.push(node('b',perk.name+' '+perk.level+'단계','live-perk'));
   if(board.bet)extras.push(node('small','경기 목표 · '+board.bet.desc));
   if(board.pitchHint)extras.push(node('small',board.pitchHint));
   perkStrip.replaceChildren(...extras);perkStrip.hidden=!extras.length;
   const c=board.challenge,sig=JSON.stringify(c);
   if(lastChallenge===sig)return;lastChallenge=sig;
   challengeBar.replaceChildren();challengeBar.hidden=!c;
   if(!c)return;
   const chosen=c.options.find(o=>o.id===c.chosen);
   if(chosen){
     challengeBar.append(node('small',(c.resolved?(c.won?'✓ 도전 성공 · ':'도전 미달성 · '):'도전 · ')+chosen.label));
   }else{
     challengeBar.append(node('b','승부처 타석 도전'));
     const options=node('div',undefined,'challenge-options');
     for(const option of c.options){
       const b=node('button',option.label);b.type='button';b.dataset.challenge=option.id;
       b.setAttribute('aria-label',option.detail+' · 경험치 '+option.xp);
       b.onclick=()=>app.chooseChallenge?.(option.id);
       options.append(b);
     }
     challengeBar.append(options);
   }
 }
 let lastScores={away:null,home:null};
 function score(g){
   if(!g)return;
   const stTheme=STADIUM_THEMES[stadiumForClub(g.homeCode,settings.stadium)]||STADIUM_THEMES.harbor;
   if($('bugStadium'))$('bugStadium').textContent=(stTheme.boardTitle||'HARBOR FIELD').replace(/\s+/g,' ');
   $('inning').textContent=g.inning+'회 '+(g.half==='top'?'초':'말');
   for(const side of ['away','home']){
     const code=g[side+'Code'],val=g[side];
     const codeEl=$(side+'Code'),scoreEl=$(side+'Score');
     codeEl.textContent=code;
     if(scoreEl.parentElement)scoreEl.parentElement.style.setProperty('--team-col',teamColor(code,side==='away'?'#c38267':'#74bba9'));
     if(lastScores[side]!==null&&val>lastScores[side]){
       scoreEl.classList.remove('score-bump');void scoreEl.offsetWidth;scoreEl.classList.add('score-bump');
     }
     lastScores[side]=val;scoreEl.textContent=val;
   }
   for(const k of ['balls','strikes','outs']){const parent=$(k);[...parent.children].forEach((el,i)=>el.classList.toggle('on',i<g[k]));parent.parentElement.setAttribute('aria-label',g[k]+({balls:'볼',strikes:'스트라이크',outs:'아웃'}[k]));}
   [...$('bases').children].forEach((el,i)=>el.classList.toggle('on',!!g.bases[i]));
   $('bases').setAttribute('aria-label',g.bases.map((x,i)=>x?(i+1)+'루':'').filter(Boolean).join(', ')||'주자 없음');
 }
 function isTouchUI(){return window.matchMedia?.('(pointer: coarse)').matches||innerWidth<=680;}
 function support(ok){
   vr=ok;
   const touch=isTouchUI();
   document.body.classList.toggle('no-vr',!vr);
   $('enterVR').disabled=!vr;$('enterVR').classList.toggle('accent',vr);$('enterScreen').classList.toggle('accent',!vr);
   if(!app.profile().career.game&&!app.profile().career.pro?.world?.champion)$('enterScreen').textContent=vr?'화면 출전':'경기 시작';
   $('xrNote').textContent=vr?'VR에서 양손 위치와 시점을 맞춘 뒤 입장하세요.':'헤드셋의 WebXR 브라우저에서 VR로 플레이할 수 있습니다.';
 }
 const pitchMeter=$('pitchMeter'),pitchMeterLabel=$('pitchMeterLabel'),pitchMeterFill=$('pitchMeterFill'),pitchMeterPct=$('pitchMeterPct');
 const impactFlash=$('impactFlash'),impactCallout=$('impactCallout'),calloutTitle=$('calloutTitle'),calloutSub=$('calloutSub');
 const bcWrap=$('matchBroadcast'),bcSkip=$('bcSkip'),bcAction=$('bcAction');
 let calloutTimer=null,flashTimer=null,bcCrestSig='';
 if(bcSkip)bcSkip.onclick=e=>{e.preventDefault();e.stopPropagation();app.skipIntro?.();};
 if(bcAction)bcAction.onclick=e=>{e.preventDefault();e.stopPropagation();app.outroAction?.();};
 function broadcast(state){
   if(!bcWrap)return;
   if(!state){
     bcWrap.hidden=true;
     bcWrap.className='match-broadcast';
     document.body.classList.remove('in-intro','in-outro');
     bcCrestSig='';
     return;
   }
   const isIntro=state.kind==='intro', isOutro=state.kind==='outro';
   document.body.classList.toggle('in-intro',isIntro&&!state.quick);
   document.body.classList.toggle('in-outro',isOutro);
   bcWrap.className='match-broadcast '+(isOutro?'bc-mode-outro':state.quick?'bc-mode-quick':'bc-mode-intro')+(state.singleSide?' bc-single-side':'');
   const awayM=teamCrestMeta(state.awayCode), homeM=teamCrestMeta(state.homeCode);
   const crestSize=state.quick?44:isOutro?58:72;
   const sig=[state.kind,state.quick?'q':'f',awayM.code,homeM.code,crestSize].join('|');
   if(sig!==bcCrestSig){
     bcCrestSig=sig;
     $('bcAwayCrest').innerHTML=teamCrestSVG(awayM.code,crestSize);
     $('bcHomeCrest').innerHTML=teamCrestSVG(homeM.code,crestSize);
   }
   $('bcSeries').textContent=state.series||'';
   $('bcVenue').textContent=state.venue||'';
   $('bcAwaySide').style.setProperty('--team-col',awayM.primary);
   $('bcHomeSide').style.setProperty('--team-col',homeM.primary);
   $('bcAwayCode').textContent=state.singleSide?awayM.motto:awayM.code;
   $('bcAwayName').textContent=state.singleSide?(state.singleTitle||awayM.name):awayM.name;
   $('bcHomeCode').textContent=homeM.code;
   $('bcHomeName').textContent=homeM.name;
   const awaySc=$('bcAwayScore'), homeSc=$('bcHomeScore'), pill=$('bcResultPill');
   $('bcAwaySide').classList.toggle('bc-winner',isOutro&&!state.singleSide&&!state.homeWon);
   $('bcAwaySide').classList.toggle('bc-loser',isOutro&&!state.singleSide&&!!state.homeWon);
   $('bcHomeSide').classList.toggle('bc-winner',isOutro&&!state.singleSide&&!!state.homeWon);
   $('bcHomeSide').classList.toggle('bc-loser',isOutro&&!state.singleSide&&!state.homeWon);
   if(isOutro&&!state.singleSide){
     awaySc.hidden=false;homeSc.hidden=false;
     awaySc.textContent=String(state.awayScore??0);
     homeSc.textContent=String(state.homeScore??0);
     $('bcCenterBadge').textContent='FINAL';
     pill.hidden=false;
     pill.textContent=state.resultBadge||(state.ownWon?'승리':'패배');
     pill.classList.toggle('is-loss',!state.ownWon);
   }else if(isOutro&&state.singleSide){
     awaySc.hidden=false;homeSc.hidden=true;
     awaySc.textContent=String(state.pointsText||'');
     $('bcCenterBadge').textContent='FINAL';
     pill.hidden=true;
   }else{
     awaySc.hidden=true;homeSc.hidden=true;
     $('bcCenterBadge').textContent=state.resumeScore||(state.phase==='playball'?'PLAY BALL':'VS');
     pill.hidden=true;
   }
   $('bcQuote').textContent=state.quote||'';
   $('bcHint').textContent=state.hint||(isIntro&&!state.quick&&!isTouchUI()?'Space로 시작':'');
   if(bcSkip){bcSkip.hidden=!(isIntro&&!state.quick);bcSkip.textContent=state.resumeScore?'경기 계속':'건너뛰기';}
   if(bcAction){
     bcAction.hidden=!isOutro;
     if(isOutro)bcAction.textContent=state.actionLabel||'구단 복귀';
   }
   bcWrap.hidden=false;
 }
 function callout(data){
   if(!impactCallout)return;
   clearTimeout(calloutTimer);
   if(!data){impactCallout.hidden=true;return;}
   impactCallout.dataset.kind=data.kind||'barrel';
   if(calloutTitle)calloutTitle.textContent=data.title||'';
   if(calloutSub)calloutSub.textContent=data.sub||'';
   impactCallout.hidden=false;
   impactCallout.classList.remove('pop');void impactCallout.offsetWidth;impactCallout.classList.add('pop');
   calloutTimer=setTimeout(()=>{impactCallout.hidden=true;},data.kind==='bet'?3900:data.kind==='home'||data.kind==='sponsor'?2200:1550);
 }
 function flash(kind){
   if(!impactFlash)return;
   clearTimeout(flashTimer);
   impactFlash.classList.remove('flash-heavy','flash-barrel','flash-k');
   void impactFlash.offsetWidth;
   const cls=kind==='heavy'?'flash-heavy':kind==='strikeout'?'flash-k':'flash-barrel';
   impactFlash.classList.add(cls);
   flashTimer=setTimeout(()=>impactFlash.classList.remove(cls),450);
 }
 function pitchPower(ratio,state='normal'){
   if(!pitchMeter)return;
   if(ratio==null){pitchMeter.hidden=true;pitchMeter.classList.remove('sweet','over');return;}
   const pct=Math.round(Math.max(0,Math.min(1,ratio))*100);
   pitchMeter.hidden=false;
   pitchMeter.classList.toggle('sweet',state==='perfect');
   pitchMeter.classList.toggle('over',state==='over');
   if(pitchMeterLabel)pitchMeterLabel.textContent=state==='perfect'?'퍼펙트 존!':state==='over'?'과충전!':'투구 파워';
   if(pitchMeterFill)pitchMeterFill.style.width=pct+'%';
   if(pitchMeterPct)pitchMeterPct.textContent=pct+'%';
 }
 function playing(on,role,type,hand='right'){
   document.body.classList.toggle('in-game',on);
   document.body.classList.toggle('role-pitch',on&&role==='pitch');
   document.body.classList.toggle('hand-left',on&&hand==='left');
   if(!on){
     document.body.classList.remove('in-six','role-pitch','hand-left','clutch-mode','in-intro','in-outro','has-guide');
     delete document.body.dataset.play;lastDuel='';lastPaSig='';currentBoard=null;currentPhase='';
     if(paBanner)paBanner.hidden=true;pitchPower(null);callout(null);broadcast(null);tutorial(null);
   }
   pitches(type,on&&role==='pitch');action.textContent=role==='pitch'?'꾹 눌러 투구':'스윙';
   $('inputTip').hidden=true;
 }
 function playControls(s){
   const view=controlState(s,isTouchUI());
   document.body.dataset.play=s.phase;
   action.hidden=!view.label;action.textContent=view.label;
   if(ffBtn){
     ffBtn.hidden=!view.fast;
     ffBtn.textContent=s.fastForward?'5배속 중':'5배속';
     ffBtn.dataset.active=String(!!s.fastForward);
   }
   if(skipBtn)skipBtn.hidden=!view.fast;
   const tip=$('inputTip');tip.hidden=!view.tip;tip.textContent=view.tip;
   eventsBox.classList.toggle('show-tip',!!view.tip&&['타석 준비','투구 준비','세트 포지션','와인드업','투구'].includes(s.title));
   if(!view.pitchReady)wheelOpenMobile=false;
   pitches(s.selected,s.active&&view.showPitches);
   pitchBox.inert=!view.pitchReady;
 }
 return {drawCourse,menu,score,duel,support,playing,tutorial,setHand:h=>document.body.classList.toggle('hand-left',document.body.classList.contains('in-game')&&h==='left'),pitches,pickoffs,playControls,pitchPower,callout,flash,broadcast,openSettings,refreshSettings:()=>{if(activeDialog===sDialog)renderTab();},openCareer:office.open,openCinematic:opening.openCinematic,chooseHands:enter=>openPlayer('look',enter),get modal(){return !!activeDialog||office.visible||opening.visible;},
   loading:(stage,message)=>{document.body.dataset.parkBoot=stage;$('loadMsg').textContent=message;},
   loaded:()=>{delete document.body.dataset.parkBoot;$('loadMsg').textContent='';office.ready();},
   loadError:m=>{if(document.body.dataset.parkBoot)document.body.dataset.parkBoot='error';$('loadMsg').textContent=m;},
   status:(phase,title,detail)=>{$('phaseLabel').textContent=phase;$('call').textContent=title;$('callDetail').textContent=detail;},
   metric:(label,num,detail)=>{$('metric').hidden=!num;$('speedLabel').textContent=label;$('speed').textContent=num?Math.round(num):'—';$('detail').textContent=detail;},
   notify:m=>{clearTimeout(timer);$('notice').textContent=m;timer=setTimeout(()=>{$('notice').textContent='';},3500);}
 };
}

