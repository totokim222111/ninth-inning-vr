import {HANDLING,handlingKeys,BAT_READY,cycleBatReady,RELEASE_MODES,releaseKeys} from './diamond-input.js';
import {batContactKinds,batCue} from './bat-feedback.js';
import {resetTutorials} from './tutorial.js';
import {STADIUM_LIST,STADIUM_LABELS,WEATHER_LIST,WEATHER_LABELS} from './stadiums.js';
import {defaults,sliderGroups,statValue,VR_DISTANCE_LIST,VR_DISTANCE_PRESETS,VR_FOVEATION_LIST,
  VR_RESOLUTION_LIST,VR_RESOLUTION_PRESETS} from './league.js';

const cues=batContactKinds.map(kind=>batCue(kind,.76));
const pages=['조작','타격','투구','그립 맞춤','소리·진동','구장·화면'];
const cycle=(ids,id)=>ids[(ids.indexOf(id)+1)%ids.length];
const pct=n=>Math.round(n*100)+'%';
const paper='#fff5da',muted='#b6d2c9',gold='#ffce72';

// UI units refer to the existing 1440 x 904 canvas. Keep frequent actions
// close to the centre, with separate panels for setup and sound checks.
export function createClubhouseOptions({settings:s,app,drawText:text,drawCard:card,drawMeter:meter,
  addBtn:btn,refresh,toast,clearNotice,invalidate}){
  let page=0,resetPending=false,impact=null;
  const previousVolume={};
  function leave(){
    if(app.getGripCalibration?.()?.mode)app.setGripCalibration(null);
    resetPending=false;
    clearNotice();
  }
  function switchPage(next){
    if(next===page)return;
    leave();
    page=next;
    invalidate();
  }
  function set(key,value,notice){
    if(s[key]===value)return;
    s[key]=value;
    if(key==='weather')s.night=value==='night';
    app.changed();
    if(notice)toast(notice);
    invalidate();
  }
  function controls(){
    const hands=app.getHands?.()||s;
    const ready=s.batReady||'auto',strength=s.vrHandling||'auto';
    text('타석',62,264,25,gold);text('투구',732,264,25,gold);
    for(const [hand,key,x,id] of [[hands.batHand,'batHand',62,'bat'],[hands.throwHand,'throwHand',732,'throw']]){
      for(const [i,side] of ['left','right'].entries()){
        const label=(key==='batHand'?['좌타','우타']:['좌완','우완'])[i];
        btn('st-'+id+'-'+side,x+i*326,282,314,76,label+'   '+(i?'오른손':'왼손'),()=>{
          if(hand===side)return;
          app.setHands?.({[key]:side});refresh();
          toast(label+' 기준으로 손과 경기판 위치를 맞췄습니다');
        },{pressed:hand===side,fontSize:25});
      }
    }
    const feature={fontSize:25};
    const readyHint=ready==='auto'?'투수가 준비하면 자동으로 시작합니다':
      ready==='plate'?'타석에 설 때 배트 손 트리거로 시작합니다':'공마다 배트 손 트리거로 시작합니다';
    btn('st-bat-ready',62,384,640,88,'타석 준비 신호 · '+BAT_READY[ready],
      ()=>set('batReady',cycleBatReady(ready)),{...feature,sub:readyHint});
    const assistance={auto:'커리어는 표준, 6구 승부는 여유로 적용합니다',precision:'배트의 실제 위치와 타이밍을 우선합니다',relaxed:'높이와 타이밍 오차를 넓게 허용합니다'};
    btn('st-handling',732,384,640,88,'타격 보정 · '+HANDLING[strength],
      ()=>set('vrHandling',cycle(handlingKeys,strength)),{...feature,sub:assistance[strength]});
    btn('st-zone',62,486,640,82,'스트라이크존 · '+(s.zone?'표시':'숨김'),
      ()=>set('zone',!s.zone),{...feature,sub:'홈 플레이트 위에 판정 범위를 표시합니다'});
    btn('st-vr-gestures',732,486,640,82,'집중 존 · '+(s.vrGestures===false?'꺼짐':'켜짐'),
      ()=>set('vrGestures',s.vrGestures===false),{...feature,sub:'집중 100%에서 보조 손 그립을 0.35초 쥐세요'});
    if(resetPending){
      text('손과 그립 보정을 포함한 모든 설정을 처음 값으로 되돌릴까요?',62,643,24,paper,true,1280);
      btn('st-reset-cancel',62,677,640,86,'취소',()=>{resetPending=false;invalidate();},{fontSize:25});
      btn('st-reset-confirm',732,677,640,86,'설정 초기화',()=>{
        resetPending=false;
        Object.assign(s,defaults);
        for(const key in previousVolume)delete previousVolume[key];
        app.setHands?.({batHand:s.batHand,throwHand:s.throwHand});
        app.changed();refresh();toast('설정을 초기화했습니다');
      },{bg:'#783333',fontSize:25});
      return;
    }
    text('왼손 Y로 메뉴를 열고 닫습니다. 정면이 어긋났을 때는 위쪽의 위치 재설정을 누르세요.',62,642,22,muted,false,1308);
    btn('st-reset-tut',62,685,426,78,'첫 경기 안내 다시 보기',()=>{
      resetTutorials(s);app.changed();toast('다음 타석과 투구에 첫 경기 안내가 나옵니다');
    },{fontSize:23});
    btn('st-walk-reset',506,685,426,78,'라커룸 중앙 복귀',()=>{
      app.resetClubhouseWalk?.();toast('라커룸 중앙으로 이동했습니다');
    },{fontSize:23});
    btn('st-reset',950,685,422,78,'기본값 복원…',()=>{resetPending=true;invalidate();},{fontSize:22});
  }
  function audio(){
    const sliders=sliderGroups[2].rows.filter(([key])=>key!=='voice');
    sliders.forEach(([key,label,lo,hi,step],i)=>{
      const y=244+i*94,volume=s[key],off=volume<.005;
      const change=value=>{
        set(key,Math.max(lo,Math.min(hi,+value.toFixed(3))));
        if(key==='haptic')refresh();
      };
      text(label,62,y+44,24,paper);text(off?'꺼짐':pct(volume),286,y+44,25,gold);
      meter(419,y+26,359,16,volume,off?muted:'#8addc4');
      btn('st-m-'+key,820,y,126,70,'−',()=>change(volume-step),{fontSize:30,disabled:off});
      btn('st-p-'+key,958,y,126,70,'+',()=>change(volume+step),{fontSize:30,disabled:volume>=hi});
      btn('st-'+key+'-toggle',1098,y,274,70,off?'다시 켜기':'끄기',()=>{
        if(!off)previousVolume[key]=volume;
        change(off?(previousVolume[key]||defaults[key]):0);
      },{fontSize:23});
    });
    text('타격음과 진동 테스트',62,564,24,gold);
    cues.forEach((cue,i)=>btn('st-imp-'+i,62+i*330,588,317,78,cue.label,()=>{
      impact=i;app.previewImpact?.(cue);invalidate();
    },{pressed:impact===i,fontSize:24,disabled:s.haptic===0&&s.effects===0}));
    btn('st-snd-chant',62,692,640,76,'구장 응원',()=>app.previewSound?.('chant',.9),{disabled:s.effects===0,fontSize:23});
    btn('st-snd-home',732,692,640,76,'홈런 함성',()=>app.previewSound?.('home',1),{disabled:s.effects===0,fontSize:23});
  }

  function display(){
    const park=STADIUM_LIST.includes(s.stadium)?s.stadium:'auto';
    const weather=WEATHER_LIST.includes(s.weather)?s.weather:'auto';
    btn('st-stadium',62,236,640,70,'구장   '+STADIUM_LABELS[park],
      ()=>set('stadium',cycle(STADIUM_LIST,park)),{fontSize:23});
    btn('st-weather',732,236,640,70,'날씨   '+WEATHER_LABELS[weather],
      ()=>set('weather',cycle(WEATHER_LIST,weather)),{fontSize:23});
    function choices(y,label,note,key,ids,labels){
      text(label,62,y,23,gold);text(note,345,y,20,muted,false,1020);
      const dx=1324/ids.length;
      ids.forEach((id,i)=>btn('st-'+key+'-'+id,62+i*dx,y+18,dx-14,74,labels[i],
        ()=>set(key,id),{pressed:s[key]===id,fontSize:23}));
    }
    const distances=VR_DISTANCE_LIST.map((id,i)=>['가깝게','기본','넓게'][i]+'   '+Math.abs(VR_DISTANCE_PRESETS[id].panelZ).toFixed(2)+'m');
    choices(357,'정면 메뉴 거리','경기판 거리도 함께 바뀝니다. 벽면 기기는 제자리에 있습니다.','vrDistance',VR_DISTANCE_LIST,distances);
    choices(513,'주변부 화질 절약','높을수록 시야 가장자리의 해상도를 낮춰 화면 끊김을 줄입니다.','vrFoveation',VR_FOVEATION_LIST,['끔','약하게','균형','높게']);
    const applied=app.appliedVRScale?.();
    const actual=applied?'현재 '+Number(applied).toFixed(2)+'×   ':'';
    const action=app.vrResolutionPending?.()?'변경한 해상도는 VR에 다시 들어오면 적용됩니다.':'Quest 2 기본 배율은 0.92×입니다.';
    const scales=VR_RESOLUTION_LIST.map(id=>{
      const scale=VR_RESOLUTION_PRESETS[id].scale;
      return scale==='native'?'자동':scale.toFixed(2)+'×';
    });
    choices(669,'렌더링 해상도',actual+action,'vrResolution',VR_RESOLUTION_LIST,scales);
  }
  function motions(){
    // Position and angle are together in grip calibration. This page controls
    // the actual gains, timing and release behaviour used for each play.
    const bat=page===1,rows=sliderGroups[page-1].rows.filter(([key])=>!bat||!/^bat(?:Pos)?[XYZ]$/.test(key));
    const managed=app.careerControls?.()||{};
    const release=s.vrRelease||'standard';
    if(!bat){
      text('투구 보정',62,282,25,gold);
      releaseKeys.forEach((id,i)=>btn('st-release-'+id,260+376*i,235,360,70,RELEASE_MODES[id],()=>set('vrRelease',id),{pressed:id===release,fontSize:24}));
      const hint={
        standard:'어깨 앞의 표시 안에서 포수 쪽으로 던지면 손의 위치와 방향에 따라 코스를 보정합니다.',
        light:'자동 조준을 줄입니다. 손이 미트를 향해 움직이는 순간 검지 트리거를 놓으세요.',
        direct:'손을 놓은 방향으로 던집니다. 자동 조준과 최저 구속 보정이 꺼지며 구종과 선수 능력치는 유지됩니다.'
      };
      text(hint[release],62,347,21,muted,false,1302);
    }
    rows.forEach(([key,title,lo,hi,step,unit],i)=>{
      const locked=app.managed?.(key)&&Number.isFinite(managed[key]);
      const val=locked?managed[key]:s[key],y=bat?246+i*82:372+i*72;
      if(key==='pitchAssist'&&release==='direct'){
        text('릴리스 보정',62,y+41,23,muted);
        text('직접 투구 중에는 적용되지 않습니다',436,y+41,22,muted);
        return;
      }
      text(key==='pitchAssist'?'릴리스 기본 보정':title+(['batMargin','batTiming'].includes(key)?' 기준':''),62,y+41,24,paper);
      meter(436,y+24,300,14,(val-lo)/(hi-lo),locked?'#8cd6c6':'#ffcb78');
      text(statValue(val,unit),787,y+41,24,gold);
      if(locked){
        text('선수 능력치 적용',1062,y+41,22,muted);
        return;
      }
      const delta=unit==='°'?5:step;
      const change=n=>set(key,+Math.max(lo,Math.min(hi,n)).toFixed(3));
      btn('st-m-'+key,1024,y,166,62,'−',()=>change(val-delta),{fontSize:28,disabled:val<=lo});
      btn('st-p-'+key,1206,y,166,62,'+',()=>change(val+delta),{fontSize:28,disabled:val>=hi});
    });
    if(bat)text('VR에서 타격 보정에 따라 판정 범위가 달라집니다. 배트 각도와 위치는 그립 맞춤에서 조절하세요.',62,784,21,muted,false,1308);
  }
  function draw(grip){
    card(36,128,1368,698,true);
    pages.forEach((label,i)=>btn('st-pg-'+i,62+i*220,152,210,62,label,()=>switchPage(i),
      {pressed:page===i,fontSize:22}));
    if(page===0)controls();
    else if(page===3)grip();
    else if(page===4)audio();
    else if(page===5)display();
    else motions();
  }
  return {draw,leave};
}
