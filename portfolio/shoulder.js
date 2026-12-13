import {drawFlight,travel} from './assembly.js?v=33';
import {clamp,random,leaf,rim,skins,surface} from './scales.js?v=33';

// In torso coordinates. Follow the center of the throat, the ripped edge
// of the shirt, then the inside of the right sleeve and the clasped hand.
// The left collar, left side of the neck, and shirt front remain untouched.
const seam = 'M638 67 L638 112 Q628 137 639 162 L637 203 L644 267';
const outline = new Path2D(seam + `
  Q678 246 705 265 L768 289 L833 310 L874 299 L915 321
  Q930 368 907 491 L910 549 Q917 596 900 626
  Q823 676 744 638 L688 574 Q646 545 581 539
  Q553 539 532 587 L467 654 L466 775 L522 823 L661 834
  Q760 826 937 788 Q1150 755 1166 715 Q1194 641 1160 549
  L1122 436 L1101 354 L1096 280 Q1087 206 1017 156
  Q985 135 930 141 L831 111 L775 88 L741 36 Z`);

function scales() {
  const probe=surface(1);
  probe.lineWidth=44;
  const pieces=[];
  for(let row=0;row<42;row++) {
    for(let col=15;col<=44;col++) {
      const x=(col+(row%2)*.5)*28;
      const y=Math.round(21*row+13*Math.sin((x-656)/67));
      // Include the scales straddling the silhouette, then cut the assembled
      // texture precisely to it. Overlap prevents holes between neighbors.
      if(!probe.isPointInPath(outline,x,y) && !probe.isPointInStroke(outline,x,y)) continue;
      const a=.74, b=.14*Math.cos((x-656)/67);
      const transform=new DOMMatrix([a,b,0,1,x,y]);
      const shape=new Path2D();
      shape.addPath(leaf,transform);
      const seed=30000+row*64+col;
      const r=i=>random(seed+i*1237);
      // Move down the neck and out over the shoulder before the pin releases.
      const distance=Math.hypot(x-642,1.18*(y-90));
      const upper=.09+.74*clamp((distance-16)/535);
      const arm=.79+.15*clamp((y-380)/390);
      const land=(y<380 ? upper : arm)+.056*(r(0)-.5);
      pieces.push({
        scale:true, cx:x, cy:y, a,b,c:0, shape,transform,land,
        duration:Math.min(land,.112+.09*r(1)),
        angle:-.36+.66*clamp(y/340)+(r(2)-.5)*1.65,
        pitch:4.4*(r(3)-.5), yaw:5*(r(4)-.5), roll:5.8*(r(5)-.5),
        depth:3+2*r(6), depthLift:195+335*r(7), bow:350*(r(8)-.5),
        skin:skins[1+Number(r(9)>.6)+2*Number(r(10)>.78)]
      });
    }
  }
  return pieces.sort((p,q)=>p.land-q.land);
}

// The clasp is seen from the opposite side of the keyboard. Follow each
// exposed left digit separately so the interleaved right hand stays in front.
// Paint into the assembly atlas once, before the tiles split for flight.
function fingertipArmor(g) {
  g.save();
  g.translate(470,530);
  g.scale(.5,.5);
  function plate(outline,x,y,angle,length,height,extended=false) {
    g.save();
    const mask=new Path2D(outline);
    g.clip(mask);
    g.translate(x,y);
    g.rotate(angle);
    g.scale(length/160,height/80);
    const band=(colors)=>{
      const gray=g.createLinearGradient(0,-40,0,40);
      colors.forEach((color,i)=>gray.addColorStop(i/(colors.length-1),color));
      return gray;
    };
    const graphite=band(['#576e8a','#111720','#344356','#121721','#050508']);
    const shell=band(['#4a5e76','#cbd4e3','#8b8e9c','#5d606e','#343741','#171a22','#070910']);
    g.fillStyle=graphite;
    g.fillRect(-45,-70,440,150);
    // Hinge, polished shoulder and a continuous graphite grip.
    g.fillStyle=band(['#111824','#718299','#15171d','#8990a1','#1b2333','#06080c']);
    g.fillRect(65,-45,40,90);
    const segments=[[0,74],[92,172]];
    if(extended) segments.push([190,287],[303,358]);
    for(const [left,right] of segments) {
      const face=new Path2D();
      face.roundRect(left,-39,right-left,74,left ? 10 : [36,10,10,33]);
      g.fillStyle=shell;
      g.fill(face);
      g.lineWidth=3;
      g.strokeStyle='#0c1018';
      g.stroke(face);
      g.lineWidth=1.6;
      g.strokeStyle='#e0efffb3';
      g.beginPath();
      g.moveTo(left+10,-30);
      g.quadraticCurveTo(left+15,-37,right-8,-34);
      g.stroke();
      if(left>172) continue;
      g.fillStyle='#080e18';
      g.beginPath();
      g.roundRect(left+18,-11,38,10,5);
      g.fill();
      g.fillStyle='#75e2ff';
      g.shadowColor='#04a9ff';
      g.shadowBlur=4;
      g.beginPath();
      g.roundRect(left+23,-9,27,4,2);
      g.fill();
      g.shadowBlur=0;
    }
    if(extended) {
      // The lowest digit sits in the shadow of the human ring finger.
      const shade=g.createLinearGradient(0,0,302,0);
      shade.addColorStop(0,'#04071040');
      shade.addColorStop(1,'#02040adc');
      g.fillStyle=shade;
      g.fillRect(-40,-70,440,150);
    }
    g.restore();
    g.strokeStyle='#080b10cc';
    g.lineWidth=2;
    g.stroke(mask);
  }
  plate('M222 121 Q178 57 214 36 Q230 27 244 44 Q278 73 319 92 L313 109 Q298 84 282 94 Q251 115 222 121Z',
    198,52,.5,127,73);
  plate('M227 169 Q189 178 128 202 Q72 221 86 263 Q90 292 147 278 Q198 257 247 246 Q229 219 227 169Z',
    82,257,-.32,164,82);
  plate('M236 328 Q195 333 102 354 Q55 364 67 411 Q75 439 121 429 Q179 417 251 410 Q239 388 236 328Z',
    64,396,-.145,181,82);
  plate('M97 485 Q72 487 74 526 Q77 561 123 554 Q224 551 285 551 Q361 538 429 496 Q358 500 274 496 Q181 485 97 485Z',
    74,519,.025,177,72,true);
  g.restore();
}

