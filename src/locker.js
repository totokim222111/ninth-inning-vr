import {faces,builds,hairstyles,styles,skinTones,hairColors,kitPalettes,clubKit,getLook} from './appearance.js';
import {playerHands,handsLocked} from './league.js';

const el=id=>document.getElementById(id);
const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const skinNames=['아이보리','샌드','허니','브론즈','엄버','에스프레소'];
const hairNames=['블랙','다크 브라운','체스트넛','코퍼','샌디 블론드','실버'];

export function createLocker(preview) {
  const tabs={look:el('lookTab'),kit:el('kitTab'),stats:el('statsTab')};
  const choices=el('lookChoices'),canvas=el('lookCanvas');
  let tab='look',team,player,current,hands,locked=false,view='face',cap=false,drag=null,paint=0;
  const drafts=new Map();
  function showModel(replay=false) {
    cancelAnimationFrame(paint);
    if(tab==='stats'||!current||!el('playerDialog').open)return;
    paint=requestAnimationFrame(()=>preview.show({...current,headwear:cap||view==='pitch'?'game':'bare'},view,replay,hands.throwHand));
  }
  function chooseView(next) {
    view=next;
    el('portraitCamera').setAttribute('aria-pressed',String(next==='face'));
    el('fullCamera').setAttribute('aria-pressed',String(next==='body'));
    el('pitchPreview').setAttribute('aria-pressed',String(next==='pitch'));
    el('wearCap').hidden=next==='pitch';
    showModel(next==='pitch');
  }
  function setValue(key,value) {current[key]=value;showModel();}
  function select(label,key,options) {
    const wrap=make('label',label),input=make('select');
    wrap.className='look-select';input.id='look-'+key;
    for(const [id,name] of options)input.add(new Option(name,id));
    input.value=current[key];input.onchange=()=>setValue(key,input.value);wrap.append(input);return wrap;
  }
  function swatches(label,key,colors,names) {
    const group=make('fieldset'),legend=make('legend',label),row=make('div');
    group.className='look-swatches';row.className='swatch-row';group.append(legend,row);
    const custom=make('label'),picker=make('input');
    custom.className='custom-tone';custom.title=label+' 직접 선택';custom.append(make('span','+'),picker);
    picker.type='color';picker.id='look-'+key;picker.setAttribute('aria-label',custom.title);
    const update=()=>{
      for(const b of row.querySelectorAll('button'))b.setAttribute('aria-pressed',String(current[key]===b.dataset.value));
      picker.value=current[key];custom.style.setProperty('--swatch',current[key]);custom.classList.toggle('chosen',!colors.includes(current[key]));
    };
    colors.forEach((c,i)=>{
      const b=make('button');b.type='button';b.dataset.value=c;b.className='swatch';b.style.setProperty('--swatch',c);
      b.title=names[i];b.setAttribute('aria-label',label+' '+names[i]);
      b.onclick=()=>{setValue(key,c);update();};row.append(b);
    });
    row.append(custom);picker.oninput=()=>{setValue(key,picker.value);update();};update();return group;
  }
  function slider(label,key,lo,hi) {
    const row=make('div'),title=make('label',label),out=make('output'),inp=make('input');
    row.className='range look-range';inp.id='look-'+key;inp.type='range';inp.min=lo;inp.max=hi;inp.step=1;
    inp.value=Math.round(current[key]*100);title.htmlFor=inp.id;out.htmlFor=inp.id;
    out.textContent=inp.value+'%';inp.oninput=()=>{out.textContent=inp.value+'%';setValue(key,Number(inp.value)/100);};
    row.append(title,out,inp);return row;
  }
  function kitColors() {
    const wrap=make('div');wrap.className='kit-colors';
    for(const [key,label] of [['jersey','상의'],['trim','배색'],['pants','하의']]){
      const l=make('label',label),c=make('input');c.type='color';c.id='look-'+key;c.value=current[key];
      c.oninput=()=>{setValue(key,c.value);syncPalettes();};l.append(c);wrap.append(l);
    }
    return wrap;
  }
  function values(palette){const kit=clubKit(team);return palette||[kit.jersey,kit.trim,kit.pants];}
  function syncPalettes(){
    choices.querySelectorAll('.kit-palette').forEach((b,i)=>{
      const cols=values(kitPalettes[i][1]);
      b.setAttribute('aria-pressed',String(cols[0]===current.jersey&&cols[1]===current.trim&&cols[2]===current.pants));
    });
  }
  function fillChoices() {
    choices.replaceChildren();if(!current||tab==='stats')return;
    if(tab==='look'){
      const pair=make('div');pair.className='look-pair';pair.append(select('얼굴형','face',faces),select('체형','build',builds));
      choices.append(pair,swatches('피부색','skin',skinTones,skinNames),select('헤어','hair',hairstyles),
        swatches('머리색','hairColor',hairColors,hairNames),slider('얼굴 크기','faceScale',92,108),slider('체격','buildScale',92,110));
    }else{
      const set=make('fieldset'),row=make('div');set.className='look-swatches';row.className='kit-palettes';set.append(make('legend','컬러 팔레트'),row);
      kitPalettes.forEach(([name,palette])=>{
        const b=make('button'),sample=make('i'),cols=values(palette);b.className='kit-palette';b.type='button';
        cols.forEach(c=>{const stripe=make('i');stripe.style.backgroundColor=c;sample.append(stripe);});
        sample.setAttribute('aria-hidden','true');b.append(sample,make('span',name));
        b.onclick=()=>{[current.jersey,current.trim,current.pants]=cols;
          for(const key of ['jersey','trim','pants'])el('look-'+key).value=current[key];
          syncPalettes();showModel();};row.append(b);
      });
      choices.append(select('유니폼 스타일','style',styles),set,kitColors());syncPalettes();
    }
  }
  function open(next='look') {
    tab=next;
    for(const [key,b] of Object.entries(tabs))b.setAttribute('aria-pressed',String(key===tab));
    el('lockerStudio').hidden=tab==='stats';el('recordPanel').hidden=tab!=='stats';
    fillChoices();
    if(tab==='stats'){cancelAnimationFrame(paint);preview.hide();}
    else chooseView(tab==='look'?'face':'body');
  }
  function selectPlayer(t,p,activeLook,career) {
    team=t;player=p;const key=team+'.'+player.id;
    if(!drafts.has(key))drafts.set(key,{look:activeLook?{...activeLook}:getLook(team,player),hands:playerHands(career)});
    const draft=drafts.get(key);current=draft.look;locked=!!career.pro||handsLocked(career);
    if(locked)draft.hands=playerHands(career);
    hands=draft.hands;
    for(const name of ['throwHand','batHand']){
      const group=el(name+'Group');group.disabled=locked;
      for(const input of group.querySelectorAll('input'))input.checked=input.value===hands[name];
    }
    el('playerSaveNote').textContent=career.pro?'투구 손과 타석은 설정의 환경 탭에서 바꿀 수 있습니다.':locked?'진행 중인 경기의 투구 손과 타석은 환경 설정에서 바꿀 수 있습니다.':'이 브라우저에 저장';
    fillChoices();showModel();
  }
  for(const input of document.querySelectorAll('.hand-picks input')){
    input.onchange=()=>{
      if(locked||!hands||!input.checked)return;
      hands[input.name]=input.value;if(input.name==='throwHand'&&view==='pitch')showModel(true);
    };
  }
  function close(){cancelAnimationFrame(paint);drafts.clear();current=null;drag=null;cap=false;el('wearCap').setAttribute('aria-pressed','false');preview.hide(true);}
  for(const [key,b] of Object.entries(tabs))b.onclick=()=>open(key);
  el('portraitCamera').onclick=()=>chooseView('face');el('fullCamera').onclick=()=>chooseView('body');
  el('pitchPreview').onclick=()=>chooseView('pitch');
  el('wearCap').onclick=()=>{cap=!cap;el('wearCap').setAttribute('aria-pressed',String(cap));showModel();};
  el('rotateLeft').onclick=()=>preview.rotate(-Math.PI/8);el('rotateRight').onclick=()=>preview.rotate(Math.PI/8);
  canvas.onpointerdown=e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX};canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;preview.rotate((e.clientX-drag.x)*.012);drag.x=e.clientX;};
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
  canvas.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();preview.rotate(e.key==='ArrowLeft'?-.14:.14);}};
  return {open,selectPlayer,close,get look(){return current;},get hands(){return hands;}};
}
