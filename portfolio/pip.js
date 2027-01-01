// Pip hangs from the underside of the desk, lets go, then runs between his
// lines. Like the lid, every position is a function of the scroll distance,
// so the whole performance plays backwards on the way up.
const scene=document.querySelector('.pip');
const stage=scene.querySelector('.pip-stage');
const spot=scene.querySelector('.duck-spot');
const body=scene.querySelector('.duck-body');
const hanging=body.querySelector('.hang');
const edge=scene.querySelector('.desk-edge');
const poke=scene.querySelector('.poke');
const remark=scene.querySelector('.remark');
const beats=[...scene.querySelectorAll('.beat')];
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const narrow=matchMedia('(max-width:47rem), (max-aspect-ratio:1/1)');

const clamp=x=>Math.min(1,Math.max(0,x));
const ramp=(p,a,b)=>{ const t=clamp((p-a)/(b-a)); return t*t*(3-2*t); };
const last=beats.length-1;
// Where he rests for each line, and which way the artwork has to face.
const rests=[
  {pose:'hang',x:.71,flip:1},
  {pose:'margins',x:.27,flip:1},
  {pose:'moved',x:.73,flip:1},
  {pose:'proud',x:.27,near:.64,flip:-1}
];
const release=.1, landed=.34, away=.46, arrived=.9;

let layout,p=0,raf=0,dirty=true,near=false,lastTime=0,shown;

function measure() {
  const rem=parseFloat(getComputedStyle(document.documentElement).fontSize);
  return {
    w:stage.clientWidth, h:stage.clientHeight,
    span:beats[0].offsetHeight,
    hang:hanging.offsetHeight,
    // Toes overlap the front of the desk.
    top:stage.clientHeight-parseFloat(getComputedStyle(spot).bottom)-edge.offsetHeight+hanging.offsetHeight*.09,
    // How far past the edge of a phone he has to run to be out of sight.
    hidden:body.querySelector('.run').offsetWidth*.42,
    stride:5.5*rem
  };
}

// y is the height of his lowest point above the floor, in pixels.
function act(u) {
  const i=Math.min(last,Math.floor(u)), t=u-i;
  const here=rests[i], next=rests[i+1];
  const one=narrow.matches;
  const place=rest=>one ? rest.near ?? .5 : rest.x;
  const x=place(here);
  const grip=layout.top-layout.hang;
  const rest=(at,x)=>({pose:at.pose,flip:one ? 1 : at.flip,x,y:0,turn:0,falling:false});
  if(!next || (i && t<away)) return rest(here,x);
  if(i===0 && t<landed) {
    // The desk scrolls away above. He holds on, then gravity wins.
    const k=clamp((t-release)/(landed-release));
    const start=grip+Math.min(t,release)*layout.span;
    return {pose:'hang',flip:1,x,y:start*(1-k*k),turn:180*ramp(k,.1,.92),falling:k>0};
  }
  if(i===0 && t<away) return {pose:'proud',flip:1,x,y:0,turn:0,falling:false};
  if(t>=arrived) return rest(next,place(next));
  const k=(t-away)/(arrived-away);
  const travel=one ? 1+2*layout.hidden/layout.w+place(next)-x : place(next)-x;
  let at=x+travel*k;
  if(one && at>1+layout.hidden/layout.w) at-=1+2*layout.hidden/layout.w;
  // Steps follow the distance covered, so he never skates.
  const step=Math.abs(travel*k)*layout.w/layout.stride*Math.PI;
  return {
    pose:'run',flip:travel>0 ? 1 : -1,x:at,falling:false,
    y:Math.abs(Math.sin(step))*layout.hang*.075,turn:3.2*Math.sin(step*2)
  };
}

