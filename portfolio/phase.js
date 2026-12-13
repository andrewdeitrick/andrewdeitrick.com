const {sin, cos, PI} = Math;
const TAU = 2 * PI;
const height = 400;

// Cache a soft pool of light. A handful of overlapping stamps along each
// ribbon give the filaments a halo without blurring the entire canvas.
function glow() {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const g = sprite.getContext('2d');
  const light = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, '#71ddff');
  light.addColorStop(.12, '#159eff9a');
  light.addColorStop(.46, '#0563fe3c');
  light.addColorStop(1, '#003cb300');
  g.fillStyle = light;
  g.fillRect(0, 0, 128, 128);
  return sprite;
}

export function phase(canvas) {
  const ctx = canvas.getContext('2d', {alpha: false});
  const light = glow();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !motion.matches;
  let mode = 'wave', width = 0, visible = false;
  let frame = 0, last = 0, time = 0;
  let inks;
  const pointer = {x: 0, y: 0, power: 0, target: 0, pulse: -10};

  function gradient(colors) {
    const ink = ctx.createLinearGradient(0, 0, width, 0);
    colors.forEach((color, i) => ink.addColorStop(i/(colors.length-1), color));
    return ink;
  }

  function halo(x, y, size, opacity) {
    ctx.globalAlpha = opacity;
    ctx.drawImage(light, x-size/2, y-size/2, size, size);
  }

  // Sweep a family of curves across a twisted surface. Closer spacing at
  // the two silhouettes makes bright ridges where the surface turns away.
  function ribbon(layer) {
    const orbit = mode === 'orbit';
    const count = layer ? 72 : 48;
    const steps = orbit ? 216 : 152;
    const t = time * (layer ? .69 : -.53);
    const shift = .46*sin(t*.71);
    ctx.strokeStyle = inks[layer];
    ctx.fillStyle = layer ? '#c5f8ff' : '#58aaff';
    for (let i=0; i<=count; i++) {
      const s = -cos(PI*i/count);
      const tilt = (layer ? -.16 : .16) + .07*sin(t+s);
      const glint = (i*37/count + time*.085) % 1;
      const edge = i === 0 || i === count;
      ctx.beginPath();
      for (let j=0; j<=steps; j++) {
        const u = j/steps;
        let x = width*(1.08*u-.04), y;
        if (orbit) {
          const a = TAU*u;
          const radius = 1 + .17*s + .055*sin(3*a+t+s);
          const dx = radius*cos(a);
          const dy = height*(.21+.075*s)*sin(a) + 22*sin(2*a+t+2*s);
          x = width*(.5 + .38*dx) - dy*tilt;
          y = height*(.5 + dx*tilt) + dy;
        } else if (mode === 'helix') {
          const a = u*TAU*2.35-time*1.04+layer*PI;
          y = height*(.5 + (.245+.065*s)*sin(a+.4*s) + .05*s*cos(2*a+t));
        } else if (layer) {
          const a = 6.55*u-.14+shift;
          y = height*(.5 + .233*sin(a+.83*s) + .094*s*cos(2.45*a+t)
            + .049*cos(3.2*s+1.37*a+t*.7) + .042*sin(1.75*a+t));
        } else {
          const a = 7.65*u-.52+shift;
          y = height*(.51 - .177*sin(a+.96*s) + .071*sin(t+1.5*s+1.43*a));
        }

        const age = time-pointer.pulse;
        if (pointer.power > .001 || age < 1.2) {
          const dx = x-pointer.x, dy = y-pointer.y;
          const distance = Math.sqrt(dx*dx+dy*dy+100);
          const wave = Math.max(0, 1-Math.abs(distance-age*440)/72);
          const push = 55*pointer.power*Math.max(0, 1-distance/180)**2
            + 40*wave*wave*Math.max(0, 1-age/1.2);
          x += dx/distance*push;
          y += dy/distance*push;
        }
        ctx.lineTo(x,y);
        if (i === count/2 && j%8 === 0) halo(x,y,285,.145);
        if (edge && j%6 === 0) halo(x,y,95,.16);
        if (i%3 === 0 && (j+i)%3 === 0) {
          const shimmer = .5+.5*sin(43*u+t*2+i*.59);
          const r = .55+shimmer*.68;
          ctx.globalAlpha = .29+.6*shimmer;
          ctx.fillRect(x-r,y-r,2*r,2*r);
        }
        if (i%4 === 0 && j === Math.round(glint*steps)) {
          halo(x,y,30,.78);
          ctx.globalAlpha = .95;
          ctx.fillRect(x-1.25,y-1.25,2.5,2.5);
        }
      }
      ctx.lineWidth = edge ? 1.4 : i%8 === 0 ? 1 : .65;
      ctx.globalAlpha = edge ? .72 : i%8 === 0 ? .48 : .21;
      ctx.stroke();
    }
  }

  function draw() {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#050a12';
    ctx.fillRect(0,0,width,height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#83caff';
    for (let i=1; i<=230; i++) {
      const x = (i*.618034+time*.003)%1*width;
      const y = (i*.414214)%1*height + 8*sin(time*.48+i);
      const r = .36+.7*(i%13)/13;
      if (i%13 === 1) halo(x,y,18,.35);
      ctx.globalAlpha = .29+.22*sin(i+time);
      ctx.fillRect(x-r,y-r,2*r,2*r);
    }
    ribbon(0);
    ribbon(1);
  }

  function animate(now) {
    frame = requestAnimationFrame(animate);
    if (now-last < 32) return;
    const dt = Math.min((now-last)/1000, .06);
    last = now;
    time += dt;
    pointer.power += (pointer.target-pointer.power)*(1-Math.exp(-dt*9));
    draw();
  }

  function refresh() {
    cancelAnimationFrame(frame);
    if (!visible || !width || document.hidden) return;
    draw();
    last = performance.now();
    if (playing) frame = requestAnimationFrame(animate);
  }

  const size = new ResizeObserver(([{contentRect: box}]) => {
    if (!box.width || !box.height) {
      width = 0;
    } else {
      const resolution = Math.min(devicePixelRatio, 2, 1700/box.width);
      canvas.width = Math.round(box.width*resolution);
      canvas.height = Math.round(box.height*resolution);
      width = box.width/box.height*height;
      ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
      inks = [
        gradient(['#083699','#1677ff','#64ccff','#266fff','#1849b3']),
        gradient(['#154fba','#3bdbff','#e0f9ff','#40dcff','#2365e2'])
      ];
    }
    refresh();
  });
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  });
  size.observe(canvas);
  viewport.observe(canvas);

  const events = new AbortController();
  const options = {signal: events.signal};
  function point(event) {
    if (!playing) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = (event.clientX-rect.left)/rect.width*width;
    pointer.y = (event.clientY-rect.top)/rect.height*height;
    pointer.target = 1;
    if (event.type === 'pointerdown') pointer.pulse = time;
  }
  canvas.addEventListener('pointermove', point, options);
  canvas.addEventListener('pointerdown', point, options);
  canvas.addEventListener('pointerleave', () => { pointer.target = 0; }, options);
  document.addEventListener('visibilitychange', refresh, options);
  motion.addEventListener('change', () => {
    playing = !motion.matches;
    refresh();
  }, options);

  return {
    toggle() {
      playing = !playing;
      refresh();
      return playing;
    },
    setMode(name) {
      if (!['wave','orbit','helix'].includes(name)) return;
      mode = name;
      refresh();
    },
    destroy() {
      events.abort();
      viewport.disconnect();
      size.disconnect();
      cancelAnimationFrame(frame);
    }
  };
}
