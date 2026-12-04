(() => {
  const stops = [
    {epoch:380, face:'back',  floor:'Floor 1',             title:'Wood Auditorium'},
    {epoch:330, face:'front', floor:'Likely floor 2',     title:'Landing between Wood and the library'},
    {epoch:303, face:'up',    floor:'Library level (300)',title:'Avery Library entrance'},
    {epoch:201, face:'right', floor:'Floor 4',            title:'Classroom corridor'},
    {epoch:111, face:'right', floor:'Likely floor 5',     title:'Elevator lobby'},
    {epoch:62,  face:'left',  floor:'Floor 6',            title:'Elevator lobby'},
    {epoch:0,   face:'left',  floor:'Top-floor studio',  title:'Starting studio'}
  ];
  const $ = id => document.getElementById(id);
  const norm = v => Math.hypot(...v);
  const unit = v => {const n=norm(v);return n>1e-9?v.map(a=>a/n):[0,0,-1];};
  const dot = (a,b) => a.reduce((sum,v,i)=>sum+v*b[i],0);
  const subtract = (a,b) => a.map((v,i)=>v-b[i]);
  const mix = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
  const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
  const forward = q => {const [x,y,z,w]=q;return [-2*(x*z+w*y),-2*(y*z-w*x),-1+2*(x*x+y*y)];};
  const pathPosition = frame => (frame.views.front||Object.values(frame.views)[0]).position;
  const matchesTour = params => params.get('tour')==='up' && !params.has('capture');
  // Select the first measured stop before the first draw. Existing camera/view links keep their original meaning.
  window.averyTourInitialParams = (value,cameras) => {
    const params=new URLSearchParams(value);
    if (matchesTour(params) && stops.every(s=>cameras.frames.some(f=>f.index===s.epoch && f.views[s.face]))) {
      params.set('capture',String(stops[0].epoch+1));params.set('view',stops[0].face);
    }
    return params;
  };
  document.addEventListener('avery-route-ready',event=>{
    const {cameras,report}=event.detail;
    const frames=cameras.frames;
    const index=new Map(frames.map((frame,i)=>[frame.index,i]));
    if(!stops.every(s=>frames[index.get(s.epoch)]?.views[s.face]))return;
    const panel=$('building-controls'),player=$('tour-player');
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const up=unit(cameras.up);
    const breaks=(report.estimatedJoins||[]).map(e=>e.seamEpochs).filter(a=>Array.isArray(a));
    let stop=0,state='closed',travel=null,raf,elapsed=0,last=0;
    function update() {
      const moving=state==='walking'||state==='paused';
      const dest=stops[moving?stop+1:stop];
      player.dataset.state=state;
      player.dataset.stop=String(stop);
      panel.classList.toggle('touring',state!=='closed');
      player.hidden=state==='closed';$('tour-entry').hidden=state!=='closed';
      $('tour-count').textContent=moving?'To stop '+(stop+2)+' of '+stops.length:'Stop '+(stop+1)+' of '+stops.length;
      $('tour-floor').textContent=dest.floor;
      $('tour-name').textContent=dest.title;
      $('tour-progress').value=moving?stop+elapsed/travel.duration:stop;
      $('tour-message').textContent=state==='finished'?'You have arrived at the studio where the recording began.':
        moving?(state==='paused'?'Walk paused.':'Following the recorded route upstairs.') :
        stop===0?'Walk upstairs from Wood Auditorium to the studio where the recording began.':
        'Drag to look around, or continue upstairs.';
      $('tour-prev').disabled=moving||stop===0;
      $('tour-photo').hidden=state!=='finished';
      $('tour-next').hidden=moving||stop===stops.length-1;
      $('tour-pause').hidden=!moving;$('tour-skip').hidden=!moving;
      $('tour-pause').textContent=state==='paused'?'Resume walk':'Pause walk';
    }
    function cancel() {cancelAnimationFrame(raf);last=0;}
    function goTo(i) {
      const s=stops[i],slider=$('path'),face=$('direction');
      slider.value=index.get(s.epoch);slider.dispatchEvent(new Event('input',{bubbles:true}));
      face.value=s.face;face.dispatchEvent(new Event('change',{bubbles:true}));
      const landmarks=panel.querySelector('select');const key=s.epoch+'|'+s.face;
      landmarks.value=[...landmarks.options].some(o=>o.value===key)?key:'';
    }
    function arrive(i) {
      cancel();stop=i;travel=null;elapsed=0;state=i===stops.length-1?'finished':'at-stop';
      goTo(i);update();
    }
    function walkDirection(rows,i) {
      // Limit the averaging window to consecutive viewpoints from the same local reconstruction.
      let a=i,b=i;
      while(a>0&&i-a<2&&rows[a].index+1===rows[a-1].index&&rows[a].source===rows[a-1].source)a--;
      while(b+1<rows.length&&b-i<2&&rows[b].index-1===rows[b+1].index&&rows[b].source===rows[b+1].source)b++;
      const bearing=subtract(pathPosition(rows[b]),pathPosition(rows[a]));
      if(norm(bearing)<1e-5)return forward((rows[i].views.back||Object.values(rows[i].views)[0]).quaternion);
      const aim=unit(bearing),pitch=dot(aim,up);
      const horiz=unit(aim.map((v,j)=>v-pitch*up[j]));
      return unit(horiz.map((v,j)=>v+clamp(pitch,-.22,.5)*up[j]));
    }
    function isContinuous(a,b) {
      if(a.index-b.index!==1||a.source!==b.source)return false;
      // Multi-epoch loop closures constrain registration, not missing images. Only cut at a crossing endpoint.
      return !breaks.some(([s,e])=>a.index===e && b.index===s);
    }
    function initiate() {
      if(state!=='at-stop'||stop>=stops.length-1)return;
      if(media.matches){arrive(stop+1);return;}
      const start=index.get(stops[stop].epoch),end=index.get(stops[stop+1].epoch);
      const rows=frames.slice(end,start+1).reverse();
      const target=stops[stop+1],finalPose=rows.at(-1).views[target.face];
      const measured=rows.map((r,i)=>({i:index.get(r.index),frame:r,position:pathPosition(r),direction:walkDirection(rows,i)}));
      // A visitor may have walked away while stopped. Start playback at the measured landmark.
      goTo(stop);
      const original=window.scanDiagnostic();
      measured[0].position=[...original.position];measured[0].direction=[...original.direction];
      measured.at(-1).position=finalPose.position;measured.at(-1).direction=forward(finalPose.quaternion);
      const duration=clamp(rows.length*135,5200,11800);
      travel={measured,duration};elapsed=0;last=0;state='walking';update();raf=requestAnimationFrame(tick);
    }
    function tick(now) {
      if(state!=='walking')return;
      if(last)elapsed+=Math.min(now-last,120);
      last=now;
      const {measured,duration}=travel;
      if(elapsed>=duration){arrive(stop+1);return;}
      const path=elapsed/duration*(measured.length-1),i=Math.floor(path),t=path-i,a=measured[i],b=measured[i+1];
      const continuous=isContinuous(a.frame,b.frame);
      // At a gap, hold the last observed pose until the next observation instead of creating a path through unknown space.
      const s=continuous?t:0;
      const pos=mix(a.position,b.position,s);
      const dir=unit(mix(a.direction,b.direction,s));
      const measuredFrame=continuous&&t>=.5?b:a;
      const faces=Object.entries(measuredFrame.frame.views);
      const best=faces.reduce((best,face)=>dot(forward(face[1].quaternion),dir)>dot(forward(best[1].quaternion),dir)?face:best);
      window.averyTourSetPose(measuredFrame.i,best[0],pos,dir);
      $('tour-progress').value=stop+elapsed/duration;
      raf=requestAnimationFrame(tick);
    }
    function pause() {if(state==='walking'){cancel();state='paused';update();}}
    const photograph=$('first-photo-dialog');
    $('tour-photo').addEventListener('click',()=>{
      if(state!=='finished')return;
      const image=$('first-photo-image');
      if(!image.getAttribute('src'))image.src=image.dataset.src;
      photograph.showModal();
    });
    photograph.addEventListener('close',()=>{
      if(state==='finished')$('tour-photo').focus({preventScroll:true});
    });
    $('tour-entry').addEventListener('click',()=>{arrive(0);$('tour-next').focus({preventScroll:true});});
    $('tour-prev').addEventListener('click',()=>{if(stop>0)arrive(stop-1);});
    $('tour-next').addEventListener('click',initiate);
    $('tour-pause').addEventListener('click',()=>{
      if(state==='walking')pause();
      else if(state==='paused'){state='walking';last=0;update();raf=requestAnimationFrame(tick);}
    });
    $('tour-skip').addEventListener('click',()=>{if(travel)arrive(stop+1);});
    function closeTour(){cancel();travel=null;state='closed';update();}
    $('tour-exit').addEventListener('click',()=>{closeTour();$('scene').focus();});
    for(const [id,event] of [['path','input'],['direction','change']]){
      $(id).addEventListener(event,e=>{if(e.isTrusted && state!=='closed')closeTour();});
    }
    $('scene').addEventListener('pointerdown',pause);
    $('scene').addEventListener('keydown',e=>{if(/^(Key[WASDQE]|Arrow)/.test(e.code))pause();});
    for(const b of document.querySelectorAll('[data-move],#path,#direction,#return'))b.addEventListener('pointerdown',pause);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
    media.addEventListener('change',()=>{if(media.matches&&travel)arrive(stop+1);});
    function ready() {
      if(!window.scanDiagnostic?.().ready||!window.averyTourSetPose)return false;
      $('tour-entry').hidden=false;
      if(matchesTour(new URLSearchParams(location.search)))arrive(0);
      return true;
    }
    if(!ready()){const timer=setInterval(()=>{if(ready())clearInterval(timer);},150);}
  },{once:true});
})();