function compose() {
  const {pose,x,y,turn,flip,falling}=act(p);
  spot.style.transform=`translate(${(x*layout.w).toFixed(1)}px,${(-y).toFixed(1)}px)`;
  scene.classList.toggle('falling',falling);
  // Rotate the fall about his middle and the run about his feet.
  body.style.transformOrigin=falling ? `0 ${-layout.hang/2}px` : '';
  body.style.transform=`rotate(${turn.toFixed(2)}deg) scaleX(${flip})`;
  if(scene.dataset.pose!==pose) {
    scene.dataset.pose=pose;
    hush();
  }
  beats.forEach((beat,i)=>{
    const d=p-i;
    // In one column his first line has to clear before he drops through it.
    const [from,to]=narrow.matches && i===0 ? [.05,.19] : [.27,.52];
    const show=d<0 ? ramp(d,-.32,-.06) : i===last ? 1 : 1-ramp(d,from,to);
    beat.style.setProperty('--show',show);
    beat.classList.toggle('away',show<.3);
  });
}

function update(now) {
  raf=0;
  if(dirty || !layout) {
    if(!stage.clientHeight) return;
    layout=measure();
  }
  const reading=Math.min(last,Math.max(0,-scene.getBoundingClientRect().top/layout.span));
  // With reduced motion he is simply there for the line being read.
  const target=motion.matches ? Math.round(reading) : reading;
  const dt=Math.min(70,now-lastTime);
  lastTime=now;
  const step=target-p;
  const jump=dirty || motion.matches || !near || Math.abs(step)>1.6 || Math.abs(step)<.0006;
  const limit=dt/950;
  const before=p;
  p=jump ? target : p+Math.max(-limit,Math.min(limit,step*(1-Math.exp(-dt/85))));
  if(dirty || p!==before || shown===undefined) {
    compose();
    shown=p;
  }
  dirty=false;
  if(p!==target) schedule();
}
function schedule() {
  if(!raf && !document.hidden) raf=requestAnimationFrame(update);
}
function resized() {
  dirty=true;
  schedule();
}

// Remarks from the margins of the guide.
const remarks=[
  'I am not nervous. I am PREPARED.',
  'I have never rehearsed anything in my life. I am a duck.',
  'I have tenure.',
  'I remember everything. In order. With dates.',
  'Nobody learned anything. I’m thrilled.',
  'I’ve been having the same conversation with the bathroom faucet for eight years.'
];
let said=0,timer;
function hush() {
  clearTimeout(timer);
  remark.textContent='';
}
poke.onclick=()=>{
  hush();
  remark.textContent=remarks[said++%remarks.length];
  timer=setTimeout(hush,4200);
  if(motion.matches || !spot.animate) return;
  const hung=scene.dataset.pose==='hang';
  poke.previousElementSibling.animate(hung ? [
    {rotate:'0deg'},{rotate:'13deg'},{rotate:'-10deg'},{rotate:'6deg'},{rotate:'0deg'}
  ] : [
    {scale:'1',translate:'0 0'},{scale:'1.12 .84',translate:'0 0',offset:.14},
    {scale:'.95 1.07',translate:'0 -14%',offset:.42},{translate:'0 0',scale:'1.1 .88',offset:.76},
    {scale:'1',translate:'0 0'}
  ],{duration:hung ? 900 : 460,easing:'ease-out'});
};

const approach=new IntersectionObserver(([entry])=>{
  if(!entry.isIntersecting) return;
  approach.disconnect();
  scene.classList.add('near');
  for(const img of body.querySelectorAll('img')) img.src=img.dataset.src;
},{rootMargin:'160%'});
approach.observe(scene);
new IntersectionObserver(([entry])=>{
  near=entry.isIntersecting;
  if(near) {
    window.addEventListener('scroll',schedule,{passive:true});
    resized();
  } else {
    window.removeEventListener('scroll',schedule);
    hush();
  }
},{rootMargin:'25%'}).observe(scene);
const observer=new ResizeObserver(resized);
observer.observe(stage);
observer.observe(hanging);
document.addEventListener('visibilitychange',resized);
motion.addEventListener('change',resized);
narrow.addEventListener('change',resized);
schedule();