function shoulderTexture(metal,pieces) {
  const g=surface(metal.naturalWidth,metal.naturalHeight);
  g.clip(outline);
  g.drawImage(metal,0,0);
  fingertipArmor(g);
  // The neck joint meets skin, not another metal panel.
  const edge=new Path2D(seam);
  g.lineWidth=7;
  g.strokeStyle='#06101e';
  g.stroke(edge);
  g.translate(3,0);
  g.lineWidth=1.6;
  g.strokeStyle='#97d9f8aa';
  g.stroke(edge);
  for(const p of pieces) {
    if(p.cy>379) continue;
    g.setTransform(p.transform);
    g.lineWidth=2.1;
    g.strokeStyle='#01071698';
    g.stroke(rim);
    g.translate(0,-1.5);
    g.lineWidth=1.1;
    g.strokeStyle='#a2d5ff55';
    g.stroke(rim);
  }
  return g.canvas;
}

export function shoulderAssembly(base,flight,metal) {
  const pieces=scales();
  const texture=shoulderTexture(metal,pieces);
  const seat=base.getContext('2d'), air=flight.getContext('2d');
  const cover=surface(base.width,base.height);
  let frame,seated=0;
  function resize() {
    const rect=flight.getBoundingClientRect(), dest=base.getBoundingClientRect();
    const scale=dest.width/base.width, x=dest.left-rect.left, y=dest.top-rect.top;
    const dpr=Math.min(devicePixelRatio,2,Math.sqrt(3200000/(rect.width*rect.height)));
    flight.width=Math.round(rect.width*dpr);
    flight.height=Math.round(rect.height*dpr);
    frame={x0:-x/scale,y0:-y/scale,x1:(rect.width-x)/scale,y1:(rect.height-y)/scale};
    air.setTransform(scale*dpr,0,0,scale*dpr,x*dpr,y*dpr);
  }

  function paint(progress,reduced) {
    const airborne=[];
    let count=0;
    for(const p of pieces) {
      if(p.land<=progress) count++;
      else if(!reduced && progress>p.land-p.duration && p.cx<frame.x1+10 && p.cy<frame.y1+10) {
        airborne.push(travel(p,progress,frame));
      }
    }
    if(count!==seated) {
      if(count<seated) {
        cover.clearRect(0,0,base.width,base.height);
        seated=0;
      }
      while(seated<count) cover.fill(pieces[seated++].shape);
      seat.globalCompositeOperation='copy';
      seat.drawImage(cover.canvas,0,0);
      seat.globalCompositeOperation='source-in';
      seat.drawImage(texture,0,0);
      // The desk samples this exact pose once, including the metal arm.
      base.toggleAttribute('data-assembled',count===pieces.length);
    }
    air.clearRect(frame.x0-2,frame.y0-2,frame.x1-frame.x0+4,frame.y1-frame.y0+4);
    drawFlight(air,airborne,texture);
  }
  return {resize,paint};
}
