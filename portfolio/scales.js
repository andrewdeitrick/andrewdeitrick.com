import {rightSkin, leftSkin} from './masks.js?v=33';

export const SIZE=1254;
export const clamp=n=>Math.max(0,Math.min(1,n));
export const smooth=t=>t*t*(3-2*t);
export const random=i=>(Math.sin(4853.7*i + 13.4)*43454.63 % 1 + 1) % 1;

export function surface(w=SIZE,h=w) {
  const canvas=document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  return canvas.getContext('2d');
}

// Each scale has a rounded shoulder, a raised central ridge and a tapered
// point. The upper third tucks under the row above it.
export const leaf = new Path2D('M-22 -7Q-22 -18 -14 -20L0 -23 14 -20Q22 -18 22 -7L21 3Q20 15 0 27Q-20 15 -21 3Z');
export const rim = new Path2D('M-22 -5L-21 3Q-20 15 0 27Q20 15 21 3L22 -5');
const ridge = new Path2D('M-21 0Q-17 13 0 26L-3 -12Z');

// Cache the brushed faces once. Flight only needs the two projecting rims
// and one of these lit surfaces, even during a large burst.
function skin(light,blue,back) {
  const g=surface(128);
  g.translate(64,60);
  g.scale(2.25,2.25);
  const color=g.createLinearGradient(-21,-12,19,9);
  const tones=back ? ['#0b1320','#2a374a','#0c1520','#212f41','#060c15']
      : light?['#2e4055','#93aac2','#5b718b','#2d3e53','#788fab']
      : ['#0e1824','#4e637e','#283a51','#0e1823','#40546d'];
  tones.forEach((tone,i)=>color.addColorStop(i/4,tone));
  g.fillStyle=color;
  g.fill(leaf);
  g.fillStyle=back?'#060d1966':'#192b4666';
  g.fill(ridge);
  g.lineJoin='round';
  g.strokeStyle='#0c1826';
  g.lineWidth=1.6;
  g.stroke(leaf);
  g.strokeStyle=blue?'#46bbdf':back?'#3f536a':'#8daac7';
  g.lineWidth=blue?1.7:1;
  if(blue) { g.shadowColor='#02bfff'; g.shadowBlur=9 }
  g.stroke(rim);
  return g.canvas;
}

export const skins=[skin(false,false,true),skin(false,false,false),skin(true,false,false),
  skin(false,true,false),skin(true,true,false)];

// Stagger the rows and wrap them over the cheekbones. Keeping the same
// mapping on both sides lets the rows meet at the original curved seam.
export function field(set,details) {
  const border=new Path2D(set?leftSkin:rightSkin);
  const test=surface(1), pieces=[];
  const inside=(x,y)=>test.isPointInPath(border,x,y) &&
    !details.some(p=>Math.abs(x-p.cx)<p.w && Math.abs(y-p.cy)<p.h && test.isPointInPath(p.contour,x,y));
  for(let row=0;row<62;row++) {
    const v=row*23-46;
    for(let col=-14;col<=14;col++) {
      const u=(col+(row%2)*.5)*39;
      const dx=420*Math.sin(u/420)+10*Math.sin(v/131);
      const x=Math.round(627+dx);
      const y=Math.round(v-.12*dx-.00056*dx*dx+8*Math.sin(dx/92+v/160));
      if(y < -19 || y>1270) continue;
      const a=Math.cos(u/420), b=a*(-.12-.00112*dx+.087*Math.cos(dx/92+v/160));
      const c=.076*Math.cos(v/131);
      const transform=new DOMMatrix([a,b,c,1,x,y]);
      const hits=[[0,0],[-14,-6],[14,-6],[0,15],[0,-14],[-11,9],[11,9]]
        .filter(([i,j])=>inside(x+a*i+c*j,y+b*i+j)).length;
      if(hits<2) continue;
      const shape=new Path2D();
      shape.addPath(leaf,transform);
      const seed=(row+1)*37+col+set*2401;
      const side=set?-1:1;
      const from= Math.atan2((y-538)*.75,side*(240+random(seed)*135));
      const angle=from+(random(seed+3)-.5)*1.55;
      const score=(set?780-x:974-x)/400 +
        .25*Math.abs(y-405)/615 + .12*Math.sin(y/130+set*1.8)+.09*(random(seed)-.5);
      pieces.push({
        scale:true,cx:x,cy:y,seed,score,angle,shape,transform,
        a,b,c,depth:3.7+random(seed+9)*2.8,
        skin:skins[1+Number(random(seed+7)>.58)+2*Number(random(seed+5)>.84)],
        bow:(random(seed+11)-.5)*470,depthLift:185+random(seed+17)*380,
        pitch:(random(seed+13)-.5)*4.1,yaw:(random(seed+15)-.5)*4.7,
        roll:(random(seed+1)-.5)*5.8
      });
    }
  }
  // Let the front advance as a wave, with just enough timing variation
  // to see the separate scales. Physical fittings follow nearby scales.
  pieces.sort((a,b)=>a.score-b.score);
  pieces.forEach((p,i)=>{
    p.land=.095+.845*i/(pieces.length-1);
    if(set===1) {
      // Close the smile in one short sweep. Ease the timing back to the
      // cheek wave farther from the lips so no isolated teeth linger.
      const dx=p.cx-630, dy=p.cy-732+.12*dx;
      const lip=smooth(clamp((1-Math.hypot(dx/212,dy/96))/.39));
      const close=.30-.00042*dx+.014*(random(p.seed)-.5);
      p.land+=lip*(close-p.land);
    }
    p.duration=Math.min(p.land,.164+.092*random(p.seed+4));
  });
  const nearest=(x,y)=>pieces.reduce((best,q)=>
    (q.cx-x)**2+(q.cy-y)**2<(best.cx-x)**2+(best.cy-y)**2?q:best);
  const lens=details.find(p=>p.name==='optical lens');
  const irisTime=Math.min(.929,nearest(lens.cx,lens.cy).land+.036);
  for(const p of details) {
    p.land=Math.min(.966,nearest(p.cx,p.cy).land+.032+random(p.seed)*.04);
    if(p.host==='optic') p.land=irisTime+(p===lens ? .038 : 0);
    p.duration=Math.min(p.land,.154+.046*random(p.seed+5));
  }
  return {border,pieces,details,lens,order:[...pieces,...details].sort((a,b)=>a.land-b.land)};
}

