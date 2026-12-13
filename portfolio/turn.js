import {shot,lidTop,focalLength} from './sequence.js?v=33';
import {renderIntro,resetIntro} from './workspace.js?v=35';
import {endTime} from './commands.js?v=33';

const passage=document.querySelector('.passage');
const portrait=passage.querySelector('.journey');
const turn=passage.querySelector('.turn');
const frame=turn.querySelector('.turn-frame');
const rig=turn.querySelector('.rig');
const display=turn.querySelector('.workstation');
const canvas=turn.querySelector('#desk');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=x=>Math.min(1,Math.max(0,x));
let desk,gl,failed=false,loading;
let raf=0,dirty=true,lastDraw=-Infinity,lastTime=0,p=0;

let time=0,settled=0,layout;

function setInteractive(value) {
  if(display.inert===!value) return;
  display.inert=!value;
  display.dispatchEvent(new Event('availabilitychange'));
}
function schedule() {
  if(!raf && !document.hidden) {
    raf=requestAnimationFrame(update);
  }
}
function measure() {
  const w=frame.clientWidth, h=frame.clientHeight;
  const width=rig.clientWidth, height=rig.clientHeight;
  const rearWidth=Math.min(w*.94,h*.97);
  return {
    w,h,width,height,hinge:rig.offsetTop+height,compact:clamp((1.55-w/h)/.68),
    rearWidth,rearHeight:Math.min(h*.52,rearWidth*.72)
  };
}
function compose({lift,yaw,arc,pitch,approach,pan,hide,recenter,pullout,desk:reveal,seated}) {
  const {w,h,width,height,hinge,compact,rearWidth,rearHeight}=layout;
  portrait.style.setProperty('--lift',lift);
  portrait.style.setProperty('--pan',pan);
  portrait.style.opacity=1-hide;
  portrait.inert=pan>=.25;
  frame.style.setProperty('--lift',lift);
  rig.style.visibility=lift>0?'visible':'hidden';

  // First hold Andrew and the logo in one shot. Swing past the right
  // edge of the lid, then push in to the typist's eye line. The hinge
  // stays attached to the keyboard throughout the orbit.
  const scale=(rearWidth/width*(1-approach)+approach)*(1-.14*arc)*(1-.22*compact*pullout);
  const rise=(1.06*(1-lift)+lidTop*lift)*h+rearHeight;
  const x=arc*Math.min(w*.21,h*.32)*(1-compact*recenter);
  const y=(rise-hinge)*(1-approach)-arc*h*.135;
  rig.style.transform=seated ? 'none' :
    `translate(${x}px,${y}px) scale(${scale})`;
  const tilt=pitch-.125*arc*(1-approach);
  const aspect=(rearHeight/height*width/rearWidth)*(1-approach)+approach;
  display.style.transform=seated ? 'none' :
    `perspective(${focalLength*width}px) rotateX(${-pitch}rad) rotateY(${-yaw}rad) rotateX(${tilt}rad) scaleY(${aspect})`;
  display.style.setProperty('--sticker-y',1/aspect);
  display.style.setProperty('--shine',`${18+arc*82}%`);
  canvas.style.opacity=reveal;
  setInteractive(seated);
}
function update(now) {
  raf=0;
  const refit=dirty;
  if(refit) {
    if(!frame.clientHeight || !frame.clientWidth) return;
    layout=measure();
    if(desk && !failed && !motion.matches) desk.resize(canvas.clientWidth,canvas.clientHeight,layout.w/layout.h);
    dirty=false;
  }
  const bounds=turn.getBoundingClientRect();
  const progress=clamp(-bounds.top/(bounds.height-frame.offsetHeight));
  const target=motion.matches ? Number(progress>.48) : progress;
  const step=target-p;
  const dt=Math.min(70,now-lastTime);
  lastTime=now;
  // A fast wheel or trackpad flick should still pass through the side
  // view. Refit, reduced motion and leaving the pin remain immediate.
  const pinned=bounds.top<=1 && bounds.bottom>=frame.offsetHeight-2;
  const ease=!refit && !motion.matches && pinned && Math.abs(step)>.0004;
  const speed=dt/920;
  const advance=step*(1-Math.exp(-dt/58));
  const next=ease ? p+Math.max(-speed,Math.min(speed,advance)) : target;
  const moving=next!==p;
  const retreat=Math.max(0,p-next);
  p=next;
  const state=shot(p);
  if(refit || moving || !display.style.transform) compose(state);
  if(ease) schedule();
  if(failed || motion.matches) return;
  // Reset an untouched performance on a full return to the portrait.
  // A small adjustment or a visitor working in the terminal keeps state.
  if(p<.58 && time>0 && !display.querySelector('.used, #prompt:focus, #prompt:not(:placeholder-shown)')) {
    time=0;
    resetIntro();
  }
  // Ease out of an automatic reach on a small reverse scroll as well.
  settled=state.seated ? Math.max(0,settled-retreat*560/.12) : 0;
  if(!state.seated && canvas.dataset.hands!=='hidden') canvas.dataset.hands='hidden';
  if(!desk || !state.desk || bounds.bottom<=0) return;

  // A visitor can stop scrolling as soon as they see the prompt. Give
  // the hands a beat to enter in this case, then finish without scrolling.
  const visible=state.seated && bounds.bottom>frame.offsetHeight*.6;
  if(visible) {
    if(!moving && time<endTime) settled=Math.min(930,settled+dt);
    const t=clamp((settled-370)/560);
    state.reach=Math.max(state.reach,t*t*(3-2*t));
    if(state.reach===1) state.typing=1;
    if(time<endTime) schedule();
  }
  if(!moving && !refit && now-lastDraw<30) return;
  if(visible && state.typing===1 && time<endTime) {
    time=Math.min(endTime,time+Math.min(70,now-lastDraw)/1000);
    renderIntro(time);
  }
  const status=state.typing===1 ? (time===endTime?'resting':'typing') :
    state.reach>0?'entering':'hidden';
  if(canvas.dataset.hands!==status) canvas.dataset.hands=status;
  desk.draw(state,time);
  lastDraw=now;
}
function resized() {
  dirty=true;
  lastDraw=-Infinity;
  schedule();
}
function fallback(error) {
  failed=true;
  configure();
  if(error instanceof Error) console.warn('3D view unavailable.',error);
}
function configure() {
  if(!motion.matches && !failed && !gl) {
    gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
    failed=!gl;
  }
  const enabled=!motion.matches && !failed;
  passage.classList.toggle('cinematic',enabled);
  if(!enabled) {
    time=endTime;
    renderIntro(time);
    display.querySelector('#replay').hidden=true;
    resized();
    return;
  }
  setInteractive(false);
  if(time===endTime) display.querySelector('#replay').hidden=false;
  if(!loading) {
    loading=import('./desk.js?v=34').then(({makeDesk})=>{
      desk=makeDesk(canvas,gl);
      resized();
    }).catch(fallback);
  }
  resized();
}
display.addEventListener('skipintro',()=>{
  time=endTime;
  renderIntro(time);
  resized();
});
display.addEventListener('replayintro',()=>{
  time=0;
  resetIntro();
  resized();
});
canvas.addEventListener('webglcontextlost',fallback);
window.addEventListener('scroll',schedule,{passive:true});
window.addEventListener('pageshow',resized);
document.addEventListener('visibilitychange',resized);
const resize=new ResizeObserver(resized);
resize.observe(frame);
resize.observe(turn);
resize.observe(display);
motion.addEventListener('change',configure);
configure();
export const ready=true;
