import {clamp,ramp,mix,narrow,makeScene} from './scene.js?v=39';

// The two quotation marks in the app icon are an elder and a child. One
// tells a story in a single unbroken line. The other grows up with it.
const scene=document.querySelector('.story-scene');
const $=selector=>scene.querySelector(selector);
const camera=$('#camera'), thread=$('#thread'), tile=$('#tile'), stars=[...scene.querySelectorAll('.star')];
const elder=$('#elder'), child=$('#child'), mouth=$('#elder .mouth');
const faces=[...scene.querySelectorAll('.face')];

// World units: the elder is 303 tall, as drawn in the icon.
const start=300, near=515, far=1282, home=1180, finish=.58;
const length=thread.getTotalLength();
// How far right the line has reached at each point, ignoring its loops.
const reach=[];
for(let n=0,most=0;n<=240;n++) {
  most=Math.max(most,thread.getPointAtLength(length*n/240).x);
  reach.push(most);
}
function tip(k) {
  const n=clamp(k)*240, i=Math.min(239,Math.floor(n));
  return mix(reach[i],reach[i+1],n-i);
}
// One hop per stride, landing exactly where the walk starts and ends.
function hop(from,to,x,height) {
  const count=Math.max(1,Math.round(Math.abs(to-from)/88));
  const t=clamp((x-from)/(to-from))*count;
  return {y:-Math.abs(Math.sin(t*Math.PI))*height,turn:Math.sin(t*2*Math.PI)*4.5};
}
function place(node,x,y,turn,size,flip=1) {
  node.setAttribute('transform',`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn.toFixed(2)}) scale(${(size*flip).toFixed(4)} ${size.toFixed(4)})`);
}

makeScene(scene,{
  stops:()=>[0,1.45,2],
  measure({w,h}) {
    const one=narrow.matches;
    // The whole story fits across a desktop. On a phone the camera follows.
    const scale=one ? h/1060 : Math.min(w/1400,h/800);
    return {one,scale,floor:h*(one ? .93 : .85)};
  },
  compose(u,{w,one,scale,floor}) {
    const told=clamp((u-.42)/.93);
    const kept=clamp((u-1.52)/.33);
    const together=ramp(u,1.84,1.98);
    const grown=ramp(u,1.55,1.84);

    // The child backs away as the line arrives, then turns to face its way.
    const lead=told ? Math.max(near,Math.min(far,tip(told)+48)) : near;
    const walk=kept ? Math.max(start,Math.min(1085,tip(kept)-102)) : start;
    const size=mix(mix(.54,1,grown),finish,together);
    const c=hop(near,far,lead,34), e=hop(start,1085,walk,26);
    const cy=mix(c.y,-199*finish,together), ey=mix(e.y,-199*finish,together);
    const turned=ramp(u,1.46,1.58);
    place(child,mix(lead,home+100*finish,together),cy,c.turn*(1-together),size,mix(-1,1,turned)||.001);
    place(elder,mix(walk,home-105*finish,together),ey,e.turn*(1-together),mix(1,finish,together));

    const a=length*kept, b=length*told;
    thread.setAttribute('stroke-dasharray',`${Math.max(0,b-a).toFixed(1)} ${(length+10).toFixed(1)}`);
    thread.setAttribute('stroke-dashoffset',(-a).toFixed(1));
    thread.style.visibility=b-a>14 ? 'visible' : 'hidden';
    stars.forEach((star,n)=>{ star.style.opacity=ramp(told,.84+.03*n,.9+.03*n)*(1-ramp(kept,.72,.9)); });
    const talking=told>0 && told<1;
    mouth.setAttribute('ry',(talking ? 5+9*Math.abs(Math.sin(b/21)) : 4).toFixed(1));

    const reveal=ramp(u,1.86,2);
    tile.style.opacity=reveal;
    tile.setAttribute('transform',`translate(${home} ${-350*finish}) scale(${(finish*mix(.86,1,reveal)).toFixed(4)})`);
    faces.forEach(face=>{ face.style.opacity=1-ramp(u,1.92,2); });
    scene.classList.toggle('framed',u>1.84);

    // Keep the speaker and listener in view, then frame the icon.
    const pan=ramp(u,1.56,1.84);
    const wide=mix(410,790,ramp(u,.36,.95));
    const follow=Math.max(405,Math.min(lead-150,1130));
    const focus=mix(one ? follow : wide,home,pan);
    const anchor=mix(.5,one ? .5 : .28,pan);
    camera.setAttribute('transform',`translate(${(anchor*w-focus*scale).toFixed(1)} ${floor.toFixed(1)}) scale(${scale.toFixed(4)})`);
  }
});