function clipMetal(g,layer,finishing=false) {
  g.clip(layer.border);
  for(const p of layer.details) {
    // The nose bridge flies independently but shares the scale finish.
    if(finishing && p.host==='bridge') continue;
    const outside=new Path2D(p.contour);
    outside.rect(0,0,SIZE,SIZE);
    g.clip(outside,'evenodd');
  }
}

// Polish the free lower edge. Only a fine seam remains visible at rest.
// Keep the lip contour, lenses, hair and hardware legible.
export function finish(image,layers) {
  const g=surface();
  g.drawImage(image,0,0);
  for(const layer of layers) {
    g.save();
    clipMetal(g,layer,true);
    // Shade the scale texture once, leaving the skin, lenses and fittings
    // outside the mask. The same finish is sampled as each scale lands.
    g.globalCompositeOperation='multiply';
    g.fillStyle='#9caac0';
    g.fillRect(0,0,SIZE,SIZE);
    g.globalCompositeOperation='source-over';
    for(const p of layer.pieces) {
      const y=p.cy, x=p.cx;
      if(y<242 || (y<440 && (x<355 || x>862)) ||
          (y>680 && y<805 && x>475 && x<795) ||
          (y>435 && y<550 && x>384 && x<807)) continue;
      g.setTransform(p.transform);
      g.globalAlpha=.57+random(p.seed)*.21;
      g.lineWidth=2.3; g.strokeStyle='rgba(0,10,20,.28)'; g.stroke(rim);
      g.translate(0,-1.55);
      g.lineWidth=1.4; g.strokeStyle='rgba(161,199,232,.31)'; g.stroke(rim);
    }
    g.restore();
  }
  return g.canvas;
}

// A masked copy lets edge scales stop exactly at hair, jaw and skin
// boundaries and leaves individual sockets for the moving lenses and fittings.
export function cutSurface(image,layer) {
  const g=surface();
  clipMetal(g,layer);
  g.drawImage(image,0,0);
  return g.canvas;
}

export function drawScale(ctx,move,basis,texture) {
  const {p,t,lift,x,y}=move;
  const [a,b,c,d,e,f,nz]=basis;
  const k=1800/(1800-lift);
  const u=(a*p.a+c*p.b)*k, v=(b*p.a+d*p.b)*k;
  const s=(a*p.c+c)*k, w=(b*p.c+d)*k;
  const z=(nz>0?1:-1)*p.depth*k;
  ctx.save();
  ctx.globalAlpha=smooth(clamp((1-t)*3.8));
  // Stack the projected rear and front edges to build up the metal sidewall.
  for(let i=3;i>0;i--) {
    ctx.save();
    ctx.transform(u,v,s,w,x-z*e*i/3,y-z*f*i/3);
    ctx.fillStyle=i===3?'#45647f':'#0a1320';
    ctx.fill(leaf);
    ctx.restore();
  }
  ctx.save();
  ctx.transform(u,v,s,w,x,y);
  ctx.drawImage(nz<0?skins[0]:p.skin,-64/2.25,-60/2.25,128/2.25,128/2.25);
  if(t<.28) {
    ctx.globalAlpha=clamp((.28-t)/.23);
    ctx.lineWidth=1.7; ctx.strokeStyle='#64b3d0'; ctx.stroke(rim);
  }
  ctx.restore();
  if(t<.27) {
    // Reflect the underlying portrait as the scale flattens into place.
    const mix=smooth(clamp(1-t/.27));
    ctx.globalAlpha=mix;
    ctx.transform(a*k,b*k,c*k,d*k,x,y);
    ctx.translate(-p.cx,-p.cy);
    ctx.clip(p.shape);
    const x0=p.cx-36, y0=p.cy-40;
    ctx.drawImage(texture,x0,y0,72,80,x0,y0,72,80);
    ctx.globalAlpha=.87*mix*(1-smooth(clamp((.1-t)/.1)));
    ctx.strokeStyle='#74b1cf'; ctx.lineWidth=1.2; ctx.stroke(p.shape);
  }
  ctx.restore();
}
