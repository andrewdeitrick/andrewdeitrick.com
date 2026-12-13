import {rightDetails, leftDetails} from './hardware.js?v=33';
import {SIZE,clamp,smooth,random,surface,field,finish,cutSurface,drawScale} from './scales.js?v=33';

// Sample the same curves used for the texture stencils to make the walls of
// each solid. No network mesh, physics library or GPU feature check required.
function buildPart([name, contour, degrees, depth, host], index, set) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('d', contour);
  const length = svg.getTotalLength();
  const n = Math.max(16, Math.ceil(length/7));
  const points = Array.from({length:n}, (_,i) => svg.getPointAtLength(i/n*length));
  const x = points.map(p=>p.x), y = points.map(p=>p.y);
  const cx = Math.round((Math.min(...x)+Math.max(...x))*.5);
  const cy = Math.round((Math.min(...y)+Math.max(...y))*.5);
  const w = Math.ceil(Math.max(...x)-cx)+5, h = Math.ceil(Math.max(...y)-cy)+5;
  const seed = index + set*89;
  const angle = degrees*Math.PI/180;
  const side = random(seed+6) < .5 ? -1 : 1;
  return {
    name, host, cx, cy, w, h, depth, side, angle, seed,
    contour: new Path2D(contour),
    outline: points.map(p=>[p.x-cx,p.y-cy]),
    pitch: Math.sin(angle)*1.15 + (random(seed+2)-.5)*1.6,
    yaw: -Math.cos(angle)*1.3 + (random(seed)-.5)*1.2,
    roll: side*(.55 + random(seed+3)*2.95),
    bow: side*(115 + random(seed+8)*220),
    depthLift: 130+random(seed+11)*250
  };
}

// Clip the edges as well as the front texture. Where plates overlap, the
// cut edge of the lower plate follows the contour of its neighbor.
function rim(p, cuts, test) {
  const edges=[];
  const contains=(x,y)=>test.isPointInPath(p.contour,x,y)
    && !cuts.some(c=>test.isPointInPath(c.contour,x,y));
  for(const obj of [p,...cuts]) {
    const pts=obj.outline;
    let [ax,ay]=pts.at(-1);
    for(const [bx,by] of pts) {
      const dx=bx-ax, dy=by-ay;
      const k=1.4/(Math.hypot(dx,dy)||1);
      const x=obj.cx+(bx+ax)/2, y=obj.cy+(by+ay)/2;
      const front=contains(x-k*dy,y+k*dx);
      if(front!==contains(x+k*dy,y-k*dx)) {
        const s=front?1:-1;
        edges.push([x-p.cx-s*dx/2,y-p.cy-s*dy/2,s*dx,s*dy]);
      }
      ax=bx; ay=by;
    }
  }
  return edges;
}

function fittings(data, set) {
  const parts = data.map((item,i) => buildPart(item, i, set));
  parts.forEach((p,i) => {
    const canvas = document.createElement('canvas');
    canvas.width = p.w*2;
    canvas.height = p.h*2;
    const g = canvas.getContext('2d');
    g.translate(p.w-p.cx,p.h-p.cy);
    g.fill(p.contour);
    g.strokeStyle = '#000';
    g.lineJoin = 'round';
    g.lineWidth = 2.6;
    g.stroke(p.contour);
    // Leave apertures for details installed later (especially both lenses).
    g.globalCompositeOperation = 'destination-out';
    const cuts=[];
    p.cutouts=[];
    for (const next of parts.slice(i+1)) {
      if (Math.abs(p.cx-next.cx) < p.w+next.w && Math.abs(p.cy-next.cy) < p.h+next.h) {
        g.fill(next.contour);
        const hole = new Path2D(next.contour);
        hole.rect(0,0,SIZE,SIZE);
        p.cutouts.push(hole);
        cuts.push(next);
      }
    }
    p.texture = canvas;
    g.resetTransform();
    p.edges=rim(p,cuts,g);
  });
  return parts;
}

// Orthographic projections of the local X, Y and Z axes of a rigid plate
// after three rotations. The third column displaces the rear rim in depth.
function axes(p, f) {
  const a=p.pitch*f, b=p.yaw*f, c=p.roll*f;
  const [sx,sy,sz]=[Math.sin(a),Math.sin(b),Math.sin(c)];
  const [cx,cy,cz]=[Math.cos(a),Math.cos(b),Math.cos(c)];
  return [
    cz*cy, sz*cy, cz*sy*sx - sz*cx, sz*sy*sx + cz*cx,
    cz*sy*cx + sz*sx, sz*sy*cx - cz*sx, cx*cy
  ];
}

