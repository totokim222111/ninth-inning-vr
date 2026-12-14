// Optional reference, never interrupts a new or returning player.
const guide=[
  ['opening','첫 경기','신인 등록에서 구단과 투수 보직을 고릅니다. 타석과 투구 손은 따로 정할 수 있습니다.','6구 승부에서는 기록 부담 없이 타격과 투구를 연습할 수 있습니다.'],
  ['training','두 개의 장갑','타자는 타점을 몸 앞에 두고 공의 높이에 맞춰 휘두르세요. 투수는 공을 쥔 채 포수 쪽으로 손을 뻗으면서 트리거를 놓으세요.','어깨 피로가 쌓이면 구속과 제구가 흔들립니다. 등판 전후에는 회복을 배정하세요.'],
  ['contract','시즌의 갈림길','6월부터 7월 말까지 다른 구단의 제안을 비교하세요. 보직에 따라 선발 등판과 불펜 기회가 달라집니다.','시즌이 끝나면 재계약하거나 새 구단에서 다음 시즌을 시작할 수 있습니다.']
];
export function createOpening(app){
  const byId=id=>document.getElementById(id);
  const dialog=byId('openingDialog'),prev=byId('openingPrev'),next=byId('openingNext');
  let index=0,done=null;
  function render(){
    const [art,title,body,detail]=guide[index];
    const fig=document.createElement('figure'),image=document.createElement('img');
    fig.className='opening-hero';image.src='./assets/story/'+art+'.webp';image.alt='';
    const cap=document.createElement('figcaption');
    for(const [tag,line] of [['small','시즌 안내  '+(index+1)+' / '+guide.length],['h3',title],['p',body],['blockquote',detail]]){
      const el=document.createElement(tag);el.textContent=line;
      if(tag==='blockquote')el.className='opening-quote';
      cap.append(el);
    }
    fig.append(image,cap);byId('openingStage').replaceChildren(fig);
    prev.disabled=index===0;next.textContent=index===guide.length-1?'완료':'다음';
  }
  function openCinematic(callback){
    done=typeof callback==='function'?callback:null;
    index=0;render();if(!dialog.open)dialog.showModal();
  }
  prev.onclick=()=>{index=Math.max(0,index-1);app.playUI?.('tab');render();};
  next.onclick=()=>{if(index===guide.length-1)dialog.close();else{index++;app.playUI?.('tab');render();}};
  byId('openingSkip').onclick=()=>dialog.close();
  dialog.onclose=()=>{const cb=done;done=null;cb?.();};
  dialog.onkeydown=e=>{
    if(e.key==='ArrowRight'){e.preventDefault();next.click();}
    if(e.key==='ArrowLeft'){e.preventDefault();prev.click();}
  };
  return {openCinematic,get visible(){return dialog.open;}};
}
