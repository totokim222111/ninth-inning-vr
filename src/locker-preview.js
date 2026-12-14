import * as T from 'three';
import {createPlayer,createBaseball} from './actors.js';
import {PITCH_DURATION,PITCH_RELEASE,PITCH_RELEASE_TIME} from './pitch-motion.js';
import {makeBall,advance,spinFor,STEP} from './physics.js';

// Draw the editor with the game's renderer and assets. Copy only a changed
// viewport into the dialog before the stadium pass redraws the main canvas.
export function createLockerPreview(renderer,lighting,park,tier='high') {
  const canvas=document.getElementById('lookCanvas'),message=document.getElementById('lookLoading');
  const ctx=canvas.getContext('2d',{alpha:false});
  const viewport=new T.Vector4(),scissor=new T.Vector4(),target=new T.Vector3();
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(29,1,.04,55);
  scene.background=new T.Color('#394e50');scene.fog=new T.FogExp2('#394e50',.13);
  const floor=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshStandardMaterial({color:'#566d68',roughness:.93}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-.016;floor.receiveShadow=true;scene.add(floor);
  const mound=new T.Group(),clay=park.captureRoot.getObjectByName('Regulation pitching mound');
  const dirt=new T.Mesh(clay.geometry,new T.MeshStandardMaterial({color:'#b17e5a',roughness:.95}));
  dirt.position.z=18.44;dirt.receiveShadow=true;mound.add(dirt);
  const rubber=new T.Mesh(new T.BoxGeometry(.61,.017,.152),new T.MeshStandardMaterial({color:'#dfdac7',roughness:.83}));
  rubber.position.y=.264;rubber.receiveShadow=true;mound.add(rubber);mound.visible=false;scene.add(mound);
  const contact=document.createElement('canvas');contact.width=contact.height=96;
  const brush=contact.getContext('2d'),grad=brush.createRadialGradient(48,48,0,48,48,48);
  grad.addColorStop(0,'rgba(6,18,18,.72)');grad.addColorStop(.49,'rgba(6,18,18,.36)');grad.addColorStop(1,'rgba(6,18,18,0)');
  brush.fillStyle=grad;brush.fillRect(0,0,96,96);
  const occlusion=new T.Mesh(new T.PlaneGeometry(1.14,.61),new T.MeshBasicMaterial({map:new T.CanvasTexture(contact),transparent:true,depthWrite:false}));
  occlusion.rotation.x=-Math.PI/2;occlusion.position.y=-.014;scene.add(occlusion);
  scene.add(new T.HemisphereLight('#eaf4ff','#aea998',1.30));
  const key=new T.DirectionalLight('#ffdfbc',2.40);key.position.set(-2.8,3.4,3.5);key.castShadow=true;
  key.shadow.mapSize.set(512,512);Object.assign(key.shadow.camera,{left:-2.5,right:2.5,bottom:-2.5,top:2.5,near:.1,far:10});
  key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.009;key.shadow.bias=-.0002;scene.add(key);
  const fill=new T.DirectionalLight('#edf2ff',1.22);fill.position.set(1.1,1.65,4.2);scene.add(fill);
  const rim=new T.DirectionalLight('#c5e4f1',1.55);rim.position.set(2.4,2.2,-1.5);scene.add(rim);
  scene.environmentIntensity=.56;
  let studioMap,studioPending=false;
  const diagnostic=new URLSearchParams(location.search).has('qa');
  const actors={},flyingBall=createBaseball(),throwDirection=new T.Vector3(),vertical=new T.Vector3(0,1,0);
  scene.add(flyingBall);flyingBall.visible=false;
  let actor,visible=false,dirty=false,yaw=.15,view='face',last='',appliedLook='',serial=0,settled=false,started=0,lastDraw=0;
  let previewThrowHand='right';
  function show(look,framing,replay=false,throwHand='right') {
    if(!studioPending){
      studioPending=true;
      lighting.studioEnvironment().then(texture=>{studioMap=texture;dirty=true;}).catch(()=>{studioPending=false;});
    }
    const kind=framing==='pitch'?'pitcher':'preview';
    if(!actors[kind]){actors[kind]=createPlayer(kind,'home',tier);scene.add(actors[kind].root);}
    actor=actors[kind];for(const a of Object.values(actors))a.root.visible=a===actor;
    visible=true;view=framing;dirty=true;previewThrowHand=throwHand;
    const serialized=JSON.stringify(look),key=kind+serialized;
    if(view==='pitch'&&(replay||last!==key))started=performance.now();
    if(last===key)return;
    last=key;const seq=++serial;
    if(!settled){message.hidden=false;message.textContent='선수 모델을 불러오는 중…';}
    const applied=actor.setAppearance(look);
    Promise.all([actor.ready,applied]).then(([ready,painted])=>{
      if(seq!==serial)return;
      if(!ready||painted===false)throw new Error('선수 모델을 불러오지 못했습니다.');
      actor.pose('portrait',0);settled=true;appliedLook=serialized;message.hidden=true;dirty=true;
      if(view==='pitch')started=performance.now();
    }).catch(()=>{if(seq===serial){message.hidden=false;message.textContent='선수 모델을 불러오지 못했습니다.';}});
  }
  function hide(reset=false){visible=false;if(reset){yaw=.15;last='';serial++;}}
  new ResizeObserver(()=>{dirty=true;}).observe(canvas);
  function render() {
    if(!visible||!canvas.clientWidth||!canvas.clientHeight)return;
    const now=performance.now(),t=Math.min(PITCH_DURATION,Math.max(0,(now-started)/1000));
    if(!dirty&&!(view==='pitch'&&settled&&lastDraw<started+PITCH_DURATION*1000&&now-lastDraw>=1000/60-.6))return;
    const screen=renderer.domElement,ratio=renderer.getPixelRatio();
    const factor=Math.min(1.55,screen.width/canvas.clientWidth,screen.height/canvas.clientHeight);
    const w=Math.max(1,Math.floor(canvas.clientWidth*factor)),h=Math.max(1,Math.floor(canvas.clientHeight*factor));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    scene.environment=studioMap||lighting.dayEnvironment();
    actor.root.rotation.y=yaw;actor.root.position.y=view==='pitch'?.255:0;
    actor.root.scale.x=view==='pitch'&&previewThrowHand==='left'?-1:1;flyingBall.visible=false;
    mound.visible=view==='pitch';mound.rotation.y=yaw;occlusion.visible=view!=='pitch';
    if(view==='pitch'){
      if(t>=PITCH_RELEASE_TIME&&t<PITCH_RELEASE_TIME+.22){
        actor.pose('pitch',PITCH_RELEASE);
        const origin=actor.rightHandWorld(target);
        throwDirection.set(0,-.036,1).normalize().applyAxisAngle(vertical,yaw).multiplyScalar(38.5);
        const b=makeBall(origin,throwDirection,spinFor('fast',actor.root.scale.x));
        for(let left=t-PITCH_RELEASE_TIME;left>1e-7;left-=STEP)advance(b,Math.min(STEP,left));
        flyingBall.position.copy(b.p);flyingBall.visible=true;
      }
      actor.pose('pitch',t/PITCH_DURATION);
    }else actor.pose('portrait',0);
    actor.root.updateMatrixWorld(true);
    cam.aspect=w/h;cam.updateProjectionMatrix();
    if(view==='face'){
      actor.head.localToWorld(target.set(0,.110,.025));
      cam.position.set(0,target.y+.028,1.02);cam.lookAt(0,target.y,.02);
    }else if(view==='pitch'){
      cam.position.set(-2.05,1.55,4.28);cam.lookAt(0,1.18,.60);
    }else{
      cam.position.set(0,1.10,4.08);cam.lookAt(0,.94,.015);
    }
    renderer.getViewport(viewport);renderer.getScissor(scissor);
    const oldTest=renderer.getScissorTest(),refresh=renderer.shadowMap.needsUpdate;
    try{
      park.receiverWeight.value=0;
      renderer.setViewport(0,0,w/ratio,h/ratio);renderer.setScissor(0,0,w/ratio,h/ratio);
      renderer.setScissorTest(true);renderer.shadowMap.needsUpdate=true;renderer.render(scene,cam);
      ctx.drawImage(screen,0,screen.height-h,w,h,0,0,w,h);dirty=false;lastDraw=now;
      if(diagnostic){
        canvas.dataset.look=appliedLook;canvas.dataset.view=view;canvas.dataset.throwHand=previewThrowHand;
        canvas.dataset.pitchTime=view==='pitch'?t.toFixed(3):'';
      }
    }finally{
      park.receiverWeight.value=1;
      renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(oldTest);
      renderer.shadowMap.needsUpdate=refresh;
    }
  }
  return {show,hide,render,rotate(offset){yaw=(yaw+offset)%(Math.PI*2);dirty=true;}};
}