export function travel(p, local, frame) {
  const t = clamp((p.land-local)/p.duration);
  const f = Math.pow(t,1.86);
  const x = Math.cos(p.angle), y = Math.sin(p.angle);
  const xStop = x>0 ? frame.x1 : frame.x0;
  const yStop = y>0 ? frame.y1 : frame.y0;
  const distance = Math.min((xStop-p.cx)/x, (yStop-p.cy)/y)+(p.scale?105:210);
  const bend = Math.sin(t*Math.PI)*p.bow*t;
  const lift = p.depthLift*Math.sin(t*2.55);
  return {p, t, f, lift, x:p.cx + x*distance*f - y*bend, y:p.cy + y*distance*f + x*bend};
}

function castShadow(ctx,{p,t,lift,x,y}) {
  if(t>.43) return;
  const opacity = .36*(1-t/.53);
  const [a,b,c,d] = axes(p,t*1.4);
  ctx.save();
  ctx.transform(a,b,c,d,x-lift*.09,y+lift*.12);
  ctx.translate(-p.cx,-p.cy);
  ctx.globalAlpha = opacity;
  ctx.shadowColor = '#020b16';
  ctx.shadowBlur = p.scale?0:Math.min(17,2+lift*.044);
  ctx.fillStyle = '#010711';
  ctx.fill(p.scale?p.shape:p.contour);
  ctx.restore();
}

