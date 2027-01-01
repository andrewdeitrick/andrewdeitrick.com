// Each piece of work is a scene: one viewport that holds still while its
// lines scroll past. Every position is a function of the scroll distance,
// so each performance also plays backwards on the way up.
export const clamp=x=>Math.min(1,Math.max(0,x));
export const ramp=(p,a,b)=>{ const t=clamp((p-a)/(b-a)); return t*t*(3-2*t); };
export const mix=(a,b,t)=>a+(b-a)*t;
export const motion=matchMedia('(prefers-reduced-motion: reduce)');
export const narrow=matchMedia('(max-aspect-ratio:1/1)');

// measure() returns anything the scene needs to know about its size.
// compose(u,layout) draws it: 1.5 is halfway between lines one and two.
// stops(layout) lists the still frames used with reduced motion.
export function makeScene(scene,{measure,compose,stops,leave}) {
  const stage=scene.querySelector('.stage');
  const beats=[...scene.querySelectorAll('.beat')];
  const last=beats.length-1;
  let layout,at=0,raf=0,dirty=true,near=false,lastTime=0;

  function read() {
    const h=stage.clientHeight, w=stage.clientWidth;
    const from=beats.map(beat=>beat.offsetTop), tall=beats.map(beat=>beat.offsetHeight);
    const end=scene.offsetHeight-h;
    return {
      w,h,from,tall,end,
      px:u=>{ const i=Math.min(last,Math.floor(u)); return from[i]+(u-i)*tall[i]; },
      ...measure({w,h})
    };
  }
  function draw() {
    const {h,from,tall}=layout;
    let i=last;
    while(i && at<from[i]) i--;
    compose(i+Math.max(0,at-from[i])/tall[i],layout);
    beats.forEach((beat,n)=>{
      const d=at-from[n], hold=tall[n]-h;
      // In one column a line has to clear before the cast moves through it.
      const early=beat.classList.contains('early') && narrow.matches;
      // A line above the cast waits until it has risen past their heads.
      const above=narrow.matches || beat.classList.contains('center');
      const show=d<0 ? (above ? ramp(d,-.36*h,-.06*h) : ramp(d,-.49*h,-.09*h)) : n===last ? 1 :
        1-(early ? ramp(d,.08*h,.29*h) : ramp(d,.79*hold,hold+.27*h));
      beat.style.setProperty('--show',show.toFixed(3));
      beat.classList.toggle('away',show<.3);
    });
  }
  function update(now) {
    raf=0;
    if(dirty || !layout) {
      if(!stage.clientHeight) return;
      layout=read();
    }
    let target=Math.min(layout.end,Math.max(0,-scene.getBoundingClientRect().top));
    if(motion.matches) {
      target=stops(layout).map(layout.px).reduce((a,b)=>Math.abs(b-target)<Math.abs(a-target) ? b : a);
    }
    const dt=Math.min(70,now-lastTime);
    lastTime=now;
    const step=target-at, before=at;
    // A fast flick still gets to see the run. A jump across the page does not.
    const jump=dirty || motion.matches || !near || Math.abs(step)>2.7*layout.h || Math.abs(step)<.5;
    const limit=layout.h*dt/560;
    at=jump ? target : at+Math.max(-limit,Math.min(limit,step*(1-Math.exp(-dt/85))));
    if(dirty || at!==before) draw();
    dirty=false;
    if(at!==target) schedule();
  }
  function schedule() {
    if(!raf && !document.hidden) raf=requestAnimationFrame(update);
  }
  function resized() {
    dirty=true;
    schedule();
  }

  // Fetch lettering and artwork only once a visitor is close.
  const approach=new IntersectionObserver(entries=>{
    if(!entries.some(entry=>entry.isIntersecting)) return;
    approach.disconnect();
    scene.classList.add('near');
    for(const img of scene.querySelectorAll('img[data-src]')) img.src=img.dataset.src;
  },{rootMargin:'160%'});
  approach.observe(scene);
  new IntersectionObserver(entries=>{
    // A busy page can report leaving and returning together. Trust the last.
    near=entries.at(-1).isIntersecting;
    // Idle movement only runs while someone can see it.
    scene.classList.toggle('onstage',near);
    if(near) {
      window.addEventListener('scroll',schedule,{passive:true});
      resized();
    } else {
      window.removeEventListener('scroll',schedule);
      leave?.();
    }
  },{rootMargin:'25%'}).observe(scene);
  new ResizeObserver(resized).observe(stage);
  document.addEventListener('visibilitychange',resized);
  motion.addEventListener('change',resized);
  narrow.addEventListener('change',resized);
  schedule();
}
