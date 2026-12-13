import {lidTop} from './sequence.js?v=33';
import {assembly} from './assembly.js?v=33';
import {shoulderAssembly} from './shoulder.js?v=33';
import {clamp,smooth} from './scales.js?v=33';

const $ = sel => document.querySelector(sel);
const journey = $('.journey');
const figure = $('.figure');
const machine = $('#machine');
const hero = $('.hero');
const body = $('#torso');
const torso = $('.torso');
const face = $('#portrait');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function imageAt(url) {
  const img=new Image();
  img.src=new URL(url,import.meta.url).href;
  return img;
}

async function decode(img) {
  try {
    await img.decode();
  } catch {
    // A canceled preload should not permanently disable the portrait.
    const url=new URL(img.src);
    url.searchParams.set('retry','1');
    img.src=url.href;
    await img.decode();
  }
}

const images=[face,imageAt('assets/hybrid.webp?v=33'),imageAt('assets/machine.webp?v=33')];
const metal=imageAt('assets/torso.webp?v=33');
journey.classList.add('ready');
// The human shirt stays in place if the optional metal layer fails to load.
const bodyReady=Promise.all([
  decode($('#human-torso')).catch(()=>{ torso.hidden=body.hidden=true }),
  decode(metal).catch(()=>null)
]);
try {
  // An empty CSS mask makes even a fully decoded portrait invisible.
  await Promise.all([...images.map(decode), imageAt('assets/portrait-edge.svg?v=33').decode()]);
  start();
} catch(error) {
  journey.classList.remove('ready');
  console.error('Unable to initialize the interactive portrait.',error);
}

export const ready=!$('#seated').hidden;

function start() {
  const art = assembly($('#seated'),$('#flight'),images);
  const tint = $('.art').style;
  const explore = $('.explore');
  let hold, pullback, raf=0, startTime, lastFrame, lastNumber, lastPaint, lastPan;
  let shoulder, shoulderPose=0;
  let opening = !reduced.matches && scrollY<=0;
  let scrolled = false;
  let preview = reduced.matches ? .5 : 0;
  let current = preview;

  function paint(value) {
    art.paint(value,reduced.matches);
    const reading=Math.round(value*100);
    if (lastNumber!==reading) {
      tint.setProperty('--right-lens',clamp((reading-art.lensTimes[0]*100+1)/2));
      tint.setProperty('--left-lens',clamp((reading-art.lensTimes[1]*100+1)/2));
      face.alt = reading===0 ? 'Andrew Deitrick, fully human' :
        reading===100 ? 'Andrew Deitrick, fully robotic' :
        `Andrew Deitrick, ${reading}% machine`;
      lastNumber=reading;
    }
  }

  function revealBody(progress) {
    if(progress===lastPan) return;
    lastPan=progress;
    const unfold=reduced.matches ? Number(progress>=.5) : smooth(progress);
    figure.style.setProperty('--unfold',unfold);
    hero.style.setProperty('--links-opacity',1-smooth(clamp(unfold/.4)));
    hero.classList.toggle('past-links',unfold>=.4);
  }

  function render(now,refit=false) {
    if (!hold) return;
    const y=Math.max(0,scrollY);
    const progress=clamp(y/(hold*.82));
    const elapsed=Math.max(0,Math.min(64,now-(lastFrame??now)));
    lastFrame=now;
    // A fresh visit introduces the split. Take over wherever the visitor
    // interrupts it. After completing the face, the entire range is reversible.
    if(progress>0) scrolled=true;
    if(scrolled || reduced.matches) opening=false;
    if(opening) {
      startTime ??= now;
      const intro=clamp((now-startTime-175)/1000);
      preview=.5*smooth(intro);
      opening=intro<1;
    }
    if(progress===1 || (scrolled && progress===0)) preview=0;
    const target=preview+(1-preview)*progress;
    // Ease small wheel steps, but never let the page leave with loose tiles.
    if(refit || opening || reduced.matches || y>=hold || Math.abs(current-target)<.0005) {
      current=target;
    } else {
      current+=(target-current)*(1-Math.exp(-elapsed/52));
    }
    if(refit || current!==lastPaint) {
      paint(current);
      lastPaint=current;
    }
    // Only actual page travel drives the neck and shoulder. The timed
    // face preview on arrival never assembles a single shoulder scale.
    const targetShoulder=clamp(y/(hold*.96));
    if(shoulder && (refit || targetShoulder!==shoulderPose)) {
      if(refit || reduced.matches || y>=hold || y===0 || Math.abs(shoulderPose-targetShoulder)<.0005) {
        shoulderPose=targetShoulder;
      } else {
        shoulderPose+=(targetShoulder-shoulderPose)*(1-Math.exp(-elapsed/52));
      }
      shoulder.paint(shoulderPose,reduced.matches);
      if(shoulderPose!==targetShoulder) schedule();
    }
    const destination=progress<1 ? '#machine' : body.hidden ? '#projects' : '#torso';
    if(explore.hash!==destination) explore.hash=destination;
    revealBody(clamp((y-hold)/pullback));
    if(opening || current!==target) schedule();
  }
  function schedule() {
    if(!raf) raf=requestAnimationFrame(now=>{
      raf=0;
      render(now);
    });
  }
  function refit() {
    // Measure both canvases in the original photo's coordinates, even
    // when the page is opened at #projects or resized halfway through.
    // The static view can temporarily hide the animation during a slow load.
    if (!hero.clientHeight || !face.offsetWidth) return;
    figure.style.transform='none';
    lastPan=undefined;
    hold=machine.offsetTop;
    pullback=Math.max(1,body.offsetTop-hold);
    const height=hero.clientHeight;
    const size=face.offsetWidth;
    const top=$('.plate').offsetTop;
    // The full seated crop spans 1.95 portrait widths vertically. Allow
    // some space beside the elbows, including on the narrowest phones.
    const full=Math.min(height*.484,hero.clientWidth*.56,size);
    const bodyTop=Math.min(height*.192,(height-full*1.95)*.5);
    const gap=height*lidTop;
    const final=Math.min(full,gap*.985);
    const finalTop=gap*.5-final*.455;
    figure.style.setProperty('--body-scale',full/size-1);
    figure.style.setProperty('--body-y',(bodyTop-top)+'px');
    figure.style.setProperty('--desk-scale',(final-full)/size);
    figure.style.setProperty('--desk-y',(finalTop-bodyTop)+'px');
    art.resize();
    shoulder?.resize();
    figure.style.removeProperty('transform');
    render(performance.now(),true);
  }

  face.setAttribute('aria-description',`Scroll to assemble ${art.scaleCount} scales on the face and more on the right shoulder. Scroll up to reverse.`);
  refit();
  $('#seated').hidden=false;
  bodyReady.then(()=>{
    if(body.hidden || !metal.naturalWidth) return;
    shoulder=shoulderAssembly($('#shoulder'),$('#shoulder-flight'),metal);
    refit();
  });
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('pageshow',refit);
  const observer=new ResizeObserver(refit);
  observer.observe(journey);
  observer.observe(hero);
  observer.observe(body);
  reduced.addEventListener('change',refit);
}
