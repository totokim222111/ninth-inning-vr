import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {positions,baseName} from './field-play.js';
import {fielderWeight,fieldEye,behindPlate} from './field-framing.js';

// Both displays show the same live actors and ball as the player's field.
export function createFieldCamera(renderer,scene,anchor,firstPersonObjects){
  const frame=document.getElementById('defenseFeed'),caption=frame.querySelector('span');
  const target=new T.WebGLRenderTarget(512,288,{colorSpace:T.LinearSRGBColorSpace});
  target.texture.name='Live defense';
  renderer.initRenderTarget(target);
  const material=new T.MeshBasicMaterial({map:target.texture,depthWrite:false,depthTest:false,fog:false});
  const monitorGroup=new T.Group();
  function placePanel({x,y,z,yaw,tilt,scale}){
    monitorGroup.position.set(x,y,z);
    monitorGroup.rotation.set(tilt,yaw,0,'YXZ');
    monitorGroup.scale.setScalar(scale);
  }
  monitorGroup.visible=false;anchor.add(monitorGroup);
  // In the headset a hand held up close must stay in front of the feed.
  // Only the screen-space blit ignores the game depth buffer.
  const display=material.clone();display.depthTest=true;
  const monitor=new T.Mesh(new T.PlaneGeometry(.92,.5175),display);
  monitor.position.set(0,.018,0);monitor.renderOrder=12;monitorGroup.add(monitor);
  const capCanvas=document.createElement('canvas');capCanvas.width=800;capCanvas.height=72;
  const capCtx=capCanvas.getContext('2d'),capTex=new T.CanvasTexture(capCanvas);
  capTex.colorSpace=T.SRGBColorSpace;capTex.minFilter=T.LinearMipmapLinearFilter;capTex.magFilter=T.LinearFilter;
  capTex.generateMipmaps=true;capTex.anisotropy=Math.min(4,renderer.capabilities?.getMaxAnisotropy?.()||4);
  // The two constant colours at the end of the caption texture let us
  // draw the frame, trim and lower strip together without an extra atlas.
  capCtx.fillStyle='#0c2429';capCtx.fillRect(768,0,16,72);
  capCtx.fillStyle='#ffc253';capCtx.fillRect(784,0,16,72);
  function panel(w,h,y,z,texel){
    const g=new T.PlaneGeometry(w,h).translate(0,y,z),uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++){
      if(texel)uv.setXY(i,texel/800,.5);
      else uv.setX(i,uv.getX(i)*768/800);
    }
    return g;
  }
  const trim=mergeGeometries([
    panel(.955,.605,-.016,-.004,776),panel(.955,.012,.284,-.002,792),panel(.92,.092,-.284,0)
  ]);
  const capStrip=new T.Mesh(trim,new T.MeshBasicMaterial({map:capTex,depthWrite:false,fog:false,toneMapped:false}));
  capStrip.name='Field camera trim and caption';capStrip.renderOrder=11;monitorGroup.add(capStrip);
  let lastVrCap='';
  function drawVrCap(text,stat=''){
    const sig=text+'|'+stat;if(sig===lastVrCap)return;lastVrCap=sig;
    capCtx.fillStyle='#0a2026';capCtx.fillRect(0,0,768,72);
    capCtx.fillStyle='#ffc253';capCtx.fillRect(0,8,8,56);
    capCtx.fillStyle='#ffffff';capCtx.font='700 34px "Noto Sans KR", "Malgun Gothic", sans-serif';capCtx.textBaseline='middle';
    capCtx.textAlign='left';capCtx.fillText(text,24,37);
    if(stat){capCtx.fillStyle='#9be6cf';capCtx.textAlign='right';capCtx.font='700 30px "Noto Sans KR", "Malgun Gothic", sans-serif';capCtx.fillText(stat,746,37);}
    capTex.needsUpdate=true;
  }
  const overlay=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,.1,2);
  flat.position.z=1;overlay.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
  const lens=new T.PerspectiveCamera(35,16/9,.12,350);
  const subject=new T.Vector3(),look=new T.Vector3(),interest=new T.Vector3(),eye=new T.Vector3(),homePlate=new T.Vector3(0,.9,0);
  const vp=new T.Vector4(),sc=new T.Vector4();
  let previous=null,lastTime=-1,angle=1,rect=null,width=0,height=0,frames=0,trackedId=null,trackedRunner=null;
  const scorebug=document.getElementById('scorebug');
  const hudLayout=new ResizeObserver(()=>{
    frame.style.setProperty('--scorebug-bottom',Math.ceil(scorebug.getBoundingClientRect().bottom)+'px');
    rect=null;
  });
  hudLayout.observe(scorebug);
  const actor=(team,id)=>id===7?team.pitcher:id===8?team.catcher:team.fielders[id];
  // The feed uses linear light while the display is sRGB. Queue the
  // linear variants before the first hidden feed render can block on them.
  function compile(root,camera){
    const before=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    try{
      renderer.setRenderTarget(target);
      return renderer.compileAsync(root,camera,scene);
    }finally{renderer.setRenderTarget(before,face,level);}
  }
  function warm(camera){
    // Upload the stadium and compile the feed's render-target variants before the first hit.
    const before=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const refresh=renderer.shadowMap.needsUpdate;
    try{
      renderer.shadowMap.needsUpdate=false;renderer.setRenderTarget(target);renderer.render(scene,camera);
    }finally{renderer.setRenderTarget(before,face,level);renderer.shadowMap.needsUpdate=refresh;}
  }
  function update(s,team,ball,immersive,menu,offense){
    // Keep the first part of the swing and launch in the batter's view.
    const play=s.active&&s.fieldTime>=.33&&!(s.phase==='final'&&s.recovery?.t>1.1)?s.field:null;
    const hiddenFrame=!play||immersive;if(frame.hidden!==hiddenFrame)frame.hidden=hiddenFrame;
    monitorGroup.visible=!!play&&immersive&&!menu;
    if(!play){previous=null;trackedRunner=null;rect=null;return;}
    const t=s.fieldTime,newPlay=previous!==play;
    if(newPlay){previous=play;lastTime=-1;angle=play.focus.x>0?-1:1;}
    if(!immersive&&(!rect||width!==innerWidth||height!==innerHeight)){
      rect=frame.getBoundingClientRect();width=innerWidth;height=innerHeight;
    }
    if(menu||!newPlay&&t-lastTime<1/(immersive?18:24))return;
    const dt=newPlay?0:Math.min(.24,t-lastTime);lastTime=t;
    const sample=s.fieldBall,pass=sample?.pass,id=sample?.owner??play.primary;
    let gap=0;
    const lastRunner=trackedRunner,lastThrow=play.sends.at(-1);
    let runner=null;
    if(s.phase==='flight'&&t>=play.fielded){
      if(play.flight.kind==='home')runner=play.runners.find(r=>r.from===-1);
      else if(sample?.owner!=null&&t>Math.max(play.fielded,lastThrow?.end||0)+.28)
        runner=play.runners.find(r=>!r.out&&r.arrival>t&&r.dest>r.from);
    }
    trackedRunner=runner?.from??null;
    if(runner&&offense){
      trackedId=null;subject.copy(offense.runners[runner.from+1].root.position);subject.y=1.02;
    }else if(pass){
      // Follow the throw across the diamond, arriving at the receiving glove.
      const u=sample.u,smooth=u*u*(3-2*u);
      subject.copy(actor(team,pass.from).root.position).lerp(actor(team,pass.to).root.position,smooth);
      subject.lerp(ball.position,.62);subject.y=T.MathUtils.clamp(ball.position.y,1,4);
      trackedId=u<.48?pass.from:pass.to;
    }else{
      trackedId=id;subject.copy(actor(team,id).root.position);subject.y=1.1;
      if(t<play.fielded&&ball.visible){
        interest.copy(ball.position).sub(subject);gap=interest.length();
        subject.addScaledVector(interest,1-fielderWeight(gap));
      }
    }
    // Three set pieces break the standing three-quarter shot: the drive that is
    // leaving, the pivot at second on a double play, and the play at the plate.
    const going=s.phase==='flight'&&play.flight.kind==='home'&&t<play.fielded&&ball.visible;
    const atPlate=!!runner&&!!offense&&!going&&runner.dest===3&&runner.from>=1&&Math.hypot(subject.x,subject.z)<10;
    const pivot=!!pass&&!runner&&play.result?.kind==='doublePlay'&&
      Math.hypot(actor(team,pass.to).root.position.x,actor(team,pass.to).root.position.z+38.789)<4.6;
    const desired=going||gap>22?'타구 추적':atPlate?'홈 승부':runner?'주루 · '+baseName(runner.dest):pass?positions[pass.from]+' → '+positions[pass.to]:positions[trackedId];
    const stat=s.metrics?.exit?Math.round(s.metrics.exit)+' km/h · '+Math.round(s.metrics.angle||0)+'°':'';
    if(caption.textContent!==desired)caption.textContent=desired;
    if(immersive)drawVrCap(desired,stat);
    // A slightly elevated three-quarter view keeps the feet, pocket and base in shot.
    const zoom=T.MathUtils.clamp(play.fielded-t,0,1)*.20+.80;
    fieldEye(eye,subject,angle,zoom,gap);
    let fov=35;
    if(going){
      // High behind the plate, riding the ball out toward the seats.
      subject.copy(ball.position);
      const x=ball.position.x*.22;
      eye.set(x,8.5+ball.position.y*.30,behindPlate(x));fov=44;
    }else if(atPlate){
      // Down in the dirt on the first-base side as the runner comes home.
      subject.lerp(homePlate,.4);eye.set(4.8,1.25,3.6);
    }else if(pivot){
      // Tight and low on the bag while the relay turns.
      eye.set(subject.x+angle*4.0,subject.y+1.5,subject.z+6.4);
    }
    if(lens.fov!==fov){lens.fov=fov;lens.updateProjectionMatrix();}
    const blend=newPlay||lastRunner!==trackedRunner?1:1-Math.exp(-dt*(pass?17:10));
    lens.position.lerp(eye,blend);look.lerp(subject,gap>1?1:blend);lens.lookAt(look);lens.updateMatrixWorld(true);
    const before=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const xrEnabled=renderer.xr.enabled,shadowRefresh=renderer.shadowMap.needsUpdate;
    const hidden=firstPersonObjects.map(o=>o.visible),anchorVisible=anchor.visible,pitcher=team.pitcher;
    const pitcherVisible=pitcher.root.visible,firstPerson=pitcher.firstPerson;
    try{
      renderer.xr.enabled=false;renderer.shadowMap.needsUpdate=false;
      firstPersonObjects.forEach(o=>{o.visible=false;});anchor.visible=false;
      pitcher.root.visible=true;pitcher.setFirstPerson(false);
      renderer.setRenderTarget(target);renderer.render(scene,lens);frames++;
    }finally{
      renderer.setRenderTarget(before,face,level);renderer.xr.enabled=xrEnabled;renderer.shadowMap.needsUpdate=shadowRefresh;
      pitcher.setFirstPerson(firstPerson);pitcher.root.visible=pitcherVisible;anchor.visible=anchorVisible;
      firstPersonObjects.forEach((o,i)=>{o.visible=hidden[i];});
    }
  }
  function drawFlat(){
    if(frame.hidden||!rect)return;
    renderer.getViewport(vp);renderer.getScissor(sc);
    const test=renderer.getScissorTest(),clears=renderer.autoClear;
    try{
      renderer.autoClear=false;renderer.setViewport(rect.left,height-rect.bottom,rect.width,rect.height);
      renderer.setScissor(rect.left,height-rect.bottom,rect.width,rect.height);renderer.setScissorTest(true);
      renderer.render(overlay,flat);
    }finally{renderer.autoClear=clears;renderer.setViewport(vp);renderer.setScissor(sc);renderer.setScissorTest(test);}
  }
  return {warm,compile,update,drawFlat,placePanel,sample(){return {visible:monitorGroup.visible||!frame.hidden,
    panel:monitorGroup.visible?monitorGroup.position.toArray():null,frames,subject:trackedId,runner:trackedRunner,screen:subject.clone().project(lens)};}};
}