function drawFitting(ctx, {p,t,lift,x,y},basis) {
  const [a,b,c,d,e,f,nz] = basis;
  const z = nz<0 ? -p.depth : p.depth;
  const bx=e*z, by=f*z;
  const scale = 1800/(1800-lift);
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  ctx.globalAlpha=smooth(clamp((1-t)*3.1));
  // Shell depth. Project the front and back loops and shade each connecting
  // quad with a cold key light. The far rim is hidden by the front surface.
  if (t>.034) {
    ctx.lineWidth=1.1;
    for(const [px,py,sx,sy] of p.edges) {
      const dx = a*sx+c*sy, dy = b*sx+d*sy;
      const facing = dx*by - dy*bx;
      if (facing*nz > 0) {
        const u=a*px+c*py, v=b*px+d*py;
        const m=u+dx,n=v+dy;
        const dot = (dx*.84 - dy*.52)/(Math.hypot(dx,dy)||1);
        const tone = Math.round(33+58*Math.max(0,dot) + 79*Math.pow(Math.abs(dot),18));
        ctx.fillStyle = ctx.strokeStyle = `rgb(${tone*.69} ${tone*.82} ${tone+14})`;
        ctx.beginPath(); ctx.moveTo(u,v); ctx.lineTo(m,n);
        ctx.lineTo(m-bx,n-by); ctx.lineTo(u-bx,v-by);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
  }
  ctx.transform(a,b,c,d,0,0);
  if(nz>0) {
    ctx.drawImage(p.texture,-p.w,-p.h);
  }
  ctx.translate(-p.cx,-p.cy);
  for (const hole of p.cutouts) ctx.clip(hole,'evenodd');
  if(nz<0) {
    ctx.fillStyle='#1e2b3f'; ctx.fill(p.contour);
    ctx.strokeStyle='#485768'; ctx.lineWidth=3; ctx.stroke(p.contour);
  }
  // Polished moving highlights are confined to the part.
  if (t>.012) {
    const contact = Math.exp(-((t-.09)**2)/.009) * clamp(t*27);
    ctx.strokeStyle = `rgba(104,225,255,${contact*.68})`;
    ctx.lineWidth=1.6;
    ctx.stroke(p.contour);
    ctx.save();
    ctx.clip(p.contour);
    const band = p.cx + p.w*(t*4-1.2)*p.side;
    const light = ctx.createLinearGradient(band-p.w*.5,p.cy-p.h*.21,band+p.w*.5,p.cy+p.h*.21);
    light.addColorStop(0,'#b7eaff00'); light.addColorStop(.55,'#c1efff67'); light.addColorStop(1,'#bcf5ff00');
    ctx.fillStyle=light; ctx.fillRect(p.cx-p.w,p.cy-p.h,2*p.w,2*p.h);
    ctx.restore();
  }
  ctx.restore();
}

export function drawFlight(air,flying,texture) {
  flying.sort((a,b)=>a.lift-b.lift);
  for(const part of flying) castShadow(air,part);
  for(const part of flying) {
    const basis=axes(part.p,part.t*1.34);
    if(part.p.scale) drawScale(air,part,basis,texture);
    else drawFitting(air,part,basis);
  }
}

export function assembly(base, flight, images) {
  const seat = base.getContext('2d', {alpha:false});
  const air = flight.getContext('2d');
  const phases=[
    field(0,fittings(rightDetails,0)),
    field(1,fittings(leftDetails,1))
  ];
  // The source portraits have slightly different skin tones. Keep every
  // exposed pixel from the same human exposure on both sides of 50%.
  const human=surface();
  human.drawImage(images[0],0,0);
  const hybrid=surface();
  hybrid.drawImage(human.canvas,0,0);
  hybrid.clip(phases[0].border);
  hybrid.drawImage(images[1],0,0);
  const poses=[human.canvas, finish(hybrid.canvas,[phases[0]]), finish(images[2],phases)];
  // Sample each fitting from its final pose so its color stays the same
  // in flight, on contact and once all the scales have settled.
  phases.forEach((phase,i)=>{
    for(const p of phase.details) {
      const g=p.texture.getContext('2d');
      g.globalCompositeOperation='source-in';
      g.drawImage(poses[i+1],p.w-p.cx,p.h-p.cy);
    }
  });
  const surfaces=phases.map((phase,i)=>cutSurface(poses[i+1],phase));
  const mask=surface();
  let cached = '', frame;
  function resize() {
    const rect = flight.getBoundingClientRect();
    const face = getComputedStyle(base.parentElement);
    const side = parseFloat(face.width), top = parseFloat(face.top);
    const [px,py] = face.transformOrigin.split(' ').map(parseFloat);
    // Reuse the portrait's exact CSS pose for every airborne scale. A rotated
    // bounding box alone cannot register the parts with their landing sites.
    const matrix = new DOMMatrix().translate(parseFloat(face.left)+px,top+py)
      .multiply(new DOMMatrix(face.transform)).translate(-px,-py).scale(side/SIZE);
    const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4200000/(rect.width*rect.height)));
    flight.width=Math.round(rect.width*dpr);
    flight.height=Math.round(rect.height*dpr);
    const inverse=matrix.inverse();
    const corners=[0,rect.width].flatMap(x=>[0,rect.height].map(y=>inverse.transformPoint({x,y})));
    const xs=corners.map(pt=>pt.x), ys=corners.map(pt=>pt.y);
    frame={x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)};
    air.setTransform(new DOMMatrix().scale(flight.width/rect.width,flight.height/rect.height).multiply(matrix));
    for(const [eye,phase] of [['right',phases[0]],['left',phases[1]]]) {
      const pt=matrix.transformPoint({x:phase.lens.cx,y:phase.lens.cy});
      const x=50+100*(pt.x-rect.width/2)/side, y=100*(pt.y-top)/side;
      flight.parentElement.style.setProperty(`--${eye}-eye`,`${x}% ${y}%`);
    }
  }
  function paint(value,reducedMotion) {
    const stage=value<.5?0:1;
    const local=value*2-stage, phase=phases[stage];
    const flying=[];
    let count=0;
    for(const p of phase.order) {
      if(local>=p.land) count++;
      else if(!reducedMotion && local>p.land-p.duration) flying.push(travel(p,local,frame));
    }

    const blend=smooth(clamp((local-.953)/.047));
    // As the second bank lands, progressively cool the already seated metal
    // on the right. Otherwise its cheek changes finish all at once at 98%.
    const polish=stage===1?smooth(clamp((local-.12)/.75)):0;
    const key=[stage,count,blend,polish].join('/');
    if(cached!==key) {
      seat.drawImage(poses[stage],0,0);
      if(polish) {
        seat.save();
        seat.clip(phases[0].border);
        seat.globalAlpha=polish;
        seat.drawImage(poses[2],0,0);
        seat.restore();
      }
      if(count && blend<1) {
        mask.clearRect(0,0,SIZE,SIZE);
        // Union the footprints first. Overlapping rows cover one another
        // without painting hardware sockets twice.
        for(let i=0;i<count;i++) {
          const p=phase.order[i];
          if(p.scale) mask.fill(p.shape);
        }
        mask.globalCompositeOperation='source-in';
        mask.drawImage(surfaces[stage],0,0);
        mask.globalCompositeOperation='source-over';
        seat.drawImage(mask.canvas,0,0);
        for(const p of phase.details) {
          if(local>=p.land) seat.drawImage(p.texture,p.cx-p.w,p.cy-p.h);
        }
      }
      if(blend) {
        // Even blending identical pixels can round an RGB channel differently.
        // Confine the final seam fill to metal so bare skin is never redrawn.
        seat.save();
        if(stage===0) seat.clip(phase.border);
        seat.globalAlpha=blend;
        seat.drawImage(poses[stage+1],0,0);
        seat.restore();
      }
      cached=key;
    }
    air.clearRect(frame.x0-1,frame.y0-1,frame.x1-frame.x0+2,frame.y1-frame.y0+2);
    drawFlight(air,flying,poses[stage+1]);
  }
  const lensTimes=phases.map((phase,i)=>(i+phase.lens.land)/2);
  const scaleCount=phases.reduce((n,phase)=>n+phase.pieces.length,0);
  return {resize,paint,lensTimes,scaleCount};
}
