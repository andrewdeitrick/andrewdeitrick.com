import {drawFlight,travel} from './assembly.js?v=22';
import {clamp,random,leaf,rim,skins,surface} from './scales.js?v=22';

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

function shoulderTexture(metal,pieces) {
  const g=surface(metal.naturalWidth,metal.naturalHeight);
  g.clip(outline);
  g.drawImage(metal,0,0);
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
