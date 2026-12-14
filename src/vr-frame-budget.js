// Use the 72 Hz target requested by the session. Ignore a single long startup
// frame, react within a sustained slow window, recover more slowly than we cut.
export function createFrameBudget(){
  const frames=45,step=.15;
  let sum=0,n=0,slow=0,healthy=0,extra=0;
  function reset(){
    sum=n=slow=healthy=extra=0;
  }
  function sample(dt,base,enabled=true){
    if(!enabled||base>=1){reset();return 0;}
    if(!Number.isFinite(dt)||dt<=0||dt>=.25)return extra;
    const ms=dt*1000;
    sum+=Math.min(ms,36);n++;
    if(ms>18)slow++;
    if(n<frames)return extra;
    const avg=sum/n;
    if(avg>16.2||slow>=8){
      extra=Math.min(1-base,extra+step*(avg>19||slow>=13?2:1));
      healthy=0;
    }else if(avg<14.8&&slow<=1&&extra>0){
      if(++healthy>=4){extra=Math.max(0,extra-step);if(extra<1e-6)extra=0;healthy=0;}
    }else healthy=0;
    n=sum=slow=0;
    return extra;
  }
  return {reset,sample};
}
