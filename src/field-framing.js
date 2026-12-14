// Keep a side-camera shot inside the grandstand. A fielder can be more
// than 80m from a new hit. Follow the ball towards the fielder until
// both will fit, then let the space between them close in frame.
export function fielderWeight(gap){
  return gap>0?Math.min(.45,7.6/gap):0;
}

export function fieldEye(eye,subject,side,zoom,gap){
  const dx=side*6.1,dy=3.4,dz=10.8;
  const base=Math.hypot(dx,dy,dz);
  const dist=Math.max(base*zoom,Math.min(gap*.45,7.6)*4.35+1);
  const x=subject.x+dx*dist/base;
  const z=Math.min(subject.z+dz*dist/base,behindPlate(x));
  // If the stands would be in front of the lens, keep its distance
  // from play by moving up the arc, not through the roof.
  const y=subject.y+Math.sqrt(Math.max((dy*dist/base)**2,dist**2-(x-subject.x)**2-(z-subject.z)**2));
  eye.set(x,y,z);
}
export function behindPlate(x){
  const side=Math.abs(x);
  return Math.min(12-.30*side,20-side);
}
