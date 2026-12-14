import * as T from 'three';

// A stand stays a single material batch. Its vertices, colours, seating IDs and
// normals stay put. Only the index spans in the union of the eyes are submitted.
// The padding covers fan animation, crew gestures and the outer edges of the lens.
export function parkVisibility(scene,root,tier){
  const jobs=[],eyes=[new T.Frustum(),new T.Frustum()];
  const projection=new T.Matrix4(),instance=new T.Matrix4(),point=new T.Vector3();
  const previous=scene.onBeforeRender;
  const heads=[new T.Vector3(),new T.Vector3()],stageInverse=new T.Matrix4();
  let count=0,revision=0;
  const enabled=new URLSearchParams(location.search).get('stands')!=='full';
  let bypass=false;
  function visible(box){
    return !count||eyes[0].intersectsBox(box)||(count===2&&eyes[1].intersectsBox(box));
  }
  function add(ranges,apply){
    jobs.push(()=>{
      let dirty=false;
      for(let i=0;i<ranges.length;i++){
        const range=ranges[i],inView=visible(range.box);
        if(range.visible!==inView){dirty=true;range.visible=inView;}
      }
      if(dirty){revision++;apply();}
    });
  }
  function surface(mesh,triangles=128,pad=1.2){
    if(!enabled||!mesh?.geometry.index||mesh.castShadow)return;
    const geometry=mesh.geometry,index=geometry.index,all=index.array.slice(),position=geometry.attributes.position;
    const ranges=[],size=triangles*3;
    for(let start=0;start<all.length;start+=size){
      const end=Math.min(all.length,start+size),box=new T.Box3();
      for(let j=start;j<end;j++)box.expandByPoint(point.fromBufferAttribute(position,all[j]));
      ranges.push({box:box.expandByScalar(pad),indices:all.subarray(start,end),visible:true});
    }
    index.setUsage(T.DynamicDrawUsage);
    add(ranges,()=>{
      let offset=0;
      for(let i=0;i<ranges.length;i++){
        const r=ranges[i];
        if(!r.visible)continue;
        index.array.set(r.indices,offset);offset+=r.indices.length;
      }
      geometry.setDrawRange(0,offset);
      if(offset){
        index.clearUpdateRanges();index.addUpdateRange(0,offset);index.needsUpdate=true;
      }
    });
  }
  function instances(mesh,pad=1.1){
    if(!enabled||!mesh?.isInstancedMesh||mesh.castShadow)return;
    const ranges=[],colors=mesh.instanceColor,matrices=mesh.instanceMatrix;
    const data=matrices.array.slice(),inks=colors?.array.slice();
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    // The complete bound stays valid when only a subset is drawn.
    if(!mesh.boundingSphere)mesh.computeBoundingSphere();
    for(let i=0;i<mesh.count;i++){
      const box=mesh.geometry.boundingBox.clone().applyMatrix4(instance.fromArray(data,i*16));
      ranges.push({box:box.expandByScalar(pad),matrix:data.subarray(i*16,i*16+16),tint:inks?.subarray(i*3,i*3+3),visible:true});
    }
    matrices.setUsage(T.DynamicDrawUsage);colors?.setUsage(T.DynamicDrawUsage);
    add(ranges,()=>{
      let n=0;
      for(let i=0;i<ranges.length;i++){
        const r=ranges[i];
        if(!r.visible)continue;
        matrices.array.set(r.matrix,16*n);
        if(colors)colors.array.set(r.tint,n*3);
        n++;
      }
      mesh.count=n;matrices.needsUpdate=true;
      if(colors)colors.needsUpdate=true;
    });
  }
  // Each uniform vertex of a procedural catcher has one rigid bone. The
  // convex bounds of the posed bones also cover a fully extended glove arm.
  // Constrain only the main pass. The shadow map still receives the player.
  function registerCatcher(player){
    if(!enabled||tier!=='vr')return;
    const mesh=player.root.getObjectByName('Articulated uniform');
    if(!mesh?.isSkinnedMesh)return;
    const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
    const bounds=mesh.skeleton.bones.map((bone,i)=>({bone,box:new T.Box3(),
      bind:mesh.skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix)}));
    for(let i=0;i<position.count;i++){
      if(skinWeight.getX(i)!==1)return;
      const block=bounds[skinIndex.getX(i)];
      block.box.expandByPoint(point.fromBufferAttribute(position,i).applyMatrix4(block.bind));
    }
    const blocks=bounds.filter(b=>!b.box.isEmpty()),one=new T.Box3(),all=new T.Box3();
    let skip=false,restore=null;
    jobs.push(()=>{
      skip=false;
      if(!count||!player.root.visible||!player.root.parent?.visible)return;
      all.makeEmpty();
      for(const b of blocks)all.union(one.copy(b.box).applyMatrix4(b.bone.matrixWorld));
      skip=!visible(all.applyMatrix4(stageInverse).expandByScalar(.025));
    });
    const before=mesh.onBeforeRender,after=mesh.onAfterRender;
    mesh.onBeforeRender=function(...args){
      before.apply(this,args);
      if(skip&&root.visible){
        restore=mesh.geometry.drawRange.count;mesh.geometry.drawRange.count=0;
      }
    };
    mesh.onAfterRender=function(...args){
      if(restore!==null){mesh.geometry.drawRange.count=restore;restore=null;}
      after.apply(this,args);
    };
  }
  // For repeated single-sided roofs, a face which is back-facing for *every*
  // placement from the entire head-movement volume can never reach the display.
  // Rebuild only when the player moves out of that volume, never on head turns.
  function oneSided(mesh,reach=3.5){
    const g=mesh?.geometry;
    if(!enabled||!g?.index||mesh.castShadow||mesh.material.side!==T.FrontSide||!mesh.isInstancedMesh)return;
    const ids=g.index,full=ids.array.slice(),p=g.attributes.position;
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3(),planes=[];
    for(let i=0;i<full.length;i+=3){
      a.fromBufferAttribute(p,full[i]);b.fromBufferAttribute(p,full[i+1]);c.fromBufferAttribute(p,full[i+2]);
      n.crossVectors(b.sub(a),c.sub(a)).normalize();
      planes.push(new T.Plane().setFromNormalAndCoplanarPoint(n,a));
    }
    const locals=[],origin=new T.Vector3();
    for(let j=0;j<mesh.count;j++){
      mesh.getMatrixAt(j,instance);
      if(instance.determinant()<=0)return;
      const inv=instance.clone().invert();
      // Instances contain translation, yaw and scale only. The inverse
      // transforms a sphere into an ellipsoid bounded by this radius.
      const e=inv.elements;
      const stretch=Math.max(Math.hypot(e[0],e[4],e[8]),Math.hypot(e[1],e[5],e[9]),Math.hypot(e[2],e[6],e[10]));
      locals.push({inv,center:new T.Vector3(),radius:reach*stretch+.02});
    }
    let active=false;
    ids.setUsage(T.DynamicDrawUsage);
    jobs.push(()=>{
      if(!count){
        if(!active)return;
        ids.array.set(full);g.setDrawRange(0,full.length);ids.clearUpdateRanges();ids.needsUpdate=true;active=false;return;
      }
      if(active&&origin.distanceToSquared(heads[0])<reach*reach&&(count===1||origin.distanceToSquared(heads[1])<reach*reach))return;
      origin.copy(heads[0]);if(count===2)origin.lerp(heads[1],.5);
      for(const local of locals)local.center.copy(origin).applyMatrix4(local.inv);
      let k=0;
      for(let f=0;f<planes.length;f++){
        const plane=planes[f];
        for(let j=0;j<locals.length;j++){
          const view=locals[j];
          if(plane.distanceToPoint(view.center)<-view.radius)continue;
          ids.array[k++]=full[f*3];ids.array[k++]=full[f*3+1];ids.array[k++]=full[f*3+2];break;
        }
      }
      g.setDrawRange(0,k);ids.clearUpdateRanges();ids.addUpdateRange(0,k);ids.needsUpdate=true;
      revision++;active=true;
    });
  }
  scene.onBeforeRender=function(renderer,stage,view,target){
    previous.call(this,renderer,stage,view,target);
    if(!enabled||!root.visible)return;
    const stereo=view.isArrayCamera&&view.cameras.length===2;
    // The same conservative bounds work for the screen camera and the side feed.
    const compact=enabled&&!bypass;
    if(!compact&&!count)return;
    count=compact?(stereo?2:1):0;
    if(count)stageInverse.copy(root.matrixWorld).invert();
    for(let i=0;i<count;i++){
      const lens=stereo?view.cameras[i]:view;
      heads[i].setFromMatrixPosition(lens.matrixWorld).applyMatrix4(stageInverse);
      projection.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse).multiply(root.matrixWorld);
      eyes[i].setFromProjectionMatrix(projection);
    }
    for(let i=0;i<jobs.length;i++)jobs[i]();
  };
  return {surface,instances,registerCatcher,oneSided,setFullView(value){bypass=!!value;},get revision(){return revision;}};
}
