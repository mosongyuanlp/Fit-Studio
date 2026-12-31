// Input updates document/camera values synchronously. The live canvas only
// needs the latest pose once per frame, even if orbit and geometry edits mix.
export function createPreview(render) {
  let queued=null, reduced=false, idle;
  function enqueue(build,fast) {
    if(queued){
      queued.build ||= build;
      queued.fast=fast;
      return;
    }
    const frame=queued={build,fast};
    requestAnimationFrame(()=>{
      if(queued!==frame)return;
      queued=null;
      reduced=frame.fast;
      render(frame.build,frame.fast);
    });
  }
  function finish(){
    clearTimeout(idle);
    if(queued)queued.fast=false;
    else if(reduced)enqueue(false,false);
  }
  function request(build,fast){
    clearTimeout(idle);
    if(fast)idle=setTimeout(finish,160);
    enqueue(build,fast);
  }
  function reset(){
    clearTimeout(idle);
    reduced=false;
    queued=null;
  }
  function flush(){
    // An export before the next animation frame must see the edited geometry.
    if(!queued?.build)return;
    reset();
    render(true,false);
  }
  return {request,finish,reset,flush};
}
